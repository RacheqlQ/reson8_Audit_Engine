import { estimateKey, MIN_RELIABLE_KEY_CONFIDENCE, MIN_KEY_SEGMENT_AGREEMENT, type KeyEstimate } from "./key-estimation.js";
import type { TonalResolution } from "./tonal-resolution.js";
import { estimateGoertzelKey, estimateLowFrequencyEnvelopeTempo, type IndependentKeyEstimate, type IndependentTempoEstimate } from "./independent-estimators.js";
import { bootstrapCategoricalConsensus, type BootstrapConsensusDiagnostics } from "./ensemble-consensus.js";
import { voteTempoCandidates, type TempoVotingVerdict } from "./tempo-voting.js";

export const MIN_RELIABLE_TEMPO_CONFIDENCE = 0.5;
import { analyzeVocalSignalDiagnostics } from "./vocal-signal-diagnostics.js";
import { buildVocalAndSectionPageData, type VocalArrangementAnalysis } from "./vocal-arrangement-analysis.js";
import { extractAcousticFeatureProfile, type AcousticFeatureProfile } from "./acoustic-features.js";
import type { GenreFusionResult } from "../genre/fusion.js";
export interface TempoEstimate {
 bpm:number|null;
 topCandidateBpm:number|null;
 alternateTempo:number|null;
 confidence:number|null;
 method:"high_frequency_transient_autocorrelation";
 candidateBpms:number[];
 candidateScores:Array<{bpm:number;score:number}>;
 onsetEnvelope:number[];
 beatTimesSeconds:number[];
 downbeatCandidateTimesSeconds:number[];
 beatGridStatus:"tentative"|"not_determined";
 downbeatGridAssumption:"four-beat grouping for diagnostics only"|null;
 abstentionReason:string|null;
 windowConsensus:BootstrapConsensusDiagnostics;
 voting:TempoVotingVerdict;
 independentEstimator?:IndependentTempoEstimate;
}
export interface SonicDnaFeatures {
 acousticFeatureProfile:AcousticFeatureProfile;
 sampleRate:number; channels:number; durationSeconds:number; rhythmFeatures:Record<string,unknown>; harmonicFeatures:Record<string,unknown>; vocalFeatures:Record<string,unknown>; vocalArrangementAnalysis?:VocalArrangementAnalysis; bpm:number|null; tempoCandidateBpm:number|null; alternateTempo:number|null; tempoConfidence:number|null;
 key:string|null; mode:"major"|"minor"|null; keyConfidence:number|null; keyTuningCents:number|null; keySegmentAgreement:number|null; keyCandidates:Array<{key:string;mode:"major"|"minor";score:number}>; tonalResolution:TonalResolution; tuningEvidenceWindows:number; keyAnalysisFftButterflyCount:number; limitations:string[];
 loudnessLufs:number|null; loudnessRangeLu?:number|null; truePeakDbfs?:number|null; energyOverTime?:Array<{timeSeconds:number;value:number}>; rmsLevelDbfs:number; rmsEnergy:number; dynamicRangeDb:number; spectralCentroidHz:number; spectralBandwidthHz:number;
 spectralRolloffHz:number; zeroCrossingRate:number; moodTags:string[]; genreContext:string[]; genreClassification?: GenreFusionResult;
}
const EPSILON=1e-12;
export const MAX_ANALYSIS_SAMPLES=3_000_000;
const NOTES=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];

export function classifyRelativeMajorMinorAmbiguity(
 primary:Pick<KeyEstimate,"key"|"mode"|"confidence"|"segmentAgreement">,
 independent:Pick<IndependentKeyEstimate,"key"|"mode"|"score"|"margin">,
):boolean {
 if(!primary.key||!primary.mode||!independent.key||!independent.mode||primary.mode===independent.mode)return false;
 const primaryPitch=NOTES.indexOf(primary.key as typeof NOTES[number]);
 const independentPitch=NOTES.indexOf(independent.key as typeof NOTES[number]);
 if(primaryPitch<0||independentPitch<0)return false;
 const distance=(independentPitch-primaryPitch+12)%12;
 const relativePair=distance===3||distance===9;
 const primaryIsStrong=typeof primary.confidence==="number"&&primary.confidence>=MIN_RELIABLE_KEY_CONFIDENCE
  &&typeof primary.segmentAgreement==="number"&&primary.segmentAgreement>=MIN_KEY_SEGMENT_AGREEMENT;
 const independentIsStrong=independent.score>=0.15&&typeof independent.margin==="number"&&independent.margin>=0.025;
 return relativePair&&primaryIsStrong&&independentIsStrong;
}

function rms(s:Float32Array):number { if(!s.length)return 0; let sum=0; for(const x of s)sum+=x*x; return Math.sqrt(sum/s.length); }
function percentile(a:number[],p:number):number { if(!a.length)return 0; const i=(a.length-1)*p,l=Math.floor(i),u=Math.ceil(i); return l===u?a[l]:a[l]+(a[u]-a[l])*(i-l); }
const clamp=(v:number)=>Math.max(0,Math.min(1,v));

/**
 * Convert interleaved PCM to a mono analysis signal and keep the analysis
 * array at or below MAX_ANALYSIS_SAMPLES. Block averaging is a small
 * anti-aliasing low-pass filter; selecting every Nth sample would fold
 * high-frequency energy into the chroma/tempo bands on long recordings.
 */
function prepareAnalysisPcm(samples:Float32Array,sampleRate:number,channels:number):{samples:Float32Array;sampleRate:number;durationSeconds:number} {
 const channelCount=Number.isInteger(channels)&&channels>0?channels:1;
 const frameCount=Math.floor(samples.length/channelCount);
 const stride=Math.max(1,Math.ceil(frameCount/MAX_ANALYSIS_SAMPLES));
 const outputFrames=Math.ceil(frameCount/stride);
 const durationSeconds=sampleRate>0?frameCount/sampleRate:0;
 if(channelCount===1&&stride===1&&frameCount===samples.length)return {samples,sampleRate,durationSeconds};
 const mono=new Float32Array(outputFrames);
 for(let out=0;out<outputFrames;out++){
  const first=out*stride,last=Math.min(frameCount,first+stride);
  let blockSum=0;
  for(let frame=first;frame<last;frame++){
   let frameSum=0;
   const offset=frame*channelCount;
   for(let channel=0;channel<channelCount;channel++)frameSum+=samples[offset+channel];
   blockSum+=frameSum/channelCount;
  }
  mono[out]=blockSum/Math.max(1,last-first);
 }
 return {samples:mono,sampleRate:sampleRate/stride,durationSeconds};
}

/** Build a detached, bounded mono copy for the Sonic DNA worker while preserving the full-resolution source for vocal analysis. */
export function preparePcmForWorker(
 samples:Float32Array,
 sampleRate:number,
 channels:number,
):{samples:Float32Array;sampleRate:number;channels:1;durationSeconds:number} {
 const prepared=prepareAnalysisPcm(samples,sampleRate,channels);
 return {
  samples:new Float32Array(prepared.samples),
  sampleRate:prepared.sampleRate,
  channels:1,
  durationSeconds:prepared.durationSeconds,
 };
}


function emptyTempoEstimate(reason:string):TempoEstimate {
 return {
  bpm:null,topCandidateBpm:null,alternateTempo:null,confidence:null,method:"high_frequency_transient_autocorrelation",
  candidateBpms:[],candidateScores:[],onsetEnvelope:[],beatTimesSeconds:[],
  downbeatCandidateTimesSeconds:[],beatGridStatus:"not_determined",
  downbeatGridAssumption:null,abstentionReason:reason,windowConsensus:bootstrapCategoricalConsensus([]),voting:voteTempoCandidates({windows:[]}),
 };
}

function downsampleOnsetEnvelope(values:number[],maxPoints=128):number[] {
 if(!values.length)return [];
 const count=Math.min(maxPoints,values.length),maximum=Math.max(EPSILON,...values);
 const result:number[]=[];
 for(let bucket=0;bucket<count;bucket++){
  const start=Math.floor(bucket*values.length/count),end=Math.max(start+1,Math.floor((bucket+1)*values.length/count));
  let peak=0;
  for(let index=start;index<end;index++)peak=Math.max(peak,values[index]??0);
  result.push(Number((peak/maximum).toFixed(6)));
 }
 return result;
}

function deriveBeatGrid(novelty:number[],bpm:number,framesPerSecond:number):{
 beatTimesSeconds:number[];downbeatCandidateTimesSeconds:number[];
} {
 const periodFrames=60/bpm*framesPerSecond;
 if(!Number.isFinite(periodFrames)||periodFrames<1||!novelty.length)return {beatTimesSeconds:[],downbeatCandidateTimesSeconds:[]};
 let bestPhase=0,bestScore=-1;
 for(let phase=0;phase<Math.ceil(periodFrames);phase++){
  let score=0;
  for(let frame=phase;frame<novelty.length;frame+=periodFrames){
   const index=Math.round(frame);
   score+=Math.max(novelty[index-1]??0,novelty[index]??0,novelty[index+1]??0);
  }
  if(score>bestScore){bestScore=score;bestPhase=phase;}
 }
 const beatTimesSeconds:number[]=[];
 for(let frame=bestPhase;frame<novelty.length&&beatTimesSeconds.length<512;frame+=periodFrames){
  const center=Math.round(frame);
  let selected=center,selectedValue=novelty[center]??0;
  for(let offset=-2;offset<=2;offset++){
   const index=center+offset,value=novelty[index]??-1;
   if(index>=0&&index<novelty.length&&value>selectedValue){selected=index;selectedValue=value;}
  }
  beatTimesSeconds.push(Number((selected/framesPerSecond).toFixed(4)));
 }
 const downbeatCandidateTimesSeconds=beatTimesSeconds.filter((_time,index)=>index%4===0);
 return {beatTimesSeconds,downbeatCandidateTimesSeconds};
}

/**
 * Estimate tempo from high-frequency transient flux rather than raw block
 * loudness. The short-time absolute derivative emphasizes attacks and
 * de-emphasizes sustained tones. Confidence is a signal-prominence diagnostic,
 * not a calibrated probability of BPM accuracy.
 */
function estimateTempoCore(samples:Float32Array,sampleRate:number):TempoEstimate {
 const method="high_frequency_transient_autocorrelation" as const;
 if(sampleRate<=0||samples.length<sampleRate*4||rms(samples)<1e-5)
  return emptyTempoEstimate("Insufficient duration or signal energy for tempo analysis.");
 const hop=Math.max(1,Math.floor(sampleRate/100));
 const onset:number[]=[];
 for(let start=0;start+hop<samples.length;start+=hop){
  let flux=0;
  const end=start+hop;
  for(let i=start+1;i<end;i++)flux+=Math.abs(samples[i]-samples[i-1]);
  onset.push(flux/hop);
 }
 if(onset.length<400)return emptyTempoEstimate("Insufficient onset frames for tempo analysis.");
 const novelty=onset.map((value,index)=>Math.max(0,value-(onset[index-1]??value)));
 const mean=novelty.reduce((sum,value)=>sum+value,0)/novelty.length;
 const variance=novelty.reduce((sum,value)=>sum+(value-mean)**2,0)/novelty.length;
 const sortedOnsets=[...onset].sort((a,b)=>a-b);
 const onsetPeakRatio=(sortedOnsets[Math.floor((sortedOnsets.length-1)*0.99)]??0)/Math.max(EPSILON,onset.reduce((sum,value)=>sum+value,0)/onset.length);
 const onsetEnvelope=downsampleOnsetEnvelope(novelty);
 const weakTransientProminence=mean<=EPSILON||Math.sqrt(variance)/Math.max(mean,EPSILON)<0.08||onsetPeakRatio<2.5;
 const scores=new Map<number,number>();
 for(let bpm=40;bpm<=240;bpm++){
  const lag=Math.max(1,Math.round(60/bpm*sampleRate/hop));
  let cross=0,left=0,right=0;
  for(let i=lag;i<novelty.length;i++){
   const x=novelty[i],y=novelty[i-lag];
   cross+=x*y;left+=x*x;right+=y*y;
  }
  scores.set(bpm,cross/Math.sqrt(Math.max(EPSILON,left*right)));
 }
 const localPeaks=[...scores.entries()].filter(([bpm,score])=>
  score>=(scores.get(bpm-1)??-1)&&score>=(scores.get(bpm+1)??-1),
 ).sort((a,b)=>b[1]-a[1]);
 const selected:Array<[number,number]>=[];
 for(const candidate of localPeaks){
  if(selected.every(([bpm])=>Math.abs(bpm-candidate[0])>=4))selected.push(candidate);
  if(selected.length===5)break;
 }
 const bestBpm=selected[0]?.[0];
 const bestScore=selected[0]?.[1]??0;
 const candidateScores=selected.map(([bpm,score])=>({bpm,score:Number(score.toFixed(6))}));
 const related=[0.5,1/3,2,3]
  .map(ratio=>({bpm:Math.round((bestBpm??0)*ratio),score:scores.get(Math.round((bestBpm??0)*ratio))??0}))
  .filter(candidate=>bestBpm!==undefined&&candidate.bpm>=40&&candidate.bpm<=240&&candidate.bpm!==bestBpm&&candidate.score>=Math.max(EPSILON,bestScore*0.25))
  .sort((a,b)=>b.score-a.score||b.bpm-a.bpm);
 const relatedCandidate=related[0]??null;
 const bpm=bestBpm===undefined?null:(relatedCandidate&&relatedCandidate.bpm>bestBpm?relatedCandidate.bpm:bestBpm);
 const alternateTempo=relatedCandidate?(bpm===bestBpm?relatedCandidate.bpm:bestBpm):null;
 const candidates=selected.map(([candidate])=>candidate);
 for(const candidate of [bestBpm,...related.map(item=>item.bpm),bpm,alternateTempo,bestBpm===undefined?null:bestBpm-1,bestBpm===undefined?null:bestBpm+1])
  if(candidate!==null&&candidate!==undefined&&candidate>=40&&candidate<=240&&!candidates.includes(candidate))candidates.push(candidate);
 const candidateScoreMap=new Map(candidateScores.map(item=>[item.bpm,item.score]));
 for(const candidate of related)candidateScoreMap.set(candidate.bpm,Number(candidate.score.toFixed(6)));
 const allCandidateScores=[...candidateScoreMap.entries()].map(([candidateBpm,score])=>({bpm:candidateBpm,score}))
  .sort((a,b)=>b.score-a.score||a.bpm-b.bpm).slice(0,8);
 const sortedScores=[...scores.values()].sort((a,b)=>a-b);
 const median=sortedScores[Math.floor(sortedScores.length/2)]??0;
 const confidence=bestBpm===undefined?null:clamp((bestScore-median)/Math.max(EPSILON,1-median));
 if(bestBpm===undefined||bestScore<0.08||weakTransientProminence||confidence===null||confidence<MIN_RELIABLE_TEMPO_CONFIDENCE){
  const reason=bestBpm===undefined||bestScore<0.08
   ?"Transient autocorrelation did not produce a sufficiently prominent tempo candidate."
   :weakTransientProminence
    ?"Transient prominence is weak or ambiguous; tempo candidates are retained for review but no BPM is confirmed."
    :"Tempo candidate prominence is too weak to support a reliable result.";
  return {
   ...emptyTempoEstimate(reason),topCandidateBpm:bestBpm??null,alternateTempo,
   confidence,candidateBpms:candidates.slice(0,8),candidateScores:allCandidateScores,onsetEnvelope,
  };
 }
 const beatGrid=deriveBeatGrid(novelty,bpm!,sampleRate/hop);
 return {
  bpm:bpm!,topCandidateBpm:bestBpm,alternateTempo:alternateTempo===null?null:(bpm===bestBpm?alternateTempo:bestBpm),
  confidence,method,candidateBpms:candidates.slice(0,8),candidateScores:allCandidateScores,voting:voteTempoCandidates({windows:[{bpm:bpm!, prominence:confidence??0, durationSeconds:samples.length/Math.max(1,sampleRate)}]}),onsetEnvelope,
  beatTimesSeconds:beatGrid.beatTimesSeconds,
  downbeatCandidateTimesSeconds:beatGrid.downbeatCandidateTimesSeconds,
  beatGridStatus:beatGrid.beatTimesSeconds.length?"tentative":"not_determined",
  downbeatGridAssumption:beatGrid.downbeatCandidateTimesSeconds.length?"four-beat grouping for diagnostics only":null,
  abstentionReason:null,windowConsensus:bootstrapCategoricalConsensus([]),
 };
}


/**
 * Analyse the complete clip, then independently re-run the same tempo detector
 * on up to six non-overlapping 8-second windows. This is window stability
 * evidence, not a multi-model ensemble or a calibrated probability.
 */
export function estimateTempo(samples:Float32Array,sampleRate:number):TempoEstimate {
 const overall=estimateTempoCore(samples,sampleRate);
 const windowSamples=Math.floor(sampleRate*8),windowCount=sampleRate>0&&samples.length>=windowSamples?Math.min(6,Math.floor(samples.length/windowSamples)):0;
 const labels:string[]=[];
 const votingWindows:Array<{bpm?:number;prominence?:number;durationSeconds:number;candidates:Array<{bpm:number;prominence:number}>}>=[];
 const toVotes=(estimate:TempoEstimate,durationSeconds:number)=>{
  const candidates=estimate.candidateScores
   .filter(item=>Number.isFinite(item.bpm)&&item.bpm>0&&Number.isFinite(item.score))
   .map(item=>({bpm:item.bpm,prominence:estimate.confidence===null?item.score:item.score*estimate.confidence}));
  if(!candidates.length&&estimate.topCandidateBpm!==null)
   candidates.push({bpm:estimate.topCandidateBpm,prominence:estimate.confidence??0});
  return {bpm:estimate.bpm??undefined,prominence:estimate.confidence??undefined,durationSeconds,candidates};
 };
 const windowVotes:Array<{bpm?:number;prominence?:number;durationSeconds:number;candidates:Array<{bpm:number;prominence:number}>}>=[];
 for(let window=0;window<windowCount;window++){
  const start=window*windowSamples;
  const estimate=estimateTempoCore(samples.subarray(start,start+windowSamples),sampleRate);
  const windowCandidate=estimate.bpm??estimate.topCandidateBpm;
   if(windowCandidate!==null)labels.push(String(Math.round(windowCandidate)));
  windowVotes.push(toVotes(estimate,8));
 }
 if(windowVotes.some(item=>item.candidates.length>0||item.bpm!==undefined))votingWindows.push(...windowVotes);
 else votingWindows.push(toVotes(overall,Math.max(0,samples.length/Math.max(1,sampleRate))));
 const voting=voteTempoCandidates({windows:votingWindows});
 const windowConsensus=bootstrapCategoricalConsensus(labels,{iterations:1000,seed:17});
 const independentEstimator=estimateLowFrequencyEnvelopeTempo(samples,sampleRate);
 const tempoAnchor=voting.primary_candidate_bpm??overall.topCandidateBpm;
 const tempoRatio=tempoAnchor!==null&&independentEstimator.bpm!==null?tempoAnchor/independentEstimator.bpm:null;
 const octaveRelated=tempoRatio!==null&&[0.5,1,2].some(ratio=>Math.abs(tempoRatio-ratio)<=Math.max(0.03,ratio*0.03));
 const octaveMultiple=tempoRatio!==null&&[0.5,2].some(ratio=>Math.abs(tempoRatio-ratio)<=Math.max(0.03,ratio*0.03));
 const unstableWindows=windowConsensus.windowCount>=3&&(windowConsensus.winner===null||(windowConsensus.observedAgreement??0)<0.6);
 const materialDisagreement=voting.confirmation_status==="CONFIRMED"&&voting.primary_candidate_bpm!==null&&independentEstimator.bpm!==null&&!octaveRelated&&independentEstimator.score>=0.4&&unstableWindows;
 const retainedUnconfirmedCandidates=overall.bpm===null&&overall.candidateBpms.length>0;
 const finalStatus=materialDisagreement||(voting.confirmation_status==="UNDETERMINED"&&retainedUnconfirmedCandidates)
  ?"CANDIDATE":voting.confirmation_status;
 const reason=materialDisagreement
  ?"Independent tempo pathways materially disagreed and the primary tempo windows were unstable; no single tempo is asserted."
  :voting.confirmation_status==="CONFIRMED"?null:overall.abstentionReason??voting.explanation;
 const gridMatchesVote=voting.primary_candidate_bpm!==null&&overall.bpm!==null
  &&Math.abs(overall.bpm-voting.primary_candidate_bpm)<=Math.max(1.5,Math.min(overall.bpm,voting.primary_candidate_bpm)*0.02);
 const reconciledCandidate=voting.primary_candidate_bpm===null
  ?overall.topCandidateBpm
  :gridMatchesVote&&overall.bpm!==null?Math.round(overall.bpm):voting.primary_candidate_bpm;
 return {
  ...overall,
  beatTimesSeconds:gridMatchesVote?overall.beatTimesSeconds:[],
  downbeatCandidateTimesSeconds:gridMatchesVote?overall.downbeatCandidateTimesSeconds:[],
  beatGridStatus:gridMatchesVote?overall.beatGridStatus:"not_determined",
  downbeatGridAssumption:gridMatchesVote?overall.downbeatGridAssumption:null,
  bpm:finalStatus==="CONFIRMED"?reconciledCandidate:null,
  topCandidateBpm:reconciledCandidate,
  alternateTempo:voting.octave_alternatives[0]??overall.alternateTempo,
  candidateBpms:overall.bpm===null&&octaveMultiple&&independentEstimator.bpm!==null
   ?[...new Set([...overall.candidateBpms,independentEstimator.bpm])].filter(value=>value>=40&&value<=220).slice(0,8)
   :overall.candidateBpms,
  confidence:voting.prominence_score,
  abstentionReason:reason,
  windowConsensus,independentEstimator,
  voting:{...voting,primary_candidate_bpm:reconciledCandidate,confirmation_status:finalStatus,
   reason_codes:materialDisagreement?[...voting.reason_codes,"INDEPENDENT_ESTIMATOR_DISAGREEMENT"]
    :retainedUnconfirmedCandidates&&voting.reason_codes.includes("NO_VALID_TEMPO_CANDIDATES")?["LOW_TRANSIENT_PROMINENCE"]:voting.reason_codes,
   explanation:reason??voting.explanation},
 };
}

export function analyzePcm(samples:Float32Array,sampleRate:number,channels=1):SonicDnaFeatures {
 const acousticFeatureProfile=extractAcousticFeatureProfile(samples,sampleRate,channels);
 const prepared=prepareAnalysisPcm(samples,sampleRate,channels),a=prepared.samples,rate=prepared.sampleRate,energy=rms(a);
 const vocalDiagnostics=analyzeVocalSignalDiagnostics(a,rate);
 let crossings=0;
 for(let i=1;i<a.length;i++)if((a[i-1]<0&&a[i]>=0)||(a[i-1]>=0&&a[i]<0))crossings++;
 const size=2048,bins=size/2,available=Math.max(1,Math.floor((a.length-size)/(size/2))+1),count=Math.min(12,available);
 let csum=0,bsum=0,rsum=0,used=0;
 for(let w=0;w<count;w++){
  const start=count===1?0:Math.floor(w*(available-1)/(count-1))*Math.floor(size/2);
  if(start+size>a.length)continue;
  const mags:number[]=[];let total=0,weighted=0;
  for(let b=1;b<=bins;b++){
   const hz=b*rate/size,angle=2*Math.PI*b/size,stepCos=Math.cos(angle),stepSin=Math.sin(angle);
   let re=0,im=0,cos=1,sin=0;
   for(let n=0;n<size;n++){
    const window=0.5-0.5*Math.cos(2*Math.PI*n/(size-1)),x=a[start+n]*window;
    re+=x*cos;im-=x*sin;
    const nextCos=cos*stepCos-sin*stepSin;
    sin=sin*stepCos+cos*stepSin;cos=nextCos;
   }
   const m=Math.hypot(re,im);mags.push(m);total+=m;weighted+=hz*m;
  }
  if(total<=EPSILON)continue;
  const centroid=weighted/total;let variance=0,cum=0,roll=0;
  for(let i=0;i<mags.length;i++){const hz=(i+1)*rate/size;variance+=(hz-centroid)**2*mags[i];cum+=mags[i];if(!roll&&cum>=total*0.85)roll=hz;}
  csum+=centroid;bsum+=Math.sqrt(variance/total);rsum+=roll;used++;
 }
 const centroid=used?csum/used:0,bandwidth=used?bsum/used:0,rolloff=used?rsum/used:0;
 const frames:number[]=[],frame=Math.max(256,Math.floor(rate*0.05));
 for(let s=0;s<a.length;s+=frame){const end=Math.min(a.length,s+frame);let sum=0;for(let i=s;i<end;i++)sum+=a[i]*a[i];frames.push(Math.sqrt(sum/Math.max(1,end-s)));}
 frames.sort((x,y)=>x-y);
 const p10=Math.max(EPSILON,percentile(frames,0.1)),p95=Math.max(p10,percentile(frames,0.95)),tempo=estimateTempo(a,rate),key=estimateKey(a,rate,tempo.downbeatCandidateTimesSeconds),independentKey:IndependentKeyEstimate=estimateGoertzelKey(a,rate),independentKeyDisagrees=key.key!==null&&independentKey.key!==null&&(key.key!==independentKey.key||key.mode!==independentKey.mode);
 const downbeatOffsetSeconds=tempo.bpm===null?0:(tempo.downbeatCandidateTimesSeconds.find(time=>Number.isFinite(time)&&time>=0)??0);
 const vocalArrangementAnalysis=buildVocalAndSectionPageData(samples,sampleRate,channels,tempo.bpm,downbeatOffsetSeconds);
 const energyOverTime:Array<{timeSeconds:number;value:number}>=[];
 const energyWindowSamples=Math.max(1,Math.round(rate));
 if(rate>0)for(let start=0;start<a.length;start+=energyWindowSamples){
  const end=Math.min(a.length,start+energyWindowSamples);
  let sumSquares=0;
  for(let i=start;i<end;i++)sumSquares+=a[i]! * a[i]!;
  const windowRms=Math.sqrt(sumSquares/Math.max(1,end-start));
  energyOverTime.push({timeSeconds:(start+end)/(2*rate),value:20*Math.log10(Math.max(EPSILON,windowRms))});
 }
 const relativeMajorMinorAmbiguity=key.tonalResolution.reasonCodes.includes("RELATIVE_MAJOR_MINOR_AMBIGUITY")
  || classifyRelativeMajorMinorAmbiguity(key,independentKey);
 // Independent disagreement is retained as a diagnostic; the deterministic
 // window/bass/cadence resolver decides whether a tonic is confirmed or provisional.
 const resolvedKey:KeyEstimate=key;
 // Signal descriptors are reported in their own numeric fields. Do not
 // relabel RMS, zero-crossing rate, or spectral centroid as emotional mood.
 // A validated, licensed mood model is not currently integrated.
 const moodTags=acousticFeatureProfile.predictions.mood.status==="provisional"?acousticFeatureProfile.predictions.mood.labels:[];
 const limitations:string[]=[];
 if(resolvedKey.limitation)limitations.push(resolvedKey.limitation);
 if(tempo.bpm===null)limitations.push("Tempo could not be determined reliably from the supplied audio.");
 limitations.push(...acousticFeatureProfile.abstentionReasons.map((reason)=>"Acoustic feature profile: "+reason));
 return {
  sampleRate,channels:Number.isInteger(channels)&&channels>0?channels:1,durationSeconds:prepared.durationSeconds,
  rhythmFeatures:{status:tempo.bpm===null?"insufficient_evidence":"measured",bpm:tempo.bpm,tempoCandidateBpm:tempo.topCandidateBpm,confirmationStatus:tempo.voting.confirmation_status,tempoVerdict:tempo.voting,alternateTempo:tempo.alternateTempo,confidence:tempo.confidence,method:tempo.method,candidateBpms:tempo.candidateBpms,candidateScores:tempo.candidateScores,onsetEnvelope:tempo.onsetEnvelope,beatTimesSeconds:tempo.beatTimesSeconds,downbeatCandidateTimesSeconds:tempo.downbeatCandidateTimesSeconds,beatGridStatus:tempo.beatGridStatus,downbeatGridAssumption:tempo.downbeatGridAssumption,abstentionReason:tempo.abstentionReason,windowConsensus:tempo.windowConsensus,independentEstimator:tempo.independentEstimator??null},
  harmonicFeatures:{status:resolvedKey.tonalResolution.status==="UNAVAILABLE"?"insufficient_evidence":"measured",resolutionStatus:resolvedKey.tonalResolution.status,key:resolvedKey.key,mode:resolvedKey.mode,confidence:resolvedKey.confidence,confidenceSemantics:"heuristic_score_diagnostic_not_calibrated_probability",method:resolvedKey.method,tuningCents:resolvedKey.tuningCents,segmentAgreement:resolvedKey.segmentAgreement,analysisWindows:resolvedKey.analysisWindows,fftButterflyCount:resolvedKey.fftButterflyCount,segmentChroma:resolvedKey.segmentChroma,topCandidates:resolvedKey.topCandidates,tonalResolution:resolvedKey.tonalResolution,tuningEvidenceWindows:resolvedKey.tuningEvidenceWindows,limitation:resolvedKey.limitation,windowConsensus:resolvedKey.windowConsensus,independentEstimator:independentKey,independentEstimatorDisagrees:independentKeyDisagrees,relativeMajorMinorAmbiguity},
  vocalFeatures:{...vocalDiagnostics,...vocalArrangementAnalysis,method:vocalDiagnostics.method},
  vocalArrangementAnalysis,
  bpm:tempo.bpm,tempoCandidateBpm:tempo.topCandidateBpm,alternateTempo:tempo.alternateTempo,tempoConfidence:tempo.confidence,
  key:resolvedKey.key,mode:resolvedKey.mode,keyConfidence:resolvedKey.confidence,keyTuningCents:resolvedKey.tuningCents,keySegmentAgreement:resolvedKey.segmentAgreement,keyCandidates:resolvedKey.topCandidates,tonalResolution:resolvedKey.tonalResolution,tuningEvidenceWindows:resolvedKey.tuningEvidenceWindows,keyAnalysisFftButterflyCount:resolvedKey.fftButterflyCount,limitations,
  loudnessLufs:null,energyOverTime,rmsLevelDbfs:20*Math.log10(Math.max(EPSILON,energy)),rmsEnergy:energy,
  // Legacy field name retained for storage compatibility: p95/p10 RMS envelope spread, not conventional mastering dynamic range or EBU LRA.
  dynamicRangeDb:20*Math.log10(p95/p10),spectralCentroidHz:centroid,spectralBandwidthHz:bandwidth,
  spectralRolloffHz:rolloff,zeroCrossingRate:crossings/Math.max(1,a.length-1),
  acousticFeatureProfile,moodTags,genreContext:[]
 };
}
