import { describe, expect, it } from "vitest";
import { calculatePage8ContourLayout } from "../src/reports/v2/render.js";

describe("Page 8 energy-contour vertical layout", () => {
  it("keeps a readable gap between the final narrative line and the chart heading", () => {
    const layout = calculatePage8ContourLayout(700, 10);
    const finalNarrativeBaseline = layout.summaryY - 9 * 9;
    expect(finalNarrativeBaseline - layout.titleY).toBeGreaterThanOrEqual(24);
  });

  it("keeps the chart surface clearly below its heading even when the explanation wraps to more lines", () => {
    for (const lineCount of [8, 10, 12, 14]) {
      const layout = calculatePage8ContourLayout(700, lineCount);
      expect(layout.titleY - layout.chartTopY).toBeGreaterThanOrEqual(40);
    }
  });
});
