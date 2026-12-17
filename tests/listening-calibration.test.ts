import { describe, expect, it } from "vitest";
import { buildListeningCalibrationProfile, formatListeningCalibrationContext } from "../src/learning/listening-calibration.js";

describe("consent-based listening calibration", () => {
  it("ignores reviews without explicit contribution consent", () => {
    const profile = buildListeningCalibrationProfile([
      { review: { contributeToEngineLearning: false, decisions: [{ category: "vocal", decision: "confirm" }] } },
      { review: { decisions: [{ category: "vocal", decision: "confirm" }] } },
    ]);
    expect(profile.consentedReviewCount).toBe(0);
    expect(profile.categories.vocal.observations).toBe(0);
  });

  it("aggregates only category and decision counts from opted-in reviews", () => {
    const profile = buildListeningCalibrationProfile([
      { revision: 1, review: { contributeToEngineLearning: true, overallNotes: "private note", decisions: [
        { category: "vocal", decision: "confirm", correctedLabel: "private label", note: "private note", timeSeconds: 1 },
        { category: "vocal", decision: "correct", correctedLabel: "lead", timeSeconds: 2 },
        { category: "tempo", decision: "reject", timeSeconds: 3 },
      ] } },
    ]);
    expect(profile.consentedReviewCount).toBe(1);
    expect(profile.categories.vocal).toMatchObject({ observations: 1, independentAudits: 1, confirmations: 0, corrections: 1, rejections: 0, eligible: false });
    expect(profile.categories.tempo).toMatchObject({ observations: 1, confirmations: 0, rejections: 1, eligible: false });
    expect(JSON.stringify(profile)).not.toMatch(/private note|private label|lead/);
  });

  it("requires a minimum sample and uses a conservative agreement bound", () => {
    const events = Array.from({ length: 30 }, () => ({
      review: { contributeToEngineLearning: true, decisions: [{ category: "section", decision: "confirm" }] },
    }));
    const profile = buildListeningCalibrationProfile(events);
    expect(profile.categories.section.eligible).toBe(true);
    expect(profile.categories.section.agreementLowerBound).toBeLessThan(1);
    expect(profile.categories.section.agreementLowerBound).toBeGreaterThan(0.8);
    expect(profile.categories.vocal.eligible).toBe(false);
    expect(profile.categories.section.independentAudits).toBe(30);
    expect(formatListeningCalibrationContext(profile)).toContain("section: 30 independent human-reviewed audits");
    expect(formatListeningCalibrationContext(profile)).toContain("must not change measured audio values");
  });

  it("does not let sparse feedback calibrate confidence", () => {
    const profile = buildListeningCalibrationProfile([{
      review: { contributeToEngineLearning: true, decisions: [{ category: "vocal", decision: "confirm" }] },
    }]);
    expect(formatListeningCalibrationContext(profile)).toContain("Not enough explicitly opted-in, independently reviewed and regenerated audits");
  });
  it("includes the full listening workstation taxonomy without weakening the sample threshold", () => {
    const profile = buildListeningCalibrationProfile([{
      review: { contributeToEngineLearning: true, decisions: [
        { category: "instrumentation", decision: "correct" },
        { category: "rhythm", decision: "reject" },
        { category: "dynamics", decision: "confirm" },
        { category: "stereo", decision: "confirm" },
      ] },
    }]);
    expect(profile.categories.instrumentation).toMatchObject({ observations: 1, corrections: 1, eligible: false });
    expect(profile.categories.rhythm).toMatchObject({ observations: 1, rejections: 1, eligible: false });
    expect(profile.categories.dynamics).toMatchObject({ observations: 1, confirmations: 1, eligible: false });
    expect(profile.categories.stereo).toMatchObject({ observations: 1, confirmations: 1, eligible: false });
  });

  it("does not let many markers from one song satisfy the independent-audit threshold", () => {
    const profile = buildListeningCalibrationProfile([{
      review: { contributeToEngineLearning: true, decisions: Array.from({ length: 100 }, () => ({ category: "vocal", decision: "confirm" })) },
    }]);
    expect(profile.categories.vocal).toMatchObject({
      observations: 1, independentAudits: 1, confirmations: 1, eligible: false,
    });
  });

});