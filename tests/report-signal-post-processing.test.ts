import { describe, expect, it } from "vitest";
import { coalesceVocalPhrases, consolidateMacroSections, rebuildMacroTransitions } from "../src/reports/v2/signal-post-processing.js";

describe("report signal post-processing", () => {
  it("coalesces short vocal detector gaps into readable phrases and caps the display at eight", () => {
    const phrases = coalesceVocalPhrases([
      { startSeconds: 3, endSeconds: 3.5 },
      { startSeconds: 4.2, endSeconds: 5 },
      { startSeconds: 8, endSeconds: 9 },
      ...Array.from({ length: 12 }, (_, index) => ({ startSeconds: 20 + index * 4, endSeconds: 22 + index * 4 }))
    ], 1.5, 8);
    expect(phrases[0]).toEqual({ startSeconds: 3, endSeconds: 5 });
    expect(phrases).toHaveLength(8);
    expect(phrases.every((item, index) => index === 0 || item.startSeconds > phrases[index - 1]!.endSeconds)).toBe(true);
  });

  it("smooths micro-sections, removes repeated chorus labels and preserves a contiguous master timeline", () => {
    const sections = consolidateMacroSections([
      { label: "Intro", startSeconds: 0, endSeconds: 4 },
      { label: "Verse 1", startSeconds: 4, endSeconds: 29 },
      { label: "Chorus", startSeconds: 29, endSeconds: 34 },
      { label: "Final chorus", startSeconds: 34, endSeconds: 39 },
      { label: "Final chorus", startSeconds: 39, endSeconds: 42 },
      { label: "Bridge", startSeconds: 42, endSeconds: 69 },
      { label: "Outro", startSeconds: 69, endSeconds: 75 }
    ], 75, 8, 9);
    expect(sections.length).toBeLessThanOrEqual(9);
    expect(sections.length).toBeLessThan(7);
    expect(sections[0]!.startSeconds).toBe(0);
    expect(sections.at(-1)!.endSeconds).toBe(75);
    expect(sections.every((item, index) => item.endSeconds > item.startSeconds &&
      (index === 0 || item.startSeconds === sections[index - 1]!.endSeconds))).toBe(true);
    expect(sections.filter(item => item.label === "Final Chorus")).toHaveLength(1);
  });

  it("rebuilds transitions from the normalized boundaries, not detector chatter", () => {
    const sections = [
      { label: "Intro", startSeconds: 0, endSeconds: 20 },
      { label: "Verse 1", startSeconds: 20, endSeconds: 55 },
      { label: "Chorus", startSeconds: 55, endSeconds: 90 }
    ];
    const transitions = rebuildMacroTransitions(sections, [
      { id: "T1", timestampSeconds: 20.1, fromLabel: "Intro", toLabel: "Section 2", reason: "Energy rise" },
      { id: "T2", timestampSeconds: 21, fromLabel: "Section 2", toLabel: "Section 3", reason: "Energy drop" }
    ]);
    expect(transitions).toEqual([
      { id: "T1", timestampSeconds: 20, fromLabel: "Intro", toLabel: "Verse 1", reason: "Energy rise" },
      { id: "T2", timestampSeconds: 55, fromLabel: "Verse 1", toLabel: "Chorus", reason: "Structural change" }
    ]);
  });
});
