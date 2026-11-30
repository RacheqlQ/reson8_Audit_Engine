import { describe, expect, it } from "vitest";
import { segmentArrangement, type AnalysisWindow } from "../src/audio/vocal-arrangement-analysis.js";

function arrangementWindows(): AnalysisWindow[] {
  const sections = [
    { start: 0, end: 16, kind: "intro" },
    { start: 16, end: 48, kind: "verse" },
    { start: 48, end: 80, kind: "chorus" },
    { start: 80, end: 112, kind: "verse" },
    { start: 112, end: 144, kind: "chorus" },
    { start: 144, end: 160, kind: "outro" },
  ] as const;
  const windows: AnalysisWindow[] = [];
  for (let time = 0; time < 160; time += 0.5) {
    const section = sections.find(item => time >= item.start && time < item.end)!;
    const kindIndex = ["intro", "verse", "chorus", "outro"].indexOf(section.kind);
    const chroma = Array.from({ length: 12 }, (_, index) => index === kindIndex * 2 ? 1 : 0);
    const isVocal = section.kind === "verse" || section.kind === "chorus";
    windows.push({
      startSeconds: time,
      endSeconds: time + 0.5,
      rmsDbfs: section.kind === "intro" || section.kind === "outro" ? -34 : section.kind === "chorus" ? -10 : -19,
      midBandRatio: isVocal ? 0.32 : 0.04,
      harmonicity: isVocal ? 0.75 : 0.25,
      spectralFlux: time === section.start ? 0.8 : 0.02,
      chroma,
      vocalActivity: isVocal,
    });
  }
  return windows;
}

describe("chronological macro-arrangement segmentation", () => {
  it("returns a compact, ordered song form instead of scattering every novelty phrase into a section", () => {
    const result = segmentArrangement(arrangementWindows(), 160, null);
    expect(result.sections.length).toBe(6);
    expect(result.sections.map(section => section.label)).toEqual([
      "Intro", "Verse 1", "Chorus 1", "Verse 2", "Final Chorus", "Outro",
    ]);
    const expectedStarts = [0, 16, 48, 80, 112, 144];
    result.sections.forEach((section, index) => {
      expect(section.startSeconds).toBeCloseTo(expectedStarts[index]!, 0);
      expect(section.endSeconds).toBeCloseTo(expectedStarts[index + 1] ?? 160, 0);
    });
  });

  it("emits one explicit transition at each section boundary with matching adjacent labels", () => {
    const result = segmentArrangement(arrangementWindows(), 160, null);
    expect(result.transitions).toHaveLength(result.sections.length - 1);
    result.transitions.forEach((transition, index) => {
      expect(transition.timestampSeconds).toBe(result.sections[index + 1]!.startSeconds);
      expect(transition.fromLabel).toBe(result.sections[index]!.label);
      expect(transition.toLabel).toBe(result.sections[index + 1]!.label);
    });
  });
});
