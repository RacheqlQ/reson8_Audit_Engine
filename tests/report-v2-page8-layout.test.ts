import { describe, expect, it } from "vitest";
import { calculatePage8ContourLayout, calculatePage8TransitionTableLayout } from "../src/reports/v2/render.js";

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
      expect(layout.titleY - layout.chartTopY).toBeGreaterThanOrEqual(14);
      expect(layout.titleY - layout.chartTopY).toBeLessThanOrEqual(18);
    }
  });

  it("allocates readable spacing and type to the transition table", () => {
    const layout = calculatePage8TransitionTableLayout(300, 10);
    expect(layout.fontSize).toBeGreaterThanOrEqual(7);
    expect(layout.rowGap).toBeGreaterThanOrEqual(14);
    expect(layout.footerY).toBeLessThan(layout.rowStart - 9 * 14 - 8);
  });

  it("keeps the contour close to its heading while adapting to the longest supported summary", () => {
    const layouts = [1, 2, 3, 4, 5].map(count => calculatePage8ContourLayout(700, count));
    expect(layouts[0]?.originY).toBe(480);
    expect(layouts[4]?.originY).toBeCloseTo(447.2, 5);
    expect(layouts.every(layout => layout.titleY - layout.chartTopY >= 14 && layout.titleY - layout.chartTopY <= 18)).toBe(true);
  });
});
