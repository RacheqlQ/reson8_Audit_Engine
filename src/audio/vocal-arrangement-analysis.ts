import type { VocalAnalysisResult } from "./vocal-analysis.js";
export type VocalActivityInterval = { startSeconds: number; endSeconds: number };
export type InferredArrangementSection = {
  index: number;
  label: string;
  startSeconds: number;
  endSeconds: number;
  provisional: true;
};
export type DetectedArrangementTransition = {
  id: string;
  timestampSeconds: number;
  fromLabel: string;
  toLabel: string;
  reason: "Vocal onset" | "Vocal offset" | "Vocal re-entry" | "Energy rise" | "Energy drop" | "Spectral change";
};
export type AnalysisWindow = {
  startSeconds: number;
  endSeconds: number;
  rmsDbfs: number;
  midBandRatio: number;
  harmonicity: number;
  spectralFlux: number;
  chroma: number[];
  vocalActivity: boolean;
  midBandRmsDbfs?: number;
  spectralCentroidHz?: number;
  spectralRolloffHz?: number;
  mfcc?: number[];
  spectralContrast?: number[];
  hnrDb?: number;
};
export type VocalArrangementAnalysis = {
  schemaVersion: "1.0.0";
  provenance: "SIGNAL_DERIVED_NO_STEM_WORKER" | "SIGNAL_DERIVED_WITH_OPEN_UNMIX_VOCAL_STEM";
  method: "WINDOWED_FFT_MID_BAND_SALIENCE_AND_AUTOCORRELATION";
  analysisStatus: "MEASURED_SIGNAL" | "INSUFFICIENT_SIGNAL";
  vocalActivityStatus: "SIGNAL_ACTIVITY_DETECTED" | "LOW_VOCAL_ACTIVITY";
  vocalPresencePct: number;
  vocalBandEnergyDbfs: number | null;
  vocalMedianF0Hz: number | null;
  vocalF0RangeHz: { p10: number; p90: number } | null;
  vocalActivityIntervals: VocalActivityInterval[];
  inferredSections: InferredArrangementSection[];
  detectedTransitions: DetectedArrangementTransition[];
  sectionEnergyProfile?: Array<{ startSeconds: number; endSeconds: number; meanRmsDbfs: number | null; normalizedEnergy: number | null }>;
  analysisWindowCount: number;
  activeWindowCount: number;
  analysisReason: string;
  labelBasis: string;
  limitations: string[];
  vocalSource?: "MIXED_MASTER_SIGNAL_PROXY" | "SEPARATED_VOCAL_STEM";
  vocalSeparationStatus?: "ANALYZED" | "UNAVAILABLE" | "INSUFFICIENT_EVIDENCE";
  vocalMethod?: "MIXED_MASTER_SIGNAL_PROXY" | "open_unmix_umxhq_vocal_stem" | "not_run";
  vocalModel?: VocalAnalysisResult["model"];
};

const FFT_SIZE = 2048;
const HOP_SIZE = 1024;
const MAX_ANALYSIS_SAMPLES = 3_000_000;
const MAX_PITCH_FRAMES = 96;
const EPSILON = 1e-12;
const MIN_F0_HZ = 70;
const MAX_F0_HZ = 500;

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index), upper = Math.ceil(index);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (index - lower);
}

function fft(real: Float64Array, imag: Float64Array): void {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const r = real[i]!; real[i] = real[j]!; real[j] = r;
      const im = imag[i]!; imag[i] = imag[j]!; imag[j] = im;
    }
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = -2 * Math.PI / length;
    const stepReal = Math.cos(angle), stepImag = Math.sin(angle);
    for (let start = 0; start < n; start += length) {
      let wr = 1, wi = 0;
      for (let offset = 0; offset < length / 2; offset++) {
        const even = start + offset, odd = even + length / 2;
        const oddReal = real[odd]! * wr - imag[odd]! * wi;
        const oddImag = real[odd]! * wi + imag[odd]! * wr;
        const evenReal = real[even]!, evenImag = imag[even]!;
        real[even] = evenReal + oddReal; imag[even] = evenImag + oddImag;
        real[odd] = evenReal - oddReal; imag[odd] = evenImag - oddImag;
        const nextWr = wr * stepReal - wi * stepImag;
        wi = wr * stepImag + wi * stepReal; wr = nextWr;
      }
    }
  }
}

function monoPcm(samples: Float32Array, sampleRate: number, channels: number): { samples: Float32Array; sampleRate: number } {
  const channelCount = Number.isInteger(channels) && channels > 0 ? channels : 1;
  const frames = Math.floor(samples.length / channelCount);
  const stride = Math.max(1, Math.ceil(frames / MAX_ANALYSIS_SAMPLES));
  if (channelCount === 1 && stride === 1 && frames === samples.length) return { samples, sampleRate };
  const output = new Float32Array(Math.ceil(frames / stride));
  for (let out = 0; out < output.length; out++) {
    const first = out * stride, last = Math.min(frames, first + stride);
    let sum = 0;
    for (let frame = first; frame < last; frame++) {
      let channelsSum = 0;
      for (let channel = 0; channel < channelCount; channel++) {
        const value = samples[frame * channelCount + channel] ?? 0;
        channelsSum += Number.isFinite(value) ? value : 0;
      }
      sum += channelsSum / channelCount;
    }
    output[out] = sum / Math.max(1, last - first);
  }
  return { samples: output, sampleRate: sampleRate / stride };
}

function frameF0(samples: Float32Array, start: number, sampleRate: number, frameLength = FFT_SIZE): number | null {
  if (!Number.isFinite(sampleRate) || sampleRate < 4_000 || start < 0 || start + frameLength > samples.length) return null;
  const downsample = sampleRate >= 12_000 ? 2 : 1;
  const rate = sampleRate / downsample;
  const length = Math.floor(frameLength / downsample);
  const frame = new Float64Array(length);
  let mean = 0;
  for (let i = 0; i < length; i++) {
    let sum = 0;
    for (let k = 0; k < downsample; k++) sum += samples[start + i * downsample + k] ?? 0;
    frame[i] = sum / downsample;
    mean += frame[i]!;
  }
  mean /= length;
  let energy = 0;
  for (let i = 0; i < length; i++) { frame[i] -= mean; energy += frame[i]! * frame[i]!; }
  if (energy / length < 1e-8) return null;
  const minLag = Math.max(2, Math.floor(rate / MAX_F0_HZ));
  const maxLag = Math.min(length - 3, Math.ceil(rate / MIN_F0_HZ));
  if (maxLag <= minLag) return null;
  const correlations = new Float64Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0, left = 0, right = 0;
    for (let i = 0; i < length - lag; i++) {
      const a = frame[i]!, b = frame[i + lag]!;
      cross += a * b; left += a * a; right += b * b;
    }
    correlations[lag] = cross / Math.sqrt(Math.max(EPSILON, left * right));
  }
  let selectedLag = 0;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    const value = correlations[lag]!;
    if (value >= 0.55 && value >= correlations[lag - 1]! && value >= correlations[lag + 1]!) {
      selectedLag = lag;
      break;
    }
  }
  if (!selectedLag) return null;
  const left = correlations[selectedLag - 1]!, center = correlations[selectedLag]!, right = correlations[selectedLag + 1]!;
  const denominator = left - 2 * center + right;
  const correction = Math.abs(denominator) > EPSILON ? 0.5 * (left - right) / denominator : 0;
  const refinedLag = selectedLag + Math.max(-0.5, Math.min(0.5, correction));
  const hz = rate / refinedLag;
  return hz >= MIN_F0_HZ && hz <= MAX_F0_HZ ? hz : null;
}

/** F0 candidates from the uploaded mono master. These are periodicity candidates, not confirmed human-voice pitches. */
export function estimateF0Candidates(samples: Float32Array, sampleRate: number): number[] {
  if (!Number.isFinite(sampleRate) || sampleRate < 4_000 || samples.length < FFT_SIZE) return [];
  const hop = Math.max(1, Math.floor(sampleRate * 0.08));
  const available = Math.floor((samples.length - FFT_SIZE) / hop) + 1;
  const count = Math.min(MAX_PITCH_FRAMES, available);
  const candidates: number[] = [];
  for (let i = 0; i < count; i++) {
    const index = count === 1 ? 0 : Math.floor(i * (available - 1) / (count - 1));
    const pitch = frameF0(samples, index * hop, sampleRate);
    if (pitch !== null) candidates.push(pitch);
  }
  return candidates;
}

export function detectVocalActivityIntervals(windows: AnalysisWindow[], durationSeconds: number, mergeGapSeconds = 1.2): VocalActivityInterval[] {
  const active = windows.filter(window => window.vocalActivity);
  if (!active.length) return [];
  const intervals: VocalActivityInterval[] = [];
  for (const window of active) {
    const previous = intervals[intervals.length - 1];
    if (previous && window.startSeconds <= previous.endSeconds + Math.max(0, mergeGapSeconds)) {
      previous.endSeconds = Math.min(durationSeconds, Math.max(previous.endSeconds, window.endSeconds));
    } else {
      intervals.push({
        startSeconds: Math.max(0, window.startSeconds),
        endSeconds: Math.min(durationSeconds, window.endSeconds),
      });
    }
  }
  return intervals.filter(interval => interval.endSeconds > interval.startSeconds);
}

function cosineDistance(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i]! * b[i]!; aa += a[i]! ** 2; bb += b[i]! ** 2; }
  return aa <= EPSILON || bb <= EPSILON ? 0 : 1 - dot / Math.sqrt(aa * bb);
}

function median(values: number[]): number {
  const result = percentile(values, 0.5);
  return result ?? 0;
}

function phraseGridFeatures(windows:AnalysisWindow[],durationSeconds:number,tempoBpm?:number,downbeatOffsetSeconds=0){
 const hasConfirmedTempo=Number.isFinite(tempoBpm)&&tempoBpm!>=40&&tempoBpm!<=220;
 // Without a confirmed tempo/downbeat, use coarse 8-second acoustic blocks rather than inventing a 100-BPM musical grid.
 const phraseSeconds=hasConfirmedTempo?240/tempoBpm!:8;
 const rawOffset=hasConfirmedTempo&&Number.isFinite(downbeatOffsetSeconds)&&downbeatOffsetSeconds>=0?downbeatOffsetSeconds:0;
 const anchorSeconds=rawOffset%phraseSeconds;
 const gridStartSeconds=anchorSeconds+Math.floor((0-anchorSeconds)/phraseSeconds)*phraseSeconds;
 const phrases:Array<{startSeconds:number;endSeconds:number;features:number[];windows:AnalysisWindow[]}>= [];
 for(let start=gridStartSeconds;start<durationSeconds;start+=phraseSeconds){
  const end=Math.min(durationSeconds,start+phraseSeconds),group=windows.filter(w=>w.startSeconds>=start&&w.startSeconds<end);
  if(!group.length)continue;
  const chroma=Array.from({length:12},(_,i)=>group.reduce((sum,w)=>sum+(w.chroma[i]??0),0)/group.length);
  const mean=(pick:(w:AnalysisWindow)=>number)=>group.reduce((sum,w)=>sum+pick(w),0)/group.length;
  const mfcc=Array.from({length:13},(_,i)=>group.reduce((sum,w)=>sum+(w.mfcc?.[i]??0),0)/group.length);
  const contrast=Array.from({length:6},(_,i)=>group.reduce((sum,w)=>sum+(w.spectralContrast?.[i]??0),0)/group.length);
  const vector=[...mfcc.map((value,index)=>value/(index===0?1000:150)),...chroma,...contrast.map(value=>value/40),(mean(w=>w.rmsDbfs)+60)/60,mean(w=>w.midBandRatio),mean(w=>w.harmonicity),mean(w=>w.spectralFlux),mean(w=>w.hnrDb??0)/20,group.filter(w=>w.vocalActivity).length/group.length];
  const norm=Math.sqrt(vector.reduce((sum,value)=>sum+value*value,0));
  phrases.push({startSeconds:start,endSeconds:end,features:norm>EPSILON?vector.map(value=>value/norm):vector,windows:group});
 }
 return {phrases,phraseSeconds};
}
function checkerboardNovelty(similarity:number[][],index:number,halfWidth=2):number{
 let same=0,cross=0,sameCount=0,crossCount=0;
 for(let left=Math.max(0,index-halfWidth);left<index;left++)for(let right=index;right<Math.min(similarity.length,index+halfWidth);right++){cross+=similarity[left]?.[right]??0;crossCount++;}
 for(let a=Math.max(0,index-halfWidth);a<index;a++)for(let b=a+1;b<index;b++){same+=similarity[a]?.[b]??0;sameCount++;}
 for(let a=index;a<Math.min(similarity.length,index+halfWidth);a++)for(let b=a+1;b<Math.min(similarity.length,index+halfWidth);b++){same+=similarity[a]?.[b]??0;sameCount++;}
 return sameCount&&crossCount?same/sameCount-cross/crossCount:0;
}
function buildPhraseSsm(features:number[][]):number[][]{return features.map(a=>features.map(b=>Math.max(0,1-cosineDistance(a,b))));}
function phraseBoundaryCandidates(windows:AnalysisWindow[],durationSeconds:number,tempoBpm?:number,downbeatOffsetSeconds=0){
 const {phrases,phraseSeconds}=phraseGridFeatures(windows,durationSeconds,tempoBpm,downbeatOffsetSeconds);
 if(phrases.length<3)return {phrases,phraseSeconds,boundaries:[] as number[]};
 const ssm=buildPhraseSsm(phrases.map(item=>item.features)),novelty=phrases.map((_,index)=>checkerboardNovelty(ssm,index,2));
 const positive=novelty.filter(value=>value>0),threshold=Math.max(.015,median(positive)*.55),peaks:number[]=[];
 for(let i=1;i<phrases.length-1;i++)if(novelty[i]!>=threshold&&novelty[i]!>=novelty[i-1]!&&novelty[i]!>=novelty[i+1]!)peaks.push(i);
 const selected:number[]=[];
 for(const peak of peaks.sort((a,b)=>novelty[b]!-novelty[a]!))if(selected.every(existing=>Math.abs(existing-peak)>=2))selected.push(peak);
 return {phrases,phraseSeconds,boundaries:selected.sort((a,b)=>a-b).slice(0,8).map(index=>phrases[index]!.startSeconds)};
}
function sectionSignature(windows:AnalysisWindow[]):number[]{
 if(!windows.length)return [];
 const mean=(pick:(window:AnalysisWindow)=>number)=>windows.reduce((sum,window)=>sum+pick(window),0)/windows.length;
 const mfcc=Array.from({length:13},(_,i)=>mean(window=>window.mfcc?.[i]??0));
 const chroma=Array.from({length:12},(_,i)=>mean(window=>window.chroma[i]??0));
 const contrast=Array.from({length:6},(_,i)=>mean(window=>window.spectralContrast?.[i]??0));
 const vocal=windows.filter(window=>window.vocalActivity).length/windows.length;
 const vector=[...mfcc.map((value,index)=>value/(index===0?1000:150)),...chroma,...contrast.map(value=>value/40),(mean(window=>window.rmsDbfs)+60)/60,mean(window=>window.midBandRatio),mean(window=>window.harmonicity),mean(window=>window.spectralFlux),mean(window=>window.hnrDb??0)/20,vocal];
 const norm=Math.sqrt(vector.reduce((sum,value)=>sum+value*value,0));
 return norm>EPSILON?vector.map(value=>value/norm):vector;
}

function assignSectionLabels(sections:InferredArrangementSection[],windows:AnalysisWindow[]):void{
 const groups=sections.map(section=>windows.filter(window=>window.startSeconds>=section.startSeconds&&window.startSeconds<section.endSeconds));
 if(sections.length===1){sections[0]!.label="Section 1";return;}
 const totalDuration=sections[sections.length-1]!.endSeconds-sections[0]!.startSeconds;
 const meanEnergy=(group:AnalysisWindow[])=>group.reduce((sum,window)=>sum+window.rmsDbfs,0)/Math.max(1,group.length);
 const vocalShare=(group:AnalysisWindow[])=>group.filter(window=>window.vocalActivity).length/Math.max(1,group.length);
 const first=sections[0]!,last=sections[sections.length-1]!,firstGroup=groups[0]!,lastGroup=groups[groups.length-1]!;
 const introEvidence=first.endSeconds-first.startSeconds<=totalDuration*.16
  &&meanEnergy(firstGroup)<=meanEnergy(groups[1]!)-3&&vocalShare(firstGroup)<=.12;
 const outroEvidence=last.endSeconds-last.startSeconds<=totalDuration*.16
  &&meanEnergy(lastGroup)<=meanEnergy(groups[groups.length-2]!)-4&&vocalShare(lastGroup)<=.12;
 if(introEvidence)first.label="Intro";
 if(outroEvidence)last.label="Outro";
 const inner=sections.map((section,index)=>({section,index,group:groups[index]!})).filter(item=>item.index>0&&item.index<sections.length-1);
 if(!inner.length)return;
 const activity=(group:AnalysisWindow[])=>group.filter(window=>window.vocalActivity).length/Math.max(1,group.length);
 const energy=(group:AnalysisWindow[])=>group.reduce((sum,window)=>sum+window.rmsDbfs,0)/Math.max(1,group.length);
 const clusters:Array<{items:typeof inner;centroid:number[]}>= [];
 for(const item of inner){
  const signature=sectionSignature(item.group);
  const match=clusters.map(cluster=>({cluster,similarity:1-cosineDistance(signature,cluster.centroid)})).sort((x,y)=>y.similarity-x.similarity)[0];
  if(match&&match.similarity>=.86){
   match.cluster.items.push(item);
   const vectors=match.cluster.items.map(entry=>sectionSignature(entry.group));
   match.cluster.centroid=Array.from({length:signature.length},(_,i)=>vectors.reduce((sum,vector)=>sum+(vector[i]??0),0)/vectors.length);
  }else clusters.push({items:[item],centroid:signature});
 }
 const repeated=clusters.filter(cluster=>cluster.items.length>=2);
 const score=(cluster:{items:typeof inner})=>cluster.items.reduce((sum,item)=>sum+activity(item.group)*.65+(energy(item.group)+60)/60*.35,0)/cluster.items.length;
 const chorusCluster=[...repeated].sort((a,b)=>score(b)-score(a))[0];
 const verseCluster=[...repeated].filter(cluster=>cluster!==chorusCluster).sort((a,b)=>score(b)-score(a))[0];
 if(chorusCluster)chorusCluster.items.sort((a,b)=>a.index-b.index).forEach((item,index)=>{item.section.label=index===chorusCluster.items.length-1?"Final Chorus":"Chorus "+(index+1);});
 if(verseCluster)verseCluster.items.sort((a,b)=>a.index-b.index).forEach((item,index)=>{item.section.label="Verse "+(index+1);});
 for(const item of inner){
  if(item.section.label!=="Section "+(item.index+1))continue;
  const a=activity(item.group),e=energy(item.group),previous=inner.find(candidate=>candidate.index===item.index-1),next=inner.find(candidate=>candidate.index===item.index+1);
  const prevDistance=previous?cosineDistance(sectionSignature(item.group),sectionSignature(previous.group)):0;
  const nextDistance=next?cosineDistance(sectionSignature(item.group),sectionSignature(next.group)):0;
  if(next&&chorusCluster?.items.includes(next)&&(a>=.08||e>=(energy(previous?.group??item.group)+2)))item.section.label="Pre-Chorus";
  else if(a<.08&&e< -28)item.section.label="Breakdown";
  else if(item.index>1&&item.index<sections.length-2&&(Math.max(prevDistance,nextDistance)>=.25||a>=.08))item.section.label="Bridge";
 }
}
export function segmentArrangement(windows:AnalysisWindow[],durationSeconds:number,tempoBpm?:number,downbeatOffsetSeconds=0):{
 sections:InferredArrangementSection[];transitions:DetectedArrangementTransition[];sectionEnergyProfile:Array<{startSeconds:number;endSeconds:number;meanRmsDbfs:number|null;normalizedEnergy:number|null}>;
}{
 const duration=Number.isFinite(durationSeconds)&&durationSeconds>0?durationSeconds:0;
 if(!duration)return {sections:[],transitions:[],sectionEnergyProfile:[]};
 if(!windows.length)return {sections:[{index:1,label:"Section 1",startSeconds:0,endSeconds:duration,provisional:true}],transitions:[],sectionEnergyProfile:[{startSeconds:0,endSeconds:duration,meanRmsDbfs:null,normalizedEnergy:null}]};
 const grid=phraseBoundaryCandidates(windows,duration,tempoBpm,downbeatOffsetSeconds),boundaries=[0,...grid.boundaries.filter(time=>time>0&&time<duration),duration];
 const rawSections:InferredArrangementSection[]=boundaries.slice(0,-1).map((start,index)=>({index:index+1,label:"Section "+(index+1),startSeconds:start,endSeconds:boundaries[index+1]!,provisional:true}));
 assignSectionLabels(rawSections,windows);
 const sections:InferredArrangementSection[]=[];
 for(const section of rawSections){const previous=sections[sections.length-1];if(previous&&previous.label===section.label)previous.endSeconds=section.endSeconds;else sections.push({...section,index:sections.length+1});}
 const transitions=sections.slice(1).map((section,index)=>{
  const before=[...windows].reverse().find(window=>window.startSeconds<section.startSeconds),after=windows.find(window=>window.startSeconds>=section.startSeconds);
  let reason:DetectedArrangementTransition["reason"]="Spectral change";
  if(before&&after&&before.vocalActivity!==after.vocalActivity)reason=after.vocalActivity?"Vocal re-entry":"Vocal offset";
  else if(before&&after&&after.rmsDbfs-before.rmsDbfs>=4)reason="Energy rise";
  else if(before&&after&&after.rmsDbfs-before.rmsDbfs<=-4)reason="Energy drop";
  return {id:"T"+(index+1),timestampSeconds:section.startSeconds,fromLabel:sections[index]!.label,toLabel:section.label,reason};
 });
 const sectionEnergyProfile=sections.map(section=>{
  const group=windows.filter(window=>window.startSeconds>=section.startSeconds&&window.startSeconds<section.endSeconds);
  const meanRmsDbfs=group.length?group.reduce((sum,window)=>sum+window.rmsDbfs,0)/group.length:null;
  return {startSeconds:section.startSeconds,endSeconds:section.endSeconds,meanRmsDbfs:meanRmsDbfs===null?null:Number(meanRmsDbfs.toFixed(1)),normalizedEnergy:null as number|null};
 });
 const measured=sectionEnergyProfile.map(item=>item.meanRmsDbfs).filter((value):value is number=>value!==null);
 const minEnergy=measured.length?Math.min(...measured):null,maxEnergy=measured.length?Math.max(...measured):null;
 for(const item of sectionEnergyProfile){
  item.normalizedEnergy=item.meanRmsDbfs===null||minEnergy===null||maxEnergy===null?null:maxEnergy===minEnergy ? 0.5 : Number(((item.meanRmsDbfs-minEnergy)/(maxEnergy-minEnergy)).toFixed(3));
 }
 return {sections,transitions,sectionEnergyProfile};
}

export function applyVocalStemAnalysis(
  arrangement: VocalArrangementAnalysis,
  stem: VocalAnalysisResult,
): VocalArrangementAnalysis {
  if (stem.status !== "analyzed") {
    return {
      ...arrangement,
      vocalSource: "MIXED_MASTER_SIGNAL_PROXY",
      vocalSeparationStatus: stem.status === "insufficient_evidence" ? "INSUFFICIENT_EVIDENCE" : "UNAVAILABLE",
      vocalMethod: "not_run",
      vocalModel: stem.model,
      limitations: [...new Set([...arrangement.limitations, ...stem.limitations])],
    };
  }

  const intervals = stem.activitySegments
    .filter(segment => Number.isFinite(segment.startSeconds) && Number.isFinite(segment.endSeconds) && segment.endSeconds > segment.startSeconds)
    .map(segment => ({ startSeconds: Math.max(0, segment.startSeconds), endSeconds: Math.max(0, segment.endSeconds) }));
  const vocalPresencePct = stem.vocalActivityRatio === null
    ? 0
    : Number((Math.max(0, Math.min(1, stem.vocalActivityRatio)) * 100).toFixed(1));
  const activeWindowCount = Math.round(arrangement.analysisWindowCount * vocalPresencePct / 100);
  const detectedTransitions = arrangement.detectedTransitions.map(transition => {
    const time = transition.timestampSeconds;
    const beforeActive = intervals.some(interval => interval.startSeconds < time && interval.endSeconds > time - 1.2);
    const afterActive = intervals.some(interval => interval.startSeconds < time + 1.2 && interval.endSeconds > time);
    if (!beforeActive && afterActive) {
      const appearedEarlier = intervals.some(interval => interval.endSeconds <= time - 1.2);
      return { ...transition, reason: appearedEarlier ? "Vocal re-entry" as const : "Vocal onset" as const };
    }
    if (beforeActive && !afterActive) return { ...transition, reason: "Vocal offset" as const };
    if (transition.reason === "Vocal onset" || transition.reason === "Vocal re-entry" || transition.reason === "Vocal offset") {
      return { ...transition, reason: "Spectral change" as const };
    }
    return transition;
  });
  const vocalEvents: DetectedArrangementTransition[] = [];
  for (const interval of intervals) {
    const appearedEarlier = intervals.some(other => other.endSeconds <= interval.startSeconds - 1.2);
    if (interval.startSeconds > 0.1 && !detectedTransitions.some(item => Math.abs(item.timestampSeconds - interval.startSeconds) <= 1.2)) {
      vocalEvents.push({
        id: "TV" + (vocalEvents.length + 1),
        timestampSeconds: interval.startSeconds,
        fromLabel: appearedEarlier ? "Vocal break" : "No vocal activity",
        toLabel: appearedEarlier ? "Vocal re-entry" : "Vocal activity",
        reason: appearedEarlier ? "Vocal re-entry" : "Vocal onset",
      });
    }
    const duration = arrangement.inferredSections.at(-1)?.endSeconds ?? interval.endSeconds;
    if (interval.endSeconds < duration - 0.1 && !detectedTransitions.some(item => Math.abs(item.timestampSeconds - interval.endSeconds) <= 1.2)) {
      vocalEvents.push({
        id: "TV" + (vocalEvents.length + 1),
        timestampSeconds: interval.endSeconds,
        fromLabel: "Vocal activity",
        toLabel: "Vocal break",
        reason: "Vocal offset",
      });
    }
  }
  const mergedTransitions = [...detectedTransitions, ...vocalEvents]
    .sort((left, right) => left.timestampSeconds - right.timestampSeconds)
    .slice(0, 32)
    .map((transition, index) => ({ ...transition, id: "T" + (index + 1) }));

  return {
    ...arrangement,
    provenance: "SIGNAL_DERIVED_WITH_OPEN_UNMIX_VOCAL_STEM",
    vocalSource: "SEPARATED_VOCAL_STEM",
    vocalSeparationStatus: "ANALYZED",
    vocalMethod: stem.method,
    vocalModel: stem.model,
    analysisStatus: "MEASURED_SIGNAL",
    vocalActivityStatus: stem.voicePresence === "likely_present"
      ? "SIGNAL_ACTIVITY_DETECTED"
      : stem.voicePresence === "not_detected" ? "LOW_VOCAL_ACTIVITY" : arrangement.vocalActivityStatus,
    vocalPresencePct,
    vocalBandEnergyDbfs: stem.vocalStemRmsDbfs,
    vocalMedianF0Hz: stem.pitch.medianHz,
    vocalF0RangeHz: stem.pitch.lowerHz !== null && stem.pitch.upperHz !== null
      ? { p10: stem.pitch.lowerHz, p90: stem.pitch.upperHz }
      : null,
    vocalActivityIntervals: intervals,
    activeWindowCount,
    detectedTransitions: mergedTransitions,
    analysisReason: "Vocal activity, energy and pitch were measured from a separated Open-Unmix vocal stem. Voice presence is a conservative stem-based interpretation, not a calibrated probability.",
    labelBasis: arrangement.labelBasis + " Vocal activity intervals and vocal transition cues use the separated Open-Unmix stem where analysis completed.",
    limitations: [...new Set([...arrangement.limitations.filter(item => !item.startsWith("No source separation")), ...stem.limitations])],
  };
}

function melFrequency(hz:number):number{return 2595*Math.log10(1+hz/700);}
function inverseMel(mel:number):number{return 700*(Math.pow(10,mel/2595)-1);}
function mfccFromSpectrum(magnitudes:number[],sampleRate:number):number[]{
 const filters=20,minMel=melFrequency(250),maxMel=melFrequency(Math.min(8000,sampleRate/2)),points=Array.from({length:filters+2},(_,i)=>Math.round(inverseMel(minMel+(maxMel-minMel)*i/(filters+1))/(sampleRate/FFT_SIZE)));
 const energies:number[]=[];
 for(let filter=0;filter<filters;filter++){
  const left=points[filter]!,center=points[filter+1]!,right=points[filter+2]!;let energy=0;
  for(let bin=Math.max(1,left);bin<=Math.min(magnitudes.length,right);bin++){
   const weight=bin<=center?(bin-left)/Math.max(1,center-left):(right-bin)/Math.max(1,right-center);
   energy+=(magnitudes[bin-1]??0)**2*Math.max(0,weight);
  }
  energies.push(Math.log(Math.max(EPSILON,energy)));
 }
 return Array.from({length:13},(_,coefficient)=>energies.reduce((sum,value,index)=>sum+value*Math.cos(Math.PI*coefficient*(index+.5)/filters),0));
}
function spectralContrastFromSpectrum(magnitudes:number[],sampleRate:number):number[]{
 const edges=[250,500,1000,2000,3500,5000,8000];
 return Array.from({length:6},(_,band)=>{
  const values:number[]=[];
  for(let index=0;index<magnitudes.length;index++){const hz=(index+1)*sampleRate/FFT_SIZE;if(hz>=edges[band]!&&hz<edges[band+1]!)values.push(magnitudes[index]!);}
  if(!values.length)return 0;
  values.sort((a,b)=>a-b);const low=values[Math.floor((values.length-1)*.05)]!,high=values[Math.floor((values.length-1)*.95)]!;
  return 20*Math.log10(Math.max(EPSILON,high))-20*Math.log10(Math.max(EPSILON,low));
 });
}
function analyzeWindow(samples:Float32Array,start:number,sampleRate:number,previousMagnitudes:number[]|null,previousPreviousMagnitudes:number[]|null):{window:AnalysisWindow;midRmsDbfs:number;magnitudes:number[]}{
 const real=new Float64Array(FFT_SIZE),imag=new Float64Array(FFT_SIZE);let sumSquares=0;
 for(let i=0;i<FFT_SIZE;i++){const value=samples[start+i]??0;sumSquares+=value*value;real[i]=value*(.5-.5*Math.cos(2*Math.PI*i/(FFT_SIZE-1)));}
 fft(real,imag);
 const magnitudes:number[]=[];for(let bin=1;bin<=FFT_SIZE/2;bin++)magnitudes.push(Math.hypot(real[bin]!,imag[bin]!));
 const median3=(a:number,b:number,c:number)=>a>b?(b>c?b:Math.min(a,c)):(a>c?a:Math.min(b,c));
 let totalPower=0,percussivePower=0,midPower=0,flatnessLog=0,flatnessArithmetic=0,bandMagnitude=0,bandWeighted=0,bandPower=0,bandCumulative=0,rolloffHz=3500;
 const chroma=new Array<number>(12).fill(0),harmonicMagnitudes=new Array<number>(magnitudes.length).fill(0);
 for(let index=0;index<magnitudes.length;index++){
  const magnitude=magnitudes[index]!,temporal=median3(magnitude,previousMagnitudes?.[index]??magnitude,previousPreviousMagnitudes?.[index]??magnitude);
  const percussive=median3(magnitudes[Math.max(0,index-1)]??magnitude,magnitude,magnitudes[Math.min(magnitudes.length-1,index+1)]??magnitude);
  const hMask=temporal*temporal/(temporal*temporal+percussive*percussive+EPSILON),harmonic=magnitude*Math.sqrt(Math.max(0,Math.min(1,hMask)));
  harmonicMagnitudes[index]=harmonic;const hz=(index+1)*sampleRate/FFT_SIZE,power=harmonic*harmonic,rawPower=magnitude*magnitude;
  totalPower+=power;percussivePower+=Math.max(0,rawPower-power);
  if(hz>=250&&hz<=3500){midPower+=power;flatnessLog+=Math.log(Math.max(EPSILON,harmonic));flatnessArithmetic+=harmonic;const midi=69+12*Math.log2(hz/440),pitchClass=((Math.round(midi)%12)+12)%12;chroma[pitchClass]=(chroma[pitchClass]??0)+power;bandMagnitude+=harmonic;bandWeighted+=hz*harmonic;bandPower+=power;}
 }
 const binsInBand=Math.max(1,Math.floor(3500/(sampleRate/FFT_SIZE))-Math.ceil(250/(sampleRate/FFT_SIZE)));
 const flatness=flatnessArithmetic>EPSILON?Math.exp(flatnessLog/binsInBand)/(flatnessArithmetic/binsInBand):1;
 const harmonicity=Math.max(0,Math.min(1,1-flatness)),midBandRatio=totalPower>EPSILON?midPower/totalPower:0,hnrDb=10*Math.log10(Math.max(EPSILON,totalPower)/Math.max(EPSILON,percussivePower));
 const rms=Math.sqrt(sumSquares/FFT_SIZE),midRms=rms*Math.sqrt(midBandRatio),midRmsDbfs=20*Math.log10(Math.max(EPSILON,midRms)),rmsDbfs=20*Math.log10(Math.max(EPSILON,rms));
 const spectralCentroidHz=bandMagnitude>EPSILON?bandWeighted/bandMagnitude:0;
 for(let index=0;index<harmonicMagnitudes.length;index++){const hz=(index+1)*sampleRate/FFT_SIZE;if(hz<250||hz>3500)continue;bandCumulative+=harmonicMagnitudes[index]!**2;if(bandCumulative>=bandPower*.85){rolloffHz=hz;break;}}
 const spectralFlux=previousMagnitudes&&previousMagnitudes.length===magnitudes.length?magnitudes.reduce((sum,value,index)=>sum+Math.max(0,value-previousMagnitudes[index]!),0)/Math.max(EPSILON,magnitudes.reduce((sum,value)=>sum+value,0)):0;
 const chromaNorm=Math.sqrt(chroma.reduce((sum,value)=>sum+value*value,0)),normalizedChroma=chromaNorm>EPSILON?chroma.map(value=>value/chromaNorm):chroma;
 const vocalActivity=midBandRatio>=.12&&midRmsDbfs>=-48&&harmonicity>=.48&&hnrDb>=3&&spectralCentroidHz>=300&&spectralCentroidHz<=3400&&rolloffHz<=3400;
 const mfcc=mfccFromSpectrum(harmonicMagnitudes,sampleRate),spectralContrast=spectralContrastFromSpectrum(harmonicMagnitudes,sampleRate);
 return {window:{startSeconds:start/sampleRate,endSeconds:(start+FFT_SIZE)/sampleRate,rmsDbfs,midBandRatio,harmonicity,spectralFlux,chroma:normalizedChroma,vocalActivity,midBandRmsDbfs:midRmsDbfs,spectralCentroidHz,spectralRolloffHz:rolloffHz,mfcc,spectralContrast,hnrDb},midRmsDbfs,magnitudes};
}
function hasSyllabicModulation(windows:AnalysisWindow[],center:number):boolean{
 const half=16,start=Math.max(0,center-half),end=Math.min(windows.length,center+half+1),envelope=windows.slice(start,end).map(window=>window.midBandRmsDbfs===undefined?0:Math.pow(10,window.midBandRmsDbfs/20));
 if(envelope.length<18)return false;
 const mean=envelope.reduce((sum,value)=>sum+value,0)/envelope.length,signal=envelope.map(value=>value-mean),energy=signal.reduce((sum,value)=>sum+value*value,0);
 if(energy<1e-10)return false;
 let best=0;for(let lag=2;lag<=8;lag++){let cross=0,left=0,right=0;for(let i=0;i<signal.length-lag;i++){cross+=signal[i]!*signal[i+lag]!;left+=signal[i]!**2;right+=signal[i+lag]!**2;}best=Math.max(best,cross/Math.sqrt(Math.max(EPSILON,left*right)));}
 return best>=.18;
}

/** Stable pipeline entry point for vocal/section report data; no stem or render worker is invoked. */
export function buildVocalAndSectionPageData(samples: Float32Array, sampleRate: number, channels = 1, tempoBpm?: number, downbeatOffsetSeconds = 0): VocalArrangementAnalysis {
  return analyzeVocalArrangement(samples, sampleRate, channels, tempoBpm, downbeatOffsetSeconds);
}

/**
 * Zero-cost whole-master signal analysis. Vocal-band activity and F0 are
 * inferred proxies: periodic instruments can satisfy the same thresholds.
 */
export function analyzeVocalArrangement(samples: Float32Array, sampleRate: number, channels = 1, tempoBpm?: number, downbeatOffsetSeconds = 0): VocalArrangementAnalysis {
  const empty = (durationSeconds: number, reason: string): VocalArrangementAnalysis => ({
    schemaVersion: "1.0.0", provenance: "SIGNAL_DERIVED_NO_STEM_WORKER",
    method: "WINDOWED_FFT_MID_BAND_SALIENCE_AND_AUTOCORRELATION",
    analysisStatus: "INSUFFICIENT_SIGNAL", vocalActivityStatus: "LOW_VOCAL_ACTIVITY",
    vocalPresencePct: 0, vocalBandEnergyDbfs: null, vocalMedianF0Hz: null, vocalF0RangeHz: null,
    vocalActivityIntervals: [],
    inferredSections: durationSeconds > 0 ? [{ index: 1, label: "Section 1", startSeconds: 0, endSeconds: durationSeconds, provisional: true }] : [],
    detectedTransitions: [], analysisWindowCount: 0, activeWindowCount: 0,
    analysisReason: reason, labelBasis: "No reliable windowed signal was available; no section names are asserted.",
    limitations: ["Signal-derived vocal-band activity is not proof of human vocals or a separated vocal stem."],
  });
  if (!Number.isFinite(sampleRate) || sampleRate < 4_000 || samples.length < FFT_SIZE) {
    const duration = Number.isFinite(sampleRate) && sampleRate > 0 ? samples.length / sampleRate : 0;
    return empty(duration, "Insufficient PCM duration or sample rate for windowed vocal-band analysis.");
  }
  const prepared = monoPcm(samples, sampleRate, channels);
  const mono = prepared.samples, rate = prepared.sampleRate;
  const durationSeconds = mono.length / rate;
  if (mono.length < FFT_SIZE) return empty(durationSeconds, "Insufficient PCM after channel downmixing.");
  const windows: AnalysisWindow[] = [];
  let previousMagnitudes: number[] | null = null;
  let previousPreviousMagnitudes: number[] | null = null;
  const midPowers: number[] = [];
  const pitchStarts: number[] = [];
  for (let start = 0; start + FFT_SIZE <= mono.length; start += HOP_SIZE) {
    const result = analyzeWindow(mono, start, rate, previousMagnitudes, previousPreviousMagnitudes);
    windows.push(result.window);
    previousPreviousMagnitudes = previousMagnitudes;
    previousMagnitudes = result.magnitudes;
    midPowers.push(Math.pow(10, result.midRmsDbfs / 20) ** 2);
  }
  for(let index=0;index<windows.length;index++)if(windows[index]!.vocalActivity&&!hasSyllabicModulation(windows,index))windows[index]!.vocalActivity=false;
  const activeIndices=windows.map((window,index)=>window.vocalActivity?index:-1).filter(index=>index>=0);
  const selectedIndices=activeIndices.length<=MAX_PITCH_FRAMES?activeIndices:Array.from({length:MAX_PITCH_FRAMES},(_,index)=>activeIndices[Math.floor(index*(activeIndices.length-1)/(MAX_PITCH_FRAMES-1))]!);
  const pitchTrack=selectedIndices.map(index=>({index,start:index*HOP_SIZE,hz:frameF0(mono,index*HOP_SIZE,rate)})).filter((item):item is {index:number;start:number;hz:number}=>item.hz!==null&&item.hz>=80&&item.hz<=450);
  const stablePitchTrack=pitchTrack.filter(item=>pitchTrack.some(other=>other.index!==item.index&&Math.abs(other.index-item.index)<=48&&Math.abs(other.hz-item.hz)<=80));
  if(stablePitchTrack.length>=2)for(const item of stablePitchTrack)pitchStarts.push(item.start);
  else for(const index of activeIndices)windows[index]!.vocalActivity=false;
  const intervals = detectVocalActivityIntervals(windows, durationSeconds, 1.2);
  const activeWindowCount = windows.filter(window=>window.vocalActivity).length;
  const vocalPresencePct = windows.length ? Number((activeWindowCount / windows.length * 100).toFixed(1)) : 0;
  const totalMidPower = midPowers.reduce((sum, value) => sum + value, 0);
  const midRms = midPowers.length && totalMidPower > EPSILON ? Math.sqrt(totalMidPower / midPowers.length) : null;
  const vocalBandEnergyDbfs = midRms === null ? null : Number((20 * Math.log10(Math.max(EPSILON, midRms))).toFixed(1));
  const pitches = pitchStarts.map(start => frameF0(mono, start, rate)).filter((value): value is number => value !== null);
  const vocalMedianF0Hz = percentile(pitches, 0.5);
  const p10 = percentile(pitches, 0.1), p90 = percentile(pitches, 0.9);
  const f0Range = p10 !== null && p90 !== null ? { p10: Number(p10.toFixed(1)), p90: Number(p90.toFixed(1)) } : null;
  const arrangement = segmentArrangement(windows, durationSeconds, tempoBpm, downbeatOffsetSeconds);
  const activityDetected = activeWindowCount > 0;
  return {
    schemaVersion: "1.0.0", provenance: "SIGNAL_DERIVED_NO_STEM_WORKER",
    method: "WINDOWED_FFT_MID_BAND_SALIENCE_AND_AUTOCORRELATION",
    analysisStatus: "MEASURED_SIGNAL",
    vocalActivityStatus: activityDetected ? "SIGNAL_ACTIVITY_DETECTED" : "LOW_VOCAL_ACTIVITY",
    vocalPresencePct, vocalBandEnergyDbfs,
    vocalMedianF0Hz: vocalMedianF0Hz === null ? null : Number(vocalMedianF0Hz.toFixed(1)),
    vocalF0RangeHz: f0Range,
    vocalActivityIntervals: intervals,
    inferredSections: arrangement.sections,
    detectedTransitions: arrangement.transitions,
    sectionEnergyProfile: arrangement.sectionEnergyProfile,
    analysisWindowCount: windows.length, activeWindowCount,
    analysisReason: activityDetected
      ? "Percentage counts windows exceeding provisional 250–3500 Hz band-salience and spectral-harmonicity thresholds; it is not a calibrated probability of human vocals."
      : "No windows crossed the provisional 250–3500 Hz salience and harmonicity thresholds; vocal-band activity is low or undetermined.",
    labelBasis: "Section boundaries use windowed spectral-flux novelty, RMS level changes, chroma movement and vocal-band activity changes. Intro/Outro labels require short edge sections plus measured energy and vocal-state evidence; repeated-section labels remain provisional hypotheses.",
    limitations: [
      "Vocal-band activity and 70–500 Hz F0 candidates are inferred from the mixed uploaded master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
      "No source separation or human-voice classifier is used; singing versus rap, lead versus backing, singer count, lyrics and delivery quality are not determined.",
      "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation.",
    ],
  };
}
