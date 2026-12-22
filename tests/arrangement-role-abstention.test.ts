import { describe, expect, it } from "vitest";
import {
  hasIndependentOpeningRoleEvidence,
  hasIndependentClosingRoleEvidence,
} from "../src/audio/energy-arrangement-analysis.js";

describe("conservative arrangement role classification", () => {
  it("does not infer Intro from a quiet opening and an energy rise alone", () => {
    expect(hasIndependentOpeningRoleEvidence({
      energyLiftDb: 3.2,
      featureSimilarity: 0.94,
      boundaryNovelty: 0.08,
      vocalCoverageLift: 0.02,
    })).toBe(false);
  });

  it("requires independent texture and transition evidence before proposing Intro", () => {
    expect(hasIndependentOpeningRoleEvidence({
      energyLiftDb: 2.1,
      featureSimilarity: 0.61,
      boundaryNovelty: 0.71,
      vocalCoverageLift: 0.24,
    })).toBe(true);
  });

  it("does not infer Outro from a final fade and energy drop alone", () => {
    expect(hasIndependentClosingRoleEvidence({
      energyDropDb: 3.4,
      fadeSlope: -0.04,
      featureSimilarity: 0.96,
      boundaryNovelty: 0.06,
    })).toBe(false);
  });

  it("requires a distinct final-section transition before proposing Outro", () => {
    expect(hasIndependentClosingRoleEvidence({
      energyDropDb: 2.3,
      fadeSlope: -0.035,
      featureSimilarity: 0.58,
      boundaryNovelty: 0.68,
    })).toBe(true);
  });
});
