import fs from "node:fs";
import { estimateKey } from "../dist/audio/key-estimation.js";
import { estimateGoertzelKey, estimateLowFrequencyEnvelopeTempo } from "../dist/audio/independent-estimators.js";
import { estimateTempo } from "../dist/audio/sonic-dna.js";
import { analyzeVocalArrangement } from "../dist/audio/vocal-arrangement-analysis.js";

const sampleRate = 16_000;
const durationSeconds = 8;
const originalVocalFlag = process.env.ENABLE_VOCAL_ANALYSIS;
process.env.ENABLE_VOCAL_ANALYSIS = "true";

function pulseTrain(bpm) {
  const samples = new Float32Array(sampleRate * durationSeconds);
  const period = Math.round(sampleRate * 60 / bpm);
  for (let onset = 0; onset < samples.length; onset += period) {
    for (let offset = 0; offset < Math.min(240, samples.length - onset); offset++) {
      const envelope = Math.exp(-offset / 42);
      samples[onset + offset] += 0.8 * envelope * Math.sin(2 * Math.PI * 1_200 * offset / sampleRate);
      samples[onset + offset] += 0.25 * envelope * Math.sin(2 * Math.PI * 82 * offset / sampleRate);
    }
  }
  return samples;
}
function aMinorChord() {
  const samples = new Float32Array(sampleRate * durationSeconds);
  const frequencies = [220, 261.6256, 329.6276, 440];
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    samples[index] = frequencies.reduce((sum, frequency) =>
      sum + Math.sin(2 * Math.PI * frequency * time), 0) / frequencies.length;
  }
  return samples;
}
function deterministicNoise(index, seed = 73) {
  const value = Math.sin((index + seed) * 12.9898) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}
function synthVoice(duration = 8, offsetSeconds = 0) {
  const samples = new Float32Array(sampleRate * duration);
  let phase = 0;
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate + offsetSeconds;
    const local = time % 4;
    const glide = local < 2 ? 0 : Math.min(4, (local - 2) * 1.1);
    const f0 = 176 * Math.pow(2, (glide + 0.28 * Math.sin(2 * Math.PI * 5.2 * time)) / 12);
    phase += 2 * Math.PI * f0 / sampleRate;
    let harmonic = 0;
    for (let partial = 1; partial <= 24; partial++) {
      const frequency = partial * f0;
      const formant =
        Math.exp(-0.5 * ((frequency - 720) / 230) ** 2) +
        0.82 * Math.exp(-0.5 * ((frequency - 1_350) / 300) ** 2) +
        0.58 * Math.exp(-0.5 * ((frequency - 2_650) / 520) ** 2);
      harmonic += (formant / partial) * Math.sin(phase * partial);
    }
    const syllabic = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4.5 * time));
    const phraseGate = 0.78 + 0.22 * Math.sin(Math.PI * (local / 4));
    const consonantPhase = time % 0.5;
    const consonantEnvelope = consonantPhase < 0.045 ? 0.08 * (1 - consonantPhase / 0.045) : 0;
    const consonant = consonantEnvelope * deterministicNoise(index, 191);
    samples[index] = 0.23 * harmonic * syllabic * phraseGate + consonant;
  }
  return samples;
}
function synthInstrument(kind, duration = 8, offsetSeconds = 0) {
  const samples = new Float32Array(sampleRate * duration);
  let phase = 0;
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate + offsetSeconds;
    const base = kind === "sax" ? 220 : kind === "choir-pad" ? 196 : kind === "vibrato-violin" ? 330 : 220;
    const vibratoDepth = kind === "vibrato-violin" ? 0.42 : kind === "choir-pad" ? 0.12 : 0;
    const f0 = base * Math.pow(2, vibratoDepth * Math.sin(2 * Math.PI * 5.5 * time) / 12);
    phase += 2 * Math.PI * f0 / sampleRate;
    let value = 0;
    const voices = kind === "choir-pad" ? [-0.7, 0, 0.6] : [0];
    for (const detune of voices) {
      const localPhase = phase * Math.pow(2, detune / 1200);
      const harmonics = kind === "sax" ? 18 : kind === "vibrato-violin" ? 22 : 8;
      for (let partial = 1; partial <= harmonics; partial++) {
        const weight = kind === "sax" ? 1 / partial ** 0.85 : 1 / partial;
        value += weight * Math.sin(localPhase * partial);
      }
    }
    const attack = kind === "sax" ? 0.82 + 0.18 * Math.sin(2 * Math.PI * 2.2 * time) : 1;
    samples[index] = 0.16 * value * attack / voices.length;
  }
  return samples;
}
function synthVocoder(duration = 8) {
  const carrier = synthInstrument("synth-lead", duration);
  const modulator = synthVoice(duration);
  const output = new Float32Array(carrier.length);
  for (let index = 0; index < output.length; index++) {
    const envelope = Math.min(1, Math.abs(modulator[index] ?? 0) * 7);
    output[index] = (carrier[index] ?? 0) * (0.18 + 0.82 * envelope);
  }
  return output;
}
function synthVocalChops(duration = 8) {
  const source = synthVoice(duration);
  const output = new Float32Array(source.length);
  const chopFrames = Math.round(sampleRate * 0.24);
  const cycleFrames = Math.round(sampleRate * 0.72);
  for (let index = 0; index < output.length; index++) {
    if (index % cycleFrames < chopFrames) output[index] = source[index];
  }
  return output;
}
function makeArrangementFixture() {
  const samples = new Float32Array(sampleRate * 48);
  const sections = [
    { label: "Intro", startSeconds: 0, endSeconds: 8, voice: false },
    { label: "Verse 1", startSeconds: 8, endSeconds: 16, voice: true },
    { label: "Chorus 1", startSeconds: 16, endSeconds: 24, voice: true },
    { label: "Verse 2", startSeconds: 24, endSeconds: 32, voice: true },
    { label: "Chorus 2", startSeconds: 32, endSeconds: 40, voice: true },
    { label: "Outro", startSeconds: 40, endSeconds: 48, voice: false },
  ];
  for (const section of sections) {
    const clip = section.voice
      ? synthVoice(section.endSeconds - section.startSeconds, section.startSeconds)
      : synthInstrument(section.label === "Intro" ? "synth-lead" : "vibrato-violin", section.endSeconds - section.startSeconds, section.startSeconds);
    samples.set(clip, Math.round(section.startSeconds * sampleRate));
  }
  return { samples, sections };
}
function resampleLinear(samples, fromRate, toRate) {
  const output = new Float32Array(Math.round(samples.length * toRate / fromRate));
  for (let index = 0; index < output.length; index++) {
    const position = index * fromRate / toRate;
    const left = Math.min(samples.length - 1, Math.floor(position));
    const right = Math.min(samples.length - 1, left + 1);
    const fraction = position - left;
    output[index] = (samples[left] ?? 0) * (1 - fraction) + (samples[right] ?? 0) * fraction;
  }
  return output;
}
function applyGain(samples, gainDb) {
  const gain = Math.pow(10, gainDb / 20);
  return Float32Array.from(samples, sample => sample * gain);
}
function quantizePcm16(samples) {
  return Float32Array.from(samples, sample => Math.round(Math.max(-1, Math.min(1, sample)) * 32767) / 32767);
}
function compareSectionVariants(baseline, variant) {
  const baseBoundaries = baseline.slice(1).map(section => section.startSeconds);
  const variantBoundaries = variant.slice(1).map(section => section.startSeconds);
  const boundaryAgreement = baseBoundaries.length
    ? baseBoundaries.filter(boundary => variantBoundaries.some(candidate => Math.abs(candidate - boundary) <= 1.5)).length / baseBoundaries.length
    : 1;
  const family = label => /^(?:Final )?Chorus/i.test(label) ? "Chorus" : /^Verse/i.test(label) ? "Verse" : label;
  let matching = 0;
  for (const section of baseline) {
    const candidate = variant.reduce((best, other) => {
      const overlap = Math.max(0, Math.min(section.endSeconds, other.endSeconds) - Math.max(section.startSeconds, other.startSeconds));
      return overlap > best.overlap ? { section: other, overlap } : best;
    }, { section: null, overlap: 0 });
    if (candidate.section && candidate.overlap >= (section.endSeconds - section.startSeconds) * .5 &&
      family(candidate.section.label) === family(section.label)) matching++;
  }
  const labelAgreement = matching / Math.max(1, baseline.length);
  return { boundaryAgreement, labelAgreement, score: .5 * (boundaryAgreement + labelAgreement) };
}
function confusionMatrix(pairs) {
  return pairs.reduce((matrix, pair) => {
    if (pair.truth && pair.predicted) matrix.truePositive++;
    else if (!pair.truth && pair.predicted) matrix.falsePositive++;
    else if (pair.truth && !pair.predicted) matrix.falseNegative++;
    else matrix.trueNegative++;
    return matrix;
  }, { truePositive: 0, falsePositive: 0, falseNegative: 0, trueNegative: 0 });
}
function f1(matrix) {
  const precision = matrix.truePositive / Math.max(1, matrix.truePositive + matrix.falsePositive);
  const recall = matrix.truePositive / Math.max(1, matrix.truePositive + matrix.falseNegative);
  return precision + recall ? 2 * precision * recall / (precision + recall) : 0;
}
function boundaryMetrics(predicted, truth, toleranceSeconds) {
  const unmatched = new Set(truth.map((_, index) => index));
  let matched = 0;
  for (const boundary of predicted) {
    const candidate = [...unmatched].sort((a, b) => Math.abs(truth[a] - boundary) - Math.abs(truth[b] - boundary))[0];
    if (candidate !== undefined && Math.abs(truth[candidate] - boundary) <= toleranceSeconds) {
      matched++;
      unmatched.delete(candidate);
    }
  }
  const precision = matched / Math.max(1, predicted.length);
  const recall = matched / Math.max(1, truth.length);
  return { precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0, matched, predicted: predicted.length, truth: truth.length };
}
function labelAccuracy(predictedSections, truthSections) {
  let correct = 0;
  for (const truth of truthSections) {
    const candidate = predictedSections.reduce((best, section) => {
      const overlap = Math.max(0, Math.min(section.endSeconds, truth.endSeconds) - Math.max(section.startSeconds, truth.startSeconds));
      return overlap > best.overlap ? { section, overlap } : best;
    }, { section: null, overlap: 0 });
    if (candidate.section && candidate.overlap >= (truth.endSeconds - truth.startSeconds) * 0.5 &&
      String(candidate.section.label).toLowerCase().startsWith(truth.label.toLowerCase().split(" ")[0])) correct++;
  }
  return { correct, total: truthSections.length, accuracy: correct / Math.max(1, truthSections.length) };
}
function evaluateVocalFixture(name, samples, expectedVoiceIntervals, expectedClass, inputSampleRate = sampleRate, computePerturbation = true) {
  const before = process.memoryUsage();
  const started = process.hrtime.bigint();
  const analysis = analyzeVocalArrangement(samples, inputSampleRate, 1, null, 0, computePerturbation);
  const runtimeMs = Number(process.hrtime.bigint() - started) / 1e6;
  const after = process.memoryUsage();
  const frames = analysis.frameCueContributions ?? [];
  const pairs = frames.map(frame => {
    const midpoint = (frame.startSeconds + frame.endSeconds) / 2;
    const truth = expectedVoiceIntervals.some(([start, end]) => midpoint >= start && midpoint < end);
    return { truth, predicted: frame.verdict === "vocal_like", frame };
  });
  const cueThresholds = { f0: 0.3, formant: 0.45, syllabic: 0.45, consonant: 0.45, stem: 0.6 };
  const cueMetrics = Object.fromEntries(Object.entries(cueThresholds).map(([cue, threshold]) => {
    const matrix = confusionMatrix(pairs.map(pair => ({ truth: pair.truth, predicted: Number(pair.frame.cues?.[cue] ?? 0) >= threshold })));
    return [cue, { ...matrix, f1: f1(matrix), threshold }];
  }));
  const fused = confusionMatrix(pairs.map(pair => ({ truth: pair.truth, predicted: pair.predicted })));
  const vocalIntervals=analysis.vocalActivityIntervals??[];
  const hasVoice=vocalIntervals.some(interval=>interval.classification==="VOICE");
  const hasVoiceLike=vocalIntervals.some(interval=>interval.classification==="VOICE_LIKE");
  // A mixed-master sung-line without a vocal stem is retained as VOICE_LIKE,
  // not promoted to confirmed VOICE. Keep that evidence class distinct in
  // synthetic evaluation rather than treating cautious retention as a miss.
  const predictedClass=hasVoice?"voice":hasVoiceLike?"voice_like":analysis.vocalActivityStatus==="SIGNAL_ACTIVITY_DETECTED"?"ambiguous":"instrument";
  return {
    name, expectedClass, predictedClass, analysisMode: analysis.analysisMode,
    analysisStatus: analysis.analysisStatus, analysisReason: analysis.analysisReason,
    vocalFrameCount: frames.length, vocalFrameF1: f1(fused), confusionMatrix: fused,
    perturbationAgreement: analysis.perturbationAgreement,
    cueMetrics, runtimeMs, heapDeltaBytes: after.heapUsed - before.heapUsed, peakRssBytes: process.resourceUsage().maxRSS * 1024,
    sectionCount: analysis.inferredSections?.length ?? 0,
    inferredSections: analysis.inferredSections ?? [],
    vocalIntervals: analysis.vocalActivityIntervals ?? [],
  };
}

const tempoFixture = pulseTrain(120);
const keyFixture = aMinorChord();
const silence = new Float32Array(sampleRate * durationSeconds);
const primaryTempo = estimateTempo(tempoFixture, sampleRate);
const independentTempo = estimateLowFrequencyEnvelopeTempo(tempoFixture, sampleRate);
const primaryKey = estimateKey(keyFixture, sampleRate);
const independentKey = estimateGoertzelKey(keyFixture, sampleRate);
const silenceTempo = estimateTempo(silence, sampleRate);
const silenceKey = estimateKey(silence, sampleRate);
const silenceIndependentKey = estimateGoertzelKey(silence, sampleRate);

const adversarialFixtures = [
  { name: "synth-lead", samples: synthInstrument("synth-lead"), intervals: [], expectedClass: "instrument" },
  { name: "vibrato-violin", samples: synthInstrument("vibrato-violin"), intervals: [], expectedClass: "instrument" },
  { name: "sax", samples: synthInstrument("sax"), intervals: [], expectedClass: "instrument" },
  { name: "choir-pad", samples: synthInstrument("choir-pad"), intervals: [], expectedClass: "instrument" },
  { name: "vocoder", samples: synthVocoder(), intervals: [], expectedClass: "ambiguous" },
  { name: "vocal-chops", samples: synthVocalChops(), intervals: [[0, 8]], expectedClass: "voice" },
  { name: "synthetic-sung-line", samples: synthVoice(), intervals: [[0, 8]], expectedClass: "voice_like" },
];
const adversarialResults = adversarialFixtures.map(fixture =>
  evaluateVocalFixture(fixture.name, fixture.samples, fixture.intervals, fixture.expectedClass)
);
const arrangement = makeArrangementFixture();
const arrangementResult = evaluateVocalFixture("six-section-arrangement", arrangement.samples, [[8, 40]], "mixed");
const codecLikeInputs = [
  {name:"gain-minus6db",samples:applyGain(arrangement.samples,-6),sampleRate},
  {name:"gain-plus6db",samples:applyGain(arrangement.samples,6),sampleRate},
  {name:"resampled-44k1",samples:resampleLinear(arrangement.samples,sampleRate,44_100),sampleRate:44_100},
  {name:"resampled-48k",samples:resampleLinear(arrangement.samples,sampleRate,48_000),sampleRate:48_000},
  {name:"pcm16-quantized",samples:quantizePcm16(arrangement.samples),sampleRate},
];
const codecLikeVariants = codecLikeInputs.map(variant => {
  const before=process.memoryUsage(),started=process.hrtime.bigint();
  const analysis=analyzeVocalArrangement(variant.samples,variant.sampleRate,1,null,0,false);
  const runtimeMs=Number(process.hrtime.bigint()-started)/1e6,after=process.memoryUsage();
  const agreement=compareSectionVariants(arrangementResult.inferredSections,analysis.inferredSections??[]);
  return {name:variant.name,sampleRate:variant.sampleRate,sectionCount:analysis.inferredSections?.length??0,
    boundaryAgreement:agreement.boundaryAgreement,labelAgreement:agreement.labelAgreement,score:agreement.score,
    runtimeMs,heapDeltaBytes:after.heapUsed-before.heapUsed,peakRssBytes:process.resourceUsage().maxRSS*1024};
});
const codecPerturbationAgreement = {
  score:codecLikeVariants.reduce((sum,variant)=>sum+variant.score,0)/Math.max(1,codecLikeVariants.length),
  boundaryAgreement:codecLikeVariants.reduce((sum,variant)=>sum+variant.boundaryAgreement,0)/Math.max(1,codecLikeVariants.length),
  labelAgreement:codecLikeVariants.reduce((sum,variant)=>sum+variant.labelAgreement,0)/Math.max(1,codecLikeVariants.length),
  method:"GAIN_AND_SAMPLE_RATE_PERTURBATION_PROXY_NOT_CODEC_VALIDATION",
};
const predictedBoundaries = (arrangementResult.inferredSections ?? []).slice(1).map(section => section.startSeconds);
const truthBoundaries = arrangement.sections.slice(1).map(section => section.startSeconds);
const vocalAnalysis = {
  evaluationType: "pure-synthesis-vocal-section-and-arrangement",
  copyrightedAudioIncluded: false,
  ownerRightsClearedStemsUsed: false,
  syntheticFixturesOnly: true,
  adversarialFixtures: adversarialResults,
  sixSectionArrangement: {
    expectedSections: arrangement.sections,
    inferredSections: arrangementResult.inferredSections,
    perturbationAgreement: arrangementResult.perturbationAgreement,
    codecLikePerturbationAgreement: codecPerturbationAgreement,
    codecLikeVariants,
    codecLimitations: "MP3 and FLAC encode/decode paths are not included; PCM16 quantization and 44.1/48 kHz resampling are only proxies.",
    boundaryFMeasure: {
      tolerance500ms: boundaryMetrics(predictedBoundaries, truthBoundaries, 0.5),
      tolerance3s: boundaryMetrics(predictedBoundaries, truthBoundaries, 3),
    },
    labelAccuracy: labelAccuracy(arrangementResult.inferredSections, arrangement.sections),
    runtimeMs: arrangementResult.runtimeMs,
    heapDeltaBytes: arrangementResult.heapDeltaBytes,
    peakRssBytes: Math.max(arrangementResult.peakRssBytes, ...codecLikeVariants.map(variant => variant.peakRssBytes)),
  },
  fusedConfusionMatrix: adversarialResults.reduce((total, result) => ({
    truePositive: total.truePositive + result.confusionMatrix.truePositive,
    falsePositive: total.falsePositive + result.confusionMatrix.falsePositive,
    falseNegative: total.falseNegative + result.confusionMatrix.falseNegative,
    trueNegative: total.trueNegative + result.confusionMatrix.trueNegative,
  }), { truePositive: 0, falsePositive: 0, falseNegative: 0, trueNegative: 0 }),
  cueF1: Object.fromEntries(["f0","formant","syllabic","consonant","stem"].map(cue => {
    const metrics = adversarialResults.map(result => result.cueMetrics[cue]).filter(Boolean);
    const combined = metrics.reduce((total, metric) => ({
      truePositive: total.truePositive + metric.truePositive, falsePositive: total.falsePositive + metric.falsePositive,
      falseNegative: total.falseNegative + metric.falseNegative, trueNegative: total.trueNegative + metric.trueNegative
    }), {truePositive:0,falsePositive:0,falseNegative:0,trueNegative:0});
    return [cue,{...combined,f1:f1(combined)}];
  })),
  runtimeMs: adversarialResults.reduce((sum, result) => sum + result.runtimeMs, 0) + arrangementResult.runtimeMs + codecLikeVariants.reduce((sum, variant) => sum + variant.runtimeMs, 0),
  peakRssBytes: Math.max(...adversarialResults.map(result => result.peakRssBytes), arrangementResult.peakRssBytes, ...codecLikeVariants.map(variant => variant.peakRssBytes)),
  realMasterAccuracy: "UNVERIFIED — requires owner-supplied reference masters and human annotations.",
};

const result = {
  schemaVersion: 2,
  evaluationType: "synthetic-fixture-diagnostics",
  generatedAt: new Date().toISOString(),
  realWorldAccuracyClaim: false,
  thirdPartyDetectorsInstalled: false,
  fixtures: {
    tempo: {
      expectedBpm: 120,
      primary: { bpm: primaryTempo.bpm, candidateBpm: primaryTempo.topCandidateBpm, confidence: primaryTempo.confidence, abstentionReason: primaryTempo.abstentionReason, method: primaryTempo.method },
      independent: { bpm: independentTempo.bpm, score: independentTempo.score, limitation: independentTempo.limitation, method: independentTempo.method },
      absoluteErrorBpm: primaryTempo.bpm === null ? null : Math.abs(primaryTempo.bpm - 120),
    },
    key: {
      expected: "A minor",
      primary: { key: primaryKey.key, mode: primaryKey.mode, confidence: primaryKey.confidence, segmentAgreement: primaryKey.segmentAgreement, limitation: primaryKey.limitation, method: primaryKey.method },
      independent: { key: independentKey.key, mode: independentKey.mode, score: independentKey.score, margin: independentKey.margin, limitation: independentKey.limitation, method: independentKey.method },
      primaryMatch: primaryKey.key === "A" && primaryKey.mode === "minor",
      independentMatch: independentKey.key === "A" && independentKey.mode === "minor",
    },
    silence: {
      primaryTempoAbstained: silenceTempo.bpm === null,
      primaryKeyAbstained: silenceKey.key === null,
      independentKeyAbstained: silenceIndependentKey.key === null,
    },
  },
  vocalAnalysis,
  interpretation: "Pure synthesis fixtures measure code-path behavior, per-cue frame F1, fused voice/instrument errors, section boundary tolerance, label accuracy, runtime and memory. They do not establish real-master accuracy or model superiority.",
};

fs.mkdirSync("artifacts", { recursive: true });
fs.writeFileSync("artifacts/audio-detector-evaluation.json", JSON.stringify(result, null, 2) + "\n");
console.log("[audio-detector-evaluation]", JSON.stringify(result));
console.info("[audio-detector-vocal-gate]", JSON.stringify({
  instrumentFalsePositives: adversarialResults.filter(result =>
    ["vibrato-violin", "choir-pad", "vocoder"].includes(result.name) && result.predictedClass === "voice"
  ).map(result => result.name),
  sungLinePredictedClass: adversarialResults.find(result => result.name === "synthetic-sung-line")?.predictedClass ?? null,
}));
const instrumentVoiceFalsePositives = adversarialResults.filter(result =>
  ["vibrato-violin", "choir-pad", "vocoder"].includes(result.name) && result.predictedClass === "voice"
);
if (instrumentVoiceFalsePositives.length) {
  throw new Error("Instrument-only or vocoder fixtures were promoted to voice: " +
    instrumentVoiceFalsePositives.map(result => result.name).join(", "));
}
const sungLine = adversarialResults.find(result => result.name === "synthetic-sung-line");
if (sungLine?.predictedClass !== "voice_like") {
  throw new Error("The articulated synthetic sung-line fixture was not retained as voice.");
}
if(originalVocalFlag===undefined)delete process.env.ENABLE_VOCAL_ANALYSIS;
else process.env.ENABLE_VOCAL_ANALYSIS=originalVocalFlag;
