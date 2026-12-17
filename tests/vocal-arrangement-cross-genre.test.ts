import { describe, expect, it } from "vitest";
import { analyzeVocalArrangement, detectVocalActivityIntervals, type AnalysisWindow } from "../src/audio/vocal-arrangement-analysis.js";

const SAMPLE_RATE = 16_000;

function harmonicVoice(
  fundamentalHz: number,
  seconds: number,
  syllablesPerSecond = 4,
): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    const envelope = 0.55 + 0.45 * Math.sin(2 * Math.PI * syllablesPerSecond * time);
    const vowelMotion = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.6 * time);
    const harmonics = [
      0.7 + 0.25 * vowelMotion,
      0.3 + 0.5 * (1 - vowelMotion),
      0.25 + 0.3 * vowelMotion,
      0.15 + 0.35 * (1 - vowelMotion),
      0.1 + 0.2 * vowelMotion,
    ];
    samples[i] = harmonics.reduce(
      (sum, amplitude, index) =>
        sum + amplitude * Math.sin(2 * Math.PI * fundamentalHz * (index + 1) * time),
      0,
    ) * 0.08 * envelope;
  }
  return samples;
}

function vibratoLikeInstrument(fundamentalHz: number, seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  const harmonics = [1, 0.65, 0.38, 0.2, 0.1];
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    const phase = 2 * Math.PI * fundamentalHz * time +
      2 * Math.PI * 5.2 * 0.004 * Math.sin(2 * Math.PI * 5.2 * time);
    samples[i] = harmonics.reduce(
      (sum, amplitude, index) =>
        sum + amplitude * Math.sin((index + 1) * phase),
      0,
    ) * 0.055;
  }
  return samples;
}

function mixWithDenseBacking(lead: Float32Array): Float32Array {
  const backing = new Float32Array(lead.length);
  for (let i = 0; i < backing.length; i++) {
    const time = i / SAMPLE_RATE;
    backing[i] = 0.12 * (
      Math.sin(2 * Math.PI * 110 * time) +
      0.8 * Math.sin(2 * Math.PI * 165 * time) +
      0.7 * Math.sin(2 * Math.PI * 277 * time) +
      0.5 * Math.sin(2 * Math.PI * 440 * time)
    );
  }
  return Float32Array.from(lead, (value, index) => value + backing[index]!);
}

function staticInstrumental(seconds: number): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    samples[i] = 0.18 * (
      Math.sin(2 * Math.PI * 110 * time) +
      0.65 * Math.sin(2 * Math.PI * 220 * time) +
      0.35 * Math.sin(2 * Math.PI * 330 * time)
    );
  }
  return samples;
}

describe("cross-genre vocal-arrangement validation signals", () => {
  it.each([
    ["lower-register lead-vocal surrogate", () => harmonicVoice(110, 4, 3.2)],
    ["mid-register sustained sung-vowel surrogate", () => harmonicVoice(220, 4, 4)],
    ["higher-register lead-vocal surrogate", () => harmonicVoice(390, 4, 4.6)],
    ["rhythmic speech-like envelope surrogate", () => harmonicVoice(165, 4, 5.2)],
    ["lead-vocal surrogate masked by dense accompaniment", () =>
      mixWithDenseBacking(harmonicVoice(220, 4, 4))],
  ])("%s produces timestamped vocal-like activity without identity claims", (_name, makeSignal) => {
    const result = analyzeVocalArrangement(makeSignal(), SAMPLE_RATE, 1);
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(result.vocalPresencePct).toBeGreaterThanOrEqual(0);
    expect(result.uncertainPresencePct ?? 0).toBeGreaterThanOrEqual(0);
    expect(result.nonVocalPresencePct ?? 0).toBeGreaterThanOrEqual(0);
    expect(result.vocalPresencePct + (result.uncertainPresencePct ?? 0) + (result.nonVocalPresencePct ?? 0)).toBeCloseTo(100, 0);
    expect(result.vocalActivityIntervals.every(interval =>
      (interval.classification === "VOICE" || interval.classification === "VOICE_LIKE") && interval.status === "PROVISIONAL"
    )).toBe(true);
    expect(result.vocalActivityIntervals.length + (result.uncertainActivityIntervals?.length ?? 0)).toBeGreaterThan(0);
    expect(result.limitations.join(" ")).toMatch(/not proof|not confirmation/i);
  });

  it.each(["Pop", "R&B", "Afro-Soul", "Afrobeats", "Hip-Hop", "Rock", "Jazz", "Electronic"])(
    "preserves a 700 ms phrase boundary for %s without genre-specific tuning",
    (_genre) => {
      const windows: AnalysisWindow[] = [
        { startSeconds: 0, endSeconds: 0.5, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
        { startSeconds: 1.2, endSeconds: 1.7, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
      ];
      expect(detectVocalActivityIntervals(windows, 2)).toEqual([
        { startSeconds: 0, endSeconds: 0.5 },
        { startSeconds: 1.2, endSeconds: 1.7 },
      ]);
    },
  );

  it("does not report vocal-like activity for a stable harmonic instrumental bed", () => {
    const result = analyzeVocalArrangement(staticInstrumental(4), SAMPLE_RATE, 1);
    expect(result.vocalActivityIntervals).toEqual([]);
    expect(result.vocalPresencePct).toBe(0);
    expect(result.vocalMedianF0Hz).toBeNull();
  });

  it("keeps bowed-string-like vibrato explicitly ambiguous rather than identifying a human singer", () => {
    const result = analyzeVocalArrangement(vibratoLikeInstrument(220, 4), SAMPLE_RATE, 1);
    expect(result.vocalActivityStatus).toBe("SIGNAL_ACTIVITY_DETECTED");
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(result.analysisReason).toMatch(/MIXED_MASTER_ONLY \/ PROVISIONAL/i);
    expect(result.limitations.join(" ")).toMatch(/Lead versus backing, singer count, singing versus rap.*NOT_ASSESSED/i);
  });
});
