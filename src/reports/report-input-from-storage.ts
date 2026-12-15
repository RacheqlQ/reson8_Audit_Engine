import type { AuditReportInput } from "./generate-audit-report.js";
import { buildMarketPlacementPlan } from "../strategy/market-placement.js";

type JsonRecord = Record<string, unknown>;
type StoredEvent = JsonRecord & { event_type?: unknown; status?: unknown; payload?: unknown; created_at?: unknown };

const record = (value: unknown): JsonRecord =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const string = (value: unknown): string => typeof value === "string" ? value : "";
const unique = (values: string[]): string[] => [...new Set(values.filter(Boolean))];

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
  const reconciliationEvent = latest("evidence_reconciliation");
  const reconciliationPayload = record(reconciliationEvent?.payload);
  const identity = record(reconciliationPayload.identity);
  const rawReconciledFields = array(reconciliationPayload.reconciledFields);
  const reconciliation = {
    ...reconciliationPayload,
    status: string(reconciliationEvent?.status) || string(reconciliationPayload.status) || "partial",
    reconciledRecordingFields: array(reconciliationPayload.reconciledRecordingFields).length
      ? array(reconciliationPayload.reconciledRecordingFields)
      : rawReconciledFields.filter((field) => ["title", "artist", "isrc"].includes(string(field))),
    releaseContextFields: array(reconciliationPayload.releaseContextFields).length
      ? array(reconciliationPayload.releaseContextFields)
      : rawReconciledFields.filter((field) => ["album", "upc", "label", "releaseDate"].includes(string(field))),
    releaseContextDifferences: array(reconciliationPayload.releaseContextDifferences),
  };
  const listeningReviewPayload = eventPayload("human_listening_review");
  const humanListeningReview = record(listeningReviewPayload.review);
  const submittedLinks = array(eventPayload("catalog_links_submitted").submittedLinks)
    .filter((value): value is string => typeof value === "string");
  const catalogEvents = events.filter((event) => event.event_type === "catalog_ingestion");
  const catalogEventsByKey = new Map<string, JsonRecord>();
  for (const event of catalogEvents) {
    const source = { ...record(event.payload), status: string(event.status) || "recorded" };
    const provider = string(source.platform) || string(source.provider);
    const catalogId = string(source.catalogId);
    const lookupType = string(source.lookupType);
    const sourceUrl = string(source.canonicalUrl) || string(source.sourceUrl);
    catalogEventsByKey.set([provider, catalogId, lookupType, sourceUrl].join("|"), source);
  }
  const catalogEventRecords = [...catalogEventsByKey.values()];
  const metadataRecordEvents = catalogEventRecords.filter((source) => {
    const platform = string(source.platform) || string(source.provider);
    const fields = record(source.fields);
    const raw = record(source.raw);
    return string(source.lookupType).toLowerCase() !== "isrc"
      && (Object.keys(fields).length > 0 || (platform === "musicbrainz" && Array.isArray(raw.recordings)));
  });
  const metadataSources: JsonRecord[] = metadataRecordEvents.map((source) => {
    const fields = record(source.fields);
    const platform = string(source.platform) || string(source.provider);
    return {
      platform,
      catalogId: string(source.catalogId) || null,
      canonicalUrl: string(source.canonicalUrl) || string(source.sourceUrl) || null,
      artist: string(source.artist) || string(fields.artist) || null,
      title: string(source.title) || string(fields.title) || null,
      album: string(source.album) || string(fields.album) || null,
      releaseDate: string(source.releaseDate) || string(fields.releaseDate) || null,
      isrc: string(source.isrc) || string(fields.isrc) || null,
      upc: string(source.upc) || string(fields.upc) || null,
      label: string(source.label) || string(fields.label) || null,
      genre: string(source.genre) || string(fields.genre) || null,
      externalIds: record(source.externalIds),
      raw: platform === "musicbrainz" ? record(source.raw) : {},
    };
  });
  const metadataSourceProviders = new Set(metadataSources.map((source) => string(source.platform)));
  const isrcOutcomeEvents = catalogEventRecords.filter((source) => string(source.lookupType).toLowerCase() === "isrc");
  const submittedCatalogUrls = new Set([...submittedLinks, string(job.catalog_url)].filter(Boolean));
  const catalogSourceEvents = [
    ...catalogEventRecords.filter((source) => {
      const provider = string(source.platform) || string(source.provider);
      const sourceUrl = string(source.canonicalUrl) || string(source.sourceUrl);
      if (provider === "spotify" || string(source.lookupType).toLowerCase() === "isrc") return false;
      return submittedCatalogUrls.has(sourceUrl) || (provider === "musicbrainz" && metadataRecordEvents.includes(source));
    }),
    ...isrcOutcomeEvents.filter((source) => {
      const provider = string(source.platform) || string(source.provider);
      return provider !== "spotify" && !metadataSourceProviders.has(provider);
    }),
  ];
  const catalogSourcesByKey = new Map<string, JsonRecord>();
  for (const source of catalogSourceEvents) {
    const platform = string(source.platform) || string(source.provider);
    const status = string(source.status) || "recorded";
    const lookupType = string(source.lookupType);
    const reason = platform === "musicbrainz" && status === "recognized"
      ? "MusicBrainz returned a single recording match for the supplied ISRC."
      : platform === "musicbrainz" && status === "partial"
        ? "MusicBrainz returned partial or ambiguous recording evidence; unresolved identity fields were withheld."
        : status === "recognized"
          ? "Provider returned track metadata."
          : status === "unavailable" || status === "failed" || status === "error"
            ? "Provider could not verify this catalogue record."
            : "Provider returned incomplete metadata; some identity fields remain unresolved.";
    const catalogSource = {
      platform,
      catalogId: string(source.catalogId) || null,
      canonicalUrl: string(source.canonicalUrl) || string(source.sourceUrl) || null,
      lookupType: lookupType || null,
      status,
      reason,
    };
    const key = [platform, catalogSource.catalogId ?? "", catalogSource.canonicalUrl ?? "", status].join("|");
    catalogSourcesByKey.set(key, catalogSource);
  }
  const catalogSources = [...catalogSourcesByKey.values()];
  const recognition = eventPayload("recognition");
  const metadataSourcesChecked = unique([
    ...metadataSources.map((source) => string(source.platform)).filter((provider) => provider !== "spotify"),
    ...catalogEventRecords
      .filter((source) => {
        const provider = string(source.platform) || string(source.provider);
        const sourceUrl = string(source.canonicalUrl) || string(source.sourceUrl);
        return provider !== "spotify" && string(source.lookupType).toLowerCase() !== "isrc" && submittedCatalogUrls.has(sourceUrl);
      })
      .map((source) => string(source.platform) || string(source.provider)),
    ...isrcOutcomeEvents
      .filter((source) => (string(source.platform) || string(source.provider)) !== "spotify")
      .map((source) => string(source.platform) || string(source.provider)),
    ...array(identity.sourceProviders).map(string),
    string(recognition.source),
  ]);
  const recognitionStatus = string(recognition.sourceStatus);
  const metadataSourcesUnavailable = ["disabled", "not_configured", "error"].includes(recognitionStatus)
    ? [{
        provider: "audd",
        status: recognitionStatus,
        reason: recognitionStatus === "disabled"
          ? "Audio recognition is disabled by provider policy."
          : recognitionStatus === "not_configured"
            ? "Audio recognition is not configured."
            : "Audio recognition was unavailable for this audit.",
      }]
    : [];

  const hasMaster = Boolean(dna);
  const hasDspLinks = submittedLinks.length > 0 || Boolean(job.catalog_url);
  const executionMode: "master" | "combined" | "dsp_link" =
    hasMaster ? (hasDspLinks ? "combined" : "master") : "dsp_link";
  const generatedAt = string(job.completed_at) || string(job.updated_at) ||
    string(latest("report_generated")?.created_at) || new Date().toISOString();
  const catalogMetadata = record(job.catalog_metadata);
  const releaseDate = string(identity.releaseDate) || string(catalogMetadata.releaseDate);
  const fieldProvenance = record(identity.fieldProvenance);
  const releaseDateConflicted = [...array(reconciliation.conflicts), ...array(reconciliation.releaseContextDifferences)]
    .some((value) => string(record(value).field) === "releaseDate");
  const releaseDateDetermined = Boolean(
    releaseDate
    && string(fieldProvenance.releaseDate)
    && array(reconciliation.reconciledFields).some((field) => string(field) === "releaseDate")
    && !releaseDateConflicted,
  );
  const releaseTimestamp = releaseDate ? Date.parse(releaseDate) : Number.NaN;
  const generatedTimestamp = Date.parse(generatedAt);
  const releaseContext = releaseDateDetermined && Number.isFinite(releaseTimestamp) && Number.isFinite(generatedTimestamp)
    ? (releaseTimestamp < generatedTimestamp ? "POST_RELEASE" : "PRE_RELEASE")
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
    status: string(reconciliation.status),
    reconciledFields: array(reconciliation.reconciledFields),
    reconciledRecordingFields: array(reconciliation.reconciledRecordingFields),
    releaseContextFields: array(reconciliation.releaseContextFields),
    releaseContextDifferences: array(reconciliation.releaseContextDifferences),
    fieldProvenance,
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
    releaseDateStatus: releaseDateDetermined ? "DETERMINED" : "NOT_DETERMINED",
    releaseContext,
    isrc: string(identity.isrc) || string(catalogMetadata.isrc) || null,
    upc: string(identity.upc) || string(catalogMetadata.upc) || null,
    label: string(identity.label) || string(catalogMetadata.label) || null,
    genres: array(identity.genres).length ? array(identity.genres) : array(catalogMetadata.genres),
    identity,
    sourceProviders: array(identity.sourceProviders),
    fieldProvenance,
    reconciliation,
    sources,
    recognition,
    catalogMetadata,
    catalogLinks: submittedLinks,
    dspLinks: submittedLinks,
    metadataSources,
    metadataSourcesChecked: providers,
    ...(metadataSourcesUnavailable.length ? { metadataSourcesUnavailable } : {}),
    catalogSources,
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
