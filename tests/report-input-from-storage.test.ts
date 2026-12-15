import { describe, expect, it } from "vitest";
import { buildStoredAuditReportInput } from "../src/reports/report-input-from-storage.js";
import { buildIdentityReconciliationRows, buildReleaseDateStatus } from "../src/reports/v2/render.js";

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
          identity: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-30", isrc: "USSM19902992", genres: ["Pop"], fieldProvenance: { artist: "tidal", title: "tidal", isrc: "musicbrainz", releaseDate: "tidal" }, sourceProviders: ["tidal", "musicbrainz"] },
          sources: [{ provider: "tidal", evidenceClass: "RECOGNIZED" }],
          conflicts: [],
          reconciledFields: ["artist", "title", "album"],
          reconciledRecordingFields: ["artist", "title"],
          releaseContextFields: ["album"],
          releaseContextDifferences: [],
        } },
        { event_type: "catalog_ingestion", status: "recognized", payload: { platform: "tidal", provider: "tidal", catalogId: "1781812", canonicalUrl: "https://tidal.com/browse/track/1781812", fields: { artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992" } } },
        { event_type: "catalog_ingestion", status: "recognized", payload: { platform: "tidal", provider: "tidal", catalogId: "1781812", canonicalUrl: "https://tidal.com/browse/track/1781812", fields: { artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992" } } },
        { event_type: "catalog_ingestion", status: "partial", payload: { platform: "musicbrainz", catalogId: "USSM19902992", lookupType: "isrc", canonicalUrl: "https://musicbrainz.org/ws/2/isrc/USSM19902992" } },
        { event_type: "catalog_ingestion", status: "partial", payload: { platform: "musicbrainz", catalogId: "mb-recording-1", canonicalUrl: "https://musicbrainz.org/ws/2/isrc/USSM19902992", fields: { artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992" }, raw: { recordings: [] } } },
        { event_type: "catalog_ingestion", status: "unavailable", payload: { platform: "spotify", provider: "spotify", lookupType: "isrc" } },
        { event_type: "recognition", status: "unmatched", payload: { evidenceClass: null } },
        { event_type: "ar_external_research_memory", status: "available", payload: { result: { items: [{ title: "Artist biography", sourceName: "Wikipedia", sourceQuality: "secondary", sourceUrl: "https://en.wikipedia.org/wiki/Example_Artist" }] } } },
        { event_type: "report_generated", status: "completed", created_at: "2026-12-05T20:00:00.000Z", payload: { tier: "sample" } },
      ],
    });

    expect(input).not.toBeNull();
    expect(input?.auditId).toBe("job-replay");
    expect(input?.executionMode).toBe("combined");
    expect(input?.evidence).toMatchObject({
      artist: "Michael Jackson",
      title: "Human Nature",
      releaseDate: "1982-11-30",
      releaseDateStatus: "NOT_DETERMINED",
      releaseContext: "NOT_DETERMINED",
      evidenceStatus: "verified",
      reportInputRecovery: "PERSISTED_AUDIT_REPLAY",
    });
    expect(input?.sonicDna).toMatchObject({
      provenance: "uploaded_audio_master",
      analysisVersion: "audit-engine-0.2.0",
      decoderVersion: null,
      harmonicFeatures: { tonalResolution },
    });
    expect(input?.tonalResolution).toEqual(tonalResolution);
    expect(input?.evidence.fieldProvenance).toMatchObject({ isrc: "tidal", releaseDate: "tidal" });
    expect(input?.evidence.reconciliation).toMatchObject({ status: "reconciled", reconciledRecordingFields: ["artist", "title"], releaseContextFields: ["album"] });
    expect(input?.evidence.catalogSources).toEqual(expect.arrayContaining([
      expect.objectContaining({ platform: "tidal", catalogId: "1781812", status: "recognized" }),
      expect.objectContaining({ platform: "musicbrainz", status: "partial" }),
    ]));
    expect((input?.evidence.catalogSources as Array<Record<string, unknown>>).some((source) => source.platform === "spotify")).toBe(false);
    expect((input?.evidence.metadataSources as Array<Record<string, unknown>>).filter((source) => source.platform === "tidal")).toHaveLength(1);
    expect(input?.marketPlacement.isrcCoverage).toMatchObject({ status: "RESOLVED", resolvedVia: "dsp_metadata", matchedPlatforms: ["tidal"] });
    expect(input?.evidence.metadataSourcesChecked).not.toContain("spotify");
    expect(input?.evidence.externalResearch).toMatchObject({
      items: [expect.objectContaining({ sourceName: "Wikipedia", sourceQuality: "secondary" })],
    });
    expect(buildIdentityReconciliationRows(input!).find(row => row.field === "Recording code")).toMatchObject({ value: "USSM19902992", status: "Source-returned", source: "TIDAL" });
    expect(input?.marketPlacement).toMatchObject({
      version: "market-placement-v1",
      globalLimitations: expect.arrayContaining([
        "This plan reconciles supplied track evidence and provider-returned catalogue metadata; it does not create audience, sales, revenue or campaign telemetry.",
      ]),
    });
    expect(input?.vocalAndSectionPageData).toEqual({ sections: [] });
    expect((input?.assessment as unknown as Record<string, unknown>)?.humanVocalReview).toEqual(review);
  });

  it("labels historical ISRC attribution without inventing a missing provider outcome", () => {
    const input = buildStoredAuditReportInput({
      job: { id: "job-historical-isrc", source_type: "dsp_link", catalog_url: "https://tidal.com/browse/track/1781812", completed_at: "2026-12-14T22:00:00.000Z" },
      sonicDna: null,
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        { event_type: "evidence_reconciliation", status: "partial", payload: {
          identity: {
            artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992",
            sourceProviders: ["musicbrainz"],
            fieldProvenance: { artist: "tidal", title: "tidal", isrc: "musicbrainz" },
          },
          sources: [{ provider: "tidal", evidenceClass: "RECOGNIZED" }],
          conflicts: [], reconciledFields: ["artist", "title"], reconciledRecordingFields: ["artist", "title"],
          releaseContextFields: [], releaseContextDifferences: [],
        } },
        { event_type: "catalog_ingestion", status: "recognized", payload: {
          platform: "tidal", provider: "tidal", catalogId: "1781812",
          canonicalUrl: "https://tidal.com/browse/track/1781812",
          fields: { artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992" },
        } },
      ],
    });

    expect(input?.evidence.isrcLookupSources).toEqual([
      expect.objectContaining({
        platform: "musicbrainz",
        status: "recorded",
        reason: expect.stringContaining("original provider lookup outcome was not retained"),
      }),
    ]);
  });

  it("replays ISRC enrichment stored atomically with the reconciliation record", () => {
    const input = buildStoredAuditReportInput({
      job: { id: "job-fenced-isrc", source_type: "dsp_link", catalog_url: "https://tidal.com/browse/track/1781812" },
      sonicDna: null,
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        { event_type: "catalog_links_submitted", status: "submitted", payload: { submittedLinks: ["https://tidal.com/browse/track/1781812"] } },
        { event_type: "catalog_ingestion", status: "recognized", payload: {
          platform: "tidal", catalogId: "1781812", canonicalUrl: "https://tidal.com/browse/track/1781812",
          fields: { artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992" },
        } },
        { event_type: "evidence_reconciliation", status: "partial", payload: {
          identity: { artist: "Michael Jackson", title: "Human Nature", releaseDate: "1982-11-30", isrc: "USSM19902992", genres: ["Pop"], fieldProvenance: { artist: "tidal", title: "tidal", isrc: "musicbrainz", genre: "apple_music", releaseDate: "tidal" }, sourceProviders: ["tidal", "musicbrainz", "apple_music"] },
          reconciledFields: ["artist", "title", "isrc"],
          reconciledRecordingFields: ["artist", "title", "isrc"],
          releaseContextFields: [],
          conflicts: [{ field: "title", values: ["Human Nature", "Speechless"] }],
          releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "2001-06-21"] }],
          isrcMetadataSources: [{
            platform: "musicbrainz", status: "partial", catalogId: "candidate-1",
            canonicalUrl: "https://musicbrainz.org/recording/candidate-1",
            fields: { artist: "Michael Jackson", title: "Human Nature", isrc: "USSM19902992" },
            raw: { recordings: [{ title: "Candidate A" }, { title: "Candidate B" }] },
          }],
          isrcLookupOutcomes: [{
            platform: "musicbrainz", provider: "musicbrainz", lookupType: "isrc",
            isrc: "USSM19902992", catalogId: "USSM19902992", status: "partial",
            canonicalUrl: "https://musicbrainz.org/ws/2/isrc/USSM19902992",
            reason: "Multiple candidate recordings returned.",
          }],
        } },
      ],
    });

    expect(input?.evidence.fieldProvenance).toMatchObject({ isrc: "tidal" });
    expect(input?.evidence.genre).toBeNull();
    expect(input?.evidence.genres).toEqual([]);
    expect(input?.evidence.releaseDate).toBeNull();
    expect(input?.evidence.releaseDateStatus).toBe("NOT_DETERMINED");
    expect(input?.evidence.catalogSources).toEqual(expect.arrayContaining([
      expect.objectContaining({ platform: "tidal", status: "recognized" }),
      expect.objectContaining({ platform: "musicbrainz", status: "partial", lookupType: "isrc_metadata" }),
    ]));
    expect(input?.marketPlacement.isrcCoverage).toMatchObject({
      status: "RESOLVED", resolvedVia: "dsp_metadata", matchedPlatforms: ["tidal"],
    });
  });

  it("withholds identity fields that exist only on ambiguous MusicBrainz candidates", () => {
    const input = buildStoredAuditReportInput({
      job: { id: "job-ambiguous-isrc", source_type: "dsp_link", completed_at: "2026-12-10T12:00:00.000Z" },
      sonicDna: null,
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        { event_type: "evidence_reconciliation", status: "partial", payload: {
          identity: { isrc: "USSM19902992", fieldProvenance: { isrc: "musicbrainz" }, sourceProviders: ["musicbrainz"] },
          reconciledFields: ["isrc"],
          reconciledRecordingFields: ["isrc"],
          conflicts: [],
        } },
        { event_type: "catalog_ingestion", status: "partial", payload: {
          platform: "musicbrainz",
          provider: "musicbrainz",
          catalogId: "USSM19902992",
          lookupType: "isrc",
          isrc: "USSM19902992",
          fields: { isrc: "USSM19902992" },
          raw: { matchedRecordingCount: 2, releaseSelection: "not_selected_ambiguous_or_unavailable", recordings: [{ title: "Candidate A" }, { title: "Candidate B" }] },
        } },
      ],
    });

    expect(input?.evidence.isrc).toBeNull();
    expect(input?.evidence.fieldProvenance).toMatchObject({ isrc: null });
    expect(input?.evidence.reconciliation.reconciledFields).not.toContain("isrc");
    expect(input?.marketPlacement.isrcCoverage).toMatchObject({
      status: "ISRC_UNRESOLVED",
      resolvedVia: "unresolved",
      matchedPlatforms: [],
      catalogPresenceTier: "NO_CATALOG_MATCH",
    });
  });

  it("marks a recovered release date determined only when the source field was independently reconciled", () => {
    const input = buildStoredAuditReportInput({
      job: { id: "job-release-date", source_type: "dsp_link", completed_at: "2026-12-10T12:00:00.000Z" },
      sonicDna: null,
      assessment: { assessment: { executiveSummary: "Stored assessment." } },
      events: [
        { event_type: "evidence_reconciliation", status: "reconciled", payload: {
          evidenceStatus: "verified",
          evidenceClass: "RECONCILED",
          identity: { releaseDate: "2026-12-01", fieldProvenance: { releaseDate: "apple_music" } },
          conflicts: [],
          reconciledFields: ["releaseDate"],
          reconciledRecordingFields: [],
          releaseContextFields: ["releaseDate"],
          releaseContextDifferences: [],
        } },
      ],
    });

    expect(input?.evidence.releaseDateStatus).toBe("DETERMINED");
    expect(input?.evidence.releaseContext).toBe("POST_RELEASE");
    expect(buildReleaseDateStatus(input!).verdict).toBe("DETERMINED");
    expect(buildReleaseDateStatus(input!).context).toBe("POST-RELEASE");
    expect(buildReleaseDateStatus(input!).source).toContain("Apple Music");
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
    expect(input?.evidence.humanListeningReview).toMatchObject({ ...review, revision: 2 });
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
