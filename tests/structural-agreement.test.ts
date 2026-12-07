import { describe, expect, it } from "vitest";
import {
  compareDetectorBoundaries,
  interiorBoundaries,
  type DetectorBoundarySet,
} from "../src/audio/structural-agreement.js";

const set = (detectorId: string, times: number[], durationSeconds?: number): DetectorBoundarySet => ({
  detectorId,
  durationSeconds,
  boundaryTimesSeconds: times,
});

describe("detector boundary agreement", () => {
  it("excludes the shared start and end edges", () => {
    expect(interiorBoundaries(set("a", [0, 12.5, 40, 90], 90))).toEqual([12.5, 40]);
  });

  it("reports perfect agreement for identical boundary sets", () => {
    const report = compareDetectorBoundaries(set("a", [0, 10, 20, 30, 60], 60), set("b", [0, 10, 20, 30, 60], 60));
    for (const row of report.tolerances) {
      expect(row.precision).toBe(1);
      expect(row.recall).toBe(1);
      expect(row.f1).toBe(1);
      expect(row.matched).toBe(3);
    }
    expect(report.boundaryErrorSeconds.mean).toBe(0);
    expect(report.reference.boundaryCount).toBe(3);
  });

  it("reports zero agreement for disjoint boundary sets", () => {
    const report = compareDetectorBoundaries(set("a", [10, 20, 30]), set("b", [14, 24, 34]), [1, 2]);
    for (const row of report.tolerances) {
      expect(row.matched).toBe(0);
      expect(row.f1).toBe(0);
    }
    expect(report.boundaryErrorSeconds.mean).toBeNull();
  });

  it("matches a small offset only within a sufficient tolerance", () => {
    const report = compareDetectorBoundaries(set("a", [10, 20]), set("b", [10.5, 20.5]), [0.4, 1]);
    const tight = report.tolerances.find((row) => row.toleranceSeconds === 0.4)!;
    const loose = report.tolerances.find((row) => row.toleranceSeconds === 1)!;
    expect(tight.matched).toBe(0);
    expect(loose.matched).toBe(2);
    expect(loose.precision).toBe(1);
    expect(loose.recall).toBe(1);
    expect(report.boundaryErrorSeconds.mean).toBe(0.5);
    expect(report.boundaryErrorSeconds.median).toBe(0.5);
  });

  it("handles partial overlap with distinct precision and recall", () => {
    // reference 3 boundaries, candidate 2, one of which matches.
    const report = compareDetectorBoundaries(set("a", [10, 20, 30]), set("b", [10.2, 44]), [2]);
    const row = report.tolerances[0]!;
    expect(row.matched).toBe(1);
    expect(row.precision).toBe(0.5);
    expect(row.recall).toBeCloseTo(0.3333, 3);
    expect(row.f1).toBeCloseTo(0.4, 3);
  });

  it("never matches one candidate boundary to two reference boundaries", () => {
    const report = compareDetectorBoundaries(set("a", [10, 10.5]), set("b", [10.2]), [1]);
    expect(report.tolerances[0]!.matched).toBe(1);
    expect(report.tolerances[0]!.precision).toBe(1);
    expect(report.tolerances[0]!.recall).toBe(0.5);
  });

  it("returns zeroes and null errors when a side is empty", () => {
    const report = compareDetectorBoundaries(set("a", [10, 20]), set("b", []), [2]);
    expect(report.tolerances[0]!.precision).toBe(0);
    expect(report.tolerances[0]!.recall).toBe(0);
    expect(report.boundaryErrorSeconds.mean).toBeNull();
    expect(report.candidate.boundaryCount).toBe(0);
  });

  it("labels itself as agreement, not accuracy", () => {
    const report = compareDetectorBoundaries(set("a", [10]), set("b", [10]));
    expect(report.interpretation).toMatch(/not accuracy/i);
    expect(report.schema).toBe("reson8.detector-agreement");
  });

  it("maximizes one-to-one matches instead of greedily consuming the nearest candidate", () => {
    const report = compareDetectorBoundaries(
      set("a", [10,  12]),
      set("b", [8.1, 11]),
      [2],
    );
    const row = report.tolerances[0]!;
    expect(row.matched).toBe(2);
    expect(row.precision).toBe(1);
    expect(row.recall).toBe(1);
  });

});