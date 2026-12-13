import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";
import { buildArrangementGuidanceSummary, buildDays130Plan, buildHumanListeningChecks, buildNextActionLine, buildPage3ArrangementEvidence, buildSectionArrangementRecommendations, buildSwotSmartLines } from "../src/reports/v2/render.js";
import { chartsForSection } from "../src/reports/generate-audit-report.js";

describe("A&R report decision quality", () => {
  it("lets the source-returned recording genre override a conflicting unverified sonic genre context", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = {
      ...input.evidence,
      fixture: false,
      artist: "Michael Jackson",
      title: "Human Nature",
      genre: "Pop",
      artistDevelopmentContext: {
        careerStage: "established catalogue",
        artistGoals: ["preserve catalogue value", "reach new listeners"],
        repertoire: ["pop recordings with distinct melodic and arrangement identities"],
        teamContext: "artist and label catalogue team",
      },
    };
    input.sonicDna = {
      ...input.sonicDna,
      genreContext: ["K-pop"],
      language: "English",
      languages: ["English"],
    };
    input.assessment = {
      ...input.assessment,
      creativeIdentity: "A polished pop recording whose restrained verses contrast with a broad, melodic chorus.",
      strengths: ["The recurring chorus gives the recording a clear melodic centre and a recognisable return point."],
      risks: ["The available report contains only one recording, so catalogue-wide consistency cannot be assessed."],
      aAndRPositioning: {
        primaryLane: "Pop",
        adjacentLanes: ["R&B"],
        rationale: "Use the source-returned Pop recording cue as the starting point; test adjacent repertoire comparisons only through catalogue listening.",
      },
    };

    const blocks = buildPredictiveOutlookBlocks(input);
    expect(blocks.map(block => block.label)).toEqual(["REGIONAL MARKET MAP", "A&R RECOMMENDATIONS"]);
    expect(blocks[1]?.value).toContain("restrained verses");
    expect(blocks[1]?.value).toContain("Pop");
    expect(blocks[0]?.value).not.toContain("South Korea");
    expect(blocks[1]?.value).not.toContain("K-pop");
    expect(blocks[0]?.marketVisuals?.some(item => /South Korea/i.test(item.territory))).toBe(false);
    expect(blocks[1]?.value).toContain("recognisable return point");
    expect(blocks[1]?.value).toContain("established catalogue");
    expect(blocks[1]?.value).toContain("catalogue-wide consistency");
    expect(blocks[1]?.value).not.toContain("TEST MARKET — South Korea");
  });

  it("keeps the source-returned Pop genre ahead of a conflicting K-pop primary lane in the repertoire chart", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = {
      ...input.evidence,
      fixture: false,
      catalogMetadata: { primaryGenreName: "Pop" },
      fieldProvenance: { ...(input.evidence.fieldProvenance ?? {}), genre: "apple_music" },
    };
    input.assessment = {
      ...input.assessment,
      aAndRPositioning: { primaryLane: "K-pop", adjacentLanes: ["K-pop", "R&B"] },
    };
    const chart = chartsForSection(input, "Lane constellation")[0] as any;
    expect(chart.rows[0]).toEqual({ label: "Primary research lane", value: "Pop" });
    expect(chart.rows.some((row: any) => row.value === "K-pop")).toBe(false);
    expect(chart.rows.some((row: any) => row.value === "R&B")).toBe(true);
  });

  it("states the limits of a single-track review instead of inventing artist career or deal readiness", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = { ...input.evidence, fixture: false, genre: "Pop" };
    input.assessment = {
      ...input.assessment,
      creativeIdentity: "",
      strengths: [],
      risks: [],
      aAndRPositioning: {},
    };

    const blocks = buildPredictiveOutlookBlocks(input);
    expect(blocks[1]?.value).toContain("artist story");
    expect(blocks[1]?.value).toContain("single recording");
    expect(blocks[1]?.value).toContain("live capability");
    expect(blocks[1]?.value).toContain("deal readiness");
    expect(blocks[1]?.value).not.toMatch(/guaranteed|will achieve|breakout probability:\s*\d/i);
  });

  it("keeps album conflicts out of the cover recommendation and removes artist-specific fixture copy", () => {
    const nextStep = buildNextActionLine(philloAuditInput as any);
    const swot = buildSwotSmartLines(philloAuditInput as any).join(" ");
    expect(nextStep).not.toContain("Hole-Hearted");
    expect(swot).not.toContain("Hole-Hearted");
    expect(swot).toContain("NEXT ACTIONS");
    expect(swot).toContain("master/composition ownership");
  });




  it("does not diagnose frequency masking or prescribe EQ without a listening confirmation", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment = {
      ...input.assessment,
      listeningChecks: ["Listen for any frequency masking around 1-2 kHz and apply gentle EQ to separate competing elements, ensuring the mix is not overly mid-range heavy."],
    };
    const checks = buildHumanListeningChecks(input).join(" ");
    expect(checks).toContain("If masking is confirmed by listening");
    expect(checks).toContain("do not establish a masking defect");
    expect(checks).not.toMatch(/apply gentle EQ to separate competing elements/i);
  });

  it("does not claim a user-reviewed ending when this audit has no qualifying review evidence", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = { ...input.evidence, fixture: false, humanListeningReview: undefined };
    input.vocalAndSectionPageData = { inferredSections: [], arrangementAnalysis: { sections: [], transitions: [] } };
    input.sonicDna = {
      ...input.sonicDna,
      vocalFeatures: {},
      vocalArrangementAnalysis: { inferredSections: [], arrangementAnalysis: { sections: [], transitions: [] } },
    };
    const plan = buildDays130Plan(input);
    expect(plan).toContain("no user review of the Final Chorus");
    expect(plan).not.toContain("is already a user listening review");
  });

  it("does not let Page 7 publish a section sequence that Page 3 rejected", () => {
    const input = structuredClone(philloAuditInput) as any;
    const oneCandidate = [{ label: "Verse", startSeconds: 0, endSeconds: 42, provisional: true }];
    input.vocalAndSectionPageData = { inferredSections: oneCandidate, arrangementAnalysis: { sections: [], transitions: [] } };
    input.sonicDna = {
      ...input.sonicDna,
      vocalFeatures: {},
      vocalArrangementAnalysis: { inferredSections: [], arrangementAnalysis: { sections: [], transitions: [] } },
    };
    expect(buildPage3ArrangementEvidence(input).sections).toHaveLength(0);
    expect(buildArrangementGuidanceSummary(input)).toContain("no stable section sequence");
    expect(buildArrangementGuidanceSummary(input)).not.toContain("Arrangement sequence: Verse");
  });

  it("turns the measured section sequence into an explicit editorial arrangement proposal", () => {
    const lines = buildSectionArrangementRecommendations(philloAuditInput as any);
    const proposal = lines.join(" ");
    expect(proposal).toContain("EDITORIAL PROPOSAL");
    expect(proposal).toContain("Final Chorus");
    expect(proposal).toContain("Outro");
    expect(proposal).toContain("audition");
    expect(proposal).toContain("original section order");
    expect(proposal).not.toMatch(/audio has been rearranged|new audio render/i);
  });
});
