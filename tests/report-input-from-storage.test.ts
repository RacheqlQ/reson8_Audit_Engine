import { describe, expect, it } from "vitest";
import { buildStoredAuditReportInput, compactStoredReportReplayInput } from "../src/reports/report-input-from-storage.js";
import { resolveMarketingLifecycle } from "../src/strategy/release-lifecycle.js";

describe("stored audit report input recovery", () => {
  it("rebuilds a report input from persisted audio, identity, catalog and assessment records", () => {
    const review = { status: "CONFIRMED", scope: "human_vocal_presence", source: "USER_REVIEW" };
    const tonalResolution = { status: "PROVISIONAL", tonic: "B", mode: "minor", candidates: [{ tonic: "B", mode: "minor" }] };
    const input = buildStoredAuditReportInput({
      job: {
        id: "job-replay",
        source_type: "master_audio",
        original_filename: "Human Nature.mp3",
        mime_type: "audio/mpeg",
        size_bytes: 123456,
        duration_seconds: 242,
        sha256: "a".repeat(64),
        completed_at: "2026-12-05T20:00:00.000Z",
        catalog_metadata: { artist: "Michael Jackson", title: "Human Nature" },
      },
      sonicDna: {
        analysis_version: "audit-engine-0.2.0",
        raw_features: { bpm: 102, decoderVersion: null, vocalArrangementAnalysis: { sections: [] } },
        harmonic_features: { tonalResolution, windowConsensus: { winner: "A:major" } },
        vocal_features: { analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL" },
        rhythm_features: { tempo: 102 },
      },
      assessment: { assessment: { executiveSummary: "Stored assessment.", humanVocalReview: review } },
      events: [
        { event_type: "catalog_links_submitted", status: "submitted", payload: { submittedLinks: ["https://tidal.com/browse/track/1781812"] } },
        { event_type: "evidence_reconciliation", status: "reconciled", payload: {
          evidenceStatus: "verified",
          evidenceClass: "RECONCILED",
          identity: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-30", isrc: "USSM19902992", genres: ["Pop"], fieldProvenance: { releaseDate: "tidal" } },
          sources: [{ provider: "tidal", evidenceClass: "RECOGNIZED" }],
          conflicts: [],
          reconciledFields: ["artist", "title", "album"],
        } },
        { event_type: "catalog_ingestion", status: "recognized", payload: { provider: "tidal", catalogId: "1781812", releaseDate: "1982-11-30" } },
        { event_type: "catalog_ingestion", status: "unavailable", payload: { provider: "spotify", reason: "Spotify API returned HTTP 403 Forbidden" } },
        { event_type: "catalog_ingestion", status: "unavailable", payload: { provider: "musicbrainz", reason: "MusicBrainz ISRC lookup failed with HTTP 503" } },
        { event_type: "recognition", status: "unmatched", payload: { evidenceClass: null } },
        { event_type: "report_generated", status: "completed", created_at: "2026-12-05T20:00:00.000Z", payload: { tier: "sample" } },
        { event_type: "report_generated", status: "completed", created_at: "2026-12-05T20:01:00.000Z", payload: {
          tier: "full",
          reportInput: { evidence: {
            externalResearch: { items: [{ source: "wikipedia", summary: "Artist background context.", use: "context_only" }], limitations: ["Last.fm track context unavailable: HTTP 403"] },
            playlistDiscovery: { status: "unavailable", candidates: [], outcomes: [{ provider: "spotify", status: "unavailable", reason: "Spotify API returned HTTP 403 Forbidden" }] },
          } },
        } },
      ],
    });

    expect(input).not.toBeNull();
    expect(input?.auditId).toBe("job-replay");
    expect(input?.executionMode).toBe("combined");
    expect(input?.evidence).toMatchObject({
      artist: "Michael Jackson",
      title: "Human Nature",
      releaseDate: "1982-11-30",
      releaseDateStatus: "UNVERIFIED",
      releaseContext: "POST_RELEASE",
      evidenceStatus: "verified",
      metadataSourcesUnavailable: ["spotify", "musicbrainz"],
      providerOutcomes: expect.arrayContaining([
        { provider: "spotify", status: "unavailable", reason: "Spotify API returned HTTP 403 Forbidden" },
        { provider: "musicbrainz", status: "unavailable", reason: "MusicBrainz ISRC lookup failed with HTTP 503" },
      ]),
      reportInputRecovery: "PERSISTED_AUDIT_REPLAY",
      externalResearch: { limitations: ["Last.fm track context unavailable: HTTP 403"] },
      playlistDiscovery: { status: "unavailable", outcomes: [{ provider: "spotify", status: "unavailable", reason: "Spotify API returned HTTP 403 Forbidden" }] },
    });
    expect(input?.sonicDna).toMatchObject({
      provenance: "uploaded_audio_master",
      analysisVersion: "audit-engine-0.2.0",
      decoderVersion: null,
      harmonicFeatures: { tonalResolution },
    });
    expect(input?.tonalResolution).toEqual(tonalResolution);
    expect(input?.marketPlacement).toMatchObject({
      version: "market-placement-v1",
      globalLimitations: expect.arrayContaining([
        "This plan reconciles supplied track evidence and provider-returned catalogue metadata; it does not create audience, sales, revenue or campaign telemetry.",
      ]),
    });

    expect(input?.marketPlacement.commercialStrategy.releaseDateVerdict).toBe("UNDETERMINED");
    expect(input?.vocalAndSectionPageData).toEqual({ sections: [] });
    expect((input?.assessment as unknown as Record<string, unknown>)?.humanVocalReview).toEqual(review);
  });

  it("normalizes nested catalogue fields and canonical URLs before lifecycle evaluation", () => {
    const input = buildStoredAuditReportInput({
      job: {
        id: "job-catalogue-lifecycle",
        source_type: "master_audio",
        completed_at: "2026-12-30T00:00:00.000Z",
      },
      sonicDna: { raw_features: {} },
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        {
          event_type: "catalog_ingestion",
          status: "recognized",
          created_at: "2026-12-29T12:00:00.000Z",
          payload: {
            platform: "apple_music",
            catalogId: "123456789",
            canonicalUrl: "https://music.apple.com/us/song/released-track/123456789",
            resolvedCanonicalUrl: "https://music.apple.com/us/song/released-track/123456789",
            fields: {
              artist: "Example Artist",
              title: "Released Track",
              releaseDate: "2025-08-24",
            },
          },
        },
        {
          event_type: "evidence_reconciliation",
          status: "reconciled",
          payload: {
            identity: {
              artist: "Example Artist",
              title: "Released Track",
              releaseDate: "2025-08-24",
            },
            reconciledFields: ["artist", "title", "releaseDate"],
            conflicts: [],
          },
        },
      ],
    });
    expect(input?.evidence.metadataSources[0]).toMatchObject({
      platform: "apple_music",
      provider: "apple_music",
      artist: "Example Artist",
      title: "Released Track",
      canonicalUrl: "https://music.apple.com/us/song/released-track/123456789",
      status: "recognized",
    });
    expect(input?.evidence.releaseContext).toBe("POST_RELEASE");
    expect(resolveMarketingLifecycle({
      evidence: input!.evidence,
      generatedAt: input!.generatedAt,
      executionMode: "master",
    })).toMatchObject({
      lifecycle: "POST_RELEASE",
      dspLinkSupplied: false,
    });
  });

  it("recovers the strongest track-level catalogue event when the job snapshot contains only an ISRC lookup", () => {
    const events = [
      {
        event_type: "catalog_ingestion", status: "recognized", created_at: "2026-12-23T12:30:12.605Z",
        payload: {
          platform: "tidal", catalogId: "1781812",
          fields: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-30", isrc: "USSM19902992", label: "Sony Music" },
          raw: { title: "Human Nature" },
        },
      },
      {
        event_type: "catalog_ingestion", status: "recognized", created_at: "2026-12-23T12:30:13.127Z",
        payload: {
          platform: "apple_music", catalogId: "269573405",
          fields: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-29", genre: "Pop" },
          raw: { artistName: "Michael Jackson", trackName: "Human Nature", collectionName: "Thriller" },
        },
      },
      {
        event_type: "catalog_ingestion", status: "unavailable", created_at: "2026-12-23T12:32:09.752Z",
        payload: { platform: "spotify", catalogId: "USSM19902992", lookupType: "isrc", raw: { lookupType: "isrc" } },
      },
    ];
    const input = buildStoredAuditReportInput({
      job: {
        id: "job-isrc-overwrite",
        source_type: "dsp_link",
        catalog_url: "https://tidal.com/browse/track/1781812",
        catalog_platform: "spotify",
        catalog_id: "USSM19902992",
        catalog_metadata: { lookupType: "isrc", providerStatus: "unavailable" },
      },
      sonicDna: null,
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events,
    });
    expect(input?.evidence.catalogMetadata).toMatchObject({
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      releaseDate: "1982-11-29",
      genres: ["Pop"],
      platform: "apple_music",
      catalogId: "269573405",
      provider: "apple_music",
      evidenceStatus: "recognized",
    });
    expect(input?.evidence).toMatchObject({ artist: "Michael Jackson", title: "Human Nature", album: "Thriller" });
    expect(input?.evidence.metadataSourcesChecked).toEqual(["tidal", "apple_music", "spotify"]);
    expect(input?.evidence.metadataSourcesUnavailable).toContain("spotify");
  });

  it("prefers a recognized track-level event over a later partial snapshot", () => {
    const input = buildStoredAuditReportInput({
      job: {
        id: "job-partial-overwrite",
        source_type: "dsp_link",
        catalog_platform: "spotify",
        catalog_id: "partial-track",
        catalog_metadata: { artist: "Michael Jackson", title: "Partial track result" },
      },
      sonicDna: null,
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        {
          event_type: "catalog_ingestion", status: "recognized", created_at: "2026-12-23T12:30:12.000Z",
          payload: {
            provider: "tidal", platform: "tidal", catalogId: "1781812",
            fields: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-30" },
            raw: { title: "Human Nature" },
          },
        },
        {
          event_type: "catalog_ingestion", status: "partial", created_at: "2026-12-23T12:30:14.000Z",
          payload: {
            provider: "spotify", platform: "spotify", catalogId: "partial-track",
            fields: { artist: "Michael Jackson", title: "Partial track result" },
            raw: { title: "Partial track result" },
          },
        },
      ],
    });
    expect(input?.evidence.catalogMetadata).toMatchObject({
      platform: "tidal", catalogId: "1781812", evidenceStatus: "recognized",
      title: "Human Nature", album: "Thriller",
    });
  });

  it("uses source-attributed release dates for lifecycle without requiring exact DSP date consensus", () => {
    const build = (reconciledFields: string[], includeSecondProvider = false) => buildStoredAuditReportInput({
      job: {
        id: "job-release-date",
        source_type: "master_audio",
        completed_at: "2026-12-05T20:00:00.000Z",
        catalog_metadata: { releaseDate: "1982-11-30" },
      },
      sonicDna: { raw_features: {} },
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        {
          event_type: "catalog_ingestion", status: "recognized", created_at: "2026-12-05T19:00:00.000Z",
          payload: { provider: "tidal", platform: "tidal", catalogId: "tidal-1", fields: { releaseDate: "1982-11-30" } },
        },
        ...(includeSecondProvider ? [{
          event_type: "catalog_ingestion", status: "recognized", created_at: "2026-12-05T19:01:00.000Z",
          payload: { provider: "apple_music", platform: "apple_music", catalogId: "apple-1", fields: { releaseDate: "1982-11-30" } },
        }] : []),
        {
          event_type: "evidence_reconciliation",
          status: "reconciled",
          payload: {
            identity: {
              releaseDate: "1982-11-30",
              fieldProvenance: { releaseDate: "tidal" },
            },
            reconciledFields,
            conflicts: [],
            releaseContextDifferences: [],
          },
        },
      ],
    });

    const dateOnly = build(["artist", "title", "album"]);
    expect(dateOnly?.evidence).toMatchObject({
      releaseDateStatus: "UNVERIFIED",
      releaseContext: "PRE_RELEASE",
    });
    expect(dateOnly?.marketPlacement.commercialStrategy).toMatchObject({
      releaseDateVerdict: "UNDETERMINED",
      releaseLifecycle: "PRE_RELEASE",
    });

    const independentlyReconciled = build(["artist", "title", "album", "releaseDate"], true);
    expect(independentlyReconciled?.evidence).toMatchObject({
      releaseDateStatus: "DETERMINED",
      releaseContext: "PRE_RELEASE",
    });
    expect(independentlyReconciled?.marketPlacement.commercialStrategy.releaseDateVerdict).toBe("DETERMINED");
    expect(independentlyReconciled?.marketPlacement.commercialStrategy.releaseLifecycle).toBe("PRE_RELEASE");
  });

  it("recovers top-level persisted vocal-arrangement analysis, including abstained sections and energy evidence", () => {
    const arrangement = {
      status: "INFERRED_PROVISIONAL",
      arrangementAnalysis: {
        status: "INFERRED_PROVISIONAL",
        sections: [
          { label: "Intro", startSeconds: 0, endSeconds: 24, status: "PROVISIONAL" },
          { label: "Section 2", startSeconds: 24, endSeconds: 48, status: "ABSTAINED", abstained: true },
          { label: "Verse", startSeconds: 48, endSeconds: 96, status: "PROVISIONAL" },
        ],
        transitions: [
          { id: "T1", timestampSeconds: 24, fromLabel: "Intro", toLabel: "Section 2" },
          { id: "T2", timestampSeconds: 48, fromLabel: "Section 2", toLabel: "Verse" },
        ],
      },
      vocalIntervals: [{ startSeconds: 50, endSeconds: 62 }],
      vocalSummary: { intervalCount: 1 },
      energyOverTime: Array.from({ length: 12 }, (_, index) => ({
        timeSeconds: index * 10,
        value: index < 10 ? 0.7 : 0.8,
      })),
      energyOverTimeMethod: "MEASURED_MASTER_ENERGY",
    };
    const input = buildStoredAuditReportInput({
      job: { id: "job-top-level-arrangement", source_type: "master_audio", completed_at: "2026-12-11T12:00:00.000Z" },
      sonicDna: { vocal_arrangement_analysis: arrangement },
      assessment: { assessment: { executiveSummary: "Persisted master analysis." } },
      events: [],
    });

    expect(input?.vocalAndSectionPageData).toEqual(arrangement);
    expect(input?.sonicDna).toMatchObject({ provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" });
  });

  it("attaches the latest human listening review to the recovered report evidence", () => {
    const review = {
      reviewer: "human_listener",
      overallNotes: "Lead vocal is clear in the hook.",
      decisions: [{ timeSeconds: 64.25, category: "vocal", decision: "correct", correctedLabel: "lead vocal" }],
    };
    const input = buildStoredAuditReportInput({
      job: { id: "job-reviewed", source_type: "master", completed_at: "2026-12-09T12:00:00.000Z" },
      sonicDna: { raw_features: { vocalArrangementAnalysis: { sections: [] } } },
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        { event_type: "report_generated", status: "completed", payload: { tier: "full", reportInput: { auditId: "job-reviewed", generatedAt: "2026-12-09T12:00:00.000Z", evidence: {}, sonicDna: {}, assessment: { executiveSummary: "Stored assessment." } } } },
        { event_type: "human_listening_review", status: "saved", payload: { revision: 2, submittedAt: "2026-12-09T12:05:00.000Z", review } },
      ],
    });
    expect(input?.evidence.humanListeningReview).toMatchObject({ ...review, auditId: "job-reviewed", revision: 2, submittedAt: "2026-12-09T12:05:00.000Z" });
  });

  it("does not fabricate a report when the persisted A&R assessment is missing", () => {
    const result = buildStoredAuditReportInput({
      job: { id: "job-no-assessment", source_type: "master_audio" },
      sonicDna: { raw_features: {} },
      assessment: null,
      events: [],
    });
    expect(result).toBeNull();
  });
});


it("replays immutable report inputs and refuses changed sonic DNA", () => {
  const arrangement = {
    analysisVersion: "arrangement-v3",
    status: "INFERRED_PROVISIONAL",
    arrangementAnalysis: {
      status: "INFERRED_PROVISIONAL",
      sections: [{ label: "Section 1", startSeconds: 0, endSeconds: 120, status: "ABSTAINED" }],
      transitions: [],
    },
    vocalIntervals: [],
    vocalSummary: { voicePresence: "undetermined", coverageRatio: 0.2 },
    energyOverTime: [{ timeSeconds: 0, value: 0.4 }, { timeSeconds: 120, value: 0.6 }],
    energyOverTimeMethod: "MEASURED_MASTER_ENERGY",
    windowDiagnostics: Array.from({ length: 100 }, (_, index) => ({ index, rawScore: index / 100 })),
  };
  const harmonicFeatures = { tonalResolution: { status: "UNCONFIRMED", candidates: [] } };
  const vocalFeatures = { analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL" };
  const rhythmFeatures = { tempo: null, tempoStatus: "UNCONFIRMED" };
  const sonicDna = {
    durationSeconds: 120,
    analysisVersion: "sonic-v4",
    decoderVersion: "decoder-v2",
    provenance: "uploaded_audio_master",
    evidenceClass: "OBSERVED",
    harmonicFeatures,
    vocalFeatures,
    rhythmFeatures,
    vocalArrangementAnalysis: arrangement,
    loudnessRangeLu: null,
    truePeakDbfs: null,
    genreClassification: null,
    genreContext: [],
    rawSignalDiagnostics: { debugWindows: Array.from({ length: 200 }, (_, index) => index) },
  };
  const reportInput = {
    auditId: "job-snapshot",
    generatedAt: "2026-12-20T14:12:27.000Z",
    evidence: {
      sourceType: "master_audio",
      artist: "Snapshot Artist",
      title: "Snapshot Track",
      catalogMetadata: { lookupType: "isrc", providerStatus: "unavailable" },
      metadataSources: [
        { platform: "tidal", catalogId: "1781812", artist: "Snapshot Artist", title: "Snapshot Track", album: "Snapshot Album", evidenceStatus: "recognized" },
        { platform: "apple_music", catalogId: "269573405", artist: "Snapshot Artist", title: "Snapshot Track", album: "Snapshot Album", evidenceStatus: "recognized" },
      ],
      reconciliation: { evidenceStatus: "partial", fieldStatus: { isrc: "single_source" } },
      externalResearch: { status: "unavailable", limitations: ["No verified audience telemetry."] },
      playlistDiscovery: { status: "unavailable", candidates: [] },
      providerOutcomes: [{ provider: "spotify", status: "unavailable" }],
    },
    sonicDna,
    assessment: {
      executiveSummary: "Snapshot assessment, not the current mutable database value.",
      executionPlan: {
        days30: "Days 1–30 — Reconcile source records and rights evidence.",
        days60: "Days 31–60 — Prepare the internal pitch pack and research.",
        days90: "Days 61–90 — Review attributable results and record a go / hold decision.",
      },
      generationProvenance: { executionPlanSource: "deterministic_fallback" },
    },
    executionMode: "master",
    realMasterContract: null,
    marketPlacement: { version: "snapshot-market-plan", smartActions: [] },
    marketObservations: [],
    tonalResolution: harmonicFeatures.tonalResolution,
    vocalAndSectionPageData: arrangement,
  } as any;
  const snapshot = compactStoredReportReplayInput(reportInput);
  const events = [{
    event_type: "catalog_ingestion",
    status: "recognized",
    created_at: "2026-12-20T14:10:00.000Z",
    payload: { platform: "tidal", catalogId: "1781812", fields: { artist: "Snapshot Artist", title: "Snapshot Track" } },
  }, {
    event_type: "catalog_ingestion",
    status: "recognized",
    created_at: "2026-12-20T14:11:00.000Z",
    payload: { platform: "apple_music", catalogId: "269573405", fields: { artist: "Snapshot Artist", title: "Snapshot Track" } },
  }, {
    event_type: "catalog_ingestion",
    status: "unavailable",
    created_at: "2026-12-20T14:11:30.000Z",
    payload: { platform: "spotify", catalogId: "USSM19902992", lookupType: "isrc", raw: { lookupType: "isrc" } },
  }, {
    event_type: "report_generated",
    status: "completed",
    created_at: "2026-12-20T14:12:27.000Z",
    payload: { tier: "full", reportInput: snapshot },
  }, {
    event_type: "human_listening_review",
    status: "completed",
    created_at: "2026-12-20T15:00:00.000Z",
    payload: { review: { reviewerRole: "A&R reviewer", summary: "Approved the provisional vocal intervals for editorial review." } },
  }];
  const storedDna = {
    analysis_version: "sonic-v4",
    raw_features: {
      durationSeconds: 120,
      analysisVersion: "sonic-v4",
      decoderVersion: "decoder-v2",
      vocalArrangementAnalysis: arrangement,
    },
    harmonic_features: harmonicFeatures,
    vocal_features: vocalFeatures,
    rhythm_features: rhythmFeatures,
  };
  const result = buildStoredAuditReportInput({
    job: { id: "job-snapshot", source_type: "master_audio", completed_at: "2026-12-20T14:12:27.000Z" },
    sonicDna: storedDna,
    assessment: null,
    events,
  });

  expect(snapshot.schemaVersion).toBe("2.1.0");
  expect(snapshot.sonicDnaHash).toMatch(/^[a-f0-9]{64}$/);
  expect(snapshot.sonicDnaArrangementVersion).toBe("arrangement-v3");
  expect(result?.evidence).toMatchObject({
    artist: "Snapshot Artist",
    reportInputRecovery: "PERSISTED_REPORT_INPUT_SNAPSHOT_WITH_NEW_REVIEWS",
    catalogMetadata: {
      platform: "apple_music", catalogId: "269573405",
      artist: "Snapshot Artist", title: "Snapshot Track",
      evidenceStatus: "recognized",
    },
  });
  expect(result?.evidence.metadataSources).toEqual(expect.arrayContaining([
    expect.objectContaining({ platform: "tidal", provider: "tidal", evidenceStatus: "recognized" }),
    expect.objectContaining({ platform: "apple_music", provider: "apple_music", evidenceStatus: "recognized" }),
  ]));
  expect(result?.assessment.executiveSummary).toBe("Snapshot assessment, not the current mutable database value.");
  expect(result?.marketPlacement).toMatchObject({ version: "snapshot-market-plan" });
  expect(result?.evidence.humanListeningReview).toMatchObject({ reviewerRole: "A&R reviewer" });
  expect(result?.vocalAndSectionPageData).toMatchObject({ arrangementAnalysis: arrangement.arrangementAnalysis, energyOverTime: arrangement.energyOverTime });
  expect(result?.vocalAndSectionPageData).not.toHaveProperty("windowDiagnostics");

  const changed = buildStoredAuditReportInput({
    job: { id: "job-snapshot", source_type: "master_audio", completed_at: "2026-12-20T14:12:27.000Z" },
    sonicDna: {
      ...storedDna,
      raw_features: { ...storedDna.raw_features, durationSeconds: 121 },
    },
    assessment: null,
    events,
  });
  expect(changed).toBeNull();

  const mismatchedEvents = events.map(event => event.event_type === "report_generated"
    ? { ...event, payload: { tier: "full", reportInput: { ...snapshot, auditId: "different-job" } } }
    : event);
  const mismatchedAudit = buildStoredAuditReportInput({
    job: { id: "job-snapshot", source_type: "master_audio", completed_at: "2026-12-20T14:12:27.000Z" },
    sonicDna: storedDna,
    assessment: null,
    events: mismatchedEvents,
  });
  expect(mismatchedAudit).toBeNull();
});

it("continues to replay legacy immutable report snapshot version 2.0.0", () => {
  const sonicDna = {
    durationSeconds: 60,
    analysisVersion: "sonic-v3",
    provenance: "uploaded_audio_master",
    evidenceClass: "OBSERVED",
    rhythmFeatures: { bpm: 100 },
    harmonicFeatures: { key: "E", mode: "minor" },
    vocalFeatures: { analysisMode: "MIXED_MASTER_ONLY" },
    vocalArrangementAnalysis: { sections: [{ label: "Verse 1", startSeconds: 0, endSeconds: 30 }] },
  };
  const reportInput = {
    auditId: "job-legacy-snapshot",
    generatedAt: "2026-12-20T14:12:27.000Z",
    evidence: { artist: "Legacy Artist", title: "Legacy Track" },
    sonicDna,
    assessment: { executiveSummary: "Legacy immutable assessment." },
    vocalAndSectionPageData: sonicDna.vocalArrangementAnalysis,
  } as any;
  const snapshot = compactStoredReportReplayInput(reportInput);
  snapshot.schemaVersion = "2.0.0";
  const result = buildStoredAuditReportInput({
    job: { id: "job-legacy-snapshot", source_type: "master_audio", completed_at: "2026-12-20T14:12:27.000Z" },
    sonicDna: {
      analysis_version: "sonic-v3",
      raw_features: { durationSeconds: 60, analysisVersion: "sonic-v3", vocalArrangementAnalysis: sonicDna.vocalArrangementAnalysis },
      rhythm_features: sonicDna.rhythmFeatures,
      harmonic_features: sonicDna.harmonicFeatures,
      vocal_features: sonicDna.vocalFeatures,
    },
    assessment: null,
    events: [{ event_type: "report_generated", status: "completed", created_at: "2026-12-20T14:12:27.000Z", payload: { tier: "full", reportInput: snapshot } }],
  });
  expect(result?.auditId).toBe("job-legacy-snapshot");
  expect(result?.assessment.executiveSummary).toBe("Legacy immutable assessment.");
});

it("stores immutable report-ready inputs without duplicating raw signal arrays", () => {
  const externalResearch = { status: "completed", sources: [{ title: "Press source", url: "https://example.com", summary: "A short source-backed finding." }] };
  const playlistDiscovery = { status: "available", playlists: [{ name: "Editorial playlist", url: "https://example.com/playlist" }] };
  const providerOutcomes = [{ provider: "musicbrainz", status: "recognized" }];
  const input = {
    evidence: { externalResearch, playlistDiscovery, providerOutcomes, artist: "Michael Jackson" },
    sonicDna: { rawFeatures: Array.from({ length: 20_000 }, (_, index) => ({ index, diagnostic: "signal-stage" })) },
    vocalAndSectionPageData: { windowStages: Array.from({ length: 20_000 }, (_, index) => ({ index, cue: "measured" })) },
    assessment: { executiveSummary: "Persisted assessment." },
  } as any;
  const compact = compactStoredReportReplayInput(input);
  expect(compact).toMatchObject({
    schemaVersion: "2.1.0",
    evidence: { externalResearch, playlistDiscovery, providerOutcomes, artist: "Michael Jackson" },
    assessment: { executiveSummary: "Persisted assessment." },
  });
  expect(compact.sonicDnaHash).toMatch(/^[a-f0-9]{64}$/);
  expect(JSON.stringify(compact).length).toBeLessThan(5_000);
  expect(compact).not.toHaveProperty("sonicDna");
  expect(compact.vocalAndSectionPageData).toBeNull();
});
