import { describe, expect, it } from "vitest";
import { validateHumanListeningReview } from "../src/reports/human-listening-review.js";

describe("human listening review validation", () => {
  it("accepts timestamped, attributable listening decisions within the audio duration", () => {
    const result = validateHumanListeningReview({
      overallNotes: "Lead phrase is audible from the first hook.",
      decisions: [{
        timeSeconds: 64.25,
        category: "vocal",
        decision: "correct",
        automatedLabel: "instrumental texture",
        correctedLabel: "lead vocal",
        note: "Sustained vowel and consonant onset are audible.",
      }],
    }, 240);
    expect(result.decisions).toHaveLength(1);
    expect(result.decisions[0]).toMatchObject({
      timeSeconds: 64.25, category: "vocal", decision: "correct",
      automatedLabel: "instrumental texture", correctedLabel: "lead vocal",
    });
    expect(result.reviewer).toBe("human_listener");
  });

  it("defaults learning contribution to off and accepts only explicit boolean consent", () => {
    const review = { decisions: [{ timeSeconds: 2, category: "vocal", decision: "confirm" }] };
    expect(validateHumanListeningReview(review, 240).contributeToEngineLearning).toBe(false);
    expect(validateHumanListeningReview({ ...review, contributeToEngineLearning: true }, 240).contributeToEngineLearning).toBe(true);
    expect(() => validateHumanListeningReview({ ...review, contributeToEngineLearning: "yes" }, 240)).toThrow(/consent/i);
  });

  it("rejects out-of-range timestamps, unknown decisions and excessive annotations", () => {
    expect(() => validateHumanListeningReview({
      decisions: [{ timeSeconds: 241, category: "vocal", decision: "confirm" }],
    }, 240)).toThrow(/timestamp/i);
    expect(() => validateHumanListeningReview({
      decisions: [{ timeSeconds: 20, category: "vocal", decision: "guess" }],
    }, 240)).toThrow(/decision/i);
    expect(() => validateHumanListeningReview({
      decisions: Array.from({ length: 501 }, (_, index) => ({
        timeSeconds: index % 240, category: "other", decision: "confirm",
      })),
    }, 240)).toThrow(/500/i);
  });

  it("accepts ranged annotations and expanded listening categories", () => {
    const result = validateHumanListeningReview({ decisions: [{ timeSeconds: 18, startSeconds: 18, endSeconds: 42.5, category: "instrumentation", decision: "correct", correctedLabel: "muted guitar layer" }] }, 240);
    expect(result.decisions[0]).toMatchObject({ timeSeconds: 18, startSeconds: 18, endSeconds: 42.5, category: "instrumentation" });
  });

  it("rejects reversed or out-of-track ranges and supports up to 500 annotations", () => {
    expect(() => validateHumanListeningReview({ decisions: [{ timeSeconds: 30, startSeconds: 30, endSeconds: 20, category: "mix", decision: "confirm" }] }, 240)).toThrow(/range end/i);
    expect(() => validateHumanListeningReview({ decisions: [{ timeSeconds: 30, startSeconds: 30, endSeconds: 241, category: "mix", decision: "confirm" }] }, 240)).toThrow(/range end/i);
    const many = Array.from({ length: 101 }, (_, i) => ({ timeSeconds: i, category: "other", decision: "confirm" }));
    expect(validateHumanListeningReview({ decisions: many }, 240).decisions).toHaveLength(101);
  });

  it("rejects an empty review and strips unsupported fields", () => {
    expect(() => validateHumanListeningReview({ decisions: [] }, 240)).toThrow(/decision/i);
    const result = validateHumanListeningReview({
      reviewer: "forged", accessToken: "secret", overallNotes: "  Reviewed  ",
      decisions: [{ timeSeconds: 2, category: "section", decision: "confirm", privateKey: "secret" }],
    }, 240);
    expect(result).not.toHaveProperty("accessToken");
    expect(result).not.toHaveProperty("reviewer", "forged");
    expect(result.decisions[0]).not.toHaveProperty("privateKey");
    expect(result.overallNotes).toBe("Reviewed");
  });
});
