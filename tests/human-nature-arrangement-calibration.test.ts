import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analyzeEnergyFirstArrangement, hasIndependentPhraseBoundaryEvidence, recurrenceDurationCompatible } from "../src/audio/energy-arrangement-analysis.js";
import type { AnalysisWindow } from "../src/audio/vocal-arrangement-analysis.js";

type HumanNatureReference = {
  id: string;
  durationSeconds: number;
  annotationPurpose: string;
  runtimeInfluence: boolean;
  sections: Array<{ index: number; label: string; occurrence?: number; startSeconds: number; endSeconds: number; bars: number }>;
};

const reference = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/arrangement-ground-truth/human-nature-thriller.json"), "utf8")) as HumanNatureReference;

describe("Human Nature arrangement calibration reference", () => {
  it("preserves the supplied ten-section album-version map as evaluation-only ground truth", () => {
    expect(reference).toMatchObject({
      id: "human-nature-thriller-album-version",
      durationSeconds: 246,
      annotationPurpose: "EVALUATION_ONLY",
      runtimeInfluence: false,
    });
    expect(reference.sections).toHaveLength(10);
    expect(reference.sections.map(section => section.label)).toEqual([
      "Intro", "Verse", "Verse", "Chorus", "Verse", "Chorus",
      "Bridge / Interlude", "Verse 5", "Chorus", "Outro",
    ]);
    expect(reference.sections[0]?.startSeconds).toBe(0);
    expect(reference.sections.at(-1)?.endSeconds).toBe(246);
    expect(reference.sections.every((section, index) =>
      section.endSeconds > section.startSeconds &&
      (index === 0 || section.startSeconds === reference.sections[index - 1]!.endSeconds)
    )).toBe(true);
  });

  it("recognizes a sixteen-bar refrain as the same recurrence family as an eight-bar refrain", () => {
    expect(recurrenceDurationCompatible(20.5, 41)).toBe(true);
  });

  it("continues to accept ordinary duration variation within a recurring section family", () => {
    expect(recurrenceDurationCompatible(20, 23)).toBe(true);
  });

  it("does not merge unrelated sections merely because their durations are close to a two-times ratio", () => {
    expect(recurrenceDurationCompatible(20, 34)).toBe(false);
    expect(recurrenceDurationCompatible(20, 47)).toBe(false);
  });
});

describe("phrase-grid boundary evidence", () => {
  it("retains a section boundary when local features change, even if adjacent phrases may sound similar overall", () => {
    expect(hasIndependentPhraseBoundaryEvidence(0.12, 0.4, 0.02)).toBe(true);
  });

  it("retains a section boundary when measured energy changes without a large feature-vector change", () => {
    expect(hasIndependentPhraseBoundaryEvidence(0.03, 1.6, 0.01)).toBe(true);
  });

  it("retains a section boundary when vocal activity changes independently", () => {
    expect(hasIndependentPhraseBoundaryEvidence(0.02, 0.2, 0.22)).toBe(true);
  });

  it("does not create a boundary from the tempo grid alone", () => {
    expect(hasIndependentPhraseBoundaryEvidence(0.04, 0.6, 0.05)).toBe(false);
  });

  it("does not let high whole-phrase similarity veto independent local transition evidence", () => {
    // Phrase similarity is intentionally not an input to this decision.
    expect(hasIndependentPhraseBoundaryEvidence(0.11, 0.7, 0.03)).toBe(true);
  });

  it("retains vocal-only transitions on confirmed phrase boundaries when accompaniment and energy are stable", () => {
    const windows: AnalysisWindow[] = [];
    for (let startSeconds = 0; startSeconds < 96; startSeconds += 0.5) {
      const ramp = Math.min(1, startSeconds / 6);
      windows.push({
        startSeconds,
        endSeconds: startSeconds + 0.5,
        rmsDbfs: -30 + 12 * ramp,
        lowBandRatio: 0.2,
        midBandRatio: 0.3,
        harmonicity: 0.5,
        spectralFlux: 0.01,
        spectralCentroidHz: 1400,
        chroma: Array.from({ length: 12 }, (_, index) => index === 0 ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, index) => index === 0 ? 10 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, index) => index === 0 ? 8 : 1),
        vocalActivity: Math.floor(startSeconds / 24) % 2 === 1,
      });
    }
    const result = analyzeEnergyFirstArrangement(windows, 96, [], undefined, 80, 0);
    const starts = result.sections.slice(1).map(section => section.startSeconds);
    for (const expected of [24, 48, 72]) {
      expect(starts.some(actual => Math.abs(actual - expected) <= 0.75)).toBe(true);
    }
  });
});
