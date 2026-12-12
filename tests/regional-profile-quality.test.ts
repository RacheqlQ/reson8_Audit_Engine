import { describe, expect, it } from "vitest";
import {
  evaluateSonicPocketFit,
  type RegionalPocketProfile,
} from "../src/intelligence/predictive-trend-engine.js";

const validProfile: RegionalPocketProfile = {
  id: "test-global-reference-v1",
  name: "Test global reference",
  territory: "Global",
  genreLane: "Test lane",
  version: "1.0.0",
  status: "CURATED",
  curatedAt: "2026-12-01T00:00:00.000Z",
  provenance: ["rights:CC0", "review:independent-panel"],
  referenceSet: {
    id: "test-reference-set-2026",
    referenceTrackCount: 12,
    sourceUrls: ["https://example.org/reference-set"],
    rightsStatus: "CC0",
    rightsEvidenceUrl: "https://example.org/license",
    curator: "Reson8 test curator",
    reviewer: "Independent test reviewer",
    reviewedAt: "2026-12-02T00:00:00.000Z",
    featureExtractionVersion: "sonic-dna-test-v1",
  },
  features: {
    tempoBpm: { center: 100, tolerance: 20, weight: 1 },
    rhythmicDensity: { center: 0.6, tolerance: 0.2, weight: 1 },
  },
};

describe("regional profile feature quality gates", () => {
  it("rejects a curated profile with a tempo anchor outside a plausible measured range", () => {
    const invalid = {
      ...validProfile,
      features: {
        ...validProfile.features,
        tempoBpm: { center: 999, tolerance: 20, weight: 1 },
      },
    };
    expect(evaluateSonicPocketFit({ tempoBpm: 100, rhythmicDensity: 0.6 }, [invalid])).toEqual([]);
  });

  it("rejects feature ratios outside the zero-to-one interval", () => {
    const invalid = {
      ...validProfile,
      features: {
        ...validProfile.features,
        rhythmicDensity: { center: 1.4, tolerance: 0.2, weight: 1 },
      },
    };
    expect(evaluateSonicPocketFit({ tempoBpm: 100, rhythmicDensity: 0.6 }, [invalid])).toEqual([]);
  });

  it("continues to score a profile whose measured feature anchors are within their domains", () => {
    const result = evaluateSonicPocketFit(
      { tempoBpm: 100, rhythmicDensity: 0.6 },
      [validProfile],
      { minimumMatchedFeatures: 2, minimumFeatureCoverage: 1 },
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ status: "PROVISIONAL", alignmentScore: 100 });
  });
});


describe("regional reference rights and review governance", () => {
  it("does not score a profile without a documented reference set and commercial-use rights", () => {
    const missingReferenceSet = { ...validProfile, referenceSet: undefined };
    const nonCommercial = {
      ...validProfile,
      referenceSet: { ...validProfile.referenceSet, rightsStatus: "CC_BY_NC_SA" as const },
    };
    expect(evaluateSonicPocketFit({ tempoBpm: 100, rhythmicDensity: 0.6 }, [missingReferenceSet, nonCommercial])).toEqual([]);
  });

  it("does not score a profile with no independent reviewer or source evidence", () => {
    const invalid = {
      ...validProfile,
      referenceSet: { ...validProfile.referenceSet, reviewer: "", sourceUrls: [] },
    };
    expect(evaluateSonicPocketFit({ tempoBpm: 100, rhythmicDensity: 0.6 }, [invalid])).toEqual([]);
  });
});
