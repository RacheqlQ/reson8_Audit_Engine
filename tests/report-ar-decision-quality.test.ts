import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";
import { buildArrangementGuidanceSummary, buildDays130Plan, buildDays3160Plan, buildDays6190Plan, buildHumanListeningChecks, buildKeyDiagnosticLines, buildNextActionLine, buildPage3ArrangementEvidence, buildSectionArrangementRecommendations, buildSwotSmartLines, buildPlaylistArchetypesLine, buildVocalConfirmationLabel } from "../src/reports/v2/render.js";
import { chartsForSection } from "../src/reports/generate-audit-report.js";

describe("A&R report decision quality", () => {
  it("renders evidence-gap SWOT actions, playlist research and complete 30/60/90 phases without placeholders", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = { ...input.evidence, fixture: false, artist: "Review Artist", title: "Review Track", artistMarketContext: null, artistDevelopmentContext: null };
    input.assessment = {
      strengths: [], risks: [], promotionPlan: { contentIdeas: [], pitchingAngles: [], playlistCategories: [] },
      executionPlan: {}, releaseStrategy: { priorities: [] },
    };

    const swot = buildSwotSmartLines(input).join(" ");
    expect(swot).toMatch(/STRENGTHS: Creative strength is not asserted/i);
    expect(swot).toMatch(/WEAKNESSES: Creative weakness is not inferred/i);
    expect(swot).toMatch(/OPPORTUNITIES: Opportunity is not inferred/i);
    expect(swot).toMatch(/THREATS: Threats are not asserted/i);
    expect(swot).not.toContain("NOT GENERATED");

    const playlistResearch = buildPlaylistArchetypesLine(input);
    expect(playlistResearch).toContain("No playlist category is selected");
    expect(playlistResearch).toContain("source, date, eligibility and route");
    expect(playlistResearch).not.toContain("NOT GENERATED");

    const phases = [buildDays130Plan(input), buildDays3160Plan(input), buildDays6190Plan(input)];
    for (const phase of phases) {
      expect(phase).toMatch(/Owner:/i);
      expect(phase).toMatch(/Deliverables:/i);
      expect(phase).toMatch(/Evidence:/i);
      expect(phase).toMatch(/Success measure:/i);
      expect(phase).toMatch(/Deadline:/i);
      expect(phase).toMatch(/Dependencies:/i);
      expect(phase).toMatch(/Go \/ hold:/i);
    }
  });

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
    expect(blocks[1]?.value).not.toContain("K-pop");
    expect(blocks[0]?.marketVisuals?.some(item => /South Korea/i.test(item.territory) && item.kind === "RESEARCH_COVERAGE")).toBe(true);
    expect(blocks[0]?.marketVisuals?.some(item => /South Korea/i.test(item.territory) && item.kind === "PREDICTED_CULTURAL_FIT")).toBe(false);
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
    const chart = chartsForSection(input, "Promotion and campaign strategy")[0] as any;
    expect(chart.rows[0]).toEqual({ label: "Source-returned genre cue", value: "Pop" });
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
    expect(blocks[1]?.value).toMatch(/submitted recording only|single recording/i);
    expect(blocks[1]?.value).toContain("live capability");
    expect(blocks[1]?.value).toMatch(/deal readiness/i);
    expect(blocks[1]?.value).not.toMatch(/guaranteed|will achieve|breakout probability:\s*\d/i);
  });

  it("keeps album conflicts out of the cover recommendation and removes artist-specific fixture copy", () => {
    const nextStep = buildNextActionLine(philloAuditInput as any);
    const swot = buildSwotSmartLines(philloAuditInput as any).join(" ");
    expect(nextStep).not.toContain("Hole-Hearted");
    expect(swot).not.toContain("Hole-Hearted");
    expect(swot).toContain("NEXT ACTIONS");
    expect(swot).toContain("master/composition ownership");
    expect(swot).not.toMatch(/low-band energy ratio|Apple Music returns .* metadata|source-returned genre cue/i);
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
    expect(plan).toContain("Days 1–30");
    expect(plan).toContain("Complete a human listening review");
    expect(plan).not.toMatch(/user-reviewed ending|confirmed by user listening review/i);
    const day60 = buildDays3160Plan(input);
    const day90 = buildDays6190Plan(input);
    expect(day60).toContain("version-controlled internal pitch pack");
    expect(day90).toContain("dated 90-day decision log");
    expect([plan, day60, day90].join(" ")).not.toContain("NOT GENERATED");
  });

  it("keeps alternative provisional key readings consistent in the listening checklist", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor",
      candidates: [
        { tonic: "B", mode: "minor", score: 0.31 },
        { tonic: "E", mode: "minor", score: 0.30 },
        { tonic: "A", mode: "minor", score: 0.29 },
      ],
    };
    const checks = buildHumanListeningChecks(input).join(" ");
    expect(checks).toContain("alternative candidate readings E minor, A minor");
    expect(checks).not.toContain("single provisional tonal-centre reading");
    expect(checks).toContain("No key is confirmed");
  });

  it("does not let Page 7 publish a section sequence that Page 3 rejected", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "unregistered-machine-only-fixture";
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


  it("retains an explicit full-track arrangement abstention instead of hiding the arrangement section", async () => {
    const { getReportableArrangementSequence } = await import("../src/reports/v2/render.js");
    const fullTrackAbstention = [{
      label: "Section 1", displayLabel: "Section 1", startSeconds: 0, endSeconds: 245,
      provisional: true, abstained: true, confidence: 0.25, status: "ABSTAINED",
      ruleFired: "SECTION_BOUNDARY_EVIDENCE_INSUFFICIENT",
      reason: "No independent transition evidence supported an internal section boundary; the measured full-track interval is retained with its musical role withheld.",
    }];
    expect(getReportableArrangementSequence(fullTrackAbstention)).toHaveLength(1);
    expect(getReportableArrangementSequence([{
      label: "Verse", startSeconds: 0, endSeconds: 42, provisional: true,
    }])).toHaveLength(0);
  });

  it("shows measured arrangement intervals with neutral labels when role classification abstains", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const sections = [
      { label: "Section 1", startSeconds: 0, endSeconds: 34, provisional: true, confidence: 0.42, status: "ABSTAINED", ruleFired: "ENERGY_FIRST_SECTION_CLUSTER", reason: "Measured recurrence and energy boundary; role label abstained." },
      { label: "Section 2", startSeconds: 34, endSeconds: 71, provisional: true, confidence: 0.39, status: "ABSTAINED", ruleFired: "ENERGY_FIRST_SECTION_CLUSTER", reason: "Measured recurrence and energy boundary; role label abstained." },
    ];
    input.vocalAndSectionPageData = { inferredSections: sections, arrangementAnalysis: { sections, transitions: [] } };
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: { inferredSections: sections, arrangementAnalysis: { sections, transitions: [] } },
    };
    const result = buildPage3ArrangementEvidence(input);
    expect(result.sections.map((section: any) => section.label)).toEqual(["Section 1", "Section 2"]);
    expect(buildArrangementGuidanceSummary(input)).toContain("Arrangement sequence: Section 1, Section 2");
  });

  it("does not attach a multiple-window tuning warning to a confirmed song key", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      keyTuningCents: 14,
      tuningEvidenceWindows: 4,
      tonalResolution: { status: "CONFIRMED", tonic: "A", mode: "minor", reasonCodes: [] },
      harmonicFeatures: {
        ...(input.sonicDna.harmonicFeatures ?? {}),
        tonalResolution: { status: "CONFIRMED", tonic: "A", mode: "minor", reasonCodes: [] },
      },
    };
    input.tonalResolution = { status: "CONFIRMED", tonic: "A", mode: "minor", reasonCodes: [] };
    const lines = buildKeyDiagnosticLines(input).join(" ");
    expect(lines).toContain("Confirmed song key: A minor.");
    expect(lines).not.toMatch(/more than one tuning window|single tuning reference is not confirmed/i);
  });

  it("reports a confirmed vocal-detector result as human vocals in mixed-master mode", () => {
    expect(buildVocalConfirmationLabel({
      analysisMode: "MIXED_MASTER_ONLY",
      vocalConfidenceStatus: "CONFIRMED",
    }, true)).toContain("HUMAN VOCALS DETECTED");
  });

  it("does not upgrade mixed-master vocal-band activity alone into confirmed human vocals", () => {
    expect(buildVocalConfirmationLabel({
      analysisMode: "MIXED_MASTER_ONLY",
      vocalConfidenceStatus: "PROVISIONAL",
      vocalActivityStatus: "SIGNAL_ACTIVITY_DETECTED",
      vocalBandEnergyDbfs: -22.4,
    }, true)).toBe("VOCAL-RANGE ACTIVITY DETECTED");
  });

  it("turns the measured section sequence into an explicit editorial arrangement proposal", () => {
    const lines = buildSectionArrangementRecommendations(philloAuditInput as any);
    const proposal = lines.join(" ");
    expect(proposal).toContain("EDITORIAL PROPOSAL");
    expect(proposal).toContain("Final Chorus");
    expect(proposal).toContain("Outro");
    expect(proposal).toContain("audition");
    expect(proposal).toContain("original section order");
    expect(proposal).toContain("Basis: ");
    expect(proposal).not.toMatch(/ENERGY_FIRST_SECTION_ANALYSIS|arrangementAnalysis\.sections|detector confidence/i);
    expect(proposal).not.toMatch(/audio has been rearranged|new audio render/i);
  });
});
