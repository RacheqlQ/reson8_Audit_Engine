import { describe, expect, it } from "vitest";
import { buildTransitionCalloutColumns } from "../src/reports/v2/render.js";

describe("complete chronological transition callouts", () => {
  it("retains every ordered transition across the three report columns", () => {
    const transitions = Array.from({ length: 8 }, (_, index) => ({
      id: "T" + (index + 1),
      timestampSeconds: (index + 1) * 16,
      fromLabel: "Section " + (index + 1),
      toLabel: "Section " + (index + 2),
      reason: index % 2 ? "Energy drop" : "Energy rise",
    }));
    const columns = buildTransitionCalloutColumns(transitions);
    expect(columns).toHaveLength(3);
    expect(columns.flat()).toHaveLength(8);
    expect(columns.flat().join(" ")).toContain("T8");
    expect(columns.flat().join(" ")).toContain("Energy drop");
    expect(columns.flat().join(" ")).toContain("Energy rise");
  });

  it("keeps the callouts chronological within each column and does not fabricate missing transitions", () => {
    const transitions = [
      { id: "T1", timestampSeconds: 12, fromLabel: "Intro", toLabel: "Verse 1", reason: "Vocal re-entry" },
      { id: "T2", timestampSeconds: 48, fromLabel: "Verse 1", toLabel: "Chorus 1", reason: "Energy rise" },
      { id: "T3", timestampSeconds: 80, fromLabel: "Chorus 1", toLabel: "Verse 2", reason: "Energy drop" },
    ];
    const columns = buildTransitionCalloutColumns(transitions);
    expect(columns.flat()).toHaveLength(3);
    expect(columns.flat().map(line => line.slice(0, 2))).toEqual(["T1", "T2", "T3"]);
  });
});
