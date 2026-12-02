import { describe, expect, it } from "vitest";
import { buildProposedArrangement, buildVocalTimelineEnergyPoints, getArrangementSectionColor } from "../src/reports/v2/render.js";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";

describe("Sonic Journey Timeline semantics", () => {
  it("uses timestamped measured RMS samples from vocal analysis for the timeline waveform", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      energyOverTime: [
        { timeSeconds: 0.05, value: -31.2 },
        { timeSeconds: 0.15, value: -22.4 },
        { timeSeconds: 0.25, value: -28.1 },
      ],
    };
    expect(buildVocalTimelineEnergyPoints(input)).toEqual([
      { time: 0.05, value: -31.2 },
      { time: 0.15, value: -22.4 },
      { time: 0.25, value: -28.1 },
    ]);
  });

  it("does not fabricate waveform points when no timestamped energy samples exist", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = { ...input.vocalAndSectionPageData, energyOverTime: [] };
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if(input.sonicDna.vocalArrangementAnalysis)delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
    if(input.sonicDna.vocalFeatures)delete input.sonicDna.vocalFeatures.energyOverTime;
    expect(buildVocalTimelineEnergyPoints(input)).toEqual([]);
  });

  it("uses stable novice-friendly colors for the main arrangement roles", () => {
    expect(getArrangementSectionColor("Intro")).toBe("blue");
    expect(getArrangementSectionColor("Verse 1")).toBe("purple");
    expect(getArrangementSectionColor("Chorus")).toBe("amber");
    expect(getArrangementSectionColor("Bridge")).toBe("cyan");
    expect(getArrangementSectionColor("Outro")).toBe("magenta");
    expect(getArrangementSectionColor("Verse 2")).toBe(getArrangementSectionColor("Verse 1"));
    expect(getArrangementSectionColor("Chorus 2")).toBe(getArrangementSectionColor("Chorus"));
  });

  it("maps only the detected section sequence into the proposed emotional arc", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 8, provisional: true },
        { index: 2, label: "Verse 1", startSeconds: 8, endSeconds: 24, provisional: true },
        { index: 3, label: "Chorus", startSeconds: 24, endSeconds: 40, provisional: true },
        { index: 4, label: "Outro", startSeconds: 40, endSeconds: 48, provisional: true },
      ],
      vocalActivityIntervals: [{ startSeconds: 8, endSeconds: 24 }],
    };
    input.sonicDna = { ...input.sonicDna, durationSeconds: 48, energyOverTime: [
      { timeSeconds: 0, value: -30 }, { timeSeconds: 12, value: -22 },
      { timeSeconds: 30, value: -10 }, { timeSeconds: 44, value: -28 },
    ] };
    const result = buildProposedArrangement(input);
    expect(result.segments.map(segment => segment.label)).toEqual(["Intro", "Verse 1", "Chorus", "Outro"]);
    expect(result.segments.map(segment => [segment.startSeconds, segment.endSeconds])).toEqual([
      [0, 8], [8, 24], [24, 40], [40, 48],
    ]);
    expect(result.segments[0]!.color).toBe("blue");
    expect(result.segments[2]!.color).toBe("amber");
    expect(result.segments[3]!.color).toBe("magenta");
  });

  it("does not invent a genre-template section sequence when section evidence is absent", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = { inferredSections: [], vocalActivityIntervals: [] };
    const result = buildProposedArrangement(input);
    expect(result.segments).toEqual([]);
    expect(result.summary).toMatch(/section timeline|section labels|section sequence/i);
  });
});
