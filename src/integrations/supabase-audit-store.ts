import { randomUUID, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CreateAuditJobDependencies } from "../jobs/create-audit-job.js";
import type { AuditFailureCode, AuditJobRecord } from "../jobs/process-audit-job.js";
import type { AuditRecognition } from "../providers/audd/normalize.js";
import { type CatalogMetadata } from "../providers/dsp/catalog.js";
import type { IsrcProviderOutcome } from "../providers/dsp/isrc-catalog.js";
import { normalizeDspTrackLinks } from "../providers/dsp/intake.js";
import { getAuditProgress, getAuditProgressStep, type AuditProgressSnapshot } from "../jobs/audit-progress.js";
import { metadataEvidenceStatus, metadataFieldStatuses, type MetadataReconciliation } from "../metadata/ReconciliationEngine.js";
import { SONIC_DNA_ANALYSIS_VERSION, type SonicDnaFeatures } from "../audio/sonic-dna.js";
import { parseHumanKeyReview, type HumanKeyReview } from "../audio/tonal-resolution.js";
import { AUDIO_DECODER_VERSION } from "../audio/decoder.js";
import type { ExternalResearchResult } from "../providers/research/web-research.js";
import { DEFAULT_GROQ_MODEL, GROQ_PROMPT_VERSION, type ArAssessment, type ProviderAttemptDiagnostic } from "../providers/groq/client.js";
import type { AuditReportInput, AuditReportTier } from "../reports/generate-audit-report.js";
import { buildStoredAuditReportInput, compactStoredReportReplayInput } from "../reports/report-input-from-storage.js";
import { ensurePdfReport, isPdf, REPORT_RENDERER_VERSION } from "../reports/pdf-output.js";
import { sha256 } from "../jobs/content-hash.js";
import { hashReportAccessKey, normalizeReportAccessKey } from "../jobs/report-access-token.js";
import { withAbortTimeout } from "../jobs/with-abort-timeout.js";
import { persistUploadedReport } from "../jobs/report-persistence.js";
import { validateHumanListeningReview } from "../reports/human-listening-review.js";
import { buildListeningCalibrationProfile, type ListeningCalibrationProfile } from "../learning/listening-calibration.js";

export const DEFAULT_STUCK_JOB_TIMEOUT_MS = 10 * 60_000;
export function configuredStuckJobTimeoutMs(env: Record<string, string | undefined> = process.env): number {
  const configured = Number(env.AUDIT_STUCK_JOB_TIMEOUT_MS);
  return Number.isFinite(configured) && configured >= 60_000 ? Math.floor(configured) : DEFAULT_STUCK_JOB_TIMEOUT_MS;
}

const REPORT_RECONCILIATION_TIMEOUT_MS = 2_000;
const REPORT_CLEANUP_TIMEOUT_MS = 2_000;

/** A section result is reusable across providers only while its contract version is identical.
 * The originating provider/model remain in the audit event for provenance, but do not
 * determine whether another configured provider can continue the same assessment.
 */
export function isReusableAssessmentSectionCheckpoint(
  payload: unknown,
  group: string,
  promptVersion = GROQ_PROMPT_VERSION,
): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const checkpoint = payload as Record<string, unknown>;
  return checkpoint.group === group
    && checkpoint.promptVersion === promptVersion
    && checkpoint.result !== undefined
    && checkpoint.result !== null;
}

export interface SupabaseAuditStore {
  admin: SupabaseClient;
  checkDatabaseReadiness(): Promise<void>;
  createJobDependencies(): CreateAuditJobDependencies;
  claimNextQueuedJob(): Promise<AuditJobRecord | null>;
  failExpiredProcessingJobs(): Promise<number>;
  renewLease(jobId: string, claimToken: string, signal?: AbortSignal): Promise<void>;
  markProcessing(jobId: string, claimToken: string, signal?: AbortSignal): Promise<void>;
  downloadMaster(path: string, signal?: AbortSignal): Promise<Uint8Array>;
  getMasterAudio(jobId: string): Promise<{ bytes: Uint8Array; mimeType: string; filename: string } | null>;
  getHumanKeyReview(jobId: string): Promise<HumanKeyReview | null>;
  saveListeningReview(jobId: string, review: unknown): Promise<{ revision: number; sampleVersion: number; fullVersion: number }>;
  loadListeningCalibrationProfile?(): Promise<ListeningCalibrationProfile>;
  saveRecognition(jobId: string, claimToken: string, recognition: AuditRecognition, signal?: AbortSignal): Promise<void>;
  saveEvidence(jobId: string, claimToken: string, recognition: AuditRecognition, reconciliation: MetadataReconciliation, metadata?: CatalogMetadata, signal?: AbortSignal, metadataSources?: readonly CatalogMetadata[]): Promise<void>;
  saveCatalogMetadata(jobId: string, claimToken: string, metadata: CatalogMetadata, signal?: AbortSignal): Promise<void>;
  saveCatalogFailure(
    jobId: string,
    claimToken: string,
    link: { platform: string; catalogId: string; canonicalUrl: string },
    error: string,
    signal?: AbortSignal,
  ): Promise<void>;
  saveIsrcLookupOutcome(jobId: string, claimToken: string, isrc: string, outcome: IsrcProviderOutcome, signal?: AbortSignal): Promise<void>;
  saveSonicDna(jobId: string, claimToken: string, dna: SonicDnaFeatures, signal?: AbortSignal): Promise<void>;
  saveAssessment(jobId: string, claimToken: string, assessment: ArAssessment, signal?: AbortSignal): Promise<void>;
  loadAssessmentSectionGroup(jobId: string, group: string, provider: "groq" | "gemini" | "ollama", model: string): Promise<unknown | null>;
  loadExternalResearchMemory(artist: string, title: string | null): Promise<ExternalResearchResult | null>;
  saveExternalResearchMemory(jobId: string, claimToken: string, artist: string, title: string | null, research: ExternalResearchResult, signal?: AbortSignal): Promise<void>;
  saveAssessmentSectionGroup(jobId: string, claimToken: string, group: string, result: unknown, provider: "groq" | "gemini" | "ollama", model: string, signal?: AbortSignal): Promise<void>;
  saveReport(jobId: string, claimToken: string, tier: AuditReportTier, pdf: Uint8Array, reportInput?: AuditReportInput, signal?: AbortSignal): Promise<void>;
  markCompleted(jobId: string, claimToken: string, signal?: AbortSignal): Promise<void>;
  markFailed(jobId: string, claimToken: string, message: string, signal?: AbortSignal, errorCode?: AuditFailureCode): Promise<void>;
  recordProviderAttempt(jobId: string, attempt: ProviderAttemptDiagnostic): Promise<void>;
  claimAuditForOwner(jobId: string, token: string, ownerId: string): Promise<boolean>;
  listAccountAudits(ownerId: string): Promise<Array<{ jobId: string; status: string; sourceType: string | null; filename: string | null; submittedAt: string; lastActivityAt: string; completedAt: string | null; sample: { available: boolean; version?: number }; full: { available: boolean; version?: number }; displayName: string | null; artistName: string | null }>>;
  getAuditStatus(jobId: string): Promise<{
    jobId: string;
    status: "queued" | "processing" | "completed" | "failed";
    currentStepIndex: number;
    progress: AuditProgressSnapshot;
    errorMessage?: string | null;
    errorCode?: string | null;
    sample: { available: boolean; version?: number };
    full: { available: boolean; version?: number };
    catalogUrlsSubmitted?: string[];
    catalogSources?: Array<{ platform: string; canonicalUrl: string; status: string; reason: string }>;
    assessmentDiagnostics: {
      providerAttempts: unknown[];
      completedSections: Array<{ group: string; provider: string; model: string; createdAt: string }>;
    };
  }>;
  getAuditReport(jobId: string, tier: "sample" | "full", ownerId?: string): Promise<{
    bytes: Uint8Array;
    contentType: string;
    filename: string;
  }>;
  getAuditReportPayload(jobId: string, tier: "sample" | "full", ownerId?: string): Promise<unknown | null>;
  verifyAuditAccessToken(jobId: string, token: string): Promise<boolean>;
  diagnoseAuditReportAccess(jobId: string, tier: "sample" | "full", token: string | undefined): Promise<{ reason: string | null; normalized: { suppliedLength: number; whitespaceRemoved: number; nonHexRemoved: number } | null }>;
}

export function mergeDuplicateSourceContext(input: {
  sourceType: string;
  catalogUrl: string | null;
  catalogMetadata: Record<string, unknown>;
  requestedLinks: string[];
}): {
  sourceType: string;
  catalogUrl: string | null;
  catalogMetadata: Record<string, unknown>;
  changed: boolean;
} {
  const storedLinks = Array.isArray(input.catalogMetadata.submittedLinks)
    ? input.catalogMetadata.submittedLinks.filter((value): value is string => typeof value === "string")
    : input.catalogUrl ? [input.catalogUrl] : [];
  const mergedLinks = [...new Set([...storedLinks, ...input.requestedLinks])];
  const storedSet = new Set(storedLinks);
  const mergedSet = new Set(mergedLinks);
  const sameLinks = storedSet.size === mergedSet.size && [...storedSet].every((link) => mergedSet.has(link));
  const sourceType = mergedLinks.length
    ? input.sourceType === "dsp_link" ? "dsp_link" : "combined"
    : input.sourceType;
  const changed = sourceType !== input.sourceType || !sameLinks;
  return {
    sourceType,
    catalogUrl: mergedLinks[0] ?? input.catalogUrl,
    catalogMetadata: mergedLinks.length
      ? { ...input.catalogMetadata, submittedLinks: mergedLinks }
      : input.catalogMetadata,
    changed,
  };
}

export function createSupabaseAuditStore(
  url = process.env.SUPABASE_URL,
  secretKey = process.env.SUPABASE_SECRET_KEY,
): SupabaseAuditStore {
  if (!url) throw new Error("SUPABASE_URL is required");
  if (!secretKey) throw new Error("SUPABASE_SECRET_KEY is required");

  const admin = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });


  const fencedStep = async (jobId: string, claimToken: string, operation: string, payload: Record<string, unknown> = {}, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    const sonicDnaPersistence = operation === "sonic_dna";
    const startedAt = Date.now();
    const payloadBytes = sonicDnaPersistence ? Buffer.byteLength(JSON.stringify(payload), "utf8") : undefined;
    if (sonicDnaPersistence) {
      console.info(JSON.stringify({ worker: "audit", jobId, event: "sonic_dna_persist_started", operation, payloadBytes }));
    }
    try {
      let request = admin.rpc("persist_fenced_audit_step", {
        p_job_id: jobId, p_claim_token: claimToken, p_operation: operation, p_payload: payload,
      });
      if (signal) request = request.abortSignal(signal);
      const { data, error } = await request;
      if (error) {
        if (error.message.includes("AUDIT_LEASE_LOST") || error.code === "P0001") {
          throw new Error("AUDIT_LEASE_LOST");
        }
        const persistenceError = new Error(`Unable to persist fenced ${operation}: ${error.message}`);
        if (sonicDnaPersistence) {
          console.error(JSON.stringify({
            worker: "audit", jobId, event: "sonic_dna_persist_failed", operation,
            durationMs: Date.now() - startedAt, payloadBytes, errorCode: error.code ?? null,
            httpStatus: (error as { status?: number }).status ?? null,
          }));
        }
        throw persistenceError;
      }
      if (sonicDnaPersistence) {
        console.info(JSON.stringify({
          worker: "audit", jobId, event: "sonic_dna_persist_completed", operation,
          durationMs: Date.now() - startedAt, payloadBytes,
        }));
      }
      return data as Record<string, unknown> | null;
    } catch (error) {
      if (sonicDnaPersistence && !(error instanceof Error && error.message.startsWith("Unable to persist fenced"))) {
        console.error(JSON.stringify({
          worker: "audit", jobId, event: "sonic_dna_persist_failed", operation,
          durationMs: Date.now() - startedAt, payloadBytes,
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorCode: error instanceof Error ? error.message : "UNKNOWN",
        }));
      }
      throw error;
    }
  };
  const recordSubmittedCatalogLinks = async (jobId: string, links: string[]) => {
    if (!links.length) return;
    const { error } = await admin.from("audit_events").insert({
      audit_job_id: jobId,
      event_type: "catalog_links_submitted",
      status: "submitted",
      payload: { submittedLinks: links },
    });
    if (error) {
      await admin.from("audit_jobs").delete().eq("id", jobId);
      throw new Error(`Unable to persist submitted DSP links: ${error.message}`);
    }
  };
  const readAuditReportPayload = async (jobId: string, ownerId?: string): Promise<unknown | null> => {
    if (ownerId) {
      const { data: job, error: jobError } = await admin.from("audit_jobs")
        .select("id,owner_id").eq("id", jobId).maybeSingle();
      if (jobError) throw new Error("Unable to verify audit report ownership");
      if (!job || job.owner_id !== ownerId) throw new Error("Audit job not found");
    }
    const { data: events, error: eventsError } = await admin.from("audit_events")
      .select("event_type,status,payload,created_at")
      .eq("audit_job_id", jobId)
      .in("event_type", ["report_generated", "evidence_reconciliation", "recognition", "catalog_links_submitted", "catalog_ingestion", "playlist_discovery", "human_listening_review", "human_key_review"])
      .order("created_at", { ascending: true });
    if (eventsError) throw new Error(`Unable to read audit report payload: ${eventsError.message}`);
    for (const event of [...(events ?? [])].reverse()) {
      const payload = event.payload as Record<string, unknown> | null;
      if (payload && payload.reportInput) {
        let reportInput = payload.reportInput as Record<string, unknown>;
        const snapshotGeneratedAt = Math.max(
          Date.parse(String(event.created_at ?? "")) || 0,
          Date.parse(String(reportInput.generatedAt ?? "")) || 0,
        );
        const reviewEvent = [...(events ?? [])].reverse().find((item) =>
          item.event_type === "human_listening_review" &&
          Number.isFinite(Date.parse(String(item.created_at ?? ""))) &&
          Date.parse(String(item.created_at)) > snapshotGeneratedAt
        );
        const reviewPayload = reviewEvent?.payload as Record<string, unknown> | null;
        const review = reviewPayload?.review;
        if (review && typeof review === "object" && !Array.isArray(review)) {
          const evidence = reportInput.evidence && typeof reportInput.evidence === "object" && !Array.isArray(reportInput.evidence)
            ? reportInput.evidence as Record<string, unknown> : {};
          reportInput = {
            ...reportInput,
            evidence: {
              ...evidence,
              humanListeningReview: {
                ...(review as Record<string, unknown>),
                revision: reviewPayload?.revision ?? null,
                submittedAt: reviewPayload?.submittedAt ?? null,
              },
            },
          };
        }
        // Operator key decisions are append-only evidence. Replay the latest
        // approved key into regenerated PDFs; otherwise a stale report payload
        // would silently ignore a later human key correction.
        const keyReviewEvent = [...(events ?? [])].reverse().find((item) =>
          item.event_type === "human_key_review" &&
          Number.isFinite(Date.parse(String(item.created_at ?? ""))) &&
          Date.parse(String(item.created_at)) > snapshotGeneratedAt
        );
        const humanKeyReview = parseHumanKeyReview(keyReviewEvent?.payload);
        if (humanKeyReview) {
          const sonic = reportInput.sonicDna && typeof reportInput.sonicDna === "object" && !Array.isArray(reportInput.sonicDna)
            ? reportInput.sonicDna as Record<string, unknown> : {};
          const harmonic = sonic.harmonicFeatures && typeof sonic.harmonicFeatures === "object" && !Array.isArray(sonic.harmonicFeatures)
            ? sonic.harmonicFeatures as Record<string, unknown> : {};
          const previousTonal = reportInput.tonalResolution && typeof reportInput.tonalResolution === "object" && !Array.isArray(reportInput.tonalResolution)
            ? reportInput.tonalResolution as Record<string, unknown>
            : sonic.tonalResolution && typeof sonic.tonalResolution === "object" && !Array.isArray(sonic.tonalResolution)
              ? sonic.tonalResolution as Record<string, unknown>
              : harmonic.tonalResolution && typeof harmonic.tonalResolution === "object" && !Array.isArray(harmonic.tonalResolution)
                ? harmonic.tonalResolution as Record<string, unknown> : {};
          const tonalResolution = {
            ...previousTonal, tonic: humanKeyReview.tonic, mode: humanKeyReview.mode,
            status: "CONFIRMED", humanReview: humanKeyReview,
          };
          reportInput = {
            ...reportInput,
            tonalResolution,
            sonicDna: {
              ...sonic,
              tonalResolution,
              harmonicFeatures: { ...harmonic, tonalResolution },
            },
          };
        }
        return reportInput;
      }
    }
    const sampleReportExists=(events??[]).some((event)=>{
      const payload=event.payload as Record<string,unknown>|null;
      return event.event_type==="report_generated"&&payload?.tier==="sample";
    });
    if(!sampleReportExists)return null;
    const [jobResult,dnaResult,assessmentResult]=await Promise.all([
      admin.from("audit_jobs").select("*").eq("id",jobId).maybeSingle(),
      admin.from("sonic_dna").select("*").eq("audit_job_id",jobId).maybeSingle(),
      admin.from("audit_assessments").select("assessment").eq("audit_job_id",jobId).maybeSingle(),
    ]);
    if(jobResult.error)throw new Error(`Unable to rebuild report input from audit job: ${jobResult.error.message}`);
    if(dnaResult.error)throw new Error(`Unable to rebuild report input from Sonic DNA: ${dnaResult.error.message}`);
    if(assessmentResult.error)throw new Error(`Unable to rebuild report input from A&R assessment: ${assessmentResult.error.message}`);
    return buildStoredAuditReportInput({
      job:jobResult.data as Record<string,unknown>|null,
      sonicDna:dnaResult.data as Record<string,unknown>|null,
      assessment:assessmentResult.data as Record<string,unknown>|null,
      events:(events??[]) as Array<Record<string,unknown>>,
    });
  };


  return {
    admin,
    async checkDatabaseReadiness() {
      const { error } = await admin.from("audit_jobs").select("id").limit(1)
        .abortSignal(AbortSignal.timeout(5_000));
      if (error) throw new Error("Supabase database readiness check failed");
    },
    createJobDependencies() {
      return {
        createJob: async (input) => {
          const { data, error } = await admin.from("audit_jobs").insert({
            owner_id: input.ownerId, status: "queued", original_filename: input.filename,
            mime_type: input.mimeType, size_bytes: input.sizeBytes, sha256: input.sha256,
            source_type: input.sourceType, catalog_url: input.catalogUrl,
            catalog_metadata: input.catalogUrls?.length ? { submittedLinks: input.catalogUrls } : {},
            report_access_token_hash: input.reportAccessTokenHash,
          }).select("id").single();

          if (error?.code === "23505" && input.ownerId) {
            const { data: existing, error: lookupError } = await admin.from("audit_jobs")
              .select("id,status,source_type,catalog_url,catalog_metadata,source_audio_path")
              .eq("owner_id", input.ownerId)
              .eq("sha256", input.sha256)
              .maybeSingle();
            if (lookupError || !existing) {
              throw new Error("Unable to resolve an existing audit for this master");
            }
            const existingMetadata = existing.catalog_metadata && typeof existing.catalog_metadata === "object"
              ? existing.catalog_metadata as Record<string, unknown> : {};
            const requestedLinks = input.catalogUrls?.length ? input.catalogUrls : input.catalogUrl ? [input.catalogUrl] : [];
            if (existing.source_type === "dsp_link") throw new Error("AUDIT_DUPLICATE_SOURCE_CONFLICT");
            const mergedSource = mergeDuplicateSourceContext({
              sourceType: String(existing.source_type ?? "master"),
              catalogUrl: typeof existing.catalog_url === "string" ? existing.catalog_url : null,
              catalogMetadata: existingMetadata,
              requestedLinks,
            });

            let existingStatus = String(existing.status);
            if (mergedSource.changed) {
              // Mark the row combined before writing its DSP context. The claim
              // RPC deliberately holds combined jobs until both inputs exist.
              const { error: sourceTypeError } = await admin.from("audit_jobs")
                .update({ source_type: mergedSource.sourceType })
                .eq("id", existing.id);
              if (sourceTypeError) throw new Error("Unable to update the existing audit source type");
              const { error: sourceContextError } = await admin.from("audit_jobs")
                .update({
                  catalog_url: mergedSource.catalogUrl,
                  catalog_metadata: {
                    ...mergedSource.catalogMetadata,
                    sourceContextUpdatedAt: new Date().toISOString(),
                  },
                })
                .eq("id", existing.id);
              if (sourceContextError) throw new Error("Unable to attach DSP links to the existing master audit");
              const { error: sourceEventError } = await admin.from("audit_events").insert({
                audit_job_id: existing.id,
                event_type: "catalog_links_submitted",
                status: "submitted",
                message: "Additional DSP links were attached to this existing master audit.",
                payload: { submittedLinks: requestedLinks, mergedLinks: mergedSource.catalogMetadata.submittedLinks ?? [] },
              });
              if (sourceEventError) {
                // The authoritative worker input is catalog_metadata; the event
                // is supplementary history and must not strand a valid intake.
                console.warn(JSON.stringify({
                  event: "catalog_links_event_write_failed",
                  jobId: existing.id,
                  errorCode: sourceEventError.code ?? null,
                }));
              }

              // A completed/failed audit can be safely queued again with the
              // expanded source context. An in-flight worker will detect the
              // post-claim source event at finalization and queue a second pass.
              if (existingStatus === "completed") {
                const { error: retryEventError } = await admin.from("audit_events").insert({
                  audit_job_id: existing.id,
                  event_type: "audit_retry_requested",
                  status: "queued",
                  message: "Additional DSP links expanded a completed master audit; a fresh source-context pass was requested.",
                  payload: { reason: "source_context_expanded" },
                });
                if (retryEventError) throw new Error("Unable to record the expanded master audit retry");
                const { data: queued, error: queueError } = await admin.from("audit_jobs")
                  .update({
                    status: "queued", completed_at: null, started_at: null,
                    lease_expires_at: null, claim_token: null, worker_id: null,
                    error_code: null, error_message: null,
                  })
                  .eq("id", existing.id).eq("status", "completed").select("id").maybeSingle();
                if (queueError) throw new Error("Unable to queue the expanded audit source context");
                if (queued) existingStatus = "queued";
                else {
                  const { data: current, error: currentError } = await admin.from("audit_jobs")
                    .select("status").eq("id", existing.id).maybeSingle();
                  if (currentError || !current) throw new Error("Unable to confirm the updated audit status");
                  existingStatus = String(current.status);
                }
              } else if (existingStatus === "failed") {
                // The normal failed-job retry block below will clear its failure state.
              } else {
                const { data: current, error: currentError } = await admin.from("audit_jobs")
                  .select("status").eq("id", existing.id).maybeSingle();
                if (currentError || !current) throw new Error("Unable to confirm the updated audit status");
                existingStatus = String(current.status);
                if (existingStatus === "completed") {
                  const { error: retryEventError } = await admin.from("audit_events").insert({
                    audit_job_id: existing.id,
                    event_type: "audit_retry_requested",
                    status: "queued",
                    message: "DSP links were added while the master audit was processing; a fresh source-context pass was requested.",
                    payload: { reason: "source_context_expanded" },
                  });
                  if (retryEventError) throw new Error("Unable to record the expanded master audit retry");
                  const { error: requeueError } = await admin.from("audit_jobs")
                    .update({
                      status: "queued", completed_at: null, started_at: null,
                      lease_expires_at: null, claim_token: null, worker_id: null,
                      error_code: null, error_message: null,
                    })
                    .eq("id", existing.id).eq("status", "completed");
                  if (requeueError) throw new Error("Unable to queue the expanded audit source context");
                  existingStatus = "queued";
                }
              }
            }
            if (existingStatus === "failed") {
              const { error: retryEventError } = await admin.from("audit_events").insert({
                audit_job_id: existing.id,
                event_type: "audit_retry_requested",
                status: "queued",
                message: "A new submission requested a retry of this previously failed master audit.",
                payload: { reason: "duplicate_master_resubmission" },
              });
              if (retryEventError) throw new Error("Unable to record audit retry request");

              const { data: retried, error: retryError } = await admin.from("audit_jobs")
                .update({
                  status: "queued",
                  error_code: null,
                  error_message: null,
                  completed_at: null,
                  started_at: null,
                  lease_expires_at: null,
                  claim_token: null,
                  worker_id: null,
                })
                .eq("id", existing.id)
                .eq("status", "failed")
                .select("id")
                .maybeSingle();
              if (retryError) throw new Error("Unable to queue the failed audit for retry");
              if (retried) existingStatus = "queued";
              else {
                const { data: current, error: currentError } = await admin.from("audit_jobs")
                  .select("status").eq("id", existing.id).maybeSingle();
                if (currentError || !current) throw new Error("Unable to confirm the existing audit status");
                existingStatus = String(current.status);
              }
            }

            const normalizedStatus = existingStatus === "processing" || existingStatus === "completed"
              ? existingStatus : "queued";
            return {
              jobId: existing.id as string,
              reusedExisting: true,
              status: normalizedStatus,
              sourceAudioPath: typeof existing.source_audio_path === "string" ? existing.source_audio_path : null,
            };
          }

          if (error || !data) throw new Error(`Unable to create audit job: ${error?.message ?? "unknown error"}`);
          if (input.catalogUrls?.length) await recordSubmittedCatalogLinks(data.id as string, input.catalogUrls);
          return data.id as string;
        },
        refreshAccessToken: async (jobId, reportAccessTokenHash) => {
          const { error } = await admin.from("audit_jobs")
            .update({ report_access_token_hash: reportAccessTokenHash })
            .eq("id", jobId);
          if (error) throw new Error("Unable to refresh existing audit access");
        },
        createCatalogJob: async (input) => {
          const submittedLinks = input.catalogUrls ?? [input.catalogUrl];
          const { data, error } = await admin.from("audit_jobs").insert({
            owner_id: input.ownerId, status: "queued", source_type: "dsp_link",
            catalog_url: input.catalogUrl,
            catalog_metadata: { submittedLinks },
            sha256: input.sha256, report_access_token_hash: input.reportAccessTokenHash,
          }).select("id").single();

          if (error?.code === "23505" && input.ownerId) {
            const { data: existing, error: lookupError } = await admin.from("audit_jobs")
              .select("id,status,source_type,catalog_url,catalog_metadata")
              .eq("owner_id", input.ownerId).eq("sha256", input.sha256).maybeSingle();
            if (lookupError || !existing || existing.source_type !== "dsp_link") {
              throw new Error("Unable to resolve an existing DSP-link audit");
            }
            const existingMetadata = existing.catalog_metadata && typeof existing.catalog_metadata === "object"
              ? existing.catalog_metadata as Record<string, unknown> : {};
            const mergedSource = mergeDuplicateSourceContext({
              sourceType: "dsp_link",
              catalogUrl: typeof existing.catalog_url === "string" ? existing.catalog_url : null,
              catalogMetadata: existingMetadata,
              requestedLinks: submittedLinks,
            });
            let existingStatus = String(existing.status);
            if (mergedSource.changed) {
              const { error: sourceContextError } = await admin.from("audit_jobs")
                .update({
                  catalog_url: mergedSource.catalogUrl,
                  catalog_metadata: {
                    ...mergedSource.catalogMetadata,
                    sourceContextUpdatedAt: new Date().toISOString(),
                  },
                }).eq("id", existing.id);
              if (sourceContextError) throw new Error("Unable to attach DSP links to the existing catalog audit");
              const { error: sourceEventError } = await admin.from("audit_events").insert({
                audit_job_id: existing.id,
                event_type: "catalog_links_submitted",
                status: "submitted",
                message: "Additional DSP links were attached to this existing catalog audit.",
                payload: { submittedLinks, mergedLinks: mergedSource.catalogMetadata.submittedLinks ?? [] },
              });
              if (sourceEventError) {
                console.warn(JSON.stringify({
                  event: "catalog_links_event_write_failed",
                  jobId: existing.id,
                  errorCode: sourceEventError.code ?? null,
                }));
              }
              if (existingStatus === "completed") {
                const { error: retryEventError } = await admin.from("audit_events").insert({
                  audit_job_id: existing.id,
                  event_type: "audit_retry_requested",
                  status: "queued",
                  message: "Additional DSP links expanded a completed catalog audit; a fresh source-context pass was requested.",
                  payload: { reason: "source_context_expanded" },
                });
                if (retryEventError) throw new Error("Unable to record the expanded DSP audit retry");
                const { data: queued, error: queueError } = await admin.from("audit_jobs")
                  .update({
                    status: "queued", completed_at: null, started_at: null,
                    lease_expires_at: null, claim_token: null, worker_id: null,
                    error_code: null, error_message: null,
                  })
                  .eq("id", existing.id).eq("status", "completed").select("id").maybeSingle();
                if (queueError) throw new Error("Unable to queue the expanded DSP audit");
                if (queued) existingStatus = "queued";
                else {
                  const { data: current, error: currentError } = await admin.from("audit_jobs")
                    .select("status").eq("id", existing.id).maybeSingle();
                  if (currentError || !current) throw new Error("Unable to confirm the updated DSP audit status");
                  existingStatus = String(current.status);
                }
              } else if (existingStatus !== "failed") {
                const { data: current, error: currentError } = await admin.from("audit_jobs")
                  .select("status").eq("id", existing.id).maybeSingle();
                if (currentError || !current) throw new Error("Unable to confirm the updated DSP audit status");
                existingStatus = String(current.status);
                if (existingStatus === "completed") {
                  const { error: retryEventError } = await admin.from("audit_events").insert({
                    audit_job_id: existing.id,
                    event_type: "audit_retry_requested",
                    status: "queued",
                    message: "DSP links were added while the catalog audit was processing; a fresh source-context pass was requested.",
                    payload: { reason: "source_context_expanded" },
                  });
                  if (retryEventError) throw new Error("Unable to record the expanded DSP audit retry");
                  const { error: requeueError } = await admin.from("audit_jobs")
                    .update({
                      status: "queued", completed_at: null, started_at: null,
                      lease_expires_at: null, claim_token: null, worker_id: null,
                      error_code: null, error_message: null,
                    })
                    .eq("id", existing.id).eq("status", "completed");
                  if (requeueError) throw new Error("Unable to queue the expanded DSP audit");
                  existingStatus = "queued";
                }
              }
            }
            if (existingStatus === "failed") {
              const { error: retryEventError } = await admin.from("audit_events").insert({
                audit_job_id: existing.id,
                event_type: "audit_retry_requested",
                status: "queued",
                message: "A new DSP-link submission requested a retry of this previously failed catalog audit.",
                payload: { reason: "duplicate_catalog_resubmission" },
              });
              if (retryEventError) throw new Error("Unable to record DSP audit retry request");
              const { data: retried, error: retryError } = await admin.from("audit_jobs")
                .update({
                  status: "queued", error_code: null, error_message: null,
                  completed_at: null, started_at: null, lease_expires_at: null,
                  claim_token: null, worker_id: null,
                })
                .eq("id", existing.id).eq("status", "failed").select("id").maybeSingle();
              if (retryError) throw new Error("Unable to queue the failed DSP audit for retry");
              if (!retried) {
                const { data: current, error: currentError } = await admin.from("audit_jobs")
                  .select("status").eq("id", existing.id).maybeSingle();
                if (currentError || !current) throw new Error("Unable to confirm DSP audit retry status");
                existingStatus = String(current.status);
              } else existingStatus = "queued";
            }

            const { error: tokenError } = await admin.from("audit_jobs")
              .update({ report_access_token_hash: input.reportAccessTokenHash })
              .eq("id", existing.id);
            if (tokenError) throw new Error("Unable to refresh existing DSP audit access");
            return existing.id as string;
          }

          if (error || !data) throw new Error(`Unable to create catalog audit job: ${error?.message ?? "unknown error"}`);
          await recordSubmittedCatalogLinks(data.id as string, submittedLinks);
          return data.id as string;
        },
        uploadMaster: async (path, bytes, mimeType) => {
          const { error } = await admin.storage.from("audit-audio").upload(path, bytes, { contentType: mimeType, upsert: true });
          if (error) throw new Error(`Unable to store audio master: ${error.message}`);
        },
        setSourcePath: async (jobId, path) => {
          const { error } = await admin.from("audit_jobs").update({ source_audio_path: path }).eq("id", jobId);
          if (error) throw new Error(`Unable to finalize audit job: ${error.message}`);
        },
        deleteMaster: async (path) => {
          const { error } = await admin.storage.from("audit-audio").remove([path]);
          if (error) throw new Error(`Unable to clean up audio master: ${error.message}`);
        },
        deleteJob: async (jobId) => {
          const { error } = await admin.from("audit_jobs").delete().eq("id", jobId);
          if (error) throw new Error(`Unable to clean up audit job: ${error.message}`);
        },
      };
    },
    async failExpiredProcessingJobs() {
      const now = new Date();
      const timeoutMs = configuredStuckJobTimeoutMs();
      const timeoutMinutes = Math.ceil(timeoutMs / 60_000);
      const cutoff = new Date(now.getTime() - timeoutMs).toISOString();
      const nowIso = now.toISOString();
      const { data, error } = await admin.from("audit_jobs")
        .select("id")
        .eq("status", "processing")
        .lt("created_at", cutoff)
        .lt("lease_expires_at", nowIso)
        .limit(50);
      if (error) throw new Error("Unable to inspect expired audit jobs");
      let failed = 0;
      for (const row of data ?? []) {
        const { error: updateError } = await admin.from("audit_jobs").update({
          status: "failed",
          error_code: "AUDIT_JOB_EXPIRED",
          error_message: "This audit could not be completed within " + timeoutMinutes + " minutes. Please submit it again.",
          completed_at: nowIso,
          lease_expires_at: null,
          claim_token: null,
          worker_id: null,
        }).eq("id", row.id).eq("status", "processing").lt("lease_expires_at", nowIso);
        if (!updateError) failed++;
      }
      return failed;
    },
    async claimNextQueuedJob() {
      const workerId = `audit-worker:${process.env.RENDER_INSTANCE_ID ?? process.env.HOSTNAME ?? "local"}:${randomUUID()}`;
      const claimStartedAt = Date.now();
      console.info(JSON.stringify({ worker: "audit", event: "queue_claim_started", workerId }));
      const { data, error } = await withAbortTimeout(
        (signal) => Promise.resolve(admin.rpc("claim_next_audit_job", {
          p_worker_id: workerId, p_lease_seconds: 180,
        }).abortSignal(signal)),
        25_000,
        "AUDIT_QUEUE_CLAIM_TIMEOUT",
      ).catch((error: unknown) => {
        console.error(JSON.stringify({
          worker: "audit", event: "queue_claim_rpc_failed",
          durationMs: Date.now() - claimStartedAt,
          errorName: error instanceof Error ? error.name : "UnknownError",
          error: error instanceof Error ? error.message : String(error),
        }));
        throw error;
      });
      if (error) throw new Error(`Unable to atomically claim audit job: ${error.message}`);
      const claimed = Array.isArray(data) ? data[0] : data;
      console.info(JSON.stringify({
        worker: "audit", event: "queue_claim_completed",
        durationMs: Date.now() - claimStartedAt, claimed: Boolean(claimed),
      }));
      if (!claimed) return null;
      if (!claimed.claim_token || !claimed.lease_expires_at) {
        throw new Error("Atomic claim RPC returned a job without a lease token");
      }
      const claimedMetadata = claimed.catalog_metadata && typeof claimed.catalog_metadata === "object"
        ? claimed.catalog_metadata as Record<string, unknown> : {};
      let catalogUrls = Array.isArray(claimedMetadata.submittedLinks)
        ? claimedMetadata.submittedLinks.filter((value): value is string => typeof value === "string")
        : undefined;
      if (!catalogUrls?.length) {
        const { data: linksEvent, error: linksError } = await admin.from("audit_events")
          .select("payload")
          .eq("audit_job_id", claimed.id)
          .eq("event_type", "catalog_links_submitted")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (linksError) throw new Error(`Unable to load submitted DSP links: ${linksError.message}`);
        const linksPayload = linksEvent?.payload as Record<string, unknown> | null;
        catalogUrls = Array.isArray(linksPayload?.submittedLinks)
          ? linksPayload.submittedLinks.filter((value): value is string => typeof value === "string")
          : undefined;
      }
      return {
        id: claimed.id as string,
        ownerId: claimed.owner_id as string | null,
        sourceAudioPath: claimed.source_audio_path as string | null,
        mimeType: claimed.mime_type as string | null,
        filename: claimed.original_filename as string | null,
        sourceType: (claimed.source_type ?? "master") as "master" | "dsp_link" | "combined",
        catalogUrl: claimed.catalog_url as string | null,
        catalogUrls,
        status: "processing" as const,
        claimToken: claimed.claim_token as string,
        leaseExpiresAt: claimed.lease_expires_at as string,
        workerId: claimed.worker_id as string,
      };
    },
    async renewLease(jobId, claimToken, signal) {
      let request = admin.rpc("renew_audit_job_lease", {
        p_job_id: jobId, p_claim_token: claimToken, p_lease_seconds: 180,
      });
      if (signal) request = request.abortSignal(signal);
      const { error } = await request;
      if (error) {
        if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error("AUDIT_HEARTBEAT_ABORTED");
        throw new Error(error.message.includes("AUDIT_LEASE_LOST") ? "AUDIT_LEASE_LOST" : `Unable to renew audit lease: ${error.message}`);
      }
    },
    async markProcessing(jobId, claimToken, signal) {
      await fencedStep(jobId, claimToken, "processing_started", {}, signal);
    },
    async downloadMaster(path, signal) {
      signal?.throwIfAborted();
      const objectPath = path.split("/").map(encodeURIComponent).join("/");
      const downloadUrl = new URL(`/storage/v1/object/authenticated/audit-audio/${objectPath}`, url);
      const response = await fetch(downloadUrl, {
        method: "GET",
        headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}` },
        signal,
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Unable to download audio master: HTTP ${response.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
      }
      return new Uint8Array(await response.arrayBuffer());
    },
    async getMasterAudio(jobId) {
      const { data: job, error } = await admin.from("audit_jobs")
        .select("source_audio_path,mime_type,original_filename")
        .eq("id", jobId).maybeSingle();
      if (error) throw new Error("Unable to read uploaded master details");
      if (!job || typeof job.source_audio_path !== "string" || !job.source_audio_path) return null;
      const { data: object, error: downloadError } = await admin.storage.from("audit-audio").download(job.source_audio_path);
      if (downloadError || !object) throw new Error("Unable to retrieve uploaded master for playback");
      const bytes = new Uint8Array(await object.arrayBuffer());
      return {
        bytes,
        mimeType: typeof job.mime_type === "string" ? job.mime_type : "application/octet-stream",
        filename: typeof job.original_filename === "string" ? job.original_filename : "uploaded-master",
      };
    },
    async getHumanKeyReview(jobId) {
      const { data, error } = await admin.from("audit_events")
        .select("payload,created_at")
        .eq("audit_job_id", jobId)
        .eq("event_type", "human_key_review")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error("Unable to read the operator-reviewed song key");
      return parseHumanKeyReview(data?.payload);
    },
    async saveListeningReview(jobId, reviewInput) {
      const { data: job, error: jobError } = await admin.from("audit_jobs")
        .select("status,source_audio_path,duration_seconds")
        .eq("id", jobId).maybeSingle();
      if (jobError) throw new Error("Unable to read audit job for listening review");
      if (!job || job.status !== "completed") throw new Error("Listening review can be saved after the audit has completed");
      if (typeof job.source_audio_path !== "string" || !job.source_audio_path) {
        throw new Error("A DSP-link-only audit has no uploaded master to review");
      }
      const durationSeconds = Number(job.duration_seconds);
      const review = validateHumanListeningReview(reviewInput, durationSeconds);
      const { data: previous, error: previousError } = await admin.from("audit_events")
        .select("payload").eq("audit_job_id", jobId).eq("event_type", "human_listening_review")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (previousError) throw new Error("Unable to read the previous listening review revision");
      const previousPayload = previous?.payload as Record<string, unknown> | null;
      const revision = Math.max(0, Number(previousPayload?.revision) || 0) + 1;
      const submittedAt = new Date().toISOString();
      const { error: reviewError } = await admin.from("audit_events").insert({
        audit_job_id: jobId,
        event_type: "human_listening_review",
        status: "saved",
        payload: { revision, submittedAt, review },
      });
      if (reviewError) throw new Error("Unable to save the human listening review");
      const reportInput = await readAuditReportPayload(jobId) as Record<string, unknown> | null;
      if (!reportInput) throw new Error("The completed audit report input is unavailable; review was saved but cannot be rendered yet");
      const versions: { sampleVersion: number; fullVersion: number } = { sampleVersion: 0, fullVersion: 0 };
      for (const tier of ["sample", "full"] as const) {
        const pdf = await ensurePdfReport(reportInput, tier);
        const digest = await sha256(pdf);
        const storagePath = `${jobId}/listening-review-${revision}-${randomUUID()}/${tier}.pdf`;
        const { error: uploadError } = await admin.storage.from("audit-reports").upload(
          storagePath,
          new Blob([new Uint8Array(pdf)], { type: "application/pdf" }),
          { contentType: "application/pdf", upsert: false },
        );
        if (uploadError) throw new Error(`Unable to upload regenerated ${tier} report: ${uploadError.message}`);
        const { data: latestReport, error: latestError } = await admin.from("audit_reports")
          .select("version").eq("audit_job_id", jobId).eq("tier", tier)
          .order("version", { ascending: false }).limit(1).maybeSingle();
        if (latestError) {
          await admin.storage.from("audit-reports").remove([storagePath]);
          throw new Error(`Unable to allocate regenerated ${tier} report version`);
        }
        const version = (Number(latestReport?.version) || 0) + 1;
        const { error: insertError } = await admin.from("audit_reports").insert({
          audit_job_id: jobId, tier, version, access_status: "available",
          storage_path: storagePath, sha256: digest, content_type: "application/pdf",
        });
        if (insertError) {
          await admin.storage.from("audit-reports").remove([storagePath]);
          throw new Error(`Unable to persist regenerated ${tier} report version`);
        }
        const { error: eventError } = await admin.from("audit_events").insert({
          audit_job_id: jobId, event_type: "report_generated", status: "completed",
          payload: {
            tier, accessStatus: "available", sha256: digest, revision, rendererVersion: REPORT_RENDERER_VERSION,
            ...(tier === "full" ? {
              reportInput,
              isrcCoverage: (reportInput.marketPlacement as Record<string, unknown> | undefined)?.isrcCoverage ?? null,
              commercialStrategy: (reportInput.marketPlacement as Record<string, unknown> | undefined)?.commercialStrategy ?? null,
            } : {}),
          },
        });
        if (eventError) throw new Error(`Unable to record regenerated ${tier} report version`);
        if (tier === "sample") versions.sampleVersion = version;
        else versions.fullVersion = version;
      }
      // A review enters the learning stream only after BOTH report tiers have
      // been generated, uploaded, and versioned successfully. This is a separate
      // append-only event so partially regenerated reviews never affect future audits.
      const { error: learningEventError } = await admin.from("audit_events").insert({
        audit_job_id: jobId,
        event_type: "human_listening_review_regenerated",
        status: "completed",
        payload: {
          revision,
          submittedAt,
          sampleVersion: versions.sampleVersion,
          fullVersion: versions.fullVersion,
          review,
        },
      });
      if (learningEventError) {
        throw new Error("Both reports were regenerated, but the confirmed review could not be added to the learning history");
      }
      return { revision, ...versions };
    },
    async loadListeningCalibrationProfile() {
      // Only fully regenerated reviews are eligible. Keep the newest revision
      // per audit so repeated edits to one song cannot masquerade as independent
      // examples or dominate the cross-audit calibration profile.
      const { data, error } = await admin.from("audit_events")
        .select("audit_job_id,payload").eq("event_type", "human_listening_review_regenerated")
        .order("created_at", { ascending: false }).limit(2000);
      if (error) throw new Error("Unable to load regenerated listening calibration events");
      const seenAudits = new Set<string>();
      const payloads = (data ?? []).flatMap((row: { audit_job_id?: unknown; payload?: unknown }) => {
        const auditId = typeof row.audit_job_id === "string" ? row.audit_job_id : "";
        if (!auditId || seenAudits.has(auditId)) return [];
        seenAudits.add(auditId);
        if (!row.payload || typeof row.payload !== "object" || Array.isArray(row.payload)) return [];
        return [{ ...(row.payload as Record<string, unknown>), auditJobId: auditId }];
      });
      return buildListeningCalibrationProfile(payloads);
    },
    async saveCatalogMetadata(jobId, claimToken, metadata, signal) {
      const spotifyFailure = metadata.raw?.spotifyEnrichment;
      const spotifyUnavailable = Boolean(
        spotifyFailure && typeof spotifyFailure === "object"
        && (spotifyFailure as Record<string, unknown>).status === "unavailable",
      );
      const providerError = spotifyUnavailable
        ? typeof (spotifyFailure as Record<string, unknown>).error === "string"
          ? ((spotifyFailure as Record<string, unknown>).error as string).slice(0, 240)
          : "Spotify API enrichment is unavailable"
        : null;
      await fencedStep(jobId, claimToken, "catalog_metadata", {
        platform: metadata.platform,
        catalogId: metadata.catalogId,
        raw: metadata.raw ?? {},
        evidenceStatus: metadata.evidenceStatus,
        eventPayload: {
          platform: metadata.platform,
          catalogId: metadata.catalogId,
          canonicalUrl: metadata.sourceUrl,
          resolvedCanonicalUrl: metadata.canonicalUrl,
          sourceUrl: metadata.sourceUrl,
          status: spotifyUnavailable ? "unavailable" : metadata.evidenceStatus,
          error: providerError,
          fields: {
            artist: metadata.artist, title: metadata.title, album: metadata.album,
            releaseDate: metadata.releaseDate, isrc: metadata.isrc, upc: metadata.upc,
            label: metadata.label, genre: metadata.genre,
          },
          raw: metadata.raw,
          hasPreview: Boolean(metadata.previewUrl),
          evidenceClass: spotifyUnavailable ? null : metadata.evidenceStatus === "recognized" ? "RECOGNIZED" : "PARTIAL",
        },
      }, signal);
    },
    async saveCatalogFailure(jobId, claimToken, link, error, signal) {
      await fencedStep(jobId, claimToken, "catalog_metadata", {
        platform: link.platform,
        catalogId: link.catalogId,
        raw: { providerStatus: "unavailable" },
        evidenceStatus: "unavailable",
        eventPayload: {
          platform: link.platform,
          canonicalUrl: link.canonicalUrl,
          sourceUrl: link.canonicalUrl,
          status: "unavailable",
          error: error.slice(0, 240),
          evidenceClass: null,
        },
      }, signal);
    },
    async saveIsrcLookupOutcome(jobId, claimToken, isrc, outcome, signal) {
      const canonicalUrl = outcome.provider === "musicbrainz"
        ? `https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(isrc)}`
        : `https://api.spotify.com/v1/search?q=isrc%3A${encodeURIComponent(isrc)}&type=track`;
      const status = outcome.status === "not_configured" ? "unavailable" : outcome.status;
      await fencedStep(jobId, claimToken, "catalog_metadata", {
        platform: outcome.provider,
        catalogId: isrc,
        raw: { lookupType: "isrc", providerStatus: outcome.status, reason: outcome.reason },
        evidenceStatus: status,
        eventPayload: {
          platform: outcome.provider,
          catalogId: isrc,
          canonicalUrl,
          sourceUrl: canonicalUrl,
          lookupType: "isrc",
          isrc,
          status,
          reason: outcome.reason.slice(0, 240),
          error: outcome.status === "unavailable" || outcome.status === "not_configured" ? outcome.reason.slice(0, 240) : null,
          evidenceClass: outcome.status === "recognized" ? "RECOGNIZED" : outcome.status === "partial" ? "PARTIAL" : null,
        },
      }, signal);
    },
    async saveRecognition(jobId, claimToken, recognition, signal) {
      await fencedStep(jobId, claimToken, "recognition", {
        matched: recognition.matched,
        artist: recognition.matched ? recognition.artist ?? null : null,
        title: recognition.matched ? recognition.title ?? null : null,
        album: recognition.matched ? recognition.album ?? null : null,
        releaseDate: recognition.matched ? recognition.releaseDate ?? null : null,
        label: recognition.matched ? recognition.label ?? null : null,
        isrc: recognition.matched ? recognition.isrc ?? null : null,
        timecode: recognition.matched ? recognition.timecode ?? null : null,
        songLink: recognition.matched ? recognition.songLink ?? recognition.spotifyUrl ?? null : null,
        rawResponse: recognition.rawResponse ?? recognition,
        eventPayload: { evidenceClass: recognition.matched ? "RECOGNIZED" : null, rawResponsePreserved: Boolean(recognition.rawResponse) },
      }, signal);
    },
    async saveEvidence(jobId, claimToken, recognition, reconciliation, metadata, signal, additionalMetadataSources) {
      const identity = reconciliation.identity;
      const hasIdentity = Boolean(identity.artist || identity.title || identity.album || identity.isrc || identity.label || identity.releaseDate);
      const evidenceStatus = metadataEvidenceStatus(reconciliation);
      const metadataSources: readonly CatalogMetadata[] = additionalMetadataSources?.length
        ? additionalMetadataSources
        : metadata ? [metadata] : [];
      const sources: Array<Record<string, unknown>> = metadataSources.map((source) => ({
        provider: source.platform,
        url: source.canonicalUrl,
        sourceUrl: source.sourceUrl,
        catalogId: source.catalogId,
        sourceId: source.catalogId,
        retrievedAt: source.retrievedAt ?? null,
        evidenceClass: identity.sourceProviders.some((provider) => provider === source.platform) ? "RECOGNIZED" : null,
      }));
      for (const provider of identity.sourceProviders) {
        if (!sources.some((source) => source.provider === provider)) {
          sources.push({ provider, evidenceClass: "RECOGNIZED" });
        }
      }
      if (recognition.matched && !sources.some((source) => source.provider === "audd")) sources.push({ provider: "audd", evidenceClass: "RECOGNIZED" });
      const fieldStatus = metadataFieldStatuses(reconciliation);
      const fieldEvidence = Object.fromEntries(Object.entries(fieldStatus).map(([field, status]) => {
        const provider = identity.fieldProvenance[field as keyof typeof identity.fieldProvenance];
        const source = metadataSources.find(item => item.platform === provider);
        const matchConfidence = status === "reconciled" ? "cross_provider_exact"
          : status === "single_source" ? "single_source_only"
          : status === "conflict" || status === "source_difference" ? "provider_disagreement" : "unavailable";
        return [field, {
          value: identity[field as keyof typeof identity],
          source: provider ?? null,
          sourceId: source?.catalogId ?? null,
          sourceUrl: source?.sourceUrl ?? null,
          retrievedAt: source?.retrievedAt ?? null,
          matchConfidence,
          verificationStatus: status,
          conflictStatus: status === "conflict" || status === "source_difference" ? status : "none",
        }];
      }));
      const recordingIdentityStatus = reconciliation.conflicts.length > 0
        ? "conflict"
        : ["title", "artist", "isrc"].every(field => fieldStatus[field as keyof typeof fieldStatus] === "reconciled") ? "reconciled" : "partial";
      const releaseContextStatus = reconciliation.releaseContextDifferences.length > 0
        ? "source_difference"
        : ["album", "upc", "label", "releaseDate"].every(field => fieldStatus[field as keyof typeof fieldStatus] === "reconciled") ? "reconciled" : "partial";
      const spotifyId = metadataSources.find((source) => source.externalIds.spotify)?.externalIds.spotify;
      const appleMusicId = metadataSources.find((source) => source.externalIds.apple_music)?.externalIds.apple_music;
      await fencedStep(jobId, claimToken, "evidence", {
        canonicalArtist: identity.artist, canonicalTitle: identity.title, album: identity.album,
        releaseDate: identity.releaseDate, label: identity.label, isrc: identity.isrc,
        upc: metadataSources.find((source) => source.upc)?.upc ?? null,
        spotifyId: spotifyId ?? (recognition.matched ? recognition.spotifyId ?? null : null),
        appleMusicId: appleMusicId ?? (recognition.matched ? recognition.appleMusicId ?? null : null),
        musicbrainzId: recognition.matched ? recognition.musicbrainzId ?? null : null,
        evidenceStatus, reconciliationStatus: evidenceStatus === "verified" ? "reconciled" : reconciliation.status === "conflict" ? "conflict" : "partial",
        recordingIdentityStatus, releaseContextStatus, sources,
        eventPayload: {
          evidenceClass: evidenceStatus === "verified" ? "RECONCILED" : hasIdentity ? "RECOGNIZED" : null,
          evidenceStatus, sources, fieldStatus, fieldEvidence, recordingIdentityStatus, releaseContextStatus,
          reconciledFields: reconciliation.reconciledFields,
          conflicts: reconciliation.conflicts, releaseContextDifferences: reconciliation.releaseContextDifferences, identity,
        },
      }, signal);
    },
    async saveSonicDna(jobId, claimToken, dna, signal) {
      const genreEvidenceAudit = dna.genreClassification
        ? {
            taxonomyVersion: dna.genreClassification.taxonomyVersion,
            primaryGenre: dna.genreClassification.primaryGenre,
            confidence: dna.genreClassification.confidence,
            abstained: dna.genreClassification.abstained,
            unmappedTags: dna.genreClassification.unmappedTags,
          }
        : undefined;
      const genreFeatureCapture = process.env.GENRE_FEATURE_CAPTURE_ENABLED === "true" && dna.genreClassification
        ? {
            taxonomyVersion: dna.genreClassification.taxonomyVersion,
            candidateGenreIds: dna.genreClassification.genres.map((genre) => genre.id),
            confidence: dna.genreClassification.confidence,
            abstained: dna.genreClassification.abstained,
            tempoContributionCap: dna.genreClassification.evidence.tempoContributionCap,
          }
        : undefined;
      await fencedStep(jobId, claimToken, "sonic_dna", {
        analysisVersion: SONIC_DNA_ANALYSIS_VERSION,
        decoderVersion: AUDIO_DECODER_VERSION,
        durationSeconds: dna.durationSeconds, sampleRate: dna.sampleRate, channels: dna.channels,
        bpm: dna.bpm, key: dna.key, mode: dna.mode, loudnessLufs: dna.loudnessLufs,
        rmsEnergy: dna.rmsEnergy, dynamicRangeDb: dna.dynamicRangeDb,
        spectralCentroidHz: dna.spectralCentroidHz, spectralBandwidthHz: dna.spectralBandwidthHz,
        spectralRolloffHz: dna.spectralRolloffHz, zeroCrossingRate: dna.zeroCrossingRate,
        rhythmFeatures: dna.rhythmFeatures, harmonicFeatures: dna.harmonicFeatures, vocalFeatures: dna.vocalFeatures,
        moodTags: dna.moodTags, genreContext: dna.genreContext,
        rawFeatures: { ...dna, analysisVersion: SONIC_DNA_ANALYSIS_VERSION, decoderVersion: AUDIO_DECODER_VERSION, provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" },
        eventPayload: {
          analysisVersion: SONIC_DNA_ANALYSIS_VERSION,
          decoderVersion: AUDIO_DECODER_VERSION,
          evidenceClass: "OBSERVED",
          diagnostics: {
            version: 1,
            tempo: {
              method: dna.rhythmFeatures.method ?? null,
              candidateScores: dna.rhythmFeatures.candidateScores ?? [],
              onsetEnvelope: dna.rhythmFeatures.onsetEnvelope ?? [],
              beatTimesSeconds: dna.rhythmFeatures.beatTimesSeconds ?? [],
              downbeatCandidateTimesSeconds: dna.rhythmFeatures.downbeatCandidateTimesSeconds ?? [],
              beatGridStatus: dna.rhythmFeatures.beatGridStatus ?? "not_determined",
              downbeatGridAssumption: dna.rhythmFeatures.downbeatGridAssumption ?? null,
              windowConsensus: dna.rhythmFeatures.windowConsensus ?? null,
              independentEstimator: dna.rhythmFeatures.independentEstimator ?? null,
            },
            key: {
              method: dna.harmonicFeatures.method ?? null,
              tuningCents: dna.keyTuningCents,
              segmentAgreement: dna.keySegmentAgreement,
              segmentChroma: dna.harmonicFeatures.segmentChroma ?? [],
              windowConsensus: dna.harmonicFeatures.windowConsensus ?? null,
              independentEstimator: dna.harmonicFeatures.independentEstimator ?? null,
            },
          },
          ...(genreEvidenceAudit ? { genreEvidenceAudit } : {}),
          ...(genreFeatureCapture ? { genreFeatureCapture } : {}),
        },
      }, signal);
    },
    async loadExternalResearchMemory(artist, title) {
      const normalizeKey = (value: string | null) => (value ?? "").normalize("NFKD")
        .replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const artistKey = normalizeKey(artist);
      const titleKey = normalizeKey(title);
      if (!artistKey) return null;
      const { data, error } = await admin.from("audit_events")
        .select("payload,created_at")
        .eq("event_type", "ar_external_research_memory")
        .contains("payload", { artistKey, titleKey })
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) {
        console.warn(JSON.stringify({ event: "external_research_memory_read_failed", errorName: "DatabaseReadError" }));
        return null;
      }
      const now = Date.now();
      for (const row of data ?? []) {
        const payload = row.payload as Record<string, unknown> | null;
        const expiresAt = typeof payload?.expiresAt === "string" ? Date.parse(payload.expiresAt) : 0;
        const result = payload?.result;
        if (expiresAt > now && result && typeof result === "object" && Array.isArray((result as Record<string, unknown>).items)) {
          return result as ExternalResearchResult;
        }
      }
      return null;
    },
    async saveExternalResearchMemory(jobId, claimToken, artist, title, research, signal) {
      signal?.throwIfAborted();
      const cacheableResearch = { ...research, items: research.items.filter(item => item.source === "wikipedia") };
      if (!cacheableResearch.items.length || !artist.trim()) return;
      const { data: activeJob, error: activeJobError } = await admin.from("audit_jobs")
        .select("status,claim_token").eq("id", jobId).maybeSingle();
      if (activeJobError || !activeJob || activeJob.status !== "processing" || activeJob.claim_token !== claimToken) {
        throw new Error("AUDIT_LEASE_LOST");
      }
      const normalizeKey = (value: string | null) => (value ?? "").normalize("NFKD")
        .replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const artistKey = normalizeKey(artist);
      const titleKey = normalizeKey(title);
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();
      const { error } = await admin.from("audit_events").insert({
        audit_job_id: jobId,
        event_type: "ar_external_research_memory",
        status: "cached",
        payload: { artistKey, titleKey, expiresAt, result: cacheableResearch },
      });
      if (error) throw new Error("Unable to persist external A&R research memory");
    },
    async loadAssessmentSectionGroup(jobId, group) {
      const { data, error } = await admin.from("audit_events")
        .select("payload")
        .eq("audit_job_id", jobId)
        .eq("event_type", "assessment_section_completed")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw new Error("Unable to resume completed AI assessment section");
      // A compatible Groq checkpoint is valid input for Gemini continuation (and
      // vice versa). Keep the original provider/model in the event for provenance;
      // the caller still performs local Zod + threshold validation before reuse.
      const match = (data ?? []).find((event) =>
        isReusableAssessmentSectionCheckpoint(event.payload, group, GROQ_PROMPT_VERSION));
      return match ? (match.payload as Record<string, unknown>).result : null;
    },
    async saveAssessmentSectionGroup(jobId, claimToken, group, result, provider, model, signal) {
      signal?.throwIfAborted();
      const { data: activeJob, error: activeJobError } = await admin.from("audit_jobs")
        .select("status,claim_token")
        .eq("id", jobId)
        .maybeSingle();
      if (activeJobError || !activeJob || activeJob.status !== "processing" || activeJob.claim_token !== claimToken) {
        throw new Error("AUDIT_LEASE_LOST");
      }
      const { error } = await admin.from("audit_events").insert({
        audit_job_id: jobId,
        event_type: "assessment_section_completed",
        status: "completed",
        payload: { group, result, promptVersion: GROQ_PROMPT_VERSION, provider, model },
      });
      if (error) throw new Error("Unable to persist completed AI assessment section");
    },
    async saveAssessment(jobId, claimToken, assessment, signal) {
      const { provider, model, promptVersion } = assessment.generationProvenance;
      await fencedStep(jobId, claimToken, "assessment", {
        model,
        promptVersion, assessment,
        eventPayload: { provider, model, promptVersion, confidence: assessment.confidence },
      }, signal);
    },
    async saveReport(jobId, claimToken, tier, pdf, reportInput, signal) {
      signal?.throwIfAborted();
      if (!isPdf(pdf)) throw new Error(`Unable to store ${tier} report: generated bytes are not a PDF`);
      const digest = await sha256(pdf);
      signal?.throwIfAborted();
      const storagePath = `${jobId}/${claimToken}/${tier}.pdf`;
      try {
        await persistUploadedReport({
          signal,
          upload: async () => {
            const objectPath = storagePath.split("/").map(encodeURIComponent).join("/");
            const uploadUrl = new URL(`/storage/v1/object/audit-reports/${objectPath}`, url);
            const response = await fetch(uploadUrl, {
              method: "POST",
              headers: {
                apikey: secretKey,
                Authorization: `Bearer ${secretKey}`,
                "Content-Type": "application/pdf",
                "x-upsert": "false",
              },
              body: new Blob([new Uint8Array(pdf)], { type: "application/pdf" }),
              signal,
            });
            const detail = await response.text();
            if (!response.ok) {
              throw new Error(`Unable to store ${tier} report: HTTP ${response.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
            }
          },
          // The fenced RPC receives the worker signal. If transport abort makes
          // the commit outcome uncertain, reconcile() takes the same job-row lock
          // before cleanup so a committed report object is never deleted.
          persist: async () => {
            await fencedStep(jobId, claimToken, "report", {
              tier, storagePath, sha256: digest,
              eventPayload: {
                tier, accessStatus: "available", sha256: digest, rendererVersion: REPORT_RENDERER_VERSION,
                ...(tier === "full" && reportInput ? {
                  reportInput: compactStoredReportReplayInput(reportInput),
                  isrcCoverage: reportInput.marketPlacement?.isrcCoverage ?? null,
                  commercialStrategy: reportInput.marketPlacement?.commercialStrategy ?? null,
                } : {}),
              },
            }, signal);
          },
          reconcile: async () => {
            const { data, error } = await withAbortTimeout(
              (timeoutSignal) => Promise.resolve(admin.rpc("reconcile_audit_report_reference", {
                p_job_id: jobId,
                p_tier: tier,
                p_storage_path: storagePath,
                p_sha256: digest,
              }).abortSignal(timeoutSignal)),
              REPORT_RECONCILIATION_TIMEOUT_MS,
              "AUDIT_REPORT_RECONCILIATION_TIMEOUT",
            );
            if (error) throw new Error(`Unable to reconcile ${tier} report persistence: ${error.message}`);
            if (typeof data !== "boolean") {
              throw new Error("Report persistence reconciliation returned an invalid result");
            }
            return data;
          },
          cleanup: async () => {
            await withAbortTimeout(async (timeoutSignal) => {
              const deleteUrl = new URL("/storage/v1/object/audit-reports", url);
              const response = await fetch(deleteUrl, {
                method: "DELETE",
                headers: {
                  apikey: secretKey,
                  Authorization: `Bearer ${secretKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ prefixes: [storagePath] }),
                signal: timeoutSignal,
              });
              const detail = await response.text();
              if (!response.ok) {
                throw new Error(`Unable to clean up interrupted ${tier} report upload: HTTP ${response.status}${detail ? `: ${detail.slice(0, 240)}` : ""}`);
              }
            }, REPORT_CLEANUP_TIMEOUT_MS, "AUDIT_REPORT_CLEANUP_TIMEOUT");
          },
        });
      } catch (error) {
        if (error instanceof AggregateError) {
          console.error(JSON.stringify({
            worker: "audit",
            jobId,
            event: error.message.includes("outcome is unknown")
              ? "report_artifact_persistence_outcome_unknown"
              : "report_artifact_cleanup_failed",
            tier,
            errors: error.errors.map((entry) => entry instanceof Error ? entry.message : String(entry)),
          }));
        }
        throw error;
      }
    },
    async markCompleted(jobId, claimToken, signal) {
      await fencedStep(jobId, claimToken, "complete", {}, signal);

      // If DSP sources were attached after this worker claimed the job, its
      // in-memory source snapshot may not include them. Queue a clean second
      // pass so the final report always reflects the full submitted source set.
      const { data: latestClaim, error: claimReadError } = await admin.from("audit_events")
        .select("created_at").eq("audit_job_id", jobId).eq("event_type", "processing_claimed")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (claimReadError) throw new Error("Unable to verify audit source changes before finalization");
      if (!latestClaim?.created_at) return;
      const [addedSourcesResult, currentJobResult] = await Promise.all([
        admin.from("audit_events").select("id").eq("audit_job_id", jobId)
          .eq("event_type", "catalog_links_submitted").gt("created_at", latestClaim.created_at).limit(1),
        admin.from("audit_jobs").select("catalog_metadata").eq("id", jobId).maybeSingle(),
      ]);
      if (addedSourcesResult.error || currentJobResult.error) {
        throw new Error("Unable to verify newly submitted DSP links");
      }
      const currentMetadata = currentJobResult.data?.catalog_metadata
        && typeof currentJobResult.data.catalog_metadata === "object"
        ? currentJobResult.data.catalog_metadata as Record<string, unknown> : {};
      const sourceContextUpdatedAt = typeof currentMetadata.sourceContextUpdatedAt === "string"
        ? Date.parse(currentMetadata.sourceContextUpdatedAt) : Number.NaN;
      const claimTimestamp = Date.parse(latestClaim.created_at);
      const metadataChangedAfterClaim = Number.isFinite(sourceContextUpdatedAt)
        && Number.isFinite(claimTimestamp) && sourceContextUpdatedAt > claimTimestamp;
      if (!addedSourcesResult.data?.length && !metadataChangedAfterClaim) return;

      const { error: retryEventError } = await admin.from("audit_events").insert({
        audit_job_id: jobId,
        event_type: "audit_retry_requested",
        status: "queued",
        message: "DSP links were added during processing; a fresh source-context pass was requested.",
        payload: { reason: "source_context_expanded" },
      });
      if (retryEventError) throw new Error("Unable to record the source-context retry request");
      const { data: requeued, error: requeueError } = await admin.from("audit_jobs")
        .update({
          status: "queued", completed_at: null, started_at: null,
          lease_expires_at: null, claim_token: null, worker_id: null,
        })
        .eq("id", jobId).eq("status", "completed").select("id").maybeSingle();
      if (requeueError) throw new Error("Unable to requeue audit after DSP source update");
      if (requeued) {
        const { error: eventError } = await admin.from("audit_events").insert({
          audit_job_id: jobId,
          event_type: "audit_source_context_requeued",
          status: "queued",
          message: "The audit was queued again to include DSP links added during processing.",
          payload: { reason: "dsp_sources_added_during_processing" },
        });
        if (eventError) throw new Error("Unable to record the source-context requeue");
        console.info(JSON.stringify({ worker: "audit", jobId, event: "audit_requeued_for_added_dsp_sources" }));
      }
    },
    async verifyAuditAccessToken(jobId, token) {
      const normalized = normalizeReportAccessKey(token);
      if (!normalized.valid) return false;
      const { data, error } = await admin.from("audit_jobs")
        .select("report_access_token_hash")
        .eq("id", jobId)
        .maybeSingle();
      if (error) throw new Error(`Unable to verify audit access token: ${error.message}`);
      const expected = typeof data?.report_access_token_hash === "string" ? data.report_access_token_hash : "";
      if (!/^[a-f0-9]{64}$/i.test(expected)) return false;
      const suppliedHash = await hashReportAccessKey(normalized.value);
      const expectedBytes = Buffer.from(expected, "hex");
      const suppliedBytes = Buffer.from(suppliedHash, "hex");
      return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
    },
    async claimAuditForOwner(jobId, token, ownerId) {
      const normalized = normalizeReportAccessKey(token);
      if (!normalized.valid) return false;
      const { data: job, error: jobError } = await admin.from("audit_jobs")
        .select("id,owner_id,report_access_token_hash").eq("id", jobId).maybeSingle();
      if (jobError) throw new Error("Unable to verify audit ownership claim");
      if (!job) return false;
      if (job.owner_id) return job.owner_id === ownerId;
      const expected = typeof job.report_access_token_hash === "string" ? job.report_access_token_hash : "";
      if (!/^[a-f0-9]{64}$/i.test(expected)) return false;
      const supplied = await hashReportAccessKey(normalized.value);
      const expectedBytes = Buffer.from(expected, "hex");
      const suppliedBytes = Buffer.from(supplied, "hex");
      if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) return false;
      const { data: claimed, error: claimError } = await admin.from("audit_jobs")
        .update({ owner_id: ownerId }).eq("id", jobId).is("owner_id", null).select("id").maybeSingle();
      if (claimError) throw new Error("Unable to claim audit for this account");
      if (claimed) return true;
      const { data: current, error: currentError } = await admin.from("audit_jobs")
        .select("owner_id").eq("id", jobId).maybeSingle();
      if (currentError) throw new Error("Unable to confirm audit ownership claim");
      return current?.owner_id === ownerId;
    },
    async diagnoseAuditReportAccess(jobId, tier, token) {
      const normalized = typeof token === "string" ? normalizeReportAccessKey(token) : null;
      const { data: job, error: jobError } = await admin.from("audit_jobs")
        .select("id,report_access_token_hash").eq("id", jobId).maybeSingle();
      if (jobError) throw new Error("Unable to diagnose audit report access");
      if (!job) return { reason: "audit_not_found", normalized };
      if (!token) return { reason: "token_missing", normalized };
      if (!normalized?.valid) return { reason: "token_malformed", normalized };
      const expected = typeof job.report_access_token_hash === "string" ? job.report_access_token_hash : "";
      const suppliedHash = await hashReportAccessKey(normalized.value);
      const expectedBytes = Buffer.from(expected, "hex");
      const suppliedBytes = Buffer.from(suppliedHash, "hex");
      if (!/^[a-f0-9]{64}$/i.test(expected) || expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
        return { reason: "token_hash_mismatch", normalized };
      }
      const { data: reports, error: reportError } = await admin.from("audit_reports")
        .select("storage_path,access_status,content_type").eq("audit_job_id", jobId).eq("tier", tier)
        .order("version", { ascending: false }).limit(20);
      if (reportError) throw new Error("Unable to diagnose audit report availability");
      const availableReports = (reports ?? []).filter(report => report.access_status === "available");
      if (!availableReports.length) return { reason: "report_not_available", normalized };
      for (const report of availableReports) {
        const { data: object, error: storageError } = await admin.storage.from("audit-reports").download(report.storage_path);
        if (storageError || !object) continue;
        const bytes = new Uint8Array(await object.arrayBuffer());
        if (isPdf(bytes) || String(report.content_type).includes("json") || report.storage_path.endsWith(".json")) {
          return { reason: null, normalized };
        }
      }
      return { reason: "storage_object_missing", normalized };
    },
    async listAccountAudits(ownerId) {
      const ACCOUNT_AUDIT_PAGE_SIZE = 500;
      const jobs: Array<Record<string, unknown>> = [];
      for (let offset = 0; ; offset += ACCOUNT_AUDIT_PAGE_SIZE) {
        const { data: page, error: jobsError } = await admin.from("audit_jobs")
          .select("id,status,source_type,original_filename,created_at,completed_at,catalog_metadata")
          .eq("owner_id", ownerId).order("created_at", { ascending: false })
          .range(offset, offset + ACCOUNT_AUDIT_PAGE_SIZE - 1);
        if (jobsError) throw new Error("Unable to read account audit history");
        const rows = (page ?? []) as Array<Record<string, unknown>>;
        jobs.push(...rows);
        if (rows.length < ACCOUNT_AUDIT_PAGE_SIZE) break;
      }
      const ids = jobs.map((job) => String(job.id));
      const lastActivityByJob = new Map<string, string>();
      for (let idOffset = 0; idOffset < ids.length; idOffset += ACCOUNT_AUDIT_PAGE_SIZE) {
        const idPage = ids.slice(idOffset, idOffset + ACCOUNT_AUDIT_PAGE_SIZE);
        const pageActivity = new Map<string, string>();
        for (let offset = 0; ; offset += ACCOUNT_AUDIT_PAGE_SIZE) {
          const { data: page, error: eventsError } = await admin.from("audit_events")
            .select("audit_job_id,created_at").in("audit_job_id", idPage)
            .in("event_type", ["audit_retry_requested", "processing_claimed", "processing_started", "audit_completed", "audit_failed", "report_generated", "catalog_links_submitted"])
            .order("created_at", { ascending: false })
            .range(offset, offset + ACCOUNT_AUDIT_PAGE_SIZE - 1);
          if (eventsError) throw new Error("Unable to read account audit activity");
          const rows = (page ?? []) as Array<{ audit_job_id: string; created_at: string }>;
          for (const event of rows) {
            if (!pageActivity.has(event.audit_job_id)) pageActivity.set(event.audit_job_id, event.created_at);
          }
          if (pageActivity.size >= idPage.length || rows.length < ACCOUNT_AUDIT_PAGE_SIZE) break;
        }
        for (const [jobId, createdAt] of pageActivity) lastActivityByJob.set(jobId, createdAt);
      }
      const reportsByJob = new Map<string, { sample?: number; full?: number }>();
      for (let idOffset = 0; idOffset < ids.length; idOffset += ACCOUNT_AUDIT_PAGE_SIZE) {
        const idPage = ids.slice(idOffset, idOffset + ACCOUNT_AUDIT_PAGE_SIZE);
        for (let offset = 0; ; offset += ACCOUNT_AUDIT_PAGE_SIZE) {
          const { data: page, error: reportsError } = await admin.from("audit_reports")
            .select("audit_job_id,tier,version,access_status")
            .in("audit_job_id", idPage).eq("access_status", "available")
            .order("version", { ascending: false })
            .range(offset, offset + ACCOUNT_AUDIT_PAGE_SIZE - 1);
          if (reportsError) throw new Error("Unable to read account report availability");
          const reports = page ?? [];
          for (const report of reports) {
            const current = reportsByJob.get(report.audit_job_id) ?? {};
            if (report.tier === "sample" && current.sample === undefined) current.sample = report.version;
            if (report.tier === "full" && current.full === undefined) current.full = report.version;
            reportsByJob.set(report.audit_job_id, current);
          }
          if (reports.length < ACCOUNT_AUDIT_PAGE_SIZE) break;
        }
      }
      return jobs.map((job) => {
        const metadata = job.catalog_metadata && typeof job.catalog_metadata === "object"
          ? job.catalog_metadata as Record<string, unknown> : {};
        const artist = typeof metadata.artist === "string" ? metadata.artist
          : typeof metadata.artistName === "string" ? metadata.artistName : null;
        const title = typeof metadata.title === "string" ? metadata.title
          : typeof metadata.trackTitle === "string" ? metadata.trackTitle : null;
        const reports = reportsByJob.get(String(job.id)) ?? {};
        return {
          jobId: String(job.id),
          status: String(job.status ?? "queued"),
          sourceType: typeof job.source_type === "string" ? job.source_type : null,
          filename: typeof job.original_filename === "string" ? job.original_filename : null,
          submittedAt: String(job.created_at),
          lastActivityAt: [String(job.created_at), typeof job.completed_at === "string" ? job.completed_at : null, lastActivityByJob.get(String(job.id)) ?? null].filter((value): value is string => Boolean(value)).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? String(job.created_at),
          completedAt: typeof job.completed_at === "string" ? job.completed_at : null,
          sample: { available: reports.sample !== undefined, ...(reports.sample !== undefined ? { version: reports.sample } : {}) },
          full: { available: reports.full !== undefined, ...(reports.full !== undefined ? { version: reports.full } : {}) },
          displayName: title,
          artistName: artist,
        };
      }).sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
    },
    async getAuditStatus(jobId) {
      const statusStartedAt = Date.now();
      const { data: job, error: jobError } = await admin.from("audit_jobs")
        .select("id,status,source_type,error_code,error_message,catalog_metadata").eq("id", jobId).maybeSingle();
      if (jobError) throw new Error("Unable to read audit status");
      if (!job) throw new Error("Audit job not found");

      const { data: events, error: eventError } = await admin.from("audit_events")
        .select("event_type,status,created_at,payload").eq("audit_job_id", jobId)
        .in("event_type", ["processing_claimed", "processing_started", "recognition", "catalog_ingestion", "sonic_dna", "evidence_reconciliation", "ar_assessment", "report_generated", "audit_completed", "catalog_links_submitted", "audit_failed", "provider_attempt", "assessment_section_completed"])
        .order("created_at", { ascending: false });
      if (eventError) throw new Error("Unable to read audit events");

      const orderedEvents = events ?? [];
      const submittedEvent = [...orderedEvents].reverse().find((event) => event.event_type === "catalog_links_submitted");
      const submittedPayload = submittedEvent?.payload as Record<string, unknown> | null;
      const catalogUrlsSubmitted = Array.isArray(submittedPayload?.submittedLinks)
        ? submittedPayload.submittedLinks.filter((value): value is string => typeof value === "string") : [];
      const catalogStatusMap = new Map<string, { platform: string; canonicalUrl: string; status: string; reason: string }>();
      for (const event of [...orderedEvents].reverse().filter((item) => item.event_type === "catalog_ingestion")) {
        const payload = event.payload as Record<string, unknown> | null;
        if (typeof payload?.platform !== "string" || typeof payload?.canonicalUrl !== "string") continue;
        catalogStatusMap.set(`${payload.platform}:${payload.canonicalUrl}`, {
          platform: payload.platform, canonicalUrl: payload.canonicalUrl,
          status: typeof payload.status === "string" ? payload.status : "recognized",
          reason: payload.status === "recognized" ? "Provider returned track metadata." : payload.status === "partial" ? "Provider returned incomplete metadata; some identity fields remain unresolved." : "Provider could not verify this submitted link.",
        });
      }
      const submittedCatalogSources = catalogUrlsSubmitted.length ? normalizeDspTrackLinks(catalogUrlsSubmitted).map((link) =>
        catalogStatusMap.get(`${link.platform}:${link.canonicalUrl}`) ?? {
          platform: link.platform, catalogId: link.catalogId, canonicalUrl: link.canonicalUrl,
          status: job.status === "completed" || job.status === "failed" ? "unavailable" : "pending",
          reason: "Provider lookup has not completed.",
        }) : [];
      // Public status evidence is limited to URLs the user actually submitted.
      // Automatic ISRC resolution remains available through field-level metadata
      // reconciliation and internal audit events, not as a submitted source.
      const catalogSources = submittedCatalogSources;

      const failureEvent = orderedEvents.find((event) => event.event_type === "audit_failed");
      const failurePayload = failureEvent?.payload as Record<string, unknown> | null;
      const currentStepIndex = getAuditProgressStep(orderedEvents, job.status);
      const progress = getAuditProgress(orderedEvents, job.status, typeof job.source_type === "string" ? job.source_type : null);

      // Only allowlisted provider metadata is exposed through the existing
      // per-job capability-token status endpoint. Never return prompt text,
      // provider response bodies, or cached section result payloads.
      const assessmentDiagnostics = {
        providerAttempts: orderedEvents
          .filter(event => event.event_type === "provider_attempt")
          .slice(0, 40)
          .reverse()
          .map(event => {
            const payload = event.payload as Record<string, unknown> | null;
            if (!payload) return null;
            const actualUsage = payload.actualUsage && typeof payload.actualUsage === "object"
              ? payload.actualUsage as Record<string, unknown> : null;
            const validationIssues = Array.isArray(payload.validationIssues)
              ? payload.validationIssues.slice(0, 12).flatMap(issue => {
                if (!issue || typeof issue !== "object") return [];
                const item = issue as Record<string, unknown>;
                return [{
                  code: typeof item.code === "string" ? item.code.slice(0, 64) : "unknown",
                  path: Array.isArray(item.path) ? item.path.filter(part => typeof part === "string").slice(0, 8) : [],
                }];
              }) : [];
            return {
              ...(typeof payload.provider === "string" ? { provider: payload.provider } : {}),
              ...(typeof payload.model === "string" ? { model: payload.model } : {}),
              ...(typeof payload.httpStatus === "number" ? { httpStatus: payload.httpStatus } : {}),
              ...(typeof payload.errorType === "string" ? { errorType: payload.errorType } : {}),
              ...(typeof payload.retryable === "boolean" ? { retryable: payload.retryable } : {}),
              ...(typeof payload.attempt === "number" ? { attempt: payload.attempt } : {}),
              ...(typeof payload.group === "string" ? { group: payload.group } : {}),
              ...(typeof payload.failureKind === "string" ? { failureKind: payload.failureKind } : {}),
              ...(typeof payload.failureClass === "string" ? { failureClass: payload.failureClass } : {}),
              ...(typeof payload.estimatedInputTokens === "number" ? { estimatedInputTokens: payload.estimatedInputTokens } : {}),
              ...(typeof payload.completionTokenBudget === "number" ? { completionTokenBudget: payload.completionTokenBudget } : {}),
              ...(typeof payload.finishReason === "string" ? { finishReason: payload.finishReason } : {}),
              ...(typeof payload.validationField === "string" ? { validationField: payload.validationField.slice(0, 160) } : {}),
              ...(typeof payload.validationRule === "string" ? { validationRule: payload.validationRule } : {}),
              ...(typeof payload.minimumWords === "number" ? { minimumWords: payload.minimumWords } : {}),
              ...(typeof payload.actualWords === "number" ? { actualWords: payload.actualWords } : {}),
              ...(typeof payload.minimumItems === "number" ? { minimumItems: payload.minimumItems } : {}),
              ...(typeof payload.actualItems === "number" ? { actualItems: payload.actualItems } : {}),
              ...(actualUsage ? { actualUsage: {
                status: actualUsage.status === "reported" ? "reported" : "unavailable",
                promptTokens: typeof actualUsage.promptTokens === "number" ? actualUsage.promptTokens : null,
                completionTokens: typeof actualUsage.completionTokens === "number" ? actualUsage.completionTokens : null,
                totalTokens: typeof actualUsage.totalTokens === "number" ? actualUsage.totalTokens : null,
              } } : {}),
              ...(validationIssues.length ? { validationIssues } : {}),
              createdAt: event.created_at,
            };
          })
          .filter(item => item !== null),
        completedSections: [...new Map([...orderedEvents].reverse()
          .filter(event => event.event_type === "assessment_section_completed")
          .flatMap(event => {
            const payload = event.payload as Record<string, unknown> | null;
            if (typeof payload?.group !== "string" || typeof payload.provider !== "string" || typeof payload.model !== "string") return [];
            return [[payload.group, { group: payload.group, provider: payload.provider, model: payload.model, createdAt: event.created_at }] as const];
          })).values()].slice(-9),
      };

      const { data: reports, error: reportError } = await admin.from("audit_reports")
        .select("tier,version,access_status").eq("audit_job_id", jobId).order("version", { ascending: false });
      if (reportError) throw new Error("Unable to read audit reports");
      const latest = new Map<string, { version: number; access_status: string }>();
      for (const report of reports ?? []) if (!latest.has(report.tier)) {
        latest.set(report.tier, { version: Number(report.version), access_status: String(report.access_status) });
      }
      const sample = latest.get("sample");
      const full = latest.get("full");
      const result = {
        jobId, status: job.status as "queued" | "processing" | "completed" | "failed", currentStepIndex, progress,
        errorCode: typeof job.error_code === "string" ? job.error_code : null,
        errorRetryable: typeof failurePayload?.retryable === "boolean" ? failurePayload.retryable : false,
        errorMessage: typeof job.error_message === "string" && job.error_message.startsWith("AI capacity reached for now") ? job.error_message
          : job.error_message === "GROQ_ASSESSMENT_TIMEOUT" ? "AI assessment: the Groq primary reached its six-minute allowance and the fallback chain could not complete the assessment. Please retry later."
          : typeof job.error_message === "string" && /^(?:Catalog lookup|Audio intake|Audio recognition|Sonic DNA|AI assessment|Sample report|Full report|Audit processing):/.test(job.error_message) ? job.error_message
          : job.status === "failed" ? "Audit processing: a required stage could not be completed. Please retry the audit." : null,
        sample: sample ? { available: sample.access_status === "available", version: sample.version } : { available: false },
        full: full ? { available: full.access_status === "available", version: full.version } : { available: false },
        catalogUrlsSubmitted, catalogSources, assessmentDiagnostics,
      };
      console.info(JSON.stringify({ event: "audit_status_read_completed", durationMs: Date.now() - statusStartedAt, queryCount: 3 }));
      return result;
    },
    async getAuditReport(jobId, tier, ownerId) {
      const { data: job, error: jobError } = await admin
        .from("audit_jobs")
        .select("id,owner_id")
        .eq("id", jobId)
        .maybeSingle();
      if (jobError) throw new Error(`Unable to read audit job: ${jobError.message}`);
      if (!job) throw new Error("Audit job not found");
      if (ownerId && job.owner_id !== ownerId) throw new Error("Audit job not found");

      const { data: reports, error: reportError } = await admin
        .from("audit_reports")
        .select("version,storage_path,content_type,access_status")
        .eq("audit_job_id", jobId)
        .eq("tier", tier)
        .order("version", { ascending: false })
        .limit(20);
      if (reportError) throw new Error(`Unable to read audit report: ${reportError.message}`);

      // Stored PDFs are immutable. If they predate the active renderer contract,
      // rebuild the requested tier from the original report input on first access.
      // This upgrades existing audits without rerunning audio analysis or changing evidence.
      const reportInput = await readAuditReportPayload(jobId, ownerId);
      if (reportInput !== null) {
        const { data: reportEvents, error: reportEventsError } = await admin.from("audit_events")
          .select("payload,created_at").eq("audit_job_id", jobId).eq("event_type", "report_generated")
          .order("created_at", { ascending: false }).limit(50);
        if (reportEventsError) throw new Error("Unable to inspect report renderer provenance");
        const latestTierEvent = (reportEvents ?? []).find(event => {
          const payload = event.payload as Record<string, unknown> | null;
          return payload?.tier === tier;
        });
        const latestTierPayload = latestTierEvent?.payload as Record<string, unknown> | null;
        if (latestTierPayload?.rendererVersion !== REPORT_RENDERER_VERSION) {
          const pdf = await ensurePdfReport(reportInput, tier);
          const digest = await sha256(pdf);
          const { data: latestReport, error: latestReportError } = await admin.from("audit_reports")
            .select("version").eq("audit_job_id", jobId).eq("tier", tier)
            .order("version", { ascending: false }).limit(1).maybeSingle();
          if (latestReportError) throw new Error("Unable to allocate refreshed report version");
          const version = (Number(latestReport?.version) || 0) + 1;
          const storagePath = `${jobId}/renderer-refresh-${REPORT_RENDERER_VERSION}-${randomUUID()}/${tier}.pdf`;
          const { error: uploadError } = await admin.storage.from("audit-reports").upload(
            storagePath, new Blob([new Uint8Array(pdf)], { type: "application/pdf" }),
            { contentType: "application/pdf", upsert: false },
          );
          if (uploadError) throw new Error(`Unable to upload refreshed ${tier} report: ${uploadError.message}`);
          const { error: insertError } = await admin.from("audit_reports").insert({
            audit_job_id: jobId, tier, version, access_status: "available",
            storage_path: storagePath, sha256: digest, content_type: "application/pdf",
          });
          if (insertError) {
            await admin.storage.from("audit-reports").remove([storagePath]);
            if (insertError.code !== "23505") throw new Error(`Unable to persist refreshed ${tier} report version: ${insertError.message}`);
            // A concurrent download may have refreshed the same tier first.
            return { bytes: pdf, contentType: "application/pdf", filename: `reson8-audit-${jobId}-${tier}-v${version}.pdf` };
          }
          const { error: eventError } = await admin.from("audit_events").insert({
            audit_job_id: jobId, event_type: "report_generated", status: "completed",
            payload: {
              tier, accessStatus: "available", sha256: digest, rendererVersion: REPORT_RENDERER_VERSION,
              ...(tier === "full" ? {
                reportInput: compactStoredReportReplayInput(reportInput as AuditReportInput),
                isrcCoverage: (reportInput as AuditReportInput).marketPlacement?.isrcCoverage ?? null,
                commercialStrategy: (reportInput as AuditReportInput).marketPlacement?.commercialStrategy ?? null,
              } : {}),
            },
          });
          if (eventError) {
            await admin.from("audit_reports").delete().eq("audit_job_id", jobId).eq("tier", tier).eq("version", version);
            await admin.storage.from("audit-reports").remove([storagePath]);
            throw new Error(`Unable to record refreshed ${tier} report renderer version`);
          }
          return { bytes: pdf, contentType: "application/pdf", filename: `reson8-audit-${jobId}-${tier}-v${version}.pdf` };
        }
      }

      let jsonFallback: Uint8Array | null = null;
      for (const report of reports ?? []) {
        const { data, error: downloadError } = await admin.storage
          .from("audit-reports")
          .download(report.storage_path);
        if (downloadError || !data) continue;
        const bytes = new Uint8Array(await data.arrayBuffer());
        if (isPdf(bytes)) {
          return {
            bytes, contentType: "application/pdf",
            filename: `reson8-audit-${jobId}-${tier}-v${report.version}.pdf`,
          };
        }
        if (!jsonFallback && (String(report.content_type).includes("json") || report.storage_path.endsWith(".json"))) {
          jsonFallback = bytes;
        }
      }

      const payload = jsonFallback ?? reportInput;
      if (payload !== null) {
        const bytes = await ensurePdfReport(payload, tier);
        return { bytes, contentType: "application/pdf", filename: `audit-report-${tier}.pdf` };
      }
      if (!reports?.length) throw new Error("Report not found");
      throw new Error("Unable to retrieve a compiled PDF or valid report payload");
    },
    async getAuditReportPayload(jobId, _tier, ownerId) {
      return readAuditReportPayload(jobId, ownerId);
    },
    async markFailed(jobId, claimToken, message, signal, errorCode = "processing_error") {
      await fencedStep(jobId, claimToken, "fail", {
        message,
        eventPayload: { errorCode, retryable: ["capacity", "timeout", "provider_unavailable", "malformed_output"].includes(errorCode) },
      }, signal);
      const { error } = await admin.from("audit_jobs")
        .update({ error_code: errorCode, error_message: message })
        .eq("id", jobId)
        .eq("status", "failed");
      if (error) throw new Error("Unable to persist structured audit failure code");
    },
    async recordProviderAttempt(jobId, attempt) {
      const { error } = await admin.from("audit_events").insert({
        audit_job_id: jobId,
        event_type: "provider_attempt",
        status: attempt.errorType === "none" ? "completed" : "failed",
        payload: {
          provider: attempt.provider,
          model: attempt.model,
          httpStatus: attempt.status,
          errorType: attempt.errorType,
          retryable: attempt.retryable,
          attempt: attempt.attempt,
          ...(attempt.group ? { group: attempt.group } : {}),
          ...(attempt.failureKind ? { failureKind: attempt.failureKind } : {}),
          ...(attempt.failureClass ? { failureClass: attempt.failureClass } : {}),
          ...(typeof attempt.estimatedInputTokens === "number" ? { estimatedInputTokens: attempt.estimatedInputTokens } : {}),
          ...(typeof attempt.completionTokenBudget === "number" ? { completionTokenBudget: attempt.completionTokenBudget } : {}),
          ...(typeof attempt.finishReason === "string" ? { finishReason: attempt.finishReason } : {}),
          ...(typeof attempt.validationField === "string" ? { validationField: attempt.validationField } : {}),
          ...(typeof attempt.validationRule === "string" ? { validationRule: attempt.validationRule } : {}),
          ...(typeof attempt.minimumWords === "number" ? { minimumWords: attempt.minimumWords } : {}),
          ...(typeof attempt.actualWords === "number" ? { actualWords: attempt.actualWords } : {}),
          ...(typeof attempt.minimumItems === "number" ? { minimumItems: attempt.minimumItems } : {}),
          ...(typeof attempt.actualItems === "number" ? { actualItems: attempt.actualItems } : {}),
          ...(attempt.actualUsage ? { actualUsage: attempt.actualUsage } : {}),
          ...(attempt.validationIssues ? { validationIssues: attempt.validationIssues } : {}),
        },
      });
      if (error) throw new Error("Unable to persist provider attempt diagnostic");
    },
  };
}
