import Fastify from "fastify";
import { DEFAULT_SUPABASE_PUBLISHABLE_KEY, resolveSupabaseUser } from "./auth/supabase-auth.js";
import { timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createAuditJob } from "./jobs/create-audit-job.js";
import { CatalogUrlValidationError, createCatalogAuditJob } from "./jobs/create-catalog-audit-job.js";
import { MAX_AUDIO_FILE_BYTES, validateAudioDuration, validateAudioSignature, validateAudioUpload } from "./jobs/audio-intake.js";
import { createSupabaseAuditStore } from "./integrations/supabase-audit-store.js";
import type { CreateAuditJobDependencies } from "./jobs/create-audit-job.js";
import { ensurePdfReport } from "./reports/pdf-output.js";
import { getAssessmentProviderReadiness, providerDecision } from "./providers/provider-policy.js";
import { LastFmClient } from "./providers/lastfm/client.js";
import { LastFmMetricsClient } from "./providers/lastfm/metrics.js";
import { buildArtistProjection, normalizeContributorCredits, type EvidenceRecord } from "./intelligence/artist-intelligence.js";
import { MusicBrainzCreditsClient } from "./providers/musicbrainz/credits.js";
import { CHARTMETRIC_ARTIST_RESOURCES, ChartmetricClient } from "./providers/chartmetric/client.js";
import { ListenBrainzClient } from "./providers/listenbrainz/client.js";
import { YouTubeDataClient } from "./providers/youtube-data/client.js";
import { MixcloudClient } from "./providers/mixcloud/client.js";

export interface AuditStore {
  createJobDependencies(): CreateAuditJobDependencies;
  claimAuditForOwner?(jobId: string, token: string, ownerId: string): Promise<boolean>;
  listAccountAudits?(ownerId: string): Promise<Array<{ jobId: string; status: string; sourceType: string | null; filename: string | null; submittedAt: string; lastActivityAt: string; completedAt: string | null; sample: { available: boolean; version?: number }; full: { available: boolean; version?: number }; displayName: string | null; artistName: string | null }>>;
  getAuditStatus(jobId: string, ownerId?: string): Promise<{
    jobId: string;
    status: "queued" | "processing" | "completed" | "failed";
    currentStepIndex: number;
    progress?: { overallPercent: number; completedStages: number; notApplicableStages: number; totalStages: number; stages: Array<{ id: string; label: string; percent: number; status: "completed" | "in_progress" | "pending" | "failed" | "not_applicable" }> };
    errorMessage?: string | null;
    errorCode?: string | null;
    errorRetryable?: boolean;
    sample: { available: boolean; version?: number };
    full: { available: boolean; version?: number };
    listeningReview?: { revision: number; submittedAt: string; overallNotes: string; decisions: unknown[]; contributeToEngineLearning: boolean } | null;
    assessmentDiagnostics?: {
      providerAttempts: unknown[];
      completedSections: Array<{ group: string; provider: string; model: string; createdAt: string }>;
    };
  }>;
  getAuditReport(jobId: string, tier: "sample" | "full", ownerId?: string): Promise<{
    bytes: Uint8Array;
    contentType: string;
    filename: string;
  }>;
  getAuditReportPayload?(jobId: string, tier: "sample" | "full", ownerId?: string): Promise<unknown | null>;
  verifyAuditAccessToken?(jobId: string, token: string): Promise<boolean>;
  getMasterAudio?(jobId: string, ownerId?: string): Promise<{ bytes: Uint8Array; mimeType: string; filename: string } | null>;
  saveListeningReview?(jobId: string, review: unknown, ownerId?: string): Promise<{ revision: number; sampleVersion: number; fullVersion: number }>;
  diagnoseAuditReportAccess?(jobId: string, tier: "sample" | "full", token: string | undefined): Promise<{ reason: string | null; normalized: { suppliedLength: number; whitespaceRemoved: number; nonHexRemoved: number } | null }>;
  checkDatabaseReadiness?(): Promise<void>;
}

const PUBLIC_RATE_LIMIT = Number(process.env.PUBLIC_AUDIT_RATE_LIMIT_PER_HOUR ?? 30);
const publicRequests = new Map<string, { count: number; resetAt: number }>();

function allowPublicRequest(ip: string): boolean {
  const now = Date.now();
  const current = publicRequests.get(ip);

  if (!current || current.resetAt <= now) {
    publicRequests.set(ip, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return true;
  }

  if (current.count >= PUBLIC_RATE_LIMIT) return false;
  current.count += 1;
  return true;
}

async function servePublicFile(filename: string) {
  return readFile(new URL(`../public/${filename}`, import.meta.url));
}

export function paymentsEnabled(value: string | undefined = process.env.PAYMENTS_ENABLED): boolean {
  if (value === undefined || value.trim() === "") return false;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  // An unrecognized non-empty value must never silently disable the payment gate.
  return true;
}

/** Operator access fails closed unless a strong secret is configured. */
export function operatorAuthorized(
  suppliedKey: string | undefined,
  expectedKey: string | undefined = process.env.RESON8_OPERATOR_KEY,
): boolean {
  if (typeof suppliedKey !== "string" || typeof expectedKey !== "string") return false;
  const expected = Buffer.from(expectedKey, "utf8");
  const supplied = Buffer.from(suppliedKey, "utf8");
  if (expected.length < 32 || supplied.length !== expected.length) return false;
  return timingSafeEqual(supplied, expected);
}

async function accountOwnerFromAuthorization(authorization: string | undefined): Promise<string | null | undefined> {
  if (!authorization) return undefined;
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) return null;
  const user = await resolveSupabaseUser(match[1]);
  return user?.id ?? null;
}

export function buildServer(store: AuditStore = createSupabaseAuditStore()) {
  const app = Fastify({
    logger: true,
    trustProxy: true,
    bodyLimit: MAX_AUDIO_FILE_BYTES,
  });

  app.addContentTypeParser(new RegExp("^audio/.+$", "i"), { parseAs: "buffer" }, (_request, body, done) => {
    done(null, body);
  });

  app.get("/", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/html; charset=utf-8").send(await servePublicFile("index.html"));
  });

  app.get("/audit-history", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/html; charset=utf-8").send(await servePublicFile("audit-history.html"));
  });

  app.get("/login", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/html; charset=utf-8").send(await servePublicFile("login.html"));
  });


  const policyPages = ["privacy", "terms", "security", "data-retention", "cookies", "acceptable-use"] as const;
  for (const page of policyPages) {
    app.get(`/${page}`, async (_request, reply) => {
      return reply.type("text/html; charset=utf-8").send(await servePublicFile(`${page}.html`));
    });
  }

  app.get("/styles.css", async (_request, reply) => {
    return reply.type("text/css; charset=utf-8").send(await servePublicFile("styles.css"));
  });

  app.get("/account-auth.js", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/javascript; charset=utf-8").send(await servePublicFile("account-auth.js"));
  });

  app.get("/app.js", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/javascript; charset=utf-8").send(await servePublicFile("app.js"));
  });

  app.get("/dsp-url.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("dsp-url.js"));
  });

  app.get("/report-download.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("report-download.js"));
  });

  app.get("/audit-polling.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("audit-polling.js"));
  });

  app.get("/wave-mesh.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("wave-mesh.js"));
  });

  app.get("/ui-effects.css", async (_request, reply) => {
    return reply.type("text/css; charset=utf-8").send(await servePublicFile("ui-effects.css"));
  });

  app.get("/ui-effects.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("ui-effects.js"));
  });

  app.get("/audit-history.js", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/javascript; charset=utf-8").send(await servePublicFile("audit-history.js"));
  });

  app.get("/brain-scene.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("brain-scene.js"));
  });

  app.get("/auth/callback", async (_request, reply) => {
    return reply.header("cache-control", "no-store").type("text/html; charset=utf-8").send(await servePublicFile("auth-callback.html"));
  });

  app.get("/auth-callback.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("auth-callback.js"));
  });

  app.get("/v1/auth/config", async (_request, reply) => {
    const url = process.env.SUPABASE_URL;
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? DEFAULT_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !publishableKey || !/^https:\/\//i.test(url)) {
      return reply.code(503).send({ error: "ACCOUNT_AUTH_UNAVAILABLE", message: "Account sign-in is not configured." });
    }
    return reply.header("cache-control", "public, max-age=300").send({ url, publishableKey });
  });

  app.post<{ Body: { displayName?: string } }>("/v1/account/profile", async (request, reply) => {
    const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
    if (!ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_REQUIRED", message: "Sign in to create your profile." });

    const authorization = /^Bearer\s+([^\s]+)$/i.exec(request.headers.authorization ?? "");
    const supabaseUrl = process.env.SUPABASE_URL;
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? DEFAULT_SUPABASE_PUBLISHABLE_KEY;
    if (!authorization || !supabaseUrl || !publishableKey) {
      return reply.code(503).send({ error: "ACCOUNT_PROFILE_UNAVAILABLE", message: "Profile setup is temporarily unavailable." });
    }

    const rawDisplayName = request.body?.displayName;
    if (rawDisplayName !== undefined && (typeof rawDisplayName !== "string" || rawDisplayName.trim().length > 80)) {
      return reply.code(400).send({ error: "ACCOUNT_PROFILE_INVALID", message: "Display name must be 80 characters or fewer." });
    }
    const displayName = typeof rawDisplayName === "string" ? rawDisplayName.trim() : "";
    const profile = {
      id: ownerId,
      updated_at: new Date().toISOString(),
      ...(displayName ? { display_name: displayName } : {}),
    };

    try {
      const response = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/profiles?on_conflict=id", {
        method: "POST",
        headers: {
          apikey: publishableKey,
          Authorization: "Bearer " + authorization[1],
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=representation",
        },
        body: JSON.stringify(profile),
        cache: "no-store",
      });
      if (!response.ok) {
        request.log.error({ event: "account_profile_upsert_failed", statusCode: response.status }, "account profile setup failed");
        return reply.code(502).send({ error: "ACCOUNT_PROFILE_FAILED", message: "Unable to create your account profile. Please try again." });
      }
      const rows = await response.json().catch(() => []);
      return reply.header("cache-control", "private, no-store").send({
        profile: Array.isArray(rows) ? rows[0] ?? { id: ownerId } : { id: ownerId },
      });
    } catch (error) {
      request.log.error({ err: error }, "account profile setup failed");
      return reply.code(502).send({ error: "ACCOUNT_PROFILE_FAILED", message: "Unable to create your account profile. Please try again." });
    }
  });

  app.get("/v1/account/audits", async (request, reply) => {
    const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
    if (!ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_REQUIRED", message: "Sign in to view your audit library." });
    if (!store.listAccountAudits) return reply.code(503).send({ error: "ACCOUNT_LIBRARY_UNAVAILABLE", message: "Account history is not available." });
    try {
      const audits = await store.listAccountAudits(ownerId);
      return reply.header("cache-control", "private, no-store").send({ audits });
    } catch (error) {
      request.log.error({ err: error }, "account audit history lookup failed");
      return reply.code(500).send({ error: "ACCOUNT_HISTORY_FAILED", message: "Unable to load your audit library." });
    }
  });

  app.post<{ Body: { jobId?: string; accessKey?: string } }>("/v1/account/claim", async (request, reply) => {
    const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
    if (!ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_REQUIRED", message: "Sign in before adding an existing audit." });
    const jobId = typeof request.body?.jobId === "string" ? request.body.jobId.trim() : "";
    const accessKey = typeof request.body?.accessKey === "string" ? request.body.accessKey : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId) || accessKey.length > 128 || !accessKey.trim()) return reply.code(400).send({ error: "AUDIT_CLAIM_INPUT_INVALID", message: "Enter a valid audit reference and its private key." });
    if (!store.claimAuditForOwner) return reply.code(503).send({ error: "AUDIT_CLAIM_UNAVAILABLE", message: "Existing audit recovery is unavailable." });
    try {
      const claimed = await store.claimAuditForOwner(jobId, accessKey, ownerId);
      if (!claimed) return reply.code(404).send({ error: "AUDIT_CLAIM_FAILED", message: "That audit reference and private key could not be verified." });
      return reply.header("cache-control", "no-store").send({ status: "claimed", jobId });
    } catch (error) {
      request.log.error({ err: error }, "account audit claim failed");
      return reply.code(500).send({ error: "AUDIT_CLAIM_FAILED", message: "Unable to add this audit to your account." });
    }
  });

  app.get<{
    Params: { jobId: string; tier: "sample" | "full" };
  }>("/v1/account/audits/:jobId/reports/:tier", async (request, reply) => {
    const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
    if (!ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_REQUIRED", message: "Sign in to open account reports." });
    const { jobId, tier } = request.params;
    if (tier !== "sample" && tier !== "full") return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
    if (tier === "full" && paymentsEnabled()) return reply.code(402).send({ error: "PAYMENT_REQUIRED", message: "Verified payment is required; payment verification is not configured." });
    try {
      const report = await store.getAuditReport(jobId, tier, ownerId);
      return reply.type("application/pdf").header("cache-control", "private, no-store")
        .header("content-disposition", tier === "full" ? 'inline; filename="audit-report.pdf"' : 'inline; filename="audit-report-sample.pdf"')
        .send(Buffer.from(report.bytes));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to retrieve report";
      if (message === "Audit job not found") return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
      if (message === "Report not found") return reply.code(409).send({
        error: "REPORT_NOT_READY",
        message: "Your account owns this audit, but this report tier has not been generated yet. Check the audit status and try again.",
      });
      request.log.error({ err: error }, "account report retrieval failed");
      return reply.code(500).send({ error: "REPORT_RETRIEVAL_FAILED", message: "Unable to retrieve report" });
    }
  });

  app.post<{
    Body: { url?: string; urls?: string[] };
  }>("/v1/audits/catalog", async (request, reply) => {
    const requestStartedAt = Date.now();
    try {
      if (!allowPublicRequest(request.ip)) {
        return reply.code(429).send({
          error: "PUBLIC_RATE_LIMITED",
          message: "Public audit limit reached. Please try again later.",
        });
      }

      const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
      if (!ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_REQUIRED", message: "Sign in before submitting an audit so it appears in your cross-device Audit History." });

      const submittedUrls = Array.isArray(request.body?.urls)
        ? request.body.urls
        : typeof request.body?.url === "string" ? [request.body.url] : [];
      if (!submittedUrls.length) {
        return reply.code(400).send({
          error: "CATALOG_URL_REQUIRED",
          message: "Provide at least one DSP track link",
        });
      }

      const result = await createCatalogAuditJob(
        { ownerId, catalogUrl: submittedUrls[0] as string, catalogUrls: submittedUrls },
        {
          createCatalogJob: async (input) => {
            const deps = store.createJobDependencies();
            return deps.createCatalogJob(input);
          },
        },
      );

      request.log.info({ event: "audit_submission_completed", sourceType: "dsp_link", durationMs: Date.now() - requestStartedAt, submittedLinkCount: result.catalogUrls.length }, "catalog audit intake completed");
      return reply.code(201).send({
        jobId: result.jobId,
        status: "queued",
        sourceType: "dsp_link",
        sha256: result.sha256,
        reportAccessToken: result.reportAccessToken,
        catalogUrls: result.catalogUrls,
        sourcesSubmitted: result.catalogUrls.length,
      });
    } catch (error) {
      if (error instanceof CatalogUrlValidationError) {
        return reply.code(400).send({ error: "INVALID_CATALOG_URL", message: error.message });
      }
      request.log.error({ err: error }, "catalog audit job creation failed");
      return reply.code(500).send({
        error: "AUDIT_JOB_CREATION_FAILED",
        message: "Unable to create catalog audit job",
      });
    }
  });

  // Liveness stays backward-compatible: it reports that the process can serve
  // requests. Dependency readiness is exposed separately and checks the database
  // plus at least one usable assessment provider.
  app.get("/ready", async (request, reply) => {
    const providers = getAssessmentProviderReadiness();
    const assessmentProviderReady = providers.some((provider) => provider.usable);
    let databaseReady = false;
    try {
      if (!store.checkDatabaseReadiness) throw new Error("Database readiness check is unavailable");
      await store.checkDatabaseReadiness();
      databaseReady = true;
    } catch (error) {
      request.log.error({ err: error }, "database readiness check failed");
    }
    const ready = databaseReady && assessmentProviderReady;
    return reply.code(ready ? 200 : 503).send({
      status: ready ? "ready" : "not_ready",
      service: "reson8-audit-engine",
      checks: {
        database: databaseReady ? "ready" : "unavailable",
        assessmentProvider: assessmentProviderReady ? "ready" : "unavailable",
      },
      providerReadiness: providers.map(({ provider, model, enabled, configured, usable, reason }) => ({
        provider, model, enabled, configured, usable, reason,
      })),
    });
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "reson8-audit-engine",
    providerReadiness: getAssessmentProviderReadiness().map(({ provider, model, enabled, configured, usable, reason }) => ({
      provider, model, enabled, configured, usable, reason,
    })),
  }));

  // Internal metadata discovery is operator-only and deliberately returns
  // identity metadata, not Last.fm audience metrics or inferred market data.
  app.get<{
    Querystring: { query?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/track/search", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({
        error: "OPERATOR_AUTH_REQUIRED",
        message: "Operator authorization is required.",
      });
    }
    const query = typeof request.query.query === "string" ? request.query.query.trim() : "";
    if (query.length < 2 || query.length > 160 || /[\u0000-\u001f]/.test(query)) {
      return reply.code(400).header("cache-control", "no-store").send({
        error: "METADATA_QUERY_INVALID",
        message: "Provide a track search query between 2 and 160 characters.",
      });
    }
    try {
      const candidates = await new LastFmClient().searchTracks(query, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: candidates.length ? "available" : "no_matches",
        query,
        source: "lastfm",
        retrievedAt: candidates[0]?.retrievedAt ?? new Date().toISOString(),
        candidates,
        includedFields: ["title", "artist", "url", "mbid", "retrievedAt"],
        excludedFields: ["listeners", "playcount", "audience_metrics"],
      });
    } catch (error) {
      request.log.warn({ event: "metadata_discovery_unavailable", provider: "lastfm" }, "metadata discovery provider unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "METADATA_PROVIDER_UNAVAILABLE",
        message: error instanceof Error && error.message === "LASTFM_API_KEY is not configured"
          ? "Last.fm metadata search is not configured."
          : "Last.fm metadata search is temporarily unavailable.",
      });
    }
  });
  app.get<{
    Querystring: { recordingId?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/track/credits", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({
        error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required.",
      });
    }
    const recordingId = typeof request.query.recordingId === "string" ? request.query.recordingId.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordingId)) {
      return reply.code(400).header("cache-control", "no-store").send({
        error: "RECORDING_ID_INVALID", message: "Provide a valid MusicBrainz recording ID.",
      });
    }
    try {
      const rawCredits = await new MusicBrainzCreditsClient().lookupRecordingCredits(recordingId, AbortSignal.timeout(8_000));
      const credits = normalizeContributorCredits(rawCredits.map(item => ({
        name: item.name, role: item.role, source: item.source,
        sourceUrl: item.sourceUrl, sourceId: item.artistId,
      })));
      return reply.header("cache-control", "private, no-store").send({
        status: credits.length ? "available" : "no_credits_returned",
        recordingId, source: "musicbrainz",
        sourceUrl: "https://musicbrainz.org/recording/" + recordingId,
        retrievedAt: rawCredits[0]?.retrievedAt ?? new Date().toISOString(),
        credits,
        note: credits.length
          ? "Credits are only those explicitly returned by the MusicBrainz recording relationships; an empty result does not prove that no contributors exist."
          : "No contributor relationships were returned. Credits have not been inferred.",
      });
    } catch (error) {
      request.log.warn({ event: "recording_credits_unavailable", provider: "musicbrainz" }, "recording credits provider unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "RECORDING_CREDITS_UNAVAILABLE",
        message: "Recording credits are temporarily unavailable.",
      });
    }
  });
  app.get<{
    Querystring: { artist?: string; track?: string; genre?: string; market?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/artist/intelligence", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({
        error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required.",
      });
    }
    const artist = typeof request.query.artist === "string" ? request.query.artist.trim() : "";
    if (artist.length < 2 || artist.length > 160 || /[\u0000-\u001f]/.test(artist)) {
      return reply.code(400).header("cache-control", "no-store").send({
        error: "ARTIST_QUERY_INVALID", message: "Provide an artist name between 2 and 160 characters.",
      });
    }
    const track = typeof request.query.track === "string" ? request.query.track.trim() : "";
    if (track.length > 160 || /[\u0000-\u001f]/.test(track)) {
      return reply.code(400).header("cache-control", "no-store").send({
        error: "TRACK_QUERY_INVALID", message: "Track title must be 160 characters or fewer.",
      });
    }
    const genre = typeof request.query.genre === "string" ? request.query.genre.trim().slice(0, 80) : "";
    const market = typeof request.query.market === "string" ? request.query.market.trim().slice(0, 80) : "";
    try {
      const client = new LastFmMetricsClient();
      const [metrics, trackMetrics] = await Promise.all([
        client.artistInfo(artist, AbortSignal.timeout(8_000)),
        track ? client.trackInfo(artist, track, AbortSignal.timeout(8_000)) : Promise.resolve(null),
      ]);
      const evidence: EvidenceRecord[] = [
        ...(metrics.listeners === null ? [] : [{
          id: "lastfm-community-listeners", subject: metrics.artist, metric: "lastfm_community_listeners",
          value: metrics.listeners, unit: "Last.fm listeners", source: "Last.fm",
          sourceUrl: metrics.url, retrievedAt: metrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true, notes: "Last.fm community platform indicator; not DSP reach or monthly listeners.",
        }]),
        ...(metrics.playcount === null ? [] : [{
          id: "lastfm-community-playcount", subject: metrics.artist, metric: "lastfm_community_playcount",
          value: metrics.playcount, unit: "Last.fm plays", source: "Last.fm",
          sourceUrl: metrics.url, retrievedAt: metrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true, notes: "Last.fm community play count; not DSP streams.",
        }]),
        ...(trackMetrics?.listeners == null ? [] : [{
          id: "lastfm-track-community-listeners", subject: metrics.artist + " — " + trackMetrics.title,
          metric: "lastfm_track_community_listeners", value: trackMetrics.listeners,
          unit: "Last.fm listeners", source: "Last.fm", sourceUrl: trackMetrics.url,
          retrievedAt: trackMetrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true, notes: "Track-level Last.fm community listeners; not unique DSP listeners.",
        }]),
        ...(trackMetrics?.playcount == null ? [] : [{
          id: "lastfm-track-community-playcount", subject: metrics.artist + " — " + trackMetrics.title,
          metric: "lastfm_track_community_playcount", value: trackMetrics.playcount,
          unit: "Last.fm plays", source: "Last.fm", sourceUrl: trackMetrics.url,
          retrievedAt: trackMetrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true, notes: "Track-level Last.fm community plays; not DSP stream totals.",
        }]),
      ];
      const projection = buildArtistProjection({
        artist: metrics.artist, evidence,
        genreFit: null, releaseReadiness: null,
        targetMarkets: market ? [market] : [],
      });
      return reply.header("cache-control", "private, no-store").send({
        status: "available", artist: metrics.artist, source: "lastfm",
        retrievedAt: metrics.retrievedAt, communityMetrics: metrics,
        tags: metrics.tags, evidence, projection, trackCommunityMetrics: trackMetrics,
        streaming: {
          confirmedDspStreams: null, status: "not_available_from_this_source",
          note: "Last.fm community play counts are not DSP stream totals. No DSP stream count is asserted.",
        },
        audience: {
          verifiedEngagementRate: null, verifiedGeography: null, status: "partial",
          note: "Public Last.fm listener indicators do not establish saves, shares, comments, monthly listeners or audience geography.",
        },
        placement: {
          status: "requires_curator_or_playlist_evidence", opportunities: [],
          note: "No placement is recommended without a sourced playlist or curator record and a verified submission route.",
        },
      });
    } catch (error) {
      request.log.warn({ event: "artist_intelligence_unavailable", provider: "lastfm" }, "artist intelligence provider unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "ARTIST_INTELLIGENCE_UNAVAILABLE",
        message: error instanceof Error && error.message === "LASTFM_API_KEY is not configured"
          ? "Last.fm artist intelligence is not configured."
          : "Artist intelligence is temporarily unavailable.",
      });
    }
  });
  app.get<{
    Querystring: { artist?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/chartmetric/search", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artist = typeof request.query.artist === "string" ? request.query.artist.trim() : "";
    if (artist.length < 2 || artist.length > 100 || /[\u0000-\u001f]/.test(artist)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_QUERY_INVALID", message: "Provide an artist name between 2 and 100 characters." });
    }
    if (!providerDecision("chartmetric").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({
        error: "CHARTMETRIC_DISABLED",
        message: "Chartmetric is not enabled. API access requires a separately authorised Chartmetric API plan.",
      });
    }
    try {
      const candidates = await new ChartmetricClient().searchArtists(artist, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: "available", source: "Chartmetric", query: artist, candidates,
        note: "Search results are candidates, not identity matches. Select the correct artist before requesting a profile. API requests may consume paid credits.",
      });
    } catch {
      request.log.warn({ event: "chartmetric_artist_search_unavailable" }, "Chartmetric artist search unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "CHARTMETRIC_SEARCH_UNAVAILABLE", message: "Chartmetric artist search is temporarily unavailable.",
      });
    }
  });

  app.get<{
    Params: { artistId: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/chartmetric/artist/:artistId", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artistId = Number(request.params.artistId);
    if (!/^\d+$/.test(request.params.artistId) || !Number.isSafeInteger(artistId) || artistId < 2) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_ARTIST_ID_INVALID", message: "Provide a valid Chartmetric artist ID." });
    }
    if (!providerDecision("chartmetric").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({
        error: "CHARTMETRIC_DISABLED",
        message: "Chartmetric is not enabled. API access requires a separately authorised Chartmetric API plan.",
      });
    }
    try {
      const profile = await new ChartmetricClient().artistProfile(artistId, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: profile ? "available" : "no_match", source: "Chartmetric", profile,
        note: "Chartmetric aggregates platform counters and ranks. Values remain vendor-sourced and must not be relabelled as first-party DSP analytics. API requests may consume paid credits.",
      });
    } catch {
      request.log.warn({ event: "chartmetric_artist_profile_unavailable" }, "Chartmetric artist profile unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "CHARTMETRIC_PROFILE_UNAVAILABLE", message: "Chartmetric artist profile is temporarily unavailable.",
      });
    }
  });

  app.get<{
    Params: { artistId: string; resource: string };
    Querystring: { since?: string; until?: string; offset?: string; limit?: string; date?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/chartmetric/artist/:artistId/research/:resource", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artistId = Number(request.params.artistId);
    const resources: readonly string[] = CHARTMETRIC_ARTIST_RESOURCES;
    if (!/^\d+$/.test(request.params.artistId) || !Number.isSafeInteger(artistId) || artistId < 2) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_ARTIST_ID_INVALID", message: "Provide a valid Chartmetric artist ID." });
    }
    if (!resources.includes(request.params.resource)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_RESOURCE_INVALID", message: "Provide a supported Chartmetric artist research resource." });
    }
    if (!providerDecision("chartmetric").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_DISABLED", message: "Chartmetric is not enabled. API access requires a separately authorised plan." });
    }
    const offset = request.query.offset === undefined ? undefined : Number(request.query.offset);
    const limit = request.query.limit === undefined ? undefined : Number(request.query.limit);
    if (offset !== undefined && (!Number.isSafeInteger(offset) || offset < 0)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_OFFSET_INVALID", message: "Offset must be a non-negative integer." });
    }
    if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1 || limit > (request.params.resource === "tracks" || request.params.resource === "albums" ? 200 : 100))) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_LIMIT_INVALID", message: "Limit is outside the documented range for this resource." });
    }
    try {
      const result = await new ChartmetricClient().artistResearchResource(
        artistId, request.params.resource as Parameters<ChartmetricClient["artistResearchResource"]>[1],
        { since: request.query.since, until: request.query.until, offset, limit, date: request.query.date },
        AbortSignal.timeout(8_000),
      );
      return reply.header("cache-control", "private, no-store").send({
        status: "available", source: "Chartmetric", resource: request.params.resource, result,
        note: "Chartmetric artist research is vendor-sourced. Catalog, profile, rank and career records are discovery evidence, not first-party artist analytics or confirmed commercial outcomes. API requests may consume paid credits.",
      });
    } catch {
      request.log.warn({ event: "chartmetric_artist_research_unavailable", resource: request.params.resource }, "Chartmetric artist research unavailable");
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_RESEARCH_UNAVAILABLE", message: "Chartmetric artist research is unavailable or not included in the account's API scope." });
    }
  });

  app.get<{
    Querystring: { q?: string; limit?: string; pages?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/mixcloud/search", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const query = typeof request.query.q === "string" ? request.query.q.trim() : "";
    const limit = request.query.limit === undefined ? 20 : Number(request.query.limit);
    const pages = request.query.pages === undefined ? 2 : Number(request.query.pages);
    if (query.length < 2 || query.length > 160 || /[\u0000-\u001f]/.test(query)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "MIXCLOUD_QUERY_INVALID", message: "Provide a search phrase between 2 and 160 characters." });
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50 || !Number.isSafeInteger(pages) || pages < 1 || pages > 3) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "MIXCLOUD_PAGING_INVALID", message: "Limit must be 1–50 and pages must be 1–3." });
    }
    if (!providerDecision("mixcloud").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "MIXCLOUD_DISABLED", message: "Mixcloud is disabled by provider policy." });
    }
    try {
      const results = await new MixcloudClient().searchCloudcasts(query, limit, pages, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: results.items.length ? "available" : "no_match",
        source: "Mixcloud",
        ...results,
        note: "Search hits are discovery leads only. A show title, tag or uploader match does not confirm that the artist's recording appears in its tracklist or that a placement exists.",
      });
    } catch {
      request.log.warn({ event: "mixcloud_cloudcast_search_unavailable" }, "Mixcloud cloudcast search unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "MIXCLOUD_SEARCH_UNAVAILABLE", message: "Mixcloud cloudcast search is temporarily unavailable.",
      });
    }
  });

  app.get<{
    Params: { artistId: string };
    Querystring: { source?: string; field?: string; since?: string; until?: string; latest?: string; interpolated?: string; cityId?: string; countryCode?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/chartmetric/artist/:artistId/fan-metrics", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artistId = Number(request.params.artistId);
    const source = request.query.source ?? "";
    const sources = ["spotify", "deezer", "facebook", "twitter", "youtube_channel", "youtube_artist", "instagram", "wikipedia", "bandsintown", "soundcloud", "tiktok", "twitch", "line", "melon", "bilibili", "snap"];
    if (!/^\d+$/.test(request.params.artistId) || !Number.isSafeInteger(artistId) || artistId < 2) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_ARTIST_ID_INVALID", message: "Provide a valid Chartmetric artist ID." });
    }
    if (!sources.includes(source)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_SOURCE_INVALID", message: "Provide a supported Chartmetric fan-metrics source." });
    }
    const cityId = request.query.cityId === undefined ? undefined : Number(request.query.cityId);
    if (cityId !== undefined && (!Number.isSafeInteger(cityId) || cityId < 0)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_CITY_INVALID", message: "Provide a valid Chartmetric city ID." });
    }
    if (request.query.countryCode && !/^[A-Za-z]{2}$/.test(request.query.countryCode)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_COUNTRY_INVALID", message: "Provide an ISO alpha-2 country code." });
    }
    if (!providerDecision("chartmetric").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_DISABLED", message: "Chartmetric is not enabled. API access requires a separately authorised plan." });
    }
    try {
      const metrics = await new ChartmetricClient().artistFanMetrics(artistId, source as Parameters<ChartmetricClient["artistFanMetrics"]>[1], {
        field: request.query.field, since: request.query.since, until: request.query.until,
        latest: request.query.latest === undefined ? undefined : request.query.latest === "true",
        interpolated: request.query.interpolated === undefined ? undefined : request.query.interpolated === "true",
        cityId, countryCode: request.query.countryCode?.toUpperCase(),
      }, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({ status: "available", source: "Chartmetric", metrics });
    } catch {
      request.log.warn({ event: "chartmetric_fan_metrics_unavailable" }, "Chartmetric fan metrics unavailable");
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_FAN_METRICS_UNAVAILABLE", message: "Chartmetric fan metrics are temporarily unavailable or not included in the account's API scope." });
    }
  });

  app.get<{
    Params: { artistId: string };
    Querystring: { since?: string; until?: string; offset?: string; limit?: string; latest?: string; date?: string; includeEstimates?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/chartmetric/artist/:artistId/territory", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artistId = Number(request.params.artistId);
    if (!/^\d+$/.test(request.params.artistId) || !Number.isSafeInteger(artistId) || artistId < 2) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_ARTIST_ID_INVALID", message: "Provide a valid Chartmetric artist ID." });
    }
    if (!providerDecision("chartmetric").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_DISABLED", message: "Chartmetric is not enabled. This audience-geography endpoint is premium." });
    }
    try {
      const result = await new ChartmetricClient().artistWherePeopleListen(artistId, {
        since: request.query.since, until: request.query.until,
        offset: request.query.offset === undefined ? undefined : Number(request.query.offset),
        limit: request.query.limit === undefined ? undefined : Number(request.query.limit),
        latest: request.query.latest === undefined ? undefined : request.query.latest === "true",
        date: request.query.date,
        includeEstimates: request.query.includeEstimates === "true",
      }, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: "available", source: "Chartmetric", result,
        note: "This premium endpoint reports Spotify listener geography. Estimated city/country rows are excluded by default; when requested, the response retains each is_estimate flag and must distinguish estimates from observed platform data.",
      });
    } catch {
      request.log.warn({ event: "chartmetric_territory_unavailable" }, "Chartmetric territory data unavailable");
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_TERRITORY_UNAVAILABLE", message: "Chartmetric territory data are unavailable or not included in the account's API scope." });
    }
  });

  app.get<{
    Params: { artistId: string };
    Querystring: { platform?: string; status?: string; since?: string; until?: string; offset?: string; limit?: string; editorial?: string; indie?: string; majorCurator?: string; showPositionStats?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/chartmetric/artist/:artistId/playlists", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artistId = Number(request.params.artistId);
    const platforms = ["spotify", "applemusic", "deezer", "amazon", "youtube", "soundcloud"];
    const statuses = ["current", "past"];
    if (!/^\d+$/.test(request.params.artistId) || !Number.isSafeInteger(artistId) || artistId < 2) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_ARTIST_ID_INVALID", message: "Provide a valid Chartmetric artist ID." });
    }
    if (!platforms.includes(request.query.platform ?? "") || !statuses.includes(request.query.status ?? "")) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "CHARTMETRIC_PLAYLIST_FILTER_INVALID", message: "Provide a supported platform and current/past status." });
    }
    if (!providerDecision("chartmetric").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_DISABLED", message: "Chartmetric is not enabled. Artist playlist intelligence is a premium endpoint." });
    }
    try {
      const result = await new ChartmetricClient().artistPlaylists(
        artistId,
        request.query.platform as Parameters<ChartmetricClient["artistPlaylists"]>[1],
        request.query.status as "current" | "past",
        {
          since: request.query.since, until: request.query.until,
          offset: request.query.offset === undefined ? undefined : Number(request.query.offset),
          limit: request.query.limit === undefined ? undefined : Number(request.query.limit),
          editorial: request.query.editorial === undefined ? undefined : request.query.editorial === "true",
          indie: request.query.indie === undefined ? undefined : request.query.indie === "true",
          majorCurator: request.query.majorCurator === undefined ? undefined : request.query.majorCurator === "true",
          showPositionStats: request.query.showPositionStats === undefined ? undefined : request.query.showPositionStats === "true",
        }, AbortSignal.timeout(8_000),
      );
      return reply.header("cache-control", "private, no-store").send({
        status: "available", source: "Chartmetric", result,
        note: "Playlist membership is historical/current catalogue evidence, not guaranteed acceptance or future placement. API access and this endpoint may consume premium credits.",
      });
    } catch {
      request.log.warn({ event: "chartmetric_playlist_intelligence_unavailable" }, "Chartmetric playlist intelligence unavailable");
      return reply.code(503).header("cache-control", "no-store").send({ error: "CHARTMETRIC_PLAYLISTS_UNAVAILABLE", message: "Chartmetric playlist data are unavailable or not included in the account's API scope." });
    }
  });

  app.get<{
    Querystring: { artistMbid?: string; range?: "all_time" | "year" | "month" | "week" | "this_week" | "this_month" | "this_year" | "half_yearly" | "quarter" };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/listenbrainz/artist", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const artistMbid = typeof request.query.artistMbid === "string" ? request.query.artistMbid.trim() : "";
    const range = request.query.range ?? "all_time";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(artistMbid)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "ARTIST_MBID_INVALID", message: "Provide a valid MusicBrainz artist ID." });
    }
    if (!providerDecision("listenbrainz").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "LISTENBRAINZ_DISABLED", message: "ListenBrainz is disabled by provider policy." });
    }
    try {
      const metrics = await new ListenBrainzClient().artistStats(artistMbid, range, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: metrics ? "available" : "no_data",
        source: "ListenBrainz",
        metrics,
        note: "ListenBrainz listens represent activity submitted by its community, not DSP streams, unique listeners, market share or total artist audience. Named top-listener identities are discarded.",
      });
    } catch {
      request.log.warn({ event: "listenbrainz_artist_metrics_unavailable" }, "ListenBrainz artist metrics unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "LISTENBRAINZ_UNAVAILABLE", message: "ListenBrainz artist statistics are temporarily unavailable.",
      });
    }
  });

  app.get<{
    Querystring: { channelId?: string };
    Headers: { "x-reson8-operator-key"?: string };
  }>("/v1/internal/metadata/youtube/channel", async (request, reply) => {
    if (!operatorAuthorized(request.headers["x-reson8-operator-key"])) {
      return reply.code(401).header("cache-control", "no-store").send({ error: "OPERATOR_AUTH_REQUIRED", message: "Operator authorization is required." });
    }
    const channelId = typeof request.query.channelId === "string" ? request.query.channelId.trim() : "";
    if (!/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) {
      return reply.code(400).header("cache-control", "no-store").send({ error: "YOUTUBE_CHANNEL_ID_INVALID", message: "Provide a valid YouTube channel ID." });
    }
    if (!providerDecision("youtube_data_api").enabled) {
      return reply.code(503).header("cache-control", "no-store").send({ error: "YOUTUBE_DATA_API_DISABLED", message: "YouTube Data API is disabled by provider policy." });
    }
    try {
      const metrics = await new YouTubeDataClient().channelInfo(channelId, AbortSignal.timeout(8_000));
      return reply.header("cache-control", "private, no-store").send({
        status: metrics ? "available" : "no_match",
        source: "YouTube Data API",
        metrics,
        note: "Channel subscribers and video views are public YouTube channel metrics, not music DSP streams, monthly listeners or audience geography. Channel country is creator profile metadata, not listener location.",
      });
    } catch (error) {
      request.log.warn({ event: "youtube_channel_metrics_unavailable" }, "YouTube channel metrics unavailable");
      return reply.code(503).header("cache-control", "no-store").send({
        error: "YOUTUBE_CHANNEL_METRICS_UNAVAILABLE",
        message: error instanceof Error && error.message === "YOUTUBE_DATA_API_KEY is not configured"
          ? "YouTube Data API is not configured."
          : "YouTube channel metrics are temporarily unavailable.",
      });
    }
  });

  app.get<{
    Params: { jobId: string };
    Headers: { authorization?: string; "x-reson8-report-token"?: string };
  }>("/v1/audits/:jobId", async (request, reply) => {
    const accessToken = request.headers["x-reson8-report-token"];
    try {
      const ownerId = await accountOwnerFromAuthorization(request.headers.authorization);
      const tokenAuthorized = Boolean(accessToken && store.verifyAuditAccessToken
        && await store.verifyAuditAccessToken(request.params.jobId, accessToken));
      if (!tokenAuthorized && !ownerId) {
        return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
      }
      return reply.send(await store.getAuditStatus(request.params.jobId, ownerId ?? undefined));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to read audit status";
      if (message === "Audit job not found") return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message });
      request.log.error({ err: error }, "audit status lookup failed");
      return reply.code(500).send({ error: "AUDIT_STATUS_FAILED", message: "Unable to read audit status" });
    }
  });

  app.get<{
    Params: { jobId: string };
    Headers: { authorization?: string; "x-reson8-report-token"?: string; range?: string };
  }>("/v1/audits/:jobId/master", async (request, reply) => {
    const token = request.headers["x-reson8-report-token"];
    if (!store.getMasterAudio) {
      return reply.code(404).send({ error: "MASTER_NOT_FOUND", message: "Uploaded master not found" });
    }
    try {
      const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
      const tokenAuthorized = Boolean(token && store.verifyAuditAccessToken
        && await store.verifyAuditAccessToken(request.params.jobId, token));
      if (!tokenAuthorized && !ownerId) {
        return reply.code(404).send({ error: "MASTER_NOT_FOUND", message: "Uploaded master not found" });
      }
      const master = await store.getMasterAudio(request.params.jobId, tokenAuthorized ? undefined : ownerId ?? undefined);
      if (!master) return reply.code(404).send({ error: "MASTER_NOT_FOUND", message: "Uploaded master not found" });
      const bytes = Buffer.from(master.bytes);
      const range = request.headers.range;
      const safeFilename = master.filename.replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 100) || "uploaded-master";
      reply.header("accept-ranges", "bytes").header("cache-control", "private, no-store")
        .header("content-disposition", `inline; filename="${safeFilename}"`);
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match) return reply.code(416).header("content-range", `bytes */${bytes.length}`).send();
        const start = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
        const end = match[2] && match[1] ? Math.min(bytes.length - 1, Number(match[2])) : bytes.length - 1;
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= bytes.length) {
          return reply.code(416).header("content-range", `bytes */${bytes.length}`).send();
        }
        const chunk = bytes.subarray(start, end + 1);
        return reply.code(206).type(master.mimeType).header("content-length", String(chunk.length))
          .header("content-range", `bytes ${start}-${end}/${bytes.length}`).send(chunk);
      }
      return reply.type(master.mimeType).header("content-length", String(bytes.length)).send(bytes);
    } catch (error) {
      request.log.error({ err: error }, "private master playback failed");
      return reply.code(500).send({ error: "MASTER_RETRIEVAL_FAILED", message: "Unable to retrieve uploaded master" });
    }
  });

  app.post<{
    Params: { jobId: string };
    Headers: { "x-reson8-report-token"?: string };
    Body: unknown;
  }>("/v1/audits/:jobId/listening-review", async (request, reply) => {
    const token = request.headers["x-reson8-report-token"];
    if (!store.saveListeningReview) {
      return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
    }
    try {
      const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;
      const tokenAuthorized = Boolean(token && store.verifyAuditAccessToken
        && await store.verifyAuditAccessToken(request.params.jobId, token));
      if (!tokenAuthorized && !ownerId) {
        return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
      }
      const result = await store.saveListeningReview(request.params.jobId, request.body, tokenAuthorized ? undefined : ownerId ?? undefined);
      return reply.header("cache-control", "no-store").send({
        status: "saved",
        message: "Human listening decisions were saved and both report tiers were regenerated.",
        ...result,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save listening review";
      if (/Listening review can be saved after the audit has completed|uploaded master|DSP-link-only|timestamp|decision|category|at most 500|characters|duration|At least one/i.test(message)) {
        return reply.code(400).send({ error: "LISTENING_REVIEW_INVALID", message });
      }
      request.log.error({ err: error }, "human listening review save failed");
      return reply.code(500).send({ error: "LISTENING_REVIEW_FAILED", message: "Unable to save the review and regenerate reports" });
    }
  });

  app.get<{
    Params: { jobId: string; tier: "sample" | "full" };
    Headers: { authorization?: string; "x-reson8-operator-key"?: string; "x-reson8-report-token"?: string };
  }>("/v1/audits/:jobId/reports/:tier", async (request, reply) => {
    const tier = request.params.tier;
    if (tier !== "sample" && tier !== "full") return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });

    const reportToken = request.headers["x-reson8-report-token"];
    let accountOwnerId: string | null | undefined;
    let authorizedByKey = false;
    try {
      authorizedByKey = Boolean(reportToken && store.verifyAuditAccessToken)
        && await store.verifyAuditAccessToken!(request.params.jobId, reportToken!);
      if (!authorizedByKey) {
        accountOwnerId = await accountOwnerFromAuthorization(request.headers.authorization);
      }
      if (!authorizedByKey && !accountOwnerId) {
        const diagnostic = store.diagnoseAuditReportAccess
          ? await store.diagnoseAuditReportAccess(request.params.jobId, tier, reportToken)
          : null;
        request.log.warn({
          event: "report_access_denied",
          auditId: request.params.jobId,
          reason: diagnostic?.reason ?? (!reportToken ? "token_missing" : "token_hash_mismatch"),
          requestId: request.id,
          suppliedKeyLength: diagnostic?.normalized?.suppliedLength ?? reportToken?.length ?? 0,
          whitespaceRemoved: diagnostic?.normalized?.whitespaceRemoved ?? 0,
          nonHexCharactersRemoved: diagnostic?.normalized?.nonHexRemoved ?? 0,
        }, "report access denied");
        return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
      }
    } catch (error) {
      request.log.error({ err: error }, "audit report access verification failed");
      return reply.code(500).send({ error: "REPORT_ACCESS_VERIFICATION_FAILED", message: "Unable to verify report access" });
    }

    if (tier === "full" && paymentsEnabled()) {
      // A job-scoped capability never substitutes for verified payment.
      // Keep public full-report access fail-closed until payment verification exists.
      return reply.code(402).send({
        error: "PAYMENT_REQUIRED",
        message: "Verified payment is required; payment verification is not configured.",
      });
    }

    try {
      const sendPdf = async (source: unknown, sampleFilename?: string) => {
        const pdf = await ensurePdfReport(source, tier);
        const safeSampleFilename = sampleFilename && /^[A-Za-z0-9._-]+\.pdf$/i.test(sampleFilename)
          ? sampleFilename
          : "audit-report-sample.pdf";
        const disposition = tier === "full"
          ? 'inline; filename="audit-report.pdf"'
          : `attachment; filename="${safeSampleFilename}"`;
        return reply.type("application/pdf").header("cache-control", "private, no-store").header("content-disposition", disposition).send(Buffer.from(pdf));
      };

      let report: { bytes: Uint8Array; contentType: string; filename: string };
      try {
        report = await store.getAuditReport(request.params.jobId, tier, authorizedByKey ? undefined : accountOwnerId!);
      } catch (error) {
        if (!store.getAuditReportPayload) throw error;
        const payload = await store.getAuditReportPayload(request.params.jobId, tier, authorizedByKey ? undefined : accountOwnerId!);
        if (payload === null || payload === undefined) throw error;
        return await sendPdf(payload);
      }
      return await sendPdf(report.bytes, report.filename);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to retrieve report";
      if (message === "Audit job not found") return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
      if (message === "Report not found") return reply.code(409).send({
        error: "REPORT_NOT_READY",
        message: "The audit access was accepted, but this report tier has not been generated yet. Check the audit status and try again.",
      });
      request.log.error({ err: error }, "audit report retrieval failed");
      return reply.code(500).send({ error: "REPORT_RETRIEVAL_FAILED", message: "Unable to retrieve report" });
    }
  });


  app.post<{
    Headers: {
      authorization?: string;
      "x-audio-filename"?: string;
      "x-catalog-url"?: string;
      "x-catalog-urls"?: string;
    };
  }>("/v1/audits", async (request, reply) => {
    const requestStartedAt = Date.now();
    try {
      if (!allowPublicRequest(request.ip)) {
        return reply.code(429).send({
          error: "PUBLIC_RATE_LIMITED",
          message: "Public audit limit reached. Please try again later.",
        });
      }

      const ownerId = (await accountOwnerFromAuthorization(request.headers.authorization)) ?? null;

      const filename = request.headers["x-audio-filename"];

      if (!filename) {
        return reply.code(400).send({
          error: "AUDIO_FILENAME_REQUIRED",
          message: "x-audio-filename is required",
        });
      }

      const contentType = String(request.headers["content-type"] ?? "").split(";")[0].trim();
      const bytes = request.body as Buffer;
      // Enforce cheap filename/MIME/size gates before in-process decode. All checks
      // happen before any audit row or storage object is created.
      const validatedUpload = validateAudioUpload({ filename, mimeType: contentType, sizeBytes: bytes.length });
      validateAudioSignature(bytes, validatedUpload.mimeType);
      // Let createAuditJob resolve duplicate masters through the established
      // idempotent reuse/retry path. Rejecting active duplicates here strands
      // users with an existing job instead of reconnecting them to it.
      await validateAudioDuration(bytes, validatedUpload.mimeType);

      let catalogUrls: string[] | undefined;
      const catalogUrlsHeader = request.headers["x-catalog-urls"];
      if (catalogUrlsHeader) {
        try {
          const parsed = JSON.parse(catalogUrlsHeader) as unknown;
          if (!Array.isArray(parsed) || parsed.some((value) => typeof value !== "string")) {
            throw new Error("x-catalog-urls must be a JSON array of URL strings");
          }
          catalogUrls = parsed as string[];
        } catch {
          throw new Error("Invalid x-catalog-urls header");
        }
      }

      if (!ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_REQUIRED", message: "Sign in before submitting an audit so it appears in your cross-device Audit History." });

      const result = await createAuditJob(
        {
          ownerId,
          filename: validatedUpload.filename,
          mimeType: validatedUpload.mimeType,
          bytes,
          catalogUrl: catalogUrls?.[0] ?? request.headers["x-catalog-url"] ?? null,
          ...(catalogUrls ? { catalogUrls } : {}),
        },
        store.createJobDependencies(),
      );

      request.log.info({ event: "audit_submission_completed", sourceType: result.sourceType, durationMs: Date.now() - requestStartedAt, uploadBytes: bytes.length }, "audio audit intake completed");
      return reply.code(201).send({
        jobId: result.jobId,
        status: result.status,
        reusedExisting: result.reusedExisting,
        sha256: result.sha256,
        sourceType: result.sourceType,
        reportAccessToken: result.reportAccessToken,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to create audit job";

      if (
        message === "Audio filename is required" ||
        message === "Unsupported audio type" ||
        message === "Audio file is empty" ||
        message === "Audio file exceeds the 50 MB limit" ||
        message === "Audio file signature does not match the declared audio type" ||
        message === "Audio duration exceeds the 8-minute limit" ||
        message === "Audio stream contains no samples" ||
        message === "Audio stream could not be decoded to validate its duration" ||
        message === "Audio decoded size exceeds the in-process memory limit" ||
        message === "Audio duration could not be determined" ||
        message === "DSP URL must use HTTPS" ||
        message === "DSP URL must not contain credentials" ||
        message === "Unsupported DSP or catalog URL" ||
        message === "Invalid URL" ||
        message === "DSP track URL is invalid" ||
        message === "Provide at least one DSP track link" ||
        message === "A maximum of 8 DSP track links is allowed" ||
        message === "Only individual DSP track links are supported" ||
        message === "DSP URL must be a credential-free HTTPS link on a supported host" ||
        message === "x-catalog-urls must be a JSON array of URL strings" ||
        message === "Invalid x-catalog-urls header"
      ) {
        return reply.code(400).send({
          error: message.startsWith("DSP URL") || message === "Unsupported DSP or catalog URL" || message === "Invalid URL" || message.includes("DSP track") || message.includes("DSP links") ? "INVALID_CATALOG_URL" : "INVALID_AUDIO_UPLOAD",
          message,
        });
      }

      if (message === "AUDIT_DUPLICATE_SOURCE_CONFLICT") {
        return reply.code(409).send({
          error: "AUDIT_DUPLICATE_SOURCE_CONFLICT",
          message: "This master is already attached to an audit with different DSP source details. Open the existing audit or use the matching DSP links.",
        });
      }
      request.log.error({ err: error }, "audit job creation failed");
      return reply.code(500).send({
        error: "AUDIT_JOB_CREATION_FAILED",
        message: "Unable to create audit job",
      });
    }
  });

  return app;
}

