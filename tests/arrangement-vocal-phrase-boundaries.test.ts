import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analyzeEnergyFirstArrangement } from "../src/audio/energy-arrangement-analysis.js";
import type { AnalysisWindow } from "../src/audio/vocal-arrangement-analysis.js";

type SectionSeed = {
  start: number;
  end: number;
  energy: number;
  vocalF0: number;
  signature: number;
  vocal: boolean;
};

const humanNatureShape: SectionSeed[] = [
  { start: 0, end: 21, energy: -27, vocalF0: 0, signature: 0, vocal: false },
  { start: 21, end: 42, energy: -21, vocalF0: 185, signature: 1, vocal: true },
  { start: 42, end: 62, energy: -21, vocalF0: 315, signature: 1, vocal: true },
  { start: 62, end: 83, energy: -12, vocalF0: 265, signature: 2, vocal: true },
  { start: 83, end: 103, energy: -21, vocalF0: 205, signature: 1, vocal: true },
  { start: 103, end: 124, energy: -12, vocalF0: 265, signature: 2, vocal: true },
  { start: 124, end: 165, energy: -18, vocalF0: 230, signature: 3, vocal: true },
  { start: 165, end: 186, energy: -21, vocalF0: 220, signature: 1, vocal: true },
  { start: 186, end: 227, energy: -12, vocalF0: 265, signature: 2, vocal: true },
  { start: 227, end: 246, energy: -24, vocalF0: 0, signature: 4, vocal: false },
];

function syntheticArrangementWindows(): AnalysisWindow[] {
  const windows: AnalysisWindow[] = [];
  for (let letTime = 0; letTime < 246; letTime += 0.25) {
    const time = Number(letTime.toFixed(2));
    const sectionIndex = humanNatureShape.findIndex(section => time >= section.start && time < section.end);
    const section = humanNatureShape[Math.max(0, sectionIndex)]!;
    const within = (time - section.start) / Math.max(0.25, section.end - section.start);
    const energy = section.start === 0
      ? -32 + within * 10
      : section.start === 227
        ? -22 - within * 12
        : section.energy;
    const boundary = humanNatureShape.some(item => Math.abs(time - item.start) < 0.26 && item.start > 0 && item.start !== 42);
    const signature = section.signature;
    windows.push({
      startSeconds: time,
      endSeconds: time + 0.25,
      rmsDbfs: energy,
      lowBandRatio: signature === 2 ? 0.34 : signature === 3 ? 0.2 : 0.12,
      midBandRatio: section.vocal ? 0.62 : 0.08,
      harmonicity: section.vocal ? 0.72 : 0.3,
      spectralFlux: boundary ? 0.95 : 0.015,
      spectralCentroidHz: 900 + signature * 330,
      chroma: Array.from({ length: 12 }, (_, index) => index === signature % 12 ? 1 : 0),
      mfcc: Array.from({ length: 13 }, (_, index) => index === signature % 13 ? 24 : 0),
      spectralContrast: Array.from({ length: 6 }, (_, index) => index === signature % 6 ? 18 : 1),
      vocalActivity: section.vocal,
      f0Hz: section.vocal ? section.vocalF0 : null,
    });
  }
  return windows;
}

describe("audio-led phrase boundary regression", () => {
  it("keeps adjacent verse occurrences distinct when the backing arrangement repeats but vocal phrasing changes", () => {
    const result = analyzeEnergyFirstArrangement(syntheticArrangementWindows(), 246, [], undefined, 92, 0);
    const starts = result.sections.map(section => section.startSeconds);
    expect(starts.some(start => Math.abs(start - 21) <= 1.25)).toBe(true);
    expect(starts.some(start => Math.abs(start - 42) <= 1.25)).toBe(true);
    expect(starts.some(start => Math.abs(start - 62) <= 1.25)).toBe(true);
  });

  it("keeps an extended repeated final chorus as one section when the two phrases are materially continuous", () => {
    const result = analyzeEnergyFirstArrangement(syntheticArrangementWindows(), 246, [], undefined, 92, 0);
    const internalFinalChorusCuts = result.sections
      .map(section => section.startSeconds)
      .filter(start => start > 196 && start < 217);
    expect(internalFinalChorusCuts).toEqual([]);
  });

});

describe("customer-facing sample report copy", () => {
  it("does not expose internal renderer terminology in arrangement guidance", () => {
    const fixtureSource = readFileSync(resolve(process.cwd(), "scripts/fixtures/sample-report-input.mjs"), "utf8");
    expect(fixtureSource).not.toMatch(/renderer fixture guidance/i);
    expect(fixtureSource).toMatch(/Production and arrangement review:/);
  });
});
