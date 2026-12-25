import { createAudioDecoder } from "../audio/decoder.js";
import { createRecognitionSample } from "../audio/recognition-sample.js";
import { AuddClient } from "../providers/audd/client.js";
import { getAssessmentProviderReadiness, providerDecision } from "../providers/provider-policy.js";
import { collectCatalogMetadata } from "../providers/dsp/catalog.js";
import { discoverPlaylistCandidates } from "../providers/dsp/playlist-discovery.js";
import { isRelevantExternalResearchItem, researchArtistAndRelease } from "../providers/research/web-research.js";
import { DEFAULT_GROQ_MODEL, GeminiClient, GroqClient, GROQ_RECOVERY_ASSESSMENT_TIMEOUT_MS, type ProviderAttemptDiagnostic } from "../providers/groq/client.js";
import { ensurePdfReport } from "../reports/pdf-output.js";
import { createSupabaseAuditStore } from "../integrations/supabase-audit-store.js";
import { processAuditJob, type AuditProcessorDependencies } from "./process-audit-job.js";
import { createResumableAssessmentSectionCache, runAssessmentProviderChain } from "./assessment-provider-chain.js";
import { runQueueWorkerLoop } from "./worker-loop.js";
import { withAbortTimeout } from "./with-abort-timeout.js";
import { startRenderFreeServiceKeepalive } from "./render-free-service-keepalive.js";
import { AUDIT_QUEUE_POLL_INTERVAL_MS } from "./queue-timing.js";
import { buildListeningCalibrationProfile, formatListeningCalibrationContext } from "../learning/listening-calibration.js";

const POLL_INTERVAL_MS = AUDIT_QUEUE_POLL_INTERVAL_MS;
const HEARTBEAT_INTERVAL_MS = 45_000;
const HEARTBEAT_TIMEOUT_MS = 10_000;
const SHUTDOWN_JOB_ABORT_TIMEOUT_MS = 18_000;

export function externalResearchCacheMatchesGenre(cachedGenre: unknown, currentGenre: unknown): boolean {
  const normalize = (value: unknown): string => typeof value === "string"
    ? value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    : "";
  return normalize(cachedGenre) === normalize(currentGenre);
}

export function safeFailureCategory(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/preflight_budget|PROVIDER_PROMPT_BUDGET_EXCEEDED|GROQ_PROMPT_BUDGET_EXCEEDED/i.test(message)) return "preflight_budget";
  if (/completion_truncated/i.test(message)) return "completion_truncated";
  if (/threshold_violation/i.test(message)) return "threshold_violation";
  if (/malformed_output|HTTP 400|json_validate_failed/i.test(message)) return "malformed_output";
  if (/capacity_or_503|HTTP 503|HTTP 429|capacity/i.test(message)) return "capacity_or_503";
  if (/ASSESSMENT_PROVIDER_CHAIN_FAILED/i.test(message)) return "provider_chain_failed";
  if (/HTTP 402|payment required|insufficient credits|billing required/i.test(message)) return "billing_required";
  if (/capacity|429|daily.limit|TPD/i.test(message)) return "capacity";
  if (/timed out|ETIMEDOUT/i.test(message)) return "timeout";
  if (/json_validate_failed|failed to validate JSON|failed Zod validation/i.test(message)) return "json_validation";
  if (/HTTP 413/i.test(message)) return "request_too_large";
  if (/HTTP 5\d\d|network|fetch failed|ECONNRESET/i.test(message)) return "transient_provider_error";
  if (/HTTP 401|HTTP 403/i.test(message)) return "authentication";
  return "provider_error";
}

export async function processNextQueuedAudit(signal?: AbortSignal): Promise<{ jobId: string; status: "completed" | "failed" } | null> {
  if (signal?.aborted) return null;
  const store = createSupabaseAuditStore();
  if (signal?.aborted) return null;
  // Groq is primary and Gemini is the sole automatic fallback. Ollama billing
  // is intentionally not part of the production assessment chain.
  const readiness = getAssessmentProviderReadiness();
  if (!readiness.some((provider) => (provider.provider === "groq" || provider.provider === "gemini") && provider.usable)) {
    console.error(JSON.stringify({ worker: "audit", event: "provider_chain_unavailable", code: "AI_PROVIDERS_UNAVAILABLE", providers: readiness.map(({ provider, model, reason }) => ({ provider, model, reason })) }));
    throw new Error("AI_PROVIDERS_UNAVAILABLE: no enabled assessment provider has usable credentials");
  }
  const groq = readiness.find((provider) => provider.provider === "groq")?.usable ? new GroqClient() : null;
  const groqRecovery = readiness.find((provider) => provider.provider === "groq")?.usable
    ? new GroqClient(undefined, undefined, undefined, undefined, undefined, GROQ_RECOVERY_ASSESSMENT_TIMEOUT_MS)
    : null;
  const gemini = readiness.find((provider) => provider.provider === "gemini")?.usable ? new GeminiClient() : null;
  let job: Awaited<ReturnType<typeof store.claimNextQueuedJob>>;
  try {
    await store.failExpiredProcessingJobs?.();
    job = await store.claimNextQueuedJob();
  } catch (error) {
    console.error(JSON.stringify({
      worker: "audit",
      event: "queue_claim_failed",
      retryInMs: POLL_INTERVAL_MS,
      error: error instanceof Error ? error.message : String(error),
    }));
    throw error;
  }
  if (!job) return null;
  if (signal?.aborted) {
    console.info(JSON.stringify({
      worker: "audit",
      jobId: job.id,
      event: "claimed_job_deferred_for_shutdown",
    }));
    return null;
  }

  const auddDecision = providerDecision("audd");
  const auddConfigured = Boolean(process.env.AUDD_API || process.env.AUDD_API_TOKEN);
  const recognitionProviderStatus = !auddDecision.enabled
    ? "disabled" as const
    : auddConfigured ? "available" as const : "not_configured" as const;
  const audd = recognitionProviderStatus === "available" ? new AuddClient() : null;
  const decoder = createAudioDecoder();
  const stopKeepalive = startRenderFreeServiceKeepalive({ jobId: job.id });

  const deps: AuditProcessorDependencies = {
    recognitionProviderStatus,
    getJob: async () => ({
      id: job.id,
      ownerId: job.ownerId,
      sourceAudioPath: job.sourceAudioPath,
      mimeType: job.mimeType,
      sourceType: job.sourceType,
      catalogUrl: job.catalogUrl,
      catalogUrls: job.catalogUrls,
      status: "processing",
      claimToken: job.claimToken,
      leaseExpiresAt: job.leaseExpiresAt,
      workerId: job.workerId,
    }),
    getHumanKeyReview: (jobId) => store.getHumanKeyReview(jobId),
    markProcessing: async (jobId, claimToken, signal) => store.markProcessing(jobId, claimToken, signal),
    downloadMaster: async (path, signal) => store.downloadMaster(path, signal),
    createRecognitionSample: audd
      ? (master, mimeType, signal) => createRecognitionSample(master, mimeType, signal)
      : async () => new Uint8Array(),
    recognize: (sample, signal) => audd ? audd.recognize(sample, signal) : Promise.resolve({ matched: false }),
    recognizeUrl: (url, signal) => audd ? audd.recognizeUrl(url, signal) : Promise.resolve({ matched: false }),
    collectCatalogMetadata: (url, signal) => collectCatalogMetadata(url, signal),
    discoverPlaylists: (input, signal) => discoverPlaylistCandidates(input, {}, signal),
    researchExternalContext: async (artist, title, signal, genre) => {
      const cached = artist ? await store.loadExternalResearchMemory(artist, title) : null;
      if (cached) {
        // Refresh public context on each audit. A prior genre-specific cache is
        // never merged into a new audit whose research cue has changed.
        const cacheGenreMatches = externalResearchCacheMatchesGenre(cached.query.genre, genre);
        const freshResearch = await researchArtistAndRelease({ artist, title, genre, signal, sources: ["wikipedia", "lastfm"] });
        const researchIdentity = { artist, title, genre: genre ?? null };
        const cachedItems = cacheGenreMatches
          ? cached.items.filter(item => isRelevantExternalResearchItem(item, researchIdentity))
          : [];
        const freshItems = freshResearch.items.filter(item => isRelevantExternalResearchItem(item, researchIdentity));
        const bySourceUrl = new Map<string, (typeof freshResearch.items)[number]>();
        for (const item of [...freshItems, ...cachedItems]) {
          if (!bySourceUrl.has(item.sourceUrl)) bySourceUrl.set(item.sourceUrl, item);
        }
        const items = [...bySourceUrl.values()].slice(0, 4);
        const limitations = freshResearch.limitations;
        return {
          ...freshResearch,
          status: items.length === 0 ? "unavailable" as const : limitations.length ? "partial" as const : "available" as const,
          items,
          limitations,
          cacheStatus: cacheGenreMatches ? "hit" as const : "miss" as const,
        };
      }
      const research = await researchArtistAndRelease({ artist, title, genre, signal });
      if (research.items.length && artist) {
        try {
          await store.saveExternalResearchMemory(job.id, job.claimToken, artist, title, research, signal);
        } catch (error) {
          if (signal?.aborted) throw signal.reason;
          if (error instanceof Error && error.message === "AUDIT_LEASE_LOST") throw error;
          console.warn(JSON.stringify({ worker: "audit", jobId: job.id, event: "external_research_memory_write_failed", errorName: error instanceof Error ? error.name : "UnknownError" }));
        }
      }
      return { ...research, cacheStatus: "miss" };
    },
    saveRecognition: async (jobId, _claimToken, recognition, signal) => store.saveRecognition(jobId, _claimToken, recognition, signal),
    saveSonicDna: async (jobId, _claimToken, dna, signal) => store.saveSonicDna(jobId, _claimToken, dna, signal),
    saveEvidence: async (jobId, _claimToken, recognition, reconciliation, metadata, signal, metadataSources) =>
      store.saveEvidence(jobId, _claimToken, recognition, reconciliation, metadata, signal, metadataSources),
    saveCatalogMetadata: async (jobId, _claimToken, metadata, signal) => store.saveCatalogMetadata(jobId, _claimToken, metadata, signal),
    saveCatalogFailure: async (jobId, _claimToken, link, error, signal) =>
      store.saveCatalogFailure(jobId, _claimToken, link, error, signal),
    saveIsrcLookupOutcome: async (jobId, _claimToken, isrc, outcome, signal) =>
      store.saveIsrcLookupOutcome(jobId, _claimToken, isrc, outcome, signal),
    decode: async (bytes, _mimeType, signal) => decoder.decode(bytes, signal),
    generateAssessment: async (input, signal) => {
      // Load advisory calibration only once the claimed job has entered its
      // normal processing/heartbeat lifecycle. A slow learning query must not
      // delay shutdown handling or leave a claimed job without lease renewal.
      let listeningCalibrationContext = formatListeningCalibrationContext(buildListeningCalibrationProfile([]));
      try {
        listeningCalibrationContext = formatListeningCalibrationContext(
          await (store.loadListeningCalibrationProfile
            ? store.loadListeningCalibrationProfile()
            : Promise.resolve(buildListeningCalibrationProfile([]))),
        );
      } catch (error) {
        // Learning is advisory and must never prevent an audit from running.
        console.warn(JSON.stringify({
          worker: "audit", jobId: job.id, event: "listening_calibration_unavailable",
          errorName: error instanceof Error ? error.name : "UnknownError",
        }));
      }
      if (signal?.aborted) throw signal.reason ?? new Error("AUDIT_ABORTED");
      const groqModel = process.env.GROQ_MODEL ?? DEFAULT_GROQ_MODEL;
      const sectionCache = createResumableAssessmentSectionCache({
        load: (group, provider, model) => store.loadAssessmentSectionGroup(job.id, group, provider, model),
        save: (group, result, provider, model) => store.saveAssessmentSectionGroup(job.id, job.claimToken, group, result, provider, model, signal),
      }, groqModel);
      const assessmentInput = {
        ...input,
        evidence: { ...input.evidence, listeningCalibrationContext },
        recordProviderAttempt: (attempt: ProviderAttemptDiagnostic) => store.recordProviderAttempt(job.id, attempt),
        loadCompletedSectionGroup: sectionCache.loadCompletedSectionGroup,
        saveCompletedSectionGroup: sectionCache.saveCompletedSectionGroup,
      };
      const providers = [
        // Keep the complete Groq retry/escalation sequence inside one client so
        // calibrated prompt usage, completion escalation and the TPM wait state
        // survive until the next dispatch. Each provider window is bounded
        // (Groq six minutes, Gemini eight minutes) inside the shared 15-minute
        // assessment-stage deadline. A Gemini 503 exits immediately, allowing
        // the cached Groq recovery pass to use the remaining stage budget.
        { provider: "groq" as const, model: groqModel, client: groq },
        // Gemini remains the first fallback after Groq exhausts its bounded window.
        { provider: "gemini" as const, model: readiness.find((item) => item.provider === "gemini")?.model ?? "gemini-3.5-flash-lite", client: gemini },
        // If Gemini is capacity-unavailable (503), its client fails fast. Re-enter
        // Groq with the same validated section cache so only unfinished groups run.
        // Give the resumed Groq pass eight minutes: the first six-minute primary
        // window has already elapsed, Gemini exits immediately on HTTP 503, and
        // this leaves one minute inside the shared 15-minute stage for finalization.
        {
          provider: "groq" as const,
          model: groqModel,
          client: groqRecovery,
          shouldAttempt: (previousError: unknown) => previousError instanceof Error && /HTTP 503/.test(previousError.message),
        },
      ];
      const assessment = await runAssessmentProviderChain(providers, assessmentInput, signal, {
        onSkipped: async (candidate) => {
          const status = readiness.find((item) => item.provider === candidate.provider);
          await store.recordProviderAttempt(job.id, {
            provider: candidate.provider, model: candidate.model, status: null,
            errorType: status?.reason === "daily_capacity" ? "capacity" : status?.reason === "auth_error" ? "auth" : "provider_unavailable",
            retryable: false, attempt: 1,
          });
          console.info(JSON.stringify({ worker: "audit", jobId: job.id, event: "provider_skipped", provider: candidate.provider, model: candidate.model, reason: status?.reason ?? "not_configured" }));
        },
        onFailure: (candidate, error) => {
          console.warn(JSON.stringify({ worker: "audit", jobId: job.id, event: "provider_fallback", provider: candidate.provider, model: candidate.model, reason: safeFailureCategory(error) }));
        },
      });
      assessment.generationProvenance.fieldGroupProviders = sectionCache.getFieldGroupProviders();
      return assessment;
    },
    saveAssessment: async (jobId, _claimToken, assessment, signal) => store.saveAssessment(jobId, _claimToken, assessment, signal),
    generateReport: ensurePdfReport,
    saveReport: async (jobId, _claimToken, tier, pdf, reportInput, signal) => store.saveReport(jobId, _claimToken, tier, pdf, reportInput, signal),
    markCompleted: async (jobId, _claimToken, signal) => store.markCompleted(jobId, _claimToken, signal),
    markFailed: async (jobId, _claimToken, message, signal, errorCode) => store.markFailed(jobId, _claimToken, message, signal, errorCode),
    onStageFailure: (diagnostic) => {
      console.error(JSON.stringify({
        worker: "audit",
        jobId: job.id,
        event: "audit_stage_failed",
        ...diagnostic,
      }));
    },
  };

  const leaseController = new AbortController();
  let shutdownAbortTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeatPromise: Promise<void> | null = null;
  let heartbeatStopped = false;
  const heartbeatAbortController = new AbortController();
  let leaseLost: Error | null = null;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stopHeartbeatNow = () => {
    heartbeatStopped = true;
    heartbeatAbortController.abort(new Error("AUDIT_HEARTBEAT_STOPPED"));
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = undefined;
    }
  };

  const abortActiveJobAfterDrain = () => {
    stopHeartbeatNow();
    if (shutdownAbortTimer) return;
    shutdownAbortTimer = setTimeout(() => {
      leaseController.abort(new Error("AUDIT_SHUTDOWN_DRAIN_TIMEOUT"));
    }, SHUTDOWN_JOB_ABORT_TIMEOUT_MS);
    shutdownAbortTimer.unref?.();
  };
  const onShutdown = () => abortActiveJobAfterDrain();
  if (signal?.aborted) onShutdown();
  else signal?.addEventListener("abort", onShutdown, { once: true });

  const heartbeatTick = () => {
    if (heartbeatStopped || heartbeatPromise || leaseLost) return;
    heartbeatPromise = (async () => {
      try {
        await withAbortTimeout(
          (timeoutSignal) => store.renewLease(
            job.id,
            job.claimToken,
            AbortSignal.any([timeoutSignal, heartbeatAbortController.signal]),
          ),
          HEARTBEAT_TIMEOUT_MS,
          "AUDIT_HEARTBEAT_TIMEOUT",
        );
      } catch (error) {
        if (heartbeatStopped) return;
        leaseLost = new Error("AUDIT_LEASE_LOST", { cause: error });
        stopHeartbeatNow();
        leaseController.abort(leaseLost);
        console.error(JSON.stringify({
          worker: "audit",
          jobId: job.id,
          event: "lease_lost",
          reason: error instanceof Error ? error.message : String(error),
        }));
      }
    })().finally(() => { heartbeatPromise = null; });
  };
  if (!heartbeatStopped) {
    heartbeat = setInterval(heartbeatTick, HEARTBEAT_INTERVAL_MS);
    heartbeat.unref();
  }

  const stopHeartbeat = async () => {
    stopHeartbeatNow();
    if (heartbeatPromise) await heartbeatPromise;
    if (leaseLost) throw leaseLost;
  };
  deps.stopHeartbeat = stopHeartbeat;
  deps.signal = leaseController.signal;

  try {
    const result = await processAuditJob(job.id, deps);
    if (leaseController.signal.aborted) {
      const reason = leaseController.signal.reason;
      throw leaseLost ?? (reason instanceof Error ? reason : new Error("AUDIT_LEASE_LOST"));
    }
    return { jobId: job.id, ...result };
  } finally {
    stopKeepalive();
    stopHeartbeatNow();
    if (shutdownAbortTimer) clearTimeout(shutdownAbortTimer);
    signal?.removeEventListener("abort", onShutdown);
    if (heartbeatPromise) await heartbeatPromise;
  }
}

export async function runAuditQueueWorker(signal: AbortSignal): Promise<void> {
  console.log(JSON.stringify({ worker: "audit", status: "started", pollIntervalMs: POLL_INTERVAL_MS }));
  await runQueueWorkerLoop({
    processNext: async () => {
      const result = await processNextQueuedAudit(signal);
      if (result) {
        console.log(JSON.stringify({ worker: "audit", result }));
      }
    },
    signal,
    pollIntervalMs: POLL_INTERVAL_MS,
    onError: (error) => {
      console.error(JSON.stringify({
        worker: "audit",
        event: "worker_cycle_failed",
        retryInMs: POLL_INTERVAL_MS,
        error: error instanceof Error ? error.message : String(error),
      }));
    },
    stopOnError: (error) => error instanceof Error && error.message.startsWith("AI_PROVIDERS_UNAVAILABLE"),
  });
}
