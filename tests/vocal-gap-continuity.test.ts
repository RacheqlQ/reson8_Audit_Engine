import { describe, expect, it } from "vitest";
import {
  refineVocalPhrases,
  smoothVocalStates,
  type ScoredVocalWindow,
} from "../src/audio/vocal-arrangement-analysis.js";

function windowAt(
  startSec: number,
  endSec: number,
  verdict: ScoredVocalWindow["verdict"],
  options: { syllabic?: number; formant?: number; counter?: number; f0Hz?: number } = {},
): ScoredVocalWindow {
  const f0 = options.f0Hz ?? 220;
  const cueContributions = {
    stem: 0,
    f0: 0.82,
    formant: options.formant ?? 0.62,
    syllabic: options.syllabic ?? 0.72,
    consonant: 0.12,
    stereo: 0.1,
    instrumentCounterEvidence: options.counter ?? 0.05,
  };
  return {
    index: Math.round(startSec * 10),
    startSec,
    endSec,
    vocalScore: 0.62,
    score: 0.62,
    classification: verdict,
    components: {
      bandAndHarmonic: 0.6,
      syllabicModulation: cueContributions.syllabic,
      pitchContourMotion: 0.1,
      spectralShape: 0.6,
      spectralShapeMotion: 0.3,
      spectralBandMotion: 0.4,
      instrumentPenalty: cueContributions.instrumentCounterEvidence,
      f0Smoothness: 0.8,
      harmonicFormantScore: cueContributions.formant,
    },
    activeCueFamilies: ["f0", "formant", "syllabic"],
    cueContributions,
    confidenceStatus: "PROVISIONAL",
    evidence: {
      f0InRegister: true,
      f0Smoothness: 0.8,
      syllabicScore: cueContributions.syllabic,
      harmonicFormantScore: cueContributions.formant,
      instrumentPenalty: cueContributions.instrumentCounterEvidence,
      silencePenalty: 0,
      vibratoHz: null,
    },
    verdict,
    instrumentOverlapRisk: cueContributions.instrumentCounterEvidence >= 0.18,
    f0Hz: f0,
    pitchTrackStable: true,
  };
}

describe("vocal phrase continuity in dense mixes", () => {
  it("bridges a short ambiguous interruption when F0, syllabic and formant evidence remain continuous", () => {
    const windows = [
      windowAt(0, 0.3, "voice_like"),
      windowAt(0.3, 0.6, "ambiguous_instrument"),
      windowAt(0.6, 0.9, "ambiguous_instrument"),
      windowAt(0.9, 1.2, "voice_like"),
    ];
    const phrases = refineVocalPhrases(windows, 1.2);
    expect(phrases).toHaveLength(1);
    expect(phrases[0]).toMatchObject({
      startSeconds: 0,
      endSeconds: 1.2,
      classification: "VOICE_LIKE",
    });
  });

  it("does not bridge an instrument-like sustained note without syllabic support", () => {
    const windows = [
      windowAt(0, 0.3, "voice_like"),
      windowAt(0.3, 0.6, "ambiguous_instrument", { syllabic: 0.12, counter: 0.48 }),
      windowAt(0.6, 0.9, "ambiguous_instrument", { syllabic: 0.1, counter: 0.52 }),
      windowAt(0.9, 1.2, "voice_like"),
    ];
    expect(refineVocalPhrases(windows, 1.2)).toEqual([]);
  });

  it("retains a short sustained-vowel run as voice-like, never as confirmed voice", () => {
    const windows = [
      windowAt(0, 0.2, "voice_like"),
      windowAt(0.2, 0.4, "voice_like"),
    ];
    const smoothed = smoothVocalStates(windows);
    expect(smoothed.every(item => item.verdict === "voice_like")).toBe(true);
    expect(smoothed.every(item => item.confidenceStatus === "PROVISIONAL")).toBe(true);
  });

  it("does not preserve a short instrument-like run merely because its pitch is stable", () => {
    const windows = [
      windowAt(0, 0.2, "voice_like", { syllabic: 0.1, counter: 0.5 }),
      windowAt(0.2, 0.4, "voice_like", { syllabic: 0.12, counter: 0.48 }),
    ];
    const smoothed = smoothVocalStates(windows);
    expect(smoothed.every(item => item.verdict !== "voice_like")).toBe(true);
  });
});
