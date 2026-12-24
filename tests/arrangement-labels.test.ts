import { describe, expect, it } from "vitest";
import { renumberArrangementSectionLabels, separateUnreviewedArrangementRoles } from "../src/audio/arrangement-labels.js";

describe("canonical arrangement occurrence labels", () => {
  it("renumbers stale Verse suffixes in chronological order", () => {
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


  it("keeps machine role hypotheses separate from canonical boundary labels", () => {
    const sections = separateUnreviewedArrangementRoles([
      { label: "Intro", displayLabel: "Intro", role: "Intro", status: "PROVISIONAL", confidence: 0.86 },
      { label: "Section 2", displayLabel: "Chorus 4", role: "Chorus 4", status: "PROVISIONAL", confidence: 0.79 },
      { label: "Bridge", displayLabel: "Bridge", role: "Bridge", status: "ABSTAINED", abstained: true },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(sections.map(section => section.displayLabel)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Intro", "Chorus 4", "Bridge"]);
    expect(sections.map(section => section.role)).toEqual(["Unclassified", "Unclassified", "Unclassified"]);
    expect(sections.every(section => section.roleStatus === "UNASSIGNED")).toBe(true);
  });

  it("does not promote numbered neutral boundaries into role hypotheses", () => {
    const sections = separateUnreviewedArrangementRoles([
      { label: "Section 4", displayLabel: "Section 4", role: "Unclassified", status: "PROVISIONAL" },
      { label: "Section 8", displayLabel: "Section 8", role: "Unclassified", status: "ABSTAINED" },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 4", "Section 8"]);
    expect(sections.map(section => section.displayLabel)).toEqual(["Section 4", "Section 8"]);
    expect(sections.map(section => section.candidateRole)).toEqual([undefined, undefined]);
    expect(sections.every(section => section.roleStatus === "UNASSIGNED")).toBe(true);
  });

  it("preserves only a user-reviewed role carrying audit provenance", () => {
    const sections = separateUnreviewedArrangementRoles([
      { label: "Verse 1", displayLabel: "Verse 1", role: "Verse 1", status: "PROVISIONAL" },
      { label: "Final Chorus", displayLabel: "Final Chorus", role: "Final Chorus", status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "audit-123" },
      { label: "Outro", displayLabel: "Outro", role: "Outro", status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW" },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Final Chorus", "Section 3"]);
    expect(sections[1]?.roleStatus).toBe("HUMAN_REVIEWED");
    expect(sections[2]?.role).toBe("Unclassified");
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
