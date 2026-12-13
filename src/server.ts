import Fastify from "fastify";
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
  requestEmailLoginCode?(email: string): Promise<void>;
  verifyEmailLoginCode?(email: string, token: string): Promise<{ accessToken: string; refreshToken: string; user: { id: string; email: string | null } }>;
  getAuthenticatedUser?(accessToken: string): Promise<{ id: string; email: string | null } | null>;
  refreshAuthenticatedSession?(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; user: { id: string; email: string | null } } | null>;
  listOwnedAudits?(ownerId: string): Promise<Array<Record<string, unknown>>>;
  isAuditOwnedBy?(jobId: string, ownerId: string): Promise<boolean>;
  claimAudit?(jobId: string, ownerId: string, accessToken: string): Promise<boolean>;
  listOwnedAuditEvents?(jobId: string, ownerId: string): Promise<Array<Record<string, unknown>>>;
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

type Reson8User = { id: string; email: string | null };
type Reson8Session = { accessToken: string; refreshToken: string };
function readReson8Session(request: { headers: { cookie?: string | string[] } }): Reson8Session | null {
  const header = request.headers.cookie;
  if (typeof header !== "string") return null;
  const item = header.split(";").map(value => value.trim()).find(value => value.startsWith("reson8_session="));
  if (!item) return null;
  try {
    const value = JSON.parse(Buffer.from(item.slice("reson8_session=".length), "base64url").toString("utf8")) as Record<string, unknown>;
    return typeof value.accessToken === "string" && typeof value.refreshToken === "string"
      ? { accessToken: value.accessToken, refreshToken: value.refreshToken } : null;
  } catch { return null; }
}
function writeReson8Session(reply: { header(name: string, value: string): unknown }, session: Reson8Session): void {
  const value = Buffer.from(JSON.stringify(session)).toString("base64url");
  reply.header("set-cookie", `reson8_session=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`);
}
function clearReson8Session(reply: { header(name: string, value: string): unknown }): void {
  reply.header("set-cookie", "reson8_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
}
async function requestUser(store: AuditStore, request: { headers: { cookie?: string | string[] } }, reply: { header(name: string, value: string): unknown }): Promise<Reson8User | null> {
  const session = readReson8Session(request);
  if (!session || !store.getAuthenticatedUser) return null;
  const user = await store.getAuthenticatedUser(session.accessToken);
  if (user) return user;
  if (!store.refreshAuthenticatedSession) { clearReson8Session(reply); return null; }
  const refreshed = await store.refreshAuthenticatedSession(session.refreshToken);
  if (!refreshed) { clearReson8Session(reply); return null; }
  writeReson8Session(reply, refreshed);
  return refreshed.user;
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


  const policyPages = ["privacy", "terms", "security", "data-retention", "cookies", "acceptable-use"] as const;
  for (const page of policyPages) {
    app.get(`/${page}`, async (_request, reply) => {
      return reply.type("text/html; charset=utf-8").send(await servePublicFile(`${page}.html`));
    });
  }

  app.get("/styles.css", async (_request, reply) => {
    return reply.type("text/css; charset=utf-8").send(await servePublicFile("styles.css"));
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

  app.post<{ Body: { email?: string } }>("/v1/auth/request-code", async (request, reply) => {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return reply.code(400).send({ error: "INVALID_EMAIL", message: "Enter a valid email address." });
    if (!allowPublicRequest("auth:" + request.ip)) return reply.code(429).send({ error: "AUTH_RATE_LIMITED", message: "Too many sign-in attempts. Try again later." });
    if (!store.requestEmailLoginCode) return reply.code(503).send({ error: "AUTH_UNAVAILABLE", message: "Account sign-in is not configured." });
    try {
      await store.requestEmailLoginCode(email);
      return reply.header("cache-control", "no-store").send({ message: "If this address can receive a sign-in code, one has been sent." });
    } catch (error) {
      request.log.error({ err: error }, "email sign-in code request failed");
      return reply.code(503).send({ error: "AUTH_EMAIL_UNAVAILABLE", message: "Email sign-in is temporarily unavailable. Check the account email provider configuration." });
    }
  });
  app.post<{ Body: { email?: string; token?: string } }>("/v1/auth/verify-code", async (request, reply) => {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const token = typeof request.body?.token === "string" ? request.body.token.trim() : "";
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || !/^\\d{6,8}$/.test(token)) {
      return reply.code(400).send({ error: "INVALID_SIGN_IN_CODE", message: "Enter the email address and the verification code." });
    }
    if (!store.verifyEmailLoginCode) return reply.code(503).send({ error: "AUTH_UNAVAILABLE", message: "Account sign-in is not configured." });
    try {
      const session = await store.verifyEmailLoginCode(email, token);
      writeReson8Session(reply, session);
      return reply.header("cache-control", "no-store").send({ user: session.user });
    } catch {
      return reply.code(401).send({ error: "INVALID_SIGN_IN_CODE", message: "The sign-in code is invalid or expired." });
    }
  });
  app.get("/v1/auth/session", async (request, reply) => {
    const user = await requestUser(store, request, reply);
    if (!user) return reply.code(401).header("cache-control", "no-store").send({ error: "NOT_SIGNED_IN" });
    return reply.header("cache-control", "no-store").send({ user });
  });
  app.post("/v1/auth/signout", async (_request, reply) => {
    clearReson8Session(reply);
    return reply.header("cache-control", "no-store").send({ status: "signed_out" });
  });
  app.get("/v1/audits/history", async (request, reply) => {
    const user = await requestUser(store, request, reply);
    if (!user) return reply.code(401).send({ error: "NOT_SIGNED_IN" });
    if (!store.listOwnedAudits) return reply.code(503).send({ error: "AUDIT_LIBRARY_UNAVAILABLE" });
    try { return reply.header("cache-control", "no-store").send({ audits: await store.listOwnedAudits(user.id) }); }
    catch (error) { request.log.error({ err: error }, "private audit library lookup failed"); return reply.code(500).send({ error: "AUDIT_LIBRARY_FAILED" }); }
  });
  app.get<{ Params: { jobId: string } }>("/v1/audits/:jobId/history", async (request, reply) => {
    const user = await requestUser(store, request, reply);
    if (!user) return reply.code(401).send({ error: "NOT_SIGNED_IN" });
    if (!store.listOwnedAuditEvents) return reply.code(503).send({ error: "AUDIT_HISTORY_UNAVAILABLE" });
    try { return reply.header("cache-control", "no-store").send({ events: await store.listOwnedAuditEvents(request.params.jobId, user.id) }); }
    catch { return reply.code(404).send({ error: "AUDIT_NOT_FOUND" }); }
  });
  app.post<{ Params: { jobId: string }; Body: { accessToken?: string }; Headers: { "x-reson8-report-token"?: string } }>("/v1/audits/:jobId/claim", async (request, reply) => {
    const user = await requestUser(store, request, reply);
    if (!user) return reply.code(401).send({ error: "NOT_SIGNED_IN" });
    const accessToken = request.headers["x-reson8-report-token"] ?? request.body?.accessToken;
    if (!accessToken || !store.claimAudit) return reply.code(404).send({ error: "AUDIT_NOT_FOUND" });
    try {
      const claimed = await store.claimAudit(request.params.jobId, user.id, accessToken);
      return claimed ? reply.send({ status: "claimed" }) : reply.code(404).send({ error: "AUDIT_NOT_FOUND", message: "The key is invalid or this audit belongs to another account." });
    } catch { return reply.code(404).send({ error: "AUDIT_NOT_FOUND" }); }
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

      const user = await requestUser(store, request, reply);\n      const ownerId = user?.id ?? null;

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
      if (/Listening review can be saved after the audit has completed|uploaded master|DSP-link-only|timestamp|decision|category|at most 100|characters|duration|At least one/i.test(message)) {
        return reply.code(400).send({ error: "LISTENING_REVIEW_INVALID", message });
      }
      request.log.error({ err: error }, "human listening review save failed");
      return reply.code(500).send({ error: "LISTENING_REVIEW_FAILED", message: "Unable to save the review and regenerate reports" });
    }
  });

  app.get<{
    Params: { jobId: string; tier: "sample" | "full" };
    Headers: { "x-reson8-operator-key"?: string; "x-reson8-report-token"?: string };
  }>("/v1/audits/:jobId/reports/:tier", async (request, reply) => {
    const tier = request.params.tier;
    if (tier !== "sample" && tier !== "full") return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });

    const reportToken = request.headers["x-reson8-report-token"];
    if (!store.verifyAuditAccessToken) {
      return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
    }
    try {
      const diagnostic = store.diagnoseAuditReportAccess
        ? await store.diagnoseAuditReportAccess(request.params.jobId, tier, reportToken)
        : null;
      const authorized = Boolean(reportToken) && await store.verifyAuditAccessToken(request.params.jobId, reportToken!);
      if (!authorized) {
        const normalized = diagnostic?.normalized;
        request.log.warn({
          event: "report_access_denied",
          auditId: request.params.jobId,
          reason: diagnostic?.reason ?? (!reportToken ? "token_missing" : "token_hash_mismatch"),
          requestId: request.id,
          suppliedKeyLength: normalized?.suppliedLength ?? reportToken?.length ?? 0,
          whitespaceRemoved: normalized?.whitespaceRemoved ?? 0,
          nonHexCharactersRemoved: normalized?.nonHexRemoved ?? 0,
          hashAlgorithm: "sha256",
          secretOrPepperConfigured: Boolean(process.env.REPORT_ACCESS_TOKEN_SECRET || process.env.REPORT_TOKEN_SECRET || process.env.REPORT_ACCESS_PEPPER || process.env.REPORT_TOKEN_PEPPER),
        }, "report access denied");
        return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
      }
      if (diagnostic?.reason) {
        request.log.warn({
          event: "report_access_denied",
          auditId: request.params.jobId,
          reason: diagnostic.reason,
          requestId: request.id,
          suppliedKeyLength: diagnostic.normalized?.suppliedLength ?? reportToken!.length,
          whitespaceRemoved: diagnostic.normalized?.whitespaceRemoved ?? 0,
          nonHexCharactersRemoved: diagnostic.normalized?.nonHexRemoved ?? 0,
          hashAlgorithm: "sha256",
          secretOrPepperConfigured: Boolean(process.env.REPORT_ACCESS_TOKEN_SECRET || process.env.REPORT_TOKEN_SECRET || process.env.REPORT_ACCESS_PEPPER || process.env.REPORT_TOKEN_PEPPER),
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
        report = await store.getAuditReport(request.params.jobId, tier);
      } catch (error) {
        if (!store.getAuditReportPayload) throw error;
        const payload = await store.getAuditReportPayload(request.params.jobId, tier);
        if (payload === null || payload === undefined) throw error;
        return await sendPdf(payload);
      }
      return await sendPdf(report.bytes, report.filename);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to retrieve report";
      if (message === "Audit job not found" || message === "Report not found") return reply.code(404).send({ error: "REPORT_NOT_FOUND", message: "Report not found" });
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

      const user = await requestUser(store, request, reply);\n      const ownerId = user?.id ?? null;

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
        status: "queued",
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

      request.log.error({ err: error }, "audit job creation failed");
      return reply.code(500).send({
        error: "AUDIT_JOB_CREATION_FAILED",
        message: "Unable to create audit job",
      });
    }
  });

  return app;
}

