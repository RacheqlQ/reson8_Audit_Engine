export type EvidenceKind =
  | "direct_measurement"
  | "external_record"
  | "community_indicator"
  | "model_prediction"
  | "strategic_synthesis";

export type EvidenceLane =
  | "licensed"
  | "authorised_account"
  | "official_public"
  | "community"
  | "experimental";

export type EvidenceMetricClass =
  | "identity" | "credits" | "performance" | "audience" | "engagement"
  | "geography" | "playlist" | "channel" | "creative" | "other";

export interface EvidenceRecord<T = unknown> {
  id: string;
  subject: string;
  metric: string;
  value: T;
  unit: string | null;
  source: string;
  sourceUrl: string | null;
  retrievedAt: string;
  kind: EvidenceKind;
  confidence: number;
  observed: boolean;
  notes: string | null;
  /** How the source was obtained; never infer this from a metric name. */
  sourceLane?: EvidenceLane;
  /** Semantic class prevents unlike measurements from being combined. */
  metricClass?: EvidenceMetricClass;
  /** Explicit reporting window; null means the provider did not specify one. */
  measurementWindow?: { start: string | null; end: string | null; label?: string | null } | null;
  /** Identity match quality for the artist/recording this value is attributed to. */
  identityConfidence?: number | null;
  /** Estimated/vendor-modelled values remain distinguishable from observations. */
  estimated?: boolean;
  sourceScope?: "public" | "account_authorised" | "vendor_aggregated" | "unknown";
  endpoint?: string | null;
}

export interface EvidenceConflict {
  key: string;
  metric: string;
  unit: string | null;
  measurementWindow: EvidenceRecord["measurementWindow"];
  metricClass: EvidenceMetricClass | null;
  sourceScope: EvidenceRecord["sourceScope"] | null;
  records: Array<{ id: string; source: string; value: unknown; sourceUrl: string | null }>;
  resolution: "human_review_required";
}

export type CreditRole =
  | "primary_artist" | "featured_artist" | "composer" | "lyricist"
  | "producer" | "co_producer" | "arranger" | "engineer"
  | "mixing_engineer" | "mastering_engineer" | "performer" | "other";

export interface ContributorCredit {
  name: string;
  role: CreditRole;
  source: string;
  sourceUrl: string | null;
  sourceId: string | null;
  confidence: number;
  confirmed: boolean;
  verificationStatus: "source_listed_unverified";
}

export interface ProjectionInput {
  artist: string;
  evidence: EvidenceRecord[];
  targetMarkets?: string[];
  genreFit?: number | null;
  releaseReadiness?: number | null;
}

export interface ArtistProjection {
  artist: string;
  score: number | null;
  band: "strong_signals" | "developing_signals" | "early_signals" | "insufficient_evidence";
  confidence: "high" | "moderate" | "low";
  evidenceCount: number;
  observedMetrics: Array<{
    metric: string; value: unknown; unit: string | null; source: string;
    retrievedAt: string; sourceLane: EvidenceLane | null; metricClass: EvidenceMetricClass | null;
  }>;
  limitations: string[];
  method: string;
}

export interface PlacementCandidate {
  id: string;
  name: string;
  source: string;
  sourceUrl: string;
  genres: string[];
  markets: string[];
  audienceSize?: number | null;
  editorialStatus: "editorial" | "independent_curator" | "algorithmic" | "unknown";
  acceptingSubmissions: boolean | null;
}

export interface PlacementRecommendation {
  candidate: PlacementCandidate;
  relevanceScore: number;
  rationale: string[];
  evidenceGaps: string[];
  status: "high_relevance" | "possible_fit" | "insufficient_match";
}

export function matchesArtistChannelTitle(channelTitle: string, artistName: string): boolean {
  const normalize = (value: string) => value.trim().replace(/\s+-\s+Topic$/i, "").replace(/\s+/g, " ").toLocaleLowerCase();
  const channel = normalize(channelTitle);
  const artist = normalize(artistName);
  return Boolean(channel && artist && channel === artist);
}

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const validDate = (value: string) => Number.isFinite(Date.parse(value));
const freshness = (retrievedAt: string, now: number): number => {
  if (!validDate(retrievedAt)) return 0;
  const ageDays = Math.max(0, (now - Date.parse(retrievedAt)) / 86_400_000);
  return ageDays <= 7 ? 1 : ageDays <= 30 ? 0.8 : ageDays <= 90 ? 0.55 : 0.25;
};

export function validateEvidence<T>(record: EvidenceRecord<T>): EvidenceRecord<T> {
  if (!record.id.trim() || !record.subject.trim() || !record.metric.trim() ||
      !record.source.trim() || !validDate(record.retrievedAt) ||
      !Number.isFinite(record.confidence) || record.confidence < 0 || record.confidence > 1) {
    throw new Error("Evidence record is missing required provenance or contains invalid confidence/timestamp");
  }
  if (record.kind === "model_prediction" || record.kind === "strategic_synthesis") {
    if (record.observed) throw new Error("Predictions and strategic synthesis cannot be marked as observed");
  }
  if (record.identityConfidence !== undefined && record.identityConfidence !== null
      && (!Number.isFinite(record.identityConfidence) || record.identityConfidence < 0 || record.identityConfidence > 1)) {
    throw new Error("Evidence identity confidence must be between 0 and 1");
  }
  if (record.measurementWindow) {
    for (const bound of [record.measurementWindow.start, record.measurementWindow.end]) {
      if (bound !== null && !validDate(bound)) throw new Error("Evidence measurement window contains an invalid date");
    }
    if (record.measurementWindow.start && record.measurementWindow.end
        && Date.parse(record.measurementWindow.start) > Date.parse(record.measurementWindow.end)) {
      throw new Error("Evidence measurement window start must not follow its end");
    }
  }
  return record;
}

/** Preserve all competing observations; never silently overwrite one provider with another. */
export function reconcileEvidenceConflicts(records: EvidenceRecord[]): EvidenceConflict[] {
  const groups = new Map<string, EvidenceRecord[]>();
  for (const record of records.map(validateEvidence)) {
    const window = record.measurementWindow;
    // Compare values only when they describe the same semantic metric and
    // reporting scope. Public channel counters must not conflict with licensed
    // DSP analytics merely because a provider uses a similar metric label.
    const key = [record.subject.trim().toLocaleLowerCase(), record.metric,
      record.metricClass ?? "unclassified", record.sourceScope ?? "unknown", record.unit ?? "",
      window?.start ?? "", window?.end ?? "", window?.label ?? ""].join("|");
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.entries()].flatMap(([key, rows]) => {
    const distinct = new Set(rows.map(row => JSON.stringify(row.value)));
    return distinct.size > 1 && rows.length > 1 ? [{
      key, metric: rows[0]!.metric, unit: rows[0]!.unit,
      measurementWindow: rows[0]!.measurementWindow ?? null,
      metricClass: rows[0]!.metricClass ?? null,
      sourceScope: rows[0]!.sourceScope ?? null,
      records: rows.map(row => ({ id: row.id, source: row.source, value: row.value, sourceUrl: row.sourceUrl })),
      resolution: "human_review_required" as const,
    }] : [];
  });
}

export function normalizeContributorCredits(
  rows: Array<{ name?: string | null; role?: string | null; source: string; sourceUrl?: string | null; sourceId?: string | null }>,
): ContributorCredit[] {
  const roleMap: Record<string, CreditRole> = {
    "artist": "primary_artist", "vocal": "performer", "instrument": "performer",
    "composer": "composer", "writer": "composer", "lyricist": "lyricist",
    "producer": "producer", "co-producer": "co_producer", "arranger": "arranger",
    "engineer": "engineer", "mix": "mixing_engineer", "master": "mastering_engineer",
    "performer": "performer", "featured artist": "featured_artist",
  };
  const unique = new Map<string, ContributorCredit>();
  for (const row of rows) {
    const name = row.name?.trim();
    const rawRole = row.role?.trim().toLowerCase() ?? "";
    if (!name || !rawRole) continue;
    const role = roleMap[rawRole] ?? "other";
    const key = `${name.toLocaleLowerCase()}|${role}|${row.source}|${row.sourceId ?? ""}`;
    if (unique.has(key)) continue;
    unique.set(key, {
      name, role, source: row.source, sourceUrl: row.sourceUrl ?? null,
      sourceId: row.sourceId ?? null, confidence: 0.5, confirmed: false,
      verificationStatus: "source_listed_unverified",
    });
  }
  return [...unique.values()];
}

/**
 * This is deliberately not a commercial-potential forecast. A score is withheld
 * unless multiple independent licensed/artist-authorised performance measures
 * exist. Community, public-channel, catalogue and vendor rank indicators remain
 * visible as context but cannot manufacture a commercial performance score.
 */
export function buildArtistProjection(input: ProjectionInput, now = Date.now()): ArtistProjection {
  const evidence = input.evidence.map(validateEvidence);
  const usable = evidence.filter(item =>
    item.kind !== "strategic_synthesis" && item.kind !== "model_prediction" &&
    item.observed && !item.estimated && item.confidence >= 0.35,
  );
  const eligiblePerformance = usable.filter(item =>
    item.metricClass === "performance"
    && (item.sourceLane === "licensed" || item.sourceLane === "authorised_account")
    // A weak or missing identity match is not sufficient to attribute a
    // commercial metric to this artist.
    && item.identityConfidence !== undefined && item.identityConfidence !== null
    && item.identityConfidence >= 0.8
    // Public counters are contextual only. Commercial scoring requires an
    // explicitly authorised account or licensed vendor data scope.
    && (item.sourceScope === "account_authorised" || item.sourceScope === "vendor_aggregated"),
  );
  // Repeated copies of the same metric from one source must not inflate
  // coverage. If that source supplies conflicting values for the same metric,
  // exclude that pair rather than silently selecting one.
  const metricSourceGroups = new Map<string, EvidenceRecord[]>();
  for (const item of eligiblePerformance) {
    const window = item.measurementWindow;
    const key = [
      item.metric, item.source.trim().toLocaleLowerCase(), item.unit ?? "",
      item.sourceScope ?? "unknown", window?.start ?? "", window?.end ?? "", window?.label ?? "",
    ].join("|");
    metricSourceGroups.set(key, [...(metricSourceGroups.get(key) ?? []), item]);
  }
  const performance = [...metricSourceGroups.values()].flatMap(rows => {
    const distinctValues = new Set(rows.map(row => JSON.stringify(row.value)));
    return distinctValues.size === 1 ? [rows[0]!] : [];
  });
  const metrics = new Set(performance.map(item => item.metric));
  const sources = new Set(performance.map(item => item.source.trim().toLocaleLowerCase()));
  // Each metric contributes equally to evidence quality; repeated windows or
  // multiple records for one metric cannot dominate the projection.
  const qualityByMetric = new Map<string, number[]>();
  for (const item of performance) {
    const quality = item.confidence * freshness(item.retrievedAt, now);
    qualityByMetric.set(item.metric, [...(qualityByMetric.get(item.metric) ?? []), quality]);
  }
  const metricQuality = [...qualityByMetric.values()].map(values =>
    values.reduce((sum, value) => sum + value, 0) / values.length);
  const evidenceQuality = metricQuality.length
    ? metricQuality.reduce((sum, value) => sum + value, 0) / metricQuality.length
    : 0;
  const coverage = Math.min(1, metrics.size / 4);
  const score = metrics.size >= 3 && sources.size >= 2
    ? Math.round(100 * ((evidenceQuality + coverage) / 2))
    : null;
  const confidence = score === null ? "low"
    : performance.length >= 8 && metrics.size >= 4 && sources.size >= 3 ? "high" : "moderate";
  const band = score === null ? "insufficient_evidence"
    : score >= 75 ? "strong_signals" : score >= 50 ? "developing_signals" : "early_signals";
  const limitations: string[] = [];
  if (!performance.some(item => item.metric === "confirmed_dsp_streams")) {
    limitations.push("No confirmed DSP stream totals from licensed or artist-authorised sources were available.");
  }
  if (!performance.some(item => item.metric === "audience_engagement_rate")) {
    limitations.push("No verified saves, shares, comments or engagement-rate dataset was supplied.");
  }
  if (!performance.some(item => item.metric === "audience_geography")) {
    limitations.push("No verified audience-geography evidence was available.");
  }
  if (score === null) {
    limitations.push("Commercial performance scoring is withheld until at least three distinct licensed or artist-authorised performance metrics from two independent sources are available.");
  }
  return {
    artist: input.artist, score, band, confidence, evidenceCount: usable.length,
    observedMetrics: usable.map(item => ({
      metric: item.metric, value: item.value, unit: item.unit, source: item.source,
      retrievedAt: item.retrievedAt, sourceLane: item.sourceLane ?? null, metricClass: item.metricClass ?? null,
    })),
    limitations,
    method: "Evidence coverage and freshness are reported separately from commercial potential. A commercial performance score requires multiple independent licensed or artist-authorised performance measures; this is not a forecast of streams, revenue or guaranteed outcomes.",
  };
}

export function rankPlacementOpportunities(
  genres: string[],
  markets: string[],
  candidates: PlacementCandidate[],
): PlacementRecommendation[] {
  const wantedGenres = new Set(genres.map(v => v.trim().toLowerCase()).filter(Boolean));
  const wantedMarkets = new Set(markets.map(v => v.trim().toLowerCase()).filter(Boolean));
  return candidates.map(candidate => {
    const candidateGenres = candidate.genres.map(v => v.toLowerCase());
    const candidateMarkets = candidate.markets.map(v => v.toLowerCase());
    const genreHits = candidateGenres.filter(v => wantedGenres.has(v)).length;
    const marketHits = candidateMarkets.filter(v => wantedMarkets.has(v)).length;
    const genreFit = wantedGenres.size ? genreHits / wantedGenres.size : 0;
    const marketFit = wantedMarkets.size ? marketHits / wantedMarkets.size : 0;
    const accepting = candidate.acceptingSubmissions === true ? 1 : candidate.acceptingSubmissions === false ? 0 : 0.5;
    const relevanceScore = Math.round(100 * (0.65 * genreFit + 0.25 * marketFit + 0.1 * accepting));
    const rationale = [
      ...(genreHits ? [`Genre/context match: ${genreHits} matching tags.`] : []),
      ...(marketHits ? [`Market match: ${marketHits} matching target markets.`] : []),
      ...(candidate.acceptingSubmissions === true ? ["Submission route is publicly indicated as open."] : []),
    ];
    const evidenceGaps = [
      ...(candidate.acceptingSubmissions === null ? ["Submission status is unknown."] : []),
      ...(candidate.audienceSize == null ? ["No independently sourced audience-size figure."] : []),
      ...(candidate.editorialStatus === "unknown" ? ["Curator/editorial status is not established."] : []),
    ];
    return {
      candidate, relevanceScore, rationale, evidenceGaps,
      status: (relevanceScore >= 75 ? "high_relevance" : relevanceScore >= 40 ? "possible_fit" : "insufficient_match") as PlacementRecommendation["status"],
    };
  }).sort((a, b) => b.relevanceScore - a.relevanceScore);
}
