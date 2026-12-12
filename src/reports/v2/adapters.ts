import { hasMultipleTuningWindows, hasReportableKeyCandidates, isReliableKey, isReliableTempo } from "../evidence-guardrails.js";
import { hasSubmittedMasterAudio } from "../../audio/master-audio-evidence.js";
import { renumberArrangementSectionLabels } from "../../audio/arrangement-labels.js";
import type { AuditReportInput } from "../generate-audit-report.js";
import type { TonalResolution } from "../../audio/tonal-resolution.js";

export type ConfidenceTag = "High" | "Medium" | "Low";
export interface TimedPoint { timeSeconds: number; value: number; }
export interface TrackSection { index: number; label: string; startSeconds: number; endSeconds: number; provisional?: boolean; ruleFired?: string; reason?: string; confidence?: number; status?: string; abstained?: boolean; roleEvidenceComplete?: boolean; humanReviewed?: boolean; labelProvenance?: "HUMAN_LISTENING_REVIEW"; }
export interface SonicAxis { value: number; note: string | null; }
export interface Comparable {
  title: string; year: string | number; lane: string; similarity: number; basis: string; source: string;
}
export interface FlaggedMoment {
  timestampSeconds: number; title: string; note: string; tag: "Strength" | "Risk" | "Check";
}
export interface MetricValue {
  value: string | number | null; confidence: ConfidenceTag | null; method: string | null; evidence: string;
}
export interface ReportV2Data {
  tempo: MetricValue;
  key: MetricValue;
  tonalResolution: TonalResolution | null;
  energy: MetricValue;
  structure: TrackSection[] | null;
  energySeries: TimedPoint[] | null;
  energySeriesPointCount: number | null;
  sonicAxes: Record<"Rhythm" | "Harmony" | "Texture" | "Vocal" | "Space", SonicAxis> | null;
  comparables: Comparable[] | null;
  moments: FlaggedMoment[] | null;
  headlineScore: number | null;
  scoreDrivers: Array<{ label: string; score: number; weight: number | null; evidence: string }> | null;
  hasVerifiedCommercialEvidence: boolean;
  notYetMeasured: string[];
  decisionDimensions: DecisionDimension[];
}

export interface DecisionDimension {
  name: "Audio" | "Identity" | "Market" | "Release readiness";
  status: string;
  basis: string;
}

type UnknownRecord = Record<string, unknown>;
const record = (value: unknown): UnknownRecord | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : null;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nonEmpty = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const confidence = (value: unknown): ConfidenceTag | null => {
  if (!finite(value) || value < 0 || value > 1) return null;
  return value >= 0.8 ? "High" : value >= 0.5 ? "Medium" : "Low";
};
const methodOf = (source: UnknownRecord | null, keys: string[]): string | null => {
  if (!source) return null;
  for (const key of keys) {
    const method = nonEmpty(source[key]);
    if (method) return method;
  }
  return null;
};
const firstFinite = (source: UnknownRecord | null, keys: string[]): number | null => {
  if (!source) return null;
  for (const key of keys) if (finite(source[key])) return source[key] as number;
  return null;
};
const sourceLine = (source: UnknownRecord | null, fallback: string): string =>
  nonEmpty(source?.evidence) ?? nonEmpty(source?.provenance) ?? fallback;

function withCanonicalTonalKey(audio: UnknownRecord | null, resolution: UnknownRecord | null): UnknownRecord | null {
  if (!audio) return null;
  const confirmed = resolution?.status === "CONFIRMED"
    && nonEmpty(resolution.tonic) !== null
    && (resolution.mode === "major" || resolution.mode === "minor");
  const harmonic = record(audio.harmonicFeatures) ?? {};
  return {
    ...audio,
    ...(confirmed ? { key: resolution!.tonic, mode: resolution!.mode } : {}),
    tonalResolution: resolution,
    ...(Object.keys(harmonic).length
      ? { harmonicFeatures: { ...harmonic, tonalResolution: resolution } }
      : {}),
  };
}

const MAX_REPORT_SECTIONS = 64;
const MAX_REPORT_COMPARABLES = 12;
const MAX_REPORT_MOMENTS = 32;
const MAX_ENERGY_CHART_POINTS = 256;

function sectionsFrom(source: UnknownRecord | null): TrackSection[] | null {
  const raw = source?.structure ?? source?.sections;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const chronological = raw.map((value): Record<string, unknown> => {
    const item = record(value) ?? {};
    return { ...item, label: nonEmpty(item.label) ?? nonEmpty(item.displayLabel) ?? nonEmpty(item.name) ?? "" };
  }).sort((left: Record<string, unknown>, right: Record<string, unknown>) =>
    Number(left.startSeconds ?? left.start) - Number(right.startSeconds ?? right.start)
  );
  const normalized = renumberArrangementSectionLabels(chronological);
  const result: TrackSection[] = [];
  for (let i = 0; i < Math.min(normalized.length, MAX_REPORT_SECTIONS); i++) {
    const item = normalized[i]!;
    const startSeconds = item.startSeconds ?? item.startSec ?? item.start;
    const endSeconds = item.endSeconds ?? item.endSec ?? item.end;
    const label = nonEmpty(item.label);
    if (!finite(startSeconds) || !finite(endSeconds) || startSeconds < 0 || endSeconds <= startSeconds || !label) return null;
    result.push({
      index: i + 1, label, startSeconds, endSeconds,
      // The adapter's canonical projection contains validated master boundaries,
      // but the renderer also requires explicit evidence metadata to retain a
      // section. Mark it provisional rather than dropping a measured interval.
      provisional: item.provisional !== false,
      roleEvidenceComplete: !!nonEmpty(item.ruleFired) && !!nonEmpty(item.reason) && finite(item.confidence) && !!nonEmpty(item.status),
      ruleFired: nonEmpty(item.ruleFired) ?? "CANONICAL_MASTER_SECTION_BOUNDARY",
      reason: nonEmpty(item.reason) ?? "Timestamped section boundary retained from the uploaded-master arrangement analysis.",
      ...(finite(item.confidence) ? { confidence: item.confidence } : {}),
      status: nonEmpty(item.status) ?? "PROVISIONAL",
      ...(item.abstained === true ? { abstained: true } : {}),
      ...(item.humanReviewed === true ? { humanReviewed: true, labelProvenance: "HUMAN_LISTENING_REVIEW" } : {}),
    });
  }
  return result;
}
export function applyHumanReviewedArrangementCorrections(
  sections: TrackSection[] | null,
  reviewValue: unknown,
): TrackSection[] | null {
  if (!sections?.length) return sections;
  const review = record(reviewValue);
  const decisions = Array.isArray(review?.decisions) ? review.decisions : [];
  const corrected = sections.map(section => ({ ...section }));

  for (const value of decisions) {
    const decision = record(value);
    const category = (nonEmpty(decision?.category) ?? "").toLowerCase().replace(/[\s-]+/g, "_");
    const action = (nonEmpty(decision?.decision) ?? "").toLowerCase();
    const correctedLabel = nonEmpty(decision?.correctedLabel);
    const timestamp = finite(decision?.startSeconds)
      ? decision.startSeconds
      : finite(decision?.timeSeconds) ? decision.timeSeconds : null;
    if (!correctedLabel || timestamp === null
      || !["arrangement", "arrangement_section", "section", "song_structure"].includes(category)
      || !["correct", "corrected", "override"].includes(action)) continue;

    let targetIndex = -1;
    let nearestStartDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < corrected.length; index++) {
      const section = corrected[index]!;
      const start = Number(section.startSeconds);
      const distance = Math.abs(start - timestamp);
      if (distance < nearestStartDistance) {
        nearestStartDistance = distance;
        targetIndex = index;
      }
    }
    if (nearestStartDistance > 1.5) {
      targetIndex = corrected.findIndex(section =>
        timestamp >= Number(section.startSeconds) && timestamp < Number(section.endSeconds)
      );
    }
    if (targetIndex < 0) continue;

    const target = corrected[targetIndex]!;
    const existingReason = nonEmpty(target.reason);
    corrected[targetIndex] = {
      ...target,
      label: correctedLabel,
      humanReviewed: true,
      labelProvenance: "HUMAN_LISTENING_REVIEW",
      reason: [
        existingReason,
        "Section role corrected by a timestamped human listening review; measured boundaries were retained.",
      ].filter(Boolean).join(" "),
    };
  }

  return corrected.map((section, index) => ({ ...section, index: index + 1 }));
}

function seriesFrom(source: UnknownRecord | null): { points: TimedPoint[]; pointCount: number } | null {
  const raw = source?.energyOverTime ?? source?.energySeries ?? source?.loudnessTimeSeries;
  if (!Array.isArray(raw) || raw.length < 2) return null;
  type IndexedPoint = { index: number; point: TimedPoint };
  type Bucket = { min: IndexedPoint; max: IndexedPoint };
  const bucketCount = Math.max(1, Math.floor(MAX_ENERGY_CHART_POINTS / 2));
  const buckets: Array<Bucket | null> = Array.from({ length: bucketCount }, () => null);
  let previousTime = -1;
  let first: TimedPoint | null = null;
  let last: TimedPoint | null = null;
  for (let index = 0; index < raw.length; index++) {
    const item = record(raw[index]);
    const timeSeconds = item?.timeSeconds ?? item?.time;
    const value = item?.value ?? item?.energy ?? item?.loudness;
    if (!finite(timeSeconds) || timeSeconds < 0 || !finite(value) || timeSeconds <= previousTime) return null;
    previousTime = timeSeconds;
    const point = { timeSeconds, value };
    if (!first) first = point;
    last = point;
    const bucketIndex = Math.min(bucketCount - 1, Math.floor(index * bucketCount / raw.length));
    const indexed = { index, point };
    const bucket = buckets[bucketIndex];
    if (!bucket) buckets[bucketIndex] = { min: indexed, max: indexed };
    else {
      if (value < bucket.min.point.value) bucket.min = indexed;
      if (value > bucket.max.point.value) bucket.max = indexed;
    }
  }
  if (!first || !last) return null;
  // Preserve each bucket's extrema in original temporal order, plus the exact
  // endpoints. The chart remains signal-derived while PDF vector work is bounded.
  const selected = new Map<number, TimedPoint>();
  selected.set(0, first);
  selected.set(raw.length - 1, last);
  for (const bucket of buckets) {
    if (!bucket) continue;
    selected.set(bucket.min.index, bucket.min.point);
    selected.set(bucket.max.index, bucket.max.point);
  }
  return {
    points: [...selected.entries()].sort((a, b) => a[0] - b[0]).map(([, point]) => point),
    pointCount: raw.length,
  };
}
function axesFrom(source: UnknownRecord | null): ReportV2Data["sonicAxes"] {
  const raw = record(source?.sonicDnaAxes ?? source?.sonicAxes);
  if (!raw) return null;
  const names = ["Rhythm", "Harmony", "Texture", "Vocal", "Space"] as const;
  const result = {} as NonNullable<ReportV2Data["sonicAxes"]>;
  for (const name of names) {
    const item = record(raw[name] ?? raw[name.toLowerCase()]);
    const value = item?.score ?? item?.value;
    if (!finite(value) || value < 0 || value > 100) return null;
    result[name] = { value, note: nonEmpty(item?.note) };
  }
  return result;
}
function comparablesFrom(source: UnknownRecord | null): Comparable[] | null {
  const raw = source?.verifiedComparables ?? source?.comparables ?? source?.marketComparables;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const result: Comparable[] = [];
  for (const itemValue of raw.slice(0, MAX_REPORT_COMPARABLES)) {
    const item = record(itemValue);
    const title = nonEmpty(item?.title);
    const year = item?.year;
    const lane = nonEmpty(item?.lane);
    const similarity = item?.similarity;
    const basis = nonEmpty(item?.basis);
    const origin = nonEmpty(item?.source);
    if (!item || !title || !(typeof year === "string" || finite(year)) || !lane || !finite(similarity) || similarity < 0 || similarity > 100 || !basis || !origin) return null;
    result.push({ title, year, lane, similarity, basis, source: origin });
  }
  return result;
}
function momentsFrom(audio: UnknownRecord | null, evidence: UnknownRecord | null): FlaggedMoment[] | null {
  const raw = audio?.flaggedMoments ?? audio?.moments ?? evidence?.flaggedMoments;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const result: FlaggedMoment[] = [];
  for (const itemValue of raw.slice(0, MAX_REPORT_MOMENTS)) {
    const item = record(itemValue);
    const timestampSeconds = item?.timestampSeconds ?? item?.timeSeconds;
    const title = nonEmpty(item?.title ?? item?.label);
    const note = nonEmpty(item?.note ?? item?.description);
    const tag = item?.tag;
    if (!item || !finite(timestampSeconds) || timestampSeconds < 0 || !title || !note || (tag !== "Strength" && tag !== "Risk" && tag !== "Check")) return null;
    result.push({ timestampSeconds, title, note, tag });
  }
  return result;
}
function commercialEvidenceExists(evidence: UnknownRecord | null): boolean {
  if (!evidence) return false;
  for (const key of ["commercialEvidence", "commercialPerformance", "commercialMetrics"]) {
    const item = record(evidence[key]);
    if (!item || item.verified !== true || !nonEmpty(item.source) || !nonEmpty(item.reportingPeriod)) continue;
    const metrics = record(item.metrics) ?? item;
    if (["streams", "monthlyListeners", "listeners", "saves", "sales", "revenue", "playlistAdds", "conversions", "completionRate"]
      .some((metric) => finite(metrics[metric]) && (metrics[metric] as number) >= 0)) return true;
  }
  return false;
}
export function buildDecisionDimensions(input: AuditReportInput): DecisionDimension[] {
  const evidence = record(input.evidence);
  const audio = record(input.sonicDna);
  const audioHarmonic = record(audio?.harmonicFeatures);
  const audioResolution = record(input.tonalResolution) ?? record(audioHarmonic?.tonalResolution) ?? record(audio?.tonalResolution);
  const audioWithResolution = withCanonicalTonalKey(audio, audioResolution);
  const reconciliation = record(evidence?.reconciliation);
  const conflicts = Array.isArray(reconciliation?.conflicts) ? reconciliation.conflicts : [];
  const releaseContextDifferences = Array.isArray(reconciliation?.releaseContextDifferences)
    ? reconciliation.releaseContextDifferences : [];
  const blockingIdentityDifferences = [...conflicts, ...releaseContextDifferences];
  const reconciledFields = Array.isArray(reconciliation?.reconciledRecordingFields)
    ? reconciliation.reconciledRecordingFields
    : Array.isArray(reconciliation?.reconciledFields)
      ? reconciliation.reconciledFields.filter(field => !["album", "upc", "label", "releaseDate"].includes(String(field)))
      : [];
  const sourceProviders = Array.isArray(evidence?.sourceProviders) ? evidence.sourceProviders.filter(value => typeof value === "string") : [];
  const fieldProvenance = record(evidence?.fieldProvenance);
  const identityFields = ["artist", "title", "isrc"].filter(field =>
    nonEmpty(evidence?.[field]) && (nonEmpty(fieldProvenance?.[field]) !== null || sourceProviders.length > 0)
  );
  const tempoMeasured = isReliableTempo(audio as Parameters<typeof isReliableTempo>[0]);
  const keyMeasured = isReliableKey(audioWithResolution);
  const descriptiveMeasurements = [
    "loudnessLufs", "loudnessRangeLu", "truePeakDbfs", "rmsLevelDbfs", "rmsEnergy",
    "spectralCentroidHz", "spectralBandwidthHz", "spectralRolloffHz", "zeroCrossingRate",
  ].filter(field => finite(audio?.[field]));
  const audioSubmitted = hasSubmittedMasterAudio(evidence ?? {}, audio);
  const audioMeasures = [
    ...(tempoMeasured ? ["tempo"] : []),
    ...(keyMeasured ? ["song key"] : []),
    ...(descriptiveMeasurements.length ? ["recording profile"] : []),
  ];
  const audioStatus = !audioSubmitted
    ? "NOT MEASURED"
    : audioMeasures.length ? "MEASURED" : "ANALYSIS INCOMPLETE";
  const audioBasis = !audioSubmitted
    ? "No uploaded recording was available for review."
    : "The uploaded recording was reviewed. Only supported findings are presented; artistic quality and final mastering suitability require human review.";

  const identityStatus = blockingIdentityDifferences.length
    ? "CONFLICTS OPEN"
    : reconciledFields.length >= 2
      ? "CROSS-CHECKED"
      : identityFields.length >= 2
        ? "SOURCE-RETURNED"
        : "PENDING SOURCE MATCH";
  const identityBasis = blockingIdentityDifferences.length
    ? blockingIdentityDifferences.length + " identity or release-variant difference(s) remain unresolved."
    : reconciledFields.length >= 2
      ? "Reconciled fields: " + reconciledFields.join(", ") + "."
      : identityFields.length >= 2
        ? "Source-attributed identity fields: " + identityFields.join(", ") + "."
        : "Fewer than two core identity fields have source attribution.";

  const hasCommercial = commercialEvidenceExists(evidence);
  const marketPlacement = record(input.marketPlacement);
  const hasCatalogueContext = Boolean(
    comparablesFrom(evidence)
    || (Array.isArray(marketPlacement?.playlistPresence) && marketPlacement.playlistPresence.length)
    || (Array.isArray(marketPlacement?.playlistTargets) && marketPlacement.playlistTargets.length)
  );
  const marketStatus = hasCommercial ? "PERFORMANCE VERIFIED" : "PROPOSED";
  const marketBasis = hasCommercial
    ? "At least one non-negative commercial metric has a verified source and reporting period."
    : hasCatalogueContext
      ? "PROPOSED A&R/commercial thesis: source-attributed catalogue context informs positioning, but audience demand, campaign results and commercial performance are not asserted."
      : "PROPOSED A&R/commercial thesis: use the reconciled identity and measured recording profile to test a differentiated market position; no historical streams, sales, revenue, chart activity or audience demand are claimed.";

  const readinessGates = [
    ["rightsClearanceVerified", "rights clearance"],
    ["deliveryConfirmed", "delivery confirmation"],
    ["releaseStatusVerified", "release status"],
    ["masterApprovalVerified", "final master approval"],
  ] as const;
  const missingGates = readinessGates.filter(([key]) => evidence?.[key] !== true).map(([, label]) => label);
  const releaseStatus = missingGates.length ? "PENDING RIGHTS CHECKS" : "GATES VERIFIED";
  const releaseBasis = missingGates.length
    ? "Not source-verified: " + missingGates.join(", ") + "."
    : "All four required release gates are explicitly marked verified in the supplied evidence.";
  return [
    { name: "Audio", status: audioStatus, basis: audioBasis },
    { name: "Identity", status: identityStatus, basis: identityBasis },
    { name: "Market", status: marketStatus, basis: marketBasis },
    { name: "Release readiness", status: releaseStatus, basis: releaseBasis },
  ];
}

function driversFrom(assessment: UnknownRecord | null): ReportV2Data["scoreDrivers"] {
  const raw = assessment?.scoreDrivers;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const result: NonNullable<ReportV2Data["scoreDrivers"]> = [];
  for (const value of raw) {
    const item = record(value);
    const label = nonEmpty(item?.label);
    if (!item || !label || !finite(item.score) || item.score < 0 || item.score > 100) continue;
    result.push({ label, score: item.score, weight: finite(item.weight) && item.weight >= 0 ? item.weight : null, evidence: nonEmpty(item.evidence) ?? nonEmpty(item.source) ?? "" });
  }
  return result.length ? result : null;
}

/** Read-only projection for v2. Missing or malformed optional evidence is never synthesized. */
export function adaptReportV2(input: AuditReportInput): ReportV2Data {
  const audio = record(input.sonicDna);
  const evidence = record(input.evidence);
  const assessment = record(input.assessment);
  const rhythm = record(audio?.rhythmFeatures);
  const tempoVerdict = record(rhythm?.tempoVerdict);
  const verdictTempo = tempoVerdict?.confirmation_status === "CONFIRMED" && finite(tempoVerdict.primary_candidate_bpm)
    ? tempoVerdict.primary_candidate_bpm : null;
  const tempoBpm = verdictTempo ?? (finite(audio?.bpm) ? audio.bpm : null);
  const tempoConfidenceValue = tempoVerdict?.confirmation_status === "CONFIRMED" && finite(tempoVerdict.prominence_score)
    ? tempoVerdict.prominence_score : finite(audio?.tempoConfidence) ? audio.tempoConfidence : null;
  const tempoConfidence = confidence(tempoConfidenceValue);
  const tempoEvidence = audio ? { ...audio, bpm: tempoBpm, tempoConfidence: tempoConfidenceValue } : null;
  const tempoReliable = isReliableTempo(tempoEvidence as Parameters<typeof isReliableTempo>[0]);
  const rawKeyConfidence = confidence(audio?.keyConfidence);
  const harmonic = record(audio?.harmonicFeatures);
  // AuditReportInput is the persisted report boundary; prefer its explicit
  // resolver payload, then fall back to the Sonic DNA compatibility fields.
  const explicitResolution = record(input.tonalResolution);
  const harmonicResolution = record(harmonic?.tonalResolution);
  const audioResolution = record(audio?.tonalResolution);
  const explicitResolutionRecord = explicitResolution ?? {};
  const harmonicResolutionRecord = harmonicResolution ?? {};
  const resolutionValue = Object.keys(explicitResolutionRecord).length ? explicitResolutionRecord
    : Object.keys(harmonicResolutionRecord).length ? harmonicResolutionRecord : audioResolution;
  const audioWithResolution = withCanonicalTonalKey(audio, resolutionValue);
  const legacyKeyMatchesResolution = !resolutionValue || resolutionValue.status !== "CONFIRMED"
    || (audio?.key === resolutionValue.tonic && audio?.mode === resolutionValue.mode);
  const keyConfidence = legacyKeyMatchesResolution ? rawKeyConfidence : null;
  const keyReliable = isReliableKey(audioWithResolution);
  const tonalResolution = resolutionValue && (resolutionValue.status === "CONFIRMED" || resolutionValue.status === "PROVISIONAL" || resolutionValue.status === "UNAVAILABLE")
    ? resolutionValue as unknown as TonalResolution : null;
  const energyValue = firstFinite(audio, ["energy", "rmsEnergy", "loudnessLufs", "rmsLevelDbfs"]);
  const energyConfidence = confidence(audio?.energyConfidence ?? audio?.rmsEnergyConfidence ?? audio?.loudnessConfidence);
  const energyMethod = methodOf(audio, ["energyMethod", "loudnessMethod", "method"]);
  const loudnessMetrics = [
    finite(audio?.loudnessLufs) ? "Integrated loudness " + Number(audio?.loudnessLufs).toFixed(1) + " LUFS" : null,
    finite(audio?.loudnessRangeLu) ? "Loudness range " + Number(audio?.loudnessRangeLu).toFixed(1) + " LU" : null,
    finite(audio?.truePeakDbfs) ? "True peak " + Number(audio?.truePeakDbfs).toFixed(1) + " dBFS" : null,
    finite(audio?.rmsLevelDbfs) ? "RMS level " + Number(audio?.rmsLevelDbfs).toFixed(1) + " dBFS" : null,
  ].filter((value): value is string => value !== null);
  const energyDisplay = loudnessMetrics.length
    ? loudnessMetrics.join(" · ") + (energyValue === null ? "" : " · Energy index " + Number(energyValue).toFixed(1))
    : energyValue === null ? null : energyValue;
  const pageArrangement = record(record(input.vocalAndSectionPageData)?.arrangementAnalysis);
  const audioArrangement = record(record(audio?.vocalArrangementAnalysis)?.arrangementAnalysis);
  const pageCanonicalSections = Array.isArray(pageArrangement?.sections) && pageArrangement.sections.length
    ? pageArrangement.sections : null;
  const pageInferredSections = record(input.vocalAndSectionPageData)?.inferredSections;
  const masterStructure = Array.isArray(audio?.structure) && audio.structure.length
    ? audio.structure
    : Array.isArray(audio?.sections) && audio.sections.length ? audio.sections : null;
  const persistedCanonicalSections = Array.isArray(audioArrangement?.sections) && audioArrangement.sections.length
    ? audioArrangement.sections : null;
  // Prefer the canonical page projection and persisted canonical analyzer.
  // Between compatibility candidates, choose the source with more complete
  // role evidence; a bare legacy page timeline must not override a measured
  // master structure, while a richer page analysis must not be discarded.
  // Reference-corpus timing is never considered as a source.
  const roleEvidenceCount = (values: unknown): number => Array.isArray(values) ? values.filter(value => {
    const item = record(value);
    return !!nonEmpty(item?.ruleFired) && !!nonEmpty(item?.reason) && finite(item?.confidence) && !!nonEmpty(item?.status);
  }).length : 0;
  const preferPageInferred = roleEvidenceCount(pageInferredSections) > roleEvidenceCount(masterStructure);
  const inferredCandidate = Array.isArray(pageInferredSections) && pageInferredSections.length ? [{ sections: pageInferredSections }] : [];
  const masterCandidate = masterStructure ? [{ structure: masterStructure }] : [];
  const measuredCandidates: UnknownRecord[] = [
    ...(pageCanonicalSections ? [{ sections: pageCanonicalSections }] : []),
    ...(persistedCanonicalSections ? [{ sections: persistedCanonicalSections }] : []),
    ...(preferPageInferred ? inferredCandidate : masterCandidate),
    ...(preferPageInferred ? masterCandidate : inferredCandidate),
    ...(audio ? [audio] : []),
  ];
  const measuredStructure = measuredCandidates
    .map(candidate => sectionsFrom(candidate))
    .find((sections): sections is TrackSection[] => sections !== null) ?? null;
  // Explicit, timestamped human listening decisions outrank automated role
  // labels while preserving the uploaded-master section boundaries.
  const listeningReview = record(record(input.evidence)?.humanListeningReview);
  const listeningDecisions = Array.isArray(listeningReview?.decisions) ? listeningReview.decisions : [];
  const structure = measuredStructure?.map(section => {
    const correction = listeningDecisions
      .map(record)
      .filter((decision): decision is UnknownRecord => !!decision
        && decision.category === "section"
        && decision.decision === "correct"
        && finite(decision.timeSeconds)
        && Math.abs(Number(decision.timeSeconds) - section.startSeconds) <= 1.5
        && nonEmpty(decision.correctedLabel) !== null)
      .sort((left, right) => Math.abs(Number(left.timeSeconds) - section.startSeconds)
        - Math.abs(Number(right.timeSeconds) - section.startSeconds))[0];
    if (!correction) return section;
    return {
      ...section,
      label: nonEmpty(correction.correctedLabel)!,
      humanReviewed: true,
      labelProvenance: "HUMAN_LISTENING_REVIEW" as const,
    };
  }) ?? null;
  const energySeriesResult = seriesFrom(audio);
  const energySeries = energySeriesResult?.points ?? null;
  const energySeriesPointCount = energySeriesResult?.pointCount ?? null;
  const sonicAxes = axesFrom(audio);
  const comparables = comparablesFrom(evidence);
  const moments = momentsFrom(audio, evidence);
  const notYetMeasured: string[] = [];
  if (!tempoReliable) {
    const rhythm = record(audio?.rhythmFeatures);
    const verdict = record(rhythm?.tempoVerdict);
    const candidate = firstFinite(verdict, ["primary_candidate_bpm"]) ?? firstFinite(audio, ["tempoCandidateBpm", "bpm"]);
    const zeroProminence = (typeof audio?.tempoConfidence === "number" && Number.isFinite(audio.tempoConfidence) && audio.tempoConfidence <= 0)
      || (finite(verdict?.prominence_score) && verdict.prominence_score <= 0);
    const hasPositiveProminence = typeof audio?.tempoConfidence === "number" && Number.isFinite(audio.tempoConfidence) && audio.tempoConfidence > 0;
    const hasExplicitVote = !zeroProminence && finite(verdict?.primary_candidate_bpm) && verdict?.confirmation_status !== "UNDETERMINED";
    if (candidate !== null && candidate >= 40 && candidate <= 220 && (hasPositiveProminence || hasExplicitVote)) {
      const alternatives = Array.isArray(verdict?.octave_alternatives)
        ? verdict.octave_alternatives.filter(finite).filter(value => value >= 40 && value <= 220)
        : [candidate / 2, candidate * 2].filter(value => value >= 40 && value <= 220);
      const reason = nonEmpty(verdict?.explanation) ?? nonEmpty(rhythm?.abstentionReason);
      notYetMeasured.push(candidate + " BPM (provisional tempo candidate" +
        (alternatives.length ? "; supported half/double-time alternatives: " + alternatives.join(" / ") + " BPM" : "") +
        "; not a confirmed tempo)." + (reason ? " " + reason : ""));
    } else if (candidate !== null && (candidate < 40 || candidate > 220)) {
      notYetMeasured.push("Tempo candidate " + candidate + " BPM abstained: outside the plausible 40–220 BPM reporting range.");
    } else if (verdict?.confirmation_status === "UNDETERMINED") {
      notYetMeasured.push(nonEmpty(verdict.explanation) ?? "Tempo remains undetermined; no candidate passed the voting checks.");
    }
  }
  if (!keyReliable && hasReportableKeyCandidates(audioWithResolution)) {
    const selectedTonic = tonalResolution?.status === "PROVISIONAL"
      ? [nonEmpty(tonalResolution.tonic), nonEmpty(tonalResolution.mode)].filter(Boolean).join(" ")
      : "";
    const selectedLabel = selectedTonic;
    if (selectedLabel) notYetMeasured.push(selectedLabel + " (provisional tonal centre; no confirmed tonic asserted).");
    const reasons = tonalResolution?.reasonCodes ?? [];
    const reasonDescriptions = reasons.map(code => ({
      RELATIVE_MAJOR_MINOR_AMBIGUITY: "Relative major and minor readings remain close.",
      LOW_WINDOW_CONSENSUS: "Tonal windows do not consistently support one candidate.",
      LOW_BOOTSTRAP_CONSENSUS: "Resampled candidate rankings are not stable enough for confirmation.",
      LOW_RUNNER_UP_MARGIN: "The leading candidate is too close to its runner-up.",
      ADJACENT_FIFTHS_AMBIGUITY: "Adjacent Circle of Fifths candidates remain close.",
      INSUFFICIENT_TONAL_EVIDENCE: "Stable harmonic evidence is insufficient.",
    } as Record<string, string>)[code] ?? "A tonal disambiguation check remains unresolved.");
    if (reasonDescriptions.length) notYetMeasured.push("Tonal resolution limitation: " + reasonDescriptions.join(" "));
  } else if (tonalResolution?.status === "UNAVAILABLE") {
    notYetMeasured.push("Tonal resolution unavailable: insufficient stable harmonic evidence in the uploaded master.");
  }
  if (hasMultipleTuningWindows(audio)) {
    notYetMeasured.push("More than one tuning window was detected; a single tuning reference is not confirmed.");
  }
  if (!structure) notYetMeasured.push("Track structure — no valid section boundaries supplied.");
  if (!energySeries) notYetMeasured.push("Energy-over-time curve — no valid timestamped energy or loudness series supplied.");
  if (!sonicAxes) notYetMeasured.push("Sonic DNA — all five scored axes are not supplied.");
  if (!comparables) notYetMeasured.push("Market placement — no verified, source-attributed comparables supplied.");
  if (!moments) notYetMeasured.push("Flagged moments — no valid timestamped Strength, Risk or Check moments supplied.");
  return {
    tempo: {
      value: tempoReliable ? tempoBpm as number : null,
      confidence: tempoConfidence,
      method: methodOf(record(audio?.rhythmFeatures), ["method"]) ?? methodOf(audio, ["tempoMethod", "method"]),
      evidence: (tempoReliable ? "CONFIRMED · voting consensus" : "Unconfirmed · candidate evidence") + " · " + sourceLine(record(audio?.rhythmFeatures), "Uploaded-master tempo evidence"),
    },
    key: {
      value: keyReliable ? [audioWithResolution?.key, audioWithResolution?.mode].filter((part) => typeof part === "string" && part.trim()).join(" ") : null,
      confidence: keyConfidence,
      method: methodOf(record(audio?.harmonicFeatures), ["method"]) ?? methodOf(audio, ["keyMethod", "method"]),
      evidence: (keyReliable ? "CONFIRMED · tonal resolver consensus" : "Unconfirmed · tonal candidate evidence") + " · " + sourceLine(record(audio?.harmonicFeatures), "Uploaded-master harmonic evidence"),
    },
    tonalResolution,
    energy: {
      value: energyDisplay,
      confidence: energyConfidence,
      method: energyMethod,
      evidence: sourceLine(audio, "Uploaded-master energy evidence"),
    },
    structure, energySeries, energySeriesPointCount, sonicAxes, comparables, moments,
    headlineScore: finite(assessment?.headlineScore) && assessment.headlineScore >= 0 && assessment.headlineScore <= 100 ? assessment.headlineScore : null,
    scoreDrivers: driversFrom(assessment),
    hasVerifiedCommercialEvidence: commercialEvidenceExists(evidence),
    decisionDimensions: buildDecisionDimensions(input),
    notYetMeasured,
  };
}
