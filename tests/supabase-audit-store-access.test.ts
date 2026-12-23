import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { configuredStuckJobTimeoutMs, createSupabaseAuditStore } from "../src/integrations/supabase-audit-store.js";

const TOKEN_A = "a".repeat(64);
const TOKEN_B = "b".repeat(64);
const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const originalUrl = process.env.SUPABASE_URL;
const originalKey = process.env.SUPABASE_SECRET_KEY;

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = originalKey;
});

function makeStore(row: unknown, status = 200) {
  process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
  let requestUrl = "";
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    requestUrl = input instanceof Request ? input.url : String(input);
    return new Response(
      status >= 400 ? JSON.stringify({ message: "database unavailable", code: "XX000" }) : JSON.stringify(row),
      { status, headers: { "content-type": "application/json", ...(status === 200 ? { "content-range": "0-0/1" } : {}) } },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  const store = createSupabaseAuditStore();
  return { store, fetchMock, getRequestUrl: () => requestUrl };
}

describe("Supabase capability-token verification adapter", () => {
  it("accepts the correct token when the selected job row contains its SHA-256 hash", async () => {
    const { store, getRequestUrl } = makeStore({ report_access_token_hash: hash(TOKEN_A) });
    await expect(store.verifyAuditAccessToken("job-a", TOKEN_A)).resolves.toBe(true);
    expect(getRequestUrl()).toContain("id=eq.job-a");
    expect(getRequestUrl()).toContain("select=report_access_token_hash");
  });

  it("rejects an incorrect token for the same job", async () => {
    const { store } = makeStore({ report_access_token_hash: hash(TOKEN_A) });
    await expect(store.verifyAuditAccessToken("job-a", TOKEN_B)).resolves.toBe(false);
  });

  it("rejects a token issued for a different job", async () => {
    const { store } = makeStore({ report_access_token_hash: hash(TOKEN_B) });
    await expect(store.verifyAuditAccessToken("job-b", TOKEN_A)).resolves.toBe(false);
  });

  it("preserves legacy rows with a null capability hash but denies token access", async () => {
    const { store } = makeStore({ report_access_token_hash: null });
    await expect(store.verifyAuditAccessToken("legacy-job", TOKEN_A)).resolves.toBe(false);
  });

  it("rejects malformed stored hashes without throwing", async () => {
    const { store } = makeStore({ report_access_token_hash: "not-a-sha256-hash" });
    await expect(store.verifyAuditAccessToken("job-a", TOKEN_A)).resolves.toBe(false);
  });

  it("fails closed when the database lookup returns an error", async () => {
    const { store } = makeStore(null, 500);
    await expect(store.verifyAuditAccessToken("job-a", TOKEN_A)).rejects.toThrow("Unable to verify audit access token");
  });
});



describe("persisted full-report recovery", () => {
  it("rebuilds a full report input when the sample exists but no full payload was saved", async () => {
    const { store, fetchMock } = makeStore({});
    const review = { status: "CONFIRMED", scope: "human_vocal_presence", source: "USER_REVIEW" };
    const events = [
      { event_type: "catalog_links_submitted", status: "submitted", created_at: "2026-12-05T19:00:00.000Z", payload: { submittedLinks: ["https://tidal.com/browse/track/1781812"] } },
      { event_type: "evidence_reconciliation", status: "reconciled", created_at: "2026-12-05T19:01:00.000Z", payload: {
        evidenceStatus: "verified",
        evidenceClass: "RECONCILED",
        identity: { artist: "Michael Jackson", title: "Human Nature", album: "Thriller", releaseDate: "1982-11-30", isrc: "USSM19902992", genres: ["Pop"] },
        sources: [{ provider: "tidal", evidenceClass: "RECOGNIZED" }],
      } },
      { event_type: "catalog_ingestion", status: "recognized", created_at: "2026-12-05T19:01:00.000Z", payload: { provider: "tidal" } },
      { event_type: "report_generated", status: "completed", created_at: "2026-12-05T19:02:00.000Z", payload: { tier: "sample" } },
    ];
    const job = { id: "job-replay", source_type: "master_audio", original_filename: "Human Nature.mp3", mime_type: "audio/mpeg", size_bytes: 123456, duration_seconds: 242, sha256: "a".repeat(64), completed_at: "2026-12-05T19:02:00.000Z", catalog_metadata: {} };
    const sonicDna = { analysis_version: "audit-engine-0.2.0", raw_features: { bpm: 102, vocalArrangementAnalysis: { sections: [] } }, harmonic_features: { tonalResolution: { status: "PROVISIONAL", tonic: "B", mode: "minor" } }, vocal_features: { analysisMode: "MIXED_MASTER_ONLY" } };
    const assessment = { assessment: { executiveSummary: "Stored A&R assessment.", humanVocalReview: review } };
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const payload = url.includes("/rest/v1/audit_events") ? events
        : url.includes("/rest/v1/audit_jobs") ? job
        : url.includes("/rest/v1/sonic_dna") ? sonicDna
        : url.includes("/rest/v1/audit_assessments") ? assessment
        : [];
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });

    const reportInput = await store.getAuditReportPayload("job-replay") as any;
    expect(reportInput).toMatchObject({
      auditId: "job-replay",
      executionMode: "combined",
      evidence: { reportInputRecovery: "PERSISTED_AUDIT_REPLAY", releaseDateStatus: "UNVERIFIED" },
      assessment: { humanVocalReview: review },
      tonalResolution: { status: "PROVISIONAL", tonic: "B", mode: "minor" },
    });
  });
});

describe("assessment provider provenance persistence", () => {
  it("corrects the legacy Groq SQL default to the actual final Gemini provider", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const calls: Array<{ url: string; method: string; body: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url, method, body });
      if (url.includes("/rpc/persist_fenced_audit_step")) {
        return new Response(JSON.stringify({ status: "completed" }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("/rest/v1/audit_jobs?")) {
        return new Response(JSON.stringify({ status: "processing", claim_token: TOKEN_A }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("/rest/v1/audit_assessments?") && method === "PATCH") {
        return new Response(JSON.stringify({ audit_job_id: "job-gemini" }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const store = createSupabaseAuditStore();
    await store.saveAssessment("job-gemini", TOKEN_A, {
      confidence: 0.4,
      generationProvenance: { provider: "gemini", model: "gemini-3.5-flash-lite", promptVersion: "reson8-ar-v2" },
    } as any);
    const providerUpdate = calls.find(call => call.url.includes("/rest/v1/audit_assessments?") && call.method === "PATCH");
    expect(providerUpdate).toBeDefined();
    expect(JSON.parse(providerUpdate!.body)).toEqual({ provider: "gemini" });
    expect(calls.some(call => call.url.includes("/rest/v1/audit_jobs?") && call.method === "GET")).toBe(true);
  });
});

describe("audit status query efficiency", () => {
  it("keeps progress at reconciliation when a later Sonic DNA event is persisted", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const job = { id: "job-progress", status: "processing", error_code: null, error_message: null, catalog_metadata: {} };
    const events = [
      { event_type: "sonic_dna", status: "completed", created_at: "2026-11-18T10:00:05.000Z", payload: {} },
      { event_type: "evidence_reconciliation", status: "completed", created_at: "2026-11-18T10:00:03.000Z", payload: {} },
      { event_type: "recognition", status: "completed", created_at: "2026-11-18T10:00:02.000Z", payload: {} },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("/audit_jobs?") ? job : url.includes("/audit_events?") ? events : [];
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const status = await createSupabaseAuditStore().getAuditStatus("job-progress");
    expect(status.currentStepIndex).toBe(3);
  });

  it("uses three database round trips and returns structured failures and catalog state", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const job = { id: "job-status", status: "failed", error_code: "capacity", error_message: "AI assessment: capacity exhausted.", catalog_metadata: {} };
    const events = [
      { event_type: "audit_failed", status: "failed", created_at: "2026-11-18T10:00:04.000Z", payload: { errorCode: "capacity", retryable: true } },
      { event_type: "ar_assessment", status: "completed", created_at: "2026-11-18T10:00:03.000Z", payload: {} },
      { event_type: "catalog_ingestion", status: "completed", created_at: "2026-11-18T10:00:02.000Z", payload: { platform: "spotify", canonicalUrl: "https://open.spotify.com/track/123", status: "recognized" } },
      { event_type: "catalog_ingestion", status: "partial", created_at: "2026-11-18T10:00:02.500Z", payload: { platform: "musicbrainz", canonicalUrl: "https://musicbrainz.org/ws/2/isrc/USABC1234567", lookupType: "isrc", isrc: "USABC1234567", status: "partial", reason: "Multiple recording candidates returned; ambiguous fields were withheld." } },
      { event_type: "catalog_links_submitted", status: "recognized", created_at: "2026-11-18T10:00:01.000Z", payload: { submittedLinks: ["https://open.spotify.com/track/123"] } },
      { event_type: "provider_attempt", status: "failed", created_at: "2026-11-18T10:00:02.700Z", payload: {
        provider: "groq", model: "openai/gpt-oss-120b", httpStatus: 200, errorType: "malformed_output",
        retryable: true, attempt: 2, group: "positioning", failureKind: "threshold_violation",
        failureClass: "threshold_violation", estimatedInputTokens: 6120,
        validationField: "aAndRPositioning.rationale", validationRule: "minimum_word_count", minimumWords: 40, actualWords: 22,
        actualUsage: { status: "reported", promptTokens: 3204, completionTokens: 1670, totalTokens: 4874 },
        validationIssues: [{ code: "too_small", path: ["aAndRPositioning", "rationale"] }],
      } },
      { event_type: "assessment_section_completed", status: "completed", created_at: "2026-11-18T10:00:02.800Z", payload: {
        group: "narrative", provider: "groq", model: "openai/gpt-oss-120b", result: { privatePrompt: "must not leak" },
      } },
    ];
    const reports = [{ tier: "full", version: 2, access_status: "available" }];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("/audit_jobs?") ? job : url.includes("/audit_events?") ? events : reports;
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const store = createSupabaseAuditStore();
    const status = await store.getAuditStatus("job-status");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(status).toMatchObject({
      errorCode: "capacity", errorRetryable: true, currentStepIndex: 4, full: { available: true, version: 2 },
      catalogUrlsSubmitted: ["https://open.spotify.com/track/123"],
      catalogSources: [
        { platform: "spotify", status: "recognized" },
      ],
      assessmentDiagnostics: {
        providerAttempts: [{
          provider: "groq", model: "openai/gpt-oss-120b", httpStatus: 200, errorType: "malformed_output",
          retryable: true, attempt: 2, group: "positioning", failureKind: "threshold_violation",
          failureClass: "threshold_violation", estimatedInputTokens: 6120,
          validationField: "aAndRPositioning.rationale", validationRule: "minimum_word_count", minimumWords: 40, actualWords: 22,
          actualUsage: { status: "reported", promptTokens: 3204, completionTokens: 1670, totalTokens: 4874 },
          validationIssues: [{ code: "too_small", path: ["aAndRPositioning", "rationale"] }],
          createdAt: "2026-11-18T10:00:02.700Z",
        }],
        completedSections: [{ group: "narrative", provider: "groq", model: "openai/gpt-oss-120b", createdAt: "2026-11-18T10:00:02.800Z" }],
      },

    });
    expect(JSON.stringify(status.assessmentDiagnostics)).not.toContain("must not leak");
  });
  it("does not present automatic ISRC provider attempts as submitted DSP evidence", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const job = { id: "job-isrc-only", status: "failed", error_code: "processing_error", error_message: "failed", catalog_metadata: {} };
    const events = [
      { event_type: "catalog_ingestion", status: "recognized", created_at: "2026-11-18T10:00:03.000Z", payload: { platform: "musicbrainz", canonicalUrl: "https://musicbrainz.org/ws/2/isrc/USABC1234567", lookupType: "isrc", isrc: "USABC1234567", status: "recognized", reason: "MusicBrainz returned an ISRC recording match." } },
      { event_type: "catalog_ingestion", status: "unavailable", created_at: "2026-11-18T10:00:04.000Z", payload: { platform: "spotify", canonicalUrl: "https://api.spotify.com/v1/search?q=isrc%3AUSABC1234567", lookupType: "isrc", isrc: "USABC1234567", status: "unavailable", reason: "Spotify API returned HTTP 403 Forbidden." } },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("/audit_jobs?") ? job : url.includes("/audit_events?") ? events : [];
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const status = await createSupabaseAuditStore().getAuditStatus("job-isrc-only");
    expect(status.catalogUrlsSubmitted).toEqual([]);
    expect(status.catalogSources).toEqual([]);
    expect(status.catalogSources).toEqual([]);
    expect(JSON.stringify(status)).not.toContain("api.spotify.com");
    expect(JSON.stringify(status)).not.toContain("musicbrainz.org/ws/2/isrc");
  });

});

describe("DSP provider failure persistence", () => {
  it("uses a validated configurable stuck-job timeout", () => {
    expect(configuredStuckJobTimeoutMs({ AUDIT_STUCK_JOB_TIMEOUT_MS: "300000" })).toBe(300_000);
    expect(configuredStuckJobTimeoutMs({ AUDIT_STUCK_JOB_TIMEOUT_MS: "invalid" })).toBe(600_000);
    expect(configuredStuckJobTimeoutMs({ AUDIT_STUCK_JOB_TIMEOUT_MS: "1000" })).toBe(600_000);
  });

  it("keeps the fenced SQL catalog metadata update idempotent and null-safe", () => {
    const migration = readFileSync(new URL("../supabase/migrations/20261118120000_coalesce_catalog_metadata_snapshot.sql", import.meta.url), "utf8");
    expect(migration).toContain("create or replace function public.persist_fenced_audit_step");
    expect(migration).toContain("catalog_metadata = coalesce(p_payload->'raw', '{}'::jsonb)");
    expect(migration).not.toMatch(/drop\\s+table|alter\\s+table/i);
  });

  it("normalizes null catalog metadata snapshots to an empty object before the fenced write", async () => {
    const { store, fetchMock } = makeStore({});
    const metadata = {
      platform: "spotify" as const, sourceUrl: "https://open.spotify.com/track/123",
      canonicalUrl: "https://open.spotify.com/track/123", catalogId: "123",
      artist: null, title: null, album: null, releaseDate: null, isrc: null, upc: null,
      catalogPopularity: null, catalogPopularityScale: null, label: null, genre: null,
      artworkUrl: null, previewUrl: null, externalIds: {}, sonicProfile: null,
      raw: null as unknown as Record<string, unknown>, evidenceStatus: "partial" as const,
    };
    await store.saveCatalogMetadata("job-null-raw", "claim-token", metadata);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.p_payload.raw).toEqual({});
  });

  it("persists sanitized provider attempt metadata as an audit event", async () => {
    const { store, fetchMock } = makeStore({});
    await store.recordProviderAttempt("job-provider-attempt", {
      provider: "gemini", model: "gemini-2.5-flash", status: 503,
      errorType: "provider_error", retryable: true, attempt: 2,
      group: "evidence-score", failureKind: "schema_violation", failureClass: "capacity_or_503",
      estimatedInputTokens: 5829, completionTokenBudget: 512, finishReason: "length",
      validationField: "evidenceGaps[0]", validationRule: "minimum_word_count", minimumWords: 8, actualWords: 3,
      actualUsage: { status: "unavailable", promptTokens: null, completionTokens: null, totalTokens: null },
      validationIssues: [{ code: "too_small", path: ["evidenceLabels"] }],
    });
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody).toMatchObject({
      audit_job_id: "job-provider-attempt",
      event_type: "provider_attempt",
      status: "failed",
      payload: { provider: "gemini", model: "gemini-2.5-flash", httpStatus: 503, errorType: "provider_error", retryable: true, attempt: 2, group: "evidence-score", failureKind: "schema_violation", failureClass: "capacity_or_503", estimatedInputTokens: 5829, completionTokenBudget: 512, finishReason: "length", validationField: "evidenceGaps[0]", validationRule: "minimum_word_count", minimumWords: 8, actualWords: 3, actualUsage: { status: "unavailable", promptTokens: null, completionTokens: null, totalTokens: null }, validationIssues: [{ code: "too_small", path: ["evidenceLabels"] }] },
    });
    expect(JSON.stringify(requestBody)).not.toContain("api_key");
    expect(JSON.stringify(requestBody)).not.toContain('"prompt":');
    expect(JSON.stringify(requestBody)).not.toContain("Private fixture evidence");
  });

  it("persists Spotify API failure status and a bounded reason for audit polling", async () => {
    const { store, fetchMock, getRequestUrl } = makeStore({});
    const metadata = {
      platform: "spotify" as const,
      sourceUrl: "https://open.spotify.com/track/123",
      canonicalUrl: "https://open.spotify.com/track/123",
      catalogId: "123",
      artist: null, title: null, album: null, releaseDate: null,
      isrc: null, upc: null, catalogPopularity: null, catalogPopularityScale: null,
      label: null, genre: null, artworkUrl: null, previewUrl: null,
      externalIds: {}, sonicProfile: null,
      raw: { spotifyEnrichment: { status: "unavailable", error: "Spotify API request failed with HTTP 401" } },
      evidenceStatus: "partial" as const,
    };

    await store.saveCatalogMetadata("job-123", "claim-token", metadata);

    expect(getRequestUrl()).toContain("persist_fenced_audit_step");
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.p_payload.eventPayload).toMatchObject({
      status: "unavailable",
      error: "Spotify API request failed with HTTP 401",
    });
  });

  it("persists provider-level failures as catalog-ingestion events with bounded errors", async () => {
    const { store, fetchMock } = makeStore({});
    await store.saveCatalogFailure(
      "job-456",
      "claim-token",
      { platform: "tidal", catalogId: "tidal-456", canonicalUrl: "https://tidal.com/browse/track/tidal-456" },
      "TIDAL track request failed with HTTP 503",
    );

    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.p_operation).toBe("catalog_metadata");
    expect(requestBody.p_payload.eventPayload).toMatchObject({
      platform: "tidal",
      canonicalUrl: "https://tidal.com/browse/track/tidal-456",
      status: "unavailable",
      error: "TIDAL track request failed with HTTP 503",
      evidenceClass: null,
    });
  });


  it("persists ISRC provider outcomes with status, identifier and bounded reason", async () => {
    const { store, fetchMock } = makeStore({});
    await store.saveIsrcLookupOutcome("job-isrc", "claim-token", "USABC1234567", {
      provider: "musicbrainz",
      status: "partial",
      reason: "Multiple recording candidates returned; ambiguous fields were withheld.",
    });

    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.p_operation).toBe("catalog_metadata");
    expect(requestBody.p_payload).toMatchObject({
      platform: "musicbrainz",
      catalogId: "USABC1234567",
      raw: { lookupType: "isrc", providerStatus: "partial" },
      eventPayload: {
        platform: "musicbrainz",
        lookupType: "isrc",
        isrc: "USABC1234567",
        status: "partial",
        evidenceClass: "PARTIAL",
      },
    });
  });

  it("fails an expired processing job older than ten minutes", async () => {
    const jobId = "11111111-1111-4111-8111-111111111111";
    const { store, fetchMock } = makeStore([{ id: jobId }]);
    await expect(store.failExpiredProcessingJobs()).resolves.toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const selectUrl = String(fetchMock.mock.calls[0]?.[0]);
    const updateUrl = String(fetchMock.mock.calls[1]?.[0]);
    expect(selectUrl).toContain("status=eq.processing");
    expect(selectUrl).toContain("lease_expires_at=lt.");
    expect(updateUrl).toContain("id=eq." + jobId);
    const updateBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(updateBody).toMatchObject({
      status: "failed",
      error_code: "AUDIT_JOB_EXPIRED",
      error_message: "This audit could not be completed within 10 minutes. Please submit it again.",
    });
  });

});


describe("Sonic DNA diagnostic event persistence", () => {
  it("stores bounded tempo and key diagnostics in audit_events without audio samples", async () => {
    const { store, fetchMock } = makeStore({});
    const dna = {
      durationSeconds: 8, sampleRate: 8000, channels: 1,
      rhythmFeatures: {
        method: "high_frequency_transient_autocorrelation",
        candidateScores: [{ bpm: 100, score: 0.91 }],
        onsetEnvelope: [0, 0.5, 1],
        beatTimesSeconds: [0.2, 0.8, 1.4],
        downbeatCandidateTimesSeconds: [0.2],
        beatGridStatus: "tentative",
        downbeatGridAssumption: "four-beat grouping for diagnostics only",
        windowConsensus: { winner: "120", windowCount: 4, observedAgreement: 1, lowerAgreementBound: 0.5, upperAgreementBound: 1, iterations: 1000, method: "deterministic_window_bootstrap" },
      },
      harmonicFeatures: {
        method: "fft_harmonic_chroma_ensemble",
        segmentChroma: [{ startSeconds: 0, endSeconds: 4, chroma: Array(12).fill(1 / 12) }],
        windowConsensus: { winner: "C:major", windowCount: 8, observedAgreement: 0.875, lowerAgreementBound: 0.5, upperAgreementBound: 1, iterations: 1000, method: "deterministic_window_bootstrap" },
      },
      vocalFeatures: {},
      bpm: 100, alternateTempo: 50, tempoConfidence: 0.91,
      key: "C", mode: "major", keyConfidence: 0.8, keyTuningCents: 7.5,
      keySegmentAgreement: 0.9, keyAnalysisFftButterflyCount: 100,
      limitations: [], loudnessLufs: null, rmsLevelDbfs: -12, rmsEnergy: 0.2,
      dynamicRangeDb: 8, spectralCentroidHz: 1000, spectralBandwidthHz: 200,
      spectralRolloffHz: 3000, zeroCrossingRate: 0.1, moodTags: [], genreContext: [],
      acousticFeatureProfile: {
        status: "measured",
        provenance: { featureVersion: "acoustic-profile-v1", windowCount: 128 },
        predictions: {
          mood: { status: "provisional", labels: ["driving", "tense"], method: "audio_feature_heuristics_v1", probability: null },
          energy: { status: "provisional", label: "high", score: 81, method: "audio_feature_heuristics_v1", probability: null },
        },
      },
    } as import("../src/audio/sonic-dna.js").SonicDnaFeatures;

    const persistenceLog = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await store.saveSonicDna("job-diagnostics", "claim-token", dna);
    const persistenceEvents = persistenceLog.mock.calls.map(([line]) => JSON.parse(String(line)));
    expect(persistenceEvents).toEqual(expect.arrayContaining([
      expect.objectContaining({ event: "sonic_dna_persist_started", jobId: "job-diagnostics", operation: "sonic_dna", payloadBytes: expect.any(Number) }),
      expect.objectContaining({ event: "sonic_dna_persist_completed", jobId: "job-diagnostics", operation: "sonic_dna", durationMs: expect.any(Number) }),
    ]));
    expect(persistenceEvents.find((event) => event.event === "sonic_dna_persist_started")?.payloadBytes).toBeGreaterThan(0);
    persistenceLog.mockRestore();

    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.p_operation).toBe("sonic_dna");
    expect(requestBody.p_payload).toMatchObject({
      analysisVersion: "audit-engine-0.3.0",
      decoderVersion: "audiobox-1.1.0+ebu-r128-v1",
      rawFeatures: {
        analysisVersion: "audit-engine-0.3.0",
        decoderVersion: "audiobox-1.1.0+ebu-r128-v1",
      },
      eventPayload: {
        analysisVersion: "audit-engine-0.3.0",
        decoderVersion: "audiobox-1.1.0+ebu-r128-v1",
      },
    });
    expect(requestBody.p_payload.rawFeatures.acousticFeatureProfile).toMatchObject({
      provenance: { featureVersion: "acoustic-profile-v1", windowCount: 128 },
      predictions: { mood: { labels: ["driving", "tense"] }, energy: { label: "high", score: 81 } },
    });
    expect(requestBody.p_payload.rhythmFeatures.candidateScores).toEqual([{ bpm: 100, score: 0.91 }]);
    expect(requestBody.p_payload.harmonicFeatures.windowConsensus).toMatchObject({ winner: "C:major", windowCount: 8 });
    expect(requestBody.p_payload.rawFeatures).not.toHaveProperty("rhythmFeatures");
    expect(requestBody.p_payload.rawFeatures).not.toHaveProperty("harmonicFeatures");
    expect(requestBody.p_payload.rawFeatures).not.toHaveProperty("vocalFeatures");
    expect(requestBody.p_payload.eventPayload.diagnostics).toMatchObject({
      version: 1,
      tempo: {
        candidateScores: [{ bpm: 100, score: 0.91 }],
        onsetEnvelope: [0, 0.5, 1],
        beatTimesSeconds: [0.2, 0.8, 1.4],
        downbeatCandidateTimesSeconds: [0.2],
        windowConsensus: { winner: "120", windowCount: 4, observedAgreement: 1, lowerAgreementBound: 0.5, upperAgreementBound: 1, iterations: 1000, method: "deterministic_window_bootstrap" },
      },
      key: {
        tuningCents: 7.5,
        segmentAgreement: 0.9,
        segmentChroma: [{ startSeconds: 0, endSeconds: 4 }],
        windowConsensus: { winner: "C:major", windowCount: 8, observedAgreement: 0.875, lowerAgreementBound: 0.5, upperAgreementBound: 1, iterations: 1000, method: "deterministic_window_bootstrap" },
      },
    });
    expect(JSON.stringify(requestBody.p_payload.eventPayload)).not.toContain("samples");
    expect(JSON.stringify(requestBody.p_payload.eventPayload)).not.toContain("audioBytes");
  });

  it("bounds the Sonic DNA persistence payload while preserving report-facing arrangement evidence", async () => {
    const { store, fetchMock } = makeStore({});
    const arrangement = {
      analysisVersion: "arrangement-v2",
      sections: [{ label: "Verse 1", startSeconds: 0, endSeconds: 8 }],
      frameCueContributions: Array.from({ length: 3000 }, (_, index) => ({
        startSeconds: index * 0.5, endSeconds: (index + 1) * 0.5, verdict: "vocal_like",
        activeFamilies: ["f0", "formant", "syllabic"],
        cues: { stem: 0, f0: 0.82, formant: 0.79, syllabic: 0.68, consonant: 0.3, stereo: 0.7, instrumentCounterEvidence: 0.12 },
        vibratoHz: null,
      })),
      windowStages: Array.from({ length: 3000 }, () => ({
        windowDiagnostics: Array.from({ length: 8 }, () => ({ confidence: 0.87, reason: "window-level diagnostic" })),
      })),
    };
    const dna = {
      durationSeconds: 242, sampleRate: 44100, channels: 2,
      rhythmFeatures: { method: "high_frequency_transient_autocorrelation", candidateScores: [{ bpm: 100, score: 0.91 }] },
      harmonicFeatures: { method: "fft_harmonic_chroma_ensemble", key: "E", mode: "minor", segmentChroma: [] },
      vocalFeatures: { analysisMode: "MIXED_MASTER_ONLY", ...arrangement },
      vocalArrangementAnalysis: arrangement,
      bpm: 100, alternateTempo: 50, tempoConfidence: 0.91,
      key: "E", mode: "minor", keyConfidence: 0.8, keyTuningCents: 7.5,
      keySegmentAgreement: 0.9, keyAnalysisFftButterflyCount: 100,
      limitations: [], loudnessLufs: null, rmsLevelDbfs: -12, rmsEnergy: 0.2,
      dynamicRangeDb: 8, spectralCentroidHz: 1000, spectralBandwidthHz: 200,
      spectralRolloffHz: 3000, zeroCrossingRate: 0.1, moodTags: [], genreContext: [],
      acousticFeatureProfile: {
        status: "measured",
        windowStages: arrangement.windowStages,
        predictions: { mood: { status: "provisional", labels: ["driving"] } },
      },
      audioGenreInference: { primaryGenre: "R&B", confidence: 0.7 },
    } as import("../src/audio/sonic-dna.js").SonicDnaFeatures;

    await store.saveSonicDna("job-large-dna", "claim-token", dna);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const payload = requestBody.p_payload;
    expect(payload.rawFeatures).not.toHaveProperty("rhythmFeatures");
    expect(payload.rawFeatures).not.toHaveProperty("harmonicFeatures");
    expect(payload.rawFeatures).not.toHaveProperty("vocalFeatures");
    expect(payload.rawFeatures.vocalArrangementAnalysis.sections).toEqual(arrangement.sections);
    expect(payload.rawFeatures.vocalArrangementAnalysis).not.toHaveProperty("windowStages");
    expect(payload.rawFeatures.vocalArrangementAnalysis).not.toHaveProperty("frameCueContributions");
    expect(payload.vocalFeatures).not.toHaveProperty("windowStages");
    expect(payload.vocalFeatures).not.toHaveProperty("frameCueContributions");
    expect(payload.rhythmFeatures.candidateScores).toEqual([{ bpm: 100, score: 0.91 }]);
    expect(Buffer.byteLength(JSON.stringify(payload), "utf8")).toBeLessThan(500_000);
  });
});

describe("full-report availability projection", () => {
  it("does not advertise a full report whose persisted access status is unavailable", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const job = { id: "job-locked", status: "completed", error_code: null, error_message: null, catalog_metadata: {} };
    const events: unknown[] = [];
    const reports = [{ tier: "full", version: 3, access_status: "restricted" }];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("/audit_jobs?") ? job : url.includes("/audit_events?") ? events : reports;
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const status = await createSupabaseAuditStore().getAuditStatus("job-locked");
    expect(status.full).toEqual({ available: false, version: 3 });
  });
});

describe("report retrieval diagnostics", () => {
  it("checks older available report versions when the newest storage object is missing", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/audit_jobs?")) {
        return new Response(JSON.stringify({ id: "job-a", report_access_token_hash: hash(TOKEN_A) }), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/audit_reports?")) {
        return new Response(JSON.stringify([
          { storage_path: "job-a/latest/full.pdf", access_status: "available", content_type: "application/pdf" },
          { storage_path: "job-a/previous/full.pdf", access_status: "available", content_type: "application/pdf" },
        ]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.includes("job-a%2Flatest%2Ffull.pdf") || url.includes("job-a/latest/full.pdf")) {
        return new Response(JSON.stringify({ message: "object missing" }), { status: 404, headers: { "content-type": "application/json" } });
      }
      if (url.includes("job-a%2Fprevious%2Ffull.pdf") || url.includes("job-a/previous/full.pdf")) {
        return new Response(Buffer.from("%PDF-1.7\\nfixture"), { status: 200, headers: { "content-type": "application/pdf" } });
      }
      throw new Error("Unexpected request URL: " + url);
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await createSupabaseAuditStore().diagnoseAuditReportAccess("job-a", "full", TOKEN_A);
    expect(result.reason).toBeNull();
  });
});


describe("independent audit submission persistence", () => {
  it("inserts a new master/combined job for every identical content hash", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const writes: Array<{ method: string; path: string; body: any }> = [];
    let sequence = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      const url = new URL(request.url);
      const method = request.method;
      const bodyText = method === "GET" ? "" : await request.clone().text();
      const body = bodyText ? JSON.parse(bodyText) : null;
      writes.push({ method, path: url.pathname, body });
      if (url.pathname.endsWith("/audit_jobs") && method === "POST") {
        sequence++;
        return new Response(JSON.stringify({ id: "fresh-master-" + sequence }), {
          status: 201, headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname.endsWith("/audit_events") && method === "POST") {
        return new Response(JSON.stringify([]), { status: 201, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);
    const store = createSupabaseAuditStore();
    const create = store.createJobDependencies().createJob;
    const input = {
      ownerId: "11111111-1111-1111-1111-111111111111", filename: "master.wav",
      mimeType: "audio/wav", sizeBytes: 46, sha256: "a".repeat(64),
      sourceType: "combined" as const, catalogUrl: "https://open.spotify.com/track/new-track",
      catalogUrls: ["https://open.spotify.com/track/new-track"], reportAccessTokenHash: "b".repeat(64),
    };
    const first = await create(input);
    const second = await create(input);
    expect(first).toBe("fresh-master-1");
    expect(second).toBe("fresh-master-2");
    expect(writes.filter(write => write.method === "POST" && write.path.endsWith("/audit_jobs"))).toHaveLength(2);
    expect(writes.some(write => write.method === "GET" && write.path.endsWith("/audit_jobs"))).toBe(false);
  });

  it("inserts a new DSP-link job for every identical set of submitted URLs", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const writes: Array<{ method: string; path: string; body: any }> = [];
    let sequence = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      const url = new URL(request.url);
      const method = request.method;
      const bodyText = method === "GET" ? "" : await request.clone().text();
      const body = bodyText ? JSON.parse(bodyText) : null;
      writes.push({ method, path: url.pathname, body });
      if (url.pathname.endsWith("/audit_jobs") && method === "POST") {
        sequence++;
        return new Response(JSON.stringify({ id: "fresh-catalog-" + sequence }), {
          status: 201, headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname.endsWith("/audit_events") && method === "POST") {
        return new Response(JSON.stringify([]), { status: 201, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);
    const create = createSupabaseAuditStore().createJobDependencies().createCatalogJob;
    const input = {
      ownerId: "11111111-1111-1111-1111-111111111111",
      catalogUrl: "https://open.spotify.com/track/new-track",
      catalogUrls: ["https://open.spotify.com/track/new-track"],
      sha256: "c".repeat(64), reportAccessTokenHash: "d".repeat(64),
    };
    const first = await create(input);
    const second = await create(input);
    expect(first).toBe("fresh-catalog-1");
    expect(second).toBe("fresh-catalog-2");
    expect(writes.filter(write => write.method === "POST" && write.path.endsWith("/audit_jobs"))).toHaveLength(2);
    expect(writes.some(write => write.method === "GET" && write.path.endsWith("/audit_jobs"))).toBe(false);
  });
});

describe("independent audit identity migration", () => {
  it("keeps content hashes non-unique so repeated submissions can create separate jobs", () => {
    const migration = readFileSync(new URL("../supabase/migrations/20261222230808_independent_audit_submissions.sql", import.meta.url), "utf8");
    expect(migration).toContain("drop index if exists public.audit_jobs_owner_sha256_uidx");
    expect(migration).toContain("create index if not exists audit_jobs_owner_sha256_idx");
    expect(migration).not.toMatch(/create\s+unique\s+index[^;]*audit_jobs[^;]*sha256/i);
  });
});
