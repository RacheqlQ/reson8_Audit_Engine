import { describe, expect, it } from "vitest";
import { renumberArrangementSectionLabels } from "../src/audio/arrangement-labels.js";

describe("canonical arrangement occurrence labels", () => {
  it("renumbers stale Verse and Chorus suffixes in chronological order", () => {
    const sections = renumberArrangementSectionLabels([
      { label: "Verse 2", displayLabel: "Verse 7" },
      { label: "Chorus 4", displayLabel: "Chorus 9" },
      { label: "Verse 8", displayLabel: "Verse 12" },
      { label: "Final Chorus", displayLabel: "Final Chorus" },
    ]);
    expect(sections.map(section => section.label)).toEqual([
      "Verse 1", "Chorus 1", "Verse 2", "Final Chorus",
    ]);
    expect(sections.map(section => section.displayLabel)).toEqual(sections.map(section => section.label));
  });

  it("uses a role-bearing display label only when the primary label is generic", () => {
    const sections = renumberArrangementSectionLabels([
      { label: "Section 1", displayLabel: "Verse 6" },
      { label: "Section 2", displayLabel: "Chorus 4" },
      { label: "Section 3", displayLabel: "Verse 9" },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Verse 1", "Chorus 1", "Verse 2"]);
  });

  it("uses a role-bearing display label when the primary label is only Section", () => {
    const sections = renumberArrangementSectionLabels([
      { label: "Section", displayLabel: "Section 2" },
    ]);
    expect(sections[0]?.label).toBe("Section 2");
  });

  it("preserves non-numbered roles and does not treat Final Chorus as a regular chorus", () => {
    const sections = renumberArrangementSectionLabels([
      { label: "Intro" }, { label: "Verse" }, { label: "Pre-Chorus" },
      { label: "Chorus" }, { label: "Bridge" }, { label: "Final Chorus" },
    ]);
    expect(sections.map(section => section.label)).toEqual([
      "Intro", "Verse 1", "Pre-Chorus", "Chorus 1", "Bridge", "Final Chorus",
    ]);
  });
});
