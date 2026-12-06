import { describe, expect, it } from "vitest";
import { benchmarkArrangementReferences, type HumanReferenceCorpus, type MachinePredictionSet } from "../src/audio/arrangement-reference-benchmark.js";

const reference: HumanReferenceCorpus = {
  schema: "reson8.human-arrangement-reference-corpus",
  schema_version: "1.0.0",
  corpusType: "human_approved",
  humanReview: { status: "approved", approvedBy: "test-reviewer", approvedAt: "2026-12-05T00:00:00Z" },
  rights: { permissionStatus: "public_domain", internalEvaluationPermitted: true },
  audio: { sha256: "a".repeat(64), durationSeconds: 30 },
  sections: [
    { startSeconds: 0, endSeconds: 10, label: "Intro", repeatGroup: null },
    { startSeconds: 10, endSeconds: 20, label: "Verse", repeatGroup: "verse" },
    { startSeconds: 20, endSeconds: 30, label: "Verse", repeatGroup: "verse" },
  ],
};

const predictions: MachinePredictionSet = {
  audio: { sha256: "a".repeat(64), durationSeconds: 30 },
  sections: [
    { startSeconds: 0, endSeconds: 10.5, label: "Intro", repeatGroup: null },
    { startSeconds: 10.5, endSeconds: 19.5, label: "Verse", repeatGroup: "verse" },
    { startSeconds: 19.5, endSeconds: 30, label: "Verse", repeatGroup: "verse" },
  ],
};

describe("arrangement reference benchmark guard", () => {
  it("blocks machine-only references", () => {
    const result = benchmarkArrangementReferences(predictions, {
      ...reference,
      corpusType: "machine_provisional",
      humanReview: { status: "unreviewed", approvedBy: "", approvedAt: "" },
    });
    expect(result.status).toBe("BLOCKED_REFERENCE_NOT_HUMAN_APPROVED");
    expect(result.metrics).toBeUndefined();
  });

  it("blocks rights that do not permit internal evaluation", () => {
    const result = benchmarkArrangementReferences(predictions, {
      ...reference,
      rights: { permissionStatus: "unknown", internalEvaluationPermitted: false },
    });
    expect(result.status).toBe("BLOCKED_REFERENCE_NOT_HUMAN_APPROVED");
  });

  it("blocks audio hash mismatch", () => {
    const result = benchmarkArrangementReferences(predictions, {
      ...reference,
      audio: { ...reference.audio, sha256: "b".repeat(64) },
    });
    expect(result.status).toBe("BLOCKED_AUDIO_HASH_MISMATCH");
  });

  it("computes metrics only for approved references", () => {
    const result = benchmarkArrangementReferences(predictions, reference);
    expect(result.status).toBe("COMPUTED");
    expect(result.metrics?.boundary).toHaveLength(2);
    expect(result.metrics?.boundary[0]?.toleranceSeconds).toBe(2);
    expect(result.metrics?.labelAgreement.exact).toBe(3);
    expect(result.metrics?.repeatedSectionMatch.matchedGroups).toBe(1);
    expect(result.metrics?.boundary[0]?.f1).toBeGreaterThan(0);
  });
});
