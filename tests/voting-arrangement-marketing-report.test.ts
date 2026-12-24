import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { sanitizeAssessmentForEvidence } from "../src/reports/evidence-guardrails.js";
import { adaptReportV2 } from "../src/reports/v2/adapters.js";
import { buildReconciledArIntelligence } from "../src/reports/v2/reconciled-ar-intelligence.js";
import { buildConfirmedAudioEvidenceLines, buildCoverKeyLabel, buildCoverTempoLabel, buildCampaignIdentityDisclosure, buildRecordingIdentityCoverageLine, buildDays6190Plan, buildExecutiveSummary, buildNextActionLine, buildKeyDiagnosticLines, buildPositioningLines, buildProposedArrangement, buildStrengthRiskSummary, buildSwotSmartLines, buildReleaseCampaignLabels, buildReleaseFramingLine, buildTempoDiagnosticLines, generateAuditReportV2, metricBlock } from "../src/reports/v2/render.js";
import { sanitizePublicReportLine } from "../src/reports/v2/public-language.js";

describe("voting-backed confirmation and report consistency", () => {
  it("surfaces voting-confirmed tempo and resolver-confirmed key across cover, diagnostics and scorecard evidence", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      bpm: 120,
      tempoConfidence: 0.91,
      rhythmFeatures: {
        beatGridStatus: "tentative",
        beatTimesSeconds: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4],
        tempoVerdict: {
          primary_candidate_bpm: 120,
          confirmation_status: "CONFIRMED",
          vote_share: .86,
          window_agreement: .9,
          runner_up_margin: .31,
          prominence_score: .88,
          explanation: "Weighted candidate consensus passed."
        }
      },
      key: "A",
      mode: "minor",
      tonalResolution: input.tonalResolution
    };
    const data = adaptReportV2(input);
    expect(data.tempo.value).toBe(120);
    expect(data.key.value).toBe("A minor");
    expect(buildCoverTempoLabel(data, input)).toBe("120 BPM");
    expect(buildCoverKeyLabel(input, data)).toBe("A minor");
    expect(metricBlock(data, input).find(item => item.label === "TEMPO")?.confidence).toBe("CONFIRMED");
    expect(metricBlock(data, input).find(item => item.label === "SONG KEY")?.confidence).toBe("CONFIRMED");
    expect(buildConfirmedAudioEvidenceLines(data).join(" ")).toContain("Confirmed tempo: 120 BPM.");
    expect(buildConfirmedAudioEvidenceLines(data).join(" ")).toContain("Confirmed song key: A minor.");
    expect(buildTempoDiagnosticLines(input).join(" ")).toContain("Confirmed tempo: 120 BPM");
    expect(buildKeyDiagnosticLines(input).join(" ")).toMatch(/confirmed.*A minor|A minor.*confirmed/i);

    const assessment = sanitizeAssessmentForEvidence(input.assessment, input.sonicDna, input.evidence);
    expect(assessment.scorecard.rhythmicConsistency.score).not.toBeNull();
    expect(assessment.scorecard.rhythmicConsistency.rationale).toContain("Voting-confirmed tempo anchors");
    expect(assessment.scorecard.tonalConsensus.score).toBeGreaterThan(0);
    expect(assessment.scorecard.tonalConsensus.rationale).toContain("CONFIRMED tonal centre");
    expect(assessment.scorecard.tonalConsensus.rationale).toContain("not artistic quality");
  });

  it("keeps cover key confirmation when the adapted tonal state is supplied on the audit input", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, harmonicFeatures: undefined };
    const adapted = adaptReportV2(input);
    const data = {
      ...adapted,
      tonalResolution: null,
      key: { ...adapted.key, value: null }
    };
    const keyBlock = metricBlock(data, input).find(item => item.label === "SONG KEY");
    expect(buildCoverKeyLabel(input, data)).toBe("A minor");
    expect(keyBlock?.confidence).toBe("CONFIRMED");
    expect(keyBlock?.value).toBe("Confirmed: A minor");
  });

  it("removes the bracketed genre placeholder from positioning language", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.genre = "Afro-R&B";
    input.evidence.genreSource = null;
    const lines = buildPositioningLines(input).join(" ");
    expect(lines).toContain("Supplied genre tag: Afro-R&B");
    expect(lines).not.toContain("Recommended A&R lane: Afro-R&B");
    expect(lines).not.toContain("Campaign platform: Fixture Track");
    expect(lines).not.toContain("[working direction · platform source not supplied]");
    expect(sanitizePublicReportLine("Genre direction: Afro-R&B [working direction · platform source not supplied]"))
      .not.toContain("[working direction · platform source not supplied]");
  });

  it("continues post-release marketing as PROPOSED while preserving a determined release date", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.generatedAt = "2026-11-24T12:00:00.000Z";
    input.evidence.dspLink = "https://open.spotify.com/track/fixture";
    input.evidence.sourceCombination = "master_and_dsp";
    input.evidence.releaseDate = "2026-10-01";
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-marketing-date", releaseDate: "2026-10-01", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-marketing-date", releaseDate: "2026-10-01", evidenceStatus: "recognized" },
    ];
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "apple_music" };
    input.evidence.reconciliation = { ...(input.evidence.reconciliation ?? {}), reconciledFields: [...(input.evidence.reconciliation?.reconciledFields ?? []), "releaseDate"] };
    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.verdict).toBe("DETERMINED");
    expect(result.releaseDate.context).toBe("POST-RELEASE");
    expect(result.marketVerdict).toBe("PROPOSED");
    expect(result.smartActions[2].specific).toMatch(/recording identity|human listening review|genre and curator-lane corroboration/i);
    expect(result.smartActions[2].measurable).toMatch(/keep pitches and cutdown approvals on hold/i);
    expect(result.smartActions[3].specific).toMatch(/do not activate or scale/i);
    expect(result.smartActions[3].measurable).toMatch(/final go \/ hold decision|do not report campaign outcomes/i);
  });

  it("builds a lane-aligned proposed arrangement and renders it without changing either report tier page count", async () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.genre = "Afrobeats";
    input.evidence.fieldProvenance = { ...input.evidence.fieldProvenance, genre: "user_supplied" };
    input.sonicDna.durationSeconds = 180;
    input.sonicDna.tonalResolution = null;
    input.sonicDna.energyOverTime = [
      { timeSeconds: 0, value: -28 }, { timeSeconds: 60, value: -22 },
      { timeSeconds: 120, value: -10 }, { timeSeconds: 180, value: -26 }
    ];
    const cueContributions = {stem:0,f0:.8,formant:.75,syllabic:.65,consonant:.2,stereo:.7,instrumentCounterEvidence:.1};
    input.vocalAndSectionPageData = {
      analysisMode:"MIXED_MASTER_ONLY",vocalConfidenceStatus:"PROVISIONAL",
      frameCueContributions:[{startSeconds:0,endSeconds:.5,verdict:"vocal_like",activeFamilies:["f0","formant"],cues:cueContributions}],
      vocalActivityIntervals:[{startSeconds:0,endSeconds:20,cueContributions,ruleFired:"TEST_VITERBI_TWO_CUE_FAMILIES"}],
      vocalPresencePct:11
    };
    const proposal = buildProposedArrangement(input);
    expect(proposal.summary).toContain("PROPOSED");
    expect(proposal.summary).toContain("Afrobeats");
    expect(proposal.summary).toContain("A minor · CONFIRMED");
    expect(proposal.summary).toContain("measured energy pattern across the recording");
    expect(proposal.summary).not.toMatch(/3 s RMS windows|0.5 s hops|p5\/p95/);
    expect(proposal.summary).toContain("1 cue-supported vocal-like interval");
    // This fixture intentionally has no inferred section evidence. The
    // creative arc must not invent a genre-template sequence to fill the bar.
    expect(proposal.segments).toEqual([]);
    expect(proposal.summary).toMatch(/no reportable section sequence passed the evidence threshold/i);

    const sample = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    const full = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(sample.getPageCount()).toBe(6);
    expect(full.getPageCount()).toBe(11);
  });
});


describe("DSP-driven release lifecycle decision tree", () => {
  it("keeps a master-only audit PRE_RELEASE when only a source-reported historical date is present", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.generatedAt = "2026-12-04T12:00:00.000Z";
    input.evidence.releaseDate = "2026-10-01";
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "distributor_record" };
    input.evidence.reconciliation = {
      ...(input.evidence.reconciliation ?? {}),
      reconciledFields: [...(input.evidence.reconciliation?.reconciledFields ?? []), "releaseDate"]
    };
    delete input.evidence.dspLink;
    delete input.evidence.dspUrl;
    delete input.evidence.catalogUrl;
    delete input.evidence.catalogUrls;
    delete input.evidence.catalogSources;
    input.evidence.metadataSources = [];
    delete input.evidence.sourceCombination;

    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.verdict).toBe("UNVERIFIED");
    expect(result.releaseDate.context).toBe("SOURCE-REPORTED RELEASE DATE");
    expect(result.marketingContext.lifecycle).toBe("PRE_RELEASE");
    expect(result.marketingContext.dspLinkSupplied).toBe(false);
    expect(result.smartActions[2].specific).toMatch(/keep distributor delivery and DSP-pitch submission on hold/i);
    expect(result.answers[4].answer).toMatch(/PRE[-_]RELEASE/);
    expect(result.swot.find(item => item.category === "Opportunities")?.items.join(" ")).not.toMatch(/curator re-pitch|target playlist|audience outcome|post-release activation/i);
    expect(buildExecutiveSummary(input)).toMatch(/Release context: pre-release/);
    expect(buildExecutiveSummary(input)).not.toMatch(/post-release strategy/i);
    input.assessment = { ...(input.assessment ?? {}), releaseStrategy: { recommendation: "" }, evidenceGaps: [] };
    expect(buildNextActionLine(input)).toMatch(/pre-release|prepare/i);
    expect(buildNextActionLine(input)).not.toMatch(/post-release|bring the track back to listeners/i);
  });

  it("selects POST_RELEASE when a DSP link is supplied even if identity and release date are unreconciled", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.dspLink = "https://open.spotify.com/track/example";
    input.evidence.isrc = null;
    input.evidence.dspLink = "https://open.spotify.com/track/example";
    input.evidence.releaseDate = null;
    input.evidence.reconciliation = { reconciledFields: [], conflicts: [] };
    input.evidence.catalogSources = [];
    input.evidence.sourceCombination = "master_and_dsp";

    const result = buildReconciledArIntelligence(input);
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.identityConfidence).toBe("UNVERIFIED");
    expect(result.smartActions[2].specific).toMatch(/recording identity|human listening review|genre and curator-lane corroboration/i);
    expect(result.smartActions[3].specific).toMatch(/do not activate or scale/i);
    expect(result.answers[4].answer).toMatch(/POST-RELEASE/);
    expect(result.swot.find(item => item.category === "Opportunities")?.items.join(" "))
      .not.toMatch(/curator re-pitch|target playlist|audience outcome/i);
    expect(result.smartActions[3].specific).toMatch(/do not activate or scale/i);
    expect(buildReleaseFramingLine(input)).toMatch(/POST-RELEASE REVIEW/);
    expect(buildReleaseCampaignLabels(input).days6190).toMatch(/post-release/i);
    expect(buildDays6190Plan(input)).toMatch(/For this post-release review|do not activate or scale/i);
    expect(buildReleaseFramingLine(input)).toMatch(/campaign baseline and curator follow-up on hold/i);
  });

  it("uses an explicit DSP link as the sole lifecycle selector even when the release date is upcoming", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.dspLink = "https://open.spotify.com/track/upcoming-fixture";
    input.evidence.releaseDate = "2027-06-01";
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "distributor_record" };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-upcoming", releaseDate: "2027-06-01", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-upcoming", releaseDate: "2027-06-01", evidenceStatus: "recognized" },
    ];
    input.evidence.reconciliation = { reconciledFields: ["releaseDate"], conflicts: [] };
    input.evidence.isrc = null;
    input.evidence.catalogSources = [];
    input.evidence.sourceCombination = "master_and_dsp";

    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.context).toBe("UPCOMING");
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.dspLinkSupplied).toBe(true);
  });

  it("does not infer a supplied DSP link from catalogue metadata alone", () => {
    const input = structuredClone(fullAudioFixture) as any;
    delete input.evidence.dspLink;
    delete input.evidence.dspUrl;
    delete input.evidence.dspLinks;
    delete input.evidence.catalogUrl;
    delete input.evidence.catalogUrls;
    input.evidence.catalogSources = [{ platform: "Spotify", status: "recognized" }];
    input.evidence.metadataSources = [];
    input.evidence.sourceCombination = "master_only";
    input.evidence.releaseDate = "2026-10-01";
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "distributor_record" };
    input.evidence.reconciliation = { reconciledFields: ["releaseDate"], conflicts: [] };

    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.context).toBe("SOURCE-REPORTED RELEASE DATE");
    expect(result.marketingContext.lifecycle).toBe("PRE_RELEASE");
    expect(result.marketingContext.dspLinkSupplied).toBe(false);
  });

  it("uses trusted intake provenance when a submitted DSP URL is not copied into report evidence", () => {
    const input = structuredClone(fullAudioFixture) as any;
    delete input.evidence.dspLink;
    delete input.evidence.dspUrl;
    delete input.evidence.dspLinks;
    delete input.evidence.catalogUrl;
    delete input.evidence.catalogUrls;
    input.evidence.catalogSources = [];
    input.evidence.sourceCombination = "master_and_dsp";

    const result = buildReconciledArIntelligence(input);
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.dspLinkSupplied).toBe(true);
    expect(result.marketingContext.identityConfidence).toBe("UNVERIFIED");
  });

  it("rejects post-release model copy from pre-release executive and next-step recommendations", () => {
    const input = structuredClone(fullAudioFixture) as any;
    delete input.evidence.dspLink;
    delete input.evidence.dspUrl;
    delete input.evidence.dspLinks;
    delete input.evidence.catalogUrl;
    delete input.evidence.catalogUrls;
    input.evidence.catalogSources = [];
    input.evidence.sourceCombination = "master_only";
    input.assessment.executiveSummary = "The post-release campaign should reactivate the catalogue and re-pitch curators.";
    input.assessment.releaseStrategy.recommendation = "Run a post-release catalogue reactivation and re-pitch creators.";
    input.assessment.evidenceGaps = [];

    expect(buildExecutiveSummary(input)).toMatch(/Release context: pre-release/);
    expect(buildExecutiveSummary(input)).not.toMatch(/post-release campaign|reactivate the catalogue/i);
    expect(buildNextActionLine(input)).toMatch(/recording identity|released track version/i);
    expect(buildNextActionLine(input)).not.toMatch(/post-release catalogue reactivation/i);
  });

  it("keeps audio-derived findings identical across PRE_RELEASE and POST_RELEASE contexts", () => {
    const pre = structuredClone(fullAudioFixture) as any;
    const post = structuredClone(fullAudioFixture) as any;
    post.evidence.dspLink = "https://open.spotify.com/track/example";
    post.evidence.isrc = null;
    post.evidence.reconciliation = { reconciledFields: [], conflicts: [] };
    post.evidence.sourceCombination = "master_and_dsp";

    const preResult = buildReconciledArIntelligence(pre);
    const postResult = buildReconciledArIntelligence(post);
    expect(preResult.marketingContext.lifecycle).toBe("PRE_RELEASE");
    expect(postResult.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(postResult.vocalCadence).toEqual(preResult.vocalCadence);
    // The first four report answers are audio/sonic assessment; only later marketing
    // answers are allowed to change when DSP lifecycle context changes.
    expect(postResult.answers.slice(0, 4)).toEqual(preResult.answers.slice(0, 4));
  });
});

  it("distinguishes a source-returned recording code from a cross-source match", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.isrc = "USSM19902992";
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), isrc: "musicbrainz" };
    input.evidence.catalogSources = [{ status: "recognized", platform: "musicbrainz" }];
    input.evidence.reconciliation = { reconciledFields: [], conflicts: [] };
    expect(buildRecordingIdentityCoverageLine(input)).toBe(
      "A recording identifier was returned by a catalogue source; an independent cross-source match is not established. Confirm the recording code and release-version mapping before catalogue-level pitching.",
    );
  });

  it("does not call a missing recording code source-returned", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.isrc = null;
    input.evidence.fieldProvenance = {};
    input.evidence.catalogSources = [];
    input.evidence.reconciliation = { reconciledFields: [], conflicts: [] };
    expect(buildRecordingIdentityCoverageLine(input)).toBe(
      "No recording identifier is present in the supplied records; confirm the recording code and release-version mapping before catalogue-level pitching.",
    );
  });

  it("does not describe a source-matched recording code as missing from catalogue coverage", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.sources = ["tidal", "musicbrainz"];
    input.evidence.sourceProviders = ["tidal", "musicbrainz"];
    input.evidence.artist = "Michael Jackson";
    input.evidence.title = "Human Nature";
    input.evidence.album = "Thriller";
    input.evidence.releaseDate = "1982-11-30";
    input.evidence.isrc = "USSM19902992";
    input.evidence.upc = "07464381152";
    input.evidence.label = "Sony Music";
    input.evidence.fieldProvenance = {
      artist: "tidal", title: "tidal", album: "tidal", releaseDate: "tidal",
      isrc: "musicbrainz", upc: "tidal", label: "tidal",
    };
    input.evidence.reconciliation = {
      reconciledFields: ["artist", "title", "album", "releaseDate", "isrc", "upc", "label"],
      conflicts: [],
    };
    expect(buildCampaignIdentityDisclosure(input)).toBe("");
  });

  it("keeps mixed-master signal observations out of the documented-strength count", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.assessment.strengths = [];
    input.assessment.risks = [];
    input.sonicDna.vocalArrangementAnalysis = {
      arrangementAnalysis: {
        status: "INFERRED_PROVISIONAL",
        sections: [],
        transitions: [],
        vocalSummary: {
          coverageRatio: 0.963,
          medianRegisterHz: 114.7,
          intervals: [{ startSeconds: 1, endSeconds: 26, medianF0Hz: 114.7 }],
        },
      },
    };
    const summary = buildStrengthRiskSummary(input);
    const lines = buildSwotSmartLines(input);
    expect(summary.strengthCount).toBe(0);
    expect(lines.some(line => /^STRENGTHS: Vocal-range activity/i.test(line))).toBe(false);
    expect(lines.some(line => line.startsWith("SIGNAL OBSERVATION: Full-mix vocal-band activity"))).toBe(false);
    expect(lines.join(" ")).not.toMatch(/vocal-band|vocal-range activity|LUFS|RMS|BPM/i);
  });

  it("holds post-release cutdown and pitching actions until identity, lane and listening gates are closed", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.dspLink = "https://open.spotify.com/track/gated-fixture";
    input.evidence.isrc = null;
    input.evidence.reconciliation = { reconciledFields: [], conflicts: [] };
    const intelligence = buildReconciledArIntelligence(input);
    expect(intelligence.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(intelligence.smartActions[2]?.specific).toMatch(/recording identity|human listening review|genre and curator-lane corroboration/i);
    expect(intelligence.smartActions[2]?.measurable).toMatch(/keep pitches and cutdown approvals on hold/i);
    expect(intelligence.swot.find(item => item.category === "Opportunities")?.items.join(" "))
      .not.toMatch(/only after recording identity|curator re-pitch|target playlist|audience outcome/i);
    expect(intelligence.smartActions[3]?.measurable).toMatch(/final go \/ hold decision/i);
  });

describe("provider-returned genre without platform consensus", () => {
  it("uses the single-provider genre as a research cue instead of claiming no source-backed genre", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.genre = null;
    input.evidence.fieldProvenance = { ...input.evidence.fieldProvenance, genre: "apple_music" };
    input.evidence.catalogSources = [{ status: "recognized", platform: "apple_music" }];
    input.evidence.reconciliation = { reconciledFields: [], reconciledRecordingFields: [], conflicts: [] };
    input.sonicDna.genreClassification = {
      primaryGenre: "Pop",
      abstained: false,
      genres: [{ label: "Pop", sources: ["apple_music"], confidence: 1 }],
    };
    input.assessment.aAndRPositioning = { ...(input.assessment.aAndRPositioning ?? {}), primaryLane: "Pop" };
    const intelligence = buildReconciledArIntelligence(input);
    expect(intelligence.answers[3].answer).toMatch(/music-platform source returned the genre tag: Pop/i);
    expect(intelligence.answers[3].answer).toMatch(/not corroborated across platform records/i);
    expect(buildPositioningLines(input).join(" ")).not.toMatch(/No source-backed primary genre is available/i);
  });
});

