import { metadataFieldStatus } from "../src/reports/generate-audit-report.js";
import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { getReportableArrangementSequence, completeCardCopy, readerFacingCopy, buildCoverKeyLabel, buildCoverTempoLabel, buildRecordingOverviewKeyLabel, buildVocalCadenceSummaryLine, distributeTimelineLabelCenters, formatSnapshotTime, formatArrangementTimelineTime, formatVocalActivityInterval, snapshotPage3ChartNotesLayout, snapshotPage3StatusBadgeLayout, snapshotPage3VocalMetricLayout, calculatePage3GuideRowHeight, formatTempoDisplayLabel, metricBlock, normalizeArrangementSections, getArrangementIdentityColor, buildArrangementSectionStatusLabel, normalizeCircleNote, normalizePdfText, normalizePublicPdfText, normalizeTransitions, normalizeVocalPhrases, staggerTransitionMarkerRows } from "../src/reports/v2/render.js";
import { adaptReportV2 } from "../src/reports/v2/adapters.js";
import { WORLD_COUNTRY_OUTLINES } from "../src/reports/v2/world-map-data.js";
import { buildPredictiveOutlookBlocks } from "../src/reports/v2/predictive-outlook.js";
import { calculateSwotPageLayout } from "../src/reports/v2/render.js";
import { buildPositioningLines, buildCommercialStrategyLines, buildNextActionLine, buildReleaseFramingLine, buildCoverReleaseDateLabel, buildIdentityReconciliationRows, generateAuditReportV2, buildVocalConfirmationLabel, buildTransitionEnergyContinuityLine, buildAandRCreativeLines, buildMarketStrategyAnswerLines, buildArrangementGuidanceSummary, buildPage3ArrangementEvidence, buildPage3GuideLabelContent, buildSectionArrangementRecommendations, buildSwotSmartLines, buildSwotSmartSections, filterReleasePrioritiesForLifecycle, buildDays3160Plan, getTransitionContinuitySummaryIds, buildVocalActivityCoveragePct, isPostReleaseCampaignReady, buildMusicBrainzLookupNote, buildDiscoveryContextLine, buildRegionalFitHypothesisLine, buildReportSectionTitles } from "../src/reports/v2/render.js";
import * as reportV2Render from "../src/reports/v2/render.js";


const testCueEvidence = {
  cueContributions: { stem: 0, f0: 0.8, formant: 0.75, syllabic: 0.65, consonant: 0.2, stereo: 0.7, instrumentCounterEvidence: 0.1 },
  ruleFired: "TEST_VITERBI_TWO_CUE_FAMILIES",
};
const testSectionEvidence = {
  ruleFired: "TEST_SECTION_RULE", confidence: 0.7, status: "PROVISIONAL",
  reason: "Synthetic test fixture evidence.", clusterId: null, similarityScore: null,
};
const testTransitionEvidence = {
  ruleFired: "TEST_TRANSITION_RULE", evidenceRef: "test:transition", confidence: 0.7, status: "PROVISIONAL",
};
describe("human listening review report time ranges", () => {
  it("prints the full start-to-end range for ranged annotations while preserving point timestamps", () => {
    const lines = reportV2Render.buildHumanListeningReviewLines({
      evidence: { humanListeningReview: { decisions: [
        { timeSeconds: 18, startSeconds: 18, endSeconds: 42.5, category: "instrumentation", decision: "correct", correctedLabel: "muted guitar" },
        { timeSeconds: 64, category: "vocal", decision: "confirm" },
      ] } },
    } as any);
    expect(lines[0]).toContain("00:18–00:42 - instrumentation");
    expect(lines[1]).toContain("01:04 - vocal");
  });
});

describe("reviewer-facing SWOT page geometry", () => {
  it("keeps four distinct SWOT cards and a separate next-actions panel with clear gutters", () => {
    const layout = calculateSwotPageLayout([108, 116, 96, 104]);
    expect(layout.cards).toHaveLength(4);
    expect(layout.cards[0].x).not.toBe(layout.cards[1].x);
    expect(layout.cards[0].y + layout.cards[0].height).toBe(layout.cards[1].y + layout.cards[1].height);
    expect(layout.cards[2].y + layout.cards[2].height).toBe(layout.cards[3].y + layout.cards[3].height);
    const firstRowBottom = Math.min(layout.cards[0].y, layout.cards[1].y);
    const secondRowTop = Math.max(layout.cards[2].y + layout.cards[2].height, layout.cards[3].y + layout.cards[3].height);
    const secondRowBottom = Math.min(layout.cards[2].y, layout.cards[3].y);
    expect(secondRowTop).toBeLessThan(firstRowBottom);
    expect(layout.fits).toBe(true);
    expect(firstRowBottom - secondRowTop).toBeGreaterThanOrEqual(16);
    expect(secondRowBottom - layout.actions.y - layout.actions.height).toBeGreaterThanOrEqual(14);
  });

  it("fits long evidence-backed findings without reserving space for a redundant count graph", () => {
    const layout = calculateSwotPageLayout([240, 240, 240, 240]);
    expect(layout.fits).toBe(true);
    expect(layout.actions.y).toBeGreaterThanOrEqual(76);
  });
});

describe("complete reviewer-facing SWOT content", () => {
  it("keeps all four categories separate and preserves the full supported finding copy", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const strength = "Distinctive rhythmic phrasing gives the recording a clear musical identity and a repeatable editorial discussion point. ".repeat(2);
    const weakness = "The chorus does not yet create a clear lift from the preceding verse; compare its melodic and rhythmic arrival with the approved master. ".repeat(2);
    const businessRisk = "The release package still requires a source-led review of rights, credits and version identity before partner delivery. ".repeat(2);
    input.assessment = { ...input.assessment, confidence: 0.8, strengths: [strength], risks: [weakness, businessRisk] };
    const sections = buildSwotSmartSections(input);
    expect(sections.map(section => section.label)).toEqual(["STRENGTHS", "WEAKNESSES", "OPPORTUNITIES", "THREATS"]);
    expect(sections[0].items[0]).toContain(strength.trim());
    expect(sections[1].items.join(" ")).toContain(weakness.trim());
    expect(sections[1].items.join(" ")).not.toMatch(/rights, credits and version identity/i);
    expect(sections[3].items.join(" ")).toContain(businessRisk.trim());
    expect(sections[0].items.length).toBeGreaterThan(0);
    expect(sections[1].items.length).toBeGreaterThan(0);
     expect(sections[2].items).toEqual([]);
     expect(sections[2].disclosure).toMatch(/Action:|not established|not available|human review|evidence/i);
     expect(sections[3].items.length).toBeGreaterThan(0);
     expect(buildSwotSmartLines(input)[2]).toMatch(/Action:/i);
     expect(buildSwotSmartLines(input)[3]).toMatch(/THREATS:.*release package.*rights, credits and version identity/i);
     expect(buildSwotSmartLines(input).join(" ")).not.toContain("NOT GENERATED");
  });
});

describe("vocal-band energy disclosure",()=>{
 it("reports no dedicated energy measurement as not determined without substituting activity coverage",()=>{
  const input={sonicDna:{vocalBandActivityCoveragePct:78.4,vocalArrangementAnalysis:{vocalActivityCoveragePct:78.4,vocalBandEnergyDbfs:-23.5}}} as any;
  expect(reportV2Render.buildVocalBandEnergyDisclosure(input)).toBe("Not determined — no dedicated vocal-band energy measurement is available.");
 });
 it("prints a supplied finite dBFS measurement and ignores non-finite values",()=>{
  expect(reportV2Render.buildVocalBandEnergyDisclosure({sonicDna:{vocalBandEnergyDbfs:-23.46}} as any)).toBe("-23.5 dBFS");
  expect(reportV2Render.buildVocalBandEnergyDisclosure({sonicDna:{vocalBandEnergyDbfs:Number.NaN}} as any)).toContain("Not determined");
 });
});
describe("human-vocal report confirmation provenance", () => {
  it("only labels human vocals confirmed when the persisted analysis explicitly confirms a stem-assisted result", () => {
    expect(buildVocalConfirmationLabel({
      analysisMode: "STEM_ASSISTED",
      vocalConfidenceStatus: "CONFIRMED",
    }, true)).toBe("HUMAN VOCALS DETECTED · SIGNAL CONFIRMED");
  });

  it("does not promote mixed-master cue activity to confirmed human vocals", () => {
    expect(buildVocalConfirmationLabel({
      analysisMode: "MIXED_MASTER_ONLY",
      vocalConfidenceStatus: "PROVISIONAL",
    }, true)).toBe("VOCAL-RANGE ACTIVITY DETECTED");
  });

  it("does not report vocal confirmation when no master audio was supplied", () => {
    expect(buildVocalConfirmationLabel({
      analysisMode: "STEM_ASSISTED",
      vocalConfidenceStatus: "CONFIRMED",
    }, false)).toBe("NO MASTER AUDIO");
  });
});

describe("executive cover decision brief",()=>{
 it("surfaces the verdict, creative opportunity, strongest evidence, priority risk, readiness and evidence status",()=>{
  const input=structuredClone(fullAudioFixture) as any;
  input.assessment={
   ...input.assessment,
   confidence:0.84,
   creativeIdentity:"A restrained opening creates contrast for the refrain and gives the recording a clear emotional entry point.",
   strengths:["The refrain has a memorable melodic contour supported by a distinctive rhythmic phrase."],
   risks:["The chorus does not yet create a clear lift from the preceding verse; compare the arrival against the approved master."]
  };
  const brief=reportV2Render.buildExecutiveCoverBrief(input,adaptReportV2(input));
  expect(brief).toContain("Executive verdict: PROPOSED");
  expect(brief).toContain("Primary creative opportunity:");
  expect(brief).toContain("Strongest evidence-backed strength:");
  expect(brief).toContain("Priority creative or delivery risk:");
  expect(brief).toContain("Release readiness:");
  expect(brief).toContain("Assessment status: proposed; evidence-led");
  expect(brief).toContain("Evidence:");
  expect(brief).toContain("no audience or commercial outcomes inferred");
  expect(brief.length).toBeLessThanOrEqual(520);
 });
 it("replaces evidence-gap placeholders with an explicit non-claim and excludes tonal references from the risk slot",()=>{
  const input=structuredClone(philloAuditInput) as any;
  input.assessment.strengths=["Not established from current evidence; complete a human listening review."];
  input.assessment.risks=["Human-reviewed song key: D major. The signal-only estimator remains provisional."];
  const brief=reportV2Render.buildExecutiveCoverBrief(input,adaptReportV2(input));
  expect(reportV2Render.buildStrengthRiskSummary(input).strengths).toEqual([]);
  expect(reportV2Render.buildStrengthRiskSummary(input).risks).toEqual([]);
  expect(brief).toContain("Strongest evidence-backed strength: Not established; complete a human listening review.");
  expect(brief).not.toContain("Human-reviewed song key");
 });
 it("withholds track-specific cover claims when assessment confidence is zero",()=>{
  const input=structuredClone(ambiguousAudioFixture) as any;
  input.assessment.confidence=0;
  input.assessment.creativeIdentity="Unsupported synthetic creative claim.";
  input.assessment.strengths=["Unsupported synthetic strength claim that must not be promoted."];
  const brief=reportV2Render.buildExecutiveCoverBrief(input,adaptReportV2(input));
  expect(brief).toContain("track-specific conclusions are withheld");
  expect(brief).not.toContain("Unsupported synthetic");
  expect(brief).toContain("Assessment status: evidence-limited");
 });
});

describe("cover and identity reconciliation consistency", () => {
  it("states plainly when album and release date need independent source review", () => {
    const input = {
      evidence: {
        artist: "Michael Jackson",
        title: "Human Nature",
        album: "Thriller",
        releaseDate: "1982-11-30",
        reconciliation: {
          conflicts: [{ field: "album", values: ["Thriller", "Thriller - Special Edition"] }],
        },
      },
      sonicDna: {},
    } as any;
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).toContain("Album and release date are pending independent source review.");
    expect(summary).not.toContain("from Thriller");
    expect(summary).not.toContain("1982-11-30");
  });

  it("does not print an unconfirmed release date on Page 1 when Page 2 marks it unconfirmed", () => {
    const input = { evidence: { artist: "Artist", title: "Track", releaseDate: "1982-11-30" }, sonicDna: {} } as any;
    expect(buildIdentityReconciliationRows(input).find(row => row.field === "Release date")?.status).toBe("Unconfirmed");
    expect(buildCoverReleaseDateLabel(input)).toBe("Release date pending");
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).not.toMatch(/verified|unverified|reconcil/i);
    expect(summary).not.toContain("release-date release details");
  });

  it("does not promote an unconfirmed album or identifiers into Page 1 catalogue claims", () => {
    const input = {
      evidence: {
        artist: "Michael Jackson",
        title: "Human Nature",
        album: "Thriller",
        releaseDate: "1982-11-30",
        isrc: "USSM19902992",
        upc: "074643811228",
        label: "Epic"
      },
      sonicDna: {}
    } as any;
    const rows = buildIdentityReconciliationRows(input);
    expect(rows.find(row => row.field === "Album")?.status).toBe("Unconfirmed");
    expect(rows.find(row => row.field === "Recording code")?.status).toBe("Unconfirmed");
    expect(rows.find(row => row.field === "Release code")?.status).toBe("Unconfirmed");
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).not.toMatch(/verified|unverified|reconcil/i);
    expect(summary).not.toMatch(/verified|unverified|reconcil/i);
    expect(summary).not.toContain("from Thriller");
    expect(summary).not.toContain("1982-11-30");
    expect(summary).not.toContain("USSM19902992");
    expect(summary).not.toContain("074643811228");
  });

  it("prints a release date on the cover only when the reconciled verdict is determined", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "1982-11-30";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    expect(buildCoverReleaseDateLabel(input)).toBe("Release date pending");
  });
});

describe("Page 3 arrangement evidence gate", () => {
  it("retains neutral measured intervals when every musical role is abstained", () => {
    const sections = [
      { label: "Section 1", startSeconds: 0, endSeconds: 8, confidence: 0.25, status: "ABSTAINED", abstained: true, provisional: true },
      { label: "Section 2", startSeconds: 8, endSeconds: 16, confidence: 0.25, status: "ABSTAINED", abstained: true, provisional: true },
      { label: "Section 3", startSeconds: 16, endSeconds: 24, confidence: 0.25, status: "ABSTAINED", abstained: true, provisional: true },
    ];
    expect(getReportableArrangementSequence(sections).map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
  });

  it("retains a complete sequence when every musical role clears the reporting gate", () => {
    const sections = [
      { label: "Intro", startSeconds: 0, endSeconds: 8, confidence: 0.72, status: "PROVISIONAL", provisional: true },
      { label: "Verse 1", startSeconds: 8, endSeconds: 16, confidence: 0.68, status: "PROVISIONAL", provisional: true },
      { label: "Chorus 1", startSeconds: 16, endSeconds: 24, confidence: 0.75, status: "PROVISIONAL", provisional: true },
    ];
    const reportable=getReportableArrangementSequence(sections);
    expect(reportable.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(reportable.map(section => section.candidateRole)).toEqual(["Intro", "Verse 1", "Chorus 1"]);
  });
});

describe("unclassified arrangement colour semantics", () => {
  it("uses a neutral colour for unclassified sections instead of implying conventional song roles", () => {
    expect(getArrangementIdentityColor("Section 1", 0)).toBe("muted");
    expect(getArrangementIdentityColor("Section 2", 1)).toBe("muted");
    expect(getArrangementIdentityColor("Section 3", 2)).toBe("muted");
  });

  it("retains role-specific colours for explicitly classified sections", () => {
    expect(getArrangementIdentityColor("Intro", 0)).toBe("intro");
    expect(getArrangementIdentityColor("Chorus 1", 1)).toBe("chorus");
    expect(getArrangementIdentityColor("Outro", 2)).toBe("outro");
  });
});

describe("Page 3 adaptive section-guide density", () => {
  it("uses the available guide lane for sparse arrangements without compressing dense ones", () => {
    expect(calculatePage3GuideRowHeight(9)).toBe(30);
    expect(calculatePage3GuideRowHeight(22)).toBeCloseTo(200 / 11, 5);
    expect(calculatePage3GuideRowHeight(0)).toBe(20);
  });
});

describe("Page 3 timestamp and transition ledger formatting", () => {
  it("separates Page 3 chart notes from the vocal legend and from each other", () => {
    const layout = snapshotPage3ChartNotesLayout(300);
    expect(layout.headingY).toBeLessThan(300 - 8);
    expect(layout.firstNoteY).toBeLessThan(layout.headingY - 5);
    expect(layout.secondNoteY).toBeLessThan(layout.firstNoteY - 5);
  });

  it("keeps the full vocal-status label inside its badge at the rendered font size", () => {
    const layout = snapshotPage3StatusBadgeLayout(24, 180, 5.8);
    expect(layout.fontSize).toBe(5.8);
    expect(layout.badgeWidth).toBeGreaterThanOrEqual(layout.textWidth + 10);
    expect(layout.badgeWidth).toBeLessThanOrEqual(180);
  });

  it("fits the vocal metric line within the chart bounds at its actual font size", () => {
    const layout = snapshotPage3VocalMetricLayout(80, 600, 900, 5.1);
    expect(layout.x).toBeGreaterThanOrEqual(188);
    expect(layout.x + layout.width).toBeLessThanOrEqual(900);
    expect(layout.fontSize).toBeLessThanOrEqual(5.1);
  });

  it("keeps Page 3 chart notes clear of the register label and scale", () => {
    const geometry = reportV2Render.snapshotPage3LayoutContract();
    const guideY = geometry.vocalTop - 124;
    const guideRows = 11;
    const guideRowHeight = Math.min(20, 200 / guideRows);
    const vocalY = guideY - 33 - guideRows * guideRowHeight;
    const legendY = vocalY - 7 - 26;
    const layout = snapshotPage3ChartNotesLayout(legendY, geometry.vocalBottom);
    expect(layout.secondNoteY - layout.registerBarY).toBeGreaterThanOrEqual(14);
  });

  it("formats every timeline timestamp as mm:ss", () => {
    expect(formatSnapshotTime(2)).toBe("0:02");
    expect(formatSnapshotTime(62)).toBe("1:02");
    expect(formatSnapshotTime(122.9)).toBe("2:02");
  });

  it("replaces numeric-only upstream labels with neutral provisional section names", () => {
    expect(normalizeArrangementSections([
      { label: "2", startSeconds: 0, endSeconds: 8, ...testSectionEvidence },
      { label: "3", startSeconds: 8, endSeconds: 16, ...testSectionEvidence },
      { label: "Verse 1", startSeconds: 16, endSeconds: 32, ...testSectionEvidence },
    ]).map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
  });

  it("never restores a low-confidence song-form label from a stale displayLabel", () => {
    const sections = normalizeArrangementSections([
      { label: "Chorus", displayLabel: "Chorus", startSeconds: 0, endSeconds: 16,
        ...testSectionEvidence, confidence: 0.42, status: "ABSTAINED", abstained: true },
      { label: "Verse", displayLabel: "Verse", startSeconds: 16, endSeconds: 32,
        ...testSectionEvidence, confidence: 0.41, status: "ABSTAINED", abstained: true },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2"]);
  });

  it("numbers repeated chorus occurrences separately instead of merging them", () => {
    const sections = normalizeArrangementSections([
      { label: "Verse", startSeconds: 0, endSeconds: 16, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 16, endSeconds: 32, repeat_group: "chorus", repeat_index: 1, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 32, endSeconds: 48, repeat_group: "chorus", repeat_index: 2, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Verse 1", "Chorus 1", "Chorus 2"]);
    expect(sections).toHaveLength(3);
  });

  it("does not call a lone refrain a Final Chorus without an earlier chorus occurrence", () => {
    const sections = normalizeArrangementSections([
      { label: "Intro", startSeconds: 0, endSeconds: 8, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 8, endSeconds: 32, ...testSectionEvidence },
      { label: "Outro", startSeconds: 32, endSeconds: 40, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Intro", "Chorus", "Outro"]);
  });

  it("keeps a machine Pre-Chorus label only when the next section is Chorus or Final Chorus", () => {
    const sections = normalizeArrangementSections([
      { label: "Verse", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
      { label: "Pre-Chorus", startSeconds: 12, endSeconds: 24, ...testSectionEvidence },
      { label: "Bridge", startSeconds: 24, endSeconds: 36, ...testSectionEvidence },
      { label: "Outro", startSeconds: 36, endSeconds: 48, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3", "Section 4"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Verse 1", "Pre-Chorus", "Bridge", "Outro"]);
    expect(sections[1]).toMatchObject({ status: "ABSTAINED", abstained: true, candidateRoleStatus: "ABSTAINED" });
  });

  it("does not override a human-reviewed Pre-Chorus label when a reviewer has confirmed it", () => {
    const sections = normalizeArrangementSections([
      { label: "Pre-Chorus", startSeconds: 0, endSeconds: 12, ...testSectionEvidence,
        status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-pre" },
      { label: "Bridge", startSeconds: 12, endSeconds: 24, ...testSectionEvidence },
    ]);
    expect(sections[0]).toMatchObject({ label: "Pre-Chorus", status: "HUMAN_REVIEWED" });
  });

  it("does not relabel Hook or Ostinato as a conventional Chorus or Bridge", () => {
    const sections = normalizeArrangementSections([
      { label: "Hook", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
      { label: "Ostinato", startSeconds: 12, endSeconds: 28, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Hook", "Ostinato"]);
  });

  it("preserves overlapping source boundaries and flags both affected sections for review", () => {
    const sections = normalizeArrangementSections([
      { label: "Verse", startSeconds: 0, endSeconds: 20, ...testSectionEvidence },
      { label: "Bridge", startSeconds: 18, endSeconds: 32, ...testSectionEvidence },
    ]);
    expect(sections.map(section => [section.startSeconds, section.endSeconds])).toEqual([
      [0, 20], [18, 32],
    ]);
    expect(sections.map(section => section.boundaryConflict)).toEqual([true, true]);
    expect(sections.every(section => section.boundaryReviewRequired === true)).toBe(true);
  });

  it("demotes a Final Chorus label when a non-ending section follows it", () => {
    const sections = normalizeArrangementSections([
      { label: "Chorus", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 12, endSeconds: 24, ...testSectionEvidence },
      { label: "Bridge", startSeconds: 24, endSeconds: 36, ...testSectionEvidence },
      { label: "Outro", startSeconds: 36, endSeconds: 48, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3", "Section 4"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Chorus 1", "Chorus 2", "Bridge", "Outro"]);
  });

  it("keeps Final Chorus only for a repeated chorus in the terminal position", () => {
    const sections = normalizeArrangementSections([
      { label: "Verse", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 12, endSeconds: 28, ...testSectionEvidence },
      { label: "Bridge", startSeconds: 28, endSeconds: 40, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 40, endSeconds: 56, ...testSectionEvidence },
      { label: "Outro", startSeconds: 56, endSeconds: 64, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3", "Section 4", "Section 5"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Verse 1", "Chorus 1", "Bridge", "Final Chorus", "Outro"]);
  });

  it("distinguishes human-reviewed, provisional and abstained section labels on Page 3", () => {
    expect(buildArrangementSectionStatusLabel({
      status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1", confidence: 0.3,
    })).toBe("HUMAN REVIEWED");
    expect(buildArrangementSectionStatusLabel({
      label: "Section 1", status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW",
      humanReviewAuditId: "review-2", confidence: 0.3,
    })).toBe("REVIEWED · ROLE UNASSIGNED");
    expect(buildArrangementSectionStatusLabel({
      status: "PROVISIONAL", confidence: 0.72,
    })).toBe("PENDING HUMAN REVIEW");
    expect(buildArrangementSectionStatusLabel({
      status: "ABSTAINED", abstained: true, confidence: 0.25,
    })).toBe("ROLE UNASSIGNED");
    expect(buildArrangementSectionStatusLabel({
      status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW",
      humanReviewAuditId: "review-1", abstained: true,
    })).toBe("REVIEWED · ROLE UNASSIGNED");
    expect(buildArrangementSectionStatusLabel({
      label: "Chorus 1", role: "Chorus 1", candidateRoleStatus: "PROVISIONAL",
      status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-3",
    })).toBe("REVIEWED · ROLE UNASSIGNED");
  });

  it("formats vocal interval labels with a stable mm:ss separator", () => {
    expect(formatVocalActivityInterval(47, 50)).toBe("0:47–0:50");
    expect(formatVocalActivityInterval(62, 128)).toBe("1:02–2:08");
  });

  it("distributes every transition ID and timestamp inside the lane without label collisions", () => {
    const centers = [90, 94, 99, 150, 151, 240, 310, 314];
    const widths = [7, 7, 7, 12, 12, 12, 12, 12];
    const placed = distributeTimelineLabelCenters(centers, widths, 50, 530, 3);
    expect(placed).toHaveLength(centers.length);
    const lefts = placed.map((center, index) => center - widths[index]! / 2);
    for (let index = 0; index < lefts.length; index++) {
      expect(lefts[index]).toBeGreaterThanOrEqual(50);
      expect(lefts[index]! + widths[index]!).toBeLessThanOrEqual(530);
      if (index > 0) expect(lefts[index]).toBeGreaterThanOrEqual(lefts[index - 1]! + widths[index - 1]! + 3);
    }
  });

  it("staggeres dense transition markers without dropping canonical IDs", () => {
    const rows = staggerTransitionMarkerRows([0, 5, 10, 15, 20, 25, 30, 35], 14, 4);
    expect(rows).toHaveLength(8);
    expect(rows.every(row => row !== null)).toBe(true);
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        if (rows[i] === rows[j]) expect(Math.abs([0, 5, 10, 15, 20, 25, 30, 35][i]! - [0, 5, 10, 15, 20, 25, 30, 35][j]!)).toBeGreaterThanOrEqual(14);
      }
    }
  });

  it("does not resurrect persisted transitions when the reportable section sequence is empty", () => {
    const persisted = [{ id: "T1", timestampSeconds: 8, ...testTransitionEvidence }];
    expect(normalizeTransitions(persisted, [])).toEqual([]);
  });

  it("derives provisional T1..Tn transitions from section boundaries when diagnostics are missing", () => {
    const sections = [
      { label: "Intro", startSeconds: 0, endSeconds: 8, ...testSectionEvidence },
      { label: "Verse 1", startSeconds: 8, endSeconds: 42, ...testSectionEvidence },
      { label: "Chorus 1", startSeconds: 42, endSeconds: 82, ...testSectionEvidence },
    ];
    const transitions = normalizeTransitions([], sections);
    expect(transitions.map(item => [item.id, item.timestampSeconds, item.fromLabel, item.toLabel])).toEqual([
      ["T1", 8, "Intro", "Verse 1"],
      ["T2", 42, "Verse 1", "Chorus 1"],
    ]);
    expect(transitions.every(item => item.status === "PROVISIONAL" && item.ruleFired === "SECTION_BOUNDARY_DERIVED")).toBe(true);
  });

  it("rebuilds chronological T1..Tn transitions from the canonical section boundaries", () => {
    const sections = [
      { label: "Intro", startSeconds: 0, endSeconds: 8, ...testSectionEvidence },
      { label: "Verse 1", startSeconds: 8, endSeconds: 42, ...testSectionEvidence },
      { label: "Chorus 1", startSeconds: 42, endSeconds: 82, ...testSectionEvidence },
    ];
    const transitions = normalizeTransitions([
      { id: "T9", timestampSeconds: 42.1, fromLabel: "stale", toLabel: "stale", reason: "Energy rise", ...testTransitionEvidence, evidenceRef: "test:T2" },
      { id: "T8", timestampSeconds: 8.1, reason: "Vocal re-entry", ...testTransitionEvidence, evidenceRef: "test:T1" },
    ], sections);
    expect(transitions.map(item => [item.id, item.timestampSeconds, item.fromLabel, item.toLabel])).toEqual([
      ["T1", 8, "Intro", "Verse 1"],
      ["T2", 42, "Verse 1", "Chorus 1"],
    ]);
  });
});

describe("Page 3 canonical arrangement evidence", () => {
  const uploadedMaster = {
    evidence: { masterAudio: { provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" } },
    sonicDna: { provenance: "uploaded_audio_master", durationSeconds: 64 },
  } as any;

  it("keeps unreviewed musical roles neutral across Page 3 and Page 7", () => {
    const input = {
      ...uploadedMaster,
      vocalAndSectionPageData: {
        inferredSections: [
          { label: "Intro", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
          { label: "Chorus", displayLabel: "Chorus", startSeconds: 12, endSeconds: 32,
            ...testSectionEvidence, confidence: 0.42, status: "ABSTAINED", abstained: true },
          { label: "Verse", startSeconds: 32, endSeconds: 64, ...testSectionEvidence },
        ],
        detectedTransitions: [],
      },
    };
    const sections=buildPage3ArrangementEvidence(input).sections;
    const page3=sections.map(section=>section.label);
    const page7=buildArrangementGuidanceSummary(input);
    expect(page3).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(sections.map(section=>section.candidateRole)).toEqual(["Intro", "Chorus", "Verse 1"]);
    expect(page7).toContain("Section 1, Section 2, Section 3");
    expect(page7).toContain("Musical role labels are withheld until human listening review confirms them; section numbers identify boundaries only.");
    expect(page7).not.toContain("may be Intro");
    expect(page7).not.toContain("may be Verse");
    const recommendations=buildSectionArrangementRecommendations(input).join(" ");
    expect(recommendations).not.toContain("PROVISIONAL ROLE HYPOTHESES");
    expect(recommendations).not.toContain("may be Intro");
    expect(buildPage3GuideLabelContent({label:"Section 1",candidateRole:"Intro",candidateRoleStatus:"PROVISIONAL",status:"PROVISIONAL"}).detail)
      .not.toContain("Intro");
  });

  it("preserves human-reviewed section labels independently of machine confidence thresholds", () => {
    const input = {
      ...uploadedMaster,
      vocalAndSectionPageData: {
        arrangementAnalysis: {
          sections: [
            { label: "Hook", startSeconds: 0, endSeconds: 16, confidence: 0.3,
              status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", abstained: true, provisional: true,
              humanReviewAuditId: "review-1", ruleFired: "USER_LISTENING_REVIEW",
              reason: "Reviewer confirmed the hook boundary." },
            { label: "Vamp", startSeconds: 16, endSeconds: 32, confidence: 0.3,
              status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", abstained: true, provisional: true,
              humanReviewAuditId: "review-1", ruleFired: "USER_LISTENING_REVIEW",
              reason: "Reviewer confirmed the vamp boundary." },
            { label: "Outro", startSeconds: 32, endSeconds: 64, confidence: 0.3,
              status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", abstained: true, provisional: true,
              humanReviewAuditId: "review-1", ruleFired: "USER_LISTENING_REVIEW",
              reason: "Reviewer confirmed the outro boundary." },
          ],
        },
      },
    };
    const sections = buildPage3ArrangementEvidence(input).sections;
    expect(sections.map(section => section.label)).toEqual(["Hook", "Vamp", "Outro"]);
    expect(sections.every(section => section.status === "HUMAN_REVIEWED")).toBe(true);
    expect(sections.every(section => section.abstained === false && section.provisional === false)).toBe(true);
    expect(sections[1]).toMatchObject({ localSongFormExtension: true, localExtensionReviewRequired: false });
    expect(sections.every(section => section.status === "HUMAN_REVIEWED")).toBe(true);
    expect(sections.every(section => section.abstained === false && section.provisional === false)).toBe(true);
  });

  it("preserves human-reviewed roles in legacy inferredSections as well as canonical sections", () => {
    const input = {
      ...uploadedMaster,
      vocalAndSectionPageData: {
        inferredSections: [
          { label: "Hook", startSeconds: 0, endSeconds: 20, confidence: 0.3,
            status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW",
            humanReviewAuditId: "review-2", abstained: true, provisional: true,
            ruleFired: "USER_LISTENING_REVIEW", reason: "Reviewer confirmed hook." },
          { label: "Vamp", startSeconds: 20, endSeconds: 44, confidence: 0.3,
            status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW",
            humanReviewAuditId: "review-2", abstained: true, provisional: true,
            ruleFired: "USER_LISTENING_REVIEW", reason: "Reviewer confirmed vamp." },
          { label: "Outro", startSeconds: 44, endSeconds: 64, confidence: 0.3,
            status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW",
            humanReviewAuditId: "review-2", abstained: true, provisional: true,
            ruleFired: "USER_LISTENING_REVIEW", reason: "Reviewer confirmed outro." },
        ],
        detectedTransitions: [],
      },
    };
    const sections = buildPage3ArrangementEvidence(input).sections;
    expect(sections.map(section => section.label)).toEqual(["Hook", "Vamp", "Outro"]);
    expect(sections.every(section => section.status === "HUMAN_REVIEWED" && section.abstained === false)).toBe(true);
    expect(sections[1]).toMatchObject({ localSongFormExtension: true, localExtensionReviewRequired: false });
  });

  it("preserves unknown local song-form terms and flags them for human review", () => {
    const input = {
      ...uploadedMaster,
      vocalAndSectionPageData: {
        inferredSections: [
          { label: "Intro", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
          { label: "Vamp", startSeconds: 12, endSeconds: 40, ...testSectionEvidence },
          { label: "Outro", startSeconds: 40, endSeconds: 64, ...testSectionEvidence },
        ],
        detectedTransitions: [],
      },
    };
    const sections = buildPage3ArrangementEvidence(input).sections;
    const vamp = sections.find(section => section.candidateRole === "Vamp");
    expect(vamp).toMatchObject({
      label: "Section 2",
      candidateRole: "Vamp",
      status: "REVIEW_REQUIRED",
      localSongFormExtension: true,
      localExtensionReviewRequired: true,
    });
    expect(buildArrangementSectionStatusLabel(vamp)).toBe("LOCAL REVIEW");
    expect(buildArrangementGuidanceSummary(input)).toMatch(/local song-form term.*listening review/i);
    expect(buildSectionArrangementRecommendations(input).join(" ")).toMatch(/local song-form term retained for review/i);
  });

  it("carries overlapping boundaries into Page 3 with an explicit listening-review warning", () => {
    const input = {
      ...uploadedMaster,
      vocalAndSectionPageData: {
        inferredSections: [
          { label: "Verse", startSeconds: 0, endSeconds: 20, ...testSectionEvidence },
          { label: "Bridge", startSeconds: 18, endSeconds: 32, ...testSectionEvidence },
          { label: "Outro", startSeconds: 32, endSeconds: 64, ...testSectionEvidence },
        ],
        detectedTransitions: [],
      },
    };
    const sections = buildPage3ArrangementEvidence(input).sections;
    expect(sections.map(section => [section.startSeconds, section.endSeconds])).toEqual([
      [0, 20], [18, 32], [32, 64],
    ]);
    expect(sections.map(section => section.boundaryConflict)).toEqual([true, true, undefined]);
    expect(buildArrangementGuidanceSummary(input)).toMatch(/overlapping section boundaries.*listening review/i);
    expect(buildSectionArrangementRecommendations(input).join(" ")).toMatch(/overlapping section boundaries are retained for listening review/i);
  });

  it("keeps annotated repeated chorus occurrences distinct and chronologically numbered on Page 3", () => {
    const input = {
      ...uploadedMaster,
      vocalAndSectionPageData: {
        inferredSections: [
          { label: "Verse", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
          { label: "Chorus", startSeconds: 12, endSeconds: 24, repeat_group: "chorus", repeat_index: 1, ...testSectionEvidence },
          { label: "Chorus", startSeconds: 24, endSeconds: 36, repeat_group: "chorus", repeat_index: 2, ...testSectionEvidence },
          { label: "Bridge", startSeconds: 36, endSeconds: 48, ...testSectionEvidence },
          { label: "Final Chorus", startSeconds: 48, endSeconds: 60, ...testSectionEvidence },
          { label: "Outro", startSeconds: 60, endSeconds: 64, ...testSectionEvidence },
        ],
        detectedTransitions: [],
      },
    };
    const sections = buildPage3ArrangementEvidence(input).sections;
    expect(sections.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4", "Section 5", "Section 6",
    ]);
    expect(sections.map(section => section.candidateRole)).toEqual([
      "Verse 1", "Chorus 1", "Chorus 2", "Bridge", "Final Chorus", "Outro",
    ]);
    expect(sections).toHaveLength(6);
    expect(buildArrangementGuidanceSummary(input)).toContain("Section 1, Section 2, Section 3, Section 4, Section 5, Section 6");
  });
});

describe("PDF text normalization regressions", () => {
  it("keeps typography normalization separate from public-copy filtering", () => {
    expect(normalizePdfText("DATABASE_CONNECTION_FAILED")).toBe("DATABASE_CONNECTION_FAILED");
    expect(normalizePdfText("Gemini model request failed in Fastify.")).toBe("Gemini model request failed in Fastify.");
  });

  it("filters diagnostics at the final public PDF text boundary while preserving clean report copy", () => {
    expect(normalizePublicPdfText("Artist recommendation: develop a stronger live set.\nDATABASE_CONNECTION_FAILED\nKeep the release plan focused."))
      .toBe("Artist recommendation: develop a stronger live set.\nKeep the release plan focused.");
    expect(normalizePublicPdfText("Gemini model request failed in Fastify.")).toBe("");
    expect(normalizePublicPdfText("INVALIDATED")).toBe("");
    expect(normalizePublicPdfText("The final chorus is clear. DATABASE_CONNECTION_FAILED. Confirm the outro by listening."))
      .toBe("The final chorus is clear. Confirm the outro by listening.");
  });

  it("repairs known mojibake spacing and duplicated or mistyped report words", () => {
    expect(normalizePdfText("1.33?kHz; Nov?29 vs. Nov?30; distri distribution; Tums possible"))
      .toBe("1.33 kHz; Nov 29 vs. Nov 30; distribution; Turns possible");
  });

  it("spells out mathematical and arrow glyphs instead of replacing them with question marks", () => {
    const normalized = normalizePdfText("RETAINS ≥ 0.90 · DROPS < 0.75 · FROM → TO · Δ ENERGY · p5 → 0 / p95 → 5 · ★ path");
    expect(normalized).toBe("RETAINS >= 0.90 · DROPS < 0.75 · FROM -> TO · DELTA ENERGY · p5 -> 0 / p95 -> 5 · * path");
    expect(normalized).not.toContain("?");
  });

  it("normalizes narrow no-break spaces so provider copy does not render as question marks", () => {
    const normalized = normalizePdfText("8–10\u202FkHz; ~4\u202Fmin; 1.33\u202FkHz; A\u2060&B");
    expect(normalized).toBe("8-10 kHz; ~4 min; 1.33 kHz; A &B");
    expect(normalized).not.toContain("?");
  });
});

describe("Page 8 dual energy contour model", () => {
  it("places dense section labels inside chart bounds without row collisions", () => {
    const labels = Array.from({ length: 12 }, (_, index) => ({
      center: 80 + index * 4,
      width: 26 + (index % 3) * 3,
    }));
    const placed = reportV2Render.distributeContourLabelPositions(labels, 40, 520, 3, 4);
    expect(placed).toHaveLength(labels.length);
    for (let index = 0; index < placed.length; index++) {
      expect(placed[index]!.x).toBeGreaterThanOrEqual(40);
      expect(placed[index]!.x + labels[index]!.width).toBeLessThanOrEqual(520);
      for (let other = index + 1; other < placed.length; other++) {
        if (placed[index]!.row === placed[other]!.row) {
          const a = placed[index]!, b = placed[other]!;
          expect(a.x + labels[index]!.width + 3 <= b.x || b.x + labels[other]!.width + 3 <= a.x).toBe(true);
        }
      }
    }
  });

  it("keeps provisional section blocks neutral without exposing role hypotheses", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = { ...input.sonicDna, durationSeconds: 40 };
    input.vocalAndSectionPageData = {
      energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      energyOverTime: Array.from({ length: 81 }, (_, index) => ({
        timeSeconds: index * 0.5, value: -30 + 4 * Math.sin(index / 7),
      })),
      inferredSections: [
        { label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { label: "Section 3", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 20, endSeconds: 40, provisional: true, ...testSectionEvidence },
      ],
      detectedTransitions: [],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(true);
    expect(model.suggested.sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(model.suggested.sections.map(section => section.candidateRole)).toEqual(["Intro", undefined, "Chorus 1"]);
    expect(model.summary).toContain("Section 3");
    expect(model.summary).toContain("3 sections retain neutral labels; their musical roles are unassigned.");
    expect(model.summary).not.toContain("Section 1 may be Intro");
    expect(model.summary).not.toContain("Section 3 may be Chorus 1");
    expect(model.summary).not.toContain("no reliably labelled sections");
  });

  it("does not describe available master energy as unavailable when section transitions cannot be calculated", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = { ...input.sonicDna, durationSeconds: 40 };
    input.vocalAndSectionPageData = {
      energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      energyOverTime: Array.from({ length: 81 }, (_, index) => ({
        timeSeconds: index * 0.5, value: -30 + 4 * Math.sin(index / 7),
      })),
      inferredSections: [],
      detectedTransitions: [],
    };
    expect(buildTransitionEnergyContinuityLine(input)).not.toMatch(/energy data is unavailable/i);
  });

  it("does not repeat the vocal cadence paragraph inside arrangement observations", () => {
    const input = structuredClone(philloAuditInput) as any;
    const summary = buildArrangementGuidanceSummary(input);
    expect(summary.match(/Vocal-range activity detected/g) ?? []).toHaveLength(0);
    expect(summary).toMatch(/arrangement sequence|provisional arrangement blocks/i);
  });

  it("turns a zero-confidence creative assessment into a concrete research hold", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment = { ...input.assessment, confidence: 0 };
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      releaseContextDifferences: [
        { field: "releaseDate", values: ["1982-11-30", "1982-11-29"] },
      ],
    };
    const lines = buildAandRCreativeLines(input).join(" ");
    expect(lines).toContain("A&R disposition: Research hold");
    expect(lines).not.toContain("resolve the conflicting release dates");
    expect(lines).toContain("verify rights ownership");
  });

  it("labels an unresolved release-date disagreement as a conflict on the cover", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      conflicts: [
        { field: "releaseDate", values: ["1982-11-30", "1982-11-29"] },
      ],
    };
    expect(buildCoverReleaseDateLabel(input)).toBe("Release date conflict");
  });

  it("keeps signal-only vocal diagnostics out of creative SWOT while retaining them in cadence analysis", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment = {
      ...input.assessment,
      confidence: 0.8,
      risks: ["Vocal feature detection is undetermined, and analysis notes limited vocal-band activity."],
    };
    input.vocalAndSectionPageData = {
      ...(input.vocalAndSectionPageData ?? {}),
      analysisMode: "MIXED_MASTER_ONLY",
      frameCueContributions: [{ cues: { f0: 0.8, formant: 0.7 } }],
      vocalPresencePct: 96.3,
      vocalActivityIntervals: [{ startSeconds: 24, endSeconds: 28 }],
    };
    const lines = buildSwotSmartLines(input).join(" ");
    expect(lines).not.toMatch(/vocal feature detection|96\.3%|limited vocal-band activity/i);
    expect(buildVocalCadenceSummaryLine(input)).toContain(`${buildVocalActivityCoveragePct(input)?.toFixed(1)}%`);
  });

  it("explains why raw vocal intervals and section-clipped timeline spans can have different counts", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = {
      analysisMode: "MIXED_MASTER_ONLY",
      frameCueContributions: [{ cues: { f0: 0.8, formant: 0.7 } }],
      vocalPresencePct: 96.3,
      vocalActivityIntervals: [{ startSeconds: 0, endSeconds: 20 }],
      inferredSections: [
        { label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
      ],
    };
    expect(buildVocalCadenceSummaryLine(input)).toMatch(/Page 3.*section boundaries.*span count can differ/i);
  });

  it("filters out-of-scope metadata and commercial items from the written SWOT", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment = {
      ...input.assessment,
      confidence: 0.8,
      strengths: ["The chorus has a memorable melodic hook."],
      risks: [
        "Vocal presence is undetermined and requires a human listening review.",
        "The ISRC is not supplied.",
        "Territory audience data is unavailable.",
        "Commercial marketability cannot be scored.",
        "The chorus lacks a clear lift into the refrain.",
      ],
    };
    const lines = buildSwotSmartLines(input).join(" ");
    expect(lines).toContain("memorable melodic hook");
    expect(lines).toContain("clear lift into the refrain");
    expect(lines).not.toMatch(/ISRC|Territory audience|Commercial marketability|Vocal presence/i);
  });

  it("retains an explicit abstention model when neither measured energy nor inferred sections exist", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = {};
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if (input.sonicDna.vocalArrangementAnalysis) {
      delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
      delete input.sonicDna.vocalArrangementAnalysis.inferredSections;
    }
    if (input.sonicDna.vocalFeatures) {
      delete input.sonicDna.vocalFeatures.energyOverTime;
      delete input.sonicDna.vocalFeatures.inferredSections;
    }
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(false);
    expect(model.suggested.sections).toEqual([]);
    expect(model.provenance).toMatch(/unavailable|no persisted/i);
  });

  it("keeps key diagnostics and listening actions in resolver score order", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor", runnerUpMargin: 0.000178,
      thresholds: { minRunnerUpMargin: 0.025 },
      candidates: [
        { tonic: "E", mode: "minor", score: 1.178693 },
        { tonic: "B", mode: "minor", score: 1.178903 },
      ],
    };
    const diagnostics = reportV2Render.buildKeyDiagnosticLines(input).join(" ");
    const listening = reportV2Render.buildHumanListeningChecks(input).join(" ");
    expect(diagnostics).toContain("Provisional song key: B minor.");
    expect(diagnostics).not.toContain("E minor");
    expect(listening).toContain("Review the provisional B minor reading alongside alternative candidate readings E minor.");
  });

  it("uses one provisional tonic across the cover, recording overview and Page 8 despite stale legacy candidates", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor", windowAgreement: 0.25,
      runnerUpMargin: 0.031, thresholds: { minRunnerUpMargin: 0.025 },
    };
    input.sonicDna = {
      ...input.sonicDna,
      tonalResolution: { status: "PROVISIONAL", tonic: "E", mode: "minor" },
      keyCandidates: [{ key: "E", mode: "minor", score: 2.0 }],
    };
    const data = adaptReportV2(input);
    expect(buildCoverKeyLabel(input, data)).toBe("B minor · provisional");
    expect(buildRecordingOverviewKeyLabel(data)).toBe("B minor · provisional");
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.summary).toContain("B minor candidate");
    expect(model.summary).not.toContain("E minor candidate");
  });

  it("uses the confirmed tempo matrix value on Page 8 instead of a stale candidate value", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      bpm: 120,
      tempoCandidateBpm: 93,
      tempoConfidence: 0.92,
      rhythmFeatures: {
        ...input.sonicDna.rhythmFeatures,
        tempoVerdict: { confirmation_status: "CONFIRMED", primary_candidate_bpm: 120, prominence_score: 0.92 },
      },
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.summary).toContain("120 BPM confirmed");
    expect(model.summary).not.toContain("93 BPM candidate");
  });

  it("uses the canonical tonal resolution for Page 8 instead of stale compatibility key fields", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor",
      candidates: [
        { tonic: "B", mode: "minor", score: 1.178903 },
        { tonic: "E", mode: "minor", score: 1.178693 },
      ],
    };
    input.sonicDna = {
      ...input.sonicDna,
      tonalResolution: { status: "PROVISIONAL", tonic: "E", mode: "minor" },
      keyCandidates: [{ key: "E", mode: "minor", score: 2.0 }],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.summary).toContain("B minor candidate");
    expect(model.summary).not.toContain("E minor candidate");
  });

  it("uses tentative beat-grid anchors and still renders a section-level violet editorial target", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 180,
      energyOverTime: Array.from({ length: 361 }, (_, index) => ({
        timeSeconds: index * 0.5,
        value: index * 0.5 >= 60 && index * 0.5 < 90 ? -15 : -30,
      })),
      rhythmFeatures: {
        ...input.sonicDna.rhythmFeatures,
        beatGridStatus: "tentative",
        beatTimesSeconds: [59, 60, 61, 62, 63],
      },
    };
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 15, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Verse 1", startSeconds: 15, endSeconds: 60, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Chorus 7", startSeconds: 60, endSeconds: 90, provisional: true, ...testSectionEvidence },
        { index: 4, label: "Verse 8", startSeconds: 90, endSeconds: 120, provisional: true, ...testSectionEvidence },
      ],
      transitions: [{ timestampSeconds: 60, noveltyScore: 0.9 }],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.suggested.available).toBe(true);
    expect(model.suggested.points).toHaveLength(201);
    expect(model.summary).toContain("No human-reviewed Verse or Chorus role is available");
    expect(model.summary).not.toContain("First chorus arrives at 60.00s");
    expect(model.summary).not.toContain("Nearest tentative beat grid anchor: 60.00s");
    expect(model.suggested.sections.map((section: any) => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4",
    ]);
  });

  it("retains an abstained neutral interval in Page 8 so transition coverage matches the section timeline", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 40,
      energyOverTime: Array.from({ length: 81 }, (_, index) => ({
        timeSeconds: index * 0.5,
        value: -28 + 5 * Math.sin(index / 7),
      })),
    };
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Verse 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Section 3", startSeconds: 20, endSeconds: 25, provisional: true, ...testSectionEvidence, status: "ABSTAINED" },
        { index: 4, label: "Chorus 1", startSeconds: 25, endSeconds: 40, provisional: true, ...testSectionEvidence },
      ],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.suggested.sections.map((section: any) => section.label))
      .toEqual(["Section 1", "Section 2", "Section 3", "Section 4"]);
    expect(model.transitions.transitions).toHaveLength(3);
    expect(model.transitions.transitions[1]).toMatchObject({
      fromLabel: "Section 2",
      toLabel: "Section 3",
    });
  });

  it("keeps the original surface unavailable when no persisted timestamped energy exists", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "page8-no-energy-without-human-review";
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if (input.sonicDna.vocalArrangementAnalysis) delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
    if (input.sonicDna.vocalFeatures) delete input.sonicDna.vocalFeatures.energyOverTime;
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 12, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Verse 1", startSeconds: 12, endSeconds: 45, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Chorus", startSeconds: 45, endSeconds: 75, provisional: true, ...testSectionEvidence },
      ],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(false);
    expect(model.original.points).toEqual([]);
    expect(model.suggested.sections.map((section: any) => section.label))
      .toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(model.suggested.sections).toHaveLength(3);
  });

  it("skips malformed earlier energy arrays and uses the next valid persisted master series", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 30,
      energyOverTime: [
        { timeSeconds: -2, value: -99 },
        { timeSeconds: 5, value: Number.NaN },
      ],
    };
    if (input.sonicDna.vocalArrangementAnalysis) delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
    if (input.sonicDna.vocalFeatures) delete input.sonicDna.vocalFeatures.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    input.vocalAndSectionPageData = {
      energyOverTime: [
        { timeSeconds: "not-a-time", value: -18 },
        { timeSeconds: 8, value: null },
      ],
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Verse 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Chorus", startSeconds: 20, endSeconds: 30, provisional: true, ...testSectionEvidence },
      ],
    };
    input.sonicDna.energyOverTime = Array.from({ length: 61 }, (_, index) => ({
      timeSeconds: index * 0.5,
      value: -30 + 18 * Math.sin(index / 8) + 4 * Math.sin(index / 2.7),
    }));
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(true);
    expect(model.original.points.length).toBeGreaterThan(50);
    expect(Math.max(...model.original.points.map((point: any) => point.energy))).toBeGreaterThan(4);
    expect(model.provenance).toMatch(/measured timestamped energy/i);
  });

  it("normalizes only persisted measured energy into the 0–5 WD axis and keeps the proposal distinct", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 30,
      energyOverTime: Array.from({ length: 61 }, (_, index) => ({
        timeSeconds: index * 0.5,
        value: -30 + 18 * Math.sin(index / 8) + 4 * Math.sin(index / 2.7),
      })),
    };
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Chorus", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Outro", startSeconds: 20, endSeconds: 30, provisional: true, ...testSectionEvidence },
      ],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(true);
    expect(model.original.points.length).toBeGreaterThanOrEqual(3);
    expect(model.original.points.every((point: any) => point.energy >= 0 && point.energy <= 5)).toBe(true);
    expect(model.suggested.sections).toHaveLength(3);
    expect(model.original.points).not.toEqual(model.suggested.points);
    expect(model.provenance).toMatch(/measured.*proposed/i);
  });
});

describe("canonical arrangement evidence precedence", () => {
  it("does not resurrect unsupported legacy Verse labels when canonical boundaries intentionally use neutral labels", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const canonical = {
      arrangementAnalysis: {
        status: "INFERRED_PROVISIONAL",
        sections: [
          { id: "C1", label: "Section 1", startSeconds: 0, endSeconds: 24, confidence: 0.6 },
          { id: "C2", label: "Section 2", startSeconds: 24, endSeconds: 48, confidence: 0.6 },
        ],
        transitions: [{ id: "CT1", timestampSeconds: 24, fromLabel: "Section 1", toLabel: "Section 2", reason: "Spectral change" }],
      },
      inferredSections: [
        { label: "Verse 1", startSeconds: 0, endSeconds: 24 },
        { label: "Verse 4", startSeconds: 24, endSeconds: 48 },
      ],
      detectedTransitions: [{ id: "OLD", timestampSeconds: 20, fromLabel: "Verse 1", toLabel: "Verse 4" }],
    };
    input.vocalAndSectionPageData = canonical;
    input.sonicDna.vocalArrangementAnalysis = canonical;
    const guidance = reportV2Render.buildArrangementGuidanceSummary(input);
    const proposal = reportV2Render.buildProposedArrangement(input);
    expect(guidance).toContain("Section 1, Section 2");
    expect(guidance).not.toContain("Verse 4");
    expect(proposal.segments.map(segment => segment.label)).toEqual(["Section 1", "Section 2"]);
    expect(proposal.summary).not.toContain("Verse 4");
  });
});

describe("evidence-led proposed arrangement contour", () => {
  it("finds measured RMS nested in persisted vocal analysis when the page projection omits it", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 30,
      vocalArrangementAnalysis: {
        energyOverTime: [
          { timeSeconds: 0, value: -30 },
          { timeSeconds: 10, value: -10 },
          { timeSeconds: 20, value: -25 },
          { timeSeconds: 30, value: -28 },
        ],
      },
    };
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Chorus 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Outro", startSeconds: 20, endSeconds: 30, provisional: true, ...testSectionEvidence },
      ],
      vocalActivityIntervals: [],
    };
    const proposal = reportV2Render.buildProposedArrangement(input);
    expect(proposal.segments[1]!.intensity).toBeGreaterThan(proposal.segments[0]!.intensity);
    expect(proposal.segments[1]!.intensity).toBeGreaterThan(proposal.segments[2]!.intensity);
    expect(proposal.summary).toMatch(/measured energy pattern across the recording/i);
    expect(proposal.summary).not.toMatch(/3 s RMS windows|0.5 s hops|p5\/p95/i);
  });

  it("proposes bounded chorus lifts from measured section transitions without reordering sections", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const levels = [-26, -20, -20.1, -20.2, -20.25, -19.8, -21, -22];
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 30,
      rhythmFeatures: { ...input.sonicDna.rhythmFeatures, beatGridStatus: "tentative", beatTimesSeconds: [0, 0.5, 1, 1.5, 2] },
      energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      energyOverTime: Array.from({ length: 61 }, (_, index) => {
        const timeSeconds = index * 0.5;
        return { timeSeconds, value: levels[Math.min(6, Math.floor(timeSeconds / 4))]! };
      }),
    };
    input.vocalAndSectionPageData = {
      inferredSections: [
        { label: "Intro", startSeconds: 0, endSeconds: 4, ...testSectionEvidence },
        { label: "Verse 1", startSeconds: 4, endSeconds: 8, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 8, endSeconds: 12, ...testSectionEvidence },
        { label: "Verse 2", startSeconds: 12, endSeconds: 16, ...testSectionEvidence },
        { label: "Chorus 2", startSeconds: 16, endSeconds: 20, ...testSectionEvidence },
        { label: "Bridge", startSeconds: 20, endSeconds: 22, ...testSectionEvidence },
        { label: "Final Chorus", startSeconds: 22, endSeconds: 26, ...testSectionEvidence },
        { label: "Outro", startSeconds: 26, endSeconds: 30, ...testSectionEvidence },
      ],
      vocalActivityIntervals: [],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.suggested.available).toBe(true);
    expect(model.suggested.rhythmBasis).toBe("TENTATIVE_BEAT_GRID");
    expect(model.suggested.points).toHaveLength(201);
    expect(model.suggested.sections.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4", "Section 5", "Section 6", "Section 7", "Section 8",
    ]);
    expect(model.suggested.sections.every(section => section.adjustment === 0)).toBe(true);
    expect(model.suggested.sections.every(section => section.ruleFired === "MEASURED_ENERGY_PRESERVED")).toBe(true);
    expect(model.summary).toMatch(/role-specific adjustments are withheld|human listening review/i);
    expect(model.summary).not.toMatch(/Chorus 1:|Final Chorus:/);
  });

  it("uses a neutral flat contour when no measured RMS series is available", () => {
    const input = structuredClone(philloAuditInput) as any;
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if (input.sonicDna.vocalArrangementAnalysis) delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
    if (input.sonicDna.vocalFeatures) delete input.sonicDna.vocalFeatures.energyOverTime;
    input.sonicDna.durationSeconds = 180;
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 12, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Verse 1", startSeconds: 12, endSeconds: 45, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Chorus 1", startSeconds: 45, endSeconds: 75, provisional: true, ...testSectionEvidence },
        { index: 4, label: "Bridge", startSeconds: 75, endSeconds: 130, provisional: true, ...testSectionEvidence },
        { index: 5, label: "Final Chorus", startSeconds: 130, endSeconds: 165, provisional: true, ...testSectionEvidence },
        { index: 6, label: "Outro", startSeconds: 165, endSeconds: 180, provisional: true, ...testSectionEvidence },
      ],
      vocalActivityIntervals: [],
    };
    const proposal = reportV2Render.buildProposedArrangement(input, [
      { timeSeconds: 0, value: -30 },
      { timeSeconds: 45, value: -12 },
      { timeSeconds: 90, value: -24 },
      { timeSeconds: 180, value: -28 },
    ]);
    expect(proposal.segments.map(segment => segment.intensity)).toEqual([0.5,0.5,0.5,0.5,0.5,0.5]);
    expect(proposal.segments.every(segment => segment.emotion === "Dynamics not measured; emotional intent requires human listening")).toBe(true);
    expect(proposal.summary).toMatch(/not calculated because no timestamped measured master-energy series was supplied/i);
  });

  it("uses measured section energy rather than a fixed genre-index intensity template", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 30,
      energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      energyOverTime: Array.from({length:61},(_,index)=>({
        timeSeconds:index*.5,
        value:index<20?-30:index<40?-10:-25
      })),
      vocalArrangementAnalysis: { ...input.sonicDna.vocalArrangementAnalysis, energyOverTime: [] },
      vocalFeatures: { ...input.sonicDna.vocalFeatures, energyOverTime: [] },
    };
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
        { index: 2, label: "Chorus 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
        { index: 3, label: "Outro", startSeconds: 20, endSeconds: 30, provisional: true, ...testSectionEvidence },
      ],
      vocalActivityIntervals: [{ startSeconds: 10, endSeconds: 20, ...testCueEvidence }],
    };
    const proposal = reportV2Render.buildProposedArrangement(input);
    expect(proposal.segments[1]!.intensity).toBeGreaterThan(proposal.segments[0]!.intensity);
    expect(proposal.segments[1]!.intensity).toBeGreaterThan(proposal.segments[2]!.intensity);
    expect(proposal.segments[1]!.emotion).toMatch(/Measured energy rises/);
    expect(proposal.segments[2]!.emotion).toMatch(/Measured energy falls/);
    expect(proposal.segments.every(segment => !/Peak energy|Release|Building anticipation|payoff/i.test(segment.emotion))).toBe(true);
    expect(proposal.summary).toMatch(/measured energy pattern across the recording/);
    expect(proposal.summary).not.toMatch(/3 s RMS windows|0.5 s hops|p5\/p95/);
    expect(proposal.summary).toMatch(/not automated emotion recognition/);
  });
});

describe("vocal phrase badge formatting", () => {
  it("merges a short breath gap but preserves the following macro-section boundary", () => {
    const phrases = normalizeVocalPhrases(
      [
        { startSeconds: 0, endSeconds: 8, ...testCueEvidence },
        { startSeconds: 9, endSeconds: 19, ...testCueEvidence },
        { startSeconds: 19, endSeconds: 40, ...testCueEvidence },
      ],
      [
        { label: "Intro", startSeconds: 0, endSeconds: 9, ...testSectionEvidence },
        { label: "Verse 1", startSeconds: 9, endSeconds: 19, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 19, endSeconds: 40, ...testSectionEvidence },
      ],
      1.2,
    );
    expect(phrases.map(({startSeconds,endSeconds})=>({startSeconds,endSeconds}))).toEqual([
      { startSeconds: 0, endSeconds: 19 },
      { startSeconds: 19, endSeconds: 40 },
    ]);
  });
});

describe("complete vocal phrase rendering", () => {
  it("retains every detected phrase rather than truncating the timeline to eight", () => {
    const intervals = Array.from({ length: 12 }, (_, index) => ({
      startSeconds: index * 2, endSeconds: index * 2 + 0.6, ...testCueEvidence,
    }));
    const phrases = normalizeVocalPhrases(intervals, [
      { label: "Intro", startSeconds: 0, endSeconds: 24, ...testSectionEvidence },
    ], 0.55);
    expect(phrases).toHaveLength(12);
  });
});

describe("transition marker collision layout", () => {
  it("stacks close transition labels into separate rows and suppresses only overflow labels", () => {
    expect(staggerTransitionMarkerRows([100, 101, 102, 103, 104], 12, 3))
      .toEqual([0, 1, 2, null, null]);
    expect(staggerTransitionMarkerRows([10, 40, 80], 12, 3))
      .toEqual([0, 0, 0]);
  });
});

describe("PDF copy normalization regressions", () => {
  it("repairs the reported typography defects without altering evidence labels", () => {
    const copy = normalizePdfText("100 BPM. RMS-13.2 dBFS; source-retumed anly; Tums possible; emotional tum; cat catalog fragmentation; release release details fields; supported.5,");
    expect(copy).toContain("100 BPM");
    expect(copy).toContain("RMS -13.2 dBFS");
    expect(copy).toContain("source-returned only");
    expect(copy).toContain("Turns possible");
    expect(copy).toContain("emotional turn");
    expect(copy).toContain("catalog fragmentation");
    expect(copy).toContain("release details fields");
    expect(copy).toContain("supported,");
    const punctuation = normalizePdfText("release?date · music platform such as Spotify · R&B?tinged · high?resolution");
    expect(punctuation).toContain("release-date");
    expect(punctuation).toContain("music platforms such as Spotify");
    expect(punctuation).toContain("R&B-tinged");
    expect(punctuation).toContain("high-resolution");
    expect(normalizePdfText("WEAKNESSES: Vocal presence is undetermined due to signal? Review the inferred sections.")).toBe("WEAKNESSES: Vocal presence is undetermined due to signal. Review the inferred sections.");
    expect(copy).not.toMatch(/source-retumed|\banly\b|Tums possible|emotional tum|cat catalog|release release|supported\.5/i);
  });
});

describe("metadata-only metric disclosures", () => {
  it("states tonal analysis was not performed when no master audio was uploaded", () => {
    const input = structuredClone(metadataOnlyFixture) as any;
    input.executionMode = "master";
    input.evidence = { ...input.evidence, sourceCombination: "metadata_only", auditType: "METADATA_ONLY" };
    input.sonicDna = { provenance: "provider_metadata", key: null, mode: null };
    const blocks = reportV2Render.metricBlock(adaptReportV2(input), input);
    expect(blocks.find(block => /KEY/.test(block.label))?.value).toBe("Not analysed");
  });
});

describe("Phillo signal and cover rendering regressions", () => {
  it("keeps DSP-link-only reports free of uploaded-master measurements", () => {
    const input = structuredClone(metadataOnlyFixture) as any;
    input.executionMode = "dsp_link";
    input.evidence = { ...input.evidence, sourceCombination: "dsp_only", auditType: "DSP_LINK" };
    input.sonicDna = {
      provenance: "provider_metadata",
      integratedLoudnessLufs: -11.4,
      loudnessLufs: -11.4,
      truePeakDbfs: 0.8,
      rmsLevelDbfs: -13.2,
      loudnessRangeLu: 5,
      tempoCandidateBpm: 100,
      tonalResolution: { status: "PROVISIONAL", tonic: "F#", mode: "major", windowAgreement: 0.5 },
    };
    const data = adaptReportV2(input);
    const blocks = reportV2Render.metricBlock(data, input);
    expect(reportV2Render.buildCoverTempoLabel(data, input)).toBe("Not measured");
    expect(reportV2Render.buildCoverKeyLabel(input, data)).toBe("Not measured");
    expect(blocks.find(block => block.label === "LOUDNESS / SIGNAL")?.value).toBe("Not measured");
    expect(blocks.find(block => block.label === "TEMPO")?.value).toBe("Not measured");
    expect(blocks.find(block => block.label === "SONG KEY")?.value).toBe("Not measured");
    const positioning = reportV2Render.normalizeTempoKeyCopy(
      "The track has a 100 BPM candidate tempo and candidate F# major tonal centre (50% window agreement).",
      input,
      adaptReportV2(input),
    );
    expect(positioning).not.toMatch(/100 BPM|F# major/i);
    expect(positioning).toContain("tempo not measured");
    expect(positioning).toContain("key not measured");
    const headroom = chartsForSection(input, "Production and arrangement guidance")[0];
    expect(headroom?.unavailable).toBe(true);
    expect(headroom?.rows.every(row => row.value === "Not measured")).toBe(true);
    const technical = chartsForSection(input, "Sonic DNA and technical profile")[0];
    expect(technical?.rows.every(row => row.value === "Not measured")).toBe(true);
  });


  it("keeps signed loudness and abstains on weak arrangement roles", () => {
    const input = structuredClone(philloAuditInput) as any;
    // Exercise the no-review path independently of the separately tested,
    // exact-identity legacy Phillo listening review.
    input.auditId = "phillo-no-human-review-fixture";
    const loudness = reportV2Render.metricBlock(adaptReportV2(input), input)
      .find(block => block.label === "LOUDNESS / SIGNAL")?.value ?? "";
    expect(loudness).toMatch(/^-11\.4 LUFS/);
    const keyValue = reportV2Render.metricBlock(adaptReportV2(input), input)
      .find(block => /KEY/.test(block.label))?.value ?? "";
    expect(keyValue).toBe("F# major · provisional");
    expect(input.vocalAndSectionPageData.inferredSections.every((section: any) =>
      section.label.startsWith("Section ") && section.status === "ABSTAINED" && section.confidence === 0.25
    )).toBe(true);
    expect(reportV2Render.mergedVocalArrangementSource(input).humanArrangementReview).toBeUndefined();
    const positioning = reportV2Render.buildMandatoryArAnswerLines(input).join(" ");
    expect(positioning).not.toMatch(/Final Chorus (?:→|->) Outro/);
    expect(positioning).toContain("24 blocks remain unclassified");
    expect(positioning).toMatch(/human listening review/i);
    expect(positioning).not.toMatch(/Intro 0:02|T1 0:02|0:03-0:03/);
    expect(positioning).not.toMatch(/Intro 0:02|T1 0:02|0:03-0:03/);
    const swot = reportV2Render.buildSwotSmartLines(input).join(" ");
    expect(swot).not.toMatch(/0:03-0:03|signal-active intervals/i);
    expect(swot).not.toContain("Full-mix vocal-band activity was detected across 41.4%");
    expect(reportV2Render.buildVocalCadenceSummaryLine(input)).toContain("Vocal-range activity detected across 41.4%");
  });
});

describe("arrangement section normalization", () => {
  it("preserves a human rejection as an abstained neutral interval with review provenance", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.auditId = "review-reject-test";
    input.sonicDna = { ...input.sonicDna, durationSeconds: 20 };
    input.vocalAndSectionPageData = {
      arrangementAnalysis: { status: "AVAILABLE", sections: [
        { id: "S1", label: "Chorus", startSeconds: 0, endSeconds: 10, status: "PROVISIONAL", provisional: true, confidence: 0.62 },
        { id: "S2", label: "Section 2", startSeconds: 10, endSeconds: 20, status: "ABSTAINED", abstained: true, confidence: 0.25 },
      ] },
      inferredSections: [],
    };
    input.evidence.humanListeningReview = {
      auditId: input.auditId,
      reviewer: "human_listener", submittedAt: "2026-12-23T12:00:00.000Z", revision: 2,
      decisions: [{
        id: "decision-reject", category: "section", decision: "reject",
        automatedLabel: "Chorus", startSeconds: 0, endSeconds: 10,
        note: "The repeated pattern does not establish a chorus role.",
      }],
    };
    const sections = reportV2Render.buildPage3ArrangementEvidence(input).sections;
    expect(sections[0]).toMatchObject({
      label: "Section 1", status: "HUMAN_REVIEWED", abstained: true, provisional: true,
      humanReviewAuditId: "review-reject-test", humanReviewDecisionId: "decision-reject",
      startSeconds: 0, endSeconds: 10,
    });
    expect(sections[1]).toMatchObject({ label: "Section 2", status: "ABSTAINED", startSeconds: 10, endSeconds: 20 });
  });
  it("applies human corrections only to reviewed intervals and preserves unrelated sections", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.auditId = "review-scope-test";
    input.sonicDna = { ...input.sonicDna, durationSeconds: 50 };
    input.vocalAndSectionPageData = {
      arrangementAnalysis: { status: "AVAILABLE", sections: [
        { id: "S1", label: "Section 1", startSeconds: 0, endSeconds: 10, status: "ABSTAINED", abstained: true, confidence: 0.25 },
        { id: "S2", label: "Section 2", startSeconds: 10, endSeconds: 20, status: "ABSTAINED", abstained: true, confidence: 0.25 },
        { id: "S3", label: "Section 3", startSeconds: 20, endSeconds: 30, status: "ABSTAINED", abstained: true, confidence: 0.25 },
        { id: "S4", label: "Section 4", startSeconds: 30, endSeconds: 40, status: "ABSTAINED", abstained: true, confidence: 0.25 },
        { id: "S5", label: "Section 5", startSeconds: 40, endSeconds: 50, status: "ABSTAINED", abstained: true, confidence: 0.25 },
      ] },
      inferredSections: [],
    };
    input.evidence.humanListeningReview = {
      auditId: input.auditId,
      reviewer: "human_listener", submittedAt: "2026-12-23T12:00:00.000Z", revision: 1,
      decisions: [
        { id: "decision-refrain", category: "section", decision: "correct", automatedLabel: "Section 2", correctedLabel: "Refrain", startSeconds: 10, endSeconds: 20, note: "The repeated passage functions as a refrain." },
        { id: "decision-final", category: "section", decision: "correct", automatedLabel: "Section 4", correctedLabel: "Final Chorus", startSeconds: 30, endSeconds: 40, note: "Human listener confirmed the final repeated section." },
        { id: "decision-outro", category: "section", decision: "correct", automatedLabel: "Section 5", correctedLabel: "Outro", startSeconds: 40, endSeconds: 50, note: "Human listener confirmed the closing passage." },
      ],
    };
    const sections = reportV2Render.buildPage3ArrangementEvidence(input).sections;
    expect(sections).toHaveLength(5);
    expect(sections[0]).toMatchObject({ label: "Section 1", status: "ABSTAINED", startSeconds: 0, endSeconds: 10 });
    expect(sections[1]).toMatchObject({
      label: "Refrain", status: "HUMAN_REVIEWED", humanReviewAuditId: "review-scope-test",
      humanReviewDecisionId: "decision-refrain", startSeconds: 10, endSeconds: 20,
    });
    expect(sections[2]).toMatchObject({ label: "Section 3", status: "ABSTAINED", startSeconds: 20, endSeconds: 30 });
    expect(sections[3]).toMatchObject({ label: "Final Chorus", status: "HUMAN_REVIEWED", startSeconds: 30, endSeconds: 40 });
    expect(sections[4]).toMatchObject({ label: "Outro", status: "HUMAN_REVIEWED", startSeconds: 40, endSeconds: 50 });
  });

  it("preserves overlapping source boundaries, flags conflicts and merges adjacent duplicate labels", () => {
    const sections = reportV2Render.normalizeArrangementSections([
      { index: 1, label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
      { index: 2, label: "Verse 1", startSeconds: 8, endSeconds: 20, provisional: true, ...testSectionEvidence },
      { index: 3, label: "Verse 1", startSeconds: 20, endSeconds: 30, provisional: true, ...testSectionEvidence },
      { index: 4, label: "Chorus", startSeconds: 29, endSeconds: 45, provisional: true, ...testSectionEvidence },
    ]);
    expect(sections.map(({ label, startSeconds, endSeconds }) => ({ label, startSeconds, endSeconds }))).toEqual([
      { label: "Section 1", startSeconds: 0, endSeconds: 10 },
      { label: "Section 2", startSeconds: 8, endSeconds: 30 },
      { label: "Section 3", startSeconds: 29, endSeconds: 45 },
    ]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Intro", "Verse 1", "Chorus"]);
    expect(sections.map(section => section.boundaryReviewRequired)).toEqual([true, true, true]);
  });

  it("renumbers Verse and repeated Chorus occurrences chronologically", () => {
    const sections = normalizeArrangementSections([
      { label: "Intro", startSeconds: 0, endSeconds: 8, provisional: true, ...testSectionEvidence },
      { label: "Verse 2", startSeconds: 8, endSeconds: 24, provisional: true, ...testSectionEvidence },
      { label: "Chorus 3", startSeconds: 24, endSeconds: 40, provisional: true, ...testSectionEvidence },
      { label: "Verse 7", startSeconds: 40, endSeconds: 56, provisional: true, ...testSectionEvidence },
      { label: "Chorus 8", startSeconds: 56, endSeconds: 72, provisional: true, ...testSectionEvidence },
      { label: "Verse 9", startSeconds: 72, endSeconds: 88, provisional: true, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 88, endSeconds: 104, provisional: true, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4", "Section 5", "Section 6", "Section 7",
    ]);
    expect(sections.map(section => section.candidateRole)).toEqual([
      "Intro", "Verse 1", "Chorus 1", "Verse 2", "Chorus 2", "Verse 3", "Final Chorus",
    ]);
  });
});

import { sanitizePublicReportLine } from "../src/reports/v2/public-language.js";
import { partialAudioFixture, fullAudioFixture, metadataOnlyFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { humanNatureAuditInput } from "../scripts/fixtures/human-nature-audit-input.mjs";
import { ambiguousAudioFixture } from "../scripts/fixtures/ambiguous-audio.mjs";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";

import { chartsForSection } from "../src/reports/generate-audit-report.js";
import { chartEvidenceIntegrityErrors } from "../src/reports/charts.js";

describe("Phillo report prose normalization", () => {
  it("labels unreviewed arrangement role hypotheses explicitly", () => {
    expect(sanitizePublicReportLine("ROLE UNASSIGNED · hypothesis: Intro"))
      .toBe("Section · candidate role (pending): Intro");
  });

  it("uses complete card copy and removes internal vocal-analysis jargon", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.vocalAndSectionPageData = {
      analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL",
      frameCueContributions: [{startSeconds:0,endSeconds:.5,verdict:"vocal_like",activeFamilies:["f0","formant"],cues:testCueEvidence.cueContributions}],
      vocalPresencePct: 41.4,
      vocalMedianF0Hz: 174.7,
      vocalActivityIntervals: [{ startSeconds: 0, endSeconds: 2, ...testCueEvidence }, { startSeconds: 3, endSeconds: 5, ...testCueEvidence }],
    };
    const positioning = reportV2Render.buildMandatoryArAnswerLines(input);
    const swot = reportV2Render.buildSwotSmartLines(input);
    const vocal = reportV2Render.buildVocalCadenceSummaryLine(input);
    expect([...positioning, ...swot].join(" ")).not.toContain("...");
    expect(vocal).not.toMatch(/HEURISTIC_SIGNAL_DERIVED|Vocal-band activity proxy|periodicity candidate|F0 candidate/i);
    expect(vocal).toMatch(/Vocal-range activity detected across 41\.4%/i);
    expect(vocal).toMatch(/Estimated register: 174\.7 Hz \(F3\)/i);
    expect(vocal).not.toMatch(/stereo master|inferred from uploaded master/i);
    const humanized = reportV2Render.normalizePdfText("Vocal-band activity proxy: 41.4% of analyzed windows; inferred from 250-3500 Hz salience and spectral harmonicity, not proof of human vocals. F0 median 174.7 Hz is a periodicity candidate, not a validated singer pitch. [HEURISTIC_SIGNAL_DERIVED]");
    expect(humanized).toContain("Vocal-like activity spans 41.4% of the arrangement.");
    expect(humanized).toContain("Median register estimate: 174.7 Hz; confirm vocal identity by listening.");
    expect(humanized).not.toMatch(/HEURISTIC_SIGNAL_DERIVED|periodicity candidate|Vocal-band activity proxy/i);
  });
});

describe("public report language sanitization", () => {
  it("keeps playlist research actionable when an ISRC is unresolved", () => {
    expect(sanitizePublicReportLine("Playlist discovery not run: no normalized ISRC or persisted provider outcome was available; no playlist target is asserted."))
      .toMatch(/^No playlist shortlist is available:/);
  });


  it("suppresses internal vocal-analysis and model-status notices", () => {
    for (const notice of [
      "Vocal analysis: Not performed - Vocal analysis is temporarily disabled to keep the audit worker within its memory limit.",
      "Vocal presence/absence is unknown and is not inferred.",
      "No vocal conclusion is available because the separation model did not complete.",
      "Learned audio model: disabled.",
      "Detection model status: disabled.",
    ]) expect(sanitizePublicReportLine(notice)).toBe("");
  });
});

describe("cross-section tempo and key consistency", () => {
  it("replaces contradictory assessment copy with measured candidate values and agreement", () => {
    const input = structuredClone(philloAuditInput) as any;
    const lines = [
      ...reportV2Render.buildMandatoryArAnswerLines(input),
      ...reportV2Render.buildSwotSmartLines(input),
      ...reportV2Render.buildPositioningLines(input),
    ].join(" ");
    expect(lines).toContain("100 BPM candidate tempo");
    expect(lines).toContain("candidate F# major tonal centre (50% window agreement)");
    expect(lines).not.toMatch(/Tempo and confidence metrics could not be fully determined|Tempo could not be determined definitively|Tonal center remains provisional due to low window consensus/i);
    const executive = reportV2Render.normalizeTempoKeyCopy(
      "Measured audio candidates: 100 BPM candidate tempo and possible F# major tonal centre (50% window agreement).",
      input,
      adaptReportV2(input),
    );
    expect(executive).toContain("provisional F# major tonal centre (50% window agreement)");
    expect(executive).not.toContain("possible F# major tonal centre");
  });

  it("uses the canonical candidate tempo and key in the Page 8 arrangement context", () => {
    const input = structuredClone(philloAuditInput) as any;
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.summary).toContain("100 BPM candidate tempo");
    expect(model.summary).toContain("F# major candidate");
    expect(model.summary).not.toContain("tempo not established");
  });
});

describe("candidate tempo and tonal copy alignment", () => {
  it("reconciles undetermined tempo prose to the same provisional candidate shown on the cover", () => {
    const input = structuredClone(philloAuditInput) as any;
    const data = adaptReportV2(input);
    const normalized = reportV2Render.normalizeTempoKeyCopy(
      "Tempo is undetermined. The tempo could not be determined definitively from the recording.",
      input,
      data,
    );
    expect(buildCoverTempoLabel(data, input)).toContain("100 BPM candidate tempo");
    expect(normalized).toMatch(/100 BPM candidate tempo remains provisional/i);
    expect(normalized).not.toMatch(/tempo is undetermined|tempo could not be determined/i);
    expect(normalized).not.toMatch(/transient prominence is below threshold|half-time\/double-time interpretations remain supported/i);
  });


  it("keeps 93 BPM and E minor explicitly provisional across cover and narrative labels", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      bpm: null,
      tempoCandidateBpm: 93,
      tempoConfidence: 0.72,
      rhythmFeatures: {
        ...input.sonicDna.rhythmFeatures,
        confidence: 0.72,
        tempoVerdict: { primary_candidate_bpm: 93, confirmation_status: "CANDIDATE", prominence_score: 0.72 },
      },
      tonalResolution: { status: "PROVISIONAL", tonic: "E", mode: "minor", windowAgreement: 0.54 },
    };
    input.tonalResolution = input.sonicDna.tonalResolution;
    const data = adaptReportV2(input);
    expect(buildCoverTempoLabel(data, input)).toBe("93 BPM · review pulse");
    expect(buildCoverKeyLabel(input, data)).toBe("E minor · provisional");
    const narrative = reportV2Render.normalizeTempoKeyCopy(
      "Tempo and confidence metrics could not be fully determined. Tonal center remains provisional due to low window consensus.",
      input,
      data,
    );
    expect(narrative).toContain("Measured tempo signal: 93 BPM · review pulse");
    expect(narrative).toContain("Key reading: E minor");
    expect(narrative).not.toMatch(/confirmed.*(?:93 BPM|E minor)/i);
  });
});

describe("executive summary tonal-key alignment", () => {
  it("replaces competing assessment key prose with the single selected provisional tonic", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor", windowAgreement: 0.25,
    };
    const normalized = reportV2Render.normalizeTempoKeyCopy(
      "Leading key candidate: A minor; close alternative: A major. No single key is assigned.",
      input,
      adaptReportV2(input),
    );
    expect(normalized).toContain("Selected provisional key: B minor");
    expect(normalized).not.toContain("A minor");
    expect(normalized).not.toContain("A major");
  });
});

describe("tempo candidate confidence guard", () => {
  it("does not surface an explicit zero-confidence candidate in cover labels", () => {
    const input = structuredClone(partialAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      bpm: null,
      tempoCandidateBpm: 128,
      tempoConfidence: 0,
      rhythmFeatures: {
        ...input.sonicDna.rhythmFeatures,
        confidence: 0,
        tempoVerdict: { primary_candidate_bpm: 128, confirmation_status: "CANDIDATE", prominence_score: 0 },
      },
    };
    expect(reportV2Render.buildCoverTempoLabel(adaptReportV2(input), input)).toBe("Tempo pending");
  });
});

describe("Natural Earth cultural-fit map data", () => {
  it("contains real country outlines for the United States and United Kingdom", () => {
    const unitedStates = WORLD_COUNTRY_OUTLINES.find(country => country.iso === "USA");
    const unitedKingdom = WORLD_COUNTRY_OUTLINES.find(country => country.iso === "GBR");
    expect(WORLD_COUNTRY_OUTLINES.length).toBeGreaterThan(150);
    expect(unitedStates?.polygons.flat().length).toBeGreaterThan(10);
    expect(unitedKingdom?.polygons.flat().length).toBeGreaterThan(10);
  });
});

describe("v2 decision and date framing", () => {
  it("uses only the supplied release-strategy recommendation or first evidence gap", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/recommendation-fixture";
    input.assessment.releaseStrategy.recommendation = "";
    input.assessment.evidenceGaps = ["Confirm recording identifiers"];
    expect(buildNextActionLine(input)).toMatch(/confirm the recording identity.*released track version.*distributor/i);
    expect(buildNextActionLine(input)).not.toContain("Confirm recording identifiers");
  });

  it("keeps A&R NOW recommendations plain, direct and free of internal audit language", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/plain-language-fixture";
    input.assessment.releaseStrategy.recommendation = "The post-release catalogue reactivation depends on verified release-version mapping and reconciled provenance. Confirm the correct version with the distributor, then prepare new visual clips and a press story.";
    const next = buildNextActionLine(input);
    expect(next).toMatch(/Recommended next step:/);
    expect(next).toMatch(/bring the track back to listeners|correct release version|distributor/i);
    expect(next).not.toMatch(/verified|unverified|reconciled|provenance|dependency|evidence gap|telemetry|provisional/i);
  });

  it("rewrites internal audit jargon into plain artist-facing actions", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/plain-language-fixture";
    input.assessment.releaseStrategy.recommendation = "Post-release catalogue reactivation depends on verified release-version mapping and reconciled provenance. Review commercial telemetry and close the evidence gap before pitching.";
    const next = buildNextActionLine(input);
    expect(next).not.toMatch(/verified|unverified|reconciled|provenance|dependency|evidence gap|telemetry|source-attributed|operational gate/i);
    expect(next).toMatch(/bring the released track back to listeners|platform results|distributor/i);
  });

  it("rejects pre-release cover actions when a DSP link establishes post-release context", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/post-release-fixture";
    input.assessment.releaseStrategy.recommendation = "";
    input.assessment.evidenceGaps = ["Align pre-release assets and schedule the release window."];
    const next = buildNextActionLine(input);
    expect(next).toMatch(/recording identity|released track version|distributor/i);
    expect(next).not.toMatch(/pre-release|schedule the release window|release-day/i);
  });

  it("compares release date to generatedAt rather than the current clock", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2025-01-01T00:00:00.000Z";
    input.evidence.releaseDate = "2025-06-01";
    input.evidence.dspLink = "https://open.spotify.com/track/lifecycle-fixture";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-generated-date", releaseDate: "2025-06-01", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-generated-date", releaseDate: "2025-06-01", evidenceStatus: "recognized" },
    ];
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    expect(buildReleaseFramingLine(input)).toContain("Target release date");
    input.generatedAt = "2025-12-01T00:00:00.000Z";
    expect(buildReleaseFramingLine(input)).toContain("POST-RELEASE");
  });
});





describe("v2 analysis provenance", () => {
  it("keeps implementation and decoder versions out of public report copy", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.analysisVersion = "audit-engine-0.3.0";
    input.sonicDna.decoderVersion = "audiobox-1.1.0";
    expect(reportV2Render.buildAnalysisProvenanceLine(input))
      .toBe("Audio analysis details are retained with this audit record.");
    expect(reportV2Render.buildAnalysisProvenanceLine(input)).not.toMatch(/audit-engine|audiobox|decoder version/i);
    input.evidence.reportInputRecovery = "PERSISTED_AUDIT_REPLAY";
    expect(reportV2Render.buildAnalysisProvenanceLine(input)).toContain("Report regenerated from persisted audit records; no new audio analysis or A&R assessment was performed.");
    input.sonicDna.decoderVersion = null;
    expect(reportV2Render.buildAnalysisProvenanceLine(input)).not.toMatch(/decoder version|audiobox|audit-engine/i);
  });
});

describe("v2 human-reviewed vocal confirmation", () => {
  it("separates user-reviewed human-vocal confirmation from provisional mixed-master detector status", () => {
    const analysis = { analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL" };
    const review = { status: "CONFIRMED", scope: "human_vocal_presence", source: "USER_REVIEW" };
    expect(reportV2Render.buildVocalConfirmationLabel(analysis, true, review))
      .toBe("HUMAN VOCALS DETECTED · REVIEW CONFIRMED");
    expect(reportV2Render.buildVocalConfirmationLabel(analysis, true))
      .toBe("VOCAL-RANGE ACTIVITY DETECTED");
  });

  it("uses the canonical tempo value in the diagnostic panel when raw BPM differs", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.bpm = 96;
    input.sonicDna.tempoConfidence = 0.95;
    input.sonicDna.rhythmFeatures = {
      ...(input.sonicDna.rhythmFeatures || {}),
      tempoVerdict: { confirmation_status: "CONFIRMED", primary_candidate_bpm: 100, prominence_score: 0.95 },
    };
    const lines = reportV2Render.buildTempoDiagnosticLines(input).join(" ");
    expect(lines).toContain("Confirmed tempo: 100 BPM.");
    expect(lines).not.toContain("Confirmed tempo: 96 BPM.");
  });

  it("prints timestamped human listening corrections into the regenerated report checks", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.humanListeningReview = {
      reviewer: "human_listener",
      revision: 3,
      overallNotes: "The lead vocal is clear in the hook.",
      decisions: [
        { timeSeconds: 64.25, category: "vocal", decision: "correct", correctedLabel: "lead vocal", note: "Audible consonant onset." },
      ],
    };
    const checks = reportV2Render.buildHumanListeningReviewLines(input).join(" ");
    expect(checks).toContain("Human review @ 01:04 - vocal: correct (lead vocal) - Audible consonant onset.");
    expect(checks).toContain("Human listener notes: The lead vocal is clear in the hook.");
  });

  it("does not ask for identity confirmation again after explicit user review", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.humanVocalReview = {
      status: "CONFIRMED",
      scope: "human_vocal_presence",
      source: "USER_REVIEW",
    };
    const checks = reportV2Render.buildHumanListeningChecks(input).join(" ");
    expect(checks).toContain("human-vocal presence is confirmed by user review");
    expect(checks).not.toContain("Confirm by listening whether the activity is human voice or instrumentation");
  });
});


describe("reader-facing A&R report editorial standard", () => {
  it("uses concise release-date and lifecycle language without workflow status terminology", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "1982-11-30";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-editorial-date", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-editorial-date", releaseDate: "1982-11-30", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-editorial-date", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://listen.tidal.com/track/tidal-editorial-date", releaseDate: "1982-11-30", evidenceStatus: "recognized" },
    ];
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    const cover = buildCoverReleaseDateLabel(input);
    const framing = buildReleaseFramingLine(input);
    expect(cover).toBe("1982-11-30");
    expect(framing).toContain("1982-11-30");
    expect(framing).not.toMatch(/verified|unverified|reconcil|determined/i);
  });

  it("describes vocal-band activity and the practical listening action without diagnostic labels", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.vocalAndSectionPageData = {
      analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL",
      vocalPresencePct: 84.2, vocalMedianF0Hz: 174.7,
      vocalActivityIntervals: [{ startSeconds: 0, endSeconds: 8, ...testCueEvidence }],
    };
    const summary = buildVocalCadenceSummaryLine(input);
    expect(summary).toContain("Vocal-range activity detected across 84.2% of the recording");
    expect(summary).toContain("Confirm human-vocal identity by listening");
    expect(summary).not.toMatch(/PROVISIONAL|UNVERIFIED|unconfirmed|MIXED-MASTER ONLY|INFERRED/i);
  });

  it("keeps A&R positioning and marketing lifecycle copy direct and action-led", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    const positioning = buildPositioningLines(input).join(" ");
    const lifecycle = buildReleaseFramingLine(input);
    expect(positioning).not.toMatch(/PROPOSED|Provider-backed|verified|unverified|reconcil/i);
    expect(positioning).not.toMatch(/Assessment lane working direction|Proposed A&R lane|Campaign platform:/i);
    expect(positioning).toContain("A music-platform source returned the genre tag: Pop");
    expect(positioning).not.toMatch(/Tidal and Apple Music confirms|Tidal also supplying the same classification/i);
    expect(lifecycle).not.toMatch(/verified|unverified|reconcil|DETERMINED/i);
  });
});


describe("Human Nature tonal-key report consistency", () => {
  it("uses the operator-reviewed key in the executive summary instead of the signal-only candidate", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "E", mode: "minor", humanReview: null, windowAgreement: 0.31,
      humanReview: { tonic: "D", mode: "major", relativeMinor: "B", source: "operator_review", reviewedAt: "2026-12-16T22:00:00.000Z" },
    };
    input.sonicDna = { ...input.sonicDna, tonalResolution: input.tonalResolution };
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).toContain("Human-reviewed song key: D major.");
    expect(summary).toContain("Signal-only key-window agreement: 31%");
    expect(summary).not.toContain("Provisional song key: E minor");
  });

  it("keeps the Page 4 regional A&R recommendations on the human-reviewed key, not stale signal candidates", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "E", mode: "minor", windowAgreement: 0.31,
      candidates: [{ tonic: "E", mode: "minor" }, { tonic: "D", mode: "major" }],
      humanReview: { tonic: "D", mode: "major", relativeMinor: "B", source: "operator_review", reviewedAt: "2026-12-16T22:00:00.000Z" },
    };
    input.sonicDna = { ...input.sonicDna, key: "E", mode: "minor", tonalResolution: input.tonalResolution };
    const mandatoryArNarrative = reportV2Render.buildMandatoryArAnswerLines(input).join(" ");
    expect(mandatoryArNarrative).toContain("Human-reviewed song key: D major");
    expect(mandatoryArNarrative).not.toContain("Human-reviewed key: D major");
    expect(mandatoryArNarrative).not.toContain("signal-only estimator remains candidate");
    const narrative = reportV2Render.buildAandRCreativeLines(input).join(" ");
    const pageKeyDiagnostics = reportV2Render.buildKeyDiagnosticLines(input).join(" ");
    expect(narrative).toContain("Human-reviewed song key: D major");
    expect(narrative).not.toContain("Competing key readings");
    expect(narrative).not.toContain("too close to assign one key");
    expect(narrative).not.toContain("E minor");
    expect(pageKeyDiagnostics).toContain("Human-reviewed song key: D major.");
    expect(pageKeyDiagnostics).not.toContain("Competing key readings");
    expect(pageKeyDiagnostics).not.toContain("too close to assign one key");
    expect(pageKeyDiagnostics).not.toContain("E minor");
  });

  it("preserves a valid operator key review stored in Sonic DNA when the top-level resolver projection omits it", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const reviewed = {
      tonic: "D", mode: "major", relativeMinor: "B", source: "operator_review",
      reviewedAt: "2026-12-16T22:00:00.000Z",
    };
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "E", mode: "minor", windowAgreement: 0.31,
      candidates: [{ tonic: "E", mode: "minor" }, { tonic: "D", mode: "major" }],
    };
    input.sonicDna = {
      ...input.sonicDna,
      key: "E", mode: "minor",
      tonalResolution: { ...input.tonalResolution, humanReview: reviewed },
    };

    const data = adaptReportV2(input);
    expect(data.tonalResolution?.humanReview).toEqual(reviewed);
    expect(buildCoverKeyLabel(input, data)).toContain("D major · human-reviewed");
    expect(buildRecordingOverviewKeyLabel(data)).toContain("D major · human-reviewed");
    expect(buildAandRCreativeLines(input).join(" ")).toContain("Human-reviewed song key: D major");
    expect(reportV2Render.buildMandatoryArAnswerLines(input).join(" ")).toContain("Human-reviewed song key: D major");
    expect(reportV2Render.buildKeyDiagnosticLines(input).join(" ")).toContain("Human-reviewed song key: D major.");
  });

  it("removes superseded plural key-reading claims from Page 4 regional recommendations while preserving the operator-reviewed reference", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const reviewed = {
      tonic: "D", mode: "major", relativeMinor: "B", source: "operator_review",
      reviewedAt: "2026-12-16T22:00:00.000Z",
    };
    input.evidence = { ...input.evidence, fixture: false };
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "E", mode: "minor",
      candidates: [{ tonic: "E", mode: "minor" }, { tonic: "D", mode: "major" }],
    };
    input.sonicDna = {
      ...input.sonicDna,
      tonalResolution: { ...input.tonalResolution, humanReview: reviewed },
    };
    input.assessment = {
      ...input.assessment,
      risks: [
        "Competing key readings: E minor. These readings are too close to assign one key. Listen for melodic resolution before setting key metadata.",
        "Vocal identity remains a listening-review item; confirm human-vocal presence before commissioning vocal-led edits.",
      ],
    };

    const recommendations = buildPredictiveOutlookBlocks({
      generatedAt: "2026-12-21T00:00:00.000Z",
      evidence: input.evidence,
      sonicDna: input.sonicDna,
      assessment: input.assessment,
      tonalResolution: input.tonalResolution,
    }).find(block => block.label === "A&R RECOMMENDATIONS")?.value ?? "";

    expect(recommendations).toContain("Human-reviewed song key: D major");
    expect(recommendations).not.toContain("Human-reviewed key: D major");
    expect(recommendations).not.toContain("Competing key readings");
    expect(recommendations).not.toContain("E minor");
    expect(recommendations).toContain("Vocal identity remains a listening-review item");
  });

  it("prints one selected provisional key and the listening action without alternatives", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor",
      candidates: [
        { tonic: "B", mode: "minor", bootstrapShare: 0.386719, windowAgreement: 0.3125 },
        { tonic: "E", mode: "minor", bootstrapShare: 0.375, windowAgreement: 0.125 },
      ],
      bootstrapShare: 0.386719, windowAgreement: 0.3125, runnerUpMargin: 0.000178,
    };
    const lines = reportV2Render.buildKeyDiagnosticLines(input).join(" ");
    expect(lines).toContain("Provisional song key: B minor.");
    expect(lines).not.toContain("E minor");
    expect(lines).not.toContain("D major");
    expect(lines).toContain("not a confirmed key");
  });
});

describe("v2 tonal listening-check reconciliation", () => {
  it("replaces stale key names in human listening checks with the single canonical resolver selection", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = {
      status: "PROVISIONAL",
      tonic: "B",
      mode: "minor",
      candidates: [
        { tonic: "B", mode: "minor", score: 1.178903, bootstrapShare: 0.386719, windowAgreement: 0.3125 },
        { tonic: "E", mode: "minor", score: 1.178693, bootstrapShare: 0.375, windowAgreement: 0.125 },
      ],
      bootstrapShare: 0.386719,
      windowAgreement: 0.3125,
      runnerUpMargin: 0.000178,
      thresholds: { minBootstrapShare: 0.8, minWindowAgreement: 0.7, minRunnerUpMargin: 0.025 },
      reasonCodes: ["LOW_WINDOW_CONSENSUS","LOW_BOOTSTRAP_CONSENSUS","LOW_RUNNER_UP_MARGIN"],
    };
    input.sonicDna = {
      ...input.sonicDna,
      harmonicFeatures: {
        ...input.sonicDna.harmonicFeatures,
        windowConsensus: { winner: "A:major", windowCount: 16, observedAgreement: 0.375 },
        independentEstimator: { key: "A", mode: "major", score: 0.69825, method: "goertzel_pitch_frequency_bank" },
      },
    };
    input.assessment.listeningChecks = [
      "Compare the mix in both E-minor and D-major tonalities to determine which key best supports the melodic content."
    ];
    const checks = reportV2Render.buildHumanListeningChecks(input);
    expect(checks.join(" ")).toContain("Review the provisional B minor reading alongside alternative candidate readings E minor.");
    expect(checks.join(" ")).not.toContain("D major");
    const diagnostics = reportV2Render.buildKeyDiagnosticLines(input).join(" ");
    expect(diagnostics).toContain("Provisional song key: B minor.");
    expect(diagnostics).not.toContain("E minor");
    expect(diagnostics).not.toContain("Secondary harmonic-window reading");
    expect(diagnostics).not.toContain("Independent pitch-frequency reading");
    expect(diagnostics).toContain("Action: listen for melodic resolution and bass-root movement");
  });
});

describe("v2 zero-confidence cover decision context", () => {
  it("keeps the withheld-conclusions statement inside the cover summary's 48-word limit", () => {
    const input = structuredClone(ambiguousAudioFixture) as any;
    input.assessment.confidence = 0;
    input.assessment.executiveSummary = [
      "The recording is a 128 BPM high-energy Afrobeats release.",
      "The track has 24000 streams, strong market demand and high commercial potential.",
      "Verified 24000 monthly listeners prove the campaign is commercially successful.",
    ].join(" ");
    const summary = reportV2Render.buildExecutiveSummary(input);
    const coverCopy = summary.split(/\\s+/).slice(0, 48).join(" ");
    expect(coverCopy).toContain("A&R decision: The available material does not support a track-specific recommendation.");
    expect(coverCopy).not.toMatch(/128\\s*BPM|Afrobeats|24000 streams|market demand|commercial potential/i);
  });
});


describe("executive report page allocation", () => {
  it("places the regional atlas on page 4, SWOT on page 5 and the 3D arrangement comparison on page 8 without changing tier lengths", () => {
    const fullTitles = buildReportSectionTitles(philloAuditInput, "full");
    expect(fullTitles).toHaveLength(11);
    expect(fullTitles[3]).toBe("A&R positioning and regional market");
    expect(fullTitles[4]).toBe("Creative strengths, risks and SWOT");
    expect(fullTitles[7]).toBe("Original master and proposed arrangement comparison");

    const sampleTitles = buildReportSectionTitles(philloAuditInput, "sample");
    expect(sampleTitles).toHaveLength(6);
    expect(sampleTitles[3]).toBe("A&R positioning and regional market");
  });
});

describe("v2 production page chart clearance", () => {
  it("keeps the complete evidence chart visible when production guidance and listening checks are verbose", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.productionArrangementGuidance = Array.from({ length: 24 }, (_, index) =>
      "Production note " + index + ". Review the measured arrangement transition, preserve the vocal pocket, check low-frequency translation, and confirm the ending against the approved master."
    ).join(" ");
    input.assessment.listeningChecks = Array.from({ length: 18 }, (_, index) =>
      "Listening check " + index + ". Confirm the observation by timestamp on the approved master and record the evidence before external use."
    );
    const full = await generateAuditReportV2(input, "full");
    expect((await PDFDocument.load(full)).getPageCount()).toBe(11);
  });
});

describe("v2 identity chart layout under long provider provenance", () => {
  it("keeps all eight identity rows and the evidence chart inside the approved sample page allocation", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.metadataSourcesChecked = Array.from({ length: 24 }, (_, index) => "provider_source_" + index);
    input.evidence.sourceProviders = Array.from({ length: 24 }, (_, index) => "provider_source_" + index);
    input.evidence.platformCoverage = "Provider coverage summary requiring complete source attribution. ".repeat(10);
    expect(buildIdentityReconciliationRows(input)).toHaveLength(8);
    const sample = await generateAuditReportV2(input, "sample");
    expect((await PDFDocument.load(sample)).getPageCount()).toBe(6);
  });
});

describe("DSP playlist matrix evidence provenance", () => {
  it("keeps proposed matrix rows linked only to their declared assessment evidence", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const panel = chartsForSection(input, "Promotion and campaign strategy")[0];
    expect(panel).toMatchObject({ evidenceClass: "inferred" });
    expect(panel).not.toHaveProperty("inferred");
    expect(panel?.evidenceRefs?.every(ref => ref.startsWith("assessment.") || ref.startsWith("marketPlacement."))).toBe(true);
    expect(chartEvidenceIntegrityErrors(panel!)).toEqual([]);
    const timeline = chartsForSection(input, "30 / 60 / 90-day execution plan")[0];
    expect(["assessment-derived", "inferred"]).toContain(timeline?.evidenceClass);
    expect(timeline?.evidenceRefs?.every(ref => ref.startsWith("assessment.") || ref.startsWith("evidence."))).toBe(true);
    expect(chartEvidenceIntegrityErrors(timeline!)).toEqual([]);
  });
});

describe("canonical arrangement boundaries in the report adapter", () => {
  it("keeps unreviewed role hypotheses separate from chronological boundary labels", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.vocalAndSectionPageData = {
      arrangementAnalysis: {
        sections: [
          { label: "Verse 2", displayLabel: "Verse 7", startSeconds: 8, endSeconds: 16 },
          { label: "Intro", displayLabel: "Intro", startSeconds: 0, endSeconds: 8 },
          { label: "Chorus 4", displayLabel: "Chorus 9", startSeconds: 16, endSeconds: 24 },
          { label: "Verse 8", displayLabel: "Verse 12", startSeconds: 24, endSeconds: 32 },
        ],
      },
    };
    const adapted = adaptReportV2(input);
    expect(adapted.structure?.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4",
    ]);
    expect(adapted.structure?.map(section => section.candidateRole)).toEqual([
      "Intro", "Verse 1", "Chorus 1", "Verse 2",
    ]);
    expect(adapted.structure?.every(section => section.roleEvidenceComplete === false)).toBe(true);
  });
});

describe("market positioning evidence boundaries", () => {
  it("does not turn audio-only genre inference into a platform or market positioning claim", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.genre = null;
    input.evidence.metadataSourcesChecked = [];
    input.evidence.providerResponses = [];
    input.evidence.catalogSources = [];
    input.evidence.fieldProvenance = {};
    input.evidence.reconciliation = { reconciledFields: [], conflicts: [] };
    input.assessment.aAndRPositioning = { primaryLane: "", adjacentLanes: [], rationale: "" };
    input.assessment.laneHypotheses = [];
    input.assessment.laneHypothesis = "";
    input.assessment.positioningBasis = "";
    input.sonicDna.genreClassification = { primaryGenre: "Afrobeats", genres: [{ label: "Afrobeats" }] };
    const positioning = reportV2Render.buildPositioningLines(input).join(" ");
    expect(positioning).not.toContain("Afrobeats");
    expect(positioning).not.toContain("A music-platform source returned the genre tag");
  });
});

describe("report domain separation", () => {
  it("prints the Page 4 next-market-decision heading only once", () => {
    const market = reportV2Render.buildMarketStrategyAnswerLines(philloAuditInput).join(" ");
    expect((market.match(/Next market decision:/g) ?? [])).toHaveLength(1);
  });

  it("keeps creative A&R, market strategy and catalogue context in distinct answer groups", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const creative = reportV2Render.buildAandRCreativeLines(input).join(" ");
    const market = reportV2Render.buildMarketStrategyAnswerLines(input).join(" ");
    const catalogue = reportV2Render.buildCatalogueAnswerLines(input).join(" ");
    expect(creative).toMatch(/Sonic and groove assessment|Arrangement development assessment|Production craft assessment/);
    expect(creative).not.toContain("LANE CONSTELLATION");
    expect(creative).not.toMatch(/\b\d{2,3}\s*BPM\b|\bLUFS\b|\bRMS\b|release date|playlist|territory|campaign budget/i);
    expect(market).toMatch(/Creative lane|Audience and territory|Campaign strategy|Next market decision/);
    expect(market).not.toMatch(/\b\d{2,3}\s*BPM\b|\bLUFS\b|\bRMS\b|dBFS|spectral centroid/i);
    expect(catalogue).toMatch(/Release context/);
    expect(catalogue).not.toMatch(/\b\d{2,3}\s*BPM\b|\bLUFS\b|\bRMS\b|dBFS/i);
  });
});

it("makes the post-release priorities specific and dependent on approved evidence", () => {
  const priorities = reportV2Render.buildReleasePrioritiesLine(philloAuditInput);
  expect(priorities).toMatch(/EP\/album version/i);
  expect(priorities).toMatch(/ISRC\/UPC/i);
  expect(priorities).toMatch(/rights, credits and master delivery/i);
  expect(priorities).not.toMatch(/hook-reviewed edits|curator\/press shortlist/i);
});

describe("Phillo Page 6 lane constellation", () => {
  it("puts every proposed creative lane in the first visible market-strategy line", () => {
    const input = structuredClone(philloAuditInput) as any;
    const lines = reportV2Render.buildMarketStrategyAnswerLines(input);
    expect(reportV2Render.buildAandRCreativeLines(input).join(" ")).not.toContain("LANE CONSTELLATION");
    expect(lines[0]).toContain("LANE CONSTELLATION");
    expect(lines[0]).toContain("Afro Soul");
    expect(lines[0]).toContain("Afro-R&B");
    expect(lines[0]).toContain("Highlife");
    expect(lines[0]).toContain("R&B");
    expect(lines[0]).toMatch(/hypotheses.*not evidence of audience demand or commercial performance/i);
    expect(lines[0]).toContain("not corroborated across platform records");
    expect(lines[0]).toContain("research cue, not a confirmed lane");
  });
});

describe("v2 evidence-led commercial strategy separation", () => {
  it("renders only supported business evidence and keeps signal measurements out of commercial strategy", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.marketPlacement = {
      isrcCoverage: { status: "RESOLVED", isrc: "NGABC2600001", resolvedVia: "musicbrainz", linkedReleasesCount: 2, matchedPlatforms: ["musicbrainz", "spotify"], catalogPresenceTier: "MULTI_PLATFORM" },
      commercialStrategy: {
        marketVerdict: "PROPOSED", releaseDateVerdict: "DETERMINED", releaseLifecycle: "POST_RELEASE",
        primaryLane: { label: "Afrobeats", verdict: "PROPOSED", rationale: "Tempo and metadata" },
        adjacentLanes: [{ label: "Afro-fusion", verdict: "PROPOSED" }],
        audienceContexts: ["Mood-led late-evening context hypothesis."],
        shortFormAngles: ["Audition excerpt 00:42–00:54."],
        playlistPitchHooks: ["Pitch the reconciled Afrobeats lane."],
        readinessActions: ["Resolve the EP-versus-album metadata variant."],
        syncFit: { status: "BLOCKED", rationale: "Rights clearance remains unverified." },
        kpis: [{ metric: "Metadata parity", target: "100%", verification: "Compare source records." }],
      },
    };
    const commercialLines = buildCommercialStrategyLines(input);
    expect(commercialLines).toHaveLength(5);
    expect(commercialLines.join(" ")).toContain("Commercial plan: PROPOSED");
    expect(commercialLines.join(" ")).toContain("Creative lane to research: Afrobeats");
    expect(commercialLines.join(" ")).toContain("Afro-fusion");
    expect(commercialLines.join(" ")).toContain("Territory ranking withheld");
    expect(commercialLines.join(" ")).not.toContain("Specific:");
    expect(commercialLines.join(" ")).toMatch(/sync/i);
    expect(commercialLines.join(" ")).not.toMatch(/\b(?:BPM|LUFS|RMS|dBFS)\b|spectral|vocal activity/i);
    expect(commercialLines.join(" ")).not.toContain("100%");
    expect(commercialLines.join(" ")).not.toMatch(/streams:\s*\d+|listeners:\s*\d+|revenue:\s*\$?\d+/i);
    expect(reportV2Render.buildReportSectionTitles(input,"full")).not.toContain("Label and partner fit");
    expect(reportV2Render.buildReportSectionTitles(input,"full")).toContain("Release recommendation and evidence summary");
    const sample = await generateAuditReportV2(input, "sample");
    const full = await generateAuditReportV2(input, "full");
    expect((await PDFDocument.load(sample)).getPageCount()).toBe(6);
    expect((await PDFDocument.load(full)).getPageCount()).toBe(11);
  });
});

describe("commercial strategy fallback", () => {
  it("keeps the telemetry boundary visible when no structured commercial strategy was supplied", () => {
    const input = { evidence: {}, assessment: { commercialRead: { marketability: "undetermined" } } } as any;
    const lines = buildCommercialStrategyLines(input);
    expect(lines.join(" ")).toContain("Marketability and campaign performance are not scored without attributable telemetry.");
  });
});

describe("v2 identity reconciliation table data", () => {
  it("keeps conflicts visible and uses only supplied field provenance", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.sources = [];
    input.evidence.fieldProvenance = { artist: "apple_music" };
    input.evidence.reconciliation = {
      conflicts: [{ field: "album", values: ["Fixture EP", "Alternate EP"] }],
      reconciledFields: ["title"]
    };
    const rows = buildIdentityReconciliationRows(input);
    expect(rows.find((row: any) => row.field === "Artist"))
      .toMatchObject({ value: "Fixture Artist", status: "Source-returned", source: "Apple Music" });
    expect(rows.find((row: any) => row.field === "Track"))
      .toMatchObject({ value: "Fixture Track", status: "Cross-checked", source: "unavailable" });
    expect(rows.find((row: any) => row.field === "Album"))
      .toMatchObject({ value: "Fixture EP vs Alternate EP", status: "Conflict" });
    expect(rows.find((row: any) => row.field === "Release code"))
      .toMatchObject({ value: "Unavailable", status: "Unavailable" });
  });
});

describe("v2 report limitation disclosure", () => {
  it("removes internal disabled/not-performed vocal status notices without adding a vocal-analysis claim", () => {
    const lines = reportV2Render.publicReportLimitations([
      "Vocal analysis is temporarily disabled to keep the audit worker within its memory limit.",
      "Vocal presence/absence is unknown and is not inferred.",
      "No vocal conclusion is available because the separation model did not complete.",
      "Learned audio model: disabled.",
      "Rights clearance remains pending.",
      "The supplied master has an unresolved identity conflict."
    ]);
    expect(lines).toEqual([
      "Rights clearance remains pending.",
      "The supplied master has an unresolved identity conflict."
    ]);
  });

  it("keeps unrelated limitations while suppressing only internal vocal/model state", () => {
    const lines = reportV2Render.publicReportLimitations([
      "No valid timestamped energy series was supplied.",
      "Vocal analysis was not performed.",
      "Commercial performance data was not supplied."
    ]);
    expect(lines).toEqual([
      "No valid timestamped energy series was supplied.",
      "Commercial performance data was not supplied."
    ]);
  });
});

describe("v2 DSP playlist provider diagnostics", () => {
  it("reports playlist research limitations without exposing provider diagnostics", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.playlistDiscovery = {
      status: "unavailable",
      outcomes: [
        { provider: "spotify", status: "unavailable", reason: "Spotify catalog request failed with HTTP 403" },
        { provider: "apple_music", status: "not_configured", reason: "Apple Music developer token is not configured." }
      ]
    };
    const lines = reportV2Render.buildPlaylistProviderStatusLines(input);
    expect(lines).toEqual(["Playlist search unavailable; no target is asserted."]);
    const disclosure = lines.join(" ");
    expect(disclosure).not.toContain("Spotify");
    expect(disclosure).not.toContain("Apple Music");
    expect(disclosure).not.toContain("HTTP 403");
    expect(disclosure).not.toContain("developer token");
    const rendered = reportV2Render.buildPlaylistArchetypesDisclosureLine(input);
    expect(rendered).toMatch(/^No playlist category is selected/i);
    expect(rendered).not.toContain("A music-platform search could not be completed");
    expect(reportV2Render.completeCardCopy(rendered,200)).toMatch(/^No playlist category is selected/i);
    expect(rendered.length).toBeLessThanOrEqual(200);
  });

  it("does not claim playlist discovery ran when no provider outcome was persisted", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.playlistDiscovery = null;
    const lines = reportV2Render.buildPlaylistProviderStatusLines(input);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("Playlist discovery not run");
    expect(lines[0]).toContain("no playlist target is asserted");
  });

  it("does not label a successful no-match response as provider failure", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.playlistDiscovery = {
      outcomes: [{ provider: "spotify", status: "no_matches", reason: "No matching public playlist metadata was returned." }]
    };
    expect(reportV2Render.buildPlaylistProviderStatusLines(input)).toEqual([]);
  });
});

describe("v2 cover tempo label", () => {
  it("shows the nominal middle tempo from a 46/92/184 octave vote without implying confirmation", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      bpm: null,
      tempoCandidateBpm: 92,
      tempoConfidence: 0.42,
      rhythmFeatures: {
        ...input.sonicDna.rhythmFeatures,
        tempoVerdict: {
          primary_candidate_bpm: 92,
          octave_alternatives: [46, 184],
          confirmation_status: "CANDIDATE",
          reason_codes: ["OCTAVE_METRICAL_AMBIGUITY"],
        },
      },
    };
    const data = adaptReportV2(input);
    expect(buildCoverTempoLabel(data, input)).toBe("92 BPM · review pulse");
  });
});

describe("v2 detector diagnostics", () => {
  it("does not promote legacy detector candidates into the canonical tempo diagnostic", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, bpm: null, tempoCandidateBpm: null, tempoConfidence: 0, rhythmFeatures: {
      method: "high_frequency_transient_autocorrelation",
      candidateScores: [{ bpm: 96, score: 0.8123 }, { bpm: 192, score: 0.4012 }],
      candidateBpms: [96, 192],
      confidence: 0.7134, alternateTempo: 192, beatGridStatus: "tentative",
      beatTimesSeconds: [0.1, 0.72, 1.35], windowConsensus: { winner: "96", windowCount: 4, observedAgreement: 0.75 },
      independentEstimator: { bpm: 95.8, score: 0.6234 },
      abstentionReason: "Window stability did not meet the reporting gate."
    }};
    const lines = reportV2Render.buildTempoDiagnosticLines(input).join(" ");
    expect(lines).toContain("A stable tempo reading could not be established from the recording.");
    expect(lines).not.toContain("96 BPM");
    expect(lines).not.toContain("192 BPM");
    expect(lines).not.toMatch(/confidence|score|probability|detector/i);
    expect(lines).toContain("The pulse is consistent across the analysed sections.");
    expect(lines).not.toContain("observed agreement");
    expect(lines).not.toMatch(/calibrated|Goertzel|harmonic|FFT/i);
  });

  it("keeps Page 10 tempo copy on the canonical voting-matrix candidate when legacy candidate arrays disagree", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, bpm: null, tempoCandidateBpm: 40, tempoConfidence: 0.1466, rhythmFeatures: {
      method: "canonical_tempo_voting_matrix",
      candidateBpms: [40, 49, 50, 51],
      candidateScores: [{ bpm: 40, score: 0.91 }, { bpm: 49, score: 0.82 }, { bpm: 50, score: 0.79 }, { bpm: 51, score: 0.76 }],
      confidence: 0.1466,
      tempoVerdict: {
        confirmation_status: "CANDIDATE",
        primary_candidate_bpm: 100,
        prominence_score: 0.1466,
        explanation: "Transient prominence is below the confirmation threshold."
      }
    }};
    const lines = reportV2Render.buildTempoDiagnosticLines(input).join(" ");
    expect(lines).toContain("Tempo candidate: 100 BPM;");
    expect(lines).not.toContain("Candidate tempo readings:");
    expect(lines).not.toContain("40 BPM");
    expect(lines).not.toContain("49 BPM");
    expect(lines).not.toContain("50 BPM");
    expect(lines).not.toContain("51 BPM");
  });

  it("renders plain-language song-key possibilities and abstention", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, harmonicFeatures: {
      method: "fft_harmonic_chroma_ensemble", confidence: 0.8123, segmentAgreement: 0.7,
      analysisWindows: 5, tuningCents: -12.4, tuningEvidenceWindows: 4,
      topCandidates: [{ key: "A", mode: "minor", score: 0.71 }, { key: "C", mode: "major", score: 0.43 }],
      independentEstimator: { key: "C", mode: "major", score: 0.51, margin: 0.08 },
      independentEstimatorDisagrees: true, relativeMajorMinorAmbiguity: true,
      limitation: "Independent estimators disagree; no single key is asserted."
    }};
    const lines = reportV2Render.buildKeyDiagnosticLines(input).join(" ");
    expect(lines).toContain("Confirmed song key: A minor.");
    expect(lines).toContain("Use this key when reviewing melodic resolution and arrangement changes.");
    expect(lines).not.toContain("Tuning offset");
    expect(lines).not.toMatch(/Goertzel|score|margin|confidence|harmonic|FFT/i);
    expect(lines).toContain("A secondary pitch-frequency reading differs; the confirmed key is retained from the window-consensus result.");
    expect(lines).not.toContain("relative major/minor pair");
    expect(lines).not.toContain("no single key is asserted");
  });
});

describe("v2 chart reconciliation with sanitized assessment data", () => {
  it("uses the same once-sanitized risk set for reconciliation and rendered chart rows", async () => {
    const input = structuredClone(ambiguousAudioFixture) as any;
    if (input.sonicDna && typeof input.sonicDna === "object") input.sonicDna.tempoConfidence = 0;
    input.assessment = {
      ...input.assessment,
      confidence: 0,
      limitations: [
        ...(Array.isArray(input.assessment.limitations) ? input.assessment.limitations : []),
        "Vocal analysis: Not performed - Vocal analysis is temporarily disabled to keep the audit worker within its memory limit.",
        "Vocal presence/absence is unknown and is not inferred.",
        "No vocal conclusion is available because the separation model did not complete.",
        "Learned audio model: disabled.",
        "Detection model status: disabled."
      ],
      executiveSummary: [
        "The recording is a 128 BPM high-energy Afrobeats release.",
        "The track has 24000 streams, strong market demand and high commercial potential.",
        "Verified 24000 monthly listeners prove the campaign is commercially successful.",
        "Further listening and source verification are required before any external decision."
      ].join(" ")
    };
    input.evidence = {
      ...input.evidence,
      playlistDiscovery: {
        status: "partial",
        outcomes: [
          { provider: "spotify", status: "unavailable", reason: "Spotify catalog request failed with HTTP 403" },
          { provider: "apple_music", status: "not_configured", reason: "Apple Music developer token is not configured." }
        ]
      }
    };

    const bytes = await generateAuditReportV2({ ...input, generatedAt: "2026-11-20T00:00:00.000Z" }, "full");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(11);
  });
});

describe("v2 gated report pages", () => {
  it("provides a useful positioning decision panel when no lane evidence exists", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.laneHypotheses = [];
    input.assessment.adjacentLanes = [];
    input.evidence.genre = null;
    const lines = buildPositioningLines(input);
    expect(lines).toEqual([]);
  });

  it("omits market, Sonic DNA and moments pages for the Phillo/Stunixx low-confidence reference fixture", async () => {
    const input = structuredClone(ambiguousAudioFixture) as any;
    input.evidence = { ...input.evidence, artist: "Stunixx", title: "Phillo", album: null, isrc: null, upc: null, label: null,
      reconciliation: { conflicts: [{ field: "album", values: ["Hole-Hearted - EP", "Hole-Hearted"] }] } };
    const pdf = await PDFDocument.load(await generateAuditReportV2(input));
    expect(pdf.getPageCount()).toBe(6);
  });

  it("keeps a complete evidence-rich sample at nine pages without dropping gated evidence", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, tempoConfidence: .9, keyConfidence: .9, keySegmentAgreement: .9, energyConfidence: .9,
      structure: [{ label: "Intro", startSeconds: 0, endSeconds: 12, ...testSectionEvidence }],
      energyOverTime: [{ timeSeconds: 0, value: 20 }, { timeSeconds: 12, value: 70 }],
      sonicDnaAxes: Object.fromEntries(["Rhythm", "Harmony", "Texture", "Vocal", "Space"].map(name => [name, { score: 70 }])),
      flaggedMoments: [{ timestampSeconds: 12, title: "Hook entry", note: "Synthetic test observation", tag: "Strength" }] };
    input.evidence.verifiedComparables = [{ title: "Fixture Comparable", year: 2024, lane: "Fixture lane", similarity: 75, basis: "Test basis", source: "fixture source" }];
    const pdf = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    expect(pdf.getPageCount()).toBe(6);
    expect(pdf.getForm().getFields().map(field => field.getName())).not.toContain("ar_notes");
  });

  it("keeps the five narrative pages and only evidence-supported deep dives", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    const pdf = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(pdf.getPageCount()).toBe(11);
  });

  it("keeps the five narrative pages after page 9 and omits unsupported analytical stub pages", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, sonicDnaAxes: null, sonicAxes: null, energyOverTime: null, energySeries: null,
      bpm: null, tempoBpm: null, key: null, musicalKey: null, energy: null, rmsEnergy: null, rmsLevelDbfs: null, loudnessLufs: null, tonalResolution: null };
    input.tonalResolution = { status: "UNAVAILABLE", tonic: null, mode: null, reasonCodes: ["INSUFFICIENT_TONAL_EVIDENCE"], candidates: [] };
    input.assessment = { ...input.assessment, headlineScore: null, scoreDrivers: [], executionTimeline: [] };
    input.realMasterContract = null;
    const pdf = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(pdf.getPageCount()).toBe(11);
  });

  it("keeps expanded narrative content on its five allocated pages", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.executiveSummary = Array(3).fill(input.assessment.executiveSummary).join(" ");
    input.assessment.strengths = [...input.assessment.strengths, ...Array(5).fill(
      "The arrangement offers a clear opportunity for a human A&R reviewer to test the hook, vocal performance, production balance and listener context against the submitted master."
    )];
    input.assessment.risks = [...input.assessment.risks, ...Array(5).fill(
      "A release decision still requires rights clearance, delivery confirmation, approved final master and source-attributed commercial reporting."
    )];
    const pdf = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(pdf.getPageCount()).toBe(11);
  });

  it("adds only the analytical pages supported by optional evidence", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      structure: [{ label: "Intro", startSeconds: 0, endSeconds: 12, ...testSectionEvidence }],
      energyOverTime: [{ timeSeconds: 0, value: 20 }, { timeSeconds: 12, value: 70 }],
      sonicDnaAxes: Object.fromEntries(["Rhythm", "Harmony", "Texture", "Vocal", "Space"].map(name => [name, { score: 70 }])),
      flaggedMoments: [{ timestampSeconds: 12, title: "Hook entry", note: "Synthetic test observation", tag: "Strength" }]
    };
    input.evidence.verifiedComparables = [{ title: "Fixture Comparable", year: 2024, lane: "Fixture lane", similarity: 75, basis: "Test basis", source: "fixture source" }];
    const pdf = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(pdf.getPageCount()).toBe(11);
  });

  it("omits every gated page for a minimal audio-only fixture", async () => {
    const input = { ...metadataOnlyFixture, evidence: { fixture: true, auditType: "AUDIO-ONLY", artist: null, title: null }, sonicDna: { provenance: "fixture", bpm: null, key: null, mode: null, tempoConfidence: 0, keyConfidence: 0 } };
    expect((await PDFDocument.load(await generateAuditReportV2(input as any))).getPageCount()).toBe(6);
  });
});

describe("Page 3 vocal arrangement snapshot integration", () => {
  it("renders the signal-derived vocal timeline and KPI data without changing Sample or Full page allocations", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 180,
      channels: 2,
      vocalArrangementAnalysis: {
        provenance: "SIGNAL_DERIVED_FROM_UPLOADED_MASTER",
        analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL",
        frameCueContributions: [{startSeconds:18,endSeconds:18.5,verdict:"vocal_like",activeFamilies:["f0","formant"],cues:testCueEvidence.cueContributions}],
        analysisStatus: "MEASURED_SIGNAL",
        vocalActivityStatus: "SIGNAL_ACTIVITY_DETECTED",
        vocalPresencePct: 34.2,
        vocalBandEnergyDbfs: -22.4,
        vocalMedianF0Hz: 218.5,
        vocalF0RangeHz: { p10: 142.2, p90: 388.1 },
        vocalActivityIntervals: [
          { startSeconds: 18, endSeconds: 47, ...testCueEvidence },
          { startSeconds: 72, endSeconds: 109, ...testCueEvidence },
          { startSeconds: 131, endSeconds: 159, ...testCueEvidence }
        ],
        inferredSections: [
          { index: 1, label: "Intro", startSeconds: 0, endSeconds: 18, provisional: true, ...testSectionEvidence },
          { index: 2, label: "Verse 1", startSeconds: 18, endSeconds: 72, provisional: true, ...testSectionEvidence },
          { index: 3, label: "Chorus", startSeconds: 72, endSeconds: 131, provisional: true, ...testSectionEvidence },
          { index: 4, label: "Outro", startSeconds: 131, endSeconds: 180, provisional: true, ...testSectionEvidence }
        ],
        detectedTransitions: [
          { id: "T1", timestampSeconds: 18, fromLabel: "Intro", toLabel: "Verse 1", reason: "Vocal onset" },
          { id: "T2", timestampSeconds: 72, fromLabel: "Verse 1", toLabel: "Chorus", reason: "Energy rise" },
          { id: "T3", timestampSeconds: 131, fromLabel: "Chorus", toLabel: "Outro", reason: "Vocal offset" }
        ],
        analysisReason: "Window-derived mid-band activity; not proof of human vocals.",
        labelBasis: "Provisional labels from windowed novelty, RMS, chroma and vocal-band changes."
      },
      vocalFeatures: {
        ...input.sonicDna.vocalFeatures,
        vocalPresencePct: 34.2,
        vocalActivityStatus: "SIGNAL_ACTIVITY_DETECTED"
      }
    };
    input.vocalAndSectionPageData = input.sonicDna.vocalArrangementAnalysis;
    const titles = reportV2Render.buildReportSectionTitles(input, "sample");
    const geometry = reportV2Render.snapshotPage3LayoutContract();
    expect(geometry.pageNumber).toBe(3);
    expect(geometry.vocalTop).toBeGreaterThan(geometry.vocalBottom);
    expect(geometry.vocalBottom).toBeGreaterThan(geometry.overviewTop);
    expect(geometry.keyMapHeight).toBe(124);
    expect(geometry.vocalModuleHeight).toBe(435);
    expect(geometry.overviewHeight).toBe(58);
    expect(geometry.overviewBottom).toBeGreaterThan(42);
    expect(titles[2]).toBe("Sonic identity and track snapshot");
    expect(titles[3]).toBe("A&R positioning and regional market");
    expect(reportV2Render.buildExecutiveSummary(input)).toContain("0:18–0:47");
    expect(reportV2Render.buildVocalCadenceSummaryLine(input)).toContain("0:18–0:47");
    const swotSmart = reportV2Render.buildSwotSmartLines(input).join(" ");
    expect(swotSmart).not.toContain("0:18");
    expect(swotSmart).not.toContain("T1 0:18");
    expect(swotSmart).not.toContain("Full-mix vocal-band activity was detected across 34.2% of the recording");
    expect(reportV2Render.buildVocalCadenceSummaryLine(input)).toContain("34.2%");
    expect(reportV2Render.buildMandatoryArAnswerLines(input)[1]).toContain("4 blocks remain unclassified");
    expect(reportV2Render.buildMandatoryArAnswerLines(input)[1]).not.toContain(", Outro");
    const sample = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    const full = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(sample.getPageCount()).toBe(6);
    expect(full.getPageCount()).toBe(11);
  });

  it("uses the canonical energy-first sections, transitions, contour and vocal summary", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      durationSeconds: 120,
      vocalArrangementAnalysis: {
        provenance: "SIGNAL_DERIVED_NO_STEM_WORKER",
        analysisMode: "MIXED_MASTER_ONLY",
        vocalConfidenceStatus: "PROVISIONAL",
        arrangementAnalysis: {
          status: "INFERRED_PROVISIONAL",
          provenanceLabel: "INFERRED - PROVISIONAL LABELS",
          durationSec: 120,
          dynamicRangeDb: 5.1,
          sections: [
            { id: "S1", role: "Intro", displayLabel: "Intro", startSec: 0, endSec: 12, durationSec: 12, meanRmsDb: -25, relativeEnergy: 0.2, energySlope: 0.08, recurrenceCluster: 0, vocalLikeCoverage: 0.1, confidence: 0.72, abstained: false },
            { id: "S2", role: "Verse", displayLabel: "Verse 1", startSec: 12, endSec: 50, durationSec: 38, meanRmsDb: -21, relativeEnergy: 0.48, energySlope: 0.02, recurrenceCluster: 1, vocalLikeCoverage: 0.42, confidence: 0.68, abstained: false },
            { id: "S3", role: "Chorus", displayLabel: "Chorus 1", startSec: 50, endSec: 92, durationSec: 42, meanRmsDb: -17, relativeEnergy: 0.82, energySlope: 0.04, recurrenceCluster: 2, vocalLikeCoverage: 0.66, confidence: 0.76, abstained: false },
            { id: "S4", role: "Final Chorus", displayLabel: "Final Chorus", startSec: 92, endSec: 120, durationSec: 28, meanRmsDb: -15, relativeEnergy: 1, energySlope: -0.02, recurrenceCluster: 2, vocalLikeCoverage: 0.7, confidence: 0.79, abstained: false }
          ],
          transitions: [
            { id: "T1", timeSec: 12, fromSectionId: "S1", toSectionId: "S2", fromLabel: "Intro", toLabel: "Verse 1", energyDeltaDb: 4, noveltyScore: 0.62 },
            { id: "T2", timeSec: 50, fromSectionId: "S2", toSectionId: "S3", fromLabel: "Verse 1", toLabel: "Chorus 1", energyDeltaDb: 4, noveltyScore: 0.88 },
            { id: "T3", timeSec: 92, fromSectionId: "S3", toSectionId: "S4", fromLabel: "Chorus 1", toLabel: "Final Chorus", energyDeltaDb: 2, noveltyScore: 0.74 }
          ],
          vocalSummary: {
            coverageRatio: 0.34,
            intervalCount: 1,
            medianRegisterHz: 218.5,
            intervals: [{ startSec: 12, endSec: 50, meanScore: 0.71, medianF0Hz: 218.5 }],
            provenanceNote: "Mixed-master 70–500 Hz and mid-band activity proxy; provisional only, not confirmed human vocals."
          },
          contourPoints: [
            { timeSec: 0, normalizedEnergy: 0.2, sectionId: "S1", displayLabel: "Intro" },
            { timeSec: 30, normalizedEnergy: 0.4, sectionId: "S2", displayLabel: "Verse 1" },
            { timeSec: 60, normalizedEnergy: 0.9, sectionId: "S3", displayLabel: "Chorus 1" },
            { timeSec: 90, normalizedEnergy: 0.76, sectionId: "S3", displayLabel: "Chorus 1" },
            { timeSec: 120, normalizedEnergy: 0.3, sectionId: "S4", displayLabel: "Final Chorus" }
          ]
        }
      }
    };
    input.sonicDna.vocalArrangementAnalysis.vocalPresencePct = 95;
    input.sonicDna.vocalArrangementAnalysis.vocalMedianF0Hz = 440;
    input.sonicDna.vocalArrangementAnalysis.vocalActivityIntervals = [
      { startSeconds: 50, endSeconds: 60, ruleFired: "VOICE_ACTIVITY_CUES", cueContributions: { f0: 1 } },
    ];
    input.vocalAndSectionPageData = {};
    const arrangementLine = reportV2Render.buildMandatoryArAnswerLines(input)[1];
    expect(arrangementLine).toContain("4 blocks remain unclassified");
    expect(arrangementLine).not.toContain("block remains unclassified.");
    const vocalLine = reportV2Render.buildVocalCadenceSummaryLine(input);
    expect(vocalLine).toContain("Vocal-range activity detected across 34.0%");
    expect(vocalLine).toContain("218.5 Hz");
    expect(vocalLine).toContain("0:12–0:50");
    expect(vocalLine).not.toContain("95.0%");
    expect(vocalLine).not.toContain("440 Hz");
    expect(vocalLine).not.toContain("0:50–1:00");
    const sample = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    expect(sample.getPageCount()).toBe(6);
  });

  it("does not turn an unavailable metadata-only vocal summary into a zero-percent measurement", () => {
    const input = structuredClone(metadataOnlyFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: {
        arrangementAnalysis: {
          status: "UNAVAILABLE",
          vocalSummary: { coverageRatio: 0, intervalCount: 0, medianRegisterHz: null, intervals: [], provenanceNote: "Audio frames unavailable." }
        }
      }
    };
    const summary = reportV2Render.buildVocalCadenceSummaryLine(input);
    expect(summary).toContain("MASTER AUDIO NOT SUPPLIED");
    expect(summary).not.toMatch(/0\.0%|70–500 Hz/);
  });

  it("keeps an explicit low-activity fallback with no fabricated pitch or blank structural timeline", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: {
        provenance: "SIGNAL_DERIVED_FROM_UPLOADED_MASTER",
        analysisStatus: "INSUFFICIENT_SIGNAL",
        vocalActivityStatus: "LOW_VOCAL_ACTIVITY",
        vocalPresencePct: 0,
        vocalBandEnergyDbfs: null,
        vocalMedianF0Hz: null,
        vocalF0RangeHz: null,
        vocalActivityIntervals: [],
        inferredSections: [{ index: 1, label: "Section 1", startSeconds: 0, endSeconds: 180, provisional: true, ...testSectionEvidence }],
        detectedTransitions: [],
        analysisReason: "Low vocal-band salience and insufficient periodicity for F0 candidates."
      }
    };
    const pdf = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    expect(pdf.getPageCount()).toBe(6);
  });
});

describe("Page 3 snapshot hierarchy", () => {
  it("removes the tempo, key and loudness metric cards while retaining the Circle of Fifths visual", () => {
    const geometry = reportV2Render.snapshotPage3LayoutContract();
    expect(geometry.metricHeight).toBe(0);
    expect(geometry.keyMapHeight).toBeGreaterThan(0);
    expect(geometry.vocalTop).toBeGreaterThan(geometry.vocalBottom);
    expect(geometry.overviewBottom).toBeGreaterThan(42);
  });
});

describe("SWOT narrative readability", () => {
  it("uses readable body type without reserving space for the removed inference-count chart", () => {
    const layout = reportV2Render.reportNarrativeLayout("Creative strengths, risks and SWOT");
    expect(layout.bodyFontSize).toBeGreaterThan(5.8);
    expect(layout.bodyLineHeight).toBeGreaterThan(6.8);
    expect(layout.chartGap).toBe(0);
  });
});

describe("dense comparable-page typography", () => {
  it("uses compact copy spacing when the energy contour and supplied sonic axes share the page", () => {
    const layout = reportV2Render.reportNarrativeLayout("Comparable recordings and competitive positioning");
    const standard = reportV2Render.reportNarrativeLayout("A&R positioning and artist development");
    expect(layout.bodyFontSize).toBeLessThan(standard.bodyFontSize);
    expect(layout.bodyLineHeight).toBeLessThan(standard.bodyLineHeight);
    expect(layout.bodyGap).toBeLessThan(standard.bodyGap);
  });
});

describe("SWOT narrative typography", () => {
  it("uses more readable body typography than the standard narrative layout", () => {
    const swot = reportV2Render.reportNarrativeLayout("Creative strengths, risks and SWOT");
    const standard = reportV2Render.reportNarrativeLayout("A&R positioning and artist development");
    expect(swot.bodyFontSize).toBeGreaterThan(standard.bodyFontSize);
    expect(swot.bodyLineHeight).toBeGreaterThan(standard.bodyLineHeight);
  });
});

describe("v2 cover key and playback presentation", () => {
  it("normalizes enharmonic candidate roots to the circle-of-fifths spelling", () => {
    expect(normalizeCircleNote("Db major")).toBe("C#");
    expect(normalizeCircleNote("Bb")).toBe("A#");
    expect(normalizeCircleNote("F# minor")).toBe("F#");
    expect(normalizeCircleNote("unknown")).toBe("");
  });
  it("keeps provisional and unavailable tonal states consistent in the recording overview", () => {
    const provisional = structuredClone(ambiguousAudioFixture) as any;
    expect(buildRecordingOverviewKeyLabel(adaptReportV2(provisional))).toBe("C major · provisional");
    const confirmed = structuredClone(fullAudioFixture) as any;
    expect(buildRecordingOverviewKeyLabel(adaptReportV2(confirmed))).toBe("A minor");
    const unavailable = structuredClone(metadataOnlyFixture) as any;
    expect(buildRecordingOverviewKeyLabel(adaptReportV2(unavailable))).toBe("Unavailable");
  });
  it("keeps a close key contest pending on the cover", () => {
    const input = structuredClone(ambiguousAudioFixture) as any;
    input.sonicDna.keyConfidence = 0.12;
    const label = buildCoverKeyLabel(input, adaptReportV2(input));
    expect(label).toBe("C major · provisional");
  });
});

  it("recovers the nested canonical tonal resolver when the top-level report field is absent", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = undefined;
    input.sonicDna.tonalResolution = undefined;
    input.sonicDna.key = "A";
    input.sonicDna.mode = "minor";
    input.sonicDna.harmonicFeatures = {
      ...(input.sonicDna.harmonicFeatures || {}),
      tonalResolution: { status: "CONFIRMED", tonic: "E", mode: "minor", candidates: [{ tonic: "E", mode: "minor", score: 0.9 }] },
    };
    const adapted = adaptReportV2(input);
    expect(adapted.key.value).toBe("E minor");
    expect(buildCoverKeyLabel(input, adapted)).toBe("E minor");
  });

  it("uses the adapted tonal resolution when legacy cover inputs no longer carry the resolution payload", () => {
    const ambiguous = structuredClone(ambiguousAudioFixture) as any;
    const adapted = adaptReportV2(ambiguous);
    const legacyInput = {
      ...ambiguous,
      tonalResolution: undefined,
      sonicDna: { ...ambiguous.sonicDna, tonalResolution: undefined, harmonicFeatures: undefined },
    };
    expect(adapted.key.value).toBeNull();
    expect(buildCoverKeyLabel(legacyInput, adapted)).toBe("C major · provisional");

    const unavailable = structuredClone(metadataOnlyFixture) as any;
    const unavailableData = adaptReportV2(unavailable);
    const metadataOnlyInput = { ...unavailable, tonalResolution: undefined };
    expect(buildCoverKeyLabel(metadataOnlyInput, unavailableData)).toBe("Not analysed");
    expect(metricBlock(unavailableData, metadataOnlyInput).find(block => /KEY/.test(block.label))?.value).toBe("Not analysed");
  });


describe("v2 report structure and release framing regressions", () => {
  it("omits the temporary A&R Notes worksheet and evidence-and-limitations page from both report tiers", () => {
    const sample = reportV2Render.buildReportSectionTitles(fullAudioFixture as any, "sample");
    const full = reportV2Render.buildReportSectionTitles(fullAudioFixture as any, "full");
    expect(sample).not.toContain("Evidence and limitations");
    expect(full).not.toContain("Evidence and limitations");
    expect(sample).not.toContain("A&R notes");
    expect(full).not.toContain("A&R notes");
    expect(full).not.toContain("Tempo and energy spectrum");
  });

  it("always supplies a post-release Days 61-90 plan when the assessment omits it", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.dspLink = "https://open.spotify.com/track/lifecycle-fixture";
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    input.generatedAt = "2026-11-21T00:00:00.000Z";
    input.assessment.executionPlan = { days30: "Review", days60: "Re-activate", days90: "" };
    const plan = reportV2Render.buildDays6190Plan(input);
    expect(plan).toMatch(/post-release/i);
    expect(plan).toMatch(/do not activate or scale/i);
    expect(plan).toMatch(/final go \/ hold decision/i);
    expect(plan).not.toMatch(/creator|UGC|curator shortlist/i);
    expect(plan).not.toMatch(/performance review|compare.*baseline/i);
    expect(plan).not.toMatch(/not supplied/i);
  });

  it("uses the Apple Music release date only when its catalogue record is linked to the audited track", () => {
    const input = structuredClone(philloAuditInput) as any;
    const recognizedTrackSources = input.evidence.catalogSources;
    input.evidence.catalogSources = [];
    const pending = reportV2Render.buildReleaseDateStatus(input);
    expect(pending.verdict).toBe("UNVERIFIED");
    expect(reportV2Render.buildCoverReleaseDateLabel(input)).toBe("Release date pending");

    input.evidence.catalogSources = recognizedTrackSources;
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      reconciledFields: [],
    };
    input.evidence.metadataSources = [
      { platform: "tidal", catalogId: "tidal-date-1", artist: "Stunixx", title: "Phillo", canonicalUrl: "https://listen.tidal.com/track/tidal-date-1", releaseDate: "2025-08-25", evidenceStatus: "recognized" },
    ];
    const determined = reportV2Render.buildReleaseDateStatus(input);
    expect(determined).toMatchObject({
      verdict: "DETERMINED",
      date: "2025-08-24",
      context: "POST-RELEASE",
    });
    expect(determined.source).toContain("Apple Music");
    expect(reportV2Render.buildCoverReleaseDateLabel(input)).toBe("2025-08-24");
    expect(reportV2Render.buildIdentityReconciliationRows(input).find(row => row.field === "Album")?.status).toBe("Conflict");
  });

  it("marks a source-attributed valid release date as determined and post-release", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "2025-08-24";
    input.generatedAt = "2026-11-21T00:00:00.000Z";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-date-2", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-date-2", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-date-2", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://listen.tidal.com/track/tidal-date-2", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
    ];
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    const status = reportV2Render.buildReleaseDateStatus(input);
    expect(status.verdict).toBe("DETERMINED");
    expect(status.context).toBe("POST-RELEASE");
    expect(status.source).toContain("Apple Music");
  });
});


describe("v2 final-page and executive report contracts", () => {
  it("discloses when no verified comparable recordings exist and renders source-attributed records when supplied", () => {
    const input = structuredClone(philloAuditInput) as any;
    expect(reportV2Render.buildComparableRecordingLines(input)).toEqual([]);
    input.evidence.verifiedComparables = [{
      title: "Reference Recording",
      year: 2024,
      lane: "Afro Soul",
      similarity: 78,
      basis: "Source-linked recording identity and documented style comparison",
      source: "Authorised market research record",
      provider: "apple_music",
      sourceUrl: "https://music.apple.com/us/song/reference-recording/123456",
      catalogId: "123456",
      artist: "Reference Artist",
      recordingTitle: "Reference Recording",
      verificationStatus: "verified",
    }];
    expect(reportV2Render.buildComparableRecordingLines(input)).toEqual([
      "Reference Recording (2024) — Afro Soul; source-supplied similarity 78/100. Basis: Source-linked recording identity and documented style comparison. Source: Authorised market research record.",
    ]);
  });

  it("keeps long creative findings complete on the executive cover instead of clipping mid-sentence", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.creativeIdentity = "The master yields 24 candidate sections across the.";
    const brief = reportV2Render.buildExecutiveCoverBrief(input);
    expect(brief).toContain("Primary creative opportunity: Confirm the hook and section arc by listening.");
    expect(brief).not.toMatch(/Primary creative opportunity:[^.]*across the\./i);
    expect(brief).not.toMatch(/Primary creative opportunity:[^.]*\.\.\./i);
  });

  it("builds an executive brief without placeholder text when metadata and audio evidence exist", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/executive-summary-fixture";
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-date-3", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-date-3", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-date-3", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://listen.tidal.com/track/tidal-date-3", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
    ];
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    input.generatedAt = "2026-11-21T00:00:00.000Z";
    input.assessment.executiveSummary = "Executive summary not supplied.";
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).toContain("Release date: 2025-08-24");
    expect(summary).toMatch(/post-release/i);
    expect(summary).not.toContain("audience strategy are recommendations");
    expect(summary).not.toMatch(/not supplied|not provided/i);
  });

  it("keeps the resolved release date status in the identity reconciliation row", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-date-4", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-date-4", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-date-4", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://listen.tidal.com/track/tidal-date-4", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
    ];
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    const release = buildIdentityReconciliationRows(input).find((row: any) => row.field === "Release date");
    expect(release).toMatchObject({ value: "2025-08-24", status: "DETERMINED", source: "Apple Music (canonical) + Tidal (same date)" });
  });

  it("omits the temporary A&R Notes worksheet while retaining substantive report sections", () => {
    const titles = reportV2Render.buildReportSectionTitles(fullAudioFixture as any, "full");
    expect(titles).not.toContain("A&R notes");
    expect(titles).not.toContain("Evidence and limitations");
    expect(titles).not.toContain("Tempo and energy spectrum");
    expect(titles.join(" ")).not.toMatch(/INSUFFICIENT EVIDENCE|NOT ESTABLISHED/i);
  });
});


describe("public PDF measurement formatting", () => {
  it("preserves loudness units and labels while removing dead-end market verdicts", () => {
    const metrics = sanitizePublicReportLine("Integrated loudness -11.4 LUFS · Loudness range 5.0 LU · True peak +0.8 dBTP · RMS signal level -13.2 dBFS");
    expect(metrics).toContain("Integrated loudness -11.4 LUFS");
    expect(metrics).toContain("True peak +0.8 dBTP");
    expect(metrics).toContain("RMS signal level -13.2 dBFS");
    expect(metrics).not.toMatch(/overall playback level|peak level/i);
    expect(sanitizePublicReportLine("Market evidence: Insufficient — no verified commercial record.")).toContain("Market proposition: PROPOSED");
    expect(sanitizePublicReportLine("INSUFFICIENT EVIDENCE")).toBe("PROPOSED REVIEW");
    expect(sanitizePublicReportLine("low-confidence audio evidence")).toBe("audio evidence");
    expect(sanitizePublicReportLine("Keep lane positioning unconfirmed until sources are checked.")).toContain("proposed search direction");
    expect(sanitizePublicReportLine("Rights are not cleared for outreach.")).toContain("pending rights checks");
  });
});


describe("v2 strengths and risks count integrity", () => {
  it("counts only substantive documented items and keeps the rendered lists in sync", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.strengths = ["Clear hook potential", "Not supplied in the assessment."];
    input.assessment.risks = ["Release identity conflict", "Rights clearance pending", "Not supplied"];
    expect(reportV2Render.buildStrengthRiskSummary(input)).toEqual({
      strengths: ["Clear hook potential"],
      risks: ["Release identity conflict"],
      businessRisks: ["Rights clearance pending"],
      strengthCount: 1,
      riskCount: 1,
      businessRiskCount: 1,
    });
  });
});


describe("PDF chart reconciliation uses public reportable strength and risk items", () => {
  it("excludes internal diagnostic lines from both the visible chart counts and report summary", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.strengths = [
      ...input.assessment.strengths,
      "Assessment model provenance: internal-only diagnostic."
    ];
    input.assessment.strengths = [
      ...input.assessment.strengths,
      "The chorus has a memorable melodic hook."
    ];
    input.assessment.risks = [
      ...input.assessment.risks,
      "Confidence score 0.65 — internal assessment diagnostic.",
      "The chorus does not yet create a clear lift from the preceding verse."
    ];
    // Supply one identical assessment to both public-facing calculations.
    // This isolates the report-line filtering and prevents unrelated evidence
    // guardrails from changing the fixture before the parity assertion.
    const assessment = input.assessment;
    const summary = reportV2Render.buildStrengthRiskSummary(input, assessment);
    const panels = chartsForSection(input, "Strengths and creative leverage", assessment);
    const panel = panels[0];
    expect(panel?.rows[0]?.value).toBe(summary.strengthCount);
    expect(panel?.rows[1]?.value).toBe(summary.riskCount);
    expect(summary.strengthCount).toBeGreaterThan(0);
    expect(summary.riskCount).toBeGreaterThan(0);
  });

  it("keeps vocal-analysis uncertainty out of the creative risk count", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.risks = ["Vocal presence is undetermined due to signal-only diagnostics."];
    const frames = Array.from({ length: 4 }, () => ({ cues: { f0: 0.8, formant: 0.6 } }));
    input.vocalAndSectionPageData = {
      ...(input.vocalAndSectionPageData ?? {}),
      analysisMode: "MIXED_MASTER_ONLY",
      frameCueContributions: frames,
      vocalPresencePct: 90.1,
    };
    expect(reportV2Render.buildStrengthRiskSummary(input).risks).toEqual([]);
    expect(buildVocalCadenceSummaryLine(input)).toContain(`${buildVocalActivityCoveragePct(input)?.toFixed(1)}%`);
  });
});

describe("post-release campaign framing", () => {
  it("marks pre-release and release-window actions as historical when the date is determined in the past", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/campaign-framing-fixture";
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: [...new Set([...(input.evidence.reconciliation?.reconciledFields ?? []), "artist", "title", "releaseDate"])],
    };
    input.generatedAt = "2026-11-21T00:00:00.000Z";
    const labels = reportV2Render.buildReleaseCampaignLabels(input);
    expect(labels.preRelease).toMatch(/historical; already passed/i);
    expect(labels.releaseWindow).toMatch(/historical; already passed/i);
    expect(labels.postRelease).toMatch(/post-release growth/i);
    expect(labels.first30).toMatch(/post-release/i);
    expect(labels.days3160).toMatch(/post-release/i);
    expect(labels.days6190).toMatch(/post-release/i);
  });
});

describe("voting-confirmed tempo propagation",()=>{
 it("uses a confirmed voting verdict consistently when the compatibility BPM field is absent",()=>{
  const input=structuredClone(fullAudioFixture) as any;
  input.sonicDna.bpm=null;
  input.sonicDna.tempoConfidence=null;
  input.sonicDna.rhythmFeatures={
   ...(input.sonicDna.rhythmFeatures??{}),
   tempoVerdict:{
    confirmation_status:"CONFIRMED",primary_candidate_bpm:96,prominence_score:0.91,
    window_agreement:0.9,runner_up_margin:0.2,vote_share:0.95,explanation:"Confirmed by weighted window consensus."
   }
  };
  const data=adaptReportV2(input);
  expect(data.tempo.value).toBe(96);
  expect(data.notYetMeasured.some(line=>/tempo/i.test(line))).toBe(false);
  expect(buildCoverTempoLabel(data,input)).toBe("96 BPM");
  const tempoCard=reportV2Render.metricBlock(data,input).find(block=>block.label==="TEMPO");
  expect(tempoCard).toMatchObject({value:"96 BPM · CONFIRMED",confidence:"CONFIRMED"});
  expect(reportV2Render.buildConfirmedAudioEvidenceLines(data).join(" ")).toContain("TEMPO INFERENCE · CONFIRMED");
  expect(reportV2Render.buildTempoDiagnosticLines(input)).toContain("Confirmed tempo: 96 BPM.");
 });

 it("uses reliable top-level BPM when rhythm-window details are absent",()=>{
  const input=structuredClone(fullAudioFixture) as any;
  delete input.sonicDna.rhythmFeatures;
  const lines=reportV2Render.buildTempoDiagnosticLines(input);
  expect(lines).toContain("Confirmed tempo: 96 BPM.");
  expect(lines).not.toContain("No tempo result is available from the supplied recording.");
 });
});


describe("v2 Strengths, risks and actions adaptive layout", () => {
  it("keeps the production signal chart on-page when provider guidance contains long single sentences", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    const longSentence = "Review the production arrangement against the uploaded master and preserve the measured signal evidence while checking every proposed section boundary and vocal cue and documenting each transition and every listening observation without treating any estimate as a confirmed performer identity ".repeat(5);
    input.assessment = {
      ...input.assessment,
      productionArrangementGuidance: longSentence,
      listeningChecks: [longSentence],
      humanListeningChecklist: [longSentence],
    };
    const pdf = await reportV2Render.generateAuditReportV2(input, "full");
    const document = await PDFDocument.load(pdf);
    expect(document.getPageCount()).toBe(11);
  });

  it("keeps long Phillo-shaped assessment notes and the evidence chart within both fixed report allocations", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence = { ...input.evidence, artist: "Stunixx", title: "Phillo" };
    input.assessment.strengths = Array.from({ length: 12 }, (_, index) =>
      `Strength ${index + 1}: the submitted master presents a distinctive musical identity and a potentially memorable hook that requires human listening review, source reconciliation and rights verification before any external positioning decision.`
    );
    input.assessment.risks = Array.from({ length: 12 }, (_, index) =>
      `Risk ${index + 1}: the proposed release pathway depends on confirmation of the recording version, ownership, delivery readiness and source-attributed platform reporting; none of those outcomes should be inferred from the audio alone.`
    );
    input.sonicDna = {
      ...input.sonicDna,
      flaggedMoments: Array.from({ length: 16 }, (_, index) => ({
        timestampSeconds: 8 + index * 11,
        title: `Review moment ${index + 1}`,
        note: `Human review cue ${index + 1}: compare the arrangement transition with the submitted master and validate its context before using it in a creative or commercial recommendation.`,
        tag: index % 2 ? "Risk" : "Strength"
      }))
    };

    const sample = await generateAuditReportV2(input, "sample");
    const full = await generateAuditReportV2(input, "full");
    expect((await PDFDocument.load(sample)).getPageCount()).toBe(6);
    expect((await PDFDocument.load(full)).getPageCount()).toBe(11);
  });
});

describe("fixed PDF allocation with sparse assessment inputs", () => {
  it("renders the approved six-page Sample and eleven-page Full reports when optional narrative and market evidence are absent", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment = {};
    input.externalResearch = null;
    input.marketResearch = null;

    const sample = await generateAuditReportV2(input, "sample");
    const full = await generateAuditReportV2(input, "full");
    expect((await PDFDocument.load(sample)).getPageCount()).toBe(6);
    expect((await PDFDocument.load(full)).getPageCount()).toBe(11);
  });
});

describe("v2 PDF renderer with verbose assessment context", () => {
  it("preserves 6/11-page allocation when Page 8 has no supported section sequence", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.vocalAndSectionPageData = {};
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if (input.sonicDna.vocalArrangementAnalysis) {
      delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
      delete input.sonicDna.vocalArrangementAnalysis.inferredSections;
    }
    if (input.sonicDna.vocalFeatures) {
      delete input.sonicDna.vocalFeatures.energyOverTime;
      delete input.sonicDna.vocalFeatures.inferredSections;
    }
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(false);
    expect(model.suggested.sections).toEqual([]);
    const sample = await generateAuditReportV2(input, "sample");
    const full = await generateAuditReportV2(input, "full");
    expect((await PDFDocument.load(sample)).getPageCount()).toBe(6);
    expect((await PDFDocument.load(full)).getPageCount()).toBe(11);
  });



  it("observes cancellation between rendered pages", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new Error("test PDF cancellation")), 0);
    await expect(generateAuditReportV2(
      structuredClone(fullAudioFixture) as any,
      "sample",
      controller.signal,
    )).rejects.toThrow("test PDF cancellation");
  });

  it("keeps master and DSP-only sample/full reports renderable without changing page allocation", async () => {
    for (const [source, fixture] of [
      ["uploaded-master", fullAudioFixture],
      ["dsp-link", metadataOnlyFixture],
    ] as const) {
      const input = structuredClone(fixture) as any;
      input.executionMode = source === "dsp-link" ? "dsp_link" : "master";
      if (source === "uploaded-master") {
        const energyOverTime = Array.from({ length: 100_000 }, (_, index) => ({
          timeSeconds: index / 10,
          value: Math.sin(index / 37) * 4,
        }));
        energyOverTime[12_345]!.value = -80;
        energyOverTime[54_321]!.value = 95;
        input.sonicDna = { ...input.sonicDna, energyOverTime };
      }
      input.assessment.executiveSummary = Array.from({ length: 80 }, (_, index) =>
        `Decision evidence detail ${index + 1}: the supplied material requires source verification and a human listening review before any external pitch.`
      ).join(" ");
      input.assessment.evidenceGaps = Array.from({ length: 30 }, (_, index) =>
        `Evidence gap ${index + 1}: verify the submitted identity, rights record, release mapping and supporting source before relying on this claim.`
      );
      input.assessment.risks = Array.from({ length: 30 }, (_, index) =>
        `Risk ${index + 1}: the current assessment requires a documented review and confirmation against the original source material.`
      );
      input.assessment.limitations = Array.from({ length: 30 }, (_, index) =>
        `Limitation ${index + 1}: no unsupported commercial, audience or playlist outcome should be inferred from this record.`
      );

      const sample = await generateAuditReportV2(input, "sample");
      const full = await generateAuditReportV2(input, "full");
      expect((await PDFDocument.load(sample)).getPageCount(), source + " sample").toBe(6);
      expect((await PDFDocument.load(full)).getPageCount(), source + " full").toBe(11);
    }
  }, 120000);
});


describe("page 8 no-energy fallback", () => {
  it("keeps the page useful without inventing a master-energy contour", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.vocalAndSectionPageData = {};
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if (input.sonicDna.vocalArrangementAnalysis) {
      delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
      delete input.sonicDna.vocalArrangementAnalysis.inferredSections;
    }
    if (input.sonicDna.vocalFeatures) {
      delete input.sonicDna.vocalFeatures.energyOverTime;
      delete input.sonicDna.vocalFeatures.inferredSections;
    }
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(false);
    expect(model.suggested.sections).toEqual([]);
    const pdf = await generateAuditReportV2(input, "full");
    const document = await PDFDocument.load(pdf);
    expect(document.getPageCount()).toBe(11);
  });
});

describe("reference-matched arrangement palette", () => {
  it("assigns stable colors to the full reference role legend", () => {
    expect([
      reportV2Render.getArrangementIdentityColor("Intro"),
      reportV2Render.getArrangementIdentityColor("Verse 1"),
      reportV2Render.getArrangementIdentityColor("Pre-chorus"),
      reportV2Render.getArrangementIdentityColor("Chorus 1"),
      reportV2Render.getArrangementIdentityColor("Bridge"),
      reportV2Render.getArrangementIdentityColor("Instrumental"),
      reportV2Render.getArrangementIdentityColor("Outro"),
      reportV2Render.getArrangementIdentityColor("Breakdown"),
      reportV2Render.getArrangementIdentityColor("Vocal activity"),
    ]).toEqual(["intro", "verse", "preChorus", "chorus", "bridge", "instrumental", "outro", "breakdown", "vocal"]);
  });
});


describe("proposed arrangement contour visual hierarchy", () => {
  it("uses compact IDs for generic numbered sections without inventing structural roles", () => {
    expect(["Section 1", "Section 9", "Section 11", "Verse 1"].map(reportV2Render.formatProposedArrangementContourLabel)).toEqual(["Section 1", "Section 9", "Section 11", "Verse 1"]);
  });

  it("uses a clearly visible shaded surface and enough vertical room for section labels", () => {
    const style = reportV2Render.getProposedArrangementContourStyle();
    expect(style.chartHeight).toBeGreaterThanOrEqual(48);
    expect(style.frontOpacity).toBeGreaterThanOrEqual(0.6);
    expect(style.backOpacity).toBeGreaterThanOrEqual(0.25);
    expect(style.extrusionOpacity).toBeGreaterThanOrEqual(0.25);
    expect(style.labelRows).toBeGreaterThanOrEqual(4);
    expect(style.labelSize).toBeGreaterThanOrEqual(4.8);
    expect(style.surfaceDepth).toBeGreaterThanOrEqual(3);
    expect(style.meshSamples).toBeGreaterThanOrEqual(120);
    expect(style.depthRows).toBeGreaterThanOrEqual(6);
  });
});


describe("full-track arrangement time labels",()=>{
 it("rounds a fractional final second to the decoded track endpoint",()=>{
  expect(reportV2Render.formatArrangementTimelineTime(247.6)).toBe("4:08");
  expect(reportV2Render.formatArrangementTimelineTime(240)).toBe("4:00");
 });
});
describe("full-song arrangement timeline duration",()=>{
 it("uses the decoded master duration when the last RMS sample ends before the song",()=>{
  expect(reportV2Render.resolveArrangementTimelineDuration({
   declaredDuration:238.4,
   energyPoints:[{timeSeconds:237.5}],
   sections:[{endSeconds:232}],
   intervals:[{endSeconds:221}],
   transitions:[{timestampSeconds:230}]
  })).toBe(238.4);
 });
 it("treats decoded master duration as authoritative when stray evidence extends beyond it",()=>{
  expect(reportV2Render.resolveArrangementTimelineDuration({
   declaredDuration:238.4,
   energyPoints:[{timeSeconds:242}],
   sections:[{endSeconds:241}],
   intervals:[{endSeconds:244}],
   transitions:[{timestampSeconds:245}]
  })).toBe(238.4);
 });
 it("falls back to the furthest timestamped evidence when decoded duration is absent",()=>{
  expect(reportV2Render.resolveArrangementTimelineDuration({
   energyPoints:[{timeSeconds:180}],
   sections:[{endSeconds:196}],
   intervals:[{endSeconds:201}],
   transitions:[{timestampSeconds:198}]
  })).toBe(201);
 });
 it("uses a safe one-second baseline when no positive duration evidence exists",()=>{
  expect(reportV2Render.resolveArrangementTimelineDuration({declaredDuration:0,energyPoints:[]})).toBe(1);
 });
});

describe("Page 3 canonical vocal and transition metric line", () => {
  it("prints transition count, coverage, median register and active interval count together", () => {
    expect(reportV2Render.buildVocalActivityMetricLine({
      transitionsCount: 8,
      coveragePct: 78.4,
      medianRegisterHz: 214.6,
      activeIntervalsCount: 5,
      canonical: true,
    })).toBe("Transition cues 8 mapped · Coverage 78.4% · Median register 214.6 Hz · 5 section-clipped spans");
  });

  it("does not invent unavailable coverage or register metrics", () => {
    expect(reportV2Render.buildVocalActivityMetricLine({
      transitionsCount: 0,
      coveragePct: null,
      medianRegisterHz: null,
      activeIntervalsCount: 0,
      canonical: true,
    })).toBe("Transition cues 0 mapped · Coverage not available · Median register not available · 0 section-clipped spans");
  });
});


describe("cover lifecycle and identity consistency", () => {
  it("shows a source-returned album title without presenting it as independently cross-checked", () => {
    const input = {
      evidence: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-30", fieldProvenance: { album: "reconciled_tracks", releaseDate: "tidal" }, sourceCombination: "master_and_dsp", reconciliation: { reconciledFields: ["artist", "title"], conflicts: [], releaseContextDifferences: [] } },
      sonicDna: {}, assessment: {},
    } as any;
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).toMatch(/album listed as Thriller/i);
    expect(summary).not.toMatch(/album details are pending/i);
    expect(summary).not.toMatch(/from Thriller/i);
  });

  it("keeps DSP-link lifecycle separate from an unresolved release date", () => {
    const input = {
      evidence: {
        artist: "Michael Jackson",
        title: "Human Nature",
        album: "Thriller",
        releaseDate: "1982-11-30",
        fieldProvenance: { releaseDate: "tidal" },
        sourceCombination: "master_and_dsp",
        reconciliation: {
          reconciledFields: ["artist", "title", "album"],
          conflicts: [],
          releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
        },
      },
      sonicDna: {},
      assessment: { executiveSummary: "The recording has fully reconciled release metadata and a confirmed release date." },
    } as any;
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).toContain("Release context: post-release.");
    expect(summary).toMatch(/confirm the recording version and identifiers before approving metadata or campaign copy/i);
    expect(summary).not.toMatch(/fully reconciled|confirmed release date/i);
  });
});

describe("campaign identity reconciliation guard", () => {
  it("removes unsupported reconciled release-detail claims and retains campaign actions", () => {
    const input = {
      evidence: {
        artist: "Michael Jackson",
        title: "Human Nature",
        album: "Thriller",
        releaseDate: "1982-11-30",
        isrc: "USSM19902992",
      },
      sonicDna: {},
    } as any;
    const copy = reportV2Render.sanitizeCampaignIdentityClaims(
      "RECONCILED release details confirm the Thriller release date 1982-11-30. Continue with rights-approved visual assets and a human-reviewed curator shortlist.",
      input,
    );
    expect(copy).not.toMatch(/RECONCILED release details|confirm the Thriller release date|1982-11-30/i);
    expect(copy).toContain("rights-approved visual assets");
    expect(reportV2Render.sanitizeCampaignIdentityClaims(
      "Release details remain subject to independent source review.",
      input,
    )).toBe("Release details remain subject to independent source review.");
    const absence = reportV2Render.sanitizeCampaignIdentityClaims(
      "No cross-checked ISRC is present in the supplied records; confirm the recording code before catalogue-level pitching. A cross-checked ISRC is present and verified.",
      input,
    );
    expect(absence).toContain("No cross-checked ISRC is present in the supplied records");
    expect(absence).not.toContain("A cross-checked ISRC is present and verified");
    expect(reportV2Render.buildCampaignIdentityDisclosure(input)).toBe(
      "Release details remain subject to independent source review.",
    );
  });

  it("keeps the Apple Music canonical date visible while other release identity fields remain open", () => {
    const input = {
      evidence: {
        artist: "Michael Jackson",
        title: "Human Nature",
        album: "Thriller",
        releaseDate: "1982-11-29",
        catalogSources: [
          { platform: "tidal", status: "recognized", catalogId: "1781812", releaseDate: "1982-11-30", canonicalUrl: "https://tidal.com/browse/track/1781812" },
          { platform: "apple_music", status: "recognized", catalogId: "269573405", releaseDate: "1982-11-29", canonicalUrl: "https://music.apple.com/us/song/human-nature/269573405" },
        ],
        metadataSourcesChecked: ["Apple Music", "TIDAL"],
        reconciliation: {
          reconciledFields: ["artist", "title", "album"], conflicts: [],
          releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
        },
      },
    } as any;
    const disclosure = reportV2Render.buildCampaignIdentityDisclosure(input);
    expect(disclosure).toContain("Apple Music lists the canonical release date as 1982-11-29.");
    expect(disclosure).toContain("Other release identity fields remain subject to independent source review.");
  });

  it("does not add an unresolved-identity caveat when the critical identity fields are cross-checked", () => {
    const input = {
      evidence: {
        artist: "Artist",
        title: "Track",
        album: "Album",
        releaseDate: "2025-01-01",
        isrc: "USAAA2500001",
        upc: "123456789012",
        label: "Label",
        reconciliation: {
          reconciledFields: ["artist", "title", "album", "releaseDate", "isrc", "upc", "label"],
        },
      },
      sonicDna: {},
    } as any;
    expect(reportV2Render.buildCampaignIdentityDisclosure(input)).toBe("");
  });
});


describe("comparable-lane genre evidence guard", () => {
  it("discloses an unavailable Page 2 genre and does not imply platform consensus", () => {
    const input = {
      evidence: { artist: "Michael Jackson", title: "Human Nature" },
      sonicDna: {},
    } as any;
    expect(reportV2Render.buildGenreReconciliationDisclosure(input)).toBe(
      "Page 2 records genre as unavailable; no platform genre consensus is asserted.",
    );
  });

  it("describes a single-provider genre tag without implying there are no source records", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    expect(reportV2Render.buildGenreReconciliationDisclosure(input))
      .toContain("Page 2 shows a source-returned genre tag (Pop)");
    expect(reportV2Render.buildGenreReconciliationDisclosure(input))
      .toContain("a cross-platform genre match is not established");
  });

  it("keeps a single-provider genre qualified in the Page 6 lane constellation", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    const line = reportV2Render.buildLaneConstellationSummaryLine(input);
    expect(line).toContain("A music-platform source returned the genre tag: Pop");
    expect(line).toContain("not corroborated across platform records");
    expect(line).not.toContain("Assessment lane working direction: Pop");
  });

  it("does not add the unavailable-genre disclosure when Page 2 has a cross-checked genre", () => {
    const input = {
      evidence: {
        artist: "Artist",
        title: "Track",
        genre: "Soul",
        reconciliation: { reconciledFields: ["genre"] },
      },
      sonicDna: {},
    } as any;
    expect(reportV2Render.buildGenreReconciliationDisclosure(input)).toBe("");
  });
});

describe("tempo and timeline display consistency", () => {
  it("labels a provisional review-pulse reading as a candidate rather than not analysed", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.bpm = 93;
    input.sonicDna.tempoCandidateBpm = 93;
    input.sonicDna.tempoConfidence = 0.72;
    input.sonicDna.rhythmFeatures = {
      ...(input.sonicDna.rhythmFeatures ?? {}),
      tempoVerdict: {
        primary_candidate_bpm: 93,
        octave_alternatives: [47, 186],
        confirmation_status: "CANDIDATE",
        prominence_score: 0.72,
        reason_codes: ["OCTAVE_METRICAL_AMBIGUITY"],
      },
    };
    const tempo = metricBlock(adaptReportV2(input), input).find(block => block.label === "TEMPO");
    expect(tempo?.value).toContain("93 BPM");
    expect(tempo?.confidence).toBe("CANDIDATE");
  });

  it("uses rounded section-boundary time while preserving floor-formatted vocal intervals", () => {
    expect(formatArrangementTimelineTime(36.6)).toBe("0:37");
    expect(formatSnapshotTime(36.6)).toBe("0:36");
  });
});

describe("public report status language", () => {
  it("preserves PROPOSED as a recommendation status rather than upgrading it to RECOMMENDED", () => {
    expect(readerFacingCopy("PROPOSED")).toBe("PROPOSED");
    expect(readerFacingCopy("PROVISIONAL")).toBe("FOR LISTENING REVIEW");
  });
});

  it("preserves neutral canonical display labels when the semantic role abstains", () => {
    const sections = normalizeArrangementSections([{
      label: "Section",
      displayLabel: "Section 2",
      startSeconds: 12,
      endSeconds: 24,
      ruleFired: "LOW_SEMANTIC_CONFIDENCE",
      reason: "A boundary was measured but a musical role was not assigned.",
      confidence: 0.35,
      status: "ABSTAINED",
    }]);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.label).toBe("Section 1");
  });

  it("shows measured RMS when integrated loudness is unavailable", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.rmsLevelDbfs = -18.4;
    input.sonicDna.loudnessLufs = null;
    input.sonicDna.truePeakDbfs = null;
    input.sonicDna.loudnessRangeLu = null;
    const loudness = metricBlock(adaptReportV2(input), input).find(block => block.label === "LOUDNESS / SIGNAL");
    expect(loudness?.value).toMatch(/^RMS -18\.4 dBFS/);
    expect(loudness?.value).toContain("Integrated loudness not determined");
    expect(loudness?.value).not.toMatch(/^NOT ANALYSED/);
  });

describe("v2 transition energy retention bounds", () => {
  it("caps retention ratios at 1.0 while preserving the signed energy change", () => {
    const points = [
      { timeSeconds: 0, energy: 1 }, { timeSeconds: 1, energy: 1 },
      { timeSeconds: 2, energy: 1 }, { timeSeconds: 3, energy: 1 },
      { timeSeconds: 4, energy: 5 }, { timeSeconds: 5, energy: 5 },
      { timeSeconds: 6, energy: 5 }, { timeSeconds: 7, energy: 5 },
      { timeSeconds: 8, energy: 5 },
    ];
    const sections = [
      { label: "Verse", startSeconds: 0, endSeconds: 4 },
      { label: "Chorus", startSeconds: 4, endSeconds: 8 },
    ];
    const result = reportV2Render.calculateTransitionRetention(points, sections);
    expect(result.transitions[0]?.retention).toBeLessThanOrEqual(1);
    expect(result.transitions[0]?.energyChange).toBeGreaterThan(0);
    expect(result.endRetention).toBeLessThanOrEqual(1);
  });
});

describe("v2 field-level catalogue provenance", () => {
  it("labels field provenance as source-returned without claiming an independent cross-check", () => {
    const input = {
      evidence: {
        artist: "Artist",
        title: "Track",
        isrc: "USAAA2500001",
        fieldProvenance: { artist: "reconciled_tracks", title: "reconciled_tracks", isrc: "reconciled_tracks" },
        catalogSources: [{ status: "recognized", platform: "apple_music" }, { status: "recognized", platform: "tidal" }],
      },
      sonicDna: {},
    } as any;
    const rows = buildIdentityReconciliationRows(input);
    for (const field of ["Artist", "Track", "Recording code"]) {
      const row = rows.find(item => item.field === field);
      expect(row?.status).toBe("Source-returned");
      expect(row?.source).toBe("Catalogue records");
    }
    expect(rows.find(item => item.field === "Recording code")?.status).not.toBe("Cross-checked");
  });
});

describe("v2 provider-derived genre identity row", () => {
  it("shows a single-provider genre as source-returned without implying platform consensus", () => {
    const input = {
      evidence: {
        artist: "Artist",
        title: "Track",
        catalogSources: [{ status: "recognized", platform: "apple_music" }],
      },
      sonicDna: {
        genreClassification: {
          primaryGenre: "Pop",
          abstained: false,
          genres: [{ label: "Pop", sources: ["apple_music"], confidence: 1 }],
        },
      },
    } as any;
    const genre = buildIdentityReconciliationRows(input).find(item => item.field === "Genre");
    expect(genre).toEqual({ field: "Genre", value: "Pop", status: "Source-returned", source: "Apple Music" });
    expect(reportV2Render.buildGenreReconciliationDisclosure(input))
      .toBe("Page 2 shows a source-returned genre tag (Pop); a cross-platform genre match is not established.");
  });
});

describe("reader-facing report copy boundaries", () => {
  it("does not split the Last.fm domain at its internal period", () => {
    expect(completeCardCopy("Last.fm community tags may be reviewed as qualitative discovery context only after recording identity is matched; they are not evidence of streams or listeners. Verify current submission guidance.", 200))
      .toBe("Last.fm community tags may be reviewed as qualitative discovery context only after recording identity is matched; they are not evidence of streams or listeners.");
  });

  it("keeps unsupported market claims as explicit evidence limitations", () => {
    expect(readerFacingCopy("Audience demand and commercial performance are not established by the supplied evidence; do not use them to justify spend."))
      .toBe("Audience demand and commercial performance are not supported by the supplied evidence; do not use them to justify spend.");
  });

  it("uses a plain listening-guide label instead of an internal signal status", () => {
    expect(readerFacingCopy("INFERRED - PROVISIONAL LABELS: Normalized macro arrangement: Intro, Verse, Chorus."))
      .toBe("Listening guide: Normalized macro arrangement: Intro, Verse, Chorus.");
  });
});


describe("signal measurement timestamp reporting", () => {
  it("surfaces the UTC timestamp attached to completed uploaded-master measurements", () => {
    const input = {
      realMasterContract: {
        directSignalMeasurements: [
          { name: "sample_rate_hz", status: "measured", measuredAt: "2026-12-09T09:14:32.456Z" },
          { name: "integrated_loudness_lufs", status: "measured", measuredAt: "2026-12-09T09:14:32.456Z" },
        ],
      },
    } as any;
    expect(reportV2Render.buildSignalMeasurementTimestampLine(input))
      .toBe("Signal analysis completed (UTC): 2026-12-09T09:14:32.456Z.");
  });

  it("does not invent a measurement timestamp when the contract has none", () => {
    expect(reportV2Render.buildSignalMeasurementTimestampLine({ realMasterContract: { directSignalMeasurements: [] } } as any))
      .toBe("No uploaded-master signal measurement timestamp is available.");
  });
});


describe("Human Nature report correction regressions", () => {
  it("keeps the cover key reading aligned to the canonical unresolved tonal resolver", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    input.tonalResolution = {
      status: "PROVISIONAL",
      tonic: "E",
      mode: "minor",
      candidates: [
        { tonic: "E", mode: "minor", score: 1.20, bootstrapShare: 0.492188, windowAgreement: 0.125 },
        { tonic: "D", mode: "major", score: 1.09, bootstrapShare: 0, windowAgreement: 0 },
      ],
      bootstrapShare: 0.492188,
      windowAgreement: 0.125,
      runnerUpMargin: 0.019746,
      thresholds: { minBootstrapShare: 0.8, minWindowAgreement: 0.7, minRunnerUpMargin: 0.025 },
    };
    input.sonicDna = {
      ...input.sonicDna,
      key: "A",
      mode: "minor",
      harmonicFeatures: {
        topCandidates: [{ key: "A", mode: "minor", score: 9 }],
      },
    };
    const data = adaptReportV2(input);
    expect(buildCoverKeyLabel(input, data)).toContain("E minor · provisional");
    expect(buildCoverKeyLabel(input, data)).not.toMatch(/A minor/i);
    expect(metricBlock(data, input).find(block => /KEY/.test(block.label))?.value).not.toMatch(/A minor/i);
  });

  it("merges adjacent split verse blocks instead of inventing a fourth verse", () => {
    const sections = normalizeArrangementSections([
      { label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
      { label: "Verse 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
      { label: "Chorus 1", startSeconds: 20, endSeconds: 30, provisional: true, ...testSectionEvidence },
      { label: "Verse 2", startSeconds: 30, endSeconds: 40, provisional: true, ...testSectionEvidence },
      { label: "Chorus 2", startSeconds: 40, endSeconds: 50, provisional: true, ...testSectionEvidence },
      { label: "Verse 3", startSeconds: 50, endSeconds: 60, provisional: true, ...testSectionEvidence },
      { label: "Verse 4", startSeconds: 60, endSeconds: 70, provisional: true, ...testSectionEvidence },
      { label: "Bridge", startSeconds: 70, endSeconds: 80, provisional: true, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4", "Section 5", "Section 6", "Section 7",
    ]);
    expect(sections.map(section => section.candidateRole)).toEqual([
      "Intro", "Verse 1", "Chorus 1", "Verse 2", "Chorus 2", "Verse 3", "Bridge",
    ]);
    expect(sections.find(section => section.candidateRole === "Verse 3")?.endSeconds).toBe(70);
  });

  it("does not promote a provisional key to confirmed in the arrangement proposal", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    input.tonalResolution = {
      status: "PROVISIONAL",
      tonic: "A",
      mode: "minor",
      candidates: [{ tonic: "A", mode: "minor", score: 1.1 }],
    };
    const proposal = reportV2Render.buildProposedArrangement(input);
    expect(proposal.summary).toMatch(/A minor/i);
    expect(proposal.summary).not.toMatch(/A minor\s*·\s*CONFIRMED/i);
  });

  it("keeps internal structural-validation corpus names out of client-facing arrangement guidance", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    input.sonicDna.vocalArrangementAnalysis = {
      arrangementAnalysis: {
        referenceKnowledge: {
          salamiPolicy: "VALIDATION_ONLY",
          salamiAppliedToSectionRoles: false,
        },
        sections: [
          { label: "Intro", startSeconds: 0, endSeconds: 20, provisional: true },
          { label: "Verse 1", startSeconds: 20, endSeconds: 60, provisional: true },
        ],
      },
    };
    const summary = buildArrangementGuidanceSummary(input);
    expect(summary).not.toMatch(/SALAMI|internal reference library|validation corpus/i);
    expect(summary).toMatch(/arrangement|section/i);
  });


  it("restores the eight-part A&R positioning and stable SWOT identifiers", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    input.evidence = {
      ...input.evidence,
      fixture: false,
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      isrc: "USSM19902992",
      fieldProvenance: { artist: "tidal", title: "tidal", album: "tidal", isrc: "musicbrainz" },
      catalogSources: [
        { platform: "tidal", status: "recognized" },
        { platform: "musicbrainz", status: "recognized" },
      ],
      reconciliation: {
        reconciledFields: ["artist", "title", "album", "isrc"],
        releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
      },
    };
    const positioning = reportV2Render.buildMandatoryArAnswerLines(input);
    expect(positioning.length).toBeGreaterThanOrEqual(8);
    expect(positioning.join(" ")).toMatch(/Sonic\/groove/);
    expect(positioning.join(" ")).toMatch(/Arrangement/);
    expect(positioning.join(" ")).toMatch(/Mix\/master/);
    expect(positioning.join(" ")).toMatch(/Next market decision/);

    const swot = buildSwotSmartLines(input);
    expect(swot.map(line => line.split(":")[0])).toEqual(["STRENGTHS","WEAKNESSES","OPPORTUNITIES","THREATS","NEXT ACTIONS"]);
    expect(swot.join(" ")).toMatch(/STRENGTHS: Creative strength is not asserted/i);
    expect(swot.join(" ")).toMatch(/WEAKNESSES: Creative weakness is not inferred/i);
  });

  it("describes sync suitability separately from rights clearance instead of calling creative fit blocked", () => {
    const input = structuredClone(humanNatureAuditInput) as any;
    input.marketPlacement = {
      commercialStrategy: {
        syncFit: { status: "BLOCKED", rationale: "Rights clearance is not supplied." },
        catalogueAndRightsGates: ["Confirm master ownership and composition splits."],
      },
    };
    const lines = buildCommercialStrategyLines(input).join(" ");
    expect(lines).not.toMatch(/Sync fit: BLOCKED/i);
    expect(lines).toMatch(/sync (?:suitability|fit).{0,100}(?:review|assessment)/i);
    expect(lines).toMatch(/rights clearance|master ownership|composition splits/i);
  });
});


describe("Human Nature A&R report regressions", () => {
  it("highlights only the selected key and its relative major/minor partner", () => {
    expect(reportV2Render.buildRelativeKeyRelationship("A", "minor")).toEqual({ note: "C", label: "Relative major: C major" });
    expect(reportV2Render.buildRelativeKeyRelationship("C", "major")).toEqual({ note: "A", label: "Relative minor: A minor" });
    expect(reportV2Render.buildRelativeKeyRelationship("C", "minor")).toEqual({ note: "D#", label: "Relative major: D# major" });
  });

  it("retains business and A&R strengths and risks in the SWOT evidence set", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence = {
      ...input.evidence,
      rightsClearanceVerified: false,
      artistMarketContext: {
        positioningStatement: "The artist is developing a performance-led contemporary soul identity.",
        audienceSegments: ["Listeners of contemporary soul and live vocal performance"],
        artistGoals: ["Build a credible live-performance profile"],
      },
    };
    input.assessment = {
      ...input.assessment,
      confidence: 0.8,
      strengths: ["The artist has a distinctive identity and a recognizable catalogue proposition."],
      risks: ["Rights clearance is pending and release-version metadata differs across providers."],
    };
    const lines = buildSwotSmartLines(input).join(" ");
    expect(lines).toContain("distinctive identity");
    expect(lines).toContain("Rights clearance");
  });

  it("keeps unreviewed Human Nature role hypotheses separate from measured boundaries and uses no reference-song priors", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence = { ...input.evidence, artist: "Michael Jackson", title: "Human Nature", genre: "Pop", rightsClearanceVerified: false };
    input.sonicDna = { ...input.sonicDna, durationSeconds: 248 };
    input.vocalAndSectionPageData = {
      energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      energyOverTime: Array.from({ length: 497 }, (_, index) => ({ timeSeconds: index * 0.5, value: -24 + 2 * Math.sin(index / 17) })),
      inferredSections: [
        { label: "Intro", startSeconds: 0, endSeconds: 37, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 37, endSeconds: 53, ...testSectionEvidence },
        { label: "Section 3", startSeconds: 53, endSeconds: 61, ...testSectionEvidence },
        { label: "Verse 1", startSeconds: 61, endSeconds: 84, ...testSectionEvidence },
      ],
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    const expectedSections = [
      ["Section 1", 0, 37],
      ["Section 2", 37, 53],
      ["Section 3", 53, 61],
      ["Section 4", 61, 84],
    ];
    expect(adaptReportV2(input).structure?.map(section => [section.label, section.startSeconds, section.endSeconds])).toEqual(expectedSections);
    expect(reportV2Render.buildPage3ArrangementEvidence(input).sections.map(section => [section.label, section.startSeconds, section.endSeconds])).toEqual(expectedSections);
    expect(model.suggested.sections.map(section => [section.label, section.startSeconds, section.endSeconds])).toEqual(expectedSections);
    expect(model.suggested.sections.map(section => section.candidateRole)).toEqual(["Intro", "Chorus 1", undefined, "Verse 1"]);
    expect(model.suggested.sections.every(section => section.adjustment === 0)).toBe(true);
    expect(model.summary).toMatch(/section-aware editorial energy target/i);
    expect(model.summary).toMatch(/human listening review/i);
    expect(model.summary).not.toMatch(/role hypotheses|may be (?:Intro|Chorus|Verse)/i);
    expect(model.summary).toMatch(/sections retain neutral labels|section numbers identify boundaries/i);
    expect(model.summary).not.toMatch(/reference-song|role-level energy priors|exact artist\/title match/i);
    expect(model.suggested.sections.map(section => section.ruleFired).join(" ")).not.toContain("REFERENCE_ARRANGEMENT_ENERGY_PRIOR");
  });

  it("does not import reference-song labels or timestamps into a different master edit", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence = { ...input.evidence, artist: "Michael Jackson", title: "Human Nature" };
    input.vocalAndSectionPageData = {};
    input.sonicDna = { ...input.sonicDna, durationSeconds: 240, vocalArrangementAnalysis: undefined,
      structure: [{ label: "Intro", startSeconds: 0, endSeconds: 14, ...testSectionEvidence },
        { label: "Verse 1", startSeconds: 14, endSeconds: 48, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 48, endSeconds: 68, ...testSectionEvidence }] };
    const adapted = adaptReportV2(input);
    expect(adapted.structure?.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
    expect(adapted.structure?.map(section => [section.startSeconds, section.endSeconds])).toEqual([[0, 14], [14, 48], [48, 68]]);
  });
});



describe("reader-facing candidate tempo display", () => {
  it("formats low-confidence tempo candidates consistently without the awkward candidate-tempo phrase", () => {
    expect(formatTempoDisplayLabel("100 BPM candidate tempo")).toBe("100 BPM (candidate)");
    expect(formatTempoDisplayLabel("93 BPM · review pulse")).toBe("93 BPM · review pulse");
  });
});

describe("cover and identity-source consistency regressions", () => {
  it("does not repeat a provisional key in the executive summary or describe a candidate tempo awkwardly", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.sonicDna = {
      ...input.sonicDna,
      bpm: 100,
      tempoConfidence: 0.32,
      harmonicFeatures: {
        ...(input.sonicDna.harmonicFeatures ?? {}),
        tonalResolution: {
          status: "PROVISIONAL",
          tonic: "F#",
          mode: "major",
          windowAgreement: 0.38,
        },
      },
      loudnessLufs: -11.4,
    };
    input.tonalResolution = input.sonicDna.harmonicFeatures.tonalResolution;
    const summary = reportV2Render.buildExecutiveSummary(input);
    expect(summary).toContain("Provisional song key: F# major.");
    expect(summary).toContain("Key-window agreement: 38%.");
    expect(summary).toContain("100 BPM (candidate)");
    expect(summary).not.toMatch(/key reading provisional F# major/i);
    expect(summary).not.toContain("candidate tempo");
  });

  it("does not attribute a conflicting album value to only one source when several sources were checked", () => {
    const input = {
      evidence: {
        album: "Hole-Hearted - EP",
        metadataSourcesChecked: ["apple_music", "id3"],
        fieldProvenance: { album: "apple_music" },
        reconciliation: {
          conflicts: [{ field: "album", values: ["Hole-Hearted - EP", "Hole-Hearted"] }],
        },
      },
      sonicDna: {},
    } as any;
    expect(buildIdentityReconciliationRows(input).find(row => row.field === "Album")?.source)
      .toBe("Multiple sources checked");
  });
});

describe("full-report cross-page consistency regressions", () => {
  it("uses the same nearest-second boundary labels as the section guide", () => {
    expect(formatArrangementTimelineTime(17.5)).toBe("0:18");
    expect(formatArrangementTimelineTime(56.98)).toBe("0:57");
  });


  it("requires identity, release, rights, genre and human-listening evidence before post-release activation", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.auditId = "post-release-ready-fixture";
    input.generatedAt = "2026-11-09T00:00:00.000Z";
    input.evidence.dspLink = "https://open.spotify.com/track/post-release-ready-fixture";
    input.evidence.isrc = "USFIX2600001";
    input.evidence.catalogSources = [{
      status: "recognized", platform: "apple_music", catalogId: "post-release-ready-fixture",
      canonicalUrl: "https://music.apple.com/us/song/post-release-ready-fixture",
    }];
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "apple_music" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "post-ready-apple", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "post-ready-tidal", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
    ];
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.reconciliation = {
      reconciledFields: ["artist", "title", "isrc", "genre", "releaseDate"],
      conflicts: [],
      releaseContextDifferences: [],
    };
    input.evidence.rightsClearanceVerified = true;
    input.evidence.deliveryConfirmed = true;
    input.evidence.releaseStatusVerified = true;
    input.evidence.masterApprovalVerified = true;
    input.evidence.humanListeningReview = {
      auditId: input.auditId,
      reviewer: "human_listener",
      overallNotes: "Full master reviewed and hook timestamps confirmed.",
      decisions: [{ timeSeconds: 32, startSeconds: 32, endSeconds: 45, category: "section", decision: "confirm", automatedLabel: "Chorus" }],
    };
    expect(isPostReleaseCampaignReady(input)).toBe(true);
    input.evidence.rightsClearanceVerified = false;
    expect(isPostReleaseCampaignReady(input)).toBe(false);
  });

  it("does not treat a reconciled-field flag as a valid recording identifier", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/missing-isrc-fixture";
    input.evidence.isrc = "";
    input.evidence.catalogSources = [{ status: "recognized", platform: "Apple Music" }];
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "apple_music" };
    input.evidence.reconciliation = {
      reconciledFields: ["isrc", "genre", "releaseDate"],
      conflicts: [],
      releaseContextDifferences: [],
    };
    input.evidence.rightsClearanceVerified = true;
    input.evidence.deliveryConfirmed = true;
    input.evidence.releaseStatusVerified = true;
    input.evidence.masterApprovalVerified = true;
    input.evidence.humanListeningReview = {
      reviewer: "human_listener",
      overallNotes: "Full master reviewed and hook timestamps confirmed.",
      decisions: [{ timeSeconds: 32, category: "hook", decision: "approved" }],
    };
    expect(isPostReleaseCampaignReady(input)).toBe(false);
    expect(buildMusicBrainzLookupNote(input)).toMatch(/not attempted because no valid recording code \(ISRC\)/i);
  });

  it("surfaces MusicBrainz provider failures instead of hiding them because the lookup was attempted", () => {
    const input = {
      evidence: {
        isrc: "USSM19902992",
        metadataSourcesChecked: ["apple_music", "musicbrainz"],
        providerOutcomes: [{
          provider: "musicbrainz",
          status: "unavailable",
          reason: "MusicBrainz ISRC lookup failed with HTTP 503",
        }],
      },
      sonicDna: {},
    } as any;
    expect(buildMusicBrainzLookupNote(input)).toBe("MusicBrainz lookup was attempted but the request failed (HTTP 503).");
  });

  it("surfaces Spotify HTTP failures from stored catalogue-provider outcomes", () => {
    const input = {
      evidence: {
        providerOutcomes: [{
          provider: "spotify",
          status: "unavailable",
          reason: "Spotify API returned HTTP 403 Forbidden",
        }],
      },
    } as any;
    expect(reportV2Render.buildSpotifyCatalogLookupNote(input)).toMatch(/Spotify track lookup was attempted/i);
    expect(reportV2Render.buildSpotifyCatalogLookupNote(input)).toMatch(/HTTP 403/i);
  });

  it("explains why no named playlist shortlist was returned", () => {
    const input = {
      evidence: {
        playlistDiscovery: {
          status: "unavailable",
          candidates: [],
          outcomes: [
            { provider: "spotify", status: "unavailable", reason: "Spotify API returned HTTP 403 Forbidden" },
            { provider: "apple_music", status: "not_configured", reason: "Apple Music developer token is not configured." },
          ],
        },
      },
    } as any;
    const note = reportV2Render.buildPlaylistDiscoveryAvailabilityLine(input);
    expect(note).toMatch(/No named playlist shortlist/i);
    expect(note).toMatch(/spotify/i);
    expect(note).toMatch(/HTTP 403/i);
    expect(note).toMatch(/Apple Music: not connected; no lookup attempted/i);
  });

  it("replaces pre-release and stale anniversary instructions in a post-release execution plan", () => {
    const fallback = "Run the approved post-release campaign and review dated reporting against the baseline.";
    expect(reportV2Render.sanitizeCampaignPhaseCopy(
      "Develop a targeted pre-release activation plan and launch on the anniversary week.",
      "POST_RELEASE",
      fallback,
      false,
    )).toBe(fallback);
    expect(reportV2Render.sanitizeCampaignPhaseCopy(
      "Monitor the post-release catalogue campaign and report outcomes.",
      "POST_RELEASE",
      fallback,
      false,
    )).toBe("Monitor the post-release catalogue campaign and report outcomes.");
  });

  it("reports actual Last.fm tags only when a qualitative result is present", () => {
    const withTags = buildDiscoveryContextLine({
      evidence: {
        externalResearch: {
          items: [{
            source: "lastfm",
            use: "context_only",
            summary: "Community-applied track tags: afro soul, alternative R&B",
            retrievedAt: "2026-12-11T23:00:00.000Z",
          }],
          limitations: [],
        },
      },
    } as any);
    expect(withTags).toContain("afro soul, alternative R&B");
    expect(withTags).toMatch(/qualitative discovery context only/i);
    expect(withTags).not.toContain("streams, listeners or commercial performance are established");

    const withoutTags = buildDiscoveryContextLine({
      evidence: {
        externalResearch: {
          items: [],
          limitations: ["Last.fm track context was unavailable for this audit."],
        },
      },
    } as any);
    expect(withoutTags).toContain("No Last.fm community-tag result is included");
    expect(withoutTags).toContain("not evidence of streams, listeners or commercial performance");
  });

  it("uses the same winning transition path in narrative summaries and chart markers", () => {
    const transitions = [
      { id: "T1", carriesEnergyToEnd: true },
      { id: "T2", carriesEnergyToEnd: true },
      { id: "T3", carriesEnergyToEnd: true },
      { id: "T4", carriesEnergyToEnd: true },
      { id: "T5", carriesEnergyToEnd: true },
    ] as any;
    expect(getTransitionContinuitySummaryIds({ transitions, winningPath: ["T1", "T2", "T5"] } as any))
      .toEqual(["T1", "T2", "T5"]);
  });

  it("removes historical release-day and pre-release instructions from post-release priorities", () => {
    const priorities = [
      "Upload high-resolution artwork at least two weeks before 2025-08-24",
      "On release day, activate platform editorial tools and send the press kit",
      "After identity and rights checks, prepare a source-checked catalogue reactivation pack",
    ];
    expect(filterReleasePrioritiesForLifecycle(priorities, "POST_RELEASE"))
      .toEqual(["After identity and rights checks, prepare a source-checked catalogue reactivation pack"]);
  });


  it("uses canonical vocal-band coverage consistently instead of a conflicting legacy percentage", () => {
    const input = {
      sonicDna: {
        vocalArrangementAnalysis: {
          arrangementAnalysis: {
            status: "INFERRED_PROVISIONAL",
            vocalSummary: { coverageRatio: 0.994, intervals: [], medianRegisterHz: 178.7 },
          },
        },
      },
      vocalAndSectionPageData: { vocalPresencePct: 98.6 },
    } as any;
    expect(buildVocalActivityCoveragePct(input)).toBe(99.4);
  });

  it("uses canonical arrangement occurrence labels in human-listening instructions instead of generic sections", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.vocalAndSectionPageData = undefined;
    input.sonicDna.vocalArrangementAnalysis = {
      arrangementAnalysis: {
        status: "PROVISIONAL",
        sections: [
          { label: "Intro", startSeconds: 0, endSeconds: 12, ...testSectionEvidence },
          { label: "Verse 3", startSeconds: 12, endSeconds: 36, ...testSectionEvidence },
          { label: "Hook", startSeconds: 36, endSeconds: 52, ...testSectionEvidence },
        ],
        transitions: [{ id: "T1", timeSeconds: 12, ...testTransitionEvidence }],
      },
    };
    const checks = reportV2Render.buildHumanListeningChecks(input).join(" ");
    expect(checks).toContain("Section 2");
    expect(checks).not.toMatch(/Intro, Verse, Chorus, Bridge and Outro/i);
  });

  it("keeps Days 31-60 in research and preparation when post-release approval gates remain open", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/post-release-gate-fixture";
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      conflicts: [{ field: "album", values: ["Hole-Hearted - EP", "Hole-Hearted"] }],
    };
    input.assessment.executionPlan = {
      ...(input.assessment.executionPlan ?? {}),
      days60: "Run a focused post-release positioning test and activate creator cutdowns.",
    };
    const plan = buildDays3160Plan(input);
    expect(plan).toMatch(/hold|research|preparation/i);
    expect(plan).not.toMatch(/activate creator cutdowns|run a focused post-release positioning test/i);
  });
});


describe("uploaded-master arrangement and energy report regressions", () => {
  it("retains measured neutral section boundaries on Page 3 when semantic song-form labels abstain", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence = { ...input.evidence, fixture: false, masterAudio: { evidenceClass: "OBSERVED", provenance: "uploaded_audio_master" } };
    input.sonicDna = { ...input.sonicDna, provenance: "uploaded_audio_master" };
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      inferredSections: [
        { label: "Section 1", startSeconds: 0, endSeconds: 48, provisional: true, status: "ABSTAINED", abstained: true },
        { label: "Section 2", startSeconds: 48, endSeconds: 96, provisional: true, status: "ABSTAINED", abstained: true },
        { label: "Section 3", startSeconds: 96, endSeconds: 144, provisional: true, status: "ABSTAINED", abstained: true },
        { label: "Section 4", startSeconds: 144, endSeconds: 192, provisional: true, status: "ABSTAINED", abstained: true },
      ],
      detectedTransitions: [
        { id: "T1", timestampSeconds: 48, fromLabel: "Section 1", toLabel: "Section 2", reason: "Measured energy/novelty boundary" },
        { id: "T2", timestampSeconds: 96, fromLabel: "Section 2", toLabel: "Section 3", reason: "Measured energy/novelty boundary" },
      ],
    };
    expect(buildArrangementGuidanceSummary(input)).toMatch(/Section 1, Section 2, Section 3, Section 4/);
    expect(buildArrangementGuidanceSummary(input)).toMatch(/neutral label|unclassified/i);
  });

  it("plots a persisted measured whole-master energy envelope when the explicit marker is absent but audio provenance is present", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence = { ...input.evidence, fixture: false, masterAudio: undefined };
    input.vocalAndSectionPageData = {};
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: { ...input.sonicDna.vocalArrangementAnalysis, energyOverTime: [] },
      vocalFeatures: { ...input.sonicDna.vocalFeatures, energyOverTime: [] },
      provenance: "uploaded_audio_master",
      durationSeconds: 192.048,
      sampleRate: 48000,
      channels: 2,
      energyOverTime: Array.from({ length: 24 }, (_, index) => ({
        timeSeconds: index * 8 + 4,
        value: -24 + Math.sin(index / 3) * 4,
      })),
    };
    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(model.original.available).toBe(true);
    expect(model.original.points.length).toBeGreaterThan(4);
    expect(model.diagnostics.sourceField).toBe("sonicDna.energyOverTime");
  });
});


describe("actionable A&R positioning copy", () => {
  it("puts practical EPK, visual and content deliverables before unsupported market claims", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence.fixture = false;
    const lines = buildMarketStrategyAnswerLines(input).join(" ");
    expect(lines).toMatch(/Audience hypotheses, not analytics.*Regional scene fit working direction.*not audience-demand evidence/i);
    expect(lines).not.toMatch(/one-page EPK|press images|content pillars|visual treatment/i);
    expect(lines).not.toMatch(/guaranteed streams|confirmed audience demand/i);
  });
});


describe("Page 10 arrangement reference consistency", () => {
  it("does not claim section labels or transition cues appear on Page 3 when the arrangement sequence abstains", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: {
        arrangementAnalysis: {
          status: "UNAVAILABLE",
          sections: [],
          transitions: [],
          vocalSummary: { intervals: [], coverageRatio: null },
        },
      },
    };
    const line = reportV2Render.buildArrangementReferenceLine(input);
    const checks = reportV2Render.buildHumanListeningChecks(input).join(" ");
    expect(line).toMatch(/no reportable section sequence/i);
    expect(line).toMatch(/no transition cues cleared the evidence threshold/i);
    expect(line).not.toMatch(/transition cues are shown on page 3/i);
    expect(checks).not.toMatch(/Confirm, revise or reject these section labels against the recording: Section 1, Section 2/i);
    expect(checks).toMatch(/Review the full master for hook recall, section boundaries, vocal\/instrument distinction and ending/i);
  });

  it("describes section labels and transition cues only when those records are present", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const twoIntervalArrangement = {
      status: "INFERRED_PROVISIONAL",
      sections: [
        { id: "S1", displayLabel: "Section 1", startSeconds: 0, endSeconds: 20 },
        { id: "S2", displayLabel: "Section 2", startSeconds: 20, endSeconds: 40 },
      ],
      transitions: [
        { id: "T1", timestampSeconds: 20, fromLabel: "Section 1", toLabel: "Section 2" },
      ],
      vocalSummary: { intervals: [], coverageRatio: 0 },
    };
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: { arrangementAnalysis: twoIntervalArrangement },
    };
    input.vocalAndSectionPageData = { arrangementAnalysis: twoIntervalArrangement };
    input.evidence = { ...input.evidence, humanListeningReview: undefined };
    const line = reportV2Render.buildArrangementReferenceLine(input);
    expect(line).toMatch(/2 measured intervals are available/i);
    expect(line).toMatch(/transition cues are shown on page 3/i);
    expect(line).toMatch(/segmentation coverage is limited/i);
    expect(line).toMatch(/does not establish a complete arrangement map/i);
    expect(line).toMatch(/2 measured intervals/i);
  });

  it("reports transition cues only when Page 3 can map them to a reportable sequence", () => {
    const input = structuredClone(fullAudioFixture) as any;
    // This positive-path fixture must satisfy the same provenance and confidence
    // gates as a real uploaded master; the base renderer fixture is synthetic-only.
    input.evidence = {
      ...input.evidence,
      masterAudio: { evidenceClass: "OBSERVED", provenance: "uploaded_audio_master" },
    };
    input.sonicDna = {
      ...input.sonicDna,
      vocalArrangementAnalysis: {
        arrangementAnalysis: {
          status: "INFERRED_PROVISIONAL",
          sections: [
            { id: "S1", label: "Verse 1", startSeconds: 0, endSeconds: 20, confidence: 0.72 },
            { id: "S2", label: "Chorus", startSeconds: 20, endSeconds: 40, confidence: 0.74 },
          ],
          transitions: [
            { id: "T1", timestampSeconds: 20, fromLabel: "Verse 1", toLabel: "Chorus", ruleFired: "ENERGY_SHIFT", evidenceRef: "arrangement.transitions.1" },
          ],
          vocalSummary: { intervals: [], coverageRatio: 0 },
        },
      },
    };
    const line = reportV2Render.buildArrangementReferenceLine(input);
    expect(line).toMatch(/transition cues are shown on page 3/i);
  });
});


describe("timestamped human section corrections", () => {
  it("applies a ranged section correction to the matching arrangement interval without rewriting measured boundaries", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "human-review-overlay-test";
    input.evidence = { ...input.evidence, humanListeningReview: { auditId: input.auditId, decisions: [
      { timeSeconds: 77, startSeconds: 77, endSeconds: 104, category: "section", decision: "correct", automatedLabel: "Verse 2", correctedLabel: "Pre-Chorus", note: "Build and harmonic lift." },
    ] } };
    const correctedIntervals = [
      { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
      { label: "Verse 2", startSeconds: 76, endSeconds: 105, provisional: true, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 105, endSeconds: 130, provisional: true, ...testSectionEvidence },
    ];
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      humanArrangementReview: undefined,
      arrangementAnalysis: { ...input.vocalAndSectionPageData.arrangementAnalysis, sections: correctedIntervals },
      inferredSections: correctedIntervals,
    };
    input.sonicDna = { ...input.sonicDna, vocalArrangementAnalysis: {
      ...input.sonicDna.vocalArrangementAnalysis,
      arrangementAnalysis: { ...input.sonicDna.vocalArrangementAnalysis.arrangementAnalysis, sections: [
        { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
        { label: "Verse 2", startSeconds: 76, endSeconds: 105, provisional: true, ...testSectionEvidence },
        { label: "Chorus", startSeconds: 105, endSeconds: 130, provisional: true, ...testSectionEvidence },
      ] },
    } };
    const sections = reportV2Render.buildPage3ArrangementEvidence(input).sections;
    expect(sections.find((section: any) => section.startSeconds === 76)).toMatchObject({
      label: "Pre-Chorus", status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW",
    });
    expect(sections.find((section: any) => section.label === "Pre-Chorus")).toMatchObject({
      startSeconds: 76, endSeconds: 105,
    });
    expect(sections.find((section: any) => section.startSeconds === 105)).toMatchObject({
      label: "Section 3", candidateRole: "Chorus",
    });
  });

  it("does not promote rejected or point-only section annotations into arrangement labels", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "human-review-rejection-test";
    input.evidence = { ...input.evidence, masterAudio: { provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" }, humanListeningReview: { decisions: [
      { timeSeconds: 77, category: "section", decision: "reject", automatedLabel: "Verse 2" },
      { timeSeconds: 110, category: "section", decision: "correct", correctedLabel: "Bridge" },
    ] } };
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      humanArrangementReview: undefined,
      // The renderer prefers the page-level canonical arrangement over
      // inferredSections and Sonic DNA. Override that source too, otherwise
      // the original fixture timeline masks the rejected-annotation scenario.
      arrangementAnalysis: {
        ...input.vocalAndSectionPageData.arrangementAnalysis,
        sections: [
          { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
          { label: "Verse 2", startSeconds: 76, endSeconds: 105, provisional: true, ...testSectionEvidence },
          { label: "Chorus", startSeconds: 105, endSeconds: 130, provisional: true, ...testSectionEvidence },
        ],
      },
      inferredSections: [
        { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
        { label: "Verse 2", startSeconds: 76, endSeconds: 105, provisional: true, ...testSectionEvidence },
        { label: "Chorus", startSeconds: 105, endSeconds: 130, provisional: true, ...testSectionEvidence },
      ],
    };
    input.sonicDna = { ...input.sonicDna, durationSeconds: 180, vocalArrangementAnalysis: {
      ...input.sonicDna.vocalArrangementAnalysis,
      arrangementAnalysis: { ...input.sonicDna.vocalArrangementAnalysis.arrangementAnalysis, sections: [
        { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
        { label: "Verse 2", startSeconds: 76, endSeconds: 105, provisional: true, ...testSectionEvidence },
        { label: "Chorus", startSeconds: 105, endSeconds: 130, provisional: true, ...testSectionEvidence },
      ] },
    } };
    const sections = reportV2Render.buildPage3ArrangementEvidence(input).sections;
    expect(sections.find((section: any) => section.startSeconds === 76)).toMatchObject({
      label: "Section 2",
      candidateRole: "Verse 2",
    });
    expect(sections.find((section: any) => section.startSeconds === 76)?.status).not.toBe("HUMAN_REVIEWED");
  });
});

describe("persisted human arrangement decisions and Page 8 editorial contour", () => {
  it("applies persisted interval-scoped human decisions when the inferred timeline ends slightly before the master tail", () => {
    const input = structuredClone(philloAuditInput) as any;
    const duration = Number(input.sonicDna.durationSeconds ?? input.sonicDna.vocalArrangementAnalysis.durationSeconds);
    const firstReviewedStart = duration - 33;
    const secondReviewedStart = duration - 13;
    input.auditId = "review-test-audit";
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      inferredSections: [
        { label: "Section 1", startSeconds: 0, endSeconds: firstReviewedStart, ...testSectionEvidence },
        { label: "Section 2", startSeconds: firstReviewedStart, endSeconds: secondReviewedStart, ...testSectionEvidence },
        { label: "Section 3", startSeconds: secondReviewedStart, endSeconds: duration - 0.2, ...testSectionEvidence },
      ],
    };
    input.evidence.humanListeningReview = {
      auditId: input.auditId,
      reviewer: "human_listener", submittedAt: "2026-12-23T12:00:00.000Z", revision: 1,
      decisions: [
        { id: "decision-1", category: "section", decision: "correct", automatedLabel: "Section 2", correctedLabel: "Final Chorus", startSeconds: firstReviewedStart, endSeconds: secondReviewedStart, note: "Human listener confirmed the final repeated section." },
        { id: "decision-2", category: "section", decision: "correct", automatedLabel: "Section 3", correctedLabel: "Outro", startSeconds: secondReviewedStart, endSeconds: duration - 0.2, note: "Human listener confirmed the closing passage." },
      ],
    };
    const source = reportV2Render.mergedVocalArrangementSource(input);
    expect(source.humanArrangementReview).toMatchObject({
      auditId: "review-test-audit", source: "USER_REVIEW", status: "CONFIRMED", scope: "section_intervals",
      reviewer: "human_listener", revision: 1,
    });
    const checks = reportV2Render.buildHumanListeningChecks(input).join(" ");
    expect(checks).toMatch(/Final Chorus.*Outro.*human listening review/i);
  });
  it("retains only the exact legacy Phillo human review when audit identity and duration match", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "d2790023-0b4d-431b-a00a-3d7b484ebf33";
    input.vocalAndSectionPageData = { ...input.vocalAndSectionPageData, humanArrangementReview: undefined };
    const review = reportV2Render.mergedVocalArrangementSource(input).humanArrangementReview;
    expect(review).toMatchObject({
      auditId: input.auditId, source: "USER_REVIEW", status: "CONFIRMED", scope: "terminal_sections",
      sections: [
        { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
        { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 },
      ],
    });

    const wrongAudit = structuredClone(input) as any;
    wrongAudit.auditId = "another-audit";
    expect(reportV2Render.mergedVocalArrangementSource(wrongAudit).humanArrangementReview).toBeUndefined();

    const wrongDuration = structuredClone(input) as any;
    wrongDuration.sonicDna.durationSeconds = 210;
    expect(reportV2Render.mergedVocalArrangementSource(wrongDuration).humanArrangementReview).toBeUndefined();
  });

  it("does not apply a listening review whose audit ID belongs to another job", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "review-owner-audit";
    input.evidence.humanListeningReview = {
      auditId: "different-audit",
      reviewer: "human_listener",
      decisions: [{
        id: "foreign-review",
        category: "section",
        decision: "correct",
        automatedLabel: "Section 2",
        correctedLabel: "Final Chorus",
        startSeconds: 159.289,
        endSeconds: 179.397,
      }],
    };
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      humanArrangementReview: {
        auditId: "different-audit", source: "USER_REVIEW", status: "CONFIRMED",
        scope: "terminal_sections", sections: [
          { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
          { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 },
        ],
      },
    };
    expect(reportV2Render.mergedVocalArrangementSource(input).humanArrangementReview).toBeUndefined();
  });

  it("uses the supplied human listening review for Final Chorus -> Outro without changing the reviewed boundaries", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "d2790023-0b4d-431b-a00a-3d7b484ebf33";
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      humanArrangementReview: {
        auditId: input.auditId,
        source: "USER_REVIEW", status: "CONFIRMED", scope: "terminal_sections",
        reason: "Terminal section roles and boundaries reflect the user's listening review.",
        sections: [
          { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
          { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 },
        ],
      },
      inferredSections: [
        { label: "Intro", startSeconds: 0, endSeconds: 18, provisional: true, ...testSectionEvidence },
        { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 57, endSeconds: 76, provisional: true, ...testSectionEvidence },
        { label: "Verse 2", startSeconds: 76, endSeconds: 131, provisional: true, ...testSectionEvidence },
        { label: "Chorus 2", startSeconds: 131, endSeconds: 159, provisional: true, ...testSectionEvidence },
        { label: "Final Chorus", startSeconds: 159, endSeconds: 179, provisional: true, ...testSectionEvidence },
        { label: "Verse 3", startSeconds: 179, endSeconds: 192, provisional: true, ...testSectionEvidence },
      ],
      humanArrangementReview: {
        auditId: "d2790023-0b4d-431b-a00a-3d7b484ebf33",
        source: "USER_REVIEW", status: "CONFIRMED", scope: "terminal_sections",
        reason: "The closing sequence reflects the user's listening review, not DSP classification.",
        sections: [
          { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
          { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 },
        ],
      },
    };

    const checks = reportV2Render.buildHumanListeningChecks(input).join(" ");
    expect(checks).toContain("Final Chorus");
    expect(checks).toContain("Outro");
    expect(checks).not.toContain("Verse 3");
  });

  it("draws a distinct proposed editorial curve over the measured Phillo master contour", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.auditId = "d2790023-0b4d-431b-a00a-3d7b484ebf33";
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      humanArrangementReview: {
        auditId: input.auditId,
        source: "USER_REVIEW", status: "CONFIRMED", scope: "terminal_sections",
        reason: "Terminal section roles and boundaries reflect the user's listening review.",
        sections: [
          { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
          { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 },
        ],
      },
      inferredSections: [
        { label: "Intro", startSeconds: 0, endSeconds: 18, provisional: true, ...testSectionEvidence },
        { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
        { label: "Chorus 1", startSeconds: 57, endSeconds: 76, provisional: true, ...testSectionEvidence },
        { label: "Verse 2", startSeconds: 76, endSeconds: 131, provisional: true, ...testSectionEvidence },
        { label: "Chorus 2", startSeconds: 131, endSeconds: 159, provisional: true, ...testSectionEvidence },
        { label: "Final Chorus", startSeconds: 159, endSeconds: 179, provisional: true, ...testSectionEvidence },
        { label: "Verse 3", startSeconds: 179, endSeconds: 192, provisional: true, ...testSectionEvidence },
      ],
    };

    const model = reportV2Render.buildPage8EnergyContourModel(input);
    expect(input.sonicDna.vocalArrangementAnalysis.energyOverTimeMethod).toBe("SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS");
    expect(input.sonicDna.vocalArrangementAnalysis.energyOverTime).toHaveLength(379);
    expect(model.diagnostics.sourceField).toBe("sonicDna.vocalArrangementAnalysis.energyOverTime");
    expect(model.diagnostics.sourceMethod).toBe("SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS");
    expect(model.diagnostics.rawPointCount).toBe(379);
    expect(model.original.available).toBe(true);
    expect(model.suggested.available).toBe(true);
    expect(model.suggested.points).toHaveLength(201);
    const reviewedFinalChorus = model.suggested.sections.find((section: any) => section.label === "Final Chorus");
    const reviewedOutro = model.suggested.sections.find((section: any) => section.label === "Outro");
    expect(reviewedFinalChorus?.adjustment).toBeGreaterThan(0);
    expect(reviewedOutro?.adjustment).toBeLessThan(0);
    expect(model.summary).toMatch(/section-aware editorial energy target/i);
    expect(model.summary).toMatch(/not measured/i);
    expect(model.summary).not.toContain("available..");

    const pageScopedInput = structuredClone(input) as any;
    pageScopedInput.vocalAndSectionPageData = structuredClone(input.sonicDna.vocalArrangementAnalysis);
    const pageScopedModel = reportV2Render.buildPage8EnergyContourModel(pageScopedInput);
    expect(pageScopedModel.diagnostics.sourceField).toBe("vocalAndSectionPageData.energyOverTime");
    expect(model.suggested.sections.slice(-2).map(section => section.label)).toEqual(["Final Chorus", "Outro"]);
    expect(model.suggested.sections.slice(-2).map(section => [section.startSeconds, section.endSeconds])).toEqual([[159.289, 179.397], [179.397, 192.037]]);
    expect(model.suggested.points.some((point, index) => Math.abs(point.energy - model.original.points[index]!.energy) >= 0.05)).toBe(true);
    expect(model.summary).toMatch(/human listening review|editorial target/i);
    expect(model.summary).toMatch(/100 BPM candidate/i);
    expect(model.summary).not.toMatch(/100 BPM confirmed/i);
  });
});


describe("Phillo page-by-page evidence and execution corrections", () => {
  it("builds Page 3 from the human-reviewed terminal sequence while retaining neutral earlier boundaries", () => {
    const { sections, transitions } = reportV2Render.buildPage3ArrangementEvidence(philloAuditInput);
    expect(sections.slice(-2).map(section => section.label)).toEqual(["Final Chorus", "Outro"]);
    expect(sections.slice(0, -2).filter(section => /^Section \d+$/i.test(String(section.label))).length).toBeGreaterThanOrEqual(20);
    expect(transitions).toHaveLength(sections.length - 1);
    expect(transitions.at(-1)).toMatchObject({
      fromLabel: "Final Chorus",
      toLabel: "Outro",
      status: "HUMAN_REVIEWED",
      ruleFired: "USER_LISTENING_REVIEW",
    });
  });

  it("does not overstate Apple Music and ID3 identity matching on the cover", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.releaseStrategy = {
      ...(input.assessment.releaseStrategy ?? {}),
      recommendation: "The track Phillo by Stunixx was released on 2025-08-24 and is confirmed (matched) across Apple Music and ID3 metadata.",
    };
    const nextStep = buildNextActionLine(input);
    expect(nextStep).not.toMatch(/confirmed\s*\(matched\)\s*across Apple Music and ID3/i);
    expect(nextStep).toMatch(/confirm the recording identity|recording version|release-version mapping/i);
  });

  it("shows field-by-field source provenance and discloses missing album value attribution", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      reconciledFields: ["artist", "title"],
    };
    const rows = buildIdentityReconciliationRows(input);
    const album = rows.find(row => row.field === "Album");
    const title = rows.find(row => row.field === "Track");
    const releaseDate = rows.find(row => row.field === "Release date");
    expect(album?.value).toContain("Hole-Hearted - EP");
    expect(album?.value).toContain("Hole-Hearted");
    expect(album?.source).toMatch(/Apple Music.*Audio file tags/i);
    expect(album?.source).toMatch(/value-level attribution unavailable/i);
    expect(title?.source).toMatch(/Apple Music.*Audio file tags.*field-level match/i);
    expect(releaseDate?.source).toBe("Apple Music");
  });

  it("states positioning and audience groups as hypotheses rather than analytics", () => {
    const lines = reportV2Render.buildMandatoryArAnswerLines(philloAuditInput).join(" ");
    const marketLines = buildMarketStrategyAnswerLines(philloAuditInput).join(" ");
    expect(marketLines).toMatch(/Audience hypotheses, not analytics/i);
    expect(marketLines).toMatch(/Regional scene fit working direction/i);
    expect(marketLines).toMatch(/not audience-demand evidence/i);
    expect(lines).toMatch(/5\. Audience\/territory:.*Audience hypotheses, not analytics.*Regional scene fit hypothesis.*not audience-demand evidence/i);
    expect(lines).not.toMatch(/established audience|confirmed audience segment|observed listener groups are established/i);
  });

  it("exposes a compact, source-grounded regional-fit hypothesis for the campaign page", () => {
    const line = buildRegionalFitHypothesisLine(philloAuditInput);
    expect(line).toMatch(/Regional scene-fit hypothesis/i);
    expect(line).toContain("Afro Soul");
    expect(line).toMatch(/No audience demand is inferred/i);
    expect(line).not.toMatch(/confirmed audience demand|observed audience performance/i);
    expect(line.length).toBeLessThanOrEqual(200);
  });

  it("retains a compact genre-led regional research hypothesis when artist context is absent", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.evidence = { ...input.evidence, genre: null, providerGenre: null };
    input.sonicDna = { ...input.sonicDna, genreClassification: { primaryGenre: "Pop" } };
    const line = buildRegionalFitHypothesisLine(input);
    expect(line).toMatch(/regional scene-fit hypothesis/i);
    expect(line).toContain("Pop");
    expect(line).toMatch(/dated sources|independent sources/i);
    expect(line).toMatch(/demand is not inferred|no audience demand/i);
    expect(line).not.toContain("No target territory is proposed");
    expect(line.length).toBeLessThanOrEqual(200);
  });

  it("keeps SWOT items evidence-linked and removes unsupported Apple Music/ID3 match claims", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.strengths = [
      "The release date (2025-08-24) and title are matched across Apple Music and ID3 metadata, providing a reliable release context for planning.",
      "Catalogue identity: artist, track are matched to source records.",
    ];
    input.assessment.risks = [
      "Vocal activity is undetermined due to signal-diagnostic limitations, creating uncertainty around lyrical content and vocal-centric promotion.",
      "Rights and delivery readiness: check label or self-releasing imprint attribution against the live catalogue and distributor record.",
    ];
    const swot = buildSwotSmartLines(input).join(" ");
    const counts = reportV2Render.buildStrengthRiskSummary(input);
    expect(counts.strengthCount).toBe(0);
    expect(counts.riskCount).toBe(0);
    expect(counts.businessRiskCount).toBe(1);
    expect(counts.businessRisks.join(" ")).toMatch(/rights and delivery readiness/i);
    expect(swot).not.toMatch(/release date and title are matched across Apple Music and ID3/i);
    expect(swot).not.toMatch(/Apple Music returns artist, track and release-date metadata/i);
    expect(swot).not.toMatch(/mixed-master vocal-range activity|vocal-band activity/i);
     expect(swot).toMatch(/THREATS:.*rights and delivery readiness/i);
    expect(swot).toMatch(/STRENGTHS:[\s\S]*WEAKNESSES:[\s\S]*OPPORTUNITIES:[\s\S]*THREATS:/i);
  });

  it("downgrades a single-provider genre claim in the SWOT to a source-returned cue", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.strengths = [
      "The track maintains a strong primary genre classification alignment within Afro Soul supported by source-backed platform data.",
    ];
    input.assessment.risks = [];
    const swot = reportV2Render.buildSwotSmartLines(input).join(" ");
    expect(swot).not.toContain("Apple Music returns Afro Soul as a source-returned genre cue");
    expect(swot).not.toContain("cross-platform genre consensus is not established");
    expect(buildIdentityReconciliationRows(input).find(row => row.field === "Genre")?.status).toBe("Source-returned");
    expect(swot).not.toMatch(/strong primary genre classification alignment/i);
  });

  it("does not infer frequency balance or compression from integrated loudness and LRA", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.productionArrangementGuidance = "The observed master exhibits a robust integrated loudness of -11.37 LUFS with a 5.08 LU LUFS dynamic range, suggesting balanced compression across the frequency spectrum.";
    input.sonicDna.loudnessLufs = -11.37;
    input.sonicDna.loudnessRangeLu = 5.08;
    const guidance = (reportV2Render as any).buildProductionArrangementGuidance(input);
    expect(guidance).toMatch(/do not establish frequency balance or compression settings/i);
    expect(guidance).not.toMatch(/balanced compression across the frequency spectrum/i);
    expect(guidance).toContain("-11.37 LUFS");
    expect(guidance).toContain("5.08 LU");
  });

  it("does not pass through panning or phase-coherence advice without stereo-specific measurements", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.productionArrangementGuidance = "Pan rhythmic elements opposite each other and check phase coherence before delivery. Refine the low-frequency instrumentation and transient response.";
    input.sonicDna.channels = 2;
    input.sonicDna.zeroCrossingRate = 0.116;
    const guidance = (reportV2Render as any).buildProductionArrangementGuidance(input);
    expect(guidance).not.toMatch(/pan rhythmic elements opposite each other and check phase coherence/i);
    expect(guidance).toMatch(/Stereo placement, width, phase coherence and mono compatibility are not established/i);
    expect(guidance).toMatch(/Refine the low-frequency instrumentation/i);
  });

  it("replaces advice to reduce limiting for a positive true-peak reading with output-gain correction", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.assessment.productionArrangementGuidance = "Address the true peak violation of 0.8 dBFS by reducing overall output limiting to achieve a safe ceiling of -1.0 dBFS. Refine the low-frequency instrumentation and transient response.";
    input.sonicDna.truePeakDbfs = 0.8;
    const guidance = (reportV2Render as any).buildProductionArrangementGuidance(input);
    expect(guidance).toMatch(/true-peak reading is \+0\.8 dBTP; reduce output gain and remeasure/i);
    expect(guidance).toMatch(/do not infer a limiter setting/i);
    expect(guidance).not.toMatch(/reducing overall output limiting/i);
    expect(guidance).toContain("Refine the low-frequency instrumentation");
    expect(guidance).not.toMatch(/programme loudness and variation over time/);
  });

  it("gives each 30/60/90-day phase distinct owners, deliverables and exit criteria", () => {
    const first30 = (reportV2Render as any).buildDays130Plan(philloAuditInput);
    const days3160 = buildDays3160Plan(philloAuditInput);
    const days6190 = reportV2Render.buildDays6190Plan(philloAuditInput);
    expect(first30).toMatch(/identity|rights|listening review/i);
    expect(days3160).toMatch(/Creator cutdowns remain on hold|hold curator and creator activation/i);
    expect(days6190).toMatch(/post-release|go \/ hold|final go/i);
    expect(first30).toMatch(/Owner: A&R \/ catalogue lead and rights role, to be assigned by the release lead/i);
    expect(days3160).toMatch(/Owner: A&R \/ campaign roles, to be assigned/i);
    expect(days6190).toMatch(/Owner: campaign lead \/ A&R reporting role, to be assigned/i);
    expect([first30, days3160, days6190].join(" ")).not.toMatch(/EPK|artwork|visual assets/i);
    expect(first30).not.toBe(days3160);
    expect(days3160).not.toBe(days6190);
  });
});


describe("Phillo promotion ownership and playlist research clarity", () => {
  it("does not invent publishing owners without an approved campaign brief", () => {
    const roles = (reportV2Render as any).buildPublishingRolesLine(philloAuditInput);
    expect(roles).toMatch(/No campaign or publishing owner assignments were supplied/i);
    expect(roles).toMatch(/assign an accountable campaign lead before external activity/i);
  });

  it("provides a source-led playlist research action without inventing targets", () => {
    const archetypes = (reportV2Render as any).buildPlaylistArchetypesLine(philloAuditInput);
    expect(archetypes).toMatch(/No playlist category is selected/i);
    expect(archetypes).toMatch(/log source, date, eligibility and route/i);
    expect(archetypes).not.toMatch(/verified placement|named curator|specific playlist/i);
  });
});


it("keeps the 30/60/90-day visual milestones distinct and evidence-gated", () => {
  const timeline = chartsForSection(philloAuditInput, "30 / 60 / 90-day execution plan")[0] as any;
  const rows = timeline.rows as Array<{label:string;value:string}>;
  expect(rows.find(row => row.label === "Days 1–30")?.value).toMatch(/identity|rights|listening review/i);
  expect(rows.find(row => row.label === "Days 31–60")?.value).toMatch(/hold.*pitches|pitches.*on hold|cutdown approvals|activate externally only after approvals/i);
  expect(rows.find(row => row.label === "Days 61–90")?.value).toMatch(/post-release|go \/ hold|do not activate or scale/i);
  expect(rows.find(row => row.label === "Days 31–60")?.value).not.toBe(rows.find(row => row.label === "Days 1–30")?.value);
  expect(rows.find(row => row.label === "Days 61–90")?.value).not.toBe(rows.find(row => row.label === "Days 31–60")?.value);
});


it("retains the Phillo human-reviewed ending when earlier role labels remain neutral", () => {
  const model = reportV2Render.buildPage8EnergyContourModel(philloAuditInput);
  const ending = model.suggested.sections.slice(-2);
  expect(ending.map(section => section.label)).toEqual(["Final Chorus", "Outro"]);
  expect(ending.map(section => [section.startSeconds, section.endSeconds])).toEqual([[159.289, 179.397], [179.397, 192.037]]);
  expect(model.transitions.transitions.some(transition => transition.fromLabel === "Final Chorus" && transition.toLabel === "Outro")).toBe(true);
  expect(reportV2Render.buildArrangementGuidanceSummary(philloAuditInput)).toMatch(/Final Chorus → Outro/);
  expect(reportV2Render.buildTransitionEnergyContinuityLine(philloAuditInput)).toMatch(/Measured transition energy continuity:/);
  expect(reportV2Render.buildTransitionEnergyContinuityLine(philloAuditInput)).toMatch(/End-of-track energy carry-through:/);
});

it("applies the listening review to the exact Phillo fixture audit ID used by PDF generation", () => {
  const source = reportV2Render.mergedVocalArrangementSource(philloAuditInput);
  expect(source.humanArrangementReview).toMatchObject({
    source: "USER_REVIEW",
    status: "CONFIRMED",
    sections: [
      { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
      { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 },
    ],
  });
  const summary = reportV2Render.buildArrangementGuidanceSummary(philloAuditInput);
  expect(summary).toContain("Final Chorus → Outro");
  expect(summary).toMatch(/user listening review/i);
  const listeningChecks = reportV2Render.buildHumanListeningChecks(philloAuditInput);
  expect(listeningChecks.join(" ")).toMatch(/Final Chorus.*Outro.*user listening review/i);
  expect(listeningChecks[0]).toMatch(/Final Chorus.*Outro.*user listening review/i);
});

it("propagates the reviewed Phillo ending into Page 4 and Page 7 arrangement copy", () => {
  const input = structuredClone(philloAuditInput) as any;
  input.auditId = "d2790023-0b4d-431b-a00a-3d7b484ebf33";
  input.vocalAndSectionPageData = {
    ...input.vocalAndSectionPageData,
    inferredSections: [
      { label: "Intro", startSeconds: 0, endSeconds: 18, provisional: true, ...testSectionEvidence },
      { label: "Verse 1", startSeconds: 18, endSeconds: 57, provisional: true, ...testSectionEvidence },
      { label: "Chorus 1", startSeconds: 57, endSeconds: 76, provisional: true, ...testSectionEvidence },
      { label: "Verse 2", startSeconds: 76, endSeconds: 131, provisional: true, ...testSectionEvidence },
      { label: "Chorus 2", startSeconds: 131, endSeconds: 159, provisional: true, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 159, endSeconds: 179, provisional: true, ...testSectionEvidence },
      { label: "Verse 3", startSeconds: 179, endSeconds: 192, provisional: true, ...testSectionEvidence },
    ],
  };
  const page4 = reportV2Render.buildMandatoryArAnswerLines(input).join(" ");
  const page7 = reportV2Render.buildArrangementGuidanceSummary(input);
  expect(page4).toMatch(/Final Chorus (?:→|->) Outro/);
  expect(page4).not.toContain("Verse 3");
  expect(page7).toContain("Final Chorus");
  expect(page7).toContain("Outro");
  expect(page7).not.toContain("Verse 3");
});


it("marks the Final Chorus to Outro transition as human-reviewed, not DSP-classified", () => {
  const sections = [
    { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397, status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1", confidence: 1, ruleFired: "USER_LISTENING_REVIEW", reason: "User listening review." },
    { label: "Outro", startSeconds: 179.397, endSeconds: 192.037, status: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1", confidence: 1, ruleFired: "USER_LISTENING_REVIEW", reason: "User listening review." },
  ];
  const transitions = normalizeTransitions([
    { timestampSeconds: 179.397, fromLabel: "Final Chorus", toLabel: "Verse 3", ruleFired: "ENERGY_TRANSITION", evidenceRef: "fixture:transition:6", reason: "Measured transition." },
  ], sections);
  expect(transitions[0]).toMatchObject({
    fromLabel: "Final Chorus",
    toLabel: "Outro",
    ruleFired: "USER_LISTENING_REVIEW",
    status: "HUMAN_REVIEWED",
  });
  expect(transitions[0]?.reason).toMatch(/human listening review/i);
  expect(transitions[0]?.toLabel).not.toBe("Verse 3");
});

it("applies an audit-bound Phillo human ending review even when machine section detection returns one interval", () => {
  const input = structuredClone(philloAuditInput) as any;
  input.vocalAndSectionPageData = {
    inferredSections: [
      { label: "Intro", startSeconds: 0, endSeconds: 24, provisional: true, ...testSectionEvidence },
    ],
  };
  const checks = reportV2Render.buildHumanListeningChecks(input).join(" ");
  expect(checks).toMatch(/Closing sequence: Final Chorus .* Outro .* confirmed by user listening review/i);
});

it("does not apply the Phillo listening override to a same-ID fixture with a different master duration", () => {
  const input = structuredClone(philloAuditInput) as any;
  input.sonicDna = { ...input.sonicDna, durationSeconds: 40 };
  input.evidence = {
    ...input.evidence,
    masterAudio: { ...input.evidence.masterAudio, durationSeconds: 40 },
  };
  input.vocalAndSectionPageData = {
    inferredSections: [
      { label: "Intro", startSeconds: 0, endSeconds: 10, provisional: true, ...testSectionEvidence },
      { label: "Verse 1", startSeconds: 10, endSeconds: 20, provisional: true, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 20, endSeconds: 40, provisional: true, ...testSectionEvidence },
    ],
  };
  const model = reportV2Render.buildPage8EnergyContourModel(input);
  expect(model.suggested.sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3"]);
  expect(model.summary).toMatch(/human listening review/i);
});

it("keeps Phillo positioning strategic, evidence-bounded and deliverable-led", () => {
  const lines = reportV2Render.buildMandatoryArAnswerLines(philloAuditInput).join(" ");
  expect(lines).toMatch(/starting point for track discovery/i);
    expect(lines).toMatch(/5\. Audience\/territory:.*Audience hypotheses, not analytics.*Regional scene fit hypothesis.*not audience-demand evidence/i);
  expect(lines).not.toMatch(/West and Southern African|contemporary West African soul scenes|global Afro-fusion/i);
   expect(lines).not.toMatch(/established audience|confirmed audience segment|one-page EPK|short-form edits/i);
  expect(lines).toMatch(/recording identity|rights|master/i);
  expect(lines).not.toMatch(/\b\d+[,.]?\d*\s*(?:streams|listeners|playlist placements)\b/i);
});



describe("executive A&R report page architecture", () => {
  const editorialInput = {
    auditId: "editorial-page-contract",
    generatedAt: "2026-12-22T12:00:00.000Z",
    evidence: { artist: "Test Artist", title: "Test Recording" },
    sonicDna: {},
    assessment: {},
    marketPlacement: {},
  } as any;

  it("builds a coherent six-page Sample report with a source-backed regional atlas", () => {
    const titles = buildReportSectionTitles(editorialInput, "sample");
    expect(titles).toHaveLength(6);
    expect(titles).toEqual([
      "Executive A&R assessment",
      "Recording identity and release details",
      "Sonic identity and track snapshot",
      "A&R positioning and regional market",
      "A&R positioning and artist development",
      "Production and release recommendations",
    ]);
    expect(titles.join(" ")).not.toMatch(/Predictive A&R|Regional Micro-Trend Outlook|NOT GENERATED/i);
  });

  it("builds exactly eleven Full pages with separate SWOT, production, campaign and release decisions", () => {
    const titles = buildReportSectionTitles(editorialInput, "full");
    expect(titles).toHaveLength(11);
    expect(titles).toEqual([
      "Executive A&R assessment",
      "Recording identity and release details",
      "Sonic identity and track snapshot",
      "A&R positioning and regional market",
      "Creative strengths, risks and SWOT",
      "Production and technical recommendations",
      "Comparable recordings and competitive positioning",
      "Original master and proposed arrangement comparison",
      "Commercial opportunity and campaign strategy",
      "Release recommendation and evidence summary",
      "30 / 60 / 90-day execution plan",
    ]);
    expect(titles.join(" ")).not.toMatch(/Predictive A&R|Regional Micro-Trend Outlook|NOT GENERATED/i);
  });

  it("explains empty SWOT quadrants without manufacturing findings", () => {
    const sections = buildSwotSmartSections(editorialInput);
    expect(sections).toHaveLength(4);
    for (const section of sections) {
      expect(section.inferenceCount).toBe(0);
      expect(section.items).toEqual([]);
      expect(section.disclosure).toMatch(/not asserted|not inferred|not established|not available|human review|human listening|evidence/i);
      expect(section.disclosure).toMatch(/Action:/i);
    }
  });
});


it("retains every required decision field in the executive cover brief", () => {
  const brief = reportV2Render.buildExecutiveCoverBrief(philloAuditInput);
  expect(brief).toContain("Executive verdict: PROPOSED");
  expect(brief).toContain("Primary creative opportunity:");
  expect(brief).toContain("Strongest evidence-backed strength:");
  expect(brief).toContain("Priority creative or delivery risk:");
  expect(brief).toContain("Release readiness:");
  expect(brief).toContain("Assessment status:");
  expect(brief).toContain("Evidence:");
  expect(brief).toMatch(/no audience or commercial outcomes inferred/i);
});


describe("Page 4 A&R recommendation panel overflow regression", () => {
  it("renders evidence-rich A&R workstreams in both fixed PDF tiers without clipping or panel overflow", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    const finding = "The recording presents a distinct creative opportunity that should be tested against the approved master, artist context and documented release objectives. ".repeat(2);
    const risk = "Before partner delivery, the team should complete a documented review of rights, credits, version identity and the approved campaign responsibilities. ".repeat(2);
    input.evidence = {
      ...input.evidence,
      fixture: false,
      genre: "Afrobeats",
      artistDevelopmentContext: {
        careerStage: "Independent release development",
        artistGoals: ["Build a consistent catalogue", "Develop regional discovery"],
        repertoire: ["Approved lead single", "Previously released collaboration"],
      },
      externalResearch: {
        items: Array.from({ length: 4 }, (_, index) => ({
          title: "Recording context research " + (index + 1),
          source: "wikipedia",
          sourceName: "Wikipedia",
          sourceUrl: "https://en.wikipedia.org/wiki/Fixture_Track",
          retrievedAt: "2026-12-20T00:00:00.000Z",
          summary: "Fixture Artist and Fixture Track are named in this synthetic recording-context source for the regression fixture. This dated context must be checked against the artist-approved brief before it informs any campaign decision. ".repeat(2),
          researchScope: "recording_context",
        })),
      },
    };
    input.assessment = {
      ...input.assessment,
      creativeIdentity: finding,
      strengths: [finding, finding, finding],
      risks: [risk, risk, risk],
      promotionPlan: {
        playlistCategories: ["Afrobeats discovery", "Afro-fusion editorial"],
        pitchingAngles: [finding, finding],
        contentIdeas: [],
      },
      labelPartnerFit: {
        criteriaToDemonstrate: [finding, finding],
      },
      releaseStrategy: {
        ...input.assessment.releaseStrategy,
        catalogueAndRightsGates: [risk, risk, risk],
      },
    };

    const outlook = buildPredictiveOutlookBlocks(input);
    expect(outlook[0]?.value).toContain("Recording context research 1");
    expect(outlook[1]?.value).toContain("RECORDING STRENGTHS");
    expect(outlook[1]?.value).toContain("DEVELOPMENT POINTS");
    expect(outlook[1]?.value).toMatch(/RIGHTS \/ DELIVERY/);
    expect(outlook[1]?.value).not.toContain("Recording context research 1");

    const sample = await generateAuditReportV2(input, "sample");
    const full = await generateAuditReportV2(input, "full");
    expect((await PDFDocument.load(sample)).getPageCount()).toBe(6);
    expect((await PDFDocument.load(full)).getPageCount()).toBe(11);
  });
});


describe("Apple Music canonical release-date report status", () => {
  it("does not mark the canonical Apple Music date pending when another DSP date differs", () => {
    const status = metadataFieldStatus({
      releaseDate: "1982-11-29",
      fieldProvenance: { releaseDate: "apple_music" },
      reconciliation: {
        fieldStatus: { releaseDate: "single_source" },
        conflicts: [],
        releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-29", "1982-11-30"] }],
      },
      catalogSources: [{
        platform: "apple_music", status: "recognized", releaseDate: "1982-11-29",
      }],
    }, "releaseDate");
    expect(status).toContain("Apple Music source");
    expect(status).toContain("canonical release date");
    expect(status).not.toMatch(/pending|unverified|conflict/i);
  });
});
