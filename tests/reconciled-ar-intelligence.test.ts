import { describe, expect, it } from "vitest";
import { buildReconciledArIntelligence } from "../src/reports/v2/reconciled-ar-intelligence.js";
import { buildCommercialStrategyLines, buildMandatoryArAnswerLines, buildSwotSmartLines } from "../src/reports/v2/render.js";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";

describe("zero-cost reconciled A&R intelligence", () => {
  it("reconciles Phillo's Apple Music date from the linked catalogue snapshot without inventing cross-DSP confirmation", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.generatedAt = "2026-12-30T00:00:00.000Z";
    const result = buildReconciledArIntelligence({
      evidence: input.evidence,
      sonicDna: input.sonicDna,
      assessment: input.assessment ?? {},
      generatedAt: input.generatedAt,
    });
    expect(result.releaseDate).toMatchObject({
      verdict: "DETERMINED",
      date: "2025-08-24",
      context: "POST-RELEASE",
    });
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.identityConfidence).toBe("UNVERIFIED");
  });

  it("keeps the executive A&R release-date and marketing lifecycle on the same post-release branch when catalogue identity is verified", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2026-12-30T00:00:00.000Z";
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.catalogSources = [{
      platform: "apple_music",
      catalogId: "apple-track-1",
      artist: "Example Artist",
      title: "Released Track",
      canonicalUrl: "https://music.apple.com/us/song/released-track/123456",
      releaseDate: "2025-08-24",
      status: "recognized",
    }];
    input.evidence.reconciliation = {
      identity: { artist: "Example Artist", title: "Released Track" },
      reconciledFields: ["artist", "title", "releaseDate"],
    };
    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate).toMatchObject({
      verdict: "DETERMINED",
      context: "POST-RELEASE",
      date: "2025-08-24",
    });
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.dspLinkSupplied).toBe(false);
  });

  it("does not label a historical date post-release when the catalogue record belongs to a different artist or title", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2026-12-30T00:00:00.000Z";
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.artist = "Example Artist";
    input.evidence.title = "Released Track";
    input.evidence.catalogSources = [{
      platform: "apple_music",
      catalogId: "apple-other-track",
      artist: "Different Artist",
      title: "Different Track",
      canonicalUrl: "https://music.apple.com/us/song/different-track/123456",
      releaseDate: "2025-08-24",
      status: "recognized",
    }];
    input.evidence.reconciliation = {
      identity: { artist: "Example Artist", title: "Released Track" },
      reconciledFields: ["artist", "title", "releaseDate"],
    };
    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate).toMatchObject({
      verdict: "UNVERIFIED",
      context: "SOURCE-REPORTED RELEASE DATE",
    });
    expect(result.marketingContext.lifecycle).toBe("PRE_RELEASE");
  });

  it("does not accept a date-only provider record without a track-specific catalogue reference", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2026-12-30T00:00:00.000Z";
    input.evidence.artist = "Example Artist";
    input.evidence.title = "Released Track";
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.catalogSources = [{
      platform: "apple_music", catalogId: "apple-unlinked",
      releaseDate: "2025-08-24", status: "recognized",
    }];
    input.evidence.reconciliation = {
      identity: { artist: "Example Artist", title: "Released Track" },
      reconciledFields: ["artist", "title", "releaseDate"],
    };
    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.verdict).toBe("UNVERIFIED");
    expect(result.releaseDate.context).toBe("SOURCE-REPORTED RELEASE DATE");
    expect(result.marketingContext.lifecycle).toBe("PRE_RELEASE");
  });

  it("rejects release-date claims from a non-Latin catalogue record with a different title", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2026-12-30T00:00:00.000Z";
    input.evidence.artist = "東京アーティスト";
    input.evidence.title = "夜の歌";
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.reconciliation = {
      identity: { artist: "東京アーティスト", title: "夜の歌" },
      reconciledFields: ["artist", "title", "releaseDate"],
    };
    input.evidence.metadataSources = [{
      platform: "apple_music",
      catalogId: "non-latin-track",
      artist: "東京アーティスト",
      title: "朝の歌",
      canonicalUrl: "https://music.apple.com/jp/song/non-latin-track/123456",
      releaseDate: "2025-08-24",
      evidenceStatus: "recognized",
    }];
    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.verdict).toBe("UNVERIFIED");
    expect(result.marketingContext.lifecycle).toBe("PRE_RELEASE");
  });

  it("returns all eight mandatory A&R answers with evidence boundaries", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const result = buildReconciledArIntelligence(input);
    expect(result.answers).toHaveLength(8);
    expect(result.answers.every(item => item.question.trim() && item.answer.trim())).toBe(true);
    expect(result.answers.find(item => /release status/i.test(item.question))?.answer).toMatch(/DETERMINED|UNVERIFIED/);
    expect(result.answers.find(item => /market|territor/i.test(item.question))?.answer).toMatch(/PRE-RELEASE|POST-RELEASE/);
  });

  it("withholds a next-market recommendation when artist positioning and market evidence are absent", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.currentCampaignBrief = {
      objective: "Increase attendance at the artist's Port Harcourt live-session launch.",
      targetAudience: "Existing engaged listeners and Port Harcourt alté-soul communities.",
      resources: "One live band, two approved video assets and the artist's existing social channels."
    };
    input.evidence.artistMarketContext = {};
    input.assessment.artistPositioning = null;
    input.assessment.aAndRPositioning = null;
    const answer = buildReconciledArIntelligence(input).answers[7].answer;
    expect(answer).toMatch(/request the artist-approved positioning, objectives and audience context/i);
    expect(answer).toMatch(/hold external market activation until the evidence and approvals are recorded/i);
    expect(answer).not.toMatch(/Working A&R direction/i);
  });

  it("does not promote low-confidence tempo or key fields into confirmed A&R findings", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = null;
    input.sonicDna = {
      bpm: 96, tempoConfidence: 0.2, key: "A", mode: "minor",
      keyConfidence: 0.2, keySegmentAgreement: 0.2
    };
    const answer = buildReconciledArIntelligence(input).answers[0].answer;
    expect(answer).toContain("Tempo is not confirmed");
    expect(answer).toContain("Key is not confirmed");
    expect(answer).not.toContain("96 BPM");
    expect(answer).not.toContain("A minor");
  });

  it("does not turn missing acoustic descriptors into zero-valued vocal or cadence claims", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { acousticFeatureProfile: { status: "insufficient_evidence", descriptors: {} } };
    const result = buildReconciledArIntelligence(input);
    expect(result.vocalCadence.provenance).toBe("HEURISTIC_SIGNAL_DERIVED");
    expect(result.vocalCadence.findings.join(" ")).toMatch(/not determined|insufficient|not available/i);
    expect(result.vocalCadence.findings.join(" ")).not.toMatch(/vocal present|lead vocal|singer/i);
  });

  it("uses measured descriptors as bounded signal proxies without claiming human vocal detection", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      acousticFeatureProfile: {
        status: "measured",
        descriptors: {
          midBandEnergyRatio: { median: 0.42, unit: "ratio" },
          highBandEnergyRatio: { median: 0.18, unit: "ratio" },
          spectralFlux: { median: 0.12, unit: "ratio" },
          zeroCrossingRate: { median: 0.09, unit: "ratio" },
          spectralCentroidHz: { median: 2800, unit: "Hz" },
          crestFactorDb: { median: 9, unit: "dB" }
        }
      }
    };
    const result = buildReconciledArIntelligence(input);
    const joined = result.vocalCadence.findings.join(" ");
    expect(joined).toMatch(/mid-band|cadence|transient|spectral/i);
    expect(joined).toMatch(/proxy|heuristic|not proof/i);
    expect(joined).not.toMatch(/vocal present|lead vocal detected|singer identified/i);
  });

  it("uses canonical energy-first sections, transitions and vocalSummary ahead of legacy vocal cues", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      vocalArrangementAnalysis: {
        vocalPresencePct: 95,
        vocalMedianF0Hz: 440,
        vocalF0RangeHz: { p10: 400, p90: 480 },
        vocalActivityIntervals: [{ startSeconds: 50, endSeconds: 60 }],
        inferredSections: [{ label: "Legacy Verse", startSeconds: 0, endSeconds: 120 }],
        detectedTransitions: [{ id: "L1", timestampSeconds: 50, fromLabel: "Legacy Verse", toLabel: "Legacy Chorus", reason: "legacy" }],
        arrangementAnalysis: {
          status: "INFERRED_PROVISIONAL",
          sections: [{ id: "S1", displayLabel: "Verse 1", startSeconds: 0, endSeconds: 120, role: "Verse" }],
          transitions: [{ id: "T1", timestampSeconds: 12, fromLabel: "Intro", toLabel: "Verse 1", energyDeltaDb: 3, noveltyScore: .8 }],
          vocalSummary: {
            coverageRatio: .25, intervalCount: 1, medianRegisterHz: 220,
            intervals: [{ startSeconds: 12, endSeconds: 18, meanScore: .4, medianF0Hz: 220 }],
            provenanceNote: "Mixed-master 70–500 Hz/mid-band proxy only.",
          },
        },
      },
    };
    const result = buildReconciledArIntelligence(input).vocalCadence;
    expect(result.vocalPresencePct).toBe(25);
    expect(result.vocalMedianF0Hz).toBe(220);
    expect(result.vocalF0RangeHz).toEqual({ p10: 220, p90: 220 });
    expect(result.vocalActivityIntervals).toEqual([{ startSeconds: 12, endSeconds: 18 }]);
    expect(result.inferredSections).toEqual([{ label: "Verse 1", startSeconds: 0, endSeconds: 120 }]);
    expect(result.detectedTransitions).toEqual([
      { id: "T1", timestampSeconds: 12, fromLabel: "Intro", toLabel: "Verse 1", reason: "Energy shift +3.0 dB; spectral novelty 0.80" },
    ]);
  });

  it("withholds generic SMART windows when no executable campaign brief was supplied", () => {
    const result = buildReconciledArIntelligence(structuredClone(fullAudioFixture) as any);
    expect(result.swot.map(item => item.category)).toEqual(["Strengths", "Weaknesses", "Opportunities", "Threats"]);
    expect(result.swot.find(item => item.category === "Opportunities")?.items.every(item => item.startsWith("[PROPOSED"))).toBe(true);
    expect(result.smartActions.map(item => item.window)).toEqual(["Days 1–14", "Days 15–30", "Days 31–60", "Days 61–90"]);
    expect(result.smartActions[2].specific).toMatch(/distributor delivery and DSP-pitch submission on hold/i);
    expect(result.smartActions[3].specific).toMatch(/do not activate or scale/i);
    expect(JSON.stringify(result.smartActions)).not.toMatch(/EPK|press release|playlist pitch targets|campaign asset production/i);
  });

  it("binds every SMART window to the supplied campaign objective, audience and resources", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.currentCampaignBrief = {
      objective: "Increase attendance at the artist's Port Harcourt live-session launch.",
      targetAudience: "Existing engaged listeners and Port Harcourt alté-soul communities.",
      resources: "One live band, two approved video assets and the artist's existing social channels."
    };
    const result = buildReconciledArIntelligence(input);
    expect(result.smartActions.map(item => item.window)).toEqual(["Days 1–14", "Days 15–30", "Days 31–60", "Days 61–90"]);
    for (const action of result.smartActions) {
      expect(action.specific).toContain("Increase attendance");
      expect(action.specific).toContain("Port Harcourt alté-soul communities");
      expect(action.achievable).toContain("One live band");
      for (const field of ["specific", "measurable", "achievable", "relevant", "timeBound"] as const) {
        expect(action[field].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("places all eight A&R answers and SWOT/SMART content into the existing report sections", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    const answers = buildMandatoryArAnswerLines(input);
    const actions = buildSwotSmartLines(input);
    expect(answers).toHaveLength(8);
    expect(answers[0]).toContain("AUDIO · 1.");
    expect(answers[3]).toContain("MARKET · 4.");
    expect(answers[5]).toContain("CATALOGUE · 6.");
    expect(answers[7]).toContain("8. Next market decision:");
    expect(actions.join(" ")).toContain("STRENGTHS:");
    expect(actions.join(" ")).toContain("WEAKNESSES:");
    expect(actions.join(" ")).toContain("OPPORTUNITIES:");
    expect(actions.join(" ")).toContain("THREATS:");
    expect(actions.join(" ")).not.toContain("Specific:");
    const intelligence = buildReconciledArIntelligence(input);
    expect(intelligence.smartActions).toHaveLength(4);
    expect(intelligence.smartActions[2].specific).toMatch(/keep distributor delivery and DSP-pitch submission on hold/i);
    input.marketPlacement = { commercialStrategy: { marketVerdict: "PROPOSED", releaseLifecycle: "PRE_RELEASE" } };
    const businessPlan = buildCommercialStrategyLines(input).join(" ");
    expect(businessPlan).toContain("marketability and campaign performance are not scored");
    expect(businessPlan).not.toContain("Specific:");
  });

  it("does not treat source provenance alone as independent release-date reconciliation", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2026-12-04T00:00:00.000Z";
    input.evidence.releaseDate = "1982-11-30";
    input.evidence.fieldProvenance = { releaseDate: "reconciled_tracks" };
    input.evidence.reconciliation = {
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: ["artist", "title"],
    };
    expect(buildReconciledArIntelligence(input).releaseDate.verdict).toBe("UNVERIFIED");
    input.evidence.reconciliation.reconciledFields = ["artist", "title", "releaseDate"];
    expect(buildReconciledArIntelligence(input).releaseDate.verdict).toBe("UNVERIFIED");
    input.evidence.fieldProvenance.releaseDate = "apple_music";
    expect(buildReconciledArIntelligence(input).releaseDate.verdict).toBe("UNVERIFIED");
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-release-1", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-release-1", releaseDate: "1982-11-30", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-release-1", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://listen.tidal.com/track/tidal-release-1", releaseDate: "1982-11-30", evidenceStatus: "recognized" },
    ];
    expect(buildReconciledArIntelligence(input).releaseDate.verdict).toBe("DETERMINED");
  });

  it("uses Apple Music as canonical when TIDAL reports a different platform date", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.generatedAt = "2026-12-27T00:00:00.000Z";
    // The metadata engine may previously have selected TIDAL's value; Apple Music
    // is the designated release-date authority for the canonical report field.
    input.evidence.releaseDate = "1982-11-30";
    input.evidence.fieldProvenance = { releaseDate: "tidal" };
    input.evidence.reconciliation = {
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: ["artist", "title", "releaseDate"],
    };
    input.evidence.metadataSources = [
      { provider: "apple_music", artist: "Fixture Artist", title: "Fixture Track", releaseDate: "1982-11-29", catalogId: "apple-release-1", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-release-1", evidenceStatus: "recognized" },
      { provider: "tidal", artist: "Fixture Artist", title: "Fixture Track", releaseDate: "1982-11-30", catalogId: "tidal-release-1", canonicalUrl: "https://listen.tidal.com/track/tidal-release-1", evidenceStatus: "recognized" },
    ];
    const result = buildReconciledArIntelligence(input).releaseDate;
    expect(result.verdict).toBe("DETERMINED");
    expect(result.context).toBe("POST-RELEASE");
    expect(result.date).toBe("1982-11-29");
    expect(result.source).toContain("Apple Music (1982-11-29)");
    expect(result.source).toContain("TIDAL (1982-11-30)");

    input.evidence.metadataSources[1].releaseDate = "1982-12-04";
    const stillCanonical = buildReconciledArIntelligence(input).releaseDate;
    expect(stillCanonical.verdict).toBe("DETERMINED");
    expect(stillCanonical.date).toBe("1982-11-29");
  });

  it("rejects impossible calendar dates and does not infer release dates from unverified values", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "2025-02-30";
    input.evidence.fieldProvenance = {};
    const result = buildReconciledArIntelligence(input);
    expect(result.releaseDate.verdict).toBe("UNVERIFIED");
    expect(result.releaseDate.date).toBe("Date not reconciled");
  });
});


describe("DSP-aware marketing lifecycle decision tree", () => {
  it("defaults master-only submissions to pre-release without changing audio analysis", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.executionMode = "master";
    input.evidence.sourceCombination = "master_only";
    input.evidence.catalogSources = [];
    const result = buildReconciledArIntelligence(input);
    expect(result.marketingContext.lifecycle).toBe("PRE_RELEASE");
    expect(result.marketingContext.identityConfidence).toBe("NOT_APPLICABLE");
    expect(result.vocalCadence).toEqual(buildReconciledArIntelligence({
      ...input,
      executionMode: "combined",
      evidence: { ...input.evidence, sourceCombination: "master_only", catalogSources: [] }
    }).vocalCadence);
  });

  it("uses post-release context when a DSP catalog source is supplied and identity is matched", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.executionMode = "combined";
    input.evidence.dspLink = "https://open.spotify.com/track/example";
    input.evidence.sourceCombination = "master_and_dsp";
    input.evidence.catalogSources = [{ platform: "spotify", status: "recognized", canonicalUrl: "https://open.spotify.com/track/example" }];
    input.evidence.isrc = "USAAA2500001";
    input.evidence.reconciliation = { reconciledFields: ["artist", "title", "isrc"] };
    const result = buildReconciledArIntelligence(input);
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.identityConfidence).toBe("MATCHED");
  });

  it("keeps DSP-supplied but unresolved identity in a post-release verification branch", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.executionMode = "combined";
    input.evidence.dspLink = "https://open.spotify.com/track/unresolved-example";
    input.evidence.sourceCombination = "master_and_dsp";
    input.evidence.catalogSources = [{ platform: "spotify", status: "recognized" }];
    input.evidence.isrc = "";
    input.evidence.reconciliation = { reconciledFields: [] };
    const result = buildReconciledArIntelligence(input);
    expect(result.marketingContext.lifecycle).toBe("POST_RELEASE");
    expect(result.marketingContext.identityConfidence).toBe("UNVERIFIED");
    expect(result.marketingContext.nextGate).toMatch(/identity|ISRC/i);
  });
});


describe("artist-led market strategy separation", () => {
  it("builds audience, territory and campaign recommendations from artist-market context, not Sonic DNA or reconciliation", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.currentCampaignBrief = {
      objective: "Increase attendance at the artist's Port Harcourt live-session launch.",
      targetAudience: "Existing engaged listeners and Port Harcourt alté-soul communities.",
      resources: "One live band, two approved video assets and the artist's existing social channels."
    };
    input.evidence.artistMarketContext = {
      positioningStatement: "Independent Port Harcourt alté-soul artist making reflective songs for young urban listeners.",
      audienceSegments: [{ label: "Existing engaged listeners", status: "observed" }, { label: "Alté-soul discovery communities", status: "hypothesis" }],
      differentiators: ["Distinctive lyric perspective", "Strong live performance identity"],
      territoryResearch: [{ territory: "Nigeria", basis: "artist-owned ticketing records", status: "observed" }],
      opportunities: ["Build a live-session series around the artist's storytelling."],
      threats: ["Local scene competition is increasing; differentiation needs consistent creative execution."],
    };
    input.evidence.reconciliation = { conflicts: [{ field: "releaseDate", values: ["2025-01-01", "2025-01-02"] }] };
    input.sonicDna = {
      bpm: 173, key: "F#", mode: "major", loudnessLufs: -5.1, truePeakDbfs: 0.4,
      acousticFeatureProfile: { predictions: { mood: { status: "provisional", labels: ["aggressive", "euphoric"] } } },
      vocalArrangementAnalysis: { arrangementAnalysis: { status: "INFERRED_PROVISIONAL", vocalSummary: { coverageRatio: 0.9, intervalCount: 3 } } },
    };
    const result = buildReconciledArIntelligence(input);
    const audienceAnswer = result.answers.find(item => /intended audience/i.test(item.question))?.answer ?? "";
    const campaignAnswer = result.answers.find(item => /positioning-led marketing plan/i.test(item.question))?.answer ?? "";
    const swotText = JSON.stringify(result.swot);

    expect(audienceAnswer).toContain("Independent Port Harcourt alté-soul artist");
    expect(audienceAnswer).toContain("Existing engaged listeners");
    expect(audienceAnswer).toContain("Nigeria");
    expect(campaignAnswer).toContain("Artist positioning:");
    expect(campaignAnswer).toMatch(/audience segments/i);
    expect(swotText).toContain("live-session series");
    expect(swotText).not.toMatch(/173 BPM|F# major|aggressive|euphoric|loudness|truePeak|vocal-band|releaseDate|ISRC|metadata/i);
    expect(campaignAnswer).not.toMatch(/BPM|key|spectral|vocal activity|ISRC|metadata conflict|reconciliation/i);
    expect(JSON.stringify(result.smartActions)).not.toMatch(/BPM|key reading|spectral|vocal-band|ISRC|UPC|metadata reconciliation/i);
    expect(result.smartActions[0].specific).toMatch(/artist proposition|artist's story/i);
    expect(result.smartActions[2].specific).toMatch(/positioning test|campaign/i);
  });
});

describe("canonical tonal resolution in A&R intelligence", () => {
  it("uses the same confirmed root and mode as the canonical resolver instead of a stale raw key field", () => {
    const result = buildReconciledArIntelligence({
      evidence: {},
      sonicDna: { bpm: 100, key: "A", mode: "minor", harmonicFeatures: { tonalResolution: { status: "CONFIRMED", tonic: "E", mode: "minor" } } },
      tonalResolution: { status: "CONFIRMED", tonic: "E", mode: "minor" },
      assessment: {},
    });
    expect(result.answers[0]?.answer).toContain("Confirmed key: E minor.");
    expect(result.answers[0]?.answer).not.toContain("A minor");
  });

  it("uses the canonical confirmed tempo instead of a conflicting raw BPM field", () => {
    const result = buildReconciledArIntelligence({
      evidence: {},
      sonicDna: { bpm: 96, tempoConfidence: 0.99, key: "A", mode: "minor" },
      tonalResolution: { status: "CONFIRMED", tonic: "A", mode: "minor" },
      tempoResolution: { value: 100 },
      assessment: {},
    });
    expect(result.answers[0]?.answer).toContain("Confirmed tempo: 100 BPM.");
    expect(result.answers[0]?.answer).not.toContain("96 BPM");
  });

  it("does not promote a raw BPM value when the canonical tempo adapter has no confirmed value", () => {
    const result = buildReconciledArIntelligence({
      evidence: {},
      sonicDna: { bpm: 96, tempoConfidence: 0.99 },
      tempoResolution: { value: null },
      assessment: {},
    });
    expect(result.answers[0]?.answer).toContain("Tempo is not confirmed.");
    expect(result.answers[0]?.answer).not.toContain("Confirmed tempo: 96 BPM");
  });

  it("does not promote a raw audio key when the canonical resolver remains provisional", () => {
    const result = buildReconciledArIntelligence({
      evidence: {},
      sonicDna: { key: "A", mode: "minor" },
      tonalResolution: { status: "PROVISIONAL", tonic: "E", mode: "minor", candidates: [{ tonic: "E", mode: "minor" }] },
      assessment: {},
    });
    expect(result.answers[0]?.answer).toContain("Key is not confirmed.");
    expect(result.answers[0]?.answer).not.toContain("Confirmed key: A minor");
  });
});


describe("audio-led A&R interpretation without commercial telemetry", () => {
  it("turns confirmed key, tempo and canonical arrangement evidence into useful musical direction", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.tonalResolution = {
      status: "CONFIRMED", tonic: "F#", mode: "major",
      candidates: [
        { tonic: "F#", mode: "major", score: 0.82, bootstrapShare: 0.91, windowAgreement: 0.88, margin: 0.12 },
        { tonic: "D#", mode: "minor", score: 0.75, bootstrapShare: 0.72, windowAgreement: 0.7, margin: 0.04 },
      ],
      bootstrapShare: 0.91, windowAgreement: 0.88, runnerUpMargin: 0.12,
      validWindowCount: 12, reasonCodes: [],
    };
    input.tempoResolution = { value: 100, confirmationStatus: "CONFIRMED", octaveAlternatives: [50, 200], windowAgreement: 0.9 };
    input.sonicDna.vocalArrangementAnalysis = {
      arrangementAnalysis: {
        status: "INFERRED_PROVISIONAL", durationSec: 210, dynamicRangeDb: 8,
        sections: [
          { id: "S1", displayLabel: "Intro", startSeconds: 0, endSeconds: 16, relativeEnergy: 0.25, energySlope: 0.01, recurrenceCluster: 0 },
          { id: "S2", displayLabel: "Section 2", startSeconds: 16, endSeconds: 64, relativeEnergy: 0.55, energySlope: 0.02, recurrenceCluster: 1 },
          { id: "S3", displayLabel: "Section 3", startSeconds: 64, endSeconds: 112, relativeEnergy: 0.82, energySlope: -0.01, recurrenceCluster: 1 },
          { id: "S4", displayLabel: "Section 4", startSeconds: 112, endSeconds: 160, relativeEnergy: 0.58, energySlope: 0, recurrenceCluster: 1 },
          { id: "S5", displayLabel: "Outro", startSeconds: 160, endSeconds: 210, relativeEnergy: 0.2, energySlope: -0.02, recurrenceCluster: 2 },
        ],
        transitions: [{ id: "T1", timestampSeconds: 64, fromLabel: "Section 2", toLabel: "Section 3", reason: "Energy rises with a spectral novelty change", energyDeltaDb: 2.4, noveltyScore: 0.7 }],
        vocalSummary: { coverageRatio: 0.6, intervals: [], provenanceNote: "Mixed-master proxy." },
      }
    };
    const result = buildReconciledArIntelligence(input);
    const sonic = result.answers[0].answer;
    const arrangement = result.answers[1].answer;
    expect(sonic).toContain("F# major");
    expect(sonic).toContain("100 BPM");
    expect(sonic).toMatch(/relative|harmonic|tonal|groove/i);
    expect(arrangement).toMatch(/5 sections|five sections|energy|development/i);
    expect(arrangement).not.toMatch(/confirmed chorus|confirmed verse/i);
    expect(result.marketVerdict).toBe("PROPOSED");
  });

  it("reports regional scene fit as a qualified hypothesis from artist context, not as proven demand", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.artistMarketContext = {
      artistOrigin: "Port Harcourt, Nigeria",
      languages: ["English", "Nigerian Pidgin"],
      culturalContext: ["Nigerian contemporary urban music"],
      sceneAffiliations: ["Port Harcourt alternative R&B"],
      territoryResearch: [{ territory: "Nigeria", basis: "artist origin and scene affiliation", status: "hypothesis" }],
    };
    const answer = buildReconciledArIntelligence(input).answers[4].answer;
    expect(answer).toMatch(/regional fit|scene fit/i);
    expect(answer).toContain("Port Harcourt");
    expect(answer).toContain("Nigeria");
    expect(answer).toMatch(/hypothesis|not evidence of demand/i);
    expect(answer).not.toMatch(/market leader|high demand|strong streaming audience/i);
  });

  it("proposes genre-relevant regional scenes as hypotheses without inferring audience demand", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.artistMarketContext = {};
    input.evidence.genre = "Afro Soul";
    const answer = buildReconciledArIntelligence(input).answers[4].answer;
    expect(answer).toMatch(/regional fit|scene fit/i);
    expect(answer).toMatch(/hypothesis|proposed|research direction/i);
    expect(answer).toMatch(/not evidence of demand|do not infer demand/i);
    expect(answer).not.toMatch(/established audience|confirmed audience segment|market leader/i);
  });
});


describe("release-date reconciliation versus platform availability context", () => {
  it("keeps availability-only differences separate from two agreeing release-date records", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.releaseDate = "2025-08-24";
    input.evidence.fieldProvenance = { releaseDate: "apple_music" };
    input.evidence.reconciliation = {
      identity: { artist: "Fixture Artist", title: "Fixture Track" },
      reconciledFields: ["artist", "title", "releaseDate"],
      releaseContextDifferences: [{ field: "releaseDate", values: ["2025-08-24", "2025-08-25"] }],
    };
    input.evidence.metadataSources = [
      { platform: "apple_music", catalogId: "apple-availability", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://music.apple.com/us/song/fixture-track/apple-availability", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
      { platform: "tidal", catalogId: "tidal-availability", artist: "Fixture Artist", title: "Fixture Track", canonicalUrl: "https://listen.tidal.com/track/tidal-availability", releaseDate: "2025-08-24", evidenceStatus: "recognized" },
    ];
    input.evidence.catalogSources = [];
    expect(buildReconciledArIntelligence(input).releaseDate.verdict).toBe("DETERMINED");
  });
});
