import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createArrangementCheckpoint,
  isArrangementCheckpointReusable,
  readArrangementCheckpoint,
  reconcileArrangementPredictions,
  writeArrangementCheckpoint,
} from "../src/audio/arrangement-reference-pipeline.js";

const candidateA = {
  detectorId: "all-in-one",
  modelVersion: "local-test",
  sections: [
    { startSeconds: 0, endSeconds: 20, label: "intro", confidence: 0.82 },
    { startSeconds: 20, endSeconds: 50, label: "verse", confidence: 0.78 },
    { startSeconds: 50, endSeconds: 80, label: "chorus", confidence: 0.91 },
    { startSeconds: 80, endSeconds: 110, label: "verse", confidence: 0.8 },
    { startSeconds: 110, endSeconds: 140, label: "chorus", confidence: 0.9 },
    { startSeconds: 140, endSeconds: 160, label: "outro", confidence: 0.86 },
  ],
};
const candidateB = {
  detectorId: "music-section-detection",
  modelVersion: "local-test",
  sections: [
    { startSeconds: 0, endSeconds: 21, label: "intro", confidence: 0.76 },
    { startSeconds: 21, endSeconds: 49, label: "verse", confidence: 0.74 },
    { startSeconds: 49, endSeconds: 81, label: "chorus", confidence: 0.88 },
    { startSeconds: 81, endSeconds: 111, label: "verse", confidence: 0.77 },
    { startSeconds: 111, endSeconds: 140, label: "chorus", confidence: 0.87 },
    { startSeconds: 140, endSeconds: 160, label: "outro", confidence: 0.83 },
  ],
};

describe("automated arrangement reference pipeline", () => {
  it("reconciles two independent detector outputs without calling predictions human ground truth", () => {
    const result = reconcileArrangementPredictions(160, [candidateA, candidateB]);
    expect(result.status).toBe("CONSENSUS_CANDIDATE");
    expect(result.provenance.reviewStatus).toBe("machine_provisional");
    expect(result.provenance.detectorIds).toEqual(["all-in-one", "music-section-detection"]);
    expect(result.sections.map(section => section.label)).toEqual([
      "Intro", "Verse", "Chorus", "Verse", "Chorus", "Outro",
    ]);
    expect(result.sections.every(section => section.reviewStatus === "machine_provisional")).toBe(true);
    expect(result.sections[2]?.repetitionGroup).toBeNull();
    expect(result.sections[4]?.repetitionGroup).toBeNull();
  });

  it("only assigns a repetition group when independent detectors explicitly agree on repeated instances", () => {
    const withRepeatEvidence = (candidate: typeof candidateA | typeof candidateB) => ({
      ...candidate,
      sections: candidate.sections.map((section, index) =>
        index === 2 || index === 4 ? { ...section, repetitionGroup: "chorus-return" } : section
      ),
    });
    const result = reconcileArrangementPredictions(160, [
      withRepeatEvidence(candidateA),
      withRepeatEvidence(candidateB),
    ]);
    expect(result.sections[2]?.repetitionGroup).toBe("chorus-return");
    expect(result.sections[4]?.repetitionGroup).toBe("chorus-return");
    expect(result.sections[1]?.repetitionGroup).toBeNull();
  });

  it("keeps a single-detector result provisional and never upgrades it to consensus", () => {
    const result = reconcileArrangementPredictions(160, [candidateA]);
    expect(result.status).toBe("SINGLE_MODEL_PROVISIONAL");
    expect(result.sections.every(section => section.reviewStatus === "needs_review")).toBe(true);
    expect(result.sections.every(section => section.reviewReasons.includes("single_detector_support"))).toBe(true);
  });

  it("flags meaningful detector disagreement instead of silently choosing a label", () => {
    const conflicting = {
      ...candidateB,
      sections: candidateB.sections.map((section, index) =>
        index === 2 ? { ...section, label: "bridge" } : section
      ),
    };
    const result = reconcileArrangementPredictions(160, [candidateA, conflicting]);
    expect(result.status).toBe("DISAGREEMENT_REVIEW");
    expect(result.sections.some(section => section.reviewStatus === "needs_review")).toBe(true);
  });

  it("rejects invalid duration, duplicate detector identities, and out-of-range intervals", () => {
    expect(() => reconcileArrangementPredictions(0, [candidateA])).toThrow();
    expect(() => reconcileArrangementPredictions(160, [candidateA, candidateA])).toThrow(/unique/i);
    const invalid = {
      ...candidateA,
      detectorId: "bad-detector",
      sections: [{ startSeconds: -1, endSeconds: 20, label: "intro" }],
    };
    expect(() => reconcileArrangementPredictions(160, [invalid])).toThrow(/range/i);
  });

  it("does not invent a semantic section label for unsupported model output", () => {
    const unknown = {
      detectorId: "unknown-model",
      modelVersion: "test",
      sections: [{ startSeconds: 0, endSeconds: 160, label: "unclassified", confidence: 0.4 }],
    };
    const result = reconcileArrangementPredictions(160, [unknown]);
    expect(result.sections[0]?.label).toBe("Section");
    expect(result.sections[0]?.reviewStatus).toBe("needs_review");
  });

  it("creates a stable resumable checkpoint keyed to audio hash and pipeline version", () => {
    const checkpoint = createArrangementCheckpoint({
      trackId: "track-001",
      audioSha256: "a".repeat(64),
      durationSeconds: 160,
      pipelineVersion: "arrangement-reference-v1",
      status: "completed",
    });
    expect(isArrangementCheckpointReusable(checkpoint, {
      audioSha256: "a".repeat(64),
      pipelineVersion: "arrangement-reference-v1",
    })).toBe(true);
    expect(isArrangementCheckpointReusable(checkpoint, {
      audioSha256: "b".repeat(64),
      pipelineVersion: "arrangement-reference-v1",
    })).toBe(false);
    expect(isArrangementCheckpointReusable(checkpoint, {
      audioSha256: "a".repeat(64),
      pipelineVersion: "arrangement-reference-v2",
    })).toBe(false);
  });

  it("writes checkpoints atomically and reads them back for interruption-safe resume", () => {
    const directory = mkdtempSync(join(tmpdir(), "reson8-arrangement-"));
    const path = join(directory, "checkpoint.json");
    try {
      const checkpoint = createArrangementCheckpoint({
        trackId: "track-002",
        audioSha256: "c".repeat(64),
        durationSeconds: 90,
        pipelineVersion: "arrangement-reference-v1",
        status: "completed",
      });
      writeArrangementCheckpoint(path, checkpoint);
      expect(readArrangementCheckpoint(path)).toEqual(checkpoint);
      expect(JSON.parse(readFileSync(path, "utf8")).trackId).toBe("track-002");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
