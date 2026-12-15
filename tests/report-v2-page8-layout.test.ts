import { describe, expect, it } from "vitest";
import { calculatePage8ContourLayout } from "../src/reports/v2/render.js";

describe("Page 8 energy-contour vertical layout", () => {
  it("uses readable baseline spacing for the concise narrative summary", () => {
    for (const lineCount of [1, 2, 3, 4, 5]) {
      const layout = calculatePage8ContourLayout(700, lineCount);
      const finalNarrativeBaseline = layout.summaryY - (lineCount - 1) * layout.summaryLineGap;
      expect(layout.summaryLineGap).toBe(8.2);
      expect(finalNarrativeBaseline - layout.titleY).toBeGreaterThanOrEqual(16);
    }
  });

  it("keeps the chart heading separated from the contour for the bounded summary", () => {
    for (const lineCount of [1, 2, 3, 4, 5]) {
      const layout = calculatePage8ContourLayout(700, lineCount);
      expect(layout.titleY - layout.chartTopY).toBeGreaterThanOrEqual(20);
    }
  });

  it("anchors the contour to the page grid so narrative wrapping cannot push the transition table into the footer", () => {
    const layouts = [1, 2, 3, 4, 5].map(count => calculatePage8ContourLayout(700, count));
    expect(new Set(layouts.map(layout => layout.originY)).size).toBe(1);
    expect(layouts.every(layout => layout.originY === 400)).toBe(true);
  });
});
