import { describe, expect, it } from "vitest";
import {
  coalesceVocalIntervals,
  completeSentence,
  measuredSignalContext,
  normalizeArrangementSections,
  normalizeSignalConsistencyText,
} from "../src/reports/v2/signal-prose.js";

describe("report signal prose normalization", () => {
  it("coalesces fragmented activity into meaningful phrases using a 1.5-second merge gap", () => {
    const intervals = Array.from({ length: 20 }, (_, index) => ({
      startSeconds: index * 0.8,
      endSeconds: index * 0.8 + 0.2,
    }));
    expect(coalesceVocalIntervals(intervals, 20)).toEqual([{ startSeconds: 0, endSeconds: 15.4 }]);
  });

  it("normalizes rapid repeated arrangement labels into non-overlapping macro sections", () => {
    const sections = Array.from({ length: 24 }, (_, index) => ({
      label: index < 4 ? "Verse 1" : index < 12 ? "Final chorus" : "Bridge",
      startSeconds: index * 8,
      endSeconds: (index + 1) * 8,
    }));
    const result = normalizeArrangementSections(sections, 192);
    expect(result.length).toBeLessThanOrEqual(9);
    expect(result[0]?.startSeconds).toBe(0);
    expect(result.at(-1)?.endSeconds).toBe(192);
    expect(result.every((item, index) => index === 0 || item.startSeconds >= result[index - 1]!.endSeconds)).toBe(true);
    expect(result.every(item => item.endSeconds > item.startSeconds)).toBe(true);
  });

  it("keeps candidate tempo and provisional key consistent in downstream prose", () => {
    const context = measuredSignalContext(
      { tempoCandidateBpm: 100, keySegmentAgreement: 0.5 },
      { status: "PROVISIONAL", tonic: "F#", mode: "major", windowAgreement: 0.5 },
    );
    const result = normalizeSignalConsistencyText(
      "Tempo and reliability metrics could not be fully determined. Tempo unconfirmed; tonal centre unconfirmed.",
      context,
    );
    expect(result).toContain("100.0 BPM candidate tempo");
    expect(result).toContain("provisional F# major tonal center (50% window agreement)");
    expect(result).not.toMatch(/could not be fully determined|tempo unconfirmed|tonal cent(?:re|er) unconfirmed/i);
  });

  it("returns complete word-boundary copy without destructive ellipses", () => {
    const result = completeSentence("A long but useful campaign recommendation that should remain complete when fitted into a small report card.", 56);
    expect(result).not.toContain("...");
    expect(result).toMatch(/[.!?]$/);
    expect(result).not.toMatch(/\w\.\.$/);
  });
});
