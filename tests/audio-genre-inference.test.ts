import { describe, expect, it } from "vitest";
import { inferAudioGenreFamily } from "../src/audio/audio-genre-inference.js";
import type { AcousticFeatureProfile } from "../src/audio/acoustic-features.js";

function profile(overrides: Partial<Record<"spectralCentroidHz"|"spectralFlatness"|"spectralFlux"|"zeroCrossingRate"|"lowBandEnergyRatio"|"midBandEnergyRatio"|"highBandEnergyRatio"|"crestFactorDb", number>> = {}): AcousticFeatureProfile {
  const values = {
    spectralCentroidHz: 2100, spectralFlatness: 0.12, spectralFlux: 0.2,
    zeroCrossingRate: 0.07, lowBandEnergyRatio: 0.28, midBandEnergyRatio: 0.52,
    highBandEnergyRatio: 0.20, crestFactorDb: 9, ...overrides,
  };
  const descriptor = (key: keyof typeof values, unit: string) => ({
    median: values[key], p10: values[key] * 0.8, p90: values[key] * 1.2, unit, method: "test_fixture",
  });
  const unavailable = { median: 0, p10: 0, p90: 0, unit: "ratio", method: "test_fixture" };
  return {
    schemaVersion: "1.0.0", status: "measured",
    provenance: {
      featureVersion: "acoustic-profile-v1", algorithm: "reson8-windowed-radix2-fft",
      sourceSampleRateHz: 16000, analysisSampleRateHz: 16000, analysisResampling: "none",
      channels: 1, downmix: "arithmetic_mean", durationSeconds: 30, sourceStartSeconds: 0,
      sourceEndSeconds: 30, windowSizeSamples: 2048, hopSizeSamples: 1024,
      windowCount: 20, aggregation: "median_and_percentiles", maxWindowsApplied: false,
    },
    descriptors: {
      rmsDbfs: unavailable, peakDbfs: unavailable, crestFactorDb: descriptor("crestFactorDb", "dB"),
      spectralCentroidHz: descriptor("spectralCentroidHz", "Hz"), spectralBandwidthHz: unavailable,
      spectralRolloff85Hz: unavailable, spectralFlatness: descriptor("spectralFlatness", "ratio"),
      spectralFlux: descriptor("spectralFlux", "ratio"), zeroCrossingRate: descriptor("zeroCrossingRate", "ratio"),
      lowBandEnergyRatio: descriptor("lowBandEnergyRatio", "ratio"), midBandEnergyRatio: descriptor("midBandEnergyRatio", "ratio"),
      highBandEnergyRatio: descriptor("highBandEnergyRatio", "ratio"),
    },
    windowSummaries: [], predictions: {
      mood: { status: "unavailable", labels: [], scores: null, method: "audio_feature_heuristics_v1", probability: null, reasonCode: "test" },
      energy: { status: "unavailable", label: null, score: null, method: "audio_feature_heuristics_v1", probability: null, reasonCode: "test" },
    }, abstentionReasons: [],
  };
}

describe("audio-only genre family inference", () => {
  it("returns a provisional broad-family hypothesis with explicit evidence and non-probability semantics", () => {
    const result = inferAudioGenreFamily(profile({
      spectralCentroidHz: 4000, spectralFlatness: 0.2, spectralFlux: 0.4,
      zeroCrossingRate: 0.15, lowBandEnergyRatio: 0.35, midBandEnergyRatio: 0.35,
      highBandEnergyRatio: 0.3, crestFactorDb: 9,
    }), 128, 0.82);
    expect(result.method).toBe("transparent_acoustic_rule_ensemble_v1");
    expect(result.confidenceSemantics).toBe("heuristic_compatibility_score_not_calibrated_probability");
    expect(result.status).toBe("PROVISIONAL");
    expect(result.primaryGenre).toBe("Electronic/Dance");
    expect(result.evidence.length).toBeGreaterThanOrEqual(2);
    expect(result.candidates).toHaveLength(4);
    expect(result.candidates.every(candidate => candidate.score >= 0 && candidate.score <= 100)).toBe(true);
  });

  it("abstains when the measured signal does not separate a family confidently", () => {
    const result = inferAudioGenreFamily(profile({
      spectralCentroidHz: 1800, spectralFlatness: 0.12, spectralFlux: 0.08,
      zeroCrossingRate: 0.03, lowBandEnergyRatio: 0.25, midBandEnergyRatio: 0.5,
      highBandEnergyRatio: 0.25, crestFactorDb: 5,
    }), null, null);
    expect(result.status).toBe("ABSTAINED");
    expect(result.primaryGenre).toBeNull();
    expect(result.confidence).toBe(0);
    expect(result.limitations.some(line => /no audio-only genre is assigned/i.test(line))).toBe(true);
  });

  it("does not infer a genre from insufficient or unavailable audio", () => {
    const measured = profile();
    const result = inferAudioGenreFamily({ ...measured, status: "insufficient_evidence" }, 120, 0.9);
    expect(result.status).toBe("UNAVAILABLE");
    expect(result.primaryGenre).toBeNull();
    expect(result.candidates).toEqual([]);
  });
});
