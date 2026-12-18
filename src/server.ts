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
import { getAssessmentProviderReadiness } from "./providers/provider-policy.js";

export interface AuditStore {
  createJobDependencies(): CreateAuditJobDependencies;
  claimAuditForOwner?(jobId: string, token: string, ownerId: string): Promise<boolean>;
  listAccountAudits?(ownerId: string): Promise<Array<{ jobId: string; status: string; sourceType: string | null; filename: string | null; submittedAt: string; completedAt: string | null; sample: { available: boolean; version?: number }; full: { available: boolean; version?: number }; displayName: string | null; artistName: string | null }>>;
  getAuditStatus(jobId: string): Promise<{
    jobId: string;
    status: "queued" | "processing" | "completed" | "failed";
    currentStepIndex: number;
    progress?: { overallPercent: number; completedStages: number; notApplicableStages: number; totalStages: number; stages: Array<{ id: string; label: string; percent: number; status: "completed" | "in_progress" | "pending" | "failed" | "not_applicable" }> };
    errorMessage?: string | null;
    errorCode?: string | null;
    errorRetryable?: boolean;
    sample: { available: boolean; version?: number };
    full: { available: boolean; version?: number };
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
  getMasterAudio?(jobId: string): Promise<{ bytes: Uint8Array; mimeType: string; filename: string } | null>;
  saveListeningReview?(jobId: string, review: unknown): Promise<{ revision: number; sampleVersion: number; fullVersion: number }>;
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

function redactHandoffValue(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return null;
  if (typeof value === "string") return value.slice(0, 3000);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactHandoffValue(item, depth + 1));
  if (typeof value !== "object") return null;
  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value).slice(0, 60)) {
    if (/(?:token|secret|password|email|phone|address|contact|access.?key|owner.?id|user.?id|account.?id|credential)/i.test(key)) continue;
    output[key.slice(0, 80)] = redactHandoffValue(item, depth + 1);
  }
  return output;
}

function firstReportString(...values: unknown[]): string {
  const found = values.find((value) => typeof value === "string" && value.trim().length > 0);
  return typeof found === "string" ? found.trim().slice(0, 180) : "";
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
    return reply.type("text/html; charset=utf-8").send(await servePublicFile("index.html"));
  });

  app.get("/audit-history", async (_request, reply) => {
    return reply.type("text/html; charset=utf-8").send(await servePublicFile("audit-history.html"));
  });

  app.get("/login", async (_request, reply) => {
    return reply.type("text/html; charset=utf-8").send(await servePublicFile("login.html"));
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
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("account-auth.js"));
  });

  app.get("/app.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("app.js"));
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
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("audit-history.js"));
  });

  app.get("/brain-scene.js", async (_request, reply) => {
    return reply.type("text/javascript; charset=utf-8").send(await servePublicFile("brain-scene.js"));
  });

  app.get("/auth/callback", async (_request, reply) => {
    return reply.type("text/html; charset=utf-8").send(await servePublicFile("auth-callback.html"));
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

  app.post<{
    Params: { jobId: string };
    Headers: { authorization?: string; "x-reson8-report-token"?: string };
  }>("/v1/audits/:jobId/entrust-to-chief-of-staff", async (request, reply) => {
    const jobId = request.params.jobId;
    const reportToken = request.headers["x-reson8-report-token"];
    let ownerId: string | null | undefined;
    let authorizedByKey = false;
    try {
      authorizedByKey = Boolean(reportToken && store.verifyAuditAccessToken)
        && await store.verifyAuditAccessToken!(jobId, reportToken!);
      if (!authorizedByKey) ownerId = await accountOwnerFromAuthorization(request.headers.authorization);
      if (!authorizedByKey && !ownerId) {
        return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
      }
      const status = await store.getAuditStatus(jobId);
      if (status.status !== "completed" || status.full.available !== true) {
        return reply.code(409).send({
          error: "AUDIT_NOT_READY_FOR_HANDOFF",
          message: "The completed Full report is required before this audit can be entrusted.",
        });
      }
      if (!store.getAuditReportPayload) {
        return reply.code(503).send({ error: "AUDIT_REPORT_CONTEXT_UNAVAILABLE", message: "Structured report context is unavailable for handoff." });
      }
      const reportPayload = await store.getAuditReportPayload(jobId, "full", authorizedByKey ? undefined : ownerId!);
      if (!reportPayload || typeof reportPayload !== "object") {
        return reply.code(409).send({ error: "AUDIT_REPORT_NOT_FOUND", message: "The Full report content is not available for handoff." });
      }
      const sanitizedPayload = redactHandoffValue(reportPayload);
      const serializedPayload = JSON.stringify(sanitizedPayload);
      if (Buffer.byteLength(serializedPayload, "utf8") > 24000) {
        return reply.code(413).send({ error: "AUDIT_REPORT_CONTEXT_TOO_LARGE", message: "The structured report context is too large for a secure handoff." });
      }

      const serviceToken = process.env.BLACKBEARD_ABC_AUTOMATION_TOKEN;
      if (!serviceToken) {
        return reply.code(503).send({
          error: "CHIEF_OF_STAFF_HANDOFF_NOT_CONFIGURED",
          message: "The Business Centre handoff credential has not been configured on this service.",
        });
      }
      const baseUrl = process.env.BLACKBEARD_ABC_URL || "https://agentic-business-centre.onrender.com";
      let handoffUrl: URL;
      try {
        const parsedBase = new URL(baseUrl);
        if (parsedBase.protocol !== "https:" || parsedBase.username || parsedBase.password) throw new Error("invalid_handoff_origin");
        handoffUrl = new URL("/api/automation/continuous-mandates/reson8-entrust", parsedBase);
      } catch {
        return reply.code(503).send({ error: "CHIEF_OF_STAFF_HANDOFF_NOT_CONFIGURED", message: "The Business Centre URL is invalid." });
      }

      const payloadRecord = sanitizedPayload as Record<string, unknown>;
      const statusRecord = status as unknown as Record<string, unknown>;
      const identity = (payloadRecord.identity && typeof payloadRecord.identity === "object" ? payloadRecord.identity : {}) as Record<string, unknown>;
      const metadata = (payloadRecord.metadata && typeof payloadRecord.metadata === "object" ? payloadRecord.metadata : {}) as Record<string, unknown>;
      const trackTitle = firstReportString(statusRecord.trackTitle, statusRecord.title, payloadRecord.trackTitle, payloadRecord.title, identity.title, metadata.title);
      const artistName = firstReportString(statusRecord.artistName, statusRecord.artist, payloadRecord.artistName, payloadRecord.artist, identity.artist, metadata.artist);
      const upstream = await fetch(handoffUrl, {
        method: "POST",
        headers: {
          authorization: "Bearer " + serviceToken,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          jobId,
          trackTitle,
          artistName,
          auditStatus: "completed",
          reportPayload: sanitizedPayload,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const responseBody = await upstream.json().catch(() => ({})) as Record<string, unknown>;
      if (!upstream.ok || responseBody.ok === false) {
        request.log.error({ statusCode: upstream.status, jobId }, "Business Centre rejected Reson8 handoff");
        return reply.code(502).send({
          error: "CHIEF_OF_STAFF_HANDOFF_FAILED",
          message: "The Business Centre could not accept this audit handoff. No mandate completion is claimed.",
        });
      }
      return reply.code(201).header("cache-control", "no-store").send({
        status: "entrusted",
        mandateId: responseBody.mandateId,
        mandateStatus: responseBody.status || "active",
        durationHours: responseBody.durationHours || 12,
        source: "Reson8 Audit Engine",
      });
    } catch (error) {
      request.log.error({ err: error, jobId }, "Reson8 Chief of Staff handoff failed");
      return reply.code(500).send({
        error: "CHIEF_OF_STAFF_HANDOFF_FAILED",
        message: "Unable to transfer the completed audit context to the Business Centre.",
      });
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
      if (request.headers.authorization && !ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_INVALID", message: "Please sign in again." });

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
  app.get<{
    Params: { jobId: string };
    Headers: { "x-reson8-report-token"?: string };
  }>("/v1/audits/:jobId", async (request, reply) => {
    const accessToken = request.headers["x-reson8-report-token"];
    if (!accessToken || !store.verifyAuditAccessToken) {
      return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
    }
    try {
      const authorized = await store.verifyAuditAccessToken(request.params.jobId, accessToken);
      if (!authorized) return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
    } catch (error) {
      request.log.error({ err: error }, "audit access token verification failed");
      return reply.code(500).send({ error: "AUDIT_ACCESS_VERIFICATION_FAILED", message: "Unable to verify audit access" });
    }
    try {
      return reply.send(await store.getAuditStatus(request.params.jobId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to read audit status";
      if (message === "Audit job not found") {
        return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message });
      }
      request.log.error({ err: error }, "audit status lookup failed");
      return reply.code(500).send({ error: "AUDIT_STATUS_FAILED", message: "Unable to read audit status" });
    }
  });

  app.get<{
    Params: { jobId: string };
    Headers: { "x-reson8-report-token"?: string; range?: string };
  }>("/v1/audits/:jobId/master", async (request, reply) => {
    const token = request.headers["x-reson8-report-token"];
    if (!token || !store.verifyAuditAccessToken || !store.getMasterAudio) {
      return reply.code(404).send({ error: "MASTER_NOT_FOUND", message: "Uploaded master not found" });
    }
    try {
      if (!await store.verifyAuditAccessToken(request.params.jobId, token)) {
        return reply.code(404).send({ error: "MASTER_NOT_FOUND", message: "Uploaded master not found" });
      }
      const master = await store.getMasterAudio(request.params.jobId);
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
    if (!token || !store.verifyAuditAccessToken || !store.saveListeningReview) {
      return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
    }
    try {
      if (!await store.verifyAuditAccessToken(request.params.jobId, token)) {
        return reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "Audit job not found" });
      }
      const result = await store.saveListeningReview(request.params.jobId, request.body);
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
        return reply.type("application/pdf").header("content-disposition", disposition).send(Buffer.from(pdf));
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
      if (request.headers.authorization && !ownerId) return reply.code(401).send({ error: "ACCOUNT_SESSION_INVALID", message: "Please sign in again." });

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

