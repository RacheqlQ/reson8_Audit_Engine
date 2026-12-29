import type { AuditRecognition } from "../providers/audd/normalize.js";
import type { CatalogMetadata } from "../providers/dsp/catalog.js";
import type { ExternalResearchResult } from "../providers/research/web-research.js";
import type { ArAssessment } from "../providers/groq/client.js";
import type { HumanKeyReview } from "../audio/tonal-resolution.js";
import type { AuditReportInput, AuditReportTier } from "../reports/generate-audit-report.js";
import { isPdf } from "../reports/pdf-output.js";
import { analyzePcm, SONIC_DNA_ANALYSIS_VERSION, type SonicDnaFeatures } from "../audio/sonic-dna.js";
import { AUDIO_DECODER_VERSION } from "../audio/decoder.js";
import { parseRealMasterAuditContract, buildUnavailableMetric, requireRealMasterInput, type RealMasterAuditContract } from "../audio/real-master-contract.js";
import { fuseGenreEvidence, type ProviderGenreTags } from "../genre/fusion.js";
import { DEFAULT_GENRE_MODEL } from "../genre/model.js";
import type { TrackIdentity } from "../metadata/MetadataEngine.js";
import { metadataEvidenceStatus, metadataFieldStatuses, reconcileMetadata, type MetadataReconciliation } from "../metadata/ReconciliationEngine.js";
import { readAudioTags } from "../metadata/audio-tags.js";
import { normalizeDspTrackLinks } from "../providers/dsp/intake.js";
import { collectDspMetadata, type DspMetadataResult } from "../providers/dsp/registry.js";
import { collectIsrcCatalogMetadata, type IsrcCatalogLookup, type IsrcProviderOutcome } from "../providers/dsp/isrc-catalog.js";
import type { PlaylistDiscoveryInput, PlaylistDiscoveryResult } from "../providers/dsp/playlist-discovery.js";
import { normalizeIsrc } from "../providers/musicbrainz/client.js";
import { providerDecision } from "../providers/provider-policy.js";
import { getDspCapability } from "../providers/dsp/capabilities.js";
import { LastFmMetricsClient } from "../providers/lastfm/metrics.js";
import { ListenBrainzClient } from "../providers/listenbrainz/client.js";
import { ChartmetricClient } from "../providers/chartmetric/client.js";
import { MusicBrainzCreditsClient } from "../providers/musicbrainz/credits.js";
import { buildArtistProjection, matchesArtistChannelTitle, normalizeContributorCredits, rankPlacementOpportunities, type EvidenceRecord, type PlacementCandidate } from "../intelligence/artist-intelligence.js";
import { getAuditSourceReadinessError } from "../audio/master-audio-evidence.js";
import { buildMarketPlacementPlan, buildPlaylistMoodContext } from "../strategy/market-placement.js";
import { resolveMarketingLifecycle } from "../strategy/release-lifecycle.js";
import { sha256 } from "./content-hash.js";
import { withAbortTimeout } from "./with-abort-timeout.js";

export interface AuditJobRecord {
  id: string;
  ownerId: string | null;
  sourceAudioPath: string | null;
  mimeType: string | null;
  filename?: string | null;
  sourceType: "master" | "dsp_link" | "combined";
  catalogUrl: string | null;
  catalogUrls?: string[];
  status: "queued" | "processing" | "completed" | "failed";
  claimToken: string;
  leaseExpiresAt: string;
  workerId: string;
}

export interface AuditProcessorDependencies {
  getJob(jobId: string, signal?: AbortSignal): Promise<AuditJobRecord | null>;
  getHumanKeyReview?(jobId: string): Promise<HumanKeyReview | null>;
  markProcessing(jobId: string, claimToken: string, signal?: AbortSignal): Promise<void>;
  collectCatalogMetadata(url: string, signal?: AbortSignal): Promise<CatalogMetadata>;
  collectIsrcCatalogMetadata?(isrc: string, signal?: AbortSignal): Promise<IsrcCatalogLookup>;
  saveIsrcLookupOutcome?(jobId: string, claimToken: string, isrc: string, outcome: IsrcProviderOutcome, signal?: AbortSignal): Promise<void>;
  discoverPlaylists?(input: PlaylistDiscoveryInput, signal?: AbortSignal): Promise<PlaylistDiscoveryResult>;
  researchExternalContext?(artist: string | null, title: string | null, signal?: AbortSignal, genre?: string | null): Promise<ExternalResearchResult>;
  recognizeUrl(url: string, signal?: AbortSignal): Promise<AuditRecognition>;
  recognitionProviderStatus?: "available" | "disabled" | "not_configured";
  downloadMaster(path: string, signal?: AbortSignal): Promise<Uint8Array>;
  createRecognitionSample(master: Uint8Array, mimeType: string, signal?: AbortSignal): Promise<Uint8Array>;
  recognize(sample: Uint8Array, signal?: AbortSignal): Promise<AuditRecognition>;
  saveRecognition(jobId: string, claimToken: string, recognition: AuditRecognition, signal?: AbortSignal): Promise<void>;
  saveEvidence(jobId: string, claimToken: string, recognition: AuditRecognition, reconciliation: MetadataReconciliation, metadata?: CatalogMetadata, signal?: AbortSignal, metadataSources?: readonly CatalogMetadata[]): Promise<void>;
  saveCatalogMetadata(jobId: string, claimToken: string, metadata: CatalogMetadata, signal?: AbortSignal): Promise<void>;
  saveCatalogFailure?(
    jobId: string,
    claimToken: string,
    link: DspMetadataResult["link"],
    error: string,
    signal?: AbortSignal,
  ): Promise<void>;
  decode(bytes: Uint8Array, mimeType?: string, signal?: AbortSignal): Promise<{ samples: Float32Array; sampleRate: number; channels: number; loudnessLufs?: number | null; loudnessRangeLu?: number | null; truePeakDbfs?: number | null }>;
  saveSonicDna(jobId: string, claimToken: string, dna: SonicDnaFeatures, signal?: AbortSignal): Promise<void>;
  generateAssessment(input: {
    evidence: Record<string, unknown>;
    sonicDna: Record<string, unknown> | null;
    catalogMetadata?: Record<string, unknown> | null;
  }, signal?: AbortSignal): Promise<ArAssessment>;
  saveAssessment(jobId: string, claimToken: string, assessment: ArAssessment, signal?: AbortSignal): Promise<void>;
  generateReport(input: AuditReportInput, tier: AuditReportTier, signal?: AbortSignal): Promise<Uint8Array>;
  saveReport(jobId: string, claimToken: string, tier: AuditReportTier, pdf: Uint8Array, reportInput?: AuditReportInput, signal?: AbortSignal): Promise<void>;
  markCompleted(jobId: string, claimToken: string, signal?: AbortSignal): Promise<void>;
  markFailed(jobId: string, claimToken: string, message: string, signal?: AbortSignal, errorCode?: AuditFailureCode): Promise<void>;
  stopHeartbeat?(): Promise<void>;
  signal?: AbortSignal;
  onStageFailure?(diagnostic: AuditStageFailureDiagnostic): void;
}


function sanitizeProviderIdentifiers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeProviderIdentifiers);
  if (!value || typeof value !== "object") return value;
  const source = String((value as Record<string, unknown>).source
    ?? (value as Record<string, unknown>).platform
    ?? (value as Record<string, unknown>).provider ?? "").toLowerCase();
  const spotifySourced = source === "spotify";
  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (spotifySourced && /^(?:sourceId|sourceUrl|source_id|source_url|catalogId|catalog_id|canonicalUrl|canonical_url|spotifyId)$/i.test(key)) continue;
    if (typeof item === "string" && /^(?:sourceUrl|source_url|canonicalUrl|canonical_url|url)$/i.test(key)
        && /(?:open\.spotify\.com|spotify\.com\/track)/i.test(item)) continue;
    output[key] = sanitizeProviderIdentifiers(item);
  }
  return output;
}

function leaseLostError(signal?: AbortSignal): Error {
  return signal?.reason instanceof Error ? signal.reason : new Error("AUDIT_LEASE_LOST");
}

function assertLeaseActive(deps: AuditProcessorDependencies): void {
  if (deps.signal?.aborted) throw leaseLostError(deps.signal);
}

/** Choose a useful research cue without allowing a generic Pop tag to mask a
 * more informative source tag or a clearly provisional audio-derived family. */
export function selectExternalResearchGenreCue(input: {
  catalogGenres: readonly (string | null | undefined)[];
  fusedGenres: readonly (string | null | undefined)[];
  audioGenre?: { status?: string; primaryGenre?: string | null } | null;
}): string | null {
  const isSpecific = (value: string): boolean => Boolean(value.trim())
    && !/^(?:pop|popular music|music|unknown|other)$/i.test(value.trim());
  const candidates = [...input.catalogGenres, ...input.fusedGenres]
    .flatMap(value => typeof value === "string" ? [value.trim()] : [])
    .filter(isSpecific);
  if (candidates.length) return candidates[0]!;
  const audioGenre = input.audioGenre;
  return audioGenre?.status === "PROVISIONAL" && typeof audioGenre.primaryGenre === "string"
    && isSpecific(audioGenre.primaryGenre) ? audioGenre.primaryGenre : null;
}

/**
 * A master-audio audit must execute the in-process arrangement/vocal analysis.
 * An explicitly disabled or omitted analysis is not a successful abstention:
 * it is a missing required stage and must not produce a completed report.
 * INS UFFICIENT_SIGNAL remains a valid measured/abstained outcome.
 */
export function assertMasterArrangementAnalysisExecuted(
  dna: Pick<SonicDnaFeatures, "vocalArrangementAnalysis">,
): void {
  const analysis = dna.vocalArrangementAnalysis;
  const arrangement = analysis?.arrangementAnalysis;
  const hasArrangementTimeline = Boolean(
    arrangement
    && arrangement.status === "INFERRED_PROVISIONAL"
    && Number.isFinite(arrangement.durationSec)
    && arrangement.durationSec > 0
    && Array.isArray(arrangement.sections)
    && arrangement.sections.length > 0
    && Array.isArray(arrangement.transitions),
  );
  // A genuine short/invalid PCM abstention is still a completed analysis
  // attempt. Accept it only when the mixed-master path ran, emitted the
  // canonical observation-only diagnostics record, and explicitly recorded
  // the short-signal reason. Disabled, memory-budget-rejected, and NOT_RUN
  // paths must not be mistaken for a successful arrangement assessment.
  const explicitShortSignalAbstention = Boolean(
    analysis
    && analysis.provenance === "SIGNAL_DERIVED_NO_STEM_WORKER"
    && analysis.analysisStatus === "INSUFFICIENT_SIGNAL"
    && analysis.analysisMode === "MIXED_MASTER_ONLY"
    && analysis.analysisWindowCount === 0
    && analysis.diagnostics?.observationOnly === true
    && typeof analysis.analysisReason === "string"
    && /Insufficient PCM duration or sample rate for windowed vocal-band analysis\./.test(analysis.analysisReason),
  );
  if (!analysis || analysis.analysisStatus === "NOT_ANALYSED" || analysis.analysisMode === "NOT_RUN"
    || (!hasArrangementTimeline && !explicitShortSignalAbstention)) {
    throw new Error("ARRANGEMENT_ANALYSIS_NOT_EXECUTED");
  }
}

export const AI_ASSESSMENT_STAGE_TIMEOUT_MS = 15 * 60_000;
export const AUDIT_JOB_DEADLINE_MS = 20 * 60_000;

export type AuditFailureCode = "prompt_budget_exceeded" | "capacity" | "auth" | "malformed_output" | "timeout" | "provider_unavailable" | "processing_error";

export interface AuditStageFailureDiagnostic {
  stage: string;
  failureCode: AuditFailureCode;
  errorName: string;
  timedOut: boolean;
  errorCode: string;
  failureDetail?: string;
  stackFingerprint: string;
  stackFrames: string[];
  durationMs?: number;
}

function safeAuditErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const causeMessage = error instanceof Error && error.cause instanceof Error ? error.cause.message : "";
  if (/GROQ_ASSESSMENT_TIMEOUT|timed out|timeout|ETIMEDOUT/i.test(causeMessage)) return "AI_PROVIDER_TIMEOUT";
  const known: Array<[RegExp, string]> = [
    [/Full report content cannot fit the approved 12-page V2 allocation/i, "PDF_FULL_REPORT_ALLOCATION_UNFIT"],
    [/Full report section heading exceeds its allocated v2 page/i, "PDF_FULL_REPORT_HEADING_OVERFLOW"],
    [/Full report content exceeds its existing page allocation/i, "PDF_FULL_REPORT_CONTENT_OVERFLOW"],
    [/A&R Notes decision context exceeds its reserved page area/i, "PDF_AR_NOTES_CONTEXT_OVERFLOW"],
    [/Report v2 narrative page content exceeds safe footer clearance/i, "PDF_NARRATIVE_CONTENT_OVERFLOW"],
    [/Report v2 page content exceeds available A4 space/i, "PDF_PAGE_CONTENT_OVERFLOW"],
    [/Chart data reconciliation failed/i, "PDF_CHART_RECONCILIATION_FAILED"],
    [/Evidence charts cannot fit safely/i, "PDF_EVIDENCE_CHART_LAYOUT_OVERFLOW"],
    [/Identity reconciliation cell exceeds its row/i, "PDF_IDENTITY_TABLE_OVERFLOW"],
    [/Report v2 renderer did not return a PDF/i, "PDF_RENDERER_INVALID_OUTPUT"],
    [/Report JSON payload does not contain a valid audit report input/i, "PDF_REPORT_INPUT_INVALID"],
    [/Report source is neither a PDF nor valid JSON/i, "PDF_REPORT_SOURCE_INVALID"],
    [/PROVIDER_PROMPT_BUDGET_EXCEEDED|preflight_budget/i, "AI_PROVIDER_PREFLIGHT_BUDGET_EXCEEDED"],
    [/completion_truncated/i, "AI_PROVIDER_COMPLETION_TRUNCATED"],
    [/threshold_violation/i, "AI_PROVIDER_THRESHOLD_VIOLATION"],
    [/malformed_output|HTTP 400|json_validate_failed/i, "AI_PROVIDER_MALFORMED_OUTPUT"],
    [/capacity_or_503|HTTP 503|HTTP 429/i, "AI_PROVIDER_CAPACITY_EXHAUSTED"],
    [/HTTP 402|payment required|insufficient credits|billing required/i, "AI_PROVIDER_BILLING_REQUIRED"],
    [/Maximum call stack size exceeded|too many arguments|Maximum call stack/i, "PDF_RENDERER_ARGUMENT_LIMIT"],
    [/WinAnsi|cannot encode|encode.*character|glyph/i, "PDF_FONT_ENCODING_ERROR"],
  ];
  return known.find(([pattern]) => pattern.test(message))?.[1] ?? "UNCLASSIFIED_STAGE_ERROR";
}

function safeAuditFailureDetail(error: unknown): string | undefined {
  const message = error instanceof Error ? error.message : "";
  const safePatterns: Array<[RegExp, string]> = [
    [/^Evidence charts cannot fit safely on (.+)$/i, "Evidence chart did not fit on the $1 page."],
    [/^Report v2 narrative page content exceeds safe footer clearance: (.+)$/i, "Narrative content exceeded the safe footer area on the $1 page."],
    [/^Report v2 page content exceeds available A4 space: (.+)$/i, "Content exceeded the safe A4 area on the $1 page."],
    [/^Identity reconciliation cell exceeds its row: ([^/]+) \/ (.+)$/i, "Identity table cell overflow: $1 / $2."],
    [/^Report chart evidence integrity failed for ([^:]+):/i, "Chart evidence integrity failed for $1."],
    [/^Chart data reconciliation failed:/i, "Chart data reconciliation failed."],
    [/^Report section configuration does not match the approved (sample|full) page allocation\.$/i, "Report section/page allocation mismatch for the $1 report."],
  ];
  for (const [pattern, summary] of safePatterns) {
    const match = message.match(pattern);
    if (match) return summary.replace(/\$(\d+)/g, (_token, index: string) => match[Number(index)] ?? "");
  }
  return undefined;
}

function safeStackFrames(error: unknown): string[] {
  const stack = error instanceof Error ? error.stack ?? "" : "";
  return stack.split("\n").slice(1).map(line => {
    const match = line.match(/^\s*at\s+([A-Za-z0-9_.$<>-]+)(?:\s+\(|$)/);
    return match?.[1] ?? "";
  }).filter(Boolean).slice(0, 4);
}

function safeStackFingerprint(error: unknown): string {
  const frames = safeStackFrames(error);
  if (!frames.length) return "stk-unknown";
  let hash = 2166136261;
  for (const char of frames.join("|")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return "stk-" + (hash >>> 0).toString(16).padStart(8, "0");
}

export function buildAuditStageFailureDiagnostic(stage: string, error: unknown, durationMs?: number): AuditStageFailureDiagnostic {
  const failureCode = classifyAuditFailure(error);
  const errorName = error instanceof Error && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(error.name)
    ? error.name
    : "UnknownError";
  const failureDetail = safeAuditFailureDetail(error);
  return { stage, failureCode, errorName, timedOut: failureCode === "timeout", errorCode: safeAuditErrorCode(error), ...(failureDetail ? { failureDetail } : {}), stackFingerprint: safeStackFingerprint(error), stackFrames: safeStackFrames(error), ...(Number.isFinite(durationMs) ? { durationMs: Math.max(0, Math.round(durationMs!)) } : {}) };
}

export function classifyAuditFailure(error: unknown): AuditFailureCode {
  const message = error instanceof Error ? error.message : String(error);
  const causeMessage = error instanceof Error && error.cause instanceof Error ? error.cause.message : "";
  // The aggregate provider-chain message contains earlier capacity/truncation
  // failures; the terminal cause determines whether the recovery window expired.
  if (/timed out|timeout|ETIMEDOUT|GROQ_ASSESSMENT_TIMEOUT|AUDIT_STAGE_TIMEOUT|AUDIT_JOB_DEADLINE_EXCEEDED/i.test(causeMessage)) return "timeout";
  if (/preflight_budget|prompt_budget_exceeded|PROVIDER_PROMPT_BUDGET_EXCEEDED|GROQ_PROMPT_BUDGET_EXCEEDED/i.test(message)) return "prompt_budget_exceeded";
  if (/AI_PROVIDERS_UNAVAILABLE|provider unavailable|provider_error|HTTP 402|payment required|insufficient credits|billing required|HTTP 5\d\d|service unavailable|bad gateway|gateway timeout|not configured|fetch failed|ECONNRESET|ENOTFOUND|EHOSTUNREACH/i.test(message)) return "provider_unavailable";
  if (/HTTP 401|HTTP 403|unauthorized|forbidden|authentication/i.test(message)) return "auth";
  if (/preflight_budget|PROVIDER_PROMPT_BUDGET_EXCEEDED|capacity|HTTP 413|HTTP 429|TPD|tokens per day|GROQ_REQUEST_TOO_LARGE/i.test(message)) return "capacity";
  if (/timed out|timeout|ETIMEDOUT|GROQ_ASSESSMENT_TIMEOUT|AUDIT_STAGE_TIMEOUT|AUDIT_JOB_DEADLINE_EXCEEDED/i.test(message)) return "timeout";
  if (/completion_truncated|threshold_violation|malformed_output|json_validate_failed|failed to validate JSON|Zod validation|malformed JSON|not valid JSON/i.test(message)) return "malformed_output";
  return "processing_error";
}

export function userSafeFailureMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  // Preserve a report-stage timeout through the aggregate error used after both
  // tiers have been attempted. The timeout is the actionable terminal cause.
  if (error instanceof Error && error.cause instanceof Error
    && /^(sample|full) PDF report failed to generate or persist$|^Both sample and full PDF reports failed to generate or persist$/i.test(raw)
    && error.cause.message.startsWith("AUDIT_STAGE_TIMEOUT:")) {
    return userSafeFailureMessage(error.cause);
  }
  if (raw === "AI capacity reached for now, please try again later") return raw;
  if (raw.startsWith("AUDIT_STAGE_TIMEOUT:")) {
    const stage = raw.slice("AUDIT_STAGE_TIMEOUT:".length);
    const messages: Record<string, string> = {
      catalog_lookup: "Catalog lookup: a submitted DSP link could not be checked within the time limit. Verify the link and retry.",
      catalog_persist: "Catalog lookup: the provider result could not be saved in time. Please retry the audit.",
      audio_download: "Audio intake: the uploaded master could not be retrieved in time. Re-upload the master and retry.",
      recognition_sample: "Audio recognition: the identification sample could not be prepared in time. Please retry.",
      audio_recognition: "Audio recognition: track identification did not finish in time. Please retry.",
      audio_decode: "Sonic DNA: the uploaded audio could not be decoded in time. Check the audio file and retry.",
      catalog_preview_recognition: "Catalog recognition: optional preview identification timed out; the audit can continue without it.",
      sonic_dna: "Sonic DNA: technical analysis exceeded its time limit. Please retry with a shorter or supported master.",
      ai_assessment: "AI assessment: provider recovery could not finish within the fifteen-minute assessment window. Please retry later.",
      sample_pdf_generation: "Sample report: PDF generation exceeded its time limit. Please retry.",
      full_pdf_generation: "Full report: PDF generation exceeded its time limit. Please retry.",
      sample_pdf_persistence: "Sample report: the PDF could not be saved in time. Please retry.",
      full_pdf_persistence: "Full report: the PDF could not be saved in time. Please retry.",
    };
    return messages[stage] ?? "Audit processing: the " + stage.replace(/_/g, " ") + " stage exceeded its time limit. Please retry.";
  }
  if (/preflight_budget|prompt_budget_exceeded|PROVIDER_PROMPT_BUDGET_EXCEEDED|GROQ_PROMPT_BUDGET_EXCEEDED/i.test(raw)) return "AI assessment: the section context exceeded the provider prompt budget. The audit stopped before report generation; retry after the updated assessment build is available.";
  if (raw === "GROQ_ASSESSMENT_TIMEOUT") return "AI assessment: one provider reached its allocated time limit; the configured fallback chain could not complete the assessment.";
  if (/HTTP 402|payment required|insufficient credits|billing required/i.test(raw)) return "AI assessment: a configured provider rejected the request because its account requires billing or has insufficient credits. The fallback chain was exhausted; retry after provider availability is restored.";
  if (raw.startsWith("Combined audit is missing its uploaded master")) return "Audio intake: the combined audit is missing its uploaded master audio. Upload the master file and retry.";
  if (raw === "master unavailable") return "Audio intake: the uploaded master could not be retrieved. Re-upload it and retry.";
  if (raw.includes("evidenceGaps") || raw.includes("scorecard") || raw.includes("Zod validation")) return "AI assessment: the generated response did not meet the report's validation requirements. Please retry later.";
  if (raw.includes("TIDAL credentials unavailable") || raw.includes("provider credentials unavailable")) return "Catalog lookup: the provider credentials or connection are unavailable. Check the submitted link and retry.";
  if (/^(sample|full) PDF report failed to generate or persist$|^Both sample and full PDF reports failed to generate or persist$/i.test(raw)) return "Report generation: one or more required PDF reports could not be generated or saved. The audit was stopped before completion; please retry."; 
  if (raw.startsWith("GROQ_REQUEST_TOO_LARGE")) return "AI assessment: the request exceeded the supported input budget. Please retry later.";
  if (raw.startsWith("GROQ_PROMPT_BUDGET_EXCEEDED")) return "AI assessment: the evidence is too large to process safely in one request. Please retry with a smaller source set.";
  if (raw.includes("Zod validation") || raw.includes("json_validate_failed")) return "AI assessment: the generated response could not be validated. Please retry later.";
  return "Audit processing: a required stage could not be completed. Please retry the audit.";
}

async function awaitWithLease<T>(
  deps: AuditProcessorDependencies,
  operation: (signal?: AbortSignal) => Promise<T>,
): Promise<T> {
  assertLeaseActive(deps);
  // Do not race the operation against the signal. A race can report the
  // processor as settled while provider, decoder, or storage work continues.
  // Every long-running dependency must receive and honor this signal.
  const result = await operation(deps.signal);
  assertLeaseActive(deps);
  return result;
}

const MEMORY_DIAGNOSTIC_STAGES = new Set([
  "audio_download",
  "audio_decode",
  "sonic_dna",
  "vocal_analysis",
  "ai_assessment",
  "sample_pdf_generation",
  "full_pdf_generation",
]);

function logStageMemory(stage: string, phase: "start" | "end"): void {
  const usage = process.memoryUsage();
  console.info(JSON.stringify({
    worker: "audit",
    event: "audit_stage_memory",
    stage,
    phase,
    rssBytes: usage.rss,
    heapUsedBytes: usage.heapUsed,
    externalBytes: usage.external,
    arrayBuffersBytes: usage.arrayBuffers,
  }));
}

async function awaitWithStage<T>(
  deps: AuditProcessorDependencies,
  stage: string,
  timeoutMs: number,
  operation: (signal?: AbortSignal) => Promise<T>,
  reportFailure = true,
): Promise<T> {
  return await awaitWithLease(deps, async (leaseSignal) => {
    const captureMemory = MEMORY_DIAGNOSTIC_STAGES.has(stage);
    const stageStartedAt = Date.now();
    if (captureMemory) logStageMemory(stage, "start");
    let onAbort: (() => void) | undefined;
    const leaseAbort = leaseSignal ? new Promise<never>((_resolve, reject) => {
      onAbort = () => reject(leaseSignal.reason instanceof Error ? leaseSignal.reason : new Error("AUDIT_LEASE_LOST"));
      if (leaseSignal.aborted) onAbort();
      else leaseSignal.addEventListener("abort", onAbort, { once: true });
    }) : new Promise<never>(() => undefined);
    try {
      return await Promise.race([
        withAbortTimeout(
          (timeoutSignal) => operation(leaseSignal ? AbortSignal.any([leaseSignal, timeoutSignal]) : timeoutSignal),
          timeoutMs,
          "AUDIT_STAGE_TIMEOUT:" + stage,
        ),
        leaseAbort,
      ]);
    } catch (error) {
      if (reportFailure) {
        try { deps.onStageFailure?.(buildAuditStageFailureDiagnostic(stage, error, Date.now() - stageStartedAt)); }
        catch { /* Diagnostics must never replace the original processing failure. */ }
      }
      throw error;
    } finally {
      if (onAbort && leaseSignal) leaseSignal.removeEventListener("abort", onAbort);
      if (captureMemory) logStageMemory(stage, "end");
    }
  });
}

function recognitionEvidence(
  recognition: AuditRecognition,
  providerOutcome: "matched" | "no_match" | "error" | "not_attempted" | "disabled" | "not_configured",
  attempted: boolean,
): Record<string, unknown> {
  if (!recognition.matched) {
    return {
      matched: false,
      confidence: null,
      source: attempted ? "audd" : null,
      sourceStatus: providerOutcome,
    };
  }

  return {
    matched: true,
    sourceStatus: "matched",
    artist: recognition.artist ?? null,
    title: recognition.title ?? null,
    album: recognition.album ?? null,
    releaseDate: recognition.releaseDate ?? null,
    label: recognition.label ?? null,
    isrc: recognition.isrc ?? null,
    spotifyId: recognition.spotifyId ?? null,
    appleMusicId: recognition.appleMusicId ?? null,
    musicbrainzId: recognition.musicbrainzId ?? null,
    confidence: null,
    source: "audd",
    evidenceClass: "RECOGNIZED",
  };
}

function assessmentSafeCatalogMetadata(source: CatalogMetadata): CatalogMetadata | null {
  // Spotify Content and data derived from Spotify must not enter AI inputs.
  if (source.platform === "spotify") return null;

  const raw = source.raw && typeof source.raw === "object" ? source.raw : {};
  const crossReferences = raw.crossReferences && typeof raw.crossReferences === "object"
    ? raw.crossReferences as Record<string, unknown>
    : {};
  const hasSpotifyCrossReference =
    Object.prototype.hasOwnProperty.call(crossReferences, "spotify")
    || Boolean(source.externalIds?.spotify)
    || Object.keys(raw).some((key) => /spotify/i.test(key));
  if (!hasSpotifyCrossReference) return source;

  const safeCrossReferences = { ...crossReferences };
  delete safeCrossReferences.spotify;
  const safeExternalIds = { ...source.externalIds };
  delete safeExternalIds.spotify;
  return {
    ...source,
    // The TIDAL fallback previously populated these fields from Spotify.
    // Their field-level provenance is unavailable, so exclude them fail-closed.
    genre: null,
    catalogPopularity: null,
    catalogPopularityScale: null,
    externalIds: safeExternalIds,
    raw: { ...raw, crossReferences: safeCrossReferences },
  };
}

function assessmentCatalogMetadataInput(metadata: CatalogMetadata | readonly CatalogMetadata[]) {
  const sources: readonly CatalogMetadata[] = Array.isArray(metadata) ? metadata : [metadata as CatalogMetadata];
  const result: Record<string, unknown> = {};
  for (const original of sources) {
    const source = assessmentSafeCatalogMetadata(original);
    if (!source) continue;
    const fields = {
      title: source.title,
      artist: source.artist,
      album: source.album,
      isrc: source.isrc,
      upc: source.upc,
      label: source.label,
      releaseDate: source.releaseDate,
      genres: source.genre ? [source.genre] : [],
    };
    if (source.platform === "musicbrainz") result.musicbrainz = fields;
    if (source.platform === "tidal") result.tidal = fields;
    if (source.platform === "apple_music") result.apple_music = fields;
    if (source.platform === "deezer") result.deezer = fields;
    if (source.platform === "youtube_music") result.youtube_music = fields;
    if (source.platform === "audiomack") result.audiomack = fields;
  }
  return result;
}

function catalogMetadataInput(metadata: CatalogMetadata | readonly CatalogMetadata[]) {
  const sources: readonly CatalogMetadata[] = Array.isArray(metadata) ? metadata : [metadata as CatalogMetadata];
  const result: Record<string, unknown> = {};
  for (const source of sources) {
    const fields = {
      title: source.title,
      artist: source.artist,
      album: source.album,
      isrc: source.isrc,
      upc: source.upc,
      label: source.label,
      releaseDate: source.releaseDate,
      genres: source.genre ? [source.genre] : [],
    };
    if (source.platform === "spotify") result.spotify = fields;
    if (source.platform === "musicbrainz") result.musicbrainz = fields;
    if (source.platform === "tidal") result.tidal = fields;
    if (source.platform === "apple_music") result.apple_music = fields;
    if (source.platform === "deezer") result.deezer = fields;
    if (source.platform === "youtube_music") result.youtube_music = fields;
    if (source.platform === "audiomack") result.audiomack = fields;
  }
  return result;
}

function genreProviderTags(metadataSources: readonly CatalogMetadata[], masterTags: ReturnType<typeof readAudioTags> | null): ProviderGenreTags[] {
  const result: ProviderGenreTags[] = [];
  for (const source of metadataSources) {
    // Reuse the existing fail-closed Spotify provenance filter. TIDAL's
    // provider-reported sonic profile remains a separate source.
    const safe = assessmentSafeCatalogMetadata(source);
    if (!safe) continue;
    const tags = [...new Set([
      safe.genre,
      ...(safe.sonicProfile?.genreContext ?? []),
    ].filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
    if (tags.length) result.push({ provider: source.platform, tags });
  }
  if (masterTags?.genres.length) result.push({ provider: "id3", tags: masterTags.genres });
  return result;
}

function recognitionMetadataInput(recognition: AuditRecognition) {
  return {
    matched: recognition.matched,
    result: {
      title: recognition.title,
      artist: recognition.artist,
      album: recognition.album,
      isrc: recognition.isrc,
      label: recognition.label,
      releaseDate: recognition.releaseDate,
    },
  };
}

export function identityEvidence(identity: TrackIdentity): Record<string, unknown> {
  const artistId = identity.artist && identity.artistId ? identity.artistId : null;
  return {
    title: identity.title,
    artist: identity.artist,
    performer: identity.artist,
    artistId,
    performerId: artistId,
    album: identity.album,
    releaseDate: identity.releaseDate,
    label: identity.label,
    isrc: identity.isrc,
    upc: identity.upc,
    genres: identity.genres,
    sourceProviders: identity.sourceProviders,
    fieldProvenance: identity.fieldProvenance,
  };
}

function catalogLookupReason(status: string): string {
  if (status === "recognized") return "Provider returned track metadata.";
  if (status === "partial") return "Provider returned incomplete metadata; some identity fields remain unresolved.";
  if (status === "unavailable") return "Provider could not verify this submitted link.";
  return "Provider lookup is pending.";
}

function mergeMetadataConflictRows(...groups: unknown[]): Array<Record<string, unknown>> {
  const merged = new Map<string, Record<string, unknown>>();
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const value of group) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const row = value as Record<string, unknown>;
      const field = String(row.field ?? "").trim();
      if (!field) continue;
      const current = merged.get(field) ?? { ...row, values: [] };
      const values = [...new Set([
        ...(Array.isArray(current.values) ? current.values : []),
        ...(Array.isArray(row.values) ? row.values : []),
      ].filter((item): item is string => typeof item === "string" && item.trim().length > 0))];
      const sources = [...new Map([
        ...(Array.isArray(current.sources) ? current.sources : []),
        ...(Array.isArray(row.sources) ? row.sources : []),
      ].filter(item => item && typeof item === "object" && !Array.isArray(item))
        .map(item => [JSON.stringify(item), item] as const)).values()];
      merged.set(field, {
        ...current,
        ...row,
        field,
        values,
        ...(sources.length ? { sources } : {}),
      });
    }
  }
  return [...merged.values()];
}

function enrichConflictValuesFromProviders(
  conflicts: Array<Record<string, unknown>>,
  metadataSources: readonly CatalogMetadata[],
): Array<Record<string, unknown>> {
  return conflicts.map(conflict => {
    const field = String(conflict.field ?? "");
    const providerValues = metadataSources.flatMap(source => {
      const value = (source as unknown as Record<string, unknown>)[field];
      return typeof value === "string" && value.trim() ? [value.trim()] : [];
    });
    const values = [...new Set([
      ...(Array.isArray(conflict.values) ? conflict.values : []),
      ...providerValues,
    ].filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
    const counts = new Map<string, number>();
    for (const value of providerValues) counts.set(value, (counts.get(value) ?? 0) + 1);
    values.sort((left, right) => (counts.get(left) ?? 0) - (counts.get(right) ?? 0));
    return { ...conflict, values };
  });
}

function mergeReleaseContextDifferences(...groups: unknown[]): Array<Record<string, unknown>> {
  const merged = new Map<string, Record<string, unknown>>();
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const value of group) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const row = value as Record<string, unknown>;
      merged.set(JSON.stringify(row), row);
    }
  }
  return [...merged.values()];
}

function reconciliationEvidence(reconciliation: MetadataReconciliation, metadataSources: readonly CatalogMetadata[] = []): Record<string, unknown> {
  const evidenceStatus = metadataEvidenceStatus(reconciliation);
  const fieldStatus = metadataFieldStatuses(reconciliation);
  const identity = reconciliation.identity;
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
  return {
    status: evidenceStatus === "verified" ? "reconciled" : reconciliation.status === "conflict" ? "conflict" : "partial",
    evidenceStatus,
    evidenceClass: evidenceStatus === "verified"
      ? "RECONCILED"
      : identity.sourceProviders.length > 0 ? "RECOGNIZED" : null,
    recordingIdentityStatus,
    releaseContextStatus,
    fieldStatus,
    fieldEvidence,
    reconciledFields: reconciliation.reconciledFields,
    reconciledRecordingFields: reconciliation.reconciledRecordingFields,
    releaseContextFields: reconciliation.releaseContextFields,
    conflicts: reconciliation.conflicts,
    releaseContextDifferences: reconciliation.releaseContextDifferences,
    identity: identityEvidence(identity),
  };
}

function catalogEvidence(metadata: CatalogMetadata, identity: TrackIdentity): Record<string, unknown> {
  return {
    auditType: "METADATA-BASED AUDIT",
    status: metadata.evidenceStatus,
    platform: metadata.platform,
    artist: metadata.artist,
    title: metadata.title,
    album: metadata.album,
    releaseDate: metadata.releaseDate,
    isrc: metadata.isrc,
    upc: metadata.upc,
    label: metadata.label,
    genre: metadata.genre,
    externalIds: metadata.externalIds,
    canonicalUrl: metadata.canonicalUrl,
    source: metadata.platform,
    evidenceClass: identity.sourceProviders.length > 0 ? "RECOGNIZED" : null,
    identity: identityEvidence(identity),
    catalogPopularity: metadata.catalogPopularity,
    catalogPopularityScale: metadata.catalogPopularityScale,
    sonicProfile: metadata.sonicProfile,
  };
}

function catalogSonicDna(metadata: CatalogMetadata): Record<string, unknown> | null {
  if (!metadata.sonicProfile) return null;
  return {
    provenance: metadata.sonicProfile.provenance,
    evidenceClass: "RECOGNIZED",
    sampleRate: null,
    channels: null,
    durationSeconds: null,
    bpm: metadata.sonicProfile.bpm,
    key: metadata.sonicProfile.key,
    mode: metadata.sonicProfile.mode,
    loudnessLufs: null,
    rmsLevelDbfs: null,
    rmsEnergy: null,
    dynamicRangeDb: null,
    spectralCentroidHz: null,
    spectralBandwidthHz: null,
    spectralRolloffHz: null,
    zeroCrossingRate: null,
    moodTags: metadata.sonicProfile.moodTags,
    genreContext: metadata.sonicProfile.genreContext,
  };
}

function dnaEvidence(dna: SonicDnaFeatures): Record<string, unknown> {
  return {
    provenance: "uploaded_audio_master",
    evidenceClass: "OBSERVED",
    analysisVersion: SONIC_DNA_ANALYSIS_VERSION,
    decoderVersion: AUDIO_DECODER_VERSION,
    sampleRate: dna.sampleRate,
    channels: dna.channels,
    durationSeconds: dna.durationSeconds,
    bpm: dna.bpm,
    tempoCandidateBpm: dna.tempoCandidateBpm,
    alternateTempo: dna.alternateTempo,
    tempoConfidence: dna.tempoConfidence,
    key: dna.key,
    keyCandidates: dna.keyCandidates,
    tonalResolution: dna.tonalResolution,
    tuningEvidenceWindows: dna.tuningEvidenceWindows,
    mode: dna.mode,
    keyConfidence: dna.keyConfidence,
    keyTuningCents: dna.keyTuningCents,
    keySegmentAgreement: dna.keySegmentAgreement,
    keyAnalysisFftButterflyCount: dna.keyAnalysisFftButterflyCount,
    limitations: dna.limitations,
    loudnessLufs: dna.loudnessLufs,
    loudnessRangeLu: dna.loudnessRangeLu ?? null,
    truePeakDbfs: dna.truePeakDbfs ?? null,
    rmsLevelDbfs: dna.rmsLevelDbfs,
    rmsEnergy: dna.rmsEnergy,
    dynamicRangeDb: dna.dynamicRangeDb,
    spectralCentroidHz: dna.spectralCentroidHz,
    spectralBandwidthHz: dna.spectralBandwidthHz,
    spectralRolloffHz: dna.spectralRolloffHz,
    zeroCrossingRate: dna.zeroCrossingRate,
    rhythmFeatures: dna.rhythmFeatures,
    harmonicFeatures: dna.harmonicFeatures,
    vocalFeatures: dna.vocalFeatures,
    vocalArrangementAnalysis: dna.vocalArrangementAnalysis ?? null,
    acousticFeatureProfile: dna.acousticFeatureProfile,
    audioGenreInference: dna.audioGenreInference,
    moodTags: dna.moodTags,
    genreContext: dna.genreContext,
    ...(dna.genreClassification ? { genreClassification: dna.genreClassification } : {}),
  };
}

async function generateAndSaveReport(
  jobId: string,
  claimToken: string,
  reportInput: AuditReportInput,
  tier: AuditReportTier,
  deps: AuditProcessorDependencies,
): Promise<void> {
  const pdf = await awaitWithStage(deps, tier + "_pdf_generation", 90_000, (signal) => deps.generateReport(reportInput, tier, signal));
  if (!isPdf(pdf)) throw new Error(`${tier} report generator did not return a PDF`);
  await awaitWithStage(deps, tier + "_pdf_persistence", 45_000, (signal) => deps.saveReport(jobId, claimToken, tier, pdf, tier === "full" ? reportInput : undefined, signal));
}

export async function processAuditJob(
  jobId: string,
  deps: AuditProcessorDependencies,
): Promise<{ status: "completed" | "failed" }> {
  const job = await awaitWithLease(deps, (signal) => deps.getJob(jobId, signal));
  if (!job) throw new Error("Audit job not found");
  if (job.status !== "processing") throw new Error(`Audit job is not actively claimed: ${job.status}`);
  const previousSignal = deps.signal;
  const jobDeadlineController = new AbortController();
  const jobDeadlineTimer = setTimeout(() => jobDeadlineController.abort(new Error("AUDIT_JOB_DEADLINE_EXCEEDED")), AUDIT_JOB_DEADLINE_MS);
  deps.signal = previousSignal ? AbortSignal.any([previousSignal, jobDeadlineController.signal]) : jobDeadlineController.signal;

  try {
    await awaitWithStage(deps, "job_start", 15_000, (signal) => deps.markProcessing(jobId, job.claimToken, signal));

    const sourceReadinessError = getAuditSourceReadinessError(job);
    if (sourceReadinessError) throw new Error(sourceReadinessError);
    const hasMaster = Boolean(job.sourceAudioPath && job.mimeType);
    const hasCatalog = Boolean(job.catalogUrls?.some((url) => url.trim()) || job.catalogUrl?.trim());
    if (!hasMaster && !hasCatalog) throw new Error("Audit job has no usable source");

    let metadata: CatalogMetadata | undefined;
    let metadataSources: CatalogMetadata[] = [];
    let catalogResults: DspMetadataResult[] = [];
    if (hasCatalog) {
      const links = normalizeDspTrackLinks(job.catalogUrls?.length ? job.catalogUrls : [job.catalogUrl!]);
      catalogResults = await awaitWithStage(deps, "catalog_lookup", 45_000, (signal) =>
        collectDspMetadata(links, { collect: deps.collectCatalogMetadata }, signal),
      );
      metadataSources = catalogResults.flatMap((result) => result.status !== "unavailable" && result.metadata ? [result.metadata] : []);
      // Persist failures first so the final successful catalog write, when present,
      // remains the job row's latest raw metadata snapshot.
      for (const result of catalogResults) {
        if (result.status === "unavailable" && result.error && deps.saveCatalogFailure) {
          await awaitWithStage(deps, "catalog_persist", 15_000, (signal) =>
            deps.saveCatalogFailure!(jobId, job.claimToken, result.link, result.error!, signal),
          );
        }
      }
      for (const result of catalogResults) {
        if (result.status !== "unavailable" && result.metadata) {
          await awaitWithStage(deps, "catalog_persist", 15_000, (signal) =>
            deps.saveCatalogMetadata(jobId, job.claimToken, result.metadata!, signal),
          );
        }
      }
      if (!metadataSources.length && !hasMaster) {
        const failures = catalogResults.map((result) => result.error).filter(Boolean).join("; ");
        throw new Error(failures || "No DSP provider returned usable track metadata");
      }
      metadata = metadataSources[0];
    }

    let masterDna: SonicDnaFeatures | null = null;
    let masterMeasuredAt: string | null = null;
    let realMasterSource: { sourceAudioPath: string; sha256: string; mimeType: string; byteLength: number } | null = null;
    let masterRecognition: AuditRecognition | null = null;
    let masterTags: ReturnType<typeof readAudioTags> | null = null;
    const attemptedRecognitionProviders = new Set<string>();
    let recognitionProviderOutcome: "matched" | "no_match" | "error" | "not_attempted" | "disabled" | "not_configured" =
      deps.recognitionProviderStatus === "disabled" ? "disabled"
        : deps.recognitionProviderStatus === "not_configured" ? "not_configured" : "not_attempted";
    if (hasMaster) {
      const master = await awaitWithStage(deps, "audio_download", 30_000, (signal) => deps.downloadMaster(job.sourceAudioPath!, signal));
      const masterSha256 = await sha256(master);
      // A master job cannot silently continue with a missing/empty object or synthetic renderer input.
      // Hash the bytes actually retrieved so all downstream measurements bind to this exact master.
      requireRealMasterInput({
        sourceKind: "uploaded_master",
        sourceAudioPath: job.sourceAudioPath,
        sha256: masterSha256,
        mimeType: job.mimeType,
        byteLength: master.byteLength,
      });
      realMasterSource = { sourceAudioPath: job.sourceAudioPath!, sha256: masterSha256, mimeType: job.mimeType!, byteLength: master.byteLength };
      masterTags = readAudioTags(master);
      if (deps.recognitionProviderStatus === undefined || deps.recognitionProviderStatus === "available") {
        const sample = await awaitWithStage(deps, "recognition_sample", 30_000, (signal) => deps.createRecognitionSample(master, job.mimeType!, signal));
        masterRecognition = await awaitWithStage(deps, "audio_recognition", 45_000, (signal) => {
          attemptedRecognitionProviders.add("audd");
          return deps.recognize(sample, signal);
        });
        recognitionProviderOutcome = masterRecognition.matched ? "matched" : "no_match";
      } else {
        // Preserve an explicit no-match state without claiming an unconfigured or
        // disabled provider was queried.
        masterRecognition = { matched: false };
      }
      const decoded = await awaitWithStage(deps, "audio_decode", 90_000, (signal) => deps.decode(master, job.mimeType!, signal));
      const dna = await awaitWithStage(deps, "sonic_dna", 90_000, async (signal) => {
        signal?.throwIfAborted();
        const dspArrangementGenre = fuseGenreEvidence({ providerTags: genreProviderTags(metadataSources, null) }).primaryGenre ?? undefined;
        const result = analyzePcm(decoded.samples, decoded.sampleRate, decoded.channels, dspArrangementGenre);
        assertMasterArrangementAnalysisExecuted(result);
        signal?.throwIfAborted();
        return result;
      });
      masterMeasuredAt = new Date().toISOString();
      masterDna = {
        ...dna,
        acousticFeatureProfile: { ...dna.acousticFeatureProfile, provenance: { ...dna.acousticFeatureProfile.provenance, sourceSampleRateHz: decoded.sampleRate, analysisResampling: dna.acousticFeatureProfile.provenance.analysisSampleRateHz < decoded.sampleRate ? "block_average_antialias" : "none", channels: decoded.channels, sourceAudioSha256: masterSha256, measuredAt: masterMeasuredAt } },
        loudnessLufs: decoded.loudnessLufs ?? dna.loudnessLufs,
        loudnessRangeLu: decoded.loudnessRangeLu ?? null,
        truePeakDbfs: decoded.truePeakDbfs ?? null,
        sampleRate: decoded.sampleRate,
        channels: decoded.channels,
        durationSeconds: Math.floor(decoded.samples.length / Math.max(1, decoded.channels)) / decoded.sampleRate,
      };
      // Persist the completed in-process measurement before optional downstream
      // providers/reporting; later failures must not erase the measured Sonic DNA.
      await awaitWithStage(deps, "sonic_dna_persist", 60_000, (signal) =>
        deps.saveSonicDna(jobId, job.claimToken, masterDna!, signal),
      );
    }

    let catalogRecognition: AuditRecognition | null = null;
    const previewMetadata = metadataSources.find((source) => source.previewUrl);
    if (previewMetadata?.previewUrl
        && (deps.recognitionProviderStatus === undefined || deps.recognitionProviderStatus === "available")) {
      try {
        catalogRecognition = await awaitWithStage(deps, "catalog_preview_recognition", 30_000, (signal) => {
          attemptedRecognitionProviders.add("audd");
          return deps.recognizeUrl(previewMetadata.previewUrl!, signal);
        });
        recognitionProviderOutcome = catalogRecognition.matched ? "matched" : "no_match";
      } catch (error) {
        if (deps.signal?.aborted) throw leaseLostError(deps.signal);
        recognitionProviderOutcome = "error";
        // Optional preview recognition must not block catalog-only or combined analysis.
      }
    }

    const recognition: AuditRecognition = masterRecognition?.matched
      ? masterRecognition
      : catalogRecognition?.matched
        ? catalogRecognition
        : masterRecognition ?? catalogRecognition ?? { matched: false };
    const recognitionWasAttempted = attemptedRecognitionProviders.has("audd");
    const metadataSourcesUnavailable = recognitionProviderOutcome === "disabled"
      || recognitionProviderOutcome === "not_configured"
      || recognitionProviderOutcome === "error"
      ? [{
          provider: "audd",
          status: recognitionProviderOutcome,
          reason: recognitionProviderOutcome === "disabled"
            ? "AudD recognition is disabled by provider policy."
            : recognitionProviderOutcome === "not_configured"
              ? "AudD recognition is not configured."
              : "AudD preview recognition request failed.",
        }]
      : [];
    if (masterRecognition || catalogRecognition) {
      await awaitWithStage(deps, "recognition_persist", 15_000, (signal) => deps.saveRecognition(jobId, job.claimToken, recognition, signal));
    }

    let isrcLookup: IsrcCatalogLookup | null = null;
    const isrcCandidates = [
      recognition.matched ? recognition.isrc : null,
      ...metadataSources.map((source) => source.isrc),
      masterTags?.isrc ?? null,
    ];
    let normalizedIsrc: string | null = null;
    for (const candidate of isrcCandidates) {
      if (!candidate) continue;
      try {
        normalizedIsrc = normalizeIsrc(candidate);
        break;
      } catch {
        // A malformed higher-priority claim must not suppress a valid lower-priority source.
      }
    }
    const isrcLookupAvailable = Boolean(
      deps.collectIsrcCatalogMetadata
      || providerDecision("musicbrainz").enabled
      || (process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET && providerDecision("spotify").enabled),
    );
    if (normalizedIsrc && isrcLookupAvailable) {
      try {
        // Catalogue enrichment is optional. A slow external MusicBrainz
        // request must not block deterministic reconciliation from evidence
        // already collected from the master or submitted DSP links.
        isrcLookup = await awaitWithStage(deps, "isrc_catalog_lookup", 12_000, (signal) =>
          (deps.collectIsrcCatalogMetadata ?? collectIsrcCatalogMetadata)(normalizedIsrc!, signal),
          false,
        );
      } catch (error) {
        if (deps.signal?.aborted) throw leaseLostError(deps.signal);
        const lookupTimedOut = error instanceof Error && /AUDIT_STAGE_TIMEOUT:isrc_catalog_lookup/.test(error.message);
        const deferredReason = lookupTimedOut
          ? "ISRC catalogue lookup timed out before provider results were available."
          : "ISRC catalogue lookup was unavailable before provider results were available.";
        const deferredOutcomes: IsrcProviderOutcome[] = [];
        if (providerDecision("musicbrainz").enabled) {
          deferredOutcomes.push({ provider: "musicbrainz", status: "unavailable", reason: deferredReason });
        }
        if (process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET && providerDecision("spotify").enabled) {
          deferredOutcomes.push({ provider: "spotify", status: "unavailable", reason: deferredReason });
        }
        isrcLookup = { isrc: normalizedIsrc, metadata: [], outcomes: deferredOutcomes };
        console.warn(JSON.stringify({
          worker: "audit",
          jobId,
          event: "isrc_catalog_lookup_deferred",
          reason: lookupTimedOut ? "external_lookup_timeout" : "external_lookup_unavailable",
        }));
      }
      for (const outcome of isrcLookup.outcomes) {
        if (deps.saveIsrcLookupOutcome) {
          await awaitWithStage(deps, "catalog_persist", 15_000, (signal) =>
            deps.saveIsrcLookupOutcome!(jobId, job.claimToken, isrcLookup!.isrc, outcome, signal),
          );
        }
      }
      for (const source of isrcLookup.metadata) {
        if (!metadataSources.some((existing) => existing.platform === source.platform && existing.catalogId === source.catalogId)) {
          metadataSources.push(source);
          await awaitWithStage(deps, "catalog_persist", 15_000, (signal) =>
            deps.saveCatalogMetadata(jobId, job.claimToken, source, signal),
          );
        }
      }
      metadata = metadata ?? metadataSources[0];
    }

    const metadataInput = {
      ...(metadataSources.length ? catalogMetadataInput(metadataSources) : {}),
      ...(masterTags ? { id3: masterTags } : {}),
      ...(job.filename ? { filename: job.filename } : {}),
      audd: recognitionMetadataInput(recognition),
    };
    const reconciliation = reconcileMetadata(metadataInput);

    const fusedGenreClassification = fuseGenreEvidence({
      providerTags: genreProviderTags(metadataSources, masterTags),
      bpm: masterDna?.bpm ?? null,
      tempoConfidence: masterDna?.tempoConfidence ?? null,
    });
    const genreModelResult = await DEFAULT_GENRE_MODEL.classify({
      bpm: masterDna?.bpm ?? null,
      tempoConfidence: masterDna?.tempoConfidence ?? null,
      key: masterDna?.key ?? null,
      mode: masterDna?.mode ?? null,
      providerGenreIds: fusedGenreClassification.genres.map((genre) => genre.id),
    });
    const genreClassification = { ...fusedGenreClassification, model: genreModelResult };
    if (masterDna) {
      masterDna = {
        ...masterDna,
        genreClassification,
        genreContext: genreClassification.genres.map((genre) => genre.label),
      };
      await awaitWithStage(deps, "sonic_dna_persist", 15_000, (signal) => deps.saveSonicDna(jobId, job.claimToken, masterDna!, signal));
    }

    // A submitted audio master must have durable Sonic DNA before reconciliation
    // is persisted. This keeps the stored evidence chain in the same order as
    // the actual processing prerequisites and prevents reconciliation from
    // appearing complete while the required audio measurement is still pending.
    if (hasMaster && !masterDna) {
      throw new Error("SONIC_DNA_REQUIRED_BEFORE_RECONCILIATION");
    }
    await awaitWithStage(deps, "evidence_reconciliation_persist", 15_000, (signal) =>
      deps.saveEvidence(jobId, job.claimToken, recognition, reconciliation, metadata, signal, metadataSources),
    );

    const identity = reconciliation.identity;
    const evidence = {
      ...(metadata ? catalogEvidence(metadata, identity) : { auditType: "MASTER-BASED AUDIT" }),
      auditType: hasMaster && hasCatalog ? "COMBINED MASTER + DSP AUDIT" : hasCatalog ? "METADATA-BASED AUDIT" : "MASTER-BASED AUDIT",
      ...recognitionEvidence(recognition, recognitionProviderOutcome, recognitionWasAttempted),
      ...identityEvidence(identity),
      evidenceClass: metadataEvidenceStatus(reconciliation) === "verified"
        ? "RECONCILED"
        : identity.sourceProviders.length > 0 ? "RECOGNIZED" : null,
      identity: identityEvidence(identity),
      reconciliation: reconciliationEvidence(reconciliation, metadataSources),
      dspEvidenceCoverage: metadataSources.map((source) => ({
        platform: source.platform,
        sourceUrl: source.sourceUrl,
        retrievedAt: source.retrievedAt ?? null,
        ...(source.capabilities ?? getDspCapability(source.platform)),
      })),
      genreClassification,
      metadataSourcesChecked: [
        ...catalogResults.map((result) => result.link.platform),
        // Only successful, non-Spotify ISRC resolutions are named as checked
        // metadata sources. Failed automatic attempts remain internal diagnostics.
        ...(isrcLookup?.outcomes.filter((outcome) => outcome.status === "recognized" && outcome.provider !== "spotify").map((outcome) => outcome.provider) ?? []),
        ...(masterTags ? ["id3"] : []),
        ...(job.filename ? ["filename"] : []),
        ...attemptedRecognitionProviders,
      ],
      ...(metadataSourcesUnavailable.length ? { metadataSourcesUnavailable } : {}),
      // Preserve automatic ISRC catalogue outcomes in the exact report input.
      // These are distinct from submitted DSP links and must survive initial
      // generation as well as saved-report replay.
      providerOutcomes: isrcLookup?.outcomes ?? [],
      auddRecognitionStatus: recognitionProviderOutcome,
      // This collection is deliberately restricted to the links supplied by
      // the user. ISRC discovery contributes reconciled field provenance but
      // does not masquerade as a submitted DSP link in reports or coverage charts.
      catalogSources: catalogResults.map((result) => ({
        platform: result.link.platform,
        catalogId: result.link.catalogId,
        canonicalUrl: result.link.canonicalUrl,
        status: result.status,
        reason: catalogLookupReason(result.status),
      })),
      sourceCombination: hasMaster && hasCatalog ? "master_and_dsp" : hasMaster ? "master_only" : "dsp_only",
      ...(hasMaster ? { masterAudio: { evidenceClass: "OBSERVED", provenance: "uploaded_audio_master" } } : {}),
    };
    const assessmentMetadataSources = metadataSources
      .map(assessmentSafeCatalogMetadata)
      .filter((source): source is CatalogMetadata => source !== null);
    const assessmentMetadata = assessmentMetadataSources[0] ?? undefined;
    const assessmentMetadataInput = {
      ...assessmentCatalogMetadataInput(metadataSources),
      ...(masterTags ? { id3: masterTags } : {}),
      ...(job.filename ? { filename: job.filename } : {}),
      audd: recognitionMetadataInput(recognition),
    };
    const assessmentReconciliation = reconcileMetadata(assessmentMetadataInput);
    const conflictedFields = new Set(assessmentReconciliation.conflicts.map((conflict) => conflict.field));
    const sourceIdentity = assessmentReconciliation.identity;
    const spotifyArtistRecord = metadataSources.find((source) =>
      source.platform === "spotify"
      && source.artistId
      && source.primaryArtist?.trim().toLocaleLowerCase() === sourceIdentity.artist?.trim().toLocaleLowerCase()
    );
    const assessmentArtistId = !conflictedFields.has("artist") ? spotifyArtistRecord?.artistId ?? null : null;
    const assessmentIdentity: TrackIdentity = Object.freeze({
      ...sourceIdentity,
      artistId: assessmentArtistId,
      title: conflictedFields.has("title") ? null : sourceIdentity.title,
      artist: conflictedFields.has("artist") ? null : sourceIdentity.artist,
      album: conflictedFields.has("album") ? null : sourceIdentity.album,
      isrc: conflictedFields.has("isrc") ? null : sourceIdentity.isrc,
      upc: conflictedFields.has("upc") ? null : sourceIdentity.upc,
      label: conflictedFields.has("label") ? null : sourceIdentity.label,
      releaseDate: conflictedFields.has("releaseDate") ? null : sourceIdentity.releaseDate,
      fieldProvenance: Object.freeze({
        ...sourceIdentity.fieldProvenance,
        title: conflictedFields.has("title") ? null : sourceIdentity.fieldProvenance.title,
        artist: conflictedFields.has("artist") ? null : sourceIdentity.fieldProvenance.artist,
        album: conflictedFields.has("album") ? null : sourceIdentity.fieldProvenance.album,
        isrc: conflictedFields.has("isrc") ? null : sourceIdentity.fieldProvenance.isrc,
        upc: conflictedFields.has("upc") ? null : sourceIdentity.fieldProvenance.upc,
        label: conflictedFields.has("label") ? null : sourceIdentity.fieldProvenance.label,
        releaseDate: conflictedFields.has("releaseDate") ? null : sourceIdentity.fieldProvenance.releaseDate,
      }),
    });
    let externalResearch: ExternalResearchResult | null = null;
    if (deps.researchExternalContext) {
      const artistIdentityReconciled = Boolean(
        assessmentIdentity.artist
        && !conflictedFields.has("artist")
        && assessmentReconciliation.reconciledRecordingFields.includes("artist"),
      );
      const genreCue = selectExternalResearchGenreCue({
        catalogGenres: metadataSources.map(source => source.genre),
        fusedGenres: genreClassification.genres.map(genre => genre.label),
        audioGenre: masterDna?.audioGenreInference ?? null,
      });
      if (!artistIdentityReconciled && !genreCue) {
        externalResearch = {
          status: "not_attempted",
          query: { artist: null, title: null, genre: null },
          items: [],
          limitations: ["External research was not attempted because neither a reconciled artist identity nor a sufficiently specific genre cue was available."],
        };
      } else {
        try {
          externalResearch = await awaitWithStage(deps, "external_research", 25_000, (signal) =>
            deps.researchExternalContext!(
              artistIdentityReconciled ? assessmentIdentity.artist : null,
              artistIdentityReconciled ? assessmentIdentity.title : null,
              signal,
              genreCue,
            ),
          );
        } catch (error) {
          if (deps.signal?.aborted) throw leaseLostError(deps.signal);
          externalResearch = {
            status: "unavailable",
            query: { artist: artistIdentityReconciled ? assessmentIdentity.artist : null, title: artistIdentityReconciled ? assessmentIdentity.title : null, genre: genreCue },
            items: [],
            limitations: ["External context research was unavailable; the audio and reconciled catalogue evidence remain authoritative."],
          };
        }
      }
    }
    // Artist intelligence is optional enrichment. Only a reconciled artist
    // identity is queried; missing providers never block the audio/catalogue audit.
    let artistIntelligence: Record<string, unknown> = {
      status: "partial",
      communityMetrics: null,
      contributorCredits: [],
      projection: null,
      limitations: ["Artist intelligence was not available from the configured public sources."],
    };
    const assessmentArtist = assessmentIdentity.artist;
    const assessmentTitle = assessmentIdentity.title;
    const reconciledArtist = typeof assessmentArtist === "string" && assessmentArtist.trim().length > 0
      && !conflictedFields.has("artist")
      && assessmentReconciliation.reconciledRecordingFields.includes("artist")
      ? assessmentArtist.trim() : null;
    const reconciledTitle = typeof assessmentTitle === "string" && assessmentTitle.trim().length > 0
      && !conflictedFields.has("title")
      && assessmentReconciliation.reconciledRecordingFields.includes("title")
      ? assessmentTitle.trim() : null;
    if (reconciledArtist) {
      const musicBrainzRecording = metadataSources.find(source =>
        source.platform === "musicbrainz" && source.catalogId
        && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(source.catalogId),
      );
      const creditSourcePermitted = providerDecision("musicbrainz").commercialStatus === "allowed";
      const [communityResult, trackResult, creditResult, chartmetricResult] = await Promise.allSettled([
        process.env.LASTFM_API_KEY && providerDecision("lastfm").enabled
          ? awaitWithStage(deps, "artist_community_metrics", 8_000, signal =>
              new LastFmMetricsClient().artistInfo(reconciledArtist, signal), false)
          : Promise.resolve(null),
        process.env.LASTFM_API_KEY && providerDecision("lastfm").enabled && reconciledTitle
          ? awaitWithStage(deps, "track_community_metrics", 8_000, signal =>
              new LastFmMetricsClient().trackInfo(reconciledArtist, reconciledTitle!, signal), false)
          : Promise.resolve(null),
        creditSourcePermitted && musicBrainzRecording && providerDecision("musicbrainz").enabled
          ? awaitWithStage(deps, "contributor_credit_lookup", 8_000, signal =>
              new MusicBrainzCreditsClient().lookupRecordingCredits(musicBrainzRecording.catalogId!, signal), false)
          : Promise.resolve([]),
        process.env.CHARTMETRIC_REFRESH_TOKEN && providerDecision("chartmetric").enabled
          ? awaitWithStage(deps, "chartmetric_artist_intelligence", 8_000, async signal => {
              const client = new ChartmetricClient();
              const candidates = await client.searchArtists(reconciledArtist, signal);
              const exact = candidates.filter(candidate =>
                candidate.name.trim().toLocaleLowerCase() === reconciledArtist.trim().toLocaleLowerCase(),
              );
              if (exact.length !== 1) return null;
              const candidate = exact[0];
              const profile = await client.artistProfile(candidate.id, signal);
              return profile ? { profile, candidate } : null;
            }, false)
          : Promise.resolve(null),
      ]);
      const communityMetrics = communityResult.status === "fulfilled" ? communityResult.value : null;
      const trackCommunityMetrics = trackResult.status === "fulfilled" ? trackResult.value : null;
      const chartmetricEnrichment = chartmetricResult.status === "fulfilled" ? chartmetricResult.value : null;
      const chartmetricProfile = chartmetricEnrichment?.profile ?? null;
      const chartmetricCandidate = chartmetricEnrichment?.candidate ?? null;
      const spotifyProfileSource = metadataSources.find(source =>
        source.platform === "spotify" && source.raw.artistProfile && typeof source.raw.artistProfile === "object",
      );
      const spotifyProfile = spotifyProfileSource?.raw.artistProfile && typeof spotifyProfileSource.raw.artistProfile === "object"
        ? spotifyProfileSource.raw.artistProfile as Record<string, unknown> : null;
      const spotifyFollowers = typeof spotifyProfile?.followers === "number" && Number.isSafeInteger(spotifyProfile.followers) && spotifyProfile.followers >= 0
        ? spotifyProfile.followers : null;
      const spotifyPopularity = typeof spotifyProfile?.popularity === "number" && Number.isFinite(spotifyProfile.popularity) && spotifyProfile.popularity >= 0 && spotifyProfile.popularity <= 100
        ? spotifyProfile.popularity : null;
      const spotifyProfileRetrievedAt = typeof spotifyProfile?.retrievedAt === "string" && Number.isFinite(Date.parse(spotifyProfile.retrievedAt))
        ? spotifyProfile.retrievedAt : null;
      const listenBrainzMetrics = communityMetrics?.artist.trim().toLocaleLowerCase() === reconciledArtist.trim().toLocaleLowerCase()
        && communityMetrics?.mbid && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(communityMetrics.mbid)
        && providerDecision("listenbrainz").enabled
        ? await awaitWithStage(deps, "listenbrainz_artist_metrics", 8_000, signal =>
            new ListenBrainzClient().artistStats(communityMetrics.mbid!, "all_time", signal), false).catch(() => null)
        : null;
      const rawCredits = creditResult.status === "fulfilled" ? creditResult.value : [];
      const youtubeChannelMetrics = metadataSources.map(source => {
        const value = source.raw && typeof source.raw === "object" && !Array.isArray(source.raw)
          ? (source.raw as Record<string, unknown>).youtubeChannelMetrics : null;
        if (!value || typeof value !== "object" || Array.isArray(value)
          || (value as Record<string, unknown>).provider !== "youtube_data_api") return null;
        const channelTitle = typeof (value as Record<string, unknown>).channelTitle === "string"
          ? (value as Record<string, unknown>).channelTitle : "";
        return reconciledArtist && matchesArtistChannelTitle(channelTitle, reconciledArtist)
          ? value as Record<string, unknown> : null;
      }).find((value): value is Record<string, unknown> => value !== null) ?? null;
      const mixcloudMetrics = metadataSources.map(source => {
        const value = source.raw && typeof source.raw === "object" && !Array.isArray(source.raw)
          ? (source.raw as Record<string, unknown>).mixcloudMetrics : null;
        if (!value || typeof value !== "object" || Array.isArray(value)
          || (value as Record<string, unknown>).provider !== "mixcloud") return null;
        return value as Record<string, unknown>;
      }).find((value): value is Record<string, unknown> => value !== null) ?? null;
      const mixcloudUploader = mixcloudMetrics?.uploader && typeof mixcloudMetrics.uploader === "object"
        ? mixcloudMetrics.uploader as Record<string, unknown> : null;
      const mixcloudProfileMatches = Boolean(mixcloudUploader
        && matchesArtistChannelTitle(typeof mixcloudUploader.name === "string" ? mixcloudUploader.name : "", reconciledArtist));
      const mixcloudProfileCandidate = mixcloudProfileMatches && mixcloudUploader ? {
        followerCount: typeof mixcloudUploader.followerCount === "number" ? mixcloudUploader.followerCount : null,
        listenCount: typeof mixcloudUploader.listenCount === "number" ? mixcloudUploader.listenCount : null,
        cloudcastCount: typeof mixcloudUploader.cloudcastCount === "number" ? mixcloudUploader.cloudcastCount : null,
        sourceUrl: typeof mixcloudUploader.url === "string" ? mixcloudUploader.url : null,
        retrievedAt: typeof mixcloudMetrics?.retrievedAt === "string" ? mixcloudMetrics.retrievedAt : null,
      } : null;
      const mixcloudProfileMetrics = mixcloudProfileCandidate
        && (mixcloudProfileCandidate.followerCount !== null || mixcloudProfileCandidate.listenCount !== null || mixcloudProfileCandidate.cloudcastCount !== null)
        ? mixcloudProfileCandidate : null;
      const contributorCredits = normalizeContributorCredits(rawCredits.map(item => ({
        name: item.name, role: item.role, source: item.source,
        sourceUrl: item.sourceUrl, sourceId: item.artistId,
      })));
      const intelligenceEvidence: EvidenceRecord[] = [
        ...(communityMetrics?.listeners === null || !communityMetrics ? [] : [{
          id: "lastfm-community-listeners", subject: reconciledArtist,
          metric: "lastfm_community_listeners", value: communityMetrics.listeners,
          unit: "Last.fm listeners", source: "Last.fm", sourceUrl: communityMetrics.url,
          retrievedAt: communityMetrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true,
          notes: "Last.fm community platform indicator; not DSP reach or monthly listeners.",
        }]),
        ...(communityMetrics?.playcount === null || !communityMetrics ? [] : [{
          id: "lastfm-community-playcount", subject: reconciledArtist,
          metric: "lastfm_community_playcount", value: communityMetrics.playcount,
          unit: "Last.fm plays", source: "Last.fm", sourceUrl: communityMetrics.url,
          retrievedAt: communityMetrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true,
          notes: "Last.fm community play count; not DSP stream totals.",
        }]),
        ...(listenBrainzMetrics ? [{
          id: "listenbrainz-community-listens", subject: reconciledArtist,
          metric: "listenbrainz_community_listens", value: listenBrainzMetrics.totalListenCount,
          unit: "ListenBrainz listens", source: "ListenBrainz", sourceUrl: listenBrainzMetrics.sourceUrl,
          retrievedAt: listenBrainzMetrics.retrievedAt, kind: "community_indicator" as const,
          confidence: 0.55, observed: true,
          notes: "ListenBrainz community listen count; not DSP streams or unique audience. Named listener identities are discarded.",
        }] : []),
        ...(spotifyFollowers === null || !spotifyProfileRetrievedAt ? [] : [{
          id: "spotify-public-artist-followers", subject: reconciledArtist,
          metric: "spotify_artist_followers", value: spotifyFollowers,
          unit: "Spotify followers", source: "Spotify",
          sourceUrl: typeof spotifyProfile?.sourceUrl === "string" ? spotifyProfile.sourceUrl : null,
          retrievedAt: spotifyProfileRetrievedAt, kind: "community_indicator" as const,
          confidence: 0.75, observed: true,
          notes: "Public Spotify artist follower count; not monthly listeners, streams or verified engagement.",
        }]),
        ...(spotifyPopularity === null || !spotifyProfileRetrievedAt ? [] : [{
          id: "spotify-public-artist-popularity", subject: reconciledArtist,
          metric: "spotify_artist_popularity", value: spotifyPopularity,
          unit: "Spotify popularity (0–100)", source: "Spotify",
          sourceUrl: typeof spotifyProfile?.sourceUrl === "string" ? spotifyProfile.sourceUrl : null,
          retrievedAt: spotifyProfileRetrievedAt, kind: "community_indicator" as const,
          confidence: 0.65, observed: true,
          notes: "Spotify's platform popularity indicator; not a stream count, listener count or engagement rate.",
        }]),
        ...(typeof mixcloudProfileMetrics?.followerCount === "number" && mixcloudProfileMetrics.retrievedAt ? [{
          id: "mixcloud-uploader-followers", subject: reconciledArtist,
          metric: "mixcloud_uploader_followers", value: mixcloudProfileMetrics.followerCount,
          unit: "Mixcloud uploader followers", source: "Mixcloud",
          sourceUrl: mixcloudProfileMetrics.sourceUrl, retrievedAt: mixcloudProfileMetrics.retrievedAt,
          kind: "community_indicator" as const, confidence: 0.7, observed: true,
          notes: "Public Mixcloud uploader profile followers; not unique listeners, monthly listeners or DSP audience.",
        }] : []),
        ...(typeof mixcloudProfileMetrics?.listenCount === "number" && mixcloudProfileMetrics.retrievedAt ? [{
          id: "mixcloud-uploader-listens", subject: reconciledArtist,
          metric: "mixcloud_uploader_listens", value: mixcloudProfileMetrics.listenCount,
          unit: "Mixcloud uploader profile listens", source: "Mixcloud",
          sourceUrl: mixcloudProfileMetrics.sourceUrl, retrievedAt: mixcloudProfileMetrics.retrievedAt,
          kind: "community_indicator" as const, confidence: 0.65, observed: true,
          notes: "Public Mixcloud uploader profile listen counter; not unique listeners or DSP streams.",
        }] : []),
        ...(typeof youtubeChannelMetrics?.subscriberCount === "number" ? [{
          id: "youtube-channel-subscribers", subject: reconciledArtist,
          metric: "youtube_channel_subscribers", value: youtubeChannelMetrics.subscriberCount,
          unit: "YouTube channel subscribers", source: "YouTube Data API",
          sourceUrl: typeof youtubeChannelMetrics.sourceUrl === "string" ? youtubeChannelMetrics.sourceUrl : null,
          retrievedAt: typeof youtubeChannelMetrics.retrievedAt === "string" ? youtubeChannelMetrics.retrievedAt : new Date().toISOString(),
          kind: "external_record" as const, confidence: 0.8, observed: true,
          notes: "Public subscriber count for the channel linked to the submitted YouTube video; not music DSP listeners or audience geography.",
        }] : []),
        ...(typeof youtubeChannelMetrics?.totalChannelViews === "number" ? [{
          id: "youtube-channel-views", subject: reconciledArtist,
          metric: "youtube_channel_total_views", value: youtubeChannelMetrics.totalChannelViews,
          unit: "YouTube channel views", source: "YouTube Data API",
          sourceUrl: typeof youtubeChannelMetrics.sourceUrl === "string" ? youtubeChannelMetrics.sourceUrl : null,
          retrievedAt: typeof youtubeChannelMetrics.retrievedAt === "string" ? youtubeChannelMetrics.retrievedAt : new Date().toISOString(),
          kind: "external_record" as const, confidence: 0.8, observed: true,
          notes: "Lifetime public views across the linked YouTube channel; not track-level plays or music DSP streams.",
        }] : []),
        ...(typeof chartmetricCandidate?.spotifyMonthlyListeners === "number" ? [{
          id: "chartmetric-spotify-monthly-listeners", subject: reconciledArtist,
          metric: "chartmetric_spotify_monthly_listeners", value: chartmetricCandidate.spotifyMonthlyListeners,
          unit: "Spotify monthly listeners (Chartmetric-sourced)", source: "Chartmetric",
          sourceUrl: chartmetricCandidate.sourceUrl, retrievedAt: chartmetricCandidate.retrievedAt,
          kind: "external_record" as const, confidence: 0.7, observed: true,
          notes: "Chartmetric-sourced Spotify monthly-listener metric; vendor-aggregated, not a direct Spotify for Artists export or stream total.",
        }] : []),
        ...(typeof chartmetricCandidate?.spotifyFollowers === "number" ? [{
          id: "chartmetric-spotify-followers", subject: reconciledArtist,
          metric: "chartmetric_spotify_followers", value: chartmetricCandidate.spotifyFollowers,
          unit: "Spotify followers (Chartmetric-sourced)", source: "Chartmetric",
          sourceUrl: chartmetricCandidate.sourceUrl, retrievedAt: chartmetricCandidate.retrievedAt,
          kind: "external_record" as const, confidence: 0.7, observed: true,
          notes: "Chartmetric-sourced Spotify follower metric; vendor-aggregated and not a direct Spotify for Artists export.",
        }] : []),
        ...(typeof chartmetricProfile?.chartmetricScore === "number" ? [{
          id: "chartmetric-artist-score", subject: reconciledArtist,
          metric: "chartmetric_artist_score", value: chartmetricProfile.chartmetricScore,
          unit: "Chartmetric artist score", source: "Chartmetric",
          sourceUrl: chartmetricProfile.sourceUrl, retrievedAt: chartmetricProfile.retrievedAt,
          kind: "external_record" as const, confidence: 0.75, observed: true,
          notes: "Vendor-computed cross-platform artist score; not a direct DSP stream count, engagement rate or independent first-party metric.",
        }] : []),
        ...(typeof chartmetricProfile?.chartmetricRank === "number" ? [{
          id: "chartmetric-artist-rank", subject: reconciledArtist,
          metric: "chartmetric_artist_rank", value: chartmetricProfile.chartmetricRank,
          unit: "Chartmetric artist rank", source: "Chartmetric",
          sourceUrl: chartmetricProfile.sourceUrl, retrievedAt: chartmetricProfile.retrievedAt,
          kind: "external_record" as const, confidence: 0.75, observed: true,
          notes: "Vendor-computed cross-platform rank; ranking is relative to Chartmetric's methodology and coverage.",
        }] : []),
      ];
      if (trackCommunityMetrics?.listeners !== null && trackCommunityMetrics) intelligenceEvidence.push({
        id: "lastfm-track-community-listeners", subject: reconciledArtist + " — " + trackCommunityMetrics.title,
        metric: "lastfm_track_community_listeners", value: trackCommunityMetrics.listeners,
        unit: "Last.fm listeners", source: "Last.fm", sourceUrl: trackCommunityMetrics.url,
        retrievedAt: trackCommunityMetrics.retrievedAt, kind: "community_indicator",
        confidence: 0.65, observed: true, notes: "Track-level Last.fm community listeners; not DSP streams or unique DSP listeners.",
      });
      if (trackCommunityMetrics?.playcount !== null && trackCommunityMetrics) intelligenceEvidence.push({
        id: "lastfm-track-community-playcount", subject: reconciledArtist + " — " + trackCommunityMetrics.title,
        metric: "lastfm_track_community_playcount", value: trackCommunityMetrics.playcount,
        unit: "Last.fm plays", source: "Last.fm", sourceUrl: trackCommunityMetrics.url,
        retrievedAt: trackCommunityMetrics.retrievedAt, kind: "community_indicator",
        confidence: 0.65, observed: true, notes: "Track-level Last.fm community plays; not DSP stream totals.",
      });
      const projection = buildArtistProjection({ artist: reconciledArtist, evidence: intelligenceEvidence });
      const limitations = [
        ...(!communityMetrics ? ["Last.fm artist-level community indicators were unavailable or not configured."] : []),
        ...(communityMetrics?.mbid && !listenBrainzMetrics ? ["ListenBrainz aggregate artist-listening data was unavailable for the matched MusicBrainz artist identity."] : []),
        ...(assessmentIdentity.title && !trackCommunityMetrics ? ["Last.fm track-level community indicators were unavailable or not configured."] : []),
        ...(!youtubeChannelMetrics ? ["YouTube channel metrics were unavailable; channel statistics are included only when a submitted YouTube video resolves to a channel and the Data API is configured."] : []),
        ...(providerDecision("chartmetric").enabled && !chartmetricProfile ? ["Chartmetric returned no unique exact artist match or its authorised API data was unavailable."] : []),
        ...(!creditSourcePermitted ? ["MusicBrainz contributor credits are withheld from client reports until commercial-use permission is confirmed; operator-only source lookup remains available."] : !contributorCredits.length ? ["No contributor relationships were returned by the permitted source; this does not prove that no credits exist."] : []),
        "Confirmed DSP stream totals, verified saves/shares/comments, monthly listeners and audience geography require separate authorised source data; they are not inferred here.",
        ...projection.limitations,
      ];
      artistIntelligence = {
        status: communityMetrics || listenBrainzMetrics || spotifyFollowers !== null || spotifyPopularity !== null || youtubeChannelMetrics || mixcloudProfileMetrics || chartmetricProfile || chartmetricCandidate || contributorCredits.length ? "partial" : "unavailable",
        artist: reconciledArtist,
        retrievedAt: communityMetrics?.retrievedAt ?? listenBrainzMetrics?.retrievedAt ?? spotifyProfileRetrievedAt ?? (typeof youtubeChannelMetrics?.retrievedAt === "string" ? youtubeChannelMetrics.retrievedAt : null) ?? (typeof mixcloudMetrics?.retrievedAt === "string" ? mixcloudMetrics.retrievedAt : null) ?? chartmetricProfile?.retrievedAt ?? chartmetricCandidate?.retrievedAt ?? rawCredits[0]?.retrievedAt ?? null,
        communityMetrics,
        listenBrainzMetrics,
        spotifyProfileMetrics: spotifyFollowers !== null || spotifyPopularity !== null ? { followers: spotifyFollowers, popularity: spotifyPopularity, sourceUrl: spotifyProfile?.sourceUrl ?? null, retrievedAt: spotifyProfileRetrievedAt } : null,
        youtubeChannelMetrics,
        mixcloudCloudcastMetrics: mixcloudMetrics,
        mixcloudProfileMetrics,
        chartmetricProfile,
        chartmetricCandidate,
        trackCommunityMetrics,
        contributorCredits: creditSourcePermitted ? contributorCredits : [],
        contributorCreditStatus: !creditSourcePermitted ? "withheld_pending_commercial_permission" : contributorCredits.length ? "available" : "no_credits_returned",
        evidence: intelligenceEvidence,
        projection,
        streaming: {
          confirmedDspStreams: null,
          status: "not_available_from_configured_sources",
          note: "Last.fm and ListenBrainz counts are community-platform indicators, not DSP stream totals, unique audience or market share.",
        },
        audience: {
          verifiedEngagementRate: null,
          verifiedGeography: null,
          status: "not_available_from_configured_sources",
        },
        placement: {
          status: "requires_sourced_curator_and_submission_data",
          opportunities: [],
        },
        limitations,
      };
    }
    const sourceReconciliation = evidence.reconciliation && typeof evidence.reconciliation === "object"
      ? evidence.reconciliation as Record<string, unknown> : {};
    const sourceReleaseContextDifferences = Array.isArray(sourceReconciliation.releaseContextDifferences)
      ? sourceReconciliation.releaseContextDifferences : [];
    const assessmentReleaseContextDifferences = Array.isArray(assessmentReconciliation.releaseContextDifferences)
      ? assessmentReconciliation.releaseContextDifferences : [];
    const releaseContextDifferences = sourceReleaseContextDifferences.length
      ? sourceReleaseContextDifferences : assessmentReleaseContextDifferences;
    const reconciliationStatus = sourceReconciliation.status === "conflict" || assessmentReconciliation.status === "conflict"
      ? "conflict"
      : sourceReconciliation.status === "partial" || releaseContextDifferences.length > 0
        ? "partial" : assessmentReconciliation.status;
    const assessmentReconciliationEvidence = sanitizeProviderIdentifiers({
      ...sourceReconciliation,
      status: reconciliationStatus,
      evidenceClass: reconciliationStatus === "reconciled"
        ? "RECONCILED"
        : assessmentIdentity.sourceProviders.length > 0 ? "RECOGNIZED" : null,
      reconciledFields: Array.isArray(sourceReconciliation.reconciledFields)
        ? sourceReconciliation.reconciledFields : assessmentReconciliation.reconciledFields,
      reconciledRecordingFields: Array.isArray(sourceReconciliation.reconciledRecordingFields)
        ? sourceReconciliation.reconciledRecordingFields : assessmentReconciliation.reconciledRecordingFields,
      releaseContextFields: Array.isArray(sourceReconciliation.releaseContextFields)
        ? sourceReconciliation.releaseContextFields : assessmentReconciliation.releaseContextFields,
      conflicts: enrichConflictValuesFromProviders(
        mergeMetadataConflictRows(sourceReconciliation.conflicts, assessmentReconciliation.conflicts),
        metadataSources,
      ),
      releaseContextDifferences: mergeReleaseContextDifferences(sourceReleaseContextDifferences, assessmentReleaseContextDifferences),
      identity: identityEvidence(assessmentIdentity),
    }) as Record<string, unknown>;
    const assessmentRecognition = recognitionEvidence(recognition, recognitionProviderOutcome, recognitionWasAttempted);
    delete assessmentRecognition.spotifyId;
    // Keep the assessment/report provider inventory complete: submitted DSP
    // links and the independent ISRC-resolved MusicBrainz lookup are distinct
    // sources. Prefer a returned MusicBrainz record over its outcome summary,
    // and include the outcome when no recording was returned.
    const assessmentCatalogSources: Array<{
      platform: string;
      catalogId: string | null;
      canonicalUrl: string | null;
      status: string;
      reason: string;
    }> = [
      ...catalogResults.filter((result) => result.link.platform !== "spotify").map((result) => ({
        platform: result.link.platform,
        catalogId: result.link.catalogId,
        canonicalUrl: result.link.canonicalUrl,
        status: result.status,
        reason: catalogLookupReason(result.status),
      })),
      ...metadataSources.filter((source) => source.platform === "musicbrainz").map((source) => ({
        platform: source.platform,
        catalogId: source.catalogId,
        canonicalUrl: source.canonicalUrl,
        status: source.evidenceStatus,
        reason: source.evidenceStatus === "recognized"
          ? "MusicBrainz returned a single recording match for the supplied ISRC."
          : "MusicBrainz returned partial or ambiguous recording evidence; unresolved identity fields were withheld.",
      })),
    ];
    // Collapse duplicate references to the same provider record while
    // preserving distinct catalogue IDs from the same DSP.
    const uniqueAssessmentCatalogSources = [...new Map(
      assessmentCatalogSources.map((source) => [
        `${source.platform}:${source.catalogId ?? source.canonicalUrl ?? source.status}`,
        source,
      ] as const),
    ).values()];
    const knownAssessmentProviders = new Set(uniqueAssessmentCatalogSources.map((source) => source.platform));
    for (const outcome of isrcLookup?.outcomes ?? []) {
      if (outcome.provider === "spotify" || knownAssessmentProviders.has(outcome.provider)) continue;
      uniqueAssessmentCatalogSources.push({
        platform: outcome.provider,
        catalogId: null,
        canonicalUrl: null,
        status: outcome.status,
        reason: outcome.reason,
      });
      knownAssessmentProviders.add(outcome.provider);
    }
    const metadataSourcesChecked = [...new Set([
      ...catalogResults.filter((result) => result.link.platform !== "spotify").map((result) => result.link.platform),
      ...(isrcLookup?.outcomes.filter((outcome) => outcome.provider !== "spotify").map((outcome) => outcome.provider) ?? []),
      ...(masterTags ? ["id3"] : []),
      ...(job.filename ? ["filename"] : []),
      ...attemptedRecognitionProviders,
    ])];
    const musicBrainzCommunityTags = [...new Map(
      metadataSources
        .filter((source) => source.platform === "musicbrainz")
        .flatMap((source) => {
          const raw = source.raw && typeof source.raw === "object" ? source.raw as Record<string, unknown> : {};
          return Array.isArray(raw.tags)
            ? raw.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0).map((tag) => tag.trim())
            : [];
        })
        .map((tag) => [tag.toLowerCase(), tag] as const),
    ).values()].slice(0, 12);
    const assessmentEvidence = {
      ...(assessmentMetadata ? catalogEvidence(assessmentMetadata, assessmentIdentity) : { auditType: evidence.auditType }),
      ...assessmentRecognition,
      ...identityEvidence(assessmentIdentity),
      evidenceClass: assessmentReconciliation.status === "reconciled"
        ? "RECONCILED"
        : assessmentIdentity.sourceProviders.length > 0 ? "RECOGNIZED" : null,
      identity: identityEvidence(assessmentIdentity),
      reconciliation: assessmentReconciliationEvidence,
      ...(externalResearch ? { externalResearch } : {}),
      // Third-party artist intelligence remains in the report evidence envelope only.
      // Do not forward provider metrics to an LLM until each source explicitly permits that use.
      genreClassification,
      metadataSourcesChecked,
      musicBrainzCommunityTags,
      musicBrainzCommunityTagsNote: "MusicBrainz community tags are user-contributed annotations, not verified genre labels or audio measurements; use only as secondary context.",
      ...(metadataSourcesUnavailable.length ? { metadataSourcesUnavailable } : {}),
      auddRecognitionStatus: recognitionProviderOutcome,
      // The assessment input also distinguishes submitted DSP links from
      // automatically resolved ISRC metadata; MusicBrainz remains available
      // through the reconciled identity and field-level provenance.
      catalogSources: uniqueAssessmentCatalogSources,
      sourceCombination: evidence.sourceCombination,
      ...(hasMaster ? { masterAudio: { evidenceClass: "OBSERVED", provenance: "uploaded_audio_master" } } : {}),
    };
    const assessmentLifecycle = resolveMarketingLifecycle({
      evidence: assessmentEvidence,
      executionMode: hasMaster ? (hasCatalog ? "combined" : "master") : hasCatalog ? "dsp_link" : "master",
      generatedAt: new Date().toISOString(),
    });
    const assessmentEvidenceForProvider = {
      ...assessmentEvidence,
      releaseLifecycle: assessmentLifecycle.lifecycle,
      releaseLifecycleReason: assessmentLifecycle.nextGate,
      releaseDateDetermined: assessmentLifecycle.releaseDateDetermined,
      identityConfidence: assessmentLifecycle.identityConfidence,
    };
    const sonicDnaBase = masterDna
      ? dnaEvidence(masterDna)
      : assessmentMetadata
        ? catalogSonicDna(assessmentMetadata)
        : null;
    const sonicDna = sonicDnaBase ? {
      ...sonicDnaBase,
      genreClassification,
      genreContext: genreClassification.genres.map((genre) => genre.label),
    } : null;
    // Playlist discovery is independent of A&R generation once identity and
    // sonic context are reconciled. Start it now so its network latency overlaps
    // the much longer LLM assessment rather than extending report turnaround.
    const playlistDiscoveryPromise: Promise<PlaylistDiscoveryResult | null> = (async () => {
      if (!normalizedIsrc || !deps.discoverPlaylists) return null;
      const providerMoodTags = metadataSources.flatMap((source) => source.sonicProfile?.moodTags ?? []);
      const playlistMoodContext = buildPlaylistMoodContext(providerMoodTags, masterDna);
      const playlistInput: PlaylistDiscoveryInput = {
        isrc: normalizedIsrc,
        artist: assessmentIdentity.artist ?? identity.artist,
        title: assessmentIdentity.title ?? identity.title,
        primaryGenre: genreClassification.primaryGenre,
        adjacentLanes: genreClassification.adjacentLanes,
        moodTags: playlistMoodContext.moodTags,
        moodSource: playlistMoodContext.moodSource,
      };
      try {
        return await awaitWithStage(deps, "playlist_discovery", 25_000, (signal) =>
          deps.discoverPlaylists!(playlistInput, signal),
        );
      } catch (error) {
        return {
          status: "unavailable",
          candidates: [],
          outcomes: [{
            provider: "spotify",
            status: "unavailable",
            reason: deps.signal?.aborted
              ? "Playlist discovery was cancelled with the audit."
              : error instanceof Error ? error.message.slice(0, 180) : "Playlist discovery was unavailable.",
          }],
        };
      }
    })();
    const assessment = await awaitWithStage(deps, "ai_assessment", AI_ASSESSMENT_STAGE_TIMEOUT_MS, (signal) => deps.generateAssessment({
      evidence: assessmentEvidenceForProvider,
      sonicDna,
      catalogMetadata: assessmentMetadata || externalResearch
        ? {
            ...(assessmentMetadata ? catalogEvidence(assessmentMetadata, assessmentIdentity) : {}),
            ...identityEvidence(assessmentIdentity),
            identity: identityEvidence(assessmentIdentity),
            reconciliation: assessmentReconciliationEvidence,
            catalogSources: assessmentEvidence.catalogSources,
            releaseLifecycle: assessmentLifecycle.lifecycle,
            releaseLifecycleReason: assessmentLifecycle.nextGate,
            ...(externalResearch ? { externalResearch } : {}),
          }
        : null,
    }, signal));
    await awaitWithStage(deps, "assessment_persist", 15_000, (signal) => deps.saveAssessment(jobId, job.claimToken, assessment, signal));

    const playlistDiscovery = await playlistDiscoveryPromise;
    const placementGenres = [
      genreClassification.primaryGenre,
      ...genreClassification.adjacentLanes,
    ].filter((value): value is string => typeof value === "string" && value.trim().length > 0);
    const placementCandidates: PlacementCandidate[] = (playlistDiscovery?.candidates ?? []).map(candidate => ({
      id: candidate.provider + ":" + candidate.id,
      name: candidate.name,
      source: candidate.provider,
      sourceUrl: candidate.sourceUrl,
      genres: [...candidate.genreMatches, ...candidate.moodMatches],
      markets: [],
      editorialStatus: "unknown",
      acceptingSubmissions: null,
    }));
    const placementRecommendations = rankPlacementOpportunities(placementGenres, [], placementCandidates);
    artistIntelligence = {
      ...artistIntelligence,
      placement: {
        status: placementRecommendations.length ? "ranked_public_playlist_leads" : "no_sourced_playlist_candidates",
        opportunities: placementRecommendations,
        note: "Relevance ranking uses returned catalogue genre/mood matches only. It does not imply curator interest, editorial approval, audience reach or guaranteed placement.",
      },
    };


    // The report-facing evidence retains source attribution and conflicts,
    // but excludes provider-internal Spotify identifiers and raw submitted URLs.
    // Lifecycle remains recoverable from sourceCombination and the sanitized
    // catalogue inventory below.
    const reportEvidenceBase = sanitizeProviderIdentifiers(Object.fromEntries(
      Object.entries(evidence).filter(([key]) =>
        !["spotifyId", "catalogUrl", "catalogUrls"].includes(key),
      ),
    )) as Record<string, unknown>;
    const reportSourceEvidence = {
      ...reportEvidenceBase,
      catalogMetadata: assessmentMetadata
        ? catalogEvidence(assessmentMetadata, assessmentIdentity)
        : null,
      catalogSources: uniqueAssessmentCatalogSources,
      artist: assessmentIdentity.artist,
      title: assessmentIdentity.title,
      album: assessmentIdentity.album,
      isrc: assessmentIdentity.isrc,
      upc: assessmentIdentity.upc,
      label: assessmentIdentity.label,
      releaseDate: assessmentIdentity.releaseDate,
      fieldProvenance: assessmentIdentity.fieldProvenance,
      releaseLifecycle: assessmentLifecycle.lifecycle,
      releaseLifecycleReason: assessmentLifecycle.nextGate,
      releaseDateDetermined: assessmentLifecycle.releaseDateDetermined,
      identityConfidence: assessmentLifecycle.identityConfidence,
      ...(playlistDiscovery ? { playlistDiscovery } : {}),
    };
    // Persist one canonical evidence envelope with both report tiers. The AI
    // assessment and the PDFs now reference the exact same sanitized evidence
    // projection, while retaining the broader source record for auditability.
    const canonicalEvidence = Object.freeze({
      schemaVersion: "1.0.0",
      auditId: jobId,
      sourceEvidence: reportSourceEvidence,
      // The provider may need broader internal identifiers; the persisted
      // report envelope must not expose provider-internal cross-reference IDs.
      // assessmentEvidenceForProvider was sanitized before the provider call;
      // reuse that exact object so the AI assessment and both PDF tiers share
      // one canonical evidence projection.
      assessmentEvidence: assessmentEvidenceForProvider,
      identityFieldProvenance: assessmentIdentity.fieldProvenance,
      reconciliation: assessmentReconciliationEvidence,
    });
    const generatedAt = new Date().toISOString();
    const reportEvidence = {
      ...reportSourceEvidence,
      ...identityEvidence(assessmentIdentity),
      identity: identityEvidence(assessmentIdentity),
      canonicalEvidence,
      ...(externalResearch ? { externalResearch } : {}),
      generatedAt,
      metadataSources: metadataSources
        .map(assessmentSafeCatalogMetadata)
        .filter((source): source is CatalogMetadata => source !== null)
        .map(source => sanitizeProviderIdentifiers({
          platform: source.platform, catalogId: source.catalogId, canonicalUrl: source.canonicalUrl,
          artist: source.artist, title: source.title, album: source.album, releaseDate: source.releaseDate,
          isrc: source.isrc, upc: source.upc, label: source.label, genre: source.genre,
          externalIds: source.externalIds, raw: source.platform === "musicbrainz" ? source.raw : {},
        }) as Record<string, unknown>),
      // Preserve failed and successful provider attempts alongside successful
      // metadata records. A missing metadata record must never imply that a
      // provider was not called or that its request succeeded.
      providerOutcomes: [
        ...catalogResults.map(result => ({
          provider: result.link.platform,
          status: result.status,
          reason: result.error ?? catalogLookupReason(result.status),
        })),
        ...(isrcLookup?.outcomes ?? []).map(outcome => ({
          provider: outcome.provider,
          status: outcome.status,
          reason: outcome.reason,
        })),
      ],
      // The PDF renderers consume the report evidence projection, not only
      // the private assessment input. Keep the exact same deduplicated source
      // inventory and cautious community-tag context visible to both.
      catalogSources: uniqueAssessmentCatalogSources,
      metadataSourcesChecked,
      musicBrainzCommunityTags,
      musicBrainzCommunityTagsNote: "MusicBrainz community tags are user-contributed annotations, not verified genre labels or audio measurements; use only as secondary context.",
      artistIntelligence,
    };
    const executionMode = hasMaster && hasCatalog ? "combined" : hasMaster ? "master" : "dsp_link";
    let realMasterContract: RealMasterAuditContract | null = null;
    if (masterDna && realMasterSource) {
      const rhythmDiagnostics = masterDna.rhythmFeatures && typeof masterDna.rhythmFeatures === "object"
        ? masterDna.rhythmFeatures as Record<string, unknown>
        : {};
      const independentTempo = rhythmDiagnostics.independentEstimator && typeof rhythmDiagnostics.independentEstimator === "object"
        ? rhythmDiagnostics.independentEstimator as Record<string, unknown>
        : {};
      const provisionalTempoCandidate = masterDna.tempoCandidateBpm
        ?? (typeof independentTempo.bpm === "number" && Number.isFinite(independentTempo.bpm) ? independentTempo.bpm : null);
      try {
        realMasterContract = parseRealMasterAuditContract({
          schemaVersion: "1.0.0", auditId: jobId, source: { sourceKind: "uploaded_master", ...realMasterSource },
          directSignalMeasurements: [
            ["duration_seconds", masterDna.durationSeconds, "seconds", "decoded_master_duration"],
            ["sample_rate_hz", masterDna.sampleRate, "Hz", "audio_decoder"],
            ["channels", masterDna.channels, "count", "audio_decoder"],
            ["tempo_bpm", masterDna.bpm, "BPM", "high_frequency_transient_autocorrelation"],
            ["integrated_loudness_lufs", masterDna.loudnessLufs, "LUFS", "audio_decoder_loudness"],
            ["loudness_range_lu", masterDna.loudnessRangeLu ?? null, "LU", "audio_decoder_loudness_range"],
            ["true_peak_dbfs", masterDna.truePeakDbfs ?? null, "dBFS", "audio_decoder_true_peak"],
            ["rms_level_dbfs", masterDna.rmsLevelDbfs, "dBFS", "pcm_rms"],
            ["rms_envelope_spread_db", masterDna.dynamicRangeDb, "dB", "pcm_rms_envelope_p95_p10"],
            ["spectral_centroid_hz", masterDna.spectralCentroidHz, "Hz", "fft_spectral_centroid"],
            ["spectral_bandwidth_hz", masterDna.spectralBandwidthHz, "Hz", "fft_spectral_bandwidth"],
            ["spectral_rolloff_hz", masterDna.spectralRolloffHz, "Hz", "fft_spectral_rolloff"],
            ["zero_crossing_rate", masterDna.zeroCrossingRate, "ratio", "pcm_zero_crossing_rate"],
            ...Object.entries(masterDna.acousticFeatureProfile.descriptors).map(([name, descriptor]) => [`acoustic_${name}_median`, masterDna.acousticFeatureProfile.status === "measured" ? descriptor.median : null, descriptor.unit, descriptor.method]),
          ].map(([name, value, unit, method]) => typeof value === "number" && Number.isFinite(value)
            ? { name, status: "measured", value, unit, method, measuredAt: masterMeasuredAt ?? generatedAt, diagnostics: [] }
            : buildUnavailableMetric(
              String(name),
              String(name) === "tempo_bpm" && provisionalTempoCandidate !== null ? "TEMPO_BELOW_REPORTING_THRESHOLD" : "MEASUREMENT_UNAVAILABLE",
              String(name) === "tempo_bpm" && provisionalTempoCandidate !== null
                ? "The tempo analysis returned a provisional candidate of " + provisionalTempoCandidate + " BPM, but it did not meet the reportability threshold. Window consensus and independent-estimator diagnostics remain available in Sonic DNA."
                : "The configured analysis stage did not return a finite measurement for this uploaded master.",
              String(unit),
              String(method),
            )),
          provisionalPredictions: [
            ...(masterDna.acousticFeatureProfile.predictions.mood.status === "provisional" ? [{
              name: "audio_mood" as const, status: "provisional" as const,
              label: masterDna.acousticFeatureProfile.predictions.mood.labels.join(", "),
              score: Math.max(...Object.values(masterDna.acousticFeatureProfile.predictions.mood.scores)),
              scoreScale: "0-100" as const, method: "audio_feature_heuristics_v1" as const, probability: null,
              featureDrivers: ["spectral_centroid_hz", "spectral_flux", "spectral_flatness", "low_band_energy_ratio", "mid_band_energy_ratio"],
              diagnostics: [],
            }] : []),
            ...(masterDna.acousticFeatureProfile.predictions.energy.status === "provisional" ? [{
              name: "audio_energy" as const, status: "provisional" as const,
              label: masterDna.acousticFeatureProfile.predictions.energy.label,
              score: masterDna.acousticFeatureProfile.predictions.energy.score,
              scoreScale: "0-100" as const, method: "audio_feature_heuristics_v1" as const, probability: null,
              featureDrivers: ["rms_dbfs", "spectral_flux", "spectral_centroid_hz", "zero_crossing_rate"],
              diagnostics: [],
            }] : []),
          ],
          calibratedPredictions: [
            { name: "calibrated_audio_mood", status: "unavailable", label: null, probability: null, reasonCodes: ["VALIDATED_MODEL_NOT_CONFIGURED"], diagnostics: [{ code: "VALIDATED_MODEL_NOT_CONFIGURED", message: "A calibrated mood probability is not asserted; provisional audio-derived mood tags are available in acousticFeatureProfile.predictions.mood.", stage: "audio_classification", retryable: false }] },
            { name: "calibrated_audio_energy", status: "unavailable", label: null, probability: null, reasonCodes: ["CALIBRATED_ENERGY_MODEL_NOT_CONFIGURED"], diagnostics: [{ code: "CALIBRATED_ENERGY_MODEL_NOT_CONFIGURED", message: "A calibrated perceptual-energy probability is not asserted; a provisional audio-derived low/moderate/high estimate is available in acousticFeatureProfile.predictions.energy.", stage: "audio_classification", retryable: false }] },
            { name: "calibrated_key_mode_probability", status: "unavailable", label: null, probability: null, reasonCodes: ["CALIBRATED_CLASSIFIER_NOT_CONFIGURED"], diagnostics: [{ code: "CALIBRATED_CLASSIFIER_NOT_CONFIGURED", message: "The tonal estimator returns candidate scores, not a calibrated class probability; candidate confidence is reported separately.", stage: "key_analysis", retryable: false }] },
          ],
          externalRecords: [
            ...metadataSources.filter((source) => Boolean(source.catalogId && source.retrievedAt)).map((source) => {
              const recordId = source.catalogId!;
              const retrievedAt = source.retrievedAt!;
              const fields = Object.fromEntries(Object.entries({ artist: source.artist, title: source.title, album: source.album, releaseDate: source.releaseDate, isrc: source.isrc, upc: source.upc, label: source.label, genre: source.genre }).filter(([, value]) => value !== null && value !== undefined && value !== ""));
              const fieldProvenance = Object.fromEntries(Object.keys(fields).map((field) => [field, { provider: source.platform, recordId, retrievedAt }]));
              return { status: "verified", provider: source.platform, recordId, retrievedAt, sourceUrl: source.canonicalUrl, fields, fieldProvenance };
            }),
            ...metadataSources.filter((source) => Boolean(source.catalogId) && !source.retrievedAt).map((source) => ({
              status: "unavailable", provider: source.platform, reasonCode: "PROVIDER_RETRIEVAL_TIMESTAMP_MISSING",
              diagnostic: { code: "PROVIDER_RETRIEVAL_TIMESTAMP_MISSING", message: "A catalogue record was returned without a provider-boundary retrieval timestamp; it is not promoted to verified external evidence.", stage: "catalog_provenance", retryable: false }, attemptedAt: generatedAt,
            })),
            ...(isrcLookup?.outcomes.filter((outcome) => !metadataSources.some((source) => source.platform === outcome.provider && Boolean(source.catalogId))).map((outcome) => ({
              status: "unavailable", provider: outcome.provider, reasonCode: outcome.status === "not_configured" ? "PROVIDER_NOT_CONFIGURED" : outcome.status === "partial" ? "NO_UNAMBIGUOUS_RECORD_ID" : "PROVIDER_LOOKUP_UNAVAILABLE",
              diagnostic: { code: outcome.status === "not_configured" ? "PROVIDER_NOT_CONFIGURED" : outcome.status === "partial" ? "NO_UNAMBIGUOUS_RECORD_ID" : "PROVIDER_LOOKUP_UNAVAILABLE", message: outcome.reason, stage: "isrc_catalog_lookup", retryable: outcome.status === "unavailable" }, attemptedAt: generatedAt,
            })) ?? []),
            ...catalogResults.filter((result) => result.status === "unavailable").map((result) => ({
              status: "unavailable", provider: result.link.platform, reasonCode: "DSP_CATALOG_LOOKUP_UNAVAILABLE",
              diagnostic: { code: "DSP_CATALOG_LOOKUP_UNAVAILABLE", message: result.error ?? "The DSP catalogue lookup did not return a record.", stage: "catalog_lookup", retryable: true }, attemptedAt: generatedAt,
            })),
          ],
          strategicSynthesis: masterDna.bpm !== null ? [{ claim: "A tempo measurement was returned by analysis of the uploaded master.", evidenceRefs: ["signal:tempo_bpm"], evidenceClass: "OBSERVED", numericClaims: [{ value: masterDna.bpm, unit: "BPM", evidenceRef: "signal:tempo_bpm" }], limitations: ["The current estimator score is not a calibrated probability."] }] : [],
          pipelineDiagnostics: masterDna.limitations.map((message) => ({ code: "ANALYSIS_LIMITATION", message, stage: "sonic_dna", retryable: false })),
        });
      } catch (error) {
        // Preserve actionable schema diagnostics in worker logs; the user-facing failure remains sanitized.
        console.error("[real-master-contract] validation failed", error);
        throw error;
      }
    }
    const commercialEvidence = { ...reportEvidence, industryPractice: assessment.industryPractice ?? null };
    const marketPlacement = buildMarketPlacementPlan({ executionMode, evidence: commercialEvidence, sonicDna: masterDna ? dnaEvidence(masterDna) : sonicDna, playlistDiscovery });
    const humanKeyReview = await deps.getHumanKeyReview?.(jobId) ?? null;
    const reportTonalResolution = masterDna?.tonalResolution
      ? { ...masterDna.tonalResolution, ...(humanKeyReview ? { humanReview: humanKeyReview } : {}) }
      : null;
    const reportInput: AuditReportInput = { auditId: jobId, generatedAt, evidence: commercialEvidence, sonicDna, assessment, executionMode, marketPlacement, tonalResolution: reportTonalResolution, vocalAndSectionPageData: masterDna?.vocalArrangementAnalysis ?? null, ...(realMasterContract ? { realMasterContract } : {}) };
    // Report tiers are independent deliverables. A failure in one renderer or
    // storage write must not prevent the other tier from being generated.
    // Keep generation sequential to avoid doubling peak PDF memory on the worker.
    const reportFailures: Array<{ tier: AuditReportTier; error: unknown }> = [];
    for (const tier of ["sample", "full"] as const) {
      try {
        await generateAndSaveReport(jobId, job.claimToken, reportInput, tier, deps);
      } catch (error) {
        assertLeaseActive(deps);
        reportFailures.push({ tier, error });
        const diagnostic = buildAuditStageFailureDiagnostic(tier + "_pdf_report", error);
        deps.onStageFailure?.(diagnostic);
        console.error(JSON.stringify({
          worker: "audit",
          event: "audit_report_tier_failed",
          auditId: jobId,
          tier,
          errorCode: diagnostic.errorCode,
          failureDetail: diagnostic.failureDetail,
          errorName: diagnostic.errorName,
          stackFingerprint: diagnostic.stackFingerprint,
          stackFrames: diagnostic.stackFrames,
        }));
      }
    }
    // Both report tiers are contractual deliverables. Attempt both even if one
    // fails, then stop finalization unless both PDFs were generated and persisted.
    if (reportFailures.length > 0) {
      const failedTiers = reportFailures.map(({ tier }) => tier).join(" and ");
      const failureCause = reportFailures.find(({ error }) => classifyAuditFailure(error) === "timeout")?.error
        ?? reportFailures[0].error;
      throw new Error(
        reportFailures.length === 2
          ? "Both sample and full PDF reports failed to generate or persist"
          : `${failedTiers} PDF report failed to generate or persist`,
        { cause: failureCause },
      );
    }

    await awaitWithStage(deps, "job_completion", 15_000, (signal) => deps.markCompleted(jobId, job.claimToken, signal));
    return { status: "completed" };
  } catch (error) {
    const jobDeadlineExceeded = jobDeadlineController.signal.aborted && !previousSignal?.aborted;
    if (deps.signal?.aborted && !jobDeadlineExceeded) throw leaseLostError(deps.signal);
    const message = jobDeadlineExceeded
      ? "Audit processing: the job exceeded its twenty-minute safety deadline. Please submit it again."
      : userSafeFailureMessage(error);
    const errorCode = classifyAuditFailure(error);
    await withAbortTimeout(
      (signal) => deps.markFailed(jobId, job.claimToken, message, signal, errorCode),
      15_000,
      "AUDIT_TERMINAL_WRITE_TIMEOUT",
    );
    return { status: "failed" };
  } finally {
    // Keep renewing the lease until the terminal database write has settled.
    // Otherwise a slow completion/failure RPC can strand the row in processing
    // after its heartbeat is stopped.
    try { await deps.stopHeartbeat?.(); }
    finally {
      clearTimeout(jobDeadlineTimer);
      deps.signal = previousSignal;
    }
  }
}
