import { createHash } from "node:crypto";
import type { AuditReportInput } from "./generate-audit-report.js";
import { buildMarketPlacementPlan } from "../strategy/market-placement.js";
import { isReleaseDateIndependentlyReconciled, resolveMarketingLifecycle } from "../strategy/release-lifecycle.js";
import { parseHumanKeyReview } from "../audio/tonal-resolution.js";

type JsonRecord = Record<string, unknown>;
type StoredEvent = JsonRecord & { event_type?: unknown; status?: unknown; payload?: unknown; created_at?: unknown };

const record = (value: unknown): JsonRecord =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const string = (value: unknown): string => typeof value === "string" ? value : "";
const unique = (values: string[]): string[] => [...new Set(values.filter(Boolean))];

function catalogEventLookupType(event: StoredEvent): string {
  const payload = record(event.payload);
  return (string(payload.lookupType) || string(record(payload.raw).lookupType)).toLowerCase();
}

function catalogEventHasTrackIdentity(event: StoredEvent): boolean {
  const payload = record(event.payload);
  const fields = record(payload.fields);
  const raw = record(payload.raw);
  const attributes = record(record(raw.data).attributes);
  return Boolean(
    string(fields.title) || string(fields.artist) ||
    string(raw.title) || string(raw.trackName) || string(raw.artistName) ||
    string(attributes.title)
  );
}

function catalogMetadataFromEvent(event: StoredEvent): JsonRecord {
  const payload = record(event.payload);
  const fields = record(payload.fields);
  const raw = record(payload.raw);
  const attributes = record(record(raw.data).attributes);
  const genre = string(fields.genre);
  return {
    ...raw,
    ...fields,
    artist: string(fields.artist) || string(raw.artist) || string(raw.artistName),
    title: string(fields.title) || string(raw.title) || string(raw.trackName) || string(attributes.title),
    album: string(fields.album) || string(raw.album) || string(raw.collectionName),
    releaseDate: string(fields.releaseDate) || string(raw.releaseDate),
    isrc: string(fields.isrc) || string(raw.isrc),
    upc: string(fields.upc) || string(raw.upc) || string(raw.barcode),
    label: string(fields.label) || string(raw.label),
    genres: array(fields.genres).length ? array(fields.genres) : genre ? [genre] : array(raw.genres),
    platform: string(payload.platform),
    catalogId: string(payload.catalogId),
    provider: string(payload.provider) || string(payload.platform),
    canonicalUrl: string(payload.resolvedCanonicalUrl) || string(payload.canonicalUrl) || string(payload.sourceUrl),
    sourceUrl: string(payload.sourceUrl) || string(payload.canonicalUrl),
    evidenceStatus: string(event.status) || string(payload.status),
    raw,
    fields,
  };
}

function bestCatalogMetadataFromSnapshotSources(sources: unknown[], events: StoredEvent[]): JsonRecord | null {
  const candidates = sources.map((value, index) => {
    const source = record(value);
    const raw = record(source.raw);
    const platform = string(source.platform);
    const catalogId = string(source.catalogId);
    const matchingEvents = events.filter(candidate => {
      const payload = record(candidate.payload);
      return platform && catalogId && string(payload.platform) === platform && string(payload.catalogId) === catalogId;
    }).sort((left, right) => {
      const rank = (status: string) => status === "recognized" ? 2 : status === "partial" ? 1 : 0;
      const rankDifference = rank(string(right.status).toLowerCase()) - rank(string(left.status).toLowerCase());
      return rankDifference ||
        (Date.parse(string(right.created_at)) || 0) - (Date.parse(string(left.created_at)) || 0);
    });
    const event = matchingEvents[0];
    const lookupType = (string(source.lookupType) || string(raw.lookupType) || (event ? catalogEventLookupType(event) : "")).toLowerCase();
    const status = (event ? string(event.status) : string(source.evidenceStatus) || string(source.status)).toLowerCase();
    const evidenceClass = string(source.evidenceClass).toUpperCase();
    const recognized = status === "recognized" || evidenceClass === "RECOGNIZED";
    const partial = status === "partial" || evidenceClass === "PARTIAL";
    const hasTrackIdentity = Boolean(string(source.title) || string(source.artist) || string(source.trackName) || string(source.artistName));
    return { source, event, index, lookupType, status: recognized ? "recognized" : partial ? "partial" : status, hasTrackIdentity };
  }).filter(candidate =>
    candidate.lookupType !== "isrc" && candidate.hasTrackIdentity &&
    (candidate.status === "recognized" || candidate.status === "partial")
  );
  candidates.sort((left, right) => {
    const rank = (value: string) => value === "recognized" ? 2 : value === "partial" ? 1 : 0;
    const rankDifference = rank(right.status) - rank(left.status);
    if (rankDifference) return rankDifference;
    const leftTime = Date.parse(string(left.event?.created_at)) || 0;
    const rightTime = Date.parse(string(right.event?.created_at)) || 0;
    return rightTime - leftTime || left.index - right.index;
  });
  const selected = candidates[0];
  if (!selected) return null;
  return {
    ...selected.source,
    provider: string(selected.source.provider) || string(selected.source.platform),
    evidenceStatus: selected.status,
    raw: record(selected.source.raw),
  };
}

function stableJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number" && !Number.isFinite(value)) return "null";
  if (typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  const object = value as Record<string, unknown>;
  return "{" + Object.keys(object).filter(key => object[key] !== undefined).sort()
    .map(key => JSON.stringify(key) + ":" + stableJson(object[key])).join(",") + "}";
}

function sonicDnaSnapshotHash(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

/**
 * Hash only the report-facing Sonic DNA projection that can be reconstructed
 * from the persisted analysis row. Raw DSP windows and unrelated diagnostics
 * are intentionally excluded; otherwise a valid replay would mismatch simply
 * because the in-memory object contains fields not persisted in report storage.
 */
function sonicDnaReportProjection(value: unknown, compact = false): JsonRecord {
  const source = record(value);
  const arrangement = record(source.vocalArrangementAnalysis);
  const originalVocalFeatures = record(source.vocalFeatures);
  const vocalFeatures = compact
    ? Object.fromEntries(Object.entries(originalVocalFeatures).filter(([key]) => !(key in arrangement)))
    : source.vocalFeatures;
  const keys = [
    "provenance", "evidenceClass", "analysisVersion", "decoderVersion",
    "sampleRate", "channels", "durationSeconds", "bpm", "tempoCandidateBpm",
    "alternateTempo", "tempoConfidence", "key", "keyCandidates", "tonalResolution",
    "tuningEvidenceWindows", "mode", "keyConfidence", "keyTuningCents",
    "keySegmentAgreement", "keyAnalysisFftButterflyCount", "limitations",
    "loudnessLufs", "loudnessRangeLu", "truePeakDbfs", "rmsLevelDbfs",
    "rmsEnergy", "dynamicRangeDb", "spectralCentroidHz", "spectralBandwidthHz",
    "spectralRolloffHz", "zeroCrossingRate", "rhythmFeatures", "harmonicFeatures",
    "vocalFeatures", "vocalArrangementAnalysis", "acousticFeatureProfile",
    "audioGenreInference", "moodTags", "genreContext", "genreClassification",
  ];
  const projection = Object.fromEntries(keys.filter(key => source[key] !== undefined).map(key => [
    key, key === "vocalFeatures" ? vocalFeatures : source[key],
  ]));
  return compact ? compactReportData(projection) as JsonRecord : projection;
}

const HEAVY_REPORT_REPLAY_KEYS = new Set([
  "windowStages", "window_stages", "windows", "frames", "rawWindows", "debugWindows",
  "windowDiagnostics", "window_diagnostics", "cueTraces", "featureWindows", "feature_windows", "scoredWindows", "scored_windows",
  "frameCueContributions", "frame_cue_contributions",
]);

export function compactReportData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compactReportData);
  if (!value || typeof value !== "object") return value;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([key]) => !HEAVY_REPORT_REPLAY_KEYS.has(key))
    .map(([key, nested]) => [key, compactReportData(nested)] as const);
  return Object.fromEntries(entries);
}

/**
 * Persist the exact report-ready evidence, assessment and strategy inputs while
 * referencing the large sonic_dna row by a content hash and analysis versions.
 * This keeps multi-megabyte signal arrays out of audit_events without allowing
 * a later replay to silently substitute changed analysis or assessment data.
 */
export function compactStoredReportReplayInput(input: AuditReportInput): JsonRecord {
  const sonicDna = record(input.sonicDna);
  const arrangement = record(input.vocalAndSectionPageData ?? sonicDna.vocalArrangementAnalysis);
  const compactVocalAndSectionPageData = compactReportData(input.vocalAndSectionPageData ?? null);
  const storedVocalAndSectionPageData = Object.keys(record(compactVocalAndSectionPageData)).length
    ? compactVocalAndSectionPageData : null;
  return {
    schemaVersion: "2.1.0",
    auditId: input.auditId,
    generatedAt: input.generatedAt,
    executionMode: input.executionMode ?? null,
    evidence: record(input.evidence),
    assessment: input.assessment,
    realMasterContract: input.realMasterContract ?? null,
    marketPlacement: input.marketPlacement ?? null,
    marketObservations: input.marketObservations ?? [],
    tonalResolution: input.tonalResolution ?? null,
    vocalAndSectionPageData: storedVocalAndSectionPageData,
    sonicDnaHash: sonicDnaSnapshotHash({ sonicDna: sonicDnaReportProjection(input.sonicDna, true), vocalAndSectionPageData: storedVocalAndSectionPageData }),
    sonicDnaAnalysisVersion: string(sonicDna.analysisVersion) || null,
    sonicDnaArrangementVersion: string(record(sonicDna.vocalArrangementAnalysis).analysisVersion) ||
      string(record(sonicDna.vocalArrangementAnalysis).version) ||
      string(record(record(input.vocalAndSectionPageData).arrangementAnalysis).analysisVersion) || null,
    sonicDnaGenreClassification: sonicDna.genreClassification ?? null,
    sonicDnaGenreContext: array(sonicDna.genreContext),
    arrangementVersion: string(arrangement.analysisVersion) || string(arrangement.version) || null,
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
  if (!string(job.id)) return null;

  const events = input.events ?? [];
  const latest = (type: string): StoredEvent | undefined =>
    [...events].reverse().find((event) => event.event_type === type);
  const eventPayload = (type: string): JsonRecord => record(latest(type)?.payload);
  const storedFullReportEvent = [...events].reverse().find(event =>
    event.event_type === "report_generated"
    && string(record(event.payload).tier) === "full"
    && Object.keys(record(record(event.payload).reportInput)).length > 0
  );
  const storedReportInput = record(record(storedFullReportEvent?.payload).reportInput);
  const snapshotAuditId = string(storedReportInput.auditId);
  if (snapshotAuditId && snapshotAuditId !== string(job.id)) return null;
  const storedReportEvidence = record(storedReportInput.evidence);
  if (!Object.keys(assessment).length && !Object.keys(record(storedReportInput.assessment)).length) return null;
  const storedExternalResearch = record(storedReportEvidence.externalResearch);
  const storedPlaylistDiscovery = record(storedReportEvidence.playlistDiscovery);
  const playlistDiscoveryEvent = eventPayload("playlist_discovery");
  const playlistDiscovery = Object.keys(playlistDiscoveryEvent).length
    ? playlistDiscoveryEvent
    : Object.keys(storedPlaylistDiscovery).length ? storedPlaylistDiscovery : null;
  const reconciliation = eventPayload("evidence_reconciliation");
  const identity = record(reconciliation.identity);
  const humanKeyReview = parseHumanKeyReview(eventPayload("human_key_review"));
  const humanListeningReviewEvent = latest("human_listening_review");
  const listeningReviewPayload = record(humanListeningReviewEvent?.payload);
  const listeningReviewRecord = record(listeningReviewPayload.review);
  const humanListeningReview = Object.keys(listeningReviewRecord).length ? {
    ...listeningReviewRecord,
    auditId: string(listeningReviewRecord.auditId) || string(job.id),
    submittedAt: string(listeningReviewPayload.submittedAt) || string(humanListeningReviewEvent?.created_at),
    revision: typeof listeningReviewPayload.revision === "number"
      ? listeningReviewPayload.revision : listeningReviewRecord.revision,
  } : {};
  const submittedLinks = array(eventPayload("catalog_links_submitted").submittedLinks)
    .filter((value): value is string => typeof value === "string");
  const catalogEvents = events.filter((event) => event.event_type === "catalog_ingestion");
  const metadataSources: JsonRecord[] = catalogEvents.map((event) => {
    const payload = record(event.payload);
    return {
      ...payload,
      ...catalogMetadataFromEvent(event),
      status: string(event.status) || string(payload.status) || "recorded",
    };
  });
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
  const catalogMetadataSnapshot = record(job.catalog_metadata);
  const snapshotRaw = record(catalogMetadataSnapshot.raw);
  const snapshotAttributes = record(record(snapshotRaw.data).attributes);
  const snapshotLookupType = (string(catalogMetadataSnapshot.lookupType) || string(snapshotRaw.lookupType)).toLowerCase();
  const snapshotHasTrackIdentity = Boolean(
    string(catalogMetadataSnapshot.title) || string(catalogMetadataSnapshot.artist) ||
    string(catalogMetadataSnapshot.trackName) || string(catalogMetadataSnapshot.artistName) ||
    string(snapshotAttributes.title)
  );
  const trackLevelCatalogEvents = catalogEvents.filter(event =>
    ["recognized", "partial"].includes(string(event.status).toLowerCase()) &&
    catalogEventLookupType(event) !== "isrc" &&
    catalogEventHasTrackIdentity(event)
  );
  const newestFirst = (left: StoredEvent, right: StoredEvent) =>
    (Date.parse(string(right.created_at)) || 0) - (Date.parse(string(left.created_at)) || 0);
  const bestRecognizedCatalogEvent = trackLevelCatalogEvents
    .filter(event => string(event.status).toLowerCase() === "recognized")
    .sort(newestFirst)[0];
  const bestPartialCatalogEvent = trackLevelCatalogEvents
    .filter(event => string(event.status).toLowerCase() === "partial")
    .sort(newestFirst)[0];
  const hasSnapshotPointer = Boolean(string(job.catalog_platform) || string(job.catalog_id));
  const snapshotCatalogEvent = hasSnapshotPointer ? trackLevelCatalogEvents
    .filter(event => {
      const payload = record(event.payload);
      return (!string(job.catalog_platform) || string(payload.platform) === string(job.catalog_platform)) &&
        (!string(job.catalog_id) || string(payload.catalogId) === string(job.catalog_id));
    })
    .sort((left, right) => {
      const rank = (status: string) => status === "recognized" ? 2 : status === "partial" ? 1 : 0;
      const rankDifference = rank(string(right.status).toLowerCase()) - rank(string(left.status).toLowerCase());
      return rankDifference || newestFirst(left, right);
    })[0] : undefined;
  const snapshotEventStatus = string(snapshotCatalogEvent?.status).toLowerCase();
  const selectedCatalogEvent = snapshotEventStatus === "recognized"
    ? snapshotCatalogEvent
    : bestRecognizedCatalogEvent ?? snapshotCatalogEvent ?? bestPartialCatalogEvent;
  const recoverCatalogMetadata = Boolean(
    snapshotCatalogEvent || snapshotLookupType === "isrc" || !snapshotHasTrackIdentity
  );
  const catalogMetadata = recoverCatalogMetadata && selectedCatalogEvent
    ? catalogMetadataFromEvent(selectedCatalogEvent)
    : catalogMetadataSnapshot;
  const releaseDate = string(identity.releaseDate) || string(catalogMetadata.releaseDate);
  const releaseDateDetermined = isReleaseDateIndependentlyReconciled({
    releaseDate,
    fieldProvenance: identity.fieldProvenance,
    identity,
    reconciliation,
    metadataSources,
    catalogSources: metadataSources,
  });
  // The stored lifecycle follows the submitted DSP destination, not whether
  // the historical date has independently reconciled. A date can remain
  // UNVERIFIED while a submitted DSP link still establishes POST_RELEASE.
  const releaseContext = hasDspLinks ? "POST_RELEASE" : "PRE_RELEASE";

  const rawFeatures = record(dna?.raw_features);
  const harmonicFeatures = record(dna?.harmonic_features ?? rawFeatures.harmonicFeatures);
  const vocalFeatures = record(dna?.vocal_features ?? rawFeatures.vocalFeatures);
  const rhythmFeatures = record(dna?.rhythm_features ?? rawFeatures.rhythmFeatures);
  const snapshotSchemaVersion = string(storedReportInput.schemaVersion);
  const isCompactSnapshot = snapshotSchemaVersion === "2.1.0";
  const isImmutableSnapshot = isCompactSnapshot || snapshotSchemaVersion === "2.0.0";
  const sonicDna = dna ? (isImmutableSnapshot ? {
    provenance: "uploaded_audio_master",
    evidenceClass: "OBSERVED",
    analysisVersion: string(dna.analysis_version) || string(rawFeatures.analysisVersion) || "not recorded",
    decoderVersion: rawFeatures.decoderVersion,
    sampleRate: rawFeatures.sampleRate,
    channels: rawFeatures.channels,
    durationSeconds: rawFeatures.durationSeconds,
    bpm: rawFeatures.bpm,
    tempoCandidateBpm: rawFeatures.tempoCandidateBpm,
    alternateTempo: rawFeatures.alternateTempo,
    tempoConfidence: rawFeatures.tempoConfidence,
    key: rawFeatures.key,
    keyCandidates: rawFeatures.keyCandidates,
    tonalResolution: rawFeatures.tonalResolution,
    tuningEvidenceWindows: rawFeatures.tuningEvidenceWindows,
    mode: rawFeatures.mode,
    keyConfidence: rawFeatures.keyConfidence,
    keyTuningCents: rawFeatures.keyTuningCents,
    keySegmentAgreement: rawFeatures.keySegmentAgreement,
    keyAnalysisFftButterflyCount: rawFeatures.keyAnalysisFftButterflyCount,
    limitations: rawFeatures.limitations,
    loudnessLufs: rawFeatures.loudnessLufs,
    loudnessRangeLu: rawFeatures.loudnessRangeLu ?? null,
    truePeakDbfs: rawFeatures.truePeakDbfs ?? null,
    rmsLevelDbfs: rawFeatures.rmsLevelDbfs,
    rmsEnergy: rawFeatures.rmsEnergy,
    dynamicRangeDb: rawFeatures.dynamicRangeDb,
    spectralCentroidHz: rawFeatures.spectralCentroidHz,
    spectralBandwidthHz: rawFeatures.spectralBandwidthHz,
    spectralRolloffHz: rawFeatures.spectralRolloffHz,
    zeroCrossingRate: rawFeatures.zeroCrossingRate,
    rhythmFeatures,
    harmonicFeatures,
    vocalFeatures,
    vocalArrangementAnalysis: rawFeatures.vocalArrangementAnalysis ?? null,
    acousticFeatureProfile: rawFeatures.acousticFeatureProfile,
    audioGenreInference: rawFeatures.audioGenreInference,
    moodTags: rawFeatures.moodTags,
    genreContext: array(storedReportInput.sonicDnaGenreContext),
    genreClassification: storedReportInput.sonicDnaGenreClassification ?? null,
  } : {
    ...rawFeatures,
    provenance: "uploaded_audio_master",
    evidenceClass: "OBSERVED",
    analysisVersion: string(dna.analysis_version) || string(rawFeatures.analysisVersion) || "not recorded",
    decoderVersion: rawFeatures.decoderVersion ?? null,
    harmonicFeatures,
    vocalFeatures,
    rhythmFeatures,
  }) : null;
  const recoveredVocalAndSectionPageData = isImmutableSnapshot
    ? rawFeatures.vocalArrangementAnalysis ?? dna?.vocal_arrangement_analysis ?? dna?.vocalArrangementAnalysis ?? null
    : rawFeatures.vocalArrangementAnalysis ?? vocalFeatures.vocalArrangementAnalysis ??
      dna?.vocal_arrangement_analysis ?? dna?.vocalArrangementAnalysis ?? null;

  // New report snapshots are authoritative for report-ready evidence and
  // assessment inputs. The large sonic_dna payload remains in its canonical
  // row and must match the immutable hash recorded with the PDF.
  if (isImmutableSnapshot) {
    const expectedSonicDnaHash = string(storedReportInput.sonicDnaHash) || null;
    const snapshotVocalData = record(storedReportInput.vocalAndSectionPageData);
    const snapshotArrangementData = Object.keys(snapshotVocalData).length ? snapshotVocalData : null;
    const actualSonicDnaHash = sonicDnaSnapshotHash({
      sonicDna: sonicDnaReportProjection(sonicDna, isCompactSnapshot),
      vocalAndSectionPageData: snapshotArrangementData,
    });
    // Schema 2.0 snapshots predate compact feature-group storage. Accept both
    // the original full projection and the compact projection emitted by early
    // 2.1 migration builds that were incorrectly labelled 2.0.
    const legacyProjection = sonicDnaReportProjection(sonicDna, true);
    // Early compact snapshots serialized absent optional genre fields as [] / null
    // in the sidecar metadata. The original report hash omitted those undefined
    // fields, so reconstruct that exact legacy shape as a final compatibility
    // candidate. This remains hash-checked against the persisted DNA row.
    const legacyDefaultElidedProjection = { ...legacyProjection };
    if (Array.isArray(legacyDefaultElidedProjection.genreContext) && legacyDefaultElidedProjection.genreContext.length === 0) {
      delete legacyDefaultElidedProjection.genreContext;
    }
    // The 2.0 reader also introduced null defaults for optional scalar
    // fields (for example loudnessRangeLu / truePeakDbfs) that were absent
    // from some original snapshots. Try the exact pre-default object shape;
    // this candidate is accepted only when its full SHA-256 equals the
    // immutable hash stored with the original report.
    for (const [key, value] of Object.entries(legacyDefaultElidedProjection)) {
      if (value === null) delete legacyDefaultElidedProjection[key];
    }
    const legacySonicDnaHash = !isCompactSnapshot
      ? sonicDnaSnapshotHash({
          sonicDna: legacyProjection,
          vocalAndSectionPageData: snapshotArrangementData,
        })
      : null;
    const legacyDefaultElidedHash = !isCompactSnapshot
      ? sonicDnaSnapshotHash({
          sonicDna: legacyDefaultElidedProjection,
          vocalAndSectionPageData: snapshotArrangementData,
        })
      : null;
    if (
      expectedSonicDnaHash !== actualSonicDnaHash
      && expectedSonicDnaHash !== legacySonicDnaHash
      && expectedSonicDnaHash !== legacyDefaultElidedHash
    ) return null;
    const snapshotEvidence = { ...record(storedReportInput.evidence) };
    const snapshotAssessment = record(storedReportInput.assessment);
    const snapshotMetadataSources = array(snapshotEvidence.metadataSources).map(value => {
      const source = record(value);
      const platform = string(source.platform);
      const catalogId = string(source.catalogId);
      const matchingEvents = catalogEvents.filter(event => {
        const payload = record(event.payload);
        return platform && catalogId && string(payload.platform) === platform && string(payload.catalogId) === catalogId;
      }).sort((left, right) => {
        const rank = (status: string) => status === "recognized" ? 2 : status === "partial" ? 1 : 0;
        const rankDifference = rank(string(right.status).toLowerCase()) - rank(string(left.status).toLowerCase());
        return rankDifference ||
          (Date.parse(string(right.created_at)) || 0) - (Date.parse(string(left.created_at)) || 0);
      });
      const matchingEvent = matchingEvents[0];
      return {
        ...source,
        provider: string(source.provider) || platform,
        ...(matchingEvent ? { evidenceStatus: string(matchingEvent.status) } : {}),
      };
    });
    if (snapshotMetadataSources.length) snapshotEvidence.metadataSources = snapshotMetadataSources;
    const snapshotCatalogMetadata = record(snapshotEvidence.catalogMetadata);
    const snapshotCatalogLookupType = (
      string(snapshotCatalogMetadata.lookupType) || string(record(snapshotCatalogMetadata.raw).lookupType)
    ).toLowerCase();
    const snapshotCatalogHasTrackIdentity = Boolean(
      string(snapshotCatalogMetadata.title) || string(snapshotCatalogMetadata.artist) ||
      string(snapshotCatalogMetadata.trackName) || string(snapshotCatalogMetadata.artistName)
    );
    const snapshotCatalogStatus = string(snapshotCatalogMetadata.evidenceStatus).toLowerCase();
    const snapshotCatalogRecoveryNeeded = snapshotCatalogLookupType === "isrc" ||
      !snapshotCatalogHasTrackIdentity || snapshotCatalogStatus === "partial";
    if (snapshotCatalogRecoveryNeeded) {
      const recoveredCatalogMetadata = bestCatalogMetadataFromSnapshotSources(
        array(snapshotEvidence.metadataSources), catalogEvents,
      );
      if (recoveredCatalogMetadata) {
        snapshotEvidence.catalogMetadata = recoveredCatalogMetadata;
        if (!string(snapshotEvidence.artist)) snapshotEvidence.artist = string(recoveredCatalogMetadata.artist);
        if (!string(snapshotEvidence.title)) snapshotEvidence.title = string(recoveredCatalogMetadata.title);
        if (!string(snapshotEvidence.album)) snapshotEvidence.album = string(recoveredCatalogMetadata.album);
      }
    }
    if (!Object.keys(snapshotEvidence).length || !Object.keys(snapshotAssessment).length) return null;
    // A review submitted after the stored report timestamp is a new input
    // for the next report version; never rewrite the original snapshot.
    const snapshotGeneratedAt = Date.parse(string(storedReportInput.generatedAt));
    const eventAfterSnapshot = (type: string): JsonRecord => events
      .filter(event => event.event_type === type && Number.isFinite(Date.parse(string(event.created_at))) &&
        Date.parse(string(event.created_at)) > snapshotGeneratedAt)
      .sort((left, right) => Date.parse(string(right.created_at)) - Date.parse(string(left.created_at)))[0] ?? {};
    const listeningReviewEvent = eventAfterSnapshot("human_listening_review");
    const listeningReviewPayload = record(listeningReviewEvent.payload);
    const humanListeningReview = record(listeningReviewPayload.review);
    if (Object.keys(humanListeningReview).length) snapshotEvidence.humanListeningReview = {
      ...humanListeningReview,
      auditId: string(humanListeningReview.auditId) || string(job.id),
      submittedAt: string(listeningReviewPayload.submittedAt) || string(listeningReviewEvent.created_at),
      revision: typeof listeningReviewPayload.revision === "number"
        ? listeningReviewPayload.revision : humanListeningReview.revision,
    };
    const humanKeyReview = parseHumanKeyReview(eventAfterSnapshot("human_key_review").payload);
    const hasNewReviews = Object.keys(humanListeningReview).length > 0 || Boolean(humanKeyReview);
    const snapshotMode = string(storedReportInput.executionMode);
    const executionModeFromSnapshot: AuditReportInput["executionMode"] =
      snapshotMode === "master" || snapshotMode === "combined" || snapshotMode === "dsp_link"
        ? snapshotMode : executionMode;
    const snapshotMarketPlacement = record(storedReportInput.marketPlacement);
    const snapshotTonalResolution = { ...record(storedReportInput.tonalResolution) };
    if (humanKeyReview) snapshotTonalResolution.humanReview = humanKeyReview;
    const snapshotMasterContract = record(storedReportInput.realMasterContract);
    return {
      auditId: string(storedReportInput.auditId) || string(job.id),
      generatedAt: string(storedReportInput.generatedAt) || generatedAt,
      evidence: { ...snapshotEvidence, reportInputRecovery: hasNewReviews ? "PERSISTED_REPORT_INPUT_SNAPSHOT_WITH_NEW_REVIEWS" : "PERSISTED_REPORT_INPUT_SNAPSHOT" },
      sonicDna,
      assessment: snapshotAssessment as unknown as AuditReportInput["assessment"],
      executionMode: executionModeFromSnapshot,
      realMasterContract: Object.keys(snapshotMasterContract).length
        ? snapshotMasterContract as unknown as AuditReportInput["realMasterContract"] : undefined,
      marketPlacement: Object.keys(snapshotMarketPlacement).length
        ? snapshotMarketPlacement as unknown as AuditReportInput["marketPlacement"] : undefined,
      marketObservations: array(storedReportInput.marketObservations) as unknown as AuditReportInput["marketObservations"],
      tonalResolution: Object.keys(snapshotTonalResolution).length
        ? snapshotTonalResolution as unknown as AuditReportInput["tonalResolution"] : null,
      vocalAndSectionPageData: Object.keys(snapshotVocalData).length
        ? snapshotVocalData as unknown as AuditReportInput["vocalAndSectionPageData"] : null,
    };
  }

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
    releaseDateStatus: releaseDateDetermined ? "DETERMINED" : releaseDate ? "UNVERIFIED" : "NOT_DETERMINED",
    fieldProvenance: record(identity.fieldProvenance),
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
    providerOutcomes: array(storedReportEvidence.providerOutcomes).length
      ? array(storedReportEvidence.providerOutcomes)
      : metadataSources.map(source => ({
          provider: string(source.platform) || string(source.provider) || "unknown",
          status: string(source.status) || "recorded",
          reason: string(source.reason) || null,
        })).filter(outcome => outcome.provider !== "unknown"),
    ...(Object.keys(storedExternalResearch).length ? { externalResearch: storedExternalResearch } : {}),
    ...(playlistDiscovery ? { playlistDiscovery } : {}),
    catalogSources: recognizedProviders,
    evidenceStatus,
    evidenceClass,
    canonicalEvidence,
    reportInputRecovery: "PERSISTED_AUDIT_REPLAY",
    ...(Object.keys(humanListeningReview).length ? { humanListeningReview: { ...humanListeningReview, revision: listeningReviewPayload.revision ?? null, submittedAt: listeningReviewPayload.submittedAt ?? null } } : {}),
  };
  // Keep the stored projection's lifecycle aligned with the same identity +
  // catalogue rules used by the V2 report. A source-reconciled date alone does
  // not activate a campaign; a traceable matching catalogue record can.
  evidence.releaseContext = resolveMarketingLifecycle({ evidence, executionMode, generatedAt }).lifecycle;

  const marketPlacement = buildMarketPlacementPlan({ executionMode, evidence, sonicDna, playlistDiscovery });
  const tonalResolution = record(harmonicFeatures.tonalResolution);
  const reportTonalResolution = humanKeyReview ? { ...tonalResolution, humanReview: humanKeyReview } : tonalResolution;
  // The analysis writer persists this object as a top-level sonic_dna field
  // (dnaEvidence.vocalArrangementAnalysis). Older rows may instead place it
  // inside raw_features or vocal_features. Recover all supported shapes.
  const vocalAndSectionPageData = recoveredVocalAndSectionPageData;
  return {
    auditId: string(job.id),
    generatedAt,
    evidence,
    sonicDna,
    assessment: assessment as unknown as AuditReportInput["assessment"],
    executionMode,
    marketPlacement,
    tonalResolution: Object.keys(reportTonalResolution).length ? reportTonalResolution as unknown as AuditReportInput["tonalResolution"] : null,
    vocalAndSectionPageData: vocalAndSectionPageData as unknown as AuditReportInput["vocalAndSectionPageData"],
  };
}
