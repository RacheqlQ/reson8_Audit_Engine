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
  const rawIdentity = record(reconciliationPayload.identity);
  const rawFieldProvenance = record(rawIdentity.fieldProvenance);
  const fieldProvenance = Object.fromEntries(
    Object.entries(rawFieldProvenance).filter(([, provider]) => string(provider).toLowerCase() !== "spotify"),
  );
  const identity: JsonRecord = {
    ...rawIdentity,
    sourceProviders: array(rawIdentity.sourceProviders).map(string).filter((provider) => provider.toLowerCase() !== "spotify"),
    fieldProvenance,
  };
  for (const field of ["artist", "title", "album", "releaseDate", "isrc", "upc", "label"]) {
    if (string(rawFieldProvenance[field]).toLowerCase() === "spotify") identity[field] = null;
  }
  if (string(rawFieldProvenance.genre).toLowerCase() === "spotify") identity.genres = [];
  const rawReconciledFields = array(reconciliationPayload.reconciledFields)
    .filter((field) => string(rawFieldProvenance[string(field)]).toLowerCase() !== "spotify");
  const safeSources = array(reconciliationPayload.sources)
    .filter((source) => (string(record(source).provider) || string(record(source).platform)).toLowerCase() !== "spotify");
  const safeConflicts = array(reconciliationPayload.conflicts)
    .filter((value) => !(JSON.stringify(value) ?? "").toLowerCase().includes("spotify"));
  const safeReleaseContextDifferences = array(reconciliationPayload.releaseContextDifferences)
    .filter((value) => !(JSON.stringify(value) ?? "").toLowerCase().includes("spotify"));
  const recordingIdentityConflict = safeConflicts.some((value) =>
    ["title", "artist", "isrc"].includes(string(record(value).field)),
  );
  const releaseDifferenceFields = new Set(safeReleaseContextDifferences.map((value) => string(record(value).field)));
  if (recordingIdentityConflict) {
    identity.genres = [];
    fieldProvenance.genre = null;
  }
  for (const field of ["album", "upc", "label", "releaseDate"]) {
    if (releaseDifferenceFields.has(field)) {
      identity[field] = null;
      fieldProvenance[field] = null;
    }
  }
  const reconciliation = {
    ...reconciliationPayload,
    status: string(reconciliationEvent?.status) || string(reconciliationPayload.status) || "partial",
    identity,
    sources: safeSources,
    conflicts: safeConflicts,
    reconciledFields: rawReconciledFields,
    reconciledRecordingFields: array(reconciliationPayload.reconciledRecordingFields).length
      ? array(reconciliationPayload.reconciledRecordingFields)
          .filter((field) => string(rawFieldProvenance[string(field)]).toLowerCase() !== "spotify")
      : rawReconciledFields.filter((field) => ["title", "artist", "isrc"].includes(string(field))),
    releaseContextFields: array(reconciliationPayload.releaseContextFields).length
      ? array(reconciliationPayload.releaseContextFields)
          .filter((field) => string(rawFieldProvenance[string(field)]).toLowerCase() !== "spotify" && !releaseDifferenceFields.has(string(field)))
      : rawReconciledFields.filter((field) => ["album", "upc", "label", "releaseDate"].includes(string(field))),
    releaseContextDifferences: safeReleaseContextDifferences,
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
  const persistedIsrcMetadataSources = array(reconciliationPayload.isrcMetadataSources).map((value) => ({
    ...record(value),
    lookupType: "isrc_metadata",
  }));
  const persistedIsrcLookupOutcomes = array(reconciliationPayload.isrcLookupOutcomes).map((value) => ({
    ...record(value),
    lookupType: "isrc",
  }));
  const catalogEventRecords = [
    ...catalogEventsByKey.values(),
    ...persistedIsrcMetadataSources,
    ...persistedIsrcLookupOutcomes,
  ];
  const isrcOutcomeEvents = catalogEventRecords.filter((source) => string(source.lookupType).toLowerCase() === "isrc");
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
      status: string(source.status) || "recorded",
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
  // Historical audits may have attributed an ISRC to an ambiguous
  // MusicBrainz candidate. Re-attribute only when a recognized submitted DSP
  // independently supplies the exact same value; never substitute a different ID.
  const partialMusicBrainzIsrc = isrcOutcomeEvents.some((source) =>
    (string(source.platform) || string(source.provider)) === "musicbrainz"
      && string(source.status) === "partial",
  );
  if (partialMusicBrainzIsrc) {
    const provenance = record(identity.fieldProvenance);
    const unsupportedAmbiguousFields = new Set<string>();
    for (const field of ["title", "artist", "album", "isrc", "upc", "label", "releaseDate"]) {
      if (string(provenance[field]) !== "musicbrainz") continue;
      const value = string(identity[field]);
      const corroboratingSource = metadataSources.find((source) =>
        string(source.platform) !== "musicbrainz"
          && string(source.status) === "recognized"
          && string(source[field]) === value
          && Boolean(value),
      );
      if (corroboratingSource) provenance[field] = string(corroboratingSource.platform);
      else {
        identity[field] = null;
        provenance[field] = null;
        unsupportedAmbiguousFields.add(field);
      }
    }
    identity.fieldProvenance = provenance;
    if (string(provenance.genre) === "musicbrainz") {
      identity.genres = [];
      provenance.genre = null;
    }
    reconciliation.reconciledFields = array(reconciliation.reconciledFields)
      .filter((field) => !unsupportedAmbiguousFields.has(string(field)));
    reconciliation.reconciledRecordingFields = array(reconciliation.reconciledRecordingFields)
      .filter((field) => !unsupportedAmbiguousFields.has(string(field)));
    reconciliation.releaseContextFields = array(reconciliation.releaseContextFields)
      .filter((field) => !unsupportedAmbiguousFields.has(string(field)));
  }
  const metadataSourceProviders = new Set(metadataSources.map((source) => string(source.platform)));
  const submittedCatalogUrls = new Set([...submittedLinks, string(job.catalog_url)].filter(Boolean));
  const catalogSourceEvents = catalogEventRecords.filter((source) => {
    const provider = string(source.platform) || string(source.provider);
    const sourceUrl = string(source.canonicalUrl) || string(source.sourceUrl);
    const lookupType = string(source.lookupType).toLowerCase();
    return provider !== "spotify" && !lookupType.startsWith("isrc") && submittedCatalogUrls.has(sourceUrl);
  });
  const isrcLookupSources = isrcOutcomeEvents
    .filter((source) => (string(source.platform) || string(source.provider)) !== "spotify")
    .map((source) => {
      const platform = string(source.platform) || string(source.provider);
      const status = string(source.status) || "unavailable";
      return {
        platform,
        lookupType: "isrc",
        status,
        reason: status === "recognized"
          ? "A single recording match was returned for the supplied ISRC."
          : status === "partial"
            ? "Multiple or incomplete recording candidates were returned; unresolved identity fields were withheld."
            : "The catalogue source could not verify the supplied ISRC.",
      };
    });
  if (!isrcLookupSources.length && string(identity.isrc) && string(fieldProvenance.isrc)
    && string(fieldProvenance.isrc).toLowerCase() !== "spotify") {
    isrcLookupSources.push({
      platform: string(fieldProvenance.isrc),
      lookupType: "isrc",
      status: "recorded",
      reason: "The historical report retains this ISRC source attribution, but its original provider lookup outcome was not retained.",
    });
  }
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
  const externalResearchPayload = eventPayload("ar_external_research_memory");
  const externalResearch = record(externalResearchPayload.result);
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
  const releaseDate = string(identity.releaseDate);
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

  const primarySafeMetadata = metadataSources.find((source) => string(source.platform) !== "spotify");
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
    artist: string(identity.artist) || null,
    title: string(identity.title) || null,
    album: string(identity.album) || null,
    releaseDate: releaseDate || null,
    releaseDateStatus: releaseDateDetermined ? "DETERMINED" : "NOT_DETERMINED",
    releaseContext,
    isrc: string(identity.isrc) || null,
    upc: string(identity.upc) || null,
    label: string(identity.label) || null,
    genre: recordingIdentityConflict ? null : string(primarySafeMetadata?.genre) || null,
    genres: array(identity.genres),
    identity,
    sourceProviders: array(identity.sourceProviders),
    fieldProvenance,
    reconciliation,
    sources: safeSources,
    recognition,
    ...(Object.keys(externalResearch).length ? { externalResearch } : {}),
    catalogLinks: submittedLinks,
    dspLinks: submittedLinks,
    metadataSources,
    metadataSourcesChecked,
    ...(metadataSourcesUnavailable.length ? { metadataSourcesUnavailable } : {}),
    catalogSources,
    isrcLookupSources,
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
