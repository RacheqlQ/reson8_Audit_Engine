import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";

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
    expect(blocks[0]?.label).toContain("ARTIST & REPERTOIRE POSITIONING");
    expect(blocks[0]?.value).toContain("restrained verses");
    expect(blocks[0]?.value).toContain("Pop");
    expect(blocks[1]?.value).not.toContain("South Korea");
    expect(blocks[1]?.value).not.toContain("K-pop");
    expect(blocks[1]?.marketVisuals?.some(item => /South Korea/i.test(item.territory))).toBe(false);
    expect(blocks[3]?.value).toContain("recognisable return point");
    expect(blocks[3]?.value).toContain("established catalogue");
    expect(blocks[3]?.value).toContain("catalogue-wide consistency");
    expect(blocks[3]?.value).not.toContain("TEST MARKET — South Korea");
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
    expect(blocks[0]?.value).toContain("artist story");
    expect(blocks[0]?.value).toContain("single recording");
    expect(blocks[3]?.value).toContain("live capability");
    expect(blocks[3]?.value).toContain("deal readiness");
    expect(blocks[3]?.value).not.toMatch(/guaranteed|will achieve|breakout probability:\s*\d/i);
  });
});
