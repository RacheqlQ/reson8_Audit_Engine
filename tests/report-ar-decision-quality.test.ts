import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";
import { buildNextActionLine, buildSectionArrangementRecommendations, buildSwotSmartLines } from "../src/reports/v2/render.js";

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
