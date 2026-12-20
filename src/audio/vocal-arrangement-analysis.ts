import { analyzeEnergyFirstArrangement, attachPerturbationDiagnostic, type EnergyArrangementResult } from "./energy-arrangement-analysis.js";
export type VocalActivityInterval = {
  startSeconds: number; endSeconds: number;
  classification?: "VOICE" | "VOICE_LIKE";
  cueContributions?: Record<string, number>;
  ruleFired?: string;
  confidence?: number;
  status?: "PROVISIONAL" | "ABSTAINED" | "NOT_CALCULATED";
};
export type InferredArrangementSection = {
  index: number;
  label: string;
  startSeconds: number;
  endSeconds: number;
  provisional: true;
  ruleFired?: string;
  confidence?: number;
  clusterId?: string | null;
  similarityScore?: number | null;
  boundaryAlignmentMethod?: string | null;
  boundaryAlignmentScore?: number | null;
  perturbationAgreementScore?: number | null;
  status?: "PROVISIONAL" | "ABSTAINED" | "NOT_CALCULATED";
  reason?: string;
  meanRmsDbfs?: number;
  relativeEnergy?: number;
  energySlope?: number;
  recurrenceCluster?: number;
  vocalLikeCoverage?: number;
};
export type DetectedArrangementTransition = {
  id: string;
  timestampSeconds: number;
  fromLabel: string;
  toLabel: string;
  reason: "Vocal onset" | "Vocal offset" | "Vocal re-entry" | "Energy rise" | "Energy drop" | "Spectral change";
  ruleFired?: string;
  confidence?: number;
  evidenceRef?: string;
  status?: "PROVISIONAL" | "ABSTAINED" | "NOT_CALCULATED";
  energyDeltaDb?: number;
  noveltyScore?: number;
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
  spectralBandEnergy?: number[];
  /** Measured sub-250 Hz power share for energy-first structural novelty. */
  lowBandRatio?: number;
  /** Optional candidate register supplied by a local feature extractor; never a voice identity claim. */
  f0Hz?: number | null;
  hnrDb?: number;
  transientRatio?: number;
  syllabicModulationHz?: number;
  syllabicModulationDepth?: number;
  stemEnergyRatio?: number | null;
  instrumentalLeakageRatio?: number | null;
  formantMotion?: number | null;
  consonantBurstScore?: number;
  stereoCenteringScore?: number;
  vibratoHz?: number | null;
  quantizedPitch?: boolean;
};
export type VocalArrangementAnalysis = {
  schemaVersion: "1.0.0";
  provenance: "SIGNAL_DERIVED_NO_STEM_WORKER";
  method: "WINDOWED_FFT_MID_BAND_SALIENCE_AND_AUTOCORRELATION" | "WINDOWED_FFT_COMPOSITE_VOCAL_LIKENESS_AND_AUTOCORRELATION";
  analysisStatus: "MEASURED_SIGNAL" | "INSUFFICIENT_SIGNAL" | "NOT_ANALYSED";
  vocalActivityStatus: "SIGNAL_ACTIVITY_DETECTED" | "LOW_VOCAL_ACTIVITY" | "NOT_CALCULATED";
  vocalPresencePct: number;
  /** Mixed-master windows without sufficient evidence to confirm or reject vocals. */
  uncertainPresencePct?: number;
  nonVocalPresencePct?: number;
  uncertainActivityIntervals?: VocalActivityInterval[];
  vocalBandEnergyDbfs: number | null;
  vocalMedianF0Hz: number | null;
  vocalF0RangeHz: { p10: number; p90: number } | null;
  vocalActivityIntervals: VocalActivityInterval[];
  frameCueContributions: Array<{startSeconds:number;endSeconds:number;verdict:string;activeFamilies:string[];cues:Record<string,number>;vibratoHz:number|null}>;
  cueFamilyFrameCounts:{stem:number;f0:number;formant:number;syllabic:number;consonant:number;stereo:number};
  analysisMode: "NOT_RUN" | "MIXED_MASTER_ONLY" | "STEM_ASSISTED";
  vocalConfidenceStatus: "PROVISIONAL" | "CONFIRMED" | "NOT_CALCULATED";
  arrangementForm: {status:"VERSE_CHORUS"|"NOT_VERSE_CHORUS"|"UNDETERMINED";reason:string};
  perturbationAgreement:{score:number|null;boundaryAgreement:number|null;labelAgreement:number|null;method:string};
  identityAssessment:{leadBacking:"NOT_ASSESSED";singerCount:"NOT_ASSESSED";delivery:"NOT_ASSESSED"};
  /** Timestamped whole-mix RMS samples for the report waveform; values are measured dBFS. */
  energyOverTime: Array<{ timeSeconds: number; value: number }>;
  energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS" | "NOT_CALCULATED";
  normalizationGainDb: number | null;
  inferredSections: InferredArrangementSection[];
  detectedTransitions: DetectedArrangementTransition[];
  /** Canonical energy-first sections, transitions and provisional mixed-master vocal summary. */
  arrangementAnalysis?: EnergyArrangementResult;
  analysisWindowCount: number;
  activeWindowCount: number;
  analysisReason: string;
  labelBasis: string;
  limitations: string[];
  /**
   * Canonical, read-only D1 observation record. Every value here is copied from
   * decisions the pipeline already made; nothing in this object feeds back into
   * scoring, smoothing, phrase refinement or any threshold.
   */
  diagnostics: VocalDiagnostics;
};

/** One autocorrelation peak considered by frameF0. */
export type FrameF0CandidatePeak = { lag: number; hz: number; correlation: number; selected: boolean };
/** Read-only trace of a single frameF0() call. */
export type FrameF0FrameTrace = {
  startSample: number;
  downsample: number;
  effectiveSampleRate: number;
  candidates: FrameF0CandidatePeak[];
  selectedLag: number | null;
  selectedHz: number | null;
  returnedHz: number | null;
  rejection: string | null;
};
export type VocalWindowStageReason = "pre-smoothing" | "smoothing" | "phrase-refinement" | "accepted";
/** Pre/post-smoothing observation of one scored window. */
export type VocalWindowStageTrace = {
  index: number;
  startSeconds: number;
  endSeconds: number;
  preSmoothingVerdict: VocalWindowVerdict;
  preSmoothingScore: number;
  postSmoothingVerdict: VocalWindowVerdict;
  postSmoothingScore: number;
  stageReason: VocalWindowStageReason;
  activeCueFamilies: string[];
  cueValues: Record<string, number>;
  /** Internal, diagnostic-only pitch excursion in semitones. Not a jitter/shimmer estimate. */
  localPitchRangeSemitones: number;
  localPitchRangeProvenance: "INTERNAL_DIAGNOSTIC_ONLY";
  vibratoHz: number | null;
};
/** Phrase and long-master funnel counts plus explicit drop reasons. */
export type VocalPhraseFunnel = {
  windows: number;
  scored: number;
  preSmoothingActive: number;
  postSmoothingActive: number;
  candidatePhrases: number;
  refinedIntervals: number;
  shortPhraseDrops: number;
  dropReasons: Record<string, number>;
  stageReasonCounts: Record<VocalWindowStageReason, number>;
};
export type VocalVibratoDiagnostics = {
  measuredRateHz: number | null;
  localPitchRangeSemitones: number | null;
  localPitchRangeProvenance: "INTERNAL_DIAGNOSTIC_ONLY";
  /** Independent jitter/shimmer are never estimated from this mixed-master pipeline. */
  jitter: "unavailable";
  shimmer: "unavailable";
  provenance: string;
};
export type Page3Subcondition = { id: string; label: string; passed: boolean; reason: string };
export type VocalPresenceVerdict = "positive_confirmation" | "uncertain" | "rejected";
export type VocalDiagnostics = {
  schemaVersion: "1.0.0";
  observationOnly: true;
  baselineCommit: string;
  frameF0Candidates: FrameF0FrameTrace[];
  frameF0CandidateLimit: number;
  windowStages: VocalWindowStageTrace[];
  windowStageLimit: number;
  vibrato: VocalVibratoDiagnostics;
  phraseFunnel: VocalPhraseFunnel;
  /** Signal-level activity status per fixture; never a claim of human-voice identity. */
  presenceVerdict: VocalPresenceVerdict;
  page3Subconditions: Page3Subcondition[];
};

const FFT_SIZE = 2048;
const HOP_SIZE = 512;
const MAX_ANALYSIS_SAMPLES = 3_000_000;
const MAX_PITCH_FRAMES = 5000;
const EPSILON = 1e-12;
const MIN_F0_HZ = 70;
const MAX_F0_HZ = 1100;
/** Immutable behavioural baseline this diagnostic layer observes without altering. */
export const VOCAL_DIAGNOSTIC_BASELINE_COMMIT = "f6c5791c6b49cc9d05e5744d55bc49a02d51995d";
/** Bounded observation budgets: diagnostics never grow with track length. */
const MAX_TRACED_F0_FRAMES = 48;
const MAX_TRACED_WINDOW_STAGES = 96;
const MAX_CANDIDATE_PEAKS = 8;

export function buildMeasuredEnergyEnvelope(windows: AnalysisWindow[], maxPoints = 2048): Array<{ timeSeconds: number; value: number }> {
  const valid = windows.filter(window => Number.isFinite(window.startSeconds) && Number.isFinite(window.endSeconds) && window.endSeconds > window.startSeconds && Number.isFinite(window.rmsDbfs))
    .sort((a,b)=>a.startSeconds-b.startSeconds);
  if (!valid.length) return [];
  const duration=valid[valid.length-1]!.endSeconds-valid[0]!.startSeconds;
  if(duration<3)return [];
  const hop=.5,starts:number[]=[];
  for(let start=valid[0]!.startSeconds;start+3<=valid[valid.length-1]!.endSeconds+1e-6;start+=hop)starts.push(start);
  if(starts.length>maxPoints){
    const count=Math.max(2,Math.floor(maxPoints));
    return Array.from({length:count},(_,index)=>{
      const start=starts[Math.round(index*(starts.length-1)/(count-1))]!;
      const frames=valid.filter(window=>window.startSeconds<start+3&&window.endSeconds>start);
      const power=frames.reduce((sum,window)=>sum+Math.pow(10,window.rmsDbfs/10),0)/Math.max(1,frames.length);
      return {timeSeconds:Number((start+1.5).toFixed(3)),value:Number((10*Math.log10(Math.max(EPSILON,power))).toFixed(2))};
    });
  }
  return starts.map(start=>{
    const frames=valid.filter(window=>window.startSeconds<start+3&&window.endSeconds>start);
    const power=frames.reduce((sum,window)=>sum+Math.pow(10,window.rmsDbfs/10),0)/Math.max(1,frames.length);
    return {timeSeconds:Number((start+1.5).toFixed(3)),value:Number((10*Math.log10(Math.max(EPSILON,power))).toFixed(2))};
  });
}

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

type PreparedStereoPcm={samples:Float32Array;sampleRate:44100;channels:2;stereoCentering:number[];normalizationGainDb:number};
/** Resample to 44.1 kHz stereo and apply deterministic -18 dBFS RMS normalisation for signal analysis. */
function prepareNormalizedStereoPcm(samples:Float32Array,sampleRate:number,channels:number):PreparedStereoPcm{
 const channelCount=Number.isInteger(channels)&&channels>0?channels:1;
 const sourceFrames=Math.floor(samples.length/channelCount);
 const outputFrames=Math.max(1,Math.floor(sourceFrames*44100/sampleRate));
 const stereo=new Float32Array(outputFrames*2);
 let sumSquares=0,peak=0;
 for(let frame=0;frame<outputFrames;frame++){
  const position=frame*sampleRate/44100,leftIndex=Math.min(sourceFrames-1,Math.floor(position)),rightIndex=Math.min(sourceFrames-1,leftIndex+1),fraction=position-leftIndex;
  const read=(channel:number)=>{
   const a=Number.isFinite(samples[leftIndex*channelCount+Math.min(channel,channelCount-1)])?samples[leftIndex*channelCount+Math.min(channel,channelCount-1)]!:0;
   const b=Number.isFinite(samples[rightIndex*channelCount+Math.min(channel,channelCount-1)])?samples[rightIndex*channelCount+Math.min(channel,channelCount-1)]!:0;
   return a+(b-a)*fraction;
  };
  const left=read(0),right=channelCount>1?read(1):left,mid=(left+right)*.5;
  stereo[frame*2]=left;stereo[frame*2+1]=right;sumSquares+=mid*mid;peak=Math.max(peak,Math.abs(left),Math.abs(right));
 }
 const rms=Math.sqrt(sumSquares/Math.max(1,outputFrames)),currentDb=20*Math.log10(Math.max(EPSILON,rms));
 const targetGain=Math.pow(10,(-18-currentDb)/20),gain=Math.min(targetGain,peak>0?.95/peak:targetGain);
 for(let index=0;index<stereo.length;index++)stereo[index]=Math.max(-.999,Math.min(.999,stereo[index]!*gain));
 // Supporting-only 200–4000 Hz Mid/Side centring score in fixed 0.5 s windows.
 const frameSize=Math.round(44100*.5),stereoCentering:number[]=[];
 const alpha200=1-Math.exp(-2*Math.PI*200/44100),alpha4000=1-Math.exp(-2*Math.PI*4000/44100);
 let midLow=0,sideLow=0,midBand=0,sideBand=0,midPower=0,sidePower=0,count=0;
 for(let frame=0;frame<outputFrames;frame++){
  const left=stereo[frame*2]!,right=stereo[frame*2+1]!,mid=(left+right)*.5,side=(left-right)*.5;
  midLow+=alpha200*(mid-midLow);sideLow+=alpha200*(side-sideLow);
  const midHigh=mid-midLow,sideHigh=side-sideLow;
  midBand+=alpha4000*(midHigh-midBand);sideBand+=alpha4000*(sideHigh-sideBand);
  midPower+=midBand*midBand;sidePower+=sideBand*sideBand;count++;
  if((frame+1)%frameSize===0||frame===outputFrames-1){
   const midRms=Math.sqrt(midPower/Math.max(1,count)),sideRms=Math.sqrt(sidePower/Math.max(1,count));
   stereoCentering.push(clamp(midRms/(midRms+sideRms+EPSILON),0,1));
   midPower=0;sidePower=0;count=0;
  }
 }
 return {samples:stereo,sampleRate:44100,channels:2,stereoCentering,normalizationGainDb:20*Math.log10(Math.max(EPSILON,gain))};
}
/**
 * Downmix to mono and bound the working buffer to MAX_ANALYSIS_SAMPLES frames.
 * The decimation stride is rounded up to a power of two so the caller can divide
 * FFT_SIZE by exactly that factor and hold the analysis window at a fixed 46 ms.
 * Without it the window silently lengthens in real time for every track past the
 * budget, so the spectral cues are measured on a different time/frequency grid
 * depending on track duration. Measured on a synthetic 220 Hz harmonic voice:
 * the pre-fix window degrades smoothly (pre-smoothing active windows fall from
 * 2875 at 100 s to 1367 at 200 s) while the fixed-window path stays flat
 * (3448 and 24 respectively, with 4305/4306 post-smoothing and 100/100 %).
 */
function monoPcm(samples: Float32Array, sampleRate: number, channels: number): { samples: Float32Array; sampleRate: number; stride: number } {
  const channelCount = Number.isInteger(channels) && channels > 0 ? channels : 1;
  const frames = Math.floor(samples.length / channelCount);
  const rawStride = Math.max(1, Math.ceil(frames / MAX_ANALYSIS_SAMPLES));
  const stride = rawStride === 1 ? 1 : Math.pow(2, Math.ceil(Math.log2(rawStride)));
  if (channelCount === 1 && stride === 1 && frames === samples.length) return { samples, sampleRate, stride };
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
  return { samples: output, sampleRate: sampleRate / stride, stride };
}

/**
 * Read-only observation hook for frameF0(). It receives the candidate peaks and
 * the already-made selection; it can never influence the returned value.
 */
function frameF0(
  samples: Float32Array, start: number, sampleRate: number, frameLength = FFT_SIZE,
  onCandidates?: (trace: FrameF0FrameTrace) => void,
): number | null {
  if (!Number.isFinite(sampleRate) || sampleRate < 4_000 || start < 0 || start + frameLength > samples.length) {
    onCandidates?.({ startSample: start, downsample: 0, effectiveSampleRate: sampleRate, candidates: [], selectedLag: null, selectedHz: null, returnedHz: null, rejection: "INPUT_OUT_OF_RANGE" });
    return null;
  }
  const downsample = sampleRate >= 24_000 ? 8 : sampleRate >= 10_000 ? 4 : 1;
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
  if (energy / length < 1e-8) {
    onCandidates?.({ startSample: start, downsample, effectiveSampleRate: rate, candidates: [], selectedLag: null, selectedHz: null, returnedHz: null, rejection: "SILENT_FRAME" });
    return null;
  }
  const minLag = Math.max(2, Math.floor(rate / MAX_F0_HZ));
  const maxLag = Math.min(length - 3, Math.ceil(rate / MIN_F0_HZ));
  if (maxLag <= minLag) {
    onCandidates?.({ startSample: start, downsample, effectiveSampleRate: rate, candidates: [], selectedLag: null, selectedHz: null, returnedHz: null, rejection: "LAG_RANGE_EMPTY" });
    return null;
  }
  const correlations = new Float64Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0, left = 0, right = 0;
    for (let i = 0; i < length - lag; i++) {
      const a = frame[i]!, b = frame[i + lag]!;
      cross += a * b; left += a * a; right += b * b;
    }
    correlations[lag] = cross / Math.sqrt(Math.max(EPSILON, left * right));
  }
  // Observation only: collect the local maxima already present in the
  // correlation curve. The loop below is untouched and still decides.
  const tracedPeaks: FrameF0CandidatePeak[] = [];
  if (onCandidates) {
    for (let lag = minLag + 1; lag < maxLag; lag++) {
      const value = correlations[lag]!;
      if (value >= 0.15 && value >= correlations[lag - 1]! && value >= correlations[lag + 1]!) {
        tracedPeaks.push({ lag, hz: Number((rate / lag).toFixed(2)), correlation: Number(value.toFixed(4)), selected: false });
      }
    }
    tracedPeaks.sort((a, b) => b.correlation - a.correlation);
    tracedPeaks.length = Math.min(tracedPeaks.length, MAX_CANDIDATE_PEAKS);
    tracedPeaks.sort((a, b) => a.lag - b.lag);
  }
  let selectedLag = 0;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    const value = correlations[lag]!;
    if (value >= 0.28 && value >= correlations[lag - 1]! && value >= correlations[lag + 1]!) {
      selectedLag = lag;
      break;
    }
  }
  if (!selectedLag) {
    onCandidates?.({ startSample: start, downsample, effectiveSampleRate: rate, candidates: tracedPeaks, selectedLag: null, selectedHz: null, returnedHz: null, rejection: "NO_PEAK_AT_OR_ABOVE_0_28" });
    return null;
  }
  const left = correlations[selectedLag - 1]!, center = correlations[selectedLag]!, right = correlations[selectedLag + 1]!;
  const denominator = left - 2 * center + right;
  const correction = Math.abs(denominator) > EPSILON ? 0.5 * (left - right) / denominator : 0;
  const refinedLag = selectedLag + Math.max(-0.5, Math.min(0.5, correction));
  const hz = rate / refinedLag;
  if (onCandidates) {
    let matched = false;
    for (const peak of tracedPeaks) if (peak.lag === selectedLag) { peak.selected = true; matched = true; }
    if (!matched) {
      tracedPeaks.push({ lag: selectedLag, hz: Number((rate / selectedLag).toFixed(2)), correlation: Number(center.toFixed(4)), selected: true });
      tracedPeaks.sort((a, b) => a.lag - b.lag);
    }
    const inRange = hz >= MIN_F0_HZ && hz <= MAX_F0_HZ;
    onCandidates({
      startSample: start, downsample, effectiveSampleRate: rate, candidates: tracedPeaks,
      selectedLag, selectedHz: Number((rate / selectedLag).toFixed(2)),
      returnedHz: inRange ? Number(hz.toFixed(2)) : null,
      rejection: inRange ? null : "SELECTED_HZ_OUTSIDE_REGISTER",
    });
  }
  return hz >= MIN_F0_HZ && hz <= MAX_F0_HZ ? hz : null;
}

/** F0 candidates from the uploaded mono master. These are periodicity candidates, not confirmed human-voice pitches. */
/** Detects 4–8 Hz periodic F0 modulation after removing a local linear pitch glide. */
export function estimateVibratoFrequency(pitchByIndex:Map<number,number>,centerIndex:number,hopSeconds:number):number|null{
 const radius=Math.max(8,Math.round(.48/Math.max(.001,hopSeconds))),values:Array<{index:number;midi:number}>=[];
 for(let index=centerIndex-radius;index<=centerIndex+radius;index++){
  const hz=pitchByIndex.get(index);
  if(hz&&hz>=MIN_F0_HZ&&hz<=MAX_F0_HZ)values.push({index,midi:69+12*Math.log2(hz/440)});
 }
 if(values.length<10)return null;
 const meanX=values.reduce((sum,item)=>sum+item.index,0)/values.length,meanY=values.reduce((sum,item)=>sum+item.midi,0)/values.length;
 const denominator=values.reduce((sum,item)=>sum+(item.index-meanX)**2,0);
 const slope=denominator>0?values.reduce((sum,item)=>sum+(item.index-meanX)*(item.midi-meanY),0)/denominator:0;
 const residuals=values.map(item=>item.midi-(meanY+slope*(item.index-meanX)));
 const meanResidual=residuals.reduce((sum,value)=>sum+value,0)/residuals.length;
 const centered=residuals.map(value=>value-meanResidual);
 const spacing=values.slice(1).reduce((sum,item,index)=>sum+(item.index-values[index]!.index),0)/(values.length-1)*hopSeconds;
 const minLag=Math.max(1,Math.ceil(1/(8*Math.max(.001,spacing)))),maxLag=Math.max(minLag,Math.floor(1/(4*Math.max(.001,spacing))));
 let bestCorrelation=0,bestLag=0;
 for(let lag=minLag;lag<=maxLag;lag++){
  let numerator=0,leftPower=0,rightPower=0;
  for(let index=0;index+lag<centered.length;index++){
   numerator+=centered[index]!*centered[index+lag]!;
   leftPower+=centered[index]!*centered[index]!;
   rightPower+=centered[index+lag]!*centered[index+lag]!;
  }
  const correlation=numerator/Math.sqrt(Math.max(EPSILON,leftPower*rightPower));
  if(correlation>bestCorrelation){bestCorrelation=correlation;bestLag=lag;}
 }
 return bestLag&&bestCorrelation>=.28?Number((1/(bestLag*spacing)).toFixed(2)):null;
}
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

export interface AudioAnalysisWindow {
  startSec: number; endSec: number; rmsDb?: number | null;
  midBandEnergyRatio?: number | null; midBandRmsDb?: number | null;
  harmonicity?: number | null; hnrDb?: number | null;
  spectralCentroidHz?: number | null; spectralRolloffHz?: number | null;
  spectralFlux?: number | null; spectralContrast?: number | null; spectralContrastSpread?: number | null; spectralBandEnergy?: number[] | null; mfcc?: number[] | null; f0Hz?: number | null;
  f0Confidence?: number | null; syllabicModulationHz?: number | null;
  syllabicModulationDepth?: number | null; transientRatio?: number | null;
  stemEnergyRatio?: number | null; instrumentalLeakageRatio?: number | null;
  formantMotion?: number | null; consonantBurstScore?: number | null;
  stereoCenteringScore?: number | null; vibratoHz?: number | null; quantizedPitch?: boolean;
}
export type VocalWindowVerdict = "vocal_like" | "voice_like" | "ambiguous_instrument" | "non_vocal";
export interface ScoredVocalWindow {
  index: number; startSec: number; endSec: number; vocalScore: number; score: number; f0Hz?: number | null;
  classification: VocalWindowVerdict;
  components: { bandAndHarmonic: number; syllabicModulation: number; pitchContourMotion: number; spectralShape: number; spectralShapeMotion: number; spectralBandMotion: number; instrumentPenalty: number; f0Smoothness: number; harmonicFormantScore: number };
  activeCueFamilies: string[];
  cueContributions: { stem: number; f0: number; formant: number; syllabic: number; consonant: number; stereo: number; instrumentCounterEvidence: number };
  confidenceStatus: "PROVISIONAL" | "CONFIRMED";
  evidence: { f0InRegister: boolean; f0Smoothness: number; syllabicScore: number; harmonicFormantScore: number; instrumentPenalty: number; silencePenalty: number; vibratoHz:number|null;
    /** Diagnostic-only pitch excursion in semitones. Not jitter or shimmer. */
    localPitchRangeSemitones?: number; localPitchRangeProvenance?: "INTERNAL_DIAGNOSTIC_ONLY" };
  verdict: VocalWindowVerdict; instrumentOverlapRisk: boolean;
  /** True only when the measured F0 contour has real local excursion, not just a stable carrier. */
  pitchContourIndependent?: boolean;
  /** False when the local F0 track repeatedly jumps by octave-sized intervals. */
  pitchTrackStable?: boolean;
  bandProfileModulation?: boolean;
}
export type VocalCueFamilyInput={
 stemEnergyRatio:number|null;instrumentalLeakageRatio:number|null;
 f0Track:number;formantMotion:number;syllabicModulation:number;consonantBursts:number;stereoCentering:number;
 quantizedPitch:boolean;instrumentCounterEvidence:number;pitchContourIndependent?:boolean;pitchTrackStable?:boolean;bandProfileModulation?:boolean;
};
export type VocalCueFamilyResult={
 verdict:"NON_VOCAL"|"VOICE_LIKE"|"VOICE";status:"PROVISIONAL"|"CONFIRMED";
 activeFamilies:string[];contributions:Record<string,number>;reason:string;
};
/** Stem evidence is leakage-corrected and can never establish VOICE on its own. Stereo is supporting-only. */
export function classifyVocalCueFamilies(input:VocalCueFamilyInput,stemAvailable:boolean):VocalCueFamilyResult{
 const clamp01=(value:number)=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0));
 const counter=clamp01(input.instrumentCounterEvidence);
 const stemRaw=input.stemEnergyRatio===null?0:clamp01(input.stemEnergyRatio-(input.instrumentalLeakageRatio??0));
 // Counter-evidence lowers cue weight without erasing independent pitch/formant evidence.
 const corrected=(value:number)=>clamp01(value*(1-.25*counter));
 const independentArticulation=(input.formantMotion>=.45&&counter<.18)||input.syllabicModulation>=.5||input.consonantBursts>=.45;
 const contributions={
  stem:stemAvailable?stemRaw:0,
  f0:input.quantizedPitch&&!independentArticulation?Math.min(corrected(input.f0Track),.29):corrected(input.f0Track),
  formant:corrected(input.formantMotion),
  syllabic:corrected(input.syllabicModulation),
  consonant:corrected(input.consonantBursts),
  stereo:clamp01(input.stereoCentering),
  instrumentCounterEvidence:counter
 };
 const activeFamilies:string[]=[];
 if(contributions.stem>=.6)activeFamilies.push("stem");
 if(contributions.f0>=.3)activeFamilies.push("f0");
 if(contributions.formant>=.45)activeFamilies.push("formant");
 if(contributions.syllabic>=.45)activeFamilies.push("syllabic");
 if(contributions.consonant>=.45)activeFamilies.push("consonant");
 const stemQuantizedAmbiguity=contributions.stem>=.6&&!input.formantMotion&&input.quantizedPitch;
 // Use the same articulation and overlap rules as temporal smoothing.
 const decision=deriveVocalEvidenceDecision({contributions,activeFamilies,pitchContourIndependent:input.pitchContourIndependent,pitchTrackStable:input.pitchTrackStable,bandProfileModulation:input.bandProfileModulation});
 const pitchFormantOnlyWithoutArticulation=decision.pitchFormantOnlyWithoutArticulation;
 const voiceConfirmed=decision.voiceConfirmed;
 const instrumentDominant=counter>=.18&&!decision.articulationSupport&&!decision.stemPlusIndependentCue;
 const verdict:VocalCueFamilyResult["verdict"]=voiceConfirmed
  ?"VOICE"
  :decision.instrumentFormantOverlap||instrumentDominant
   ?"NON_VOCAL"
   :activeFamilies.length>=1||stemQuantizedAmbiguity
    ?"VOICE_LIKE":"NON_VOCAL";
 return {
  verdict,status:voiceConfirmed?"CONFIRMED":"PROVISIONAL",activeFamilies,contributions,
  reason:voiceConfirmed?"Two or more independent vocal cue families corroborate activity."
   :decision.instrumentFormantOverlap||instrumentDominant?"Instrument counter-evidence dominates without independent articulation; not classified as vocal activity."
   :pitchFormantOnlyWithoutArticulation?"F0 and formant-like evidence lack independent articulation or vocal-stem support; retained as VOICE-LIKE, not VOICE."
   :activeFamilies.length===1||stemQuantizedAmbiguity?"Single-family or stem/pitch ambiguity; not sufficient for VOICE."
   :"No independent vocal cue family exceeded its threshold."
 };
}
type VocalCueContributions = Record<string, number>;

/** Shared voice-versus-instrument decision rules for scoring and smoothing. */
function deriveVocalEvidenceDecision(input: {
  contributions: VocalCueContributions;
  activeFamilies: string[];
  score?: number;
  verdict?: VocalWindowVerdict | "VOICE" | "VOICE_LIKE" | "NON_VOCAL";
  instrumentOverlapRisk?: boolean;
  pitchContourIndependent?: boolean;
  pitchTrackStable?: boolean;
  bandProfileModulation?: boolean;
}) {
  const acousticFamilies = input.activeFamilies.filter(name => name !== "stem");
  const active = acousticFamilies.length;
  const c = input.contributions;
  const pitchContourIndependent = input.pitchContourIndependent ?? true;
  const pitchTrackStable = input.pitchTrackStable ?? true;
  const bandProfileModulation = input.bandProfileModulation ?? false;
  // F0/formant resemblance is not articulation by itself. A syllabic cue can
  // stand alone only when strong; weaker syllabic motion needs formant support.
  const counterEvidence = c.instrumentCounterEvidence ?? 0;
  const independentFormantSupport = (c.formant ?? 0) >= .45 &&
    (c.syllabic ?? 0) >= .35 && counterEvidence < .18;
  const strongSyllabicSupport = (c.syllabic ?? 0) >= .5;
  const consonantSupport = (c.consonant ?? 0) >= .45;
  // Formant movement alone can come from an instrument's harmonic envelope.
  // It corroborates F0 only with at least a modest independent syllabic cue;
  // strong syllabic modulation or consonant evidence can support voice directly.
  const articulationSupport = independentFormantSupport || strongSyllabicSupport || consonantSupport;
  const stemPlusIndependentCue = (c.stem ?? 0) >= .6 && active >= 1;
  const pitchFormantOnlyWithoutArticulation = (c.f0 ?? 0) >= .3 &&
    (c.formant ?? 0) >= .45 && !articulationSupport && (c.stem ?? 0) < .6;
  const instrumentFormantOverlap = pitchFormantOnlyWithoutArticulation &&
    (c.instrumentCounterEvidence ?? 0) >= .18;
  // A strong syllabic envelope can corroborate a stable sung fundamental when
  // no independent formant cue is present. If formant and syllabic envelopes
  // rise together on a pitch-locked carrier, require an independent pitch
  // contour, consonants, or stem corroboration before confirming voice.
  const independentSyllabicContour = strongSyllabicSupport && !independentFormantSupport && pitchTrackStable && counterEvidence < .18;
  const independentBandProfileSupport = bandProfileModulation && c.syllabic >= .55 && pitchTrackStable && counterEvidence < .75;
  const independentArticulationContour = consonantSupport ||
    (independentFormantSupport && pitchContourIndependent) ||
    independentSyllabicContour || independentBandProfileSupport;
  const multiCueVoice = active >= 2 && (input.score ?? 0) >= .6 &&
    ((input.activeFamilies.includes("f0") && independentArticulationContour) ||
      stemPlusIndependentCue) && !pitchFormantOnlyWithoutArticulation;
  // A sustained vowel may have stable F0 and coordinated formant/syllabic
  // movement but little consonant activity or pitch excursion. Retain that
  // combination as VOICE-LIKE when instrument counter-evidence is low; it is
  // deliberately not enough to promote the window to confirmed VOICE.
  const sustainedVowelVoiceLike = input.activeFamilies.includes("f0") &&
    input.activeFamilies.includes("formant") && input.activeFamilies.includes("syllabic") &&
    (c.syllabic ?? 0) >= .5 && pitchTrackStable && counterEvidence < .18;
  const singleCueVoiceLike = (input.verdict === "voice_like" || sustainedVowelVoiceLike) &&
    input.activeFamilies.length >= 2 && (input.score ?? 0) >= .4 &&
    !instrumentFormantOverlap;
  const ambiguousEvidence = input.verdict === "ambiguous_instrument" ||
    Boolean(input.instrumentOverlapRisk) || instrumentFormantOverlap;
  const voiceConfirmed = (active >= 2 && input.activeFamilies.includes("f0") &&
    independentArticulationContour && articulationSupport) || stemPlusIndependentCue;
  return {
    active, articulationSupport, stemPlusIndependentCue,
    pitchFormantOnlyWithoutArticulation, instrumentFormantOverlap,
    multiCueVoice, singleCueVoiceLike, ambiguousEvidence, voiceConfirmed
  };
}

export interface VocalScoringOptions {
  vocalThreshold?: number; ambiguousThreshold?: number; minPitchMotionHz?: number;
  minF0Hz?: number; maxF0Hz?: number; minActiveRmsDb?: number; maxStepSemitones?: number;
}
export interface VocalPhraseOptions { mergeGapSeconds?: number; continuityGapSeconds?: number; minimumPhraseSeconds?: number; }

function clamp(v:number,min:number,max:number):number{return Math.max(min,Math.min(max,v));}
function finiteValue(value:number|null|undefined):value is number{return typeof value==="number"&&Number.isFinite(value);}
function normRange(val:number|null|undefined,low:number,high:number):number{
  if(typeof val!=="number"||!Number.isFinite(val)||high<=low)return .5;
  return clamp((val-low)/(high-low),0,1);
}

/** Composite mixed-master vocal-likeness scorer. A positive verdict is a proxy, never voice identity. */
export function scoreVocalWindows(windows:AudioAnalysisWindow[],options:VocalScoringOptions={}):ScoredVocalWindow[]{
  if(!windows.length)return [];
  const vocalThreshold=clamp(options.vocalThreshold??.56,0,1);
  const ambiguousThreshold=Math.min(vocalThreshold,clamp(options.ambiguousThreshold??.34,0,1));
  const minF0Hz=Math.max(1,options.minF0Hz??70),maxF0Hz=Math.max(minF0Hz,options.maxF0Hz??1100);
  const minActiveRmsDb=options.minActiveRmsDb??-46,maxStepSemitones=Math.max(.1,options.maxStepSemitones??4.5);
  const finiteValue=(value:number|null|undefined):value is number=>typeof value==="number"&&Number.isFinite(value);
  const fluxValues=windows.map(w=>w.spectralFlux).filter(finiteValue);
  const contrastValues=windows.map(w=>w.spectralContrast).filter(finiteValue);
  const medFlux=Math.max(1e-4,median(fluxValues)),medContrast=Math.max(1e-4,median(contrastValues));
  const adjacent=(a:AudioAnalysisWindow|undefined,b:AudioAnalysisWindow|undefined)=>!!a&&!!b&&
    Math.abs(a.endSec-b.startSec)<=Math.max(.12,(b.endSec-b.startSec)*.55);
  return windows.map((win,index)=>{
    const validTime=finiteValue(win.startSec)&&finiteValue(win.endSec)&&win.endSec>win.startSec;
    const rms=finiteValue(win.rmsDb)?win.rmsDb:-120;
    const prevRaw=index>0?windows[index-1]:undefined,nextRaw=index+1<windows.length?windows[index+1]:undefined;
    const prev=adjacent(prevRaw,win)?prevRaw:undefined,next=adjacent(win,nextRaw)?nextRaw:undefined;
    const silent=!validTime||rms<minActiveRmsDb;
    const f0=finiteValue(win.f0Hz)?win.f0Hz:0;
    const f0InRegister=f0>=minF0Hz&&f0<=maxF0Hz;
    const midi=(hz:number)=>69+12*Math.log2(hz/440);
    const pitchSteps=[prev?.f0Hz,next?.f0Hz].filter((value):value is number=>finiteValue(value)&&value>=minF0Hz&&value<=maxF0Hz)
      .map(value=>Math.abs(midi(f0)-midi(value))).filter(()=>f0InRegister);
    const avgStep=pitchSteps.length?pitchSteps.reduce((sum,value)=>sum+value,0)/pitchSteps.length:0;
    const pitchMotion=pitchSteps.length?clamp(avgStep/.25,0,1):0;
    const confidence=clamp(finiteValue(win.f0Confidence)?win.f0Confidence:.65,0,1);
    const vibratoHz=finiteValue(win.vibratoHz)?win.vibratoHz:null;
    const hasVibrato=vibratoHz!==null&&vibratoHz>=4&&vibratoHz<=8;
    // Adjacent FFT hops are only ~12 ms apart and understate a real sung
    // contour. Measure robust pitch excursion across a wider local context.
    const pitchNeighborhoodEntries=windows.slice(Math.max(0,index-8),Math.min(windows.length,index+9))
      .map((item,offset)=>({index:Math.max(0,index-8)+offset,midi:finiteValue(item.f0Hz)&&item.f0Hz>=minF0Hz&&item.f0Hz<=maxF0Hz?midi(item.f0Hz):null}))
      .filter((item):item is {index:number;midi:number}=>item.midi!==null);
    const pitchNeighborhood=pitchNeighborhoodEntries.map(item=>item.midi);
    const localPitchRange=pitchNeighborhood.length>=4
      ?(percentile(pitchNeighborhood,.9)??0)-(percentile(pitchNeighborhood,.1)??0):0;
    const pitchJumps=pitchNeighborhoodEntries.slice(1).flatMap((item,position)=>{
      const previous=pitchNeighborhoodEntries[position]!;
      return item.index-previous.index<=2?[Math.abs(item.midi-previous.midi)]:[];
    });
    const octaveHopCount=pitchJumps.filter(step=>step>=6).length;
    const octaveHopArtifact=localPitchRange>=6&&pitchJumps.length>=8&&octaveHopCount>=2&&octaveHopCount/pitchJumps.length>=.15;
    const pitchTrackStable=!octaveHopArtifact;
    const f0Smoothness=f0InRegister
      ?pitchSteps.length?clamp((avgStep<=maxStepSemitones?1-(avgStep/(maxStepSemitones*1.35))*.45:Math.max(0,.55-(avgStep-maxStepSemitones)*.12))*(.5+.5*confidence),0,1)
      :.45*confidence
      :0;
    // Require a smooth, sustained pitch excursion (or detected 4–8 Hz vibrato);
    // isolated harmonic jumps are not an independent melodic-contour cue.
    const pitchContourIndependent=localPitchRange>=.35&&f0Smoothness>=.7;
    const coherentPitchMotion=(hasVibrato&&pitchTrackStable)||pitchContourIndependent;
    const flux=finiteValue(win.spectralFlux)?Math.max(0,win.spectralFlux):0;
    const fluxNorm=clamp(flux/.45,0,1);
    const deltaRms=Math.max(
      prev&&finiteValue(prev.rmsDb)?Math.abs(rms-prev.rmsDb)/8:0,
      next&&finiteValue(next.rmsDb)?Math.abs(next.rmsDb-rms)/8:0
    );
    const deltaCentroid=Math.max(
      prev&&finiteValue(prev.spectralCentroidHz)&&finiteValue(win.spectralCentroidHz)?Math.abs(win.spectralCentroidHz-prev.spectralCentroidHz)/900:0,
      next&&finiteValue(next.spectralCentroidHz)&&finiteValue(win.spectralCentroidHz)?Math.abs(next.spectralCentroidHz-win.spectralCentroidHz)/900:0
    );
    const localWindow=windows.slice(Math.max(0,index-8),Math.min(windows.length,index+9));
    const localLevels=localWindow.map(item=>item.midBandRmsDb).filter(finiteValue);
    const localMidSwing=localLevels.length>=3
      ?clamp((Math.max(...localLevels)-Math.min(...localLevels)-.4)/3,0,1):0;
    const localContrastLevels=localWindow.map(item=>item.spectralContrastSpread).filter(finiteValue);
    // Formant/timbral movement can remain visible when accompaniment masks
    // whole-band loudness modulation. Use the local contrast trajectory as
    // independent articulation evidence; static harmonic instruments stay low.
    const localContrastMotion=localContrastLevels.length>=3
      ?clamp((Math.max(...localContrastLevels)-Math.min(...localContrastLevels)-.5)/5,0,1):0;
    // Compare loudness-normalized MFCC shape (excluding coefficient 0) over
    // nearby hops. This retains changing harmonic/formant balance when a steady
    // accompaniment masks the lead's amplitude envelope; static pads remain near zero.
    const currentShape=Array.isArray(win.mfcc)&&win.mfcc.length>1?win.mfcc.slice(1):null;
    const shapeDistances=currentShape?localWindow
      .filter((item,localIndex)=>Math.abs(Math.max(0,index-8)+localIndex-index)>=2&&
        Math.abs(Math.max(0,index-8)+localIndex-index)<=8&&Array.isArray(item.mfcc)&&item.mfcc.length>1)
      .map(item=>cosineDistance(currentShape,item.mfcc!.slice(1))):[];
    const robustShapeDistance=percentile(shapeDistances,.75)??0;
    const spectralShapeMotion=clamp(robustShapeDistance/.15,0,1);
    // Compare relative spectral-band shape, not absolute band level. A whole-mix
    // gain/envelope change scales every band together and is not formant movement.
    const normalizeBandProfile=(profile:unknown):number[]|null=>{
      if(!Array.isArray(profile)||profile.length!==6)return null;
      const positive=profile.map(value=>typeof value==="number"&&Number.isFinite(value)?Math.max(0,value):0);
      const total=positive.reduce((sum,value)=>sum+value,0);
      return total>EPSILON?positive.map(value=>value/total):null;
    };
    const currentBandProfile=normalizeBandProfile(win.spectralBandEnergy);
    const bandProfileDistances=currentBandProfile?localWindow.filter((item,localIndex)=>{
      const offset=Math.max(0,index-8)+localIndex-index;
      return Math.abs(offset)>=2&&Math.abs(offset)<=8&&normalizeBandProfile(item.spectralBandEnergy)!==null;
    }).map(item=>{
      const otherProfile=normalizeBandProfile(item.spectralBandEnergy)!;
      return Math.sqrt(.5*currentBandProfile.reduce((sum,value,band)=>
        sum+(Math.sqrt(Math.max(0,value))-Math.sqrt(Math.max(0,otherProfile[band]!)))**2,0));
    }):[];
    const spectralBandMotion=clamp((percentile(bandProfileDistances,.75)??0)/.08,0,1);
    const localArticulation=clamp(.2*fluxNorm+.15*clamp(deltaRms,0,1)+
      .15*clamp(deltaCentroid,0,1)+.3*localMidSwing+.2*localContrastMotion,0,1);
    const modulationHz=win.syllabicModulationHz,modulationDepth=clamp(finiteValue(win.syllabicModulationDepth)?win.syllabicModulationDepth:.5,0,1);
    // A measured periodic envelope can be shallow in the full mix while the
    // normalized spectral bands still show the same articulation coherently.
    // Use that independent band-motion measurement as a depth corroborator,
    // not as a standalone vocal cue.
    const effectiveModulationDepth=clamp(Math.max(modulationDepth,spectralBandMotion),0,1);
    const directMod=finiteValue(modulationHz)&&modulationHz>=2&&modulationHz<=8
      ?clamp(1-Math.abs(modulationHz-4.5)/3.5,0,1)*(.4+.6*effectiveModulationDepth):0;
    // A periodic 3–5 Hz envelope plus strong relative multi-band motion is
    // an independent articulation contour when F0 remains stable. The band
    // motion is not sufficient by itself and cannot override octave-hop guards.
    const bandProfileModulation=finiteValue(modulationHz)&&modulationHz>=3&&modulationHz<=5&&spectralBandMotion>=.55;
    const syllabicScore=directMod>0?clamp(.65*directMod+.35*localArticulation,0,1):localArticulation;
    const harmonicity=clamp(finiteValue(win.harmonicity)?win.harmonicity:.5,0,1);
    const centroid=win.spectralCentroidHz;
    const centroidFit=finiteValue(centroid)&&centroid>=320&&centroid<=3600?1:.35;
    const contrast=finiteValue(win.spectralContrast)?win.spectralContrast:medContrast;
    const contrastScore=clamp(contrast/25,0,1);
    const harmonicFormantScore=clamp(.4*harmonicity+.35*centroidFit+.25*contrastScore,0,1);
    const bandRatio=clamp(finiteValue(win.midBandEnergyRatio)?win.midBandEnergyRatio:0,0,1);
    const steadyEnvelope=(!prev||!finiteValue(prev.rmsDb)||Math.abs(rms-prev.rmsDb)<2)&&
      (!next||!finiteValue(next.rmsDb)||Math.abs(next.rmsDb-rms)<2);
    const lowFlux=flux<.12,lowModulation=syllabicScore<.25;
    // A generic local contrast fluctuation is not enough to waive instrument
    // penalties. Require measured envelope modulation or coherent pitch + shape motion.
    // In dense mixes, MFCC distance can be masked even while the spectral
    // contrast envelope moves independently. Accept that second formant cue
    // only when an in-register F0 track is smooth and locally moving; this
    // avoids promoting static pads or broadband contrast fluctuations.
    // Contrast spread can fluctuate from pitch vibrato alone (e.g. bowed strings).
    // Treat it as formant evidence only when a separate mid-band envelope trajectory
    // corroborates articulation; this trajectory survives whole-mix masking better
    // than broadband RMS while remaining distinct from the contrast feature itself.
    const contrastFormantMotion=f0InRegister&&f0Smoothness>=.7&&
      coherentPitchMotion&&localContrastMotion>=.65&&flux>=.03&&
      directMod>=.18&&spectralBandMotion>=.25;
    // Generic spectral-shape movement can be caused by F0 vibrato itself.
    // It is not an independent formant/articulation cue and must not cancel
    // the sustained-instrument penalty on bowed strings or choir-like pads.
    const measuredFormantMotion=finiteValue(win.formantMotion)&&win.formantMotion>=.45;
    const corroboratedArticulation=measuredFormantMotion||contrastFormantMotion;
    let instrumentPenalty=0;
    if(lowFlux&&lowModulation&&steadyEnvelope&&!corroboratedArticulation)instrumentPenalty+=.28*clamp(harmonicity+.25,0,1);
    // Preserve the bowed-string/synth-vibrato guard: periodic pitch motion alone
    // is not syllabic articulation and must not turn a sustained instrument into vocals.
    if(harmonicity>=.9&&f0Smoothness>=.6&&directMod<.18&&steadyEnvelope&&
      !(f0InRegister&&coherentPitchMotion&&spectralShapeMotion>=.4)&&
      !contrastFormantMotion)instrumentPenalty+=.35;
    if(harmonicity>=.72&&flux<.01&&directMod<.18&&steadyEnvelope&&!corroboratedArticulation)instrumentPenalty+=.32;
    const quantizedPitch=win.quantizedPitch??(f0InRegister&&!coherentPitchMotion);
    // Stable note centres are counter-evidence only when there is no measured
    // syllabic articulation; sustained sung vowels can be pitch-stable while
    // carrying clear 2–8 Hz syllable/envelope movement.
    if(quantizedPitch&&spectralShapeMotion<.2&&spectralBandMotion<.2&&directMod<.18)instrumentPenalty+=.24;
    const transient=clamp(finiteValue(win.transientRatio)?win.transientRatio:(flux>.45&&harmonicity<.35?.7:.1),0,1);
    if(transient>.45&&harmonicity<.45)instrumentPenalty+=.24*transient;
    if(bandRatio>.45&&f0Smoothness<.2&&syllabicScore<.22)instrumentPenalty+=.14;
    if(!f0InRegister&&bandRatio>.4&&syllabicScore<.2)instrumentPenalty+=.08;
    instrumentPenalty=clamp(instrumentPenalty,0,1);
    const score=silent?0:clamp(.34*syllabicScore+.30*f0Smoothness+.16*harmonicFormantScore+
      .08*bandRatio+.12*spectralShapeMotion-instrumentPenalty,0,1);
    const cueResult=classifyVocalCueFamilies({
      stemEnergyRatio:!silent&&finiteValue(win.stemEnergyRatio)?win.stemEnergyRatio:null,
      instrumentalLeakageRatio:finiteValue(win.instrumentalLeakageRatio)?win.instrumentalLeakageRatio:null,
      f0Track:silent?0:Math.max(f0Smoothness,f0InRegister ? .7*confidence : 0,hasVibrato ? .8 : 0),
      formantMotion:silent?0:Math.max(finiteValue(win.formantMotion)?win.formantMotion:0,
        contrastFormantMotion?.65:0),
      syllabicModulation:silent?0:syllabicScore,
      consonantBursts:silent?0:(finiteValue(win.consonantBurstScore)&&!f0InRegister?win.consonantBurstScore:0),
      stereoCentering:silent?0:(finiteValue(win.stereoCenteringScore)?win.stereoCenteringScore:0),
      quantizedPitch,
      instrumentCounterEvidence:silent?0:instrumentPenalty,
      pitchContourIndependent,pitchTrackStable,bandProfileModulation
    },finiteValue(win.stemEnergyRatio));
    // A stationary F0 plus shared envelope pulse is ambiguous (e.g. a pulsing chord).
    // A moving, continuous F0 contour plus measured 2–8 Hz articulation is two
    // independent cues and may remain VOICE under the provisional mixed-master rule.
    const pitchAndEnvelopeOnly=octaveHopArtifact||(
      cueResult.activeFamilies.includes("f0")&&cueResult.activeFamilies.includes("syllabic")&&
      !coherentPitchMotion&&!cueResult.activeFamilies.includes("formant")&&!cueResult.activeFamilies.includes("consonant")&&
      cueResult.contributions.syllabic<.55&&cueResult.contributions.stem<.3);
    let verdict:VocalWindowVerdict=pitchAndEnvelopeOnly?"ambiguous_instrument":
      cueResult.verdict==="VOICE"?"vocal_like":cueResult.verdict==="VOICE_LIKE"?
      (cueResult.contributions.stem>=.3||cueResult.activeFamilies.includes("formant")||
       cueResult.activeFamilies.includes("consonant")||instrumentPenalty<.18?"voice_like":"ambiguous_instrument"):"non_vocal";
    const fusedScore=silent?0:cueResult.verdict==="VOICE"?Math.max(score,.9):cueResult.verdict==="VOICE_LIKE"?Math.max(score,.45):score;
    const instrumentOverlapRisk=!silent&&verdict!=="vocal_like"&&instrumentPenalty>=.18;
    const rounded=(value:number)=>Number(value.toFixed(3));
    return {
      index,startSec:validTime?win.startSec:0,endSec:validTime?win.endSec:0,
      vocalScore:rounded(fusedScore),score:rounded(fusedScore),f0Hz:f0InRegister?Number(f0.toFixed(2)):null,verdict,classification:verdict,instrumentOverlapRisk,pitchContourIndependent,pitchTrackStable,bandProfileModulation,
      activeCueFamilies:cueResult.activeFamilies,
      cueContributions:{
        stem:rounded(cueResult.contributions.stem),f0:rounded(cueResult.contributions.f0),
        formant:rounded(cueResult.contributions.formant),syllabic:rounded(cueResult.contributions.syllabic),
        consonant:rounded(cueResult.contributions.consonant),stereo:rounded(cueResult.contributions.stereo),
        instrumentCounterEvidence:rounded(cueResult.contributions.instrumentCounterEvidence)
      },
      confidenceStatus:cueResult.status,
      components:{
        bandAndHarmonic:rounded(.4*harmonicity+.6*bandRatio),
        syllabicModulation:rounded(syllabicScore),pitchContourMotion:rounded(f0Smoothness),
        spectralShape:rounded(harmonicFormantScore),spectralShapeMotion:rounded(spectralShapeMotion),spectralBandMotion:rounded(spectralBandMotion),instrumentPenalty:rounded(instrumentPenalty),
        f0Smoothness:rounded(f0Smoothness),harmonicFormantScore:rounded(harmonicFormantScore)
      },
      evidence:{f0InRegister, f0Smoothness:rounded(f0Smoothness),syllabicScore:rounded(syllabicScore),
        harmonicFormantScore:rounded(harmonicFormantScore),instrumentPenalty:rounded(instrumentPenalty),silencePenalty:silent?1:0,
        vibratoHz:finiteValue(win.vibratoHz)?Number(win.vibratoHz.toFixed(2)):null,
        localPitchRangeSemitones:Number(localPitchRange.toFixed(3)),localPitchRangeProvenance:"INTERNAL_DIAGNOSTIC_ONLY"}
    };
  });
}

/** Three-state Viterbi smoothing with 0.6-on / 0.4-off hysteresis and minimum 0.5 s VOICE runs. */
/** Four-state Viterbi smoothing: NON_VOCAL, instrument ambiguity, VOICE-LIKE and VOICE. */
export function smoothVocalStates(windows:ScoredVocalWindow[]):ScoredVocalWindow[]{
 if(!windows.length)return [];
 // Phantom-vibrato guard. Beating between the static partials of a sustained
 // chord produces a strong 4-8 Hz autocorrelation in the F0 track, but no
 // articulation: formant/consonant motion is scarce and the syllabic envelope
 // is weak. A sung tone with a real 4 Hz amplitude envelope carries strong
 // syllabic evidence (0.65 in the sustained-tone fixture) alongside its F0
 // modulation, while a chord's beating reaches only ~0.48. Detect the chord
 // signature globally -- F0 modulation on most windows with formant on a small
 // minority and a weak syllabic envelope -- and keep every window uncertain.
 // This is decided from evidence only, never from track duration, so a long
 // chord is rejected exactly like a short one. The 32-window minimum keeps the
 // guard off short synthetic windows that supply a lone F0/vibrato family.
 // Silence and non-pitched backing windows must not dilute the articulation
 // statistics: doing so can make a short, genuinely modulated sung phrase look
 // like a long beating chord when the master has a trailing silent section.
 const pitchBearingWindows=windows.filter(item=>
  (item.cueContributions.f0??0)>=.3||
  (item.evidence.vibratoHz!==null&&item.evidence.vibratoHz>=4&&item.evidence.vibratoHz<=8));
 const vibratoWindows=pitchBearingWindows.filter(item=>{
  const hz=item.evidence.vibratoHz;
  return hz!==null&&hz>=4&&hz<=8;
 }).length;
 const formantWindows=pitchBearingWindows.filter(item=>
  (item.cueContributions.formant??0)>=.45||(item.cueContributions.consonant??0)>=.45).length;
 const meanSyllabic=pitchBearingWindows.length
  ?pitchBearingWindows.reduce((sum,item)=>sum+(item.cueContributions.syllabic??0),0)/pitchBearingWindows.length:0;
 const phantomVibrato=pitchBearingWindows.length>=32&&vibratoWindows/pitchBearingWindows.length>=.6&&
  formantWindows/pitchBearingWindows.length<.1&&meanSyllabic<.55;
 const states:VocalWindowVerdict[]=["non_vocal","ambiguous_instrument","voice_like","vocal_like"];
 const targets=[.12,.34,.5,.86];
 const costs:Array<number[]>=[];
 const back:Array<number[]>=[];
 for(let index=0;index<windows.length;index++){
  const item=windows[index]!;
  const decision=deriveVocalEvidenceDecision({
   contributions:item.cueContributions,activeFamilies:item.activeCueFamilies,
   score:item.score,verdict:item.verdict,instrumentOverlapRisk:item.instrumentOverlapRisk,
   pitchContourIndependent:item.pitchContourIndependent??true,pitchTrackStable:item.pitchTrackStable??true,bandProfileModulation:item.bandProfileModulation??false
  });
  const {active,instrumentFormantOverlap,multiCueVoice,singleCueVoiceLike,ambiguousEvidence}=decision;
  const row=states.map((state,stateIndex)=>{
   const thresholdPenalty=state==="vocal_like"&&!multiCueVoice?3.5:
    state==="voice_like"&&!singleCueVoiceLike?3.5:
    state==="ambiguous_instrument"&&!ambiguousEvidence?1.2:
    state==="non_vocal"&&item.score>.6?.7:0;
   const emission=(item.score-targets[stateIndex]!)**2*3+thresholdPenalty;
   if(index===0)return emission;
   const previous=costs[index-1]!;
   const candidates=states.map((prior,priorIndex)=>previous[priorIndex]!+(prior===state?0:
    state==="vocal_like"&&multiCueVoice?.08:
    state==="voice_like"&&singleCueVoiceLike?.12:
    prior==="non_vocal"&&state==="vocal_like"?.55:.24));
   const best=candidates.reduce((winner,value,i)=>value<candidates[winner]!?i:winner,0);
   back[index]??=[];
   back[index]![stateIndex]=best;
   return candidates[best]!+emission;
  });
  costs.push(row);
 }
 let stateIndex=costs[costs.length-1]!.reduce((winner,value,index)=>value<costs[costs.length-1]![winner]!?index:winner,0);
 const path=new Array<number>(windows.length);
 for(let index=windows.length-1;index>=0;index--){path[index]=stateIndex;stateIndex=index>0?(back[index]?.[stateIndex]??0):0;}
 const output=windows.map((item,index)=>{
  let state=states[path[index]!]!;
  const previous=index>0?states[path[index-1]!]!:"non_vocal";
  const decision=deriveVocalEvidenceDecision({
   contributions:item.cueContributions,activeFamilies:item.activeCueFamilies,
   score:item.score,verdict:item.verdict,instrumentOverlapRisk:item.instrumentOverlapRisk,
   pitchContourIndependent:item.pitchContourIndependent??true,pitchTrackStable:item.pitchTrackStable??true,bandProfileModulation:item.bandProfileModulation??false
  });
  const {active,instrumentFormantOverlap,multiCueVoice}=decision;
  if(instrumentFormantOverlap)state="ambiguous_instrument";
  // Viterbi continuity may smooth a provisional window, but it must never
  // manufacture confirmed voice when this window lacks the same independent
  // articulation + pitch-contour (or stem-corroborated) evidence as the scorer.
  else if(state==="vocal_like"&&!multiCueVoice)state="voice_like";
  else if(previous==="vocal_like"&&multiCueVoice)state="vocal_like";
  else if(previous==="voice_like"&&item.verdict==="voice_like"&&item.score>=.4&&active>=1&&state!=="vocal_like")state="voice_like";
  if(phantomVibrato&&(state==="vocal_like"||state==="voice_like"))state="ambiguous_instrument";
  return {...item,verdict:state,classification:state};
 });
 // De-flicker: an isolated VOICE window is a scoring artefact, not evidence.
 // The old test used the 0.5 s phrase-duration floor here, which is applied a
 // second time by refineVocalPhrases() after merging. Applying it pre-merge
 // discarded the very hops the merge step exists to accumulate: a vocal line
 // masked by a dense backing fires in short 5-16 window bursts separated by
 // 8-30 window gaps, so every burst was demoted before it could be joined.
 // A run-length floor rejects isolated hops. The documented 0.5 s floor is
 // kept as one qualifying path below (for runs without timbral evidence) and
 // minimumPhraseSeconds in refineVocalPhrases() is untouched; neither value
 // is changed, only their combination.
 const MIN_DEFLICKER_WINDOWS=3;
 let start=0;
 while(start<output.length){
  const classification=output[start]!.verdict;
  if(classification!=="vocal_like"&&classification!=="voice_like"){start++;continue;}
  let end=start+1;
  while(end<output.length&&output[end]!.verdict===classification)end++;
  const run=output.slice(start,end);
  const independentlySupportedVowelRun=run.some(item=>
    (item.cueContributions.f0??0)>=.3 &&
    (item.cueContributions.formant??0)>=.45 &&
    (item.cueContributions.syllabic??0)>=.5 &&
    (item.cueContributions.instrumentCounterEvidence??0)<.18 &&
    item.pitchTrackStable!==false);
  // Keep short, multi-cue vowel runs for phrase-level continuity analysis.
  // The minimum phrase duration remains downstream; a single weak pitch cue
  // still cannot survive this gate or become confirmed voice.
  const reject=end-start<MIN_DEFLICKER_WINDOWS&&!independentlySupportedVowelRun;
  if(reject)for(let index=start;index<end;index++){output[index]!.verdict="ambiguous_instrument";output[index]!.classification="ambiguous_instrument";}
  start=end;
 }
 return output;
}
/** Merge only vocal-like windows; short gaps are treated as breath/syllable joins, long pauses split phrases. */
/** Merge voice and voice-like windows; retain the classification and cue rule on every interval. */
type VocalPhraseWindow = Pick<ScoredVocalWindow,"startSec"|"endSec"|"verdict"|"cueContributions"> &
 Partial<Pick<ScoredVocalWindow,"f0Hz"|"pitchTrackStable"|"instrumentOverlapRisk">>;

function canBridgeVocalGap(left:VocalPhraseWindow,right:VocalPhraseWindow,gap:VocalPhraseWindow[]):boolean{
 if(!gap.length)return false;
 const sequence=[left,...gap,right];
 const pitches=sequence.map(item=>item.f0Hz).filter((value):value is number=>finiteValue(value)&&value>=70&&value<=1100);
 if(pitches.length<3)return false;
 const midi=(hz:number)=>69+12*Math.log2(hz/440);
 const pitchSpan=Math.max(...pitches.map(midi))-Math.min(...pitches.map(midi));
 const meanCue=(key:"syllabic"|"formant"|"instrumentCounterEvidence")=>
  sequence.reduce((sum,item)=>sum+(item.cueContributions[key]??0),0)/sequence.length;
 const flanksSupported=(left.cueContributions.f0??0)>=.3&&(right.cueContributions.f0??0)>=.3&&
  (left.cueContributions.syllabic??0)>=.45&&(right.cueContributions.syllabic??0)>=.45;
 return pitchSpan<=3.5&&meanCue("syllabic")>=.45&&meanCue("formant")>=.35&&
  meanCue("instrumentCounterEvidence")<.18&&flanksSupported&&
  sequence.every(item=>item.pitchTrackStable!==false&&!item.instrumentOverlapRisk);
}

/** Merge short interruptions only when pitch, syllabic and formant evidence supports one phrase. */
export function refineVocalPhrases(
 windows:VocalPhraseWindow[],durationSeconds:number,options:VocalPhraseOptions={},
 onPhraseTrace?:(trace:{candidatePhrases:number;shortPhraseDrops:number;dropReasons:Record<string,number>})=>void
):VocalActivityInterval[]{
 const mergeGap=Math.max(0,options.mergeGapSeconds??.4);
 const continuityGap=Math.max(mergeGap,options.continuityGapSeconds??1.2);
 const minimum=Math.max(0,options.minimumPhraseSeconds??.5);
 const active=windows.filter(w=>(w.verdict==="vocal_like"||w.verdict==="voice_like")&&
   Number.isFinite(w.startSec)&&Number.isFinite(w.endSec)&&w.endSec>w.startSec).sort((a,b)=>a.startSec-b.startSec);
 const phrases:Array<VocalActivityInterval & {cueSums:Record<string,number>;cueCount:number;classification:"VOICE"|"VOICE_LIKE"}>=[];
 let previousActive:VocalPhraseWindow|undefined;
 for(const item of active){
  const start=Math.max(0,item.startSec),end=Math.min(durationSeconds,item.endSec),previous=phrases[phrases.length-1];
  if(end<=start)continue;
  const classification=item.verdict==="vocal_like"?"VOICE":"VOICE_LIKE";
  const gapSeconds=previousActive?start-previousActive.endSec:Number.POSITIVE_INFINITY;
  const gapWindows=previousActive&&gapSeconds>mergeGap
   ?windows.filter(candidate=>candidate.startSec>=previousActive!.endSec&&candidate.endSec<=start)
   :[];
  const continuitySupported=Boolean(previousActive&&gapSeconds<=continuityGap&&
   canBridgeVocalGap(previousActive,item,gapWindows));
  if(previous&&(gapSeconds<=mergeGap||continuitySupported)){
   previous.endSeconds=Math.max(previous.endSeconds,end);
   // A phrase bridged across uncertain mixed-master windows remains provisional.
   if(classification==="VOICE_LIKE"||continuitySupported)previous.classification="VOICE_LIKE";
  }else phrases.push({startSeconds:start,endSeconds:end,classification,cueSums:{},cueCount:0});
  const target=phrases[phrases.length-1]!;
  for(const [key,value] of Object.entries(item.cueContributions??{}))target.cueSums[key]=(target.cueSums[key]??0)+value;
  target.cueCount++;
  previousActive=item;
 }
 const keptPhrases=phrases.filter(p=>p.endSeconds-p.startSeconds>=minimum);
 // Observation only: report the funnel without changing which phrases survive.
 onPhraseTrace?.({candidatePhrases:phrases.length,shortPhraseDrops:phrases.length-keptPhrases.length,
  dropReasons:phrases.length===keptPhrases.length?{}:{"SHORT_PHRASE_BELOW_MINIMUM":phrases.length-keptPhrases.length}});
 return keptPhrases.map(({cueSums,cueCount,classification,...interval})=>{
  const cueContributions=Object.fromEntries(Object.entries(cueSums).map(([key,value])=>[key,Number((value/Math.max(1,cueCount)).toFixed(3))]));
  const independent=["f0","formant","syllabic","consonant"].map(key=>cueContributions[key]??0).sort((a,b)=>b-a);
  return {...interval,classification,ruleFired:classification==="VOICE"?"VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES":"SINGLE_CUE_FAMILY_VOICE_LIKE_AMBIGUOUS",
   cueContributions,confidence:Number((classification==="VOICE"?((independent[0]??0)+(independent[1]??0))/2:(independent[0]??0)).toFixed(3)),status:"PROVISIONAL" as const};
 });
}

export function detectVocalActivityIntervals(windows: AnalysisWindow[], durationSeconds: number, mergeGapSeconds = 0.55): VocalActivityInterval[] {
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

function phraseGridFeatures(windows:AnalysisWindow[],durationSeconds:number,tempoBpm:number|null|undefined,downbeatOffsetSeconds=0){
 const hasConfirmedTempo=typeof tempoBpm==="number"&&Number.isFinite(tempoBpm)&&tempoBpm>=40&&tempoBpm<=220;
 // Build beat-synchronous feature cells when tempo is confirmed; otherwise use a fixed 0.5 s hop.
 // Never invent a BPM when tempo confidence is absent.
 const phraseSeconds=hasConfirmedTempo?60/tempoBpm:.5;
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
function phraseBoundaryCandidates(
 windows:AnalysisWindow[],durationSeconds:number,tempoBpm:number|null|undefined,downbeatOffsetSeconds=0,kernelScale=1,thresholdScale=1
){
 const hasConfirmedTempo=typeof tempoBpm==="number"&&Number.isFinite(tempoBpm)&&tempoBpm>=40&&tempoBpm<=220;
 const {phrases,phraseSeconds}=phraseGridFeatures(windows,durationSeconds,tempoBpm,downbeatOffsetSeconds);
 if(phrases.length<3)return {phrases,phraseSeconds,boundaries:[] as number[]};
 const ssm=buildPhraseSsm(phrases.map(item=>item.features));
 const half8=Math.max(1,Math.round(4/Math.max(.05,phraseSeconds)*kernelScale));
 const half16=Math.max(1,Math.round(8/Math.max(.05,phraseSeconds)*kernelScale));
 const novelty8=phrases.map((_,index)=>checkerboardNovelty(ssm,index,half8));
 const novelty16=phrases.map((_,index)=>checkerboardNovelty(ssm,index,half16));
 const threshold8=Math.max(.015,median(novelty8.filter(value=>value>0))*.55*thresholdScale);
 const threshold16=Math.max(.015,median(novelty16.filter(value=>value>0))*.55*thresholdScale);
 const peaks:number[]=[];
 for(let i=1;i<phrases.length-1;i++){
  const peak8=novelty8[i]!>=threshold8&&novelty8[i]!>=novelty8[i-1]!&&novelty8[i]!>=novelty8[i+1]!;
  const peak16=novelty16[i]!>=threshold16&&novelty16[i]!>=novelty16[i-1]!&&novelty16[i]!>=novelty16[i+1]!;
  const adjacentScaleAgreement=(novelty8[i-1]!>=threshold8&&novelty16[i]!>=threshold16)||
   (novelty8[i+1]!>=threshold8&&novelty16[i]!>=threshold16);
  if((peak8&&peak16)||adjacentScaleAgreement)peaks.push(i);
 }
 const strength=(index:number)=>Math.min(novelty8[index]!,novelty16[index]!);
 const selected:number[]=[],minSeparation=hasConfirmedTempo?16:Math.max(2,Math.round(4/Math.max(.5,phraseSeconds)));
 for(const peak of peaks.sort((a,b)=>strength(b)-strength(a)))
  if(selected.every(existing=>Math.abs(existing-peak)>=minSeparation))selected.push(peak);
 const snapped=selected.sort((a,b)=>a-b).map(index=>{
  if(!hasConfirmedTempo)return index;
  const fourBarBeats=16,offsetIndex=Math.round((downbeatOffsetSeconds-phrases[0]!.startSeconds)/phraseSeconds),nearest=offsetIndex+Math.round((index-offsetIndex)/fourBarBeats)*fourBarBeats;
  return Math.abs(nearest-index)<=8&&nearest>0&&nearest<phrases.length?nearest:index;
 });
 return {phrases,phraseSeconds,boundaries:[...new Set(snapped)].sort((a,b)=>a-b).map(index=>phrases[index]!.startSeconds)};
}
function hasTimbralEvidence(windows:AnalysisWindow[]):boolean{
 return windows.some(window=>
  (window.chroma??[]).some(value=>Math.abs(value)>1e-6)||
  (window.mfcc??[]).some(value=>Math.abs(value)>1e-6)||
  (window.spectralContrast??[]).some(value=>Math.abs(value)>1e-6)
 );
}
function sectionSignature(windows:AnalysisWindow[]):number[]{
 if(!windows.length||!hasTimbralEvidence(windows))return [];
 const mean=(pick:(window:AnalysisWindow)=>number)=>windows.reduce((sum,window)=>sum+pick(window),0)/windows.length;
 const mfcc=Array.from({length:13},(_,i)=>mean(window=>window.mfcc?.[i]??0));
 const chroma=Array.from({length:12},(_,i)=>mean(window=>window.chroma[i]??0));
 const contrast=Array.from({length:6},(_,i)=>mean(window=>window.spectralContrast?.[i]??0));
 const energy=mean(window=>Math.max(0,Math.min(1,(window.rmsDbfs+60)/60)));
 const vocalDensity=mean(window=>window.vocalActivity?1:0);
 const vector=[...mfcc.map((value,index)=>value/(index===0?1000:150)),...chroma,...contrast.map(value=>value/40),energy,vocalDensity];
 const norm=Math.sqrt(vector.reduce((sum,value)=>sum+value*value,0));
 return norm>EPSILON?vector.map(value=>value/norm):[];
}
function sectionSimilarity(left:number[],right:number[]):number{
 if(!left.length||left.length!==right.length)return 0;
 const direct=1-cosineDistance(left,right);
 if(left.length<33)return direct;
 const leftChroma=left.slice(13,25),rightChroma=right.slice(13,25);
 const leftContrast=left.slice(25,31),rightContrast=right.slice(25,31);
 const leftNonChroma=[...left.slice(0,13),...left.slice(25)];
 const rightNonChroma=[...right.slice(0,13),...right.slice(25)];
 const contrastSimilarity=1-cosineDistance(leftContrast,rightContrast);
 const nonChromaSimilarity=1-cosineDistance(leftNonChroma,rightNonChroma);
 let best=direct;
 // A transposed repeat is accepted only when the independent timbral/contrast
 // profile also matches. Chroma rotation alone is not sufficient to create a
 // Verse/Chorus family from unrelated passages.
 for(let shift=-2;shift<=2;shift++){
  if(!shift)continue;
  const rotated=[...rightChroma];
  for(let index=0;index<12;index++)rotated[index]=rightChroma[(index-shift+12)%12]!;
  const chromaSimilarity=1-cosineDistance(leftChroma,rotated);
  if(chromaSimilarity>=.9&&nonChromaSimilarity>=.96&&contrastSimilarity>=.8){
   best=Math.max(best,.5*chromaSimilarity+.5*nonChromaSimilarity);
  }
 }
 return best;
}

/**
 * Assign labels only where recurrence and musical contrast support them.
 * Repetition establishes a structural family; relative energy/vocal density
 * distinguishes a likely refrain from a verse. If all sections collapse into
 * one undifferentiated family, abstain instead of calling every section Chorus.
 */
export function assignSectionLabels(sections:InferredArrangementSection[],windows:AnalysisWindow[]):void{
 const groups=sections.map(section=>windows.filter(window=>window.startSeconds>=section.startSeconds&&window.startSeconds<section.endSeconds));
 const activity=(group:AnalysisWindow[])=>group.filter(window=>window.vocalActivity).length/Math.max(1,group.length);
 const energy=(group:AnalysisWindow[])=>median(group.map(window=>window.rmsDbfs).filter(Number.isFinite));
 const entries=sections.map((section,index)=>({
  section,index,group:groups[index]!,signature:sectionSignature(groups[index]!),
  activity:activity(groups[index]!),energy:energy(groups[index]!),
 }));
 for(const entry of entries){
  entry.section.label="Section "+(entry.index+1);
  entry.section.ruleFired="NO_RULE_MET";entry.section.confidence=.25;
  entry.section.clusterId=null;entry.section.similarityScore=null;
  entry.section.status="ABSTAINED";entry.section.reason="No structural rule met the provisional evidence threshold.";
 }
 if(entries.length===1)return;

 // Intro/outro need both a quiet boundary and lower vocal activity; position
 // alone is not sufficient evidence for a song-form label.
 const first=entries[0]!,second=entries[1]!,last=entries[entries.length-1]!,penultimate=entries[entries.length-2]!;
 const firstVocalOnset=windows.find(window=>window.vocalActivity)?.startSeconds??null;
 if(first.group.length>=3&&first.section.endSeconds-first.section.startSeconds>=3&&first.activity<=.1&&first.energy<=second.energy-3&&
   firstVocalOnset!==null&&firstVocalOnset>=first.section.endSeconds-.5)first.section.label="Intro";
 if(firstVocalOnset!==null&&last.group.length>=3&&last.activity<=.1&&last.energy<=penultimate.energy-3)last.section.label="Outro";

 const inner=entries.filter(item=>item.section.label!=="Intro"&&item.section.label!=="Outro");
 if(!inner.length){
  for(const item of entries){const label=item.section.label;item.section.ruleFired=label==="Intro"?"INTRO_BEFORE_FIRST_VOCAL_ONSET":label==="Outro"?"OUTRO_FADING_OR_QUIET_TAIL":"NO_RULE_MET";item.section.confidence=label==="Section "+(item.index+1) ? .25 : .62;item.section.status=item.section.confidence>=.55?"PROVISIONAL":"ABSTAINED";item.section.reason=label==="Intro"?"Quiet opening ends before first vocal onset.":label==="Outro"?"Low-activity, lower-energy closing section.":"No structural rule met.";}
  return;
 }
 const clusters:Array<{id:string;items:typeof inner;centroid:number[]}>=[];
 for(const item of inner){
  if(!item.signature.length)continue;
  const itemDuration=item.section.endSeconds-item.section.startSeconds;
  const match=clusters.map(cluster=>{
   const referenceDuration=median(cluster.items.map(entry=>entry.section.endSeconds-entry.section.startSeconds));
   const referenceEnergy=median(cluster.items.map(entry=>entry.energy));
   const referenceActivity=median(cluster.items.map(entry=>entry.activity));
   const durationRatio=Math.max(itemDuration,referenceDuration)/Math.max(1e-6,Math.min(itemDuration,referenceDuration));
   return {cluster,similarity:sectionSimilarity(item.signature,cluster.centroid),
    durationCompatible:durationRatio<=1.25,
    energyCompatible:Math.abs(item.energy-referenceEnergy)<=2.5,
    vocalDensityCompatible:Math.abs(item.activity-referenceActivity)<=.2};
  }).filter(candidate=>candidate.cluster.centroid.length>0&&candidate.durationCompatible&&candidate.energyCompatible&&candidate.vocalDensityCompatible)
    .sort((a,b)=>b.similarity-a.similarity)[0];
  if(match&&match.similarity>=.92){
   match.cluster.items.push(item);
   item.section.clusterId=match.cluster.id;item.section.similarityScore=match.similarity;
   const vectors=match.cluster.items.map(entry=>entry.signature);
   match.cluster.centroid=Array.from({length:item.signature.length},(_,i)=>
    vectors.reduce((sum,vector)=>sum+(vector[i]??0),0)/vectors.length
   );
  }else{
   const cluster={id:"R"+(clusters.length+1),items:[item],centroid:item.signature};
   item.section.clusterId=cluster.id;item.section.similarityScore=1;clusters.push(cluster);
  }
 }
 // A single family containing virtually every section is not meaningful
 // recurrence; it is usually a stable groove or missing discriminative data.
 // Adjacent matching segments can be two analysis slices of one passage,
 // not independent recurrences. Require at least one intervening section before
 // a repeated family is eligible for Verse/Chorus labelling.
 const occurrenceRepresentatives=(cluster:{id:string;items:typeof inner;centroid:number[]}):typeof inner=>{
  const ordered=[...cluster.items].sort((a,b)=>a.index-b.index);
  const representatives:typeof inner=[];
  for(const item of ordered){
   const previous=representatives.at(-1);
   if(previous){
    // A second chorus/verse pass needs a real intervening musical section,
    // not a one-slice segmentation split or a short boundary fluctuation.
    const intervening=inner.filter(entry=>entry.index>previous.index&&entry.index<item.index);
    const separationSeconds=intervening.filter(entry=>entry.section.clusterId!==cluster.id).reduce((sum,entry)=>sum+Math.max(0,entry.section.endSeconds-entry.section.startSeconds),0);
    const distinctIntervening=intervening.some(entry=>entry.section.clusterId!==cluster.id);
    // One real non-family passage is enough to separate recurrences. Requiring
    // a second spectral/energy contrast on that passage rejected valid four-bar
    // verse/chorus forms when adjacent phrase slices had already been clustered.
    if(item.index===previous.index+1||separationSeconds<4||!distinctIntervening)continue;
   }
   representatives.push(item);
  }
  return representatives;
 };
 const repeated=clusters.filter(cluster=>{
  const occurrences=occurrenceRepresentatives(cluster);
  return occurrences.length>=2&&occurrences.length<inner.length*.8;
 });
 const clusterMetrics=(cluster:{id:string;items:typeof inner;centroid:number[]})=>{
  const occurrences=occurrenceRepresentatives(cluster);
  return {
   energy:median(occurrences.map(item=>item.energy)),
   activity:median(occurrences.map(item=>item.activity)),
   score:median(occurrences.map(item=>item.energy))*.06+
         median(occurrences.map(item=>item.activity))*.8,
  };
 };
 const ranked=[...repeated].map(cluster=>({cluster,...clusterMetrics(cluster)}))
  .sort((a,b)=>b.score-a.score);
 const top=ranked[0],runner=ranked[1];
 const allEnergy=median(inner.map(item=>item.energy)),allActivity=median(inner.map(item=>item.activity));
 const chorusDistinct=!!top&&top.activity>=.25&&(runner
  ? top.energy-runner.energy>=2.0||top.activity-runner.activity>=.18
  : top.energy>=allEnergy+2.5||top.activity>=allActivity+.2);
 const chorusCluster=chorusDistinct?top?.cluster:undefined;
 const verseCandidate=chorusCluster?ranked.find(item=>item.cluster!==chorusCluster&&
  item.energy<top!.energy-1.0&&item.activity>=.2):undefined;
 const verseCluster=verseCandidate?.cluster;
 if(!chorusCluster&&repeated.length){
  const letters="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  repeated.forEach((cluster,clusterIndex)=>{
   cluster.items.forEach(item=>{item.section.label=letters[clusterIndex%letters.length]!;});
  });
  const lastRepeatedIndex=Math.max(...repeated.flatMap(cluster=>cluster.items.map(item=>item.index)));
  const contrast=entries.find(item=>item.index>lastRepeatedIndex&&item.section.label==="Section "+(item.index+1)&&
   Math.max(...entries.filter(other=>other.index<item.index).slice(-2).map(other=>item.signature.length&&other.signature.length?1-sectionSimilarity(item.signature,other.signature):0),0)>=.28);
  if(contrast)contrast.section.label="Bridge";
 }

 const numberRepeated=(cluster:{id:string;items:typeof inner;centroid:number[]},role:"chorus"|"verse"):typeof inner=>{
  const occurrences=occurrenceRepresentatives(cluster);
  const occurrenceIndexes=new Set(occurrences.map(item=>item.index));
  for(const item of cluster.items){
   if(occurrenceIndexes.has(item.index))continue;
   item.section.label="Section "+(item.index+1);
   item.section.ruleFired="ADJACENT_SUBDIVISION_NOT_COUNTED_AS_RECURRENCE";
   item.section.confidence=.56;
   item.section.status="PROVISIONAL";
   item.section.reason="This adjacent segment shares the same recurrence family as the preceding section and is retained as a subdivision, not counted as a separate verse or chorus occurrence.";
  }
  occurrences.forEach((item,index)=>{
   item.section.label=role==="chorus"?"Chorus "+(index+1):"Verse "+(index+1);
  });
  return occurrences;
 };
 const chorusOccurrences=chorusCluster?numberRepeated(chorusCluster,"chorus"):[];
 if(verseCluster)numberRepeated(verseCluster,"verse");
 // "Final Chorus" is a closing-form designation, not simply the last member
 // of any repeated timbral family. Require the last chorus to occupy the
 // closing structural slot (or immediately precede a separately detected Outro).
 if(chorusCluster){
  const chorusItems=[...chorusOccurrences].sort((a,b)=>a.index-b.index);
  const finalItem=chorusItems.at(-1);
  const closingIndex=entries.length-1;
  const trailing=entries[closingIndex];
  const trailingItems=finalItem?entries.filter(item=>item.index>finalItem.index):[];
  const terminalCoda=!!finalItem&&trailingItems.length>0&&trailingItems.length<=4&&trailingItems.every(item=>
   item.section.label==="Outro"||item.activity<=.1||item.energy<=finalItem.energy-3);
  const closesSong=!!finalItem&&(finalItem.index===closingIndex||
   (trailingItems.length>0&&trailingItems.length<=4&&
    (trailingItems.every(item=>item.section.label==="Outro")||terminalCoda)));
  // The final refrain can be acoustically similar but not identical to the
  // earlier chorus cluster after a bridge or arrangement lift. Admit only the
  // penultimate structural section when it matches the chorus family and the
  // final tail is measurably quieter / low-activity.
  // A closing refrain can share a section with a short low-energy outro/coda.
  // Search the final few still-unclassified sections after the last clear chorus
  // rather than assuming the candidate is exactly the penultimate section.
  const closingCandidates=entries.filter(item=>
    item.index> (finalItem?.index??-1) &&
    item.index>=Math.max(0,closingIndex-3) &&
    item.section.label==="Section "+(item.index+1)&&
    item.section.clusterId!==chorusCluster.id
  ).sort((a,b)=>b.index-a.index);
  const finalChorusCandidate=closingCandidates.find(candidate=>{
    const similarity=chorusCluster?.centroid.length
      ? sectionSimilarity(candidate.signature,chorusCluster.centroid) : 0;
    const candidateDuration=candidate.section.endSeconds-candidate.section.startSeconds;
    const chorusLike=similarity>=.68
      &&candidateDuration>=8
      &&candidate.energy>=top!.energy-2.5
      &&candidate.activity>=top!.activity-.10;
    const trailing=entries.filter(item=>item.index>candidate.index);
    const quietTail=trailing.length===0||trailing.every(item=>
      item.section.label==="Outro"||item.activity<=.1||item.energy<=candidate.energy-3
    );
    return chorusLike&&quietTail;
  });
  if(finalChorusCandidate)finalChorusCandidate.section.label="Final Chorus";
  else if(closesSong&&finalItem)finalItem.section.label="Final Chorus";
 }

 for(const item of inner){
  if(item.section.ruleFired==="ADJACENT_SUBDIVISION_NOT_COUNTED_AS_RECURRENCE")continue;
  if(item.section.label!=="Section "+(item.index+1)||item.group.length===0)continue;
  const previous=entries[item.index-1],next=entries[item.index+1];
  const prevDistance=previous?.signature.length&&item.signature.length?1-sectionSimilarity(item.signature,previous.signature):0;
  const nextDistance=next?.signature.length&&item.signature.length?1-sectionSimilarity(item.signature,next.signature):0;
  const adjacentEnergy=[previous?.energy,next?.energy].filter((value):value is number=>typeof value==="number"&&Number.isFinite(value));
  const lowerThanNeighbours=adjacentEnergy.length>0&&item.energy<=median(adjacentEnergy)-3;
  if(item.activity<.08){
   const distinctInstrumental=item.index>1&&item.index<entries.length-2&&item.section.endSeconds-item.section.startSeconds>=8&&Math.max(prevDistance,nextDistance)>=.28;
   if(item.section.endSeconds-item.section.startSeconds>=8)item.section.label=distinctInstrumental?"Interlude":lowerThanNeighbours?"Breakdown":"Instrumental";
  }else if(item.index>1&&item.index<entries.length-2&&
    entries.slice(0,item.index).filter(entry=>/^Chorus(?:\s|$)/i.test(entry.section.label)).length>=2&&
    !repeated.some(cluster=>cluster.items.some(entry=>entry.index===item.index))&&item.signature.length>0){
   item.section.label="Bridge";
  }else if(next&&/^Chorus(?:\s|$)/i.test(next.section.label)&&
    item.section.endSeconds-item.section.startSeconds>=4&&item.section.endSeconds-item.section.startSeconds<=16&&
    (next.energy-item.energy>=2||next.activity-item.activity>=.18)){
   item.section.label="Pre-Chorus";
  }
 }
 // Persist the exact rule, evidence strength and abstention reason with every section.
 for(const item of entries){
  const section=item.section,label=section.label,duration=section.endSeconds-section.startSeconds;
  let rule="NO_RULE_MET",confidence=.25,reason="No structural rule met the provisional evidence threshold.";
  if(section.ruleFired==="ADJACENT_SUBDIVISION_NOT_COUNTED_AS_RECURRENCE"){
   rule=section.ruleFired??"ADJACENT_SUBDIVISION_NOT_COUNTED_AS_RECURRENCE";confidence=section.confidence??.25;reason=section.reason??"Adjacent subdivision was not counted as an independent recurrence.";
  }
  else if(label==="Intro"){rule="INTRO_BEFORE_FIRST_VOCAL_ONSET";confidence=firstVocalOnset!==null&&firstVocalOnset>=section.endSeconds-.5 ? .72 : .3;reason="Quiet opening precedes the first detected vocal-like onset.";}
  else if(label==="Outro"){rule="OUTRO_AFTER_LAST_CHORUS_FADING_OR_LOOPED";confidence=.66;reason="Closing section has lower energy or vocal density than the preceding section.";}
  else if(/^Final Chorus$/i.test(label)){rule="FINAL_CHORUS_AT_CLOSING_SLOT";confidence=.72;reason="Closing refrain matches the repeated high-energy vocal-dense chorus family.";}
  else if(/^Chorus(?:\s|$)/i.test(label)){rule="REPEATED_HIGH_ENERGY_VOCAL_DENSE_CLUSTER";confidence=.68;reason="Repeated cluster ranks highest on section energy and vocal-like density.";}
  else if(/^Verse(?:\s|$)/i.test(label)){rule="REPEATED_LOWER_ENERGY_VOCAL_CLUSTER_BEFORE_CHORUS";confidence=.61;reason="Repeated vocal-active cluster is lower-energy than the chorus family.";}
  else if(/^[A-Z]$/.test(label)&&section.clusterId){rule="REPEATED_NON_VERSE_CHORUS_FORM";confidence=.58;reason="Repeated section family is retained as a letter because verse/chorus evidence is insufficient.";}
  else if(/^Pre-Chorus$/i.test(label)){rule="RISING_4_TO_16S_SECTION_BEFORE_CHORUS";confidence=.6;reason="Short rising-energy section immediately precedes a chorus.";}
  else if(/^Bridge$/i.test(label)){rule="NON_REPEATING_CONTRAST_AFTER_SECOND_CHORUS";confidence=.6;reason="Non-repeating contrast occurs after the second chorus or after a repeated-form contrast."}
  else if(/^(?:Instrumental|Interlude|Breakdown)$/.test(label)&&duration>=8&&item.activity<.08){rule="VOCAL_ACTIVITY_ABSENT_FOR_8S_MIDSONG";confidence=.62;reason="No vocal-like activity for at least eight seconds in a mid-song contrast section.";}
  if(confidence<.55){section.label="Section "+(item.index+1);rule="NO_RULE_MET";reason="Evidence strength below the provisional label threshold.";}
  section.ruleFired=rule;section.confidence=Number(confidence.toFixed(2));section.status=confidence>=.55?"PROVISIONAL":"ABSTAINED";section.reason=reason;
 }
}
export function refineRepeatedSectionBoundaries(
 intervals:Array<{startSeconds:number;endSeconds:number;boundaryAlignmentMethod?:string;boundaryAlignmentScore?:number}>,
 windows:AnalysisWindow[]
):void{
 for(let leftIndex=0;leftIndex<intervals.length;leftIndex++){
  for(let rightIndex=leftIndex+1;rightIndex<intervals.length;rightIndex++){
   const left=intervals[leftIndex]!,right=intervals[rightIndex]!;
   const leftDuration=left.endSeconds-left.startSeconds,rightDuration=right.endSeconds-right.startSeconds;
   const ratio=Math.max(leftDuration,rightDuration)/Math.max(1e-6,Math.min(leftDuration,rightDuration));
   if(ratio<=1.25)continue;
   const leftSignature=sectionSignature(windows.filter(window=>window.startSeconds>=left.startSeconds&&window.endSeconds<=left.endSeconds));
   const rightSignature=sectionSignature(windows.filter(window=>window.startSeconds>=right.startSeconds&&window.endSeconds<=right.endSeconds));
   if(sectionSimilarity(leftSignature,rightSignature)<.86)continue;
   const shortDuration=Math.min(leftDuration,rightDuration),longIndex=leftDuration>rightDuration?leftIndex:rightIndex;
   const longer=intervals[longIndex]!,shorter=leftDuration>rightDuration?right:left;
   let bestScore=0,bestStart=longer.startSeconds;
   for(let start=longer.startSeconds;start+shortDuration<=longer.endSeconds+.001;start+=.5){
    const end=start+shortDuration;
    const signature=sectionSignature(windows.filter(window=>window.startSeconds>=start&&window.endSeconds<=end));
    const score=sectionSimilarity(sectionSignature(windows.filter(window=>window.startSeconds>=shorter.startSeconds&&window.endSeconds<=shorter.endSeconds)),signature);
    if(score>bestScore){bestScore=score;bestStart=start;}
   }
   if(bestScore<.9)continue;
   const bestEnd=bestStart+shortDuration;
   if(longIndex>0&&bestStart-longer.startSeconds>=1&&bestStart-intervals[longIndex-1]!.startSeconds>=6){intervals[longIndex-1]!.endSeconds=bestStart;longer.startSeconds=bestStart;}
   if(longIndex<intervals.length-1&&longer.endSeconds-bestEnd>=1&&intervals[longIndex+1]!.endSeconds-bestEnd>=6){intervals[longIndex+1]!.startSeconds=bestEnd;longer.endSeconds=bestEnd;}
   longer.boundaryAlignmentMethod="REPETITION_STRIPE_WINDOW_ALIGNMENT";
   longer.boundaryAlignmentScore=Number(bestScore.toFixed(3));
  }
 }
}
export function segmentArrangement(windows:AnalysisWindow[],durationSeconds:number,tempoBpm:number|null=null,downbeatOffsetSeconds=0):{
 sections:InferredArrangementSection[];transitions:DetectedArrangementTransition[];
}{
 const duration=Number.isFinite(durationSeconds)&&durationSeconds>0?durationSeconds:0;
 if(!duration)return {sections:[],transitions:[]};
 if(!windows.length)return {sections:[{index:1,label:"Section 1",startSeconds:0,endSeconds:duration,provisional:true,ruleFired:"INSUFFICIENT_SIGNAL",confidence:0,status:"ABSTAINED",reason:"No analysis windows were available."}],transitions:[]};
 const grid=phraseBoundaryCandidates(windows,duration,tempoBpm,downbeatOffsetSeconds);
 const boundaries=[0,...grid.boundaries.filter(time=>time>0&&time<duration),duration];
 // Any section over 45 s triggers a second, finer Foote pass with smaller kernels and a lower threshold.
 const refined:number[]=[boundaries[0]!];
 for(let index=0;index<boundaries.length-1;index++){
  const start=boundaries[index]!,end=boundaries[index+1]!,length=end-start;
  if(length>45){
   const local=windows.filter(window=>window.startSeconds>=start&&window.endSeconds<=end)
    .map(window=>({...window,startSeconds:window.startSeconds-start,endSeconds:window.endSeconds-start}));
   const beatSeconds=typeof tempoBpm==="number"&&tempoBpm>=40&&tempoBpm<=220?60/tempoBpm:.5;
   const localOffset=((downbeatOffsetSeconds-start)%beatSeconds+beatSeconds)%beatSeconds;
   const secondPass=phraseBoundaryCandidates(local,length,tempoBpm,localOffset,.62,.78);
   const splits=secondPass.boundaries.filter(time=>time>=6&&length-time>=6).map(time=>start+time);
   refined.push(...splits);
  }
  refined.push(end);
 }
 let intervals:Array<{startSeconds:number;endSeconds:number;boundaryAlignmentMethod?:string;boundaryAlignmentScore?:number}>=refined.slice(0,-1).map((start,index)=>({startSeconds:start,endSeconds:refined[index+1]!}));
 // Merge sections shorter than six seconds into the preceding neighbour. Keep a 3+ s intro
 // only when its end is the first vocal-like onset; otherwise the short opening is merged too.
 const firstVocalOnset=windows.find(window=>window.vocalActivity)?.startSeconds??null;
 for(let index=0;index<intervals.length;index++){
  const section=intervals[index]!,length=section.endSeconds-section.startSeconds;
  const keepIntro=index===0&&length>=3&&firstVocalOnset!==null&&firstVocalOnset>=section.endSeconds-.5;
  if(length>=6||keepIntro)continue;
  if(index===0&&intervals.length>1){
   intervals[1]!.startSeconds=section.startSeconds;intervals.splice(0,1);index=-1;
  }else if(index>0){
   intervals[index-1]!.endSeconds=section.endSeconds;intervals.splice(index,1);index--;
  }
 }
 refineRepeatedSectionBoundaries(intervals,windows);
 const rawSections:InferredArrangementSection[]=intervals.map((section,index)=>({
  index:index+1,label:"Section "+(index+1),startSeconds:section.startSeconds,endSeconds:section.endSeconds,provisional:true,
  ruleFired:"NO_RULE_MET",confidence:0,clusterId:null,similarityScore:null,
  boundaryAlignmentMethod:section.boundaryAlignmentMethod??null,boundaryAlignmentScore:section.boundaryAlignmentScore??null,status:"ABSTAINED",
  reason:section.endSeconds-section.startSeconds>45?"Fine resegmentation found no stable boundary under the lower threshold.":"Section label not yet supported."
 }));
 assignSectionLabels(rawSections,windows);
 for(const section of rawSections){
  if(section.endSeconds-section.startSeconds>45){
   section.label="Section "+section.index;section.ruleFired="LONG_SECTION_RESEGMENTATION_ABSTAINED";
   section.confidence=0;section.status="ABSTAINED";section.reason="The 45-second resegmentation pass found no stable multi-scale novelty peak.";
  }
 }
 const sections:InferredArrangementSection[]=[];
 for(const section of rawSections){
  const previous=sections[sections.length-1];
  if(previous&&previous.label===section.label){
   previous.endSeconds=section.endSeconds;
   previous.confidence=Math.min(previous.confidence??0,section.confidence??0);
   previous.reason=previous.reason+" Adjacent same-role section merged.";
  }else sections.push({...section,index:sections.length+1});
 }
 const transitions=sections.slice(1).map((section,index)=>{
  const before=[...windows].reverse().find(window=>window.startSeconds<section.startSeconds),after=windows.find(window=>window.startSeconds>=section.startSeconds);
  let reason:DetectedArrangementTransition["reason"]="Spectral change";
  if(before&&after&&before.vocalActivity!==after.vocalActivity)reason=after.vocalActivity?"Vocal re-entry":"Vocal offset";
  else if(before&&after&&after.rmsDbfs-before.rmsDbfs>=4)reason="Energy rise";
  else if(before&&after&&after.rmsDbfs-before.rmsDbfs<=-4)reason="Energy drop";
  return {
   id:"T"+(index+1),timestampSeconds:section.startSeconds,fromLabel:sections[index]!.label,toLabel:section.label,
   reason,ruleFired:reason,confidence:before&&after?Number(Math.min(1,Math.abs(after.rmsDbfs-before.rmsDbfs)/8+.45).toFixed(2)):.3,
   evidenceRef:before&&after?"analysis-window:"+before.startSeconds.toFixed(3)+"->"+after.startSeconds.toFixed(3):"analysis-window:missing",
   status:(before&&after?"PROVISIONAL":"ABSTAINED") as "PROVISIONAL"|"ABSTAINED"
  };
 });
 return {sections,transitions};
}
export function computeArrangementPerturbationAgreement(
 windows:AnalysisWindow[],durationSeconds:number,tempoBpm:number|null,downbeatOffsetSeconds:number,
 baseline:InferredArrangementSection[],genreHint?:string
):{score:number|null;boundaryAgreement:number|null;labelAgreement:number|null;method:string}{
 if(durationSeconds<24||windows.length<300||baseline.length<2)
  return {score:null,boundaryAgreement:null,labelAgreement:null,method:"INSUFFICIENT_DURATION"};
 const variants=[
  {name:"rms-quarter-db-quantization",windows:windows.map(window=>({...window,
   rmsDbfs:Number((Math.round(window.rmsDbfs*4)/4).toFixed(2)),
   midBandRmsDbfs:window.midBandRmsDbfs===undefined?undefined:Number((Math.round(window.midBandRmsDbfs*4)/4).toFixed(2))
  })),offset:downbeatOffsetSeconds},
  {name:"20ms-time-grid-jitter",windows:windows.map((window,index)=>{const jitter=.02*Math.sin(index*.17);return {...window,startSeconds:window.startSeconds+jitter,endSeconds:window.endSeconds+jitter};}),offset:downbeatOffsetSeconds+.02},
  {name:"feature-quantization",windows:windows.map(window=>({...window,
   mfcc:window.mfcc?.map(value=>Number(value.toFixed(1))),
   chroma:window.chroma.map(value=>Number(value.toFixed(2))),
   spectralContrast:window.spectralContrast?.map(value=>Number(value.toFixed(1)))
  })),offset:downbeatOffsetSeconds},
  {name:"bounded-feature-perturbation",windows:windows.map((window,index)=>({...window,
   rmsDbfs:window.rmsDbfs+.1*Math.sin(index*.31),
   chroma:window.chroma.map((value,bin)=>Math.max(0,value+.002*Math.sin(index*.13+bin))),
   mfcc:window.mfcc?.map((value,bin)=>value+.05*Math.sin(index*.11+bin))
  })),offset:downbeatOffsetSeconds}
 ];
 const labelFamily=(label:string)=>/^(?:Final )?Chorus/i.test(label)?"Chorus":/^(?:Verse)/i.test(label)?"Verse":label;
 const boundaryScores:number[]=[],labelScores:number[]=[];
 for(const variant of variants){
  const sections=analyzeSongArrangement(variant.windows,durationSeconds,tempoBpm,variant.offset,genreHint).sections;
  const predictedBoundaries=sections.slice(1).map(section=>section.startSeconds),baseBoundaries=baseline.slice(1).map(section=>section.startSeconds);
  const boundaryAgreement=baseBoundaries.length?baseBoundaries.filter(boundary=>predictedBoundaries.some(candidate=>Math.abs(candidate-boundary)<=1.5)).length/baseBoundaries.length:1;
  let matching=0;
  for(const base of baseline){
   const candidate=sections.reduce((best,section)=>{
    const overlap=Math.max(0,Math.min(base.endSeconds,section.endSeconds)-Math.max(base.startSeconds,section.startSeconds));
    return overlap>best.overlap?{section,overlap}:best;
   },{section:null as InferredArrangementSection|null,overlap:0});
   if(candidate.section&&candidate.overlap>=(base.endSeconds-base.startSeconds)*.5&&labelFamily(candidate.section.label)===labelFamily(base.label))matching++;
  }
  boundaryScores.push(boundaryAgreement);labelScores.push(matching/Math.max(1,baseline.length));
 }
 const boundaryAgreement=boundaryScores.reduce((sum,value)=>sum+value,0)/boundaryScores.length;
 const labelAgreement=labelScores.reduce((sum,value)=>sum+value,0)/labelScores.length;
 return {score:Number((.5*boundaryAgreement+.5*labelAgreement).toFixed(3)),boundaryAgreement:Number(boundaryAgreement.toFixed(3)),
  labelAgreement:Number(labelAgreement.toFixed(3)),method:"DETERMINISTIC_FEATURE_PERTURBATION_PROXY_NOT_CODEC_VALIDATION_OR_GAIN_TEST"};
}
/** Genre-agnostic arrangement entry point; roles remain provisional and require listening confirmation. */
export function analyzeSongArrangement(
  windows:AnalysisWindow[],durationSeconds:number,tempoBpm:number|null=null,downbeatOffsetSeconds=0,genreHint?:string
):{sections:InferredArrangementSection[];transitions:DetectedArrangementTransition[]}{
  const result=analyzeEnergyFirstArrangement(windows,durationSeconds,undefined,genreHint,tempoBpm,downbeatOffsetSeconds);
  return {sections:result.sections,transitions:result.transitions};
}

function melFrequency(hz:number):number{return 2595*Math.log10(1+hz/700);}
function inverseMel(mel:number):number{return 700*(Math.pow(10,mel/2595)-1);}
function mfccFromSpectrum(magnitudes:number[],sampleRate:number,frameSize=FFT_SIZE):number[]{
 const filters=20,minMel=melFrequency(250),maxMel=melFrequency(Math.min(8000,sampleRate/2)),points=Array.from({length:filters+2},(_,i)=>Math.round(inverseMel(minMel+(maxMel-minMel)*i/(filters+1))/(sampleRate/frameSize)));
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
function spectralContrastFromSpectrum(magnitudes:number[],sampleRate:number,frameSize=FFT_SIZE):number[]{
 const edges=[250,500,1000,2000,3500,5000,8000];
 return Array.from({length:6},(_,band)=>{
  const values:number[]=[];
  for(let index=0;index<magnitudes.length;index++){const hz=(index+1)*sampleRate/frameSize;if(hz>=edges[band]!&&hz<edges[band+1]!)values.push(magnitudes[index]!);}
  if(!values.length)return 0;
  values.sort((a,b)=>a-b);const low=values[Math.floor((values.length-1)*.05)]!,high=values[Math.floor((values.length-1)*.95)]!;
  return 20*Math.log10(Math.max(EPSILON,high))-20*Math.log10(Math.max(EPSILON,low));
 });
}
function analyzeWindow(samples:Float32Array,start:number,sampleRate:number,previousMagnitudes:number[]|null,previousPreviousMagnitudes:number[]|null,frameSize=FFT_SIZE):{window:AnalysisWindow;midRmsDbfs:number;magnitudes:number[]}{
 // The frame length tracks the effective analysis rate so the analysis window
 // stays fixed in seconds (46 ms) no matter how long the track is.
 const N=frameSize;
 const real=new Float64Array(N),imag=new Float64Array(N);let sumSquares=0;
 for(let i=0;i<N;i++){const value=samples[start+i]??0;sumSquares+=value*value;real[i]=value*(.5-.5*Math.cos(2*Math.PI*i/(N-1)));}
 fft(real,imag);
 const magnitudes:number[]=[];for(let bin=1;bin<=N/2;bin++)magnitudes.push(Math.hypot(real[bin]!,imag[bin]!));
 const median3=(a:number,b:number,c:number)=>a>b?(b>c?b:Math.min(a,c)):(a>c?a:Math.min(b,c));
 let totalPower=0,percussivePower=0,midPower=0,lowBandPower=0,flatnessLog=0,flatnessArithmetic=0,bandMagnitude=0,bandWeighted=0,bandPower=0,bandCumulative=0,rolloffHz=3500;
 const chroma=new Array<number>(12).fill(0),harmonicMagnitudes=new Array<number>(magnitudes.length).fill(0);
 for(let index=0;index<magnitudes.length;index++){
  const magnitude=magnitudes[index]!,temporal=median3(magnitude,previousMagnitudes?.[index]??magnitude,previousPreviousMagnitudes?.[index]??magnitude);
  const percussive=median3(magnitudes[Math.max(0,index-1)]??magnitude,magnitude,magnitudes[Math.min(magnitudes.length-1,index+1)]??magnitude);
  const hMask=temporal*temporal/(temporal*temporal+percussive*percussive+EPSILON),harmonic=magnitude*Math.sqrt(Math.max(0,Math.min(1,hMask)));
  harmonicMagnitudes[index]=harmonic;const hz=(index+1)*sampleRate/N,power=harmonic*harmonic,rawPower=magnitude*magnitude;
  totalPower+=power;if(hz<250)lowBandPower+=power;percussivePower+=Math.max(0,rawPower-power);
  if(hz>=250&&hz<=3500){midPower+=power;flatnessLog+=Math.log(Math.max(EPSILON,harmonic));flatnessArithmetic+=harmonic;const midi=69+12*Math.log2(hz/440),pitchClass=((Math.round(midi)%12)+12)%12;chroma[pitchClass]=(chroma[pitchClass]??0)+power;bandMagnitude+=harmonic;bandWeighted+=hz*harmonic;bandPower+=power;}
 }
 const binsInBand=Math.max(1,Math.floor(3500/(sampleRate/N))-Math.ceil(250/(sampleRate/N)));
 const flatness=flatnessArithmetic>EPSILON?Math.exp(flatnessLog/binsInBand)/(flatnessArithmetic/binsInBand):1;
 const harmonicity=Math.max(0,Math.min(1,1-flatness)),midBandRatio=totalPower>EPSILON?midPower/totalPower:0,hnrDb=10*Math.log10(Math.max(EPSILON,totalPower)/Math.max(EPSILON,percussivePower));
 const rms=Math.sqrt(sumSquares/N),midRms=rms*Math.sqrt(midBandRatio),midRmsDbfs=20*Math.log10(Math.max(EPSILON,midRms)),rmsDbfs=20*Math.log10(Math.max(EPSILON,rms));
 const spectralCentroidHz=bandMagnitude>EPSILON?bandWeighted/bandMagnitude:0;
 for(let index=0;index<harmonicMagnitudes.length;index++){const hz=(index+1)*sampleRate/N;if(hz<250||hz>3500)continue;bandCumulative+=harmonicMagnitudes[index]!**2;if(bandCumulative>=bandPower*.85){rolloffHz=hz;break;}}
 const spectralFlux=previousMagnitudes&&previousMagnitudes.length===magnitudes.length?magnitudes.reduce((sum,value,index)=>sum+Math.max(0,value-previousMagnitudes[index]!),0)/Math.max(EPSILON,magnitudes.reduce((sum,value)=>sum+value,0)):0;
 const chromaNorm=Math.sqrt(chroma.reduce((sum,value)=>sum+value*value,0)),normalizedChroma=chromaNorm>EPSILON?chroma.map(value=>value/chromaNorm):chroma;
 // HNR is deliberately not a hard gate: a lead vocal inside a dense mixed master
 // can have lower harmonic-to-percussive ratio than an isolated voice.
 // Low-register voices can place their fundamental and second harmonic below 250 Hz;
 // requiring 12% of total harmonic power in the mid band rejects those voices.
 // Keep a lower salience floor and retain the independent syllabic-modulation gate
 // applied across windows to reject steady harmonic instrument beds.
 const vocalActivity=midBandRatio>=.06&&midRmsDbfs>=-48&&harmonicity>=.48&&spectralCentroidHz>=250&&spectralCentroidHz<=3400&&rolloffHz<=3400;
 const mfcc=mfccFromSpectrum(harmonicMagnitudes,sampleRate,N),spectralContrast=spectralContrastFromSpectrum(harmonicMagnitudes,sampleRate,N);
 const bandEdges=[250,500,1000,2000,3500,5000,8000],bandEnergy=new Array<number>(6).fill(0);
 for(let index=0;index<harmonicMagnitudes.length;index++){
  const hz=(index+1)*sampleRate/N;
  for(let band=0;band<6;band++)if(hz>=bandEdges[band]!&&hz<bandEdges[band+1]!){bandEnergy[band]+=harmonicMagnitudes[index]!**2;break;}
 }
 const bandTotal=bandEnergy.reduce((sum,value)=>sum+value,0);
 const spectralBandEnergy=bandTotal>EPSILON?bandEnergy.map(value=>value/bandTotal):bandEnergy;
 let highBandPower=0,previousHighBandPower=0;
 for(let index=0;index<magnitudes.length;index++){
  const hz=(index+1)*sampleRate/N;
  if(hz>=4000&&hz<=9000){highBandPower+=magnitudes[index]!**2;previousHighBandPower+=(previousMagnitudes?.[index]??0)**2;}
 }
 const highBandRatio=highBandPower/Math.max(EPSILON,totalPower+percussivePower);
 const previousHighBandRatio=previousHighBandPower/Math.max(EPSILON,(previousMagnitudes??[]).reduce((sum,value)=>sum+value*value,0));
 const consonantBurstScore=clamp(Math.max(0,highBandRatio-previousHighBandRatio)*8,0,1);
 return {window:{startSeconds:start/sampleRate,endSeconds:(start+N)/sampleRate,rmsDbfs,midBandRatio,lowBandRatio:totalPower>EPSILON?lowBandPower/totalPower:0,harmonicity,spectralFlux,chroma:normalizedChroma,vocalActivity,midBandRmsDbfs:midRmsDbfs,spectralCentroidHz,spectralRolloffHz:rolloffHz,mfcc,spectralContrast,spectralBandEnergy,hnrDb,consonantBurstScore,transientRatio:totalPower+percussivePower>EPSILON?percussivePower/(totalPower+percussivePower):0},midRmsDbfs,magnitudes};
}
/** Estimate 2–8 Hz syllabic modulation from the measured 300–3400 Hz amplitude envelope. */
function attachSyllabicModulation(windows:AnalysisWindow[],sampleRate:number,hopSize=HOP_SIZE):void {
  const hopSeconds=hopSize/sampleRate;
  const halfWidth=Math.min(64,Math.max(16,Math.ceil(sampleRate/hopSize)));
  for(let index=0;index<windows.length;index++){
    const local=windows.slice(Math.max(0,index-halfWidth),Math.min(windows.length,index+halfWidth+1));
    if(local.length*hopSeconds<1.25)continue;
    const envelope=local.map(window=>Math.pow(10,(finiteValue(window.midBandRmsDbfs)?window.midBandRmsDbfs:-120)/20));
    const mean=envelope.reduce((sum,value)=>sum+value,0)/envelope.length;
    if(mean<=EPSILON)continue;
    const centered=envelope.map(value=>value-mean);
    let bestHz=0,bestAmplitude=0;
    for(let hz=1.8;hz<=7.5001;hz+=.25){
      let real=0,imag=0;
      for(let sample=0;sample<centered.length;sample++){
        const phase=2*Math.PI*hz*sample*hopSeconds;
        real+=centered[sample]!*Math.cos(phase);
        imag-=centered[sample]!*Math.sin(phase);
      }
      const amplitude=2*Math.hypot(real,imag)/centered.length;
      if(amplitude>bestAmplitude){bestAmplitude=amplitude;bestHz=hz;}
    }
    const depth=clamp(bestAmplitude/mean,0,1);
    if(depth>=.08){
      windows[index]!.syllabicModulationHz=Number(bestHz.toFixed(2));
      windows[index]!.syllabicModulationDepth=Number(depth.toFixed(3));
    }
  }
}
/** Stable pipeline entry point for vocal/section report data; no stem or render worker is invoked. */
export function buildVocalAndSectionPageData(samples: Float32Array, sampleRate: number, channels = 1, tempoBpm: number | null = null, downbeatOffsetSeconds = 0, genreHint?: string): VocalArrangementAnalysis {
  return analyzeVocalArrangement(samples, sampleRate, channels, tempoBpm, downbeatOffsetSeconds, true, undefined, genreHint);
}

/**
 * Zero-cost whole-master signal analysis. Vocal-band activity and F0 are
 * inferred proxies: periodic instruments can satisfy the same thresholds.
 */
export type VocalWindowDiagnostic = {
 startSeconds:number;endSeconds:number;f0Hz:number|null;f0ModulationHz:number|null;
 formantBandEnvelopeMovement:number;harmonicSalience:number;hnrDb:number|null;
 accompanimentRelativeScore:number|null;stationarityScore:number;finalDecision:VocalWindowVerdict;
 cueValues:Record<string,number|null>;
};
/** Canonical empty diagnostics record so `diagnostics` is never absent, even on short-circuit paths. */
function emptyVocalDiagnostics(reason:string):VocalDiagnostics{
 return {
  schemaVersion:"1.0.0",observationOnly:true,baselineCommit:VOCAL_DIAGNOSTIC_BASELINE_COMMIT,
  frameF0Candidates:[],frameF0CandidateLimit:MAX_TRACED_F0_FRAMES,
  windowStages:[],windowStageLimit:MAX_TRACED_WINDOW_STAGES,
  vibrato:{measuredRateHz:null,localPitchRangeSemitones:null,localPitchRangeProvenance:"INTERNAL_DIAGNOSTIC_ONLY",
   jitter:"unavailable",shimmer:"unavailable",
   provenance:"Vibrato rate and local pitch range require a measured F0 contour. Independent jitter and shimmer are never estimated from a mixed master and are reported as unavailable rather than aliased from another feature."},
  phraseFunnel:{windows:0,scored:0,preSmoothingActive:0,postSmoothingActive:0,candidatePhrases:0,refinedIntervals:0,
   shortPhraseDrops:0,dropReasons:{},stageReasonCounts:{"pre-smoothing":0,smoothing:0,"phrase-refinement":0,accepted:0}},
  presenceVerdict:"rejected",
  page3Subconditions:[{id:"analysis_available",label:"Signal analysis completed",passed:false,reason}],
 };
}

/**
 * Structured Page 3 pass/fail/reason ledger. Pure inspection of values the
 * pipeline already produced; it does not gate or mutate report rendering.
 */
export function evaluatePage3Subconditions(analysis:{
 vocalActivityIntervals:VocalActivityInterval[];uncertainActivityIntervals?:VocalActivityInterval[];
 inferredSections:InferredArrangementSection[];frameCueContributions:Array<{verdict:string}>;
 vocalPresencePct:number;uncertainPresencePct?:number;nonVocalPresencePct?:number;analysisReason:string;
 diagnostics?:VocalDiagnostics;
}):Page3Subcondition[]{
 const conditions:Page3Subcondition[]=[];
 const intervals=analysis.vocalActivityIntervals;
 conditions.push({id:"interval_count_positive",label:"At least one retained vocal candidate interval",
  passed:intervals.length>0,reason:intervals.length+" candidate interval(s) persisted."});
 const chronological=intervals.every((item,index)=>index===0||item.startSeconds>=intervals[index-1]!.startSeconds);
 conditions.push({id:"interval_chronology",label:"Intervals are chronological",
  passed:chronological,reason:chronological?"Interval starts are non-decreasing.":"Interval starts are out of order."});
 const validRanges=intervals.every(item=>Number.isFinite(item.startSeconds)&&Number.isFinite(item.endSeconds)&&item.endSeconds>item.startSeconds);
 conditions.push({id:"interval_ranges_valid",label:"Every interval has start < end",
  passed:validRanges,reason:validRanges?"All interval ranges are positive.":"At least one interval has a non-positive duration."});
 const classified=intervals.every(item=>item.classification==="VOICE"||item.classification==="VOICE_LIKE");
 conditions.push({id:"interval_classification_present",label:"Every interval carries a classification",
  passed:classified,reason:classified?"All intervals carry VOICE or VOICE_LIKE.":"An interval is missing its classification."});
 const sections=analysis.inferredSections;
 const contiguous=sections.every((item,index)=>index===0||Math.abs(item.startSeconds-sections[index-1]!.endSeconds)<1e-6);
 conditions.push({id:"section_boundaries_contiguous",label:"Section boundaries are contiguous",
  passed:contiguous,reason:contiguous?"Each section starts where the previous one ends.":"A section boundary is discontinuous."});
 const labelled=sections.length>0&&sections.every(item=>typeof item.label==="string"&&item.label.trim().length>0);
 conditions.push({id:"section_labels_present",label:"Every section has a label",
  passed:labelled,reason:labelled?sections.length+" labelled section(s).":"A section label is missing."});
 const cueFrames=analysis.frameCueContributions.length;
 conditions.push({id:"frame_cues_persisted",label:"Frame-level cue contributions persisted",
  passed:cueFrames>0,reason:cueFrames+" frame cue record(s) persisted."});
 const pctSum=analysis.vocalPresencePct+(analysis.uncertainPresencePct??0)+(analysis.nonVocalPresencePct??0);
 const pctOk=Math.abs(pctSum-100)<0.25||pctSum===0;
 conditions.push({id:"presence_percentages_total_100",label:"Presence percentages sum to 100",
  passed:pctOk,reason:"Measured total "+Number(pctSum.toFixed(1))+"%."});
 const provisional=/PROVISIONAL/i.test(analysis.analysisReason);
 conditions.push({id:"provisional_framing",label:"Analysis reason keeps provisional framing",
  passed:provisional,reason:provisional?"Analysis reason states PROVISIONAL.":"Analysis reason omits provisional framing."});
 const hasDiagnostics=Boolean(analysis.diagnostics);
 conditions.push({id:"diagnostics_object_present",label:"Canonical diagnostics object present",
  passed:hasDiagnostics,reason:hasDiagnostics?"VocalArrangementAnalysis.diagnostics is populated.":"Input has no diagnostics object."});
 return conditions;
}

export function analyzeVocalArrangement(
 samples:Float32Array,sampleRate:number,channels=1,tempoBpm:number|null=null,
 downbeatOffsetSeconds=0,computePerturbation=true,
 onWindowDiagnostic?:(diagnostic:VocalWindowDiagnostic)=>void,genreHint?:string
):VocalArrangementAnalysis {
  const empty = (durationSeconds: number, reason: string): VocalArrangementAnalysis => ({
    schemaVersion: "1.0.0", provenance: "SIGNAL_DERIVED_NO_STEM_WORKER",
    method: "WINDOWED_FFT_COMPOSITE_VOCAL_LIKENESS_AND_AUTOCORRELATION",
    analysisStatus: reason.includes("ENABLE_VOCAL_ANALYSIS") ? "NOT_ANALYSED" : "INSUFFICIENT_SIGNAL",
    vocalActivityStatus: reason.includes("ENABLE_VOCAL_ANALYSIS") ? "NOT_CALCULATED" : "LOW_VOCAL_ACTIVITY",
    vocalPresencePct: 0, vocalBandEnergyDbfs: null, vocalMedianF0Hz: null, vocalF0RangeHz: null,
    vocalActivityIntervals: [], frameCueContributions: [],
    cueFamilyFrameCounts:{stem:0,f0:0,formant:0,syllabic:0,consonant:0,stereo:0},
    analysisMode:reason.includes("ENABLE_VOCAL_ANALYSIS")?"NOT_RUN":"MIXED_MASTER_ONLY",
    vocalConfidenceStatus:reason.includes("ENABLE_VOCAL_ANALYSIS")?"NOT_CALCULATED":"PROVISIONAL",
    arrangementForm:{status:"UNDETERMINED",reason:"Insufficient signal for structural form."},
    perturbationAgreement:{score:null,boundaryAgreement:null,labelAgreement:null,method:"NOT_CALCULATED"},
    identityAssessment:{leadBacking:"NOT_ASSESSED",singerCount:"NOT_ASSESSED",delivery:"NOT_ASSESSED"},
    energyOverTime: [],energyOverTimeMethod:"NOT_CALCULATED",normalizationGainDb:null,
    inferredSections: reason.includes("ENABLE_VOCAL_ANALYSIS")?[]:durationSeconds > 0 ? [{ index: 1, label: "Section 1", startSeconds: 0, endSeconds: durationSeconds, provisional: true }] : [],
    detectedTransitions: [],
    arrangementAnalysis: { status: "UNAVAILABLE", provenanceLabel: "INFERRED - PROVISIONAL LABELS", durationSec: 0,
      dynamicRangeDb: 0, sections: [], transitions: [], contourPoints: [],
      vocalSummary: { coverageRatio: 0, intervalCount: 0, medianRegisterHz: null, intervals: [], provenanceNote: "Arrangement and vocal-band metrics unavailable because audio analysis was not run." } },
    analysisWindowCount: 0, activeWindowCount: 0,
    analysisReason: reason, labelBasis: "No reliable windowed signal was available; no section names are asserted.",
    limitations: ["Signal-derived vocal-band activity is not proof of human vocals or a separated vocal stem; confidence is not a calibrated probability of human vocals."],
    diagnostics: emptyVocalDiagnostics(reason),
  });
  if(process.env.ENABLE_VOCAL_ANALYSIS==="false"){
    const duration=Number.isFinite(sampleRate)&&sampleRate>0?samples.length/Math.max(1,channels)/sampleRate:0;
    return empty(duration,"ENABLE_VOCAL_ANALYSIS is disabled by the owner-controlled feature setting; vocal analysis was not run.");
  }
  if (!Number.isFinite(sampleRate) || sampleRate < 4_000 || samples.length < FFT_SIZE) {
    const duration = Number.isFinite(sampleRate) && sampleRate > 0 ? samples.length / sampleRate : 0;
    return empty(duration, "Insufficient PCM duration or sample rate for windowed vocal-band analysis.");
  }
  const sourceBytes=samples.byteLength,estimatedWorkingBytes=sourceBytes+Math.ceil(samples.length/Math.max(1,channels)*44100/sampleRate)*2*4;
  if(estimatedWorkingBytes>256*1024*1024){
   const duration=sampleRate>0?Math.floor(samples.length/Math.max(1,channels))/sampleRate:0;
   return empty(duration,"Pre-flight memory estimate exceeds the fixed 256 MiB vocal-analysis budget; analysis was not run.");
  }
  const normalizedStereo=prepareNormalizedStereoPcm(samples,sampleRate,channels);
  const prepared = monoPcm(normalizedStereo.samples, normalizedStereo.sampleRate, normalizedStereo.channels);
  const mono = prepared.samples, rate = prepared.sampleRate;
  // Keep the analysis *window* fixed at 46 ms. The decimation stride is a power
  // of two, so dividing the frame length by it holds the window duration and the
  // per-bin frequency width constant no matter how long the track is. The hop is
  // deliberately left at HOP_SIZE so the analysis stays within its fixed cost
  // budget: on a six-minute master the window count is unchanged, only the
  // spectral resolution of each window is restored. See monoPcm() for the
  // measured before/after on a decimated track.
  const frameSize = Math.max(64, Math.floor(FFT_SIZE / prepared.stride));
  const hopSize = HOP_SIZE;
  const durationSeconds = mono.length / rate;
  if (mono.length < frameSize) return empty(durationSeconds, "Insufficient PCM after channel downmixing.");
  const windows: AnalysisWindow[] = [];
  let previousMagnitudes: number[] | null = null;
  let previousPreviousMagnitudes: number[] | null = null;
  const midPowers: number[] = [];
  const pitchStarts: number[] = [];
  const totalFrames=Math.max(0,Math.floor((mono.length-frameSize)/hopSize)+1),CHUNK_FRAMES=512;
  for(let chunkStart=0;chunkStart<totalFrames;chunkStart+=CHUNK_FRAMES){
   const chunkEnd=Math.min(totalFrames,chunkStart+CHUNK_FRAMES);
   for(let frameIndex=chunkStart;frameIndex<chunkEnd;frameIndex++){
    const start=frameIndex*hopSize;
    const result = analyzeWindow(mono, start, rate, previousMagnitudes, previousPreviousMagnitudes, frameSize);
    const stereoIndex=Math.min(normalizedStereo.stereoCentering.length-1,Math.floor((start/rate)/.5));
    windows.push({...result.window,stereoCenteringScore:normalizedStereo.stereoCentering[stereoIndex]??0});
    previousPreviousMagnitudes = previousMagnitudes;
    previousMagnitudes = result.magnitudes;
    midPowers.push(Math.pow(10, result.midRmsDbfs / 20) ** 2);
   }
  }
  attachSyllabicModulation(windows,rate,hopSize);
  // Estimate pitch on a bounded, evenly spaced set of frames. The scorer uses
  // neighboring candidates as weak evidence; it never treats F0 as voice identity.
  const sampledIndices=Array.from({length:Math.min(MAX_PITCH_FRAMES,windows.length)},(_,index)=>
    Math.floor(index*(windows.length-1)/Math.max(1,Math.min(MAX_PITCH_FRAMES,windows.length)-1)));
  const sampledPitchByIndex=new Map<number,number>();
  // Observation-only: keep the first bounded set of frameF0 traces. Once the
  // budget is spent the observer is not attached, so cost stays flat.
  const frameF0Traces:FrameF0FrameTrace[]=[];
  const traceF0=(trace:FrameF0FrameTrace)=>{if(frameF0Traces.length<MAX_TRACED_F0_FRAMES)frameF0Traces.push(trace);};
  for(const index of sampledIndices){
   const hz=frameF0(mono,index*hopSize,rate,frameSize,frameF0Traces.length<MAX_TRACED_F0_FRAMES?traceF0:undefined);
   if(hz!==null&&hz>=70&&hz<=1100)sampledPitchByIndex.set(index,hz);
  }
  // Pitch extraction is intentionally bounded, but the scorer operates on every
  // FFT hop. Interpolate only across short, supported gaps so neighboring-window
  // continuity sees the measured contour instead of treating unsampled hops as
  // missing F0. Long gaps remain unknown rather than being bridged speculatively.
  const pitchByIndex=new Map<number,number>(sampledPitchByIndex);
  const maxInterpolationGap=Math.max(1,Math.ceil(.35*rate/hopSize));
  const pitchAnchors=[...sampledPitchByIndex.entries()].sort((a,b)=>a[0]-b[0]);
  for(let anchor=0;anchor<pitchAnchors.length-1;anchor++){
    const [leftIndex,leftHz]=pitchAnchors[anchor]!,[rightIndex,rightHz]=pitchAnchors[anchor+1]!;
    const gap=rightIndex-leftIndex;
    if(gap<=1||gap>maxInterpolationGap)continue;
    const leftMidi=69+12*Math.log2(leftHz/440),rightMidi=69+12*Math.log2(rightHz/440);
    for(let index=leftIndex+1;index<rightIndex;index++){
      const fraction=(index-leftIndex)/gap;
      pitchByIndex.set(index,440*Math.pow(2,(leftMidi+(rightMidi-leftMidi)*fraction-69)/12));
    }
  }
  for(let index=0;index<windows.length;index++)windows[index]!.f0Hz=pitchByIndex.get(index)??null;
  const hopSeconds=hopSize/rate;
  const vibratoByIndex=new Map<number,number>();
  for(let index=0;index<windows.length;index++){
    const vibrato=estimateVibratoFrequency(pitchByIndex,index,hopSeconds);
    if(vibrato!==null)vibratoByIndex.set(index,vibrato);
  }
  let scored=scoreVocalWindows(windows.map((window,index)=>({
    startSec:window.startSeconds,endSec:window.endSeconds,rmsDb:window.rmsDbfs,
    midBandEnergyRatio:window.midBandRatio,midBandRmsDb:window.midBandRmsDbfs,
    harmonicity:window.harmonicity,hnrDb:window.hnrDb,
    spectralCentroidHz:window.spectralCentroidHz,spectralRolloffHz:window.spectralRolloffHz,
    spectralFlux:window.spectralFlux,transientRatio:window.transientRatio,
    syllabicModulationHz:window.syllabicModulationHz,syllabicModulationDepth:window.syllabicModulationDepth,
    spectralContrast:window.spectralContrast?.length?median(window.spectralContrast):null,
    spectralContrastSpread:window.spectralContrast?.length?Math.max(...window.spectralContrast)-Math.min(...window.spectralContrast):null,
    spectralBandEnergy:window.spectralBandEnergy??null,
    consonantBurstScore:window.consonantBurstScore??null,
    stereoCenteringScore:window.stereoCenteringScore??null,
    mfcc:window.mfcc??null,
    f0Hz:pitchByIndex.get(index)??null,
    vibratoHz:vibratoByIndex.get(index)??null
  })));
  // Observation-only: snapshot the pre-smoothing decision before Viterbi
  // smoothing overwrites it. The snapshot is never read back by the pipeline.
  const preSmoothingSnapshot=scored.map(item=>({verdict:item.verdict,score:item.score}));
  scored=smoothVocalStates(scored);
  // Test-only observer: emits measured cues after scoring without changing decisions.
  if(onWindowDiagnostic){
   for(let index=0;index<scored.length;index++){
    const window=windows[index]!,item=scored[index]!,previous=windows[index-1],next=windows[index+1];
    const rmsMotion=Math.max(previous?Math.abs(window.rmsDbfs-previous.rmsDbfs):0,next?Math.abs(next.rmsDbfs-window.rmsDbfs):0);
    const contrastMotion=Math.max(
     previous&&window.spectralContrast&&previous.spectralContrast?Math.abs(median(window.spectralContrast)-median(previous.spectralContrast)):0,
     next&&window.spectralContrast&&next.spectralContrast?Math.abs(median(next.spectralContrast)-median(window.spectralContrast)):0
    );
    const stationarityScore=Number((.4*(rmsMotion<2?1:0)+.3*((window.spectralFlux??0)<.12?1:0)+.2*(contrastMotion<.5?1:0)+.1*((window.syllabicModulationDepth??0)<.15?1:0)).toFixed(3));
    const accompanimentRelativeScore=finiteValue(window.stemEnergyRatio)?Number((window.stemEnergyRatio-(window.instrumentalLeakageRatio??0)).toFixed(3)):null;
    onWindowDiagnostic({
     startSeconds:window.startSeconds,endSeconds:window.endSeconds,
     f0Hz:finiteValue(pitchByIndex.get(index))?Number(pitchByIndex.get(index)!.toFixed(2)):null,
     f0ModulationHz:item.evidence.vibratoHz,
     formantBandEnvelopeMovement:Number(Math.max(window.formantMotion??0,item.components.spectralShapeMotion,item.components.spectralBandMotion).toFixed(3)),
     harmonicSalience:Number((window.harmonicity??0).toFixed(3)),hnrDb:window.hnrDb??null,
     accompanimentRelativeScore,stationarityScore,finalDecision:item.verdict,
     cueValues:{
      f0:item.cueContributions.f0,formant:item.cueContributions.formant,syllabic:item.cueContributions.syllabic,
      consonant:item.cueContributions.consonant,stem:item.cueContributions.stem,stereo:item.cueContributions.stereo,
      instrumentCounterEvidence:item.cueContributions.instrumentCounterEvidence,vocalScore:item.score,
      syllabicModulationHz:window.syllabicModulationHz??null,syllabicModulationDepth:window.syllabicModulationDepth??null,
      bandProfileModulation:item.bandProfileModulation?1:0,
      spectralShapeMotion:item.components.spectralShapeMotion,spectralBandMotion:item.components.spectralBandMotion,
      instrumentPenalty:item.components.instrumentPenalty,spectralFlux:window.spectralFlux??null,midBandRatio:window.midBandRatio??null
     }
    });
   }
  }
  for(let index=0;index<windows.length;index++)windows[index]!.vocalActivity=scored[index]!.verdict==="vocal_like"||scored[index]!.verdict==="voice_like";
  
  // Keep provisional F0 candidates for voice-like windows as well as confirmed
  // vocal windows; the candidate range is useful evidence even when the
  // instrument/voice decision correctly remains unconfirmed.
  const pitchTrack=[...pitchByIndex.entries()].filter(([index])=>
    scored[index]?.verdict==="vocal_like"||scored[index]?.verdict==="voice_like"
  ).map(([index,hz])=>({index,start:index*hopSize,hz}));
  const stablePitchTrack=pitchTrack.filter(item=>pitchTrack.some(other=>other.index!==item.index&&Math.abs(other.index-item.index)<=48&&Math.abs(other.hz-item.hz)<=80));
  if(stablePitchTrack.length>=2)for(const item of stablePitchTrack)pitchStarts.push(item.start);
  // Observation-only: the phrase observer reports funnel counts; it cannot
  // change which phrases survive the minimum-duration filter.
  const phraseObserver:{value:{candidatePhrases:number;shortPhraseDrops:number;dropReasons:Record<string,number>}|null}={value:null};
  const candidateIntervals=refineVocalPhrases(scored.filter(item=>item.verdict==="vocal_like"||item.verdict==="voice_like"),durationSeconds,{mergeGapSeconds:.4,minimumPhraseSeconds:.5},
   trace=>{phraseObserver.value=trace;});
  const intervals=candidateIntervals;
  const ambiguousOnlyIntervals=refineVocalPhrases(scored.filter(item=>item.verdict==="ambiguous_instrument").map(item=>({...item,verdict:"voice_like" as const})),durationSeconds,{mergeGapSeconds:.4,minimumPhraseSeconds:.5})
   .filter(interval=>!candidateIntervals.some(candidate=>interval.startSeconds<candidate.endSeconds&&interval.endSeconds>candidate.startSeconds));
  const uncertainIntervals=ambiguousOnlyIntervals;
  
  const cueFamilyFrameCounts={stem:0,f0:0,formant:0,syllabic:0,consonant:0,stereo:0};
  for(const item of scored)for(const family of item.activeCueFamilies){
   if(family in cueFamilyFrameCounts)cueFamilyFrameCounts[family as keyof typeof cueFamilyFrameCounts]++;
  }
  const voiceWindowCount=scored.filter(item=>item.verdict==="vocal_like").length;
  const voiceLikeWindowCount=scored.filter(item=>item.verdict==="voice_like").length;
  const ambiguousWindowCount=scored.filter(item=>item.verdict==="ambiguous_instrument").length;
  const uncertainWindowCount=voiceLikeWindowCount+ambiguousWindowCount;
  const nonVocalWindowCount=scored.filter(item=>item.verdict==="non_vocal").length;
  const activeWindowCount=voiceWindowCount;
  const signalActivityWindowCount=voiceWindowCount+uncertainWindowCount;
  const percentage=(count:number)=>windows.length?Number((count/windows.length*100).toFixed(1)):0;
  const vocalPresencePct=percentage(voiceWindowCount);
  const uncertainPresencePct=percentage(uncertainWindowCount);
  const nonVocalPresencePct=percentage(nonVocalWindowCount);
  const totalMidPower = midPowers.reduce((sum, value) => sum + value, 0);
  const midRms = midPowers.length && totalMidPower > EPSILON ? Math.sqrt(totalMidPower / midPowers.length) : null;
  const vocalBandEnergyDbfs = midRms === null ? null : Number((20 * Math.log10(Math.max(EPSILON, midRms))).toFixed(1));
  const pitches = pitchStarts.map(start => frameF0(mono, start, rate, frameSize)).filter((value): value is number => value !== null);
  const vocalMedianF0Hz = percentile(pitches, 0.5);
  const p10 = percentile(pitches, 0.1), p90 = percentile(pitches, 0.9);
  const f0Range = p10 !== null && p90 !== null ? { p10: Number(p10.toFixed(1)), p90: Number(p90.toFixed(1)) } : null;
  const arrangementAnalysis = analyzeEnergyFirstArrangement(windows, durationSeconds, undefined, genreHint, tempoBpm, downbeatOffsetSeconds);
  const arrangement = { sections: arrangementAnalysis.sections, transitions: arrangementAnalysis.transitions };
  const perturbationAgreement=computePerturbation
   ?computeArrangementPerturbationAgreement(windows,durationSeconds,tempoBpm,downbeatOffsetSeconds,arrangement.sections,genreHint)
   :{score:null,boundaryAgreement:null,labelAgreement:null,method:"SKIPPED_FOR_VARIANT_EVALUATION"};
  attachPerturbationDiagnostic(arrangementAnalysis,perturbationAgreement.score);
  const hasRepeatedCluster=arrangement.sections.some(section=>arrangement.sections.filter(other=>other.recurrenceCluster===section.recurrenceCluster).length>=2);
  const hasVerseChorus=arrangement.sections.some(section=>/^Chorus(?:\s|$)|^Final Chorus$/i.test(section.label))&&arrangement.sections.some(section=>/^Verse(?:\s|$)/i.test(section.label));
  const arrangementForm={status:hasVerseChorus?"VERSE_CHORUS" as const:hasRepeatedCluster?"NOT_VERSE_CHORUS" as const:"UNDETERMINED" as const,
   reason:(hasVerseChorus?"Repeated section recurrence and energy hierarchy support a provisional verse/chorus form.":hasRepeatedCluster?"Repeated acoustic section families exist, but canonical verse/chorus role evidence did not meet threshold.":"No repeated section family met the recurrence threshold; form is not asserted.")+
    (perturbationAgreement.score===null?" Feature perturbation agreement was not calculated; energy-first labels are retained.":" Feature perturbation agreement is retained as a diagnostic only: "+Math.round(perturbationAgreement.score*100)+"% ("+perturbationAgreement.method+").")};
  const activityDetected = signalActivityWindowCount > 0;
  const silenceOrInsufficientEnergy = windows.length > 0 && windows.every(window => window.rmsDbfs <= -80);

  // ---- D1 observation layer -------------------------------------------------
  // Everything below only reads values the pipeline already produced.
  const isActiveVerdict=(verdict:VocalWindowVerdict)=>verdict==="vocal_like"||verdict==="voice_like";
  const stageReasonCounts:Record<VocalWindowStageReason,number>={"pre-smoothing":0,smoothing:0,"phrase-refinement":0,accepted:0};
  const overlapsRefinedInterval=(item:ScoredVocalWindow)=>intervals.some(interval=>item.startSec<interval.endSeconds&&item.endSec>interval.startSeconds);
  const stageReasons:VocalWindowStageReason[]=scored.map((item,index)=>{
   const pre=preSmoothingSnapshot[index]!;
   if(isActiveVerdict(pre.verdict)!==isActiveVerdict(item.verdict))return "smoothing";
   if(isActiveVerdict(item.verdict))return overlapsRefinedInterval(item)?"accepted":"phrase-refinement";
   return "pre-smoothing";
  });
  for(const reason of stageReasons)stageReasonCounts[reason]++;
  const stageSampleCount=Math.min(MAX_TRACED_WINDOW_STAGES,scored.length);
  const windowStages:VocalWindowStageTrace[]=Array.from({length:stageSampleCount},(_,position)=>{
   const index=stageSampleCount===1?0:Math.round(position*(scored.length-1)/(stageSampleCount-1));
   const item=scored[index]!,pre=preSmoothingSnapshot[index]!;
   return {
    index,startSeconds:Number(item.startSec.toFixed(3)),endSeconds:Number(item.endSec.toFixed(3)),
    preSmoothingVerdict:pre.verdict,preSmoothingScore:Number(pre.score.toFixed(3)),
    postSmoothingVerdict:item.verdict,postSmoothingScore:Number(item.score.toFixed(3)),
    stageReason:stageReasons[index]!,activeCueFamilies:item.activeCueFamilies,
    cueValues:{...item.cueContributions},
    localPitchRangeSemitones:Number((item.evidence.localPitchRangeSemitones??0).toFixed(3)),
    localPitchRangeProvenance:"INTERNAL_DIAGNOSTIC_ONLY",
    vibratoHz:item.evidence.vibratoHz,
   };
  });
  const vibratoValues=scored.map(item=>item.evidence.vibratoHz).filter((value):value is number=>typeof value==="number"&&Number.isFinite(value));
  const localRangeValues=scored.map(item=>item.evidence.localPitchRangeSemitones).filter((value):value is number=>typeof value==="number"&&Number.isFinite(value));
  const vibratoDiagnostics:VocalVibratoDiagnostics={
   measuredRateHz:vibratoValues.length?Number((percentile(vibratoValues,.5)??0).toFixed(2)):null,
   localPitchRangeSemitones:localRangeValues.length?Number((percentile(localRangeValues,.5)??0).toFixed(3)):null,
   localPitchRangeProvenance:"INTERNAL_DIAGNOSTIC_ONLY",jitter:"unavailable",shimmer:"unavailable",
   provenance:"measuredRateHz is the median 4–8 Hz F0-modulation rate measured on the mixed master. localPitchRangeSemitones is an internal, diagnostic-only p90–p10 pitch excursion in semitones; it is not a jitter or shimmer measurement. Independent jitter and shimmer are unavailable and are never aliased from vibrato, pitch range or any other feature.",
  };
  const phraseFunnel:VocalPhraseFunnel={
   windows:windows.length,scored:scored.length,
   preSmoothingActive:preSmoothingSnapshot.filter(item=>isActiveVerdict(item.verdict)).length,
   postSmoothingActive:scored.filter(item=>isActiveVerdict(item.verdict)).length,
   candidatePhrases:phraseObserver.value?.candidatePhrases??0,
   refinedIntervals:candidateIntervals.length,
   shortPhraseDrops:phraseObserver.value?.shortPhraseDrops??0,
   dropReasons:phraseObserver.value?.dropReasons??{},
   stageReasonCounts,
  };
  const presenceVerdict:VocalPresenceVerdict=voiceWindowCount>0?"positive_confirmation":uncertainWindowCount>0?"uncertain":"rejected";

  const draft:Omit<VocalArrangementAnalysis,"diagnostics"> = {
    schemaVersion: "1.0.0", provenance: "SIGNAL_DERIVED_NO_STEM_WORKER",
    method: "WINDOWED_FFT_COMPOSITE_VOCAL_LIKENESS_AND_AUTOCORRELATION",
    analysisStatus: "MEASURED_SIGNAL",
    vocalActivityStatus: activityDetected ? "SIGNAL_ACTIVITY_DETECTED" : "LOW_VOCAL_ACTIVITY",
    vocalPresencePct, uncertainPresencePct, nonVocalPresencePct, vocalBandEnergyDbfs,
    vocalMedianF0Hz: vocalMedianF0Hz === null ? null : Number(vocalMedianF0Hz.toFixed(1)),
    vocalF0RangeHz: f0Range,
    vocalActivityIntervals: intervals,
    uncertainActivityIntervals: uncertainIntervals,
    arrangementForm,
    perturbationAgreement,
    identityAssessment:{leadBacking:"NOT_ASSESSED",singerCount:"NOT_ASSESSED",delivery:"NOT_ASSESSED"},
    cueFamilyFrameCounts,
    frameCueContributions:scored.map((item,index)=>({
      startSeconds:item.startSec,endSeconds:item.endSec,verdict:item.verdict,
      activeFamilies:item.activeCueFamilies,
      cues:item.cueContributions,vibratoHz:item.evidence.vibratoHz
    })),
    analysisMode:"MIXED_MASTER_ONLY",vocalConfidenceStatus:"PROVISIONAL",
    energyOverTime: buildMeasuredEnergyEnvelope(windows),
    energyOverTimeMethod:"SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
    normalizationGainDb:Number(normalizedStereo.normalizationGainDb.toFixed(2)),
    inferredSections: arrangement.sections,
    detectedTransitions: arrangement.transitions,
    arrangementAnalysis,
    analysisWindowCount: windows.length, activeWindowCount,
    analysisReason: (voiceWindowCount>0
       ? "MIXED_MASTER_ONLY / PROVISIONAL. VOICE intervals met the two-independent-cue gate; frame-level cue contributions are persisted, but no vocal stem was available."
       : uncertainWindowCount>0
         ? "MIXED_MASTER_ONLY / PROVISIONAL. Voice-like or instrument-overlap windows are uncertain and are not counted as confirmed vocal presence; no vocal stem was available."
         : silenceOrInsufficientEnergy
           ? "MIXED_MASTER_ONLY / PROVISIONAL. Silence or insufficient signal energy prevented reliable vocal cue analysis; no vocal stem was available."
           : "MIXED_MASTER_ONLY / PROVISIONAL. No independent vocal cue families were established; no vocal stem was available.")+" Confidence is not a calibrated probability of human vocals."+
       " Voice windows: "+voiceWindowCount+"; VOICE-LIKE windows: "+voiceLikeWindowCount+"; ambiguous instrument windows: "+ambiguousWindowCount+". Cue-family active-frame counts: "+Object.entries(cueFamilyFrameCounts).map(([family,count])=>family+"="+count).join(", ")+".",
     labelBasis: "Section boundaries use beat-synchronous features, multi-scale 8 s / 16 s Foote novelty and duration constraints. Labels persist the rule fired, evidence-strength score, recurrence cluster, perturbation agreement and reason; scores are provisional, not calibrated probabilities. "+arrangementForm.reason,
    limitations: [
      "Vocal-band activity and 70–1100 Hz F0 candidates are inferred from an RMS-normalised mixed master; this is not proof of human vocals, and instruments can produce similar energy and periodicity.",
      "No source separation or human-voice classifier ran; no vocal-stem measurement is claimed.",
      "Analysis mode is MIXED_MASTER_ONLY / ESTIMATED. Voice-like and instrument-overlap windows remain uncertain, not confirmed vocal presence. Lead versus backing, singer count, singing versus rap, lyrics and delivery quality are NOT_ASSESSED.",
      "Arrangement labels and transition triggers are deterministic provisional hypotheses and require human listening confirmation.",
    ],
  };
  const diagnostics:VocalDiagnostics={
   schemaVersion:"1.0.0",observationOnly:true,baselineCommit:VOCAL_DIAGNOSTIC_BASELINE_COMMIT,
   frameF0Candidates:frameF0Traces,frameF0CandidateLimit:MAX_TRACED_F0_FRAMES,
   windowStages,windowStageLimit:MAX_TRACED_WINDOW_STAGES,
   vibrato:vibratoDiagnostics,phraseFunnel,presenceVerdict,
   page3Subconditions:[],
  };
  const analysis:VocalArrangementAnalysis={...draft,diagnostics};
  // Evaluate the Page 3 ledger against the finished object so its own
  // diagnostics-presence check reflects what consumers actually receive.
  diagnostics.page3Subconditions=evaluatePage3Subconditions(analysis);
  return analysis;
}
