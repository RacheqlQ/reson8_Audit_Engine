import { describe, expect, it } from "vitest";
import { calculatePage8ContourLayout } from "../src/reports/v2/render.js";

describe("Page 8 energy-contour vertical layout", () => {
  it("keeps at least 16 points between the final narrative baseline and chart heading", () => {
    for (const lineCount of [1, 4, 8, 10, 12, 14]) {
      const layout = calculatePage8ContourLayout(700, lineCount);
      const finalNarrativeBaseline = layout.summaryY - (lineCount - 1) * layout.summaryLineGap;
      expect(finalNarrativeBaseline - layout.titleY).toBeGreaterThanOrEqual(16);
    }
  });

  it("keeps the chart heading clear of the projected contour across wrapped narrative lengths", () => {
    for (const lineCount of [1, 4, 8, 10, 12, 14]) {
      const layout = calculatePage8ContourLayout(700, lineCount);
      expect(layout.titleY - layout.chartTopY).toBeGreaterThanOrEqual(20);
    }
  });

  it("anchors the contour to the page grid so long copy cannot push the transition table into the footer", () => {
    const layouts = [1, 4, 8, 10, 12, 14].map(count => calculatePage8ContourLayout(700, count));
    expect(new Set(layouts.map(layout => layout.originY)).size).toBe(1);
    expect(layouts.every(layout => layout.originY === 400)).toBe(true);
  });
});
