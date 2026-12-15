import type { AuditReportInput } from "./generate-audit-report.js";
import { buildMarketPlacementPlan } from "../strategy/market-placement.js";

type JsonRecord = Record<string, unknown>;
type StoredEvent = JsonRecord & { event_type?: unknown; status?: unknown; payload?: unknown; created_at?: unknown };

const record = (value: unknown): JsonRecord =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const string = (value: unknown): string => typeof value === "string" ? value : "";
const unique = (values: string[]): string[] => [...new Set(values.filter(Boolean))];


/**
 * Older persisted Full-report inputs predate the market-placement projection.
 * Rebuild that derived layer from the same persisted evidence without inventing
 * audience or performance telemetry.
 */
export function restoreStoredReportMarketPlacement(input: AuditReportInput): AuditReportInput {
  const existing = record(input.marketPlacement);
  if (existing.version === "market-placement-v1"
      && Object.keys(record(existing.isrcCoverage)).length > 0
      && Object.keys(record(existing.commercialStrategy)).length > 0) return input;
  const evidence = record(input.evidence);
  const playlistDiscovery = record(evidence.playlistDiscovery);
  const executionMode = input.executionMode
    ?? (evidence.sourceCombination === "combined" || evidence.sourceType === "combined" ? "combined"
      : evidence.sourceCombination === "dsp_link" || evidence.sourceType === "dsp_link" ? "dsp_link" : "master");
  return {
    ...input,
    marketPlacement: buildMarketPlacementPlan({
      executionMode,
      evidence,
      sonicDna: input.sonicDna && typeof input.sonicDna === "object"
        ? input.sonicDna as unknown as Record<string, unknown> : null,
      playlistDiscovery: Object.keys(playlistDiscovery).length ? playlistDiscovery : null,
    }),
  };
}

export function buildStoredAuditReportInput(input: {
  job: JsonRecord | null | undefined;
  sonicDna: JsonRecord | null | undefined;
  assessment: JsonRecord | null | undefined;
  events: StoredEvent[];
}): AuditReportInput | null {
  const job = record(input.job);
  const dna = input.sonicDna ? record(input.sonicDna) : null;
  const assessmentRow = record(input.assessment);
  const assessment = record(assessmentRow.assessment ?? assessmentRow);
  if (!string(job.id) || !Object.keys(assessment).length) return null;

  const events = input.events ?? [];
  const latest = (type: string): StoredEvent | undefined =>
    [...events].reverse().find((event) => event.event_type === type);
  const eventPayload = (type: string): JsonRecord => record(latest(type)?.payload);
  const reconciliation = eventPayload("evidence_reconciliation");
  const identity = record(reconciliation.identity);
  const listeningReviewPayload = eventPayload("human_listening_review");
  const humanListeningReview = record(listeningReviewPayload.review);
  const submittedLinks = array(eventPayload("catalog_links_submitted").submittedLinks)
    .filter((value): value is string => typeof value === "string");
  const catalogEvents = events.filter((event) => event.event_type === "catalog_ingestion");
  const metadataSources: JsonRecord[] = catalogEvents.map((event) => ({
    ...record(event.payload),
    status: string(event.status) || "recorded",
  }));
  const providers = unique(metadataSources.map((source) => string(source.provider)));
  const unavailableProviders = unique(metadataSources
    .filter((source) => ["unavailable", "failed", "error"].includes(string(source.status).toLowerCase()))
    .map((source) => string(source.provider)));
  const recognizedProviders = unique(metadataSources
    .filter((source) => string(source.status).toLowerCase() === "recognized" || source.evidenceClass === "RECOGNIZED")
    .map((source) => string(source.provider)));

  const hasMaster = Boolean(dna);
  const hasDspLinks = submittedLinks.length > 0 || Boolean(job.catalog_url);
  const executionMode: "master" | "combined" | "dsp_link" =
    hasMaster ? (hasDspLinks ? "combined" : "master") : "dsp_link";
  const generatedAt = string(job.completed_at) || string(job.updated_at) ||
    string(latest("report_generated")?.created_at) || new Date().toISOString();
  const catalogMetadata = record(job.catalog_metadata);
  const releaseDate = string(identity.releaseDate) || string(catalogMetadata.releaseDate);
  const releaseTimestamp = releaseDate ? Date.parse(releaseDate) : Number.NaN;
  const generatedTimestamp = Date.parse(generatedAt);
  const releaseContext = Number.isFinite(releaseTimestamp) && Number.isFinite(generatedTimestamp)
    ? (releaseTimestamp <= generatedTimestamp ? "POST_RELEASE" : "PRE_RELEASE")
    : "NOT_DETERMINED";

  const rawFeatures = record(dna?.raw_features);
  const harmonicFeatures = record(dna?.harmonic_features ?? rawFeatures.harmonicFeatures);
  const vocalFeatures = record(dna?.vocal_features ?? rawFeatures.vocalFeatures);
  const rhythmFeatures = record(dna?.rhythm_features ?? rawFeatures.rhythmFeatures);
  const sonicDna = dna ? {
    ...rawFeatures,
    provenance: "uploaded_audio_master",
    evidenceClass: "OBSERVED",
    analysisVersion: string(dna.analysis_version) || string(rawFeatures.analysisVersion) || "not recorded",
    decoderVersion: rawFeatures.decoderVersion ?? null,
    harmonicFeatures,
    vocalFeatures,
    rhythmFeatures,
  } : null;

  const evidenceStatus = string(reconciliation.evidenceStatus) || "not_available";
  const evidenceClass = string(reconciliation.evidenceClass) || "NOT_ESTABLISHED";
  const sources = array(reconciliation.sources);
  const canonicalEvidence = {
    schemaVersion: "1.0.0",
    evidenceStatus,
    evidenceClass,
    identity,
    sources,
    conflicts: array(reconciliation.conflicts),
    reconciledFields: array(reconciliation.reconciledFields),
    fieldProvenance: record(identity.fieldProvenance),
  };
  const evidence: JsonRecord = {
    sourceCombination: executionMode,
    sourceType: string(job.source_type) || executionMode,
    auditType: hasMaster ? "MASTER_AUDIO" : "DSP_LINK",
    originalFilename: string(job.original_filename) || null,
    mimeType: string(job.mime_type) || null,
    sizeBytes: typeof job.size_bytes === "number" ? job.size_bytes : null,
    durationSeconds: typeof job.duration_seconds === "number" ? job.duration_seconds : null,
    sha256: string(job.sha256) || null,
    artist: string(identity.artist) || string(catalogMetadata.artist),
    title: string(identity.title) || string(catalogMetadata.title),
    album: string(identity.album) || string(catalogMetadata.album),
    releaseDate: releaseDate || null,
    releaseDateStatus: releaseDate ? "DETERMINED" : "NOT_DETERMINED",
    releaseContext,
    isrc: string(identity.isrc) || string(catalogMetadata.isrc) || null,
    upc: string(identity.upc) || string(catalogMetadata.upc) || null,
    label: string(identity.label) || string(catalogMetadata.label) || null,
    genres: array(identity.genres).length ? array(identity.genres) : array(catalogMetadata.genres),
    identity,
    reconciliation,
    sources,
    recognition: eventPayload("recognition"),
    catalogMetadata,
    catalogLinks: submittedLinks,
    dspLinks: submittedLinks,
    metadataSources,
    metadataSourcesChecked: providers,
    metadataSourcesUnavailable: unavailableProviders,
    catalogSources: recognizedProviders,
    evidenceStatus,
    evidenceClass,
    canonicalEvidence,
    reportInputRecovery: "PERSISTED_AUDIT_REPLAY",
    ...(Object.keys(humanListeningReview).length ? { humanListeningReview: { ...humanListeningReview, revision: listeningReviewPayload.revision ?? null, submittedAt: listeningReviewPayload.submittedAt ?? null } } : {}),
  };

  const playlistDiscoveryPayload = eventPayload("playlist_discovery");
  const playlistDiscovery = Object.keys(playlistDiscoveryPayload).length ? playlistDiscoveryPayload : null;
  const marketPlacement = buildMarketPlacementPlan({ executionMode, evidence, sonicDna, playlistDiscovery });
  const tonalResolution = record(harmonicFeatures.tonalResolution);
  // The analysis writer persists this object as a top-level sonic_dna field
  // (dnaEvidence.vocalArrangementAnalysis). Older rows may instead place it
  // inside raw_features or vocal_features. Recover all supported shapes.
  const vocalAndSectionPageData = rawFeatures.vocalArrangementAnalysis ??
    vocalFeatures.vocalArrangementAnalysis ??
    dna?.vocal_arrangement_analysis ?? dna?.vocalArrangementAnalysis ?? null;
  return {
    auditId: string(job.id),
    generatedAt,
    evidence,
    sonicDna,
    assessment: assessment as unknown as AuditReportInput["assessment"],
    executionMode,
    marketPlacement,
    tonalResolution: Object.keys(tonalResolution).length ? tonalResolution as unknown as AuditReportInput["tonalResolution"] : null,
    vocalAndSectionPageData: vocalAndSectionPageData as unknown as AuditReportInput["vocalAndSectionPageData"],
  };
}
