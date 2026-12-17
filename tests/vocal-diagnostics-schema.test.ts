import { describe, expect, it } from "vitest";
import { analyzeVocalArrangement, evaluatePage3Subconditions } from "../src/audio/vocal-arrangement-analysis.js";
import { FIXTURES, SAMPLE_RATE } from "./vocal-baseline-fixtures.js";

const STAGE_REASONS = ["pre-smoothing", "smoothing", "phrase-refinement", "accepted"] as const;
const VERDICTS = ["vocal_like", "voice_like", "ambiguous_instrument", "non_vocal"] as const;

function run(name: string) {
  const fixture = FIXTURES.find((item) => item.name === name);
  if (!fixture) throw new Error(`unknown fixture ${name}`);
  return analyzeVocalArrangement(fixture.make(), SAMPLE_RATE, 1, null, 0, false);
}

describe("V-14 canonical diagnostics object", () => {
  it("is present on the analysed path with a stable schema", () => {
    const result = run("mid-register-sustained-vowel");
    const diagnostics = result.diagnostics;
    expect(diagnostics).toBeDefined();
    expect(diagnostics.schemaVersion).toBe("1.0.0");
    expect(diagnostics.observationOnly).toBe(true);
    expect(diagnostics.baselineCommit).toBe("f6c5791c6b49cc9d05e5744d55bc49a02d51995d");
    expect(Array.isArray(diagnostics.frameF0Candidates)).toBe(true);
    expect(Array.isArray(diagnostics.windowStages)).toBe(true);
    expect(Array.isArray(diagnostics.page3Subconditions)).toBe(true);
  });

  it("is present even when analysis short-circuits, so 'Input has no diagnostics object' cannot occur", () => {
    const result = analyzeVocalArrangement(new Float32Array(64), SAMPLE_RATE, 1);
    expect(result.analysisStatus).toBe("INSUFFICIENT_SIGNAL");
    expect(result.diagnostics).toBeDefined();
    expect(result.diagnostics.observationOnly).toBe(true);
    expect(result.diagnostics.presenceVerdict).toBe("rejected");
    expect(result.diagnostics.page3Subconditions[0]?.id).toBe("analysis_available");
    expect(result.diagnostics.page3Subconditions[0]?.passed).toBe(false);
  });

  it("survives a JSON persistence round-trip unchanged", () => {
    const result = run("higher-register-lead");
    const restored = JSON.parse(JSON.stringify(result.diagnostics));
    expect(restored.schemaVersion).toBe(result.diagnostics.schemaVersion);
    expect(restored.phraseFunnel).toEqual(result.diagnostics.phraseFunnel);
    expect(restored.windowStages.length).toBe(result.diagnostics.windowStages.length);
    expect(restored.page3Subconditions).toEqual(result.diagnostics.page3Subconditions);
  });
});

describe("V-12 frameF0 candidate trace", () => {
  it("records lag, Hz and correlation per candidate without changing the selected peak", () => {
    const result = run("higher-register-lead");
    const traces = result.diagnostics.frameF0Candidates;
    expect(traces.length).toBeGreaterThan(0);
    expect(traces.length).toBeLessThanOrEqual(result.diagnostics.frameF0CandidateLimit);

    let selectedCount = 0;
    for (const trace of traces) {
      expect(trace.downsample).toBeGreaterThan(0);
      expect(trace.effectiveSampleRate).toBeGreaterThan(0);
      for (const peak of trace.candidates) {
        expect(Number.isFinite(peak.lag)).toBe(true);
        expect(peak.lag).toBeGreaterThan(0);
        expect(peak.hz).toBeGreaterThan(0);
        expect(peak.correlation).toBeGreaterThanOrEqual(0);
        expect(peak.correlation).toBeLessThanOrEqual(1);
      }
      const selected = trace.candidates.filter((peak) => peak.selected);
      expect(selected.length, "at most one selected peak per frame").toBeLessThanOrEqual(1);
      if (trace.selectedLag !== null) {
        expect(selected).toHaveLength(1);
        expect(selected[0]!.lag).toBe(trace.selectedLag);
        // The selected peak must satisfy the unchanged >= 0.28 first-peak rule.
        expect(selected[0]!.correlation).toBeGreaterThanOrEqual(0.28);
      } else {
        expect(selected).toHaveLength(0);
        expect(trace.rejection).toBeTruthy();
      }
      selectedCount += selected.length;
    }
    expect(selectedCount).toBeGreaterThan(0);
  });
});

describe("V-11 vibrato breakdown", () => {
  it("exposes measured rate and internal pitch range, and never fabricates jitter or shimmer", () => {
    const result = run("bowed-string-vibrato-instrument");
    const vibrato = result.diagnostics.vibrato;
    expect(vibrato.jitter).toBe("unavailable");
    expect(vibrato.shimmer).toBe("unavailable");
    expect(vibrato.localPitchRangeProvenance).toBe("INTERNAL_DIAGNOSTIC_ONLY");
    expect(vibrato.provenance).toMatch(/not a jitter or shimmer measurement/i);
    expect(vibrato.provenance).toMatch(/never aliased/i);
    if (vibrato.measuredRateHz !== null) {
      expect(vibrato.measuredRateHz).toBeGreaterThan(0);
    }
    expect(result.diagnostics.vibrato.localPitchRangeSemitones).not.toBeUndefined();
  });

  it("marks every per-window pitch range as internal and diagnostic-only", () => {
    const result = run("mid-register-sustained-vowel");
    expect(result.diagnostics.windowStages.length).toBeGreaterThan(0);
    for (const stage of result.diagnostics.windowStages) {
      expect(stage.localPitchRangeProvenance).toBe("INTERNAL_DIAGNOSTIC_ONLY");
      expect(Number.isFinite(stage.localPitchRangeSemitones)).toBe(true);
    }
  });
});

describe("V-10 pre/post-smoothing trace", () => {
  it("records both decisions and an explicit stage reason for every sampled window", () => {
    const result = run("long-master-with-gap");
    const stages = result.diagnostics.windowStages;
    expect(stages.length).toBeGreaterThan(0);
    expect(stages.length).toBeLessThanOrEqual(result.diagnostics.windowStageLimit);
    for (const stage of stages) {
      expect(VERDICTS).toContain(stage.preSmoothingVerdict);
      expect(VERDICTS).toContain(stage.postSmoothingVerdict);
      expect(STAGE_REASONS).toContain(stage.stageReason);
      expect(typeof stage.preSmoothingScore).toBe("number");
      expect(typeof stage.postSmoothingScore).toBe("number");
      expect(Array.isArray(stage.activeCueFamilies)).toBe(true);
    }
    // This fixture has real smoothing-driven flips, so the trace must show them.
    expect(result.diagnostics.phraseFunnel.stageReasonCounts.smoothing).toBeGreaterThan(0);
  });
});

describe("V-13 phrase and long-master funnel", () => {
  it("tracks every stage count and reconciles the stage ledger with the window total", () => {
    const result = run("long-master-with-gap");
    const funnel = result.diagnostics.phraseFunnel;
    expect(funnel.windows).toBe(result.analysisWindowCount);
    expect(funnel.scored).toBe(funnel.windows);
    expect(funnel.preSmoothingActive).toBeLessThanOrEqual(funnel.scored);
    expect(funnel.postSmoothingActive).toBeLessThanOrEqual(funnel.scored);
    expect(funnel.refinedIntervals).toBe(result.vocalActivityIntervals.length);
    expect(funnel.refinedIntervals).toBeLessThanOrEqual(funnel.candidatePhrases);
    const stageSum = STAGE_REASONS.reduce((sum, reason) => sum + funnel.stageReasonCounts[reason], 0);
    expect(stageSum).toBe(funnel.scored);
  });
});

describe("V-15 Page 3 subcondition ledger", () => {
  it("returns structured pass/fail/reason entries with unique ids", () => {
    const result = run("mid-register-sustained-vowel");
    const conditions = result.diagnostics.page3Subconditions;
    expect(conditions.length).toBeGreaterThanOrEqual(10);
    const ids = conditions.map((condition) => condition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const condition of conditions) {
      expect(typeof condition.passed).toBe("boolean");
      expect(condition.reason.trim().length).toBeGreaterThan(0);
      expect(condition.label.trim().length).toBeGreaterThan(0);
    }
    expect(conditions.find((condition) => condition.id === "diagnostics_object_present")?.passed).toBe(true);
    expect(conditions.find((condition) => condition.id === "provisional_framing")?.passed).toBe(true);
  });

  it("reports a genuine failure instead of masking it", () => {
    const result = run("static-harmonic-instrumental");
    const intervalCondition = result.diagnostics.page3Subconditions
      .find((condition) => condition.id === "interval_count_positive");
    expect(intervalCondition?.passed).toBe(false);
    expect(intervalCondition?.reason).toMatch(/0 candidate interval/i);
  });

  it("can be evaluated against an external object for interval-count assertions", () => {
    const result = run("higher-register-lead");
    const conditions = evaluatePage3Subconditions({
      vocalActivityIntervals: result.vocalActivityIntervals,
      uncertainActivityIntervals: result.uncertainActivityIntervals,
      inferredSections: result.inferredSections,
      frameCueContributions: result.frameCueContributions,
      vocalPresencePct: result.vocalPresencePct,
      uncertainPresencePct: result.uncertainPresencePct,
      nonVocalPresencePct: result.nonVocalPresencePct,
      analysisReason: result.analysisReason,
      diagnostics: result.diagnostics,
    });
    expect(conditions.find((condition) => condition.id === "interval_count_positive")?.passed).toBe(true);
    expect(conditions.find((condition) => condition.id === "diagnostics_object_present")?.passed).toBe(true);
  });
});

describe("cross-genre positive trace", () => {
  it.each([
    ["higher-register-lead", "positive_confirmation"],
    ["mid-register-sustained-vowel", "positive_confirmation"],
    ["static-harmonic-instrumental", "uncertain"],
    ["bowed-string-vibrato-instrument", "uncertain"],
  ])("%s reports %s as a structured diagnostic status", (name, expected) => {
    const result = run(name);
    const pitchedFrames = result.frameCueContributions.filter(frame => (frame.cues.f0 ?? 0) >= 0.3);
    const syllabicValues = pitchedFrames.map(frame => frame.cues.syllabic ?? 0);
    const cueSummary = {
      pitchedFrameCount: pitchedFrames.length,
      meanSyllabic: syllabicValues.length ? Number((syllabicValues.reduce((sum, value) => sum + value, 0) / syllabicValues.length).toFixed(3)) : 0,
      strongSyllabicShare: syllabicValues.length ? Number((syllabicValues.filter(value => value >= 0.5).length / syllabicValues.length).toFixed(3)) : 0,
      formantShare: pitchedFrames.length ? Number((pitchedFrames.filter(frame => (frame.cues.formant ?? 0) >= 0.45).length / pitchedFrames.length).toFixed(3)) : 0,
      verdictCounts: result.frameCueContributions.reduce((counts, frame) => {
        counts[frame.verdict] = (counts[frame.verdict] ?? 0) + 1;
        return counts;
      }, {} as Record<string, number>),
    };
    expect(result.diagnostics.presenceVerdict, JSON.stringify({
      name, expected, actual: result.diagnostics.presenceVerdict, cueSummary,
      cueFamilyFrameCounts: result.cueFamilyFrameCounts,
      vibrato: result.diagnostics.vibrato,
      phraseFunnel: result.diagnostics.phraseFunnel,
      stages: result.diagnostics.windowStages.slice(0, 8),
      tailStages: result.diagnostics.windowStages.slice(-8),
      frameF0Candidates: result.diagnostics.frameF0Candidates.slice(0, 4),
      frameCues: result.frameCueContributions.slice(0, 8),
    })).toBe(expected);
    // Existing behavioural assertions must be unchanged alongside the trace.
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(result.analysisReason).toMatch(/PROVISIONAL/i);
  });
});
