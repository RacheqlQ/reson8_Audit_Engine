import { describe, expect, it } from "vitest";
import {
  evaluateInference,
  summarizeEvaluations,
  type InferenceRecord,
  type IndependentOutcome,
} from "../src/learning/validation.js";

const inference: InferenceRecord = {
  id: "inf-1",
  auditId: "audit-1",
  kind: "tempo",
  value: 120,
  confidence: 0.8,
  source: { type: "reson8_analysis", reference: "sonic-dna:v1" },
  evaluatorVersion: "learning-evaluator-v1",
  createdAt: "2026-12-11T00:00:00.000Z",
};

const humanOutcome: IndependentOutcome = {
  id: "outcome-1",
  inferenceId: "inf-1",
  value: 120,
  source: { type: "human_review", reference: "review:1" },
  recordedAt: "2026-12-12T00:00:00.000Z",
};

describe("continuous learning validation", () => {
  it("supports an inference only when an independent outcome agrees", () => {
    expect(evaluateInference(inference, humanOutcome).status).toBe("supported");
  });

  it("marks a disagreement as contradicted without rewriting the inference", () => {
    const result = evaluateInference(inference, { ...humanOutcome, value: 124 });
    expect(result.status).toBe("contradicted");
    expect(result.originalValue).toBe(120);
    expect(inference.value).toBe(120);
  });

  it("rejects self-generated evidence as independent validation", () => {
    const selfOutcome: IndependentOutcome = {
      ...humanOutcome,
      source: { type: "reson8_report", reference: "report:1" },
    };
    expect(evaluateInference(inference, selfOutcome).status).toBe("inconclusive");
    expect(evaluateInference(inference, selfOutcome).reason).toMatch(/independent/i);
  });

  it("returns inconclusive for missing or mismatched evidence", () => {
    expect(evaluateInference(inference, null).status).toBe("inconclusive");
    expect(evaluateInference(inference, { ...humanOutcome, inferenceId: "other" }).status).toBe("inconclusive");
  });

  it("summarizes coverage and accuracy without counting inconclusive records as errors", () => {
    const supported = evaluateInference(inference, humanOutcome);
    const contradicted = evaluateInference(inference, { ...humanOutcome, id: "outcome-2", value: 124 });
    const inconclusive = evaluateInference(inference, null);
    const summary = summarizeEvaluations([supported, contradicted, inconclusive]);
    expect(summary.total).toBe(3);
    expect(summary.resolved).toBe(2);
    expect(summary.coverage).toBeCloseTo(2 / 3);
    expect(summary.accuracy).toBe(0.5);
  });

  it("calculates a Brier score from resolved outcomes and leaves inconclusive cases out", () => {
    const highConfidenceCorrect = evaluateInference(inference, humanOutcome);
    const highConfidenceWrong = evaluateInference(
      { ...inference, id: "inf-2", confidence: 0.9 },
      { ...humanOutcome, id: "outcome-2", inferenceId: "inf-2", value: 124 },
    );
    const inconclusive = evaluateInference({ ...inference, id: "inf-3" }, null);
    const summary = summarizeEvaluations([highConfidenceCorrect, highConfidenceWrong, inconclusive]);
    expect(summary.brierScore).toBeCloseTo((Math.pow(0.8 - 1, 2) + Math.pow(0.9 - 0, 2)) / 2);
  });

  it("returns no calibration score when no inference has an independent outcome", () => {
    const summary = summarizeEvaluations([evaluateInference(inference, null)]);
    expect(summary.brierScore).toBeNull();
  });

  it("compares object values independent of property insertion order", () => {
    const objectInference = { ...inference, value: { bpm: 120, key: "C major" } };
    const objectOutcome = { ...humanOutcome, value: { key: "C major", bpm: 120 } };
    expect(evaluateInference(objectInference, objectOutcome).status).toBe("supported");
  });

  it("validates confidence and source provenance", () => {
    expect(() => evaluateInference({ ...inference, confidence: 1.2 }, humanOutcome)).toThrow();
    expect(() => evaluateInference({ ...inference, source: { type: "unknown" as never, reference: "x" } }, humanOutcome)).toThrow();
  });
});
