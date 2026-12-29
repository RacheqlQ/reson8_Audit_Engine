export type EvidenceKind =
  | "direct_measurement"
  | "external_record"
  | "community_indicator"
  | "model_prediction"
  | "strategic_synthesis";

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
  observedMetrics: Array<{ metric: string; value: unknown; unit: string | null; source: string; retrievedAt: string }>;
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
  const normalize = (value: string) => value.trim().replace(/\\s+-\\s+Topic$/i, "").replace(/\\s+/g, " ").toLocaleLowerCase();
  const channel = normalize(channelTitle);
  const artist = normalize(artistName);
  return Boolean(channel && artist && channel === artist);
}

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const validDate = (value: string) => Number.isFinite(Date.parse(value));
const freshness = (retrievedAt: string, now: number): number => {
  if (!validDate(retrievedAt)) return 0.25;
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
  return record;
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
      sourceId: row.sourceId ?? null, confidence: 0.75, confirmed: true,
    });
  }
  return [...unique.values()];
}

export function buildArtistProjection(input: ProjectionInput, now = Date.now()): ArtistProjection {
  const evidence = input.evidence.map(validateEvidence);
  const usable = evidence.filter(item =>
    item.kind !== "strategic_synthesis" && item.kind !== "model_prediction" &&
    item.observed && item.confidence >= 0.35,
  );
  const metrics = new Set(usable.map(item => item.metric));
  const sources = new Set(usable.map(item => item.source));
  const weighted = usable.map(item => item.confidence * freshness(item.retrievedAt, now));
  const evidenceQuality = weighted.length ? weighted.reduce((a, b) => a + b, 0) / weighted.length : 0;
  const coverage = Math.min(1, metrics.size / 5);
  const fit = input.genreFit == null ? null : clamp(input.genreFit);
  const readiness = input.releaseReadiness == null ? null : clamp(input.releaseReadiness);
  const factors = [evidenceQuality, coverage, fit, readiness].filter((v): v is number => v !== null);
  const score = usable.length >= 3 && metrics.size >= 3 && sources.size >= 2
    ? Math.round(100 * factors.reduce((a, b) => a + b, 0) / factors.length)
    : null;
  const confidence = usable.length >= 6 && metrics.size >= 4 && sources.size >= 3 ? "high"
    : usable.length >= 3 && metrics.size >= 3 && sources.size >= 2 ? "moderate" : "low";
  const band = score === null ? "insufficient_evidence"
    : score >= 75 ? "strong_signals" : score >= 50 ? "developing_signals" : "early_signals";
  const limitations: string[] = [];
  if (!metrics.has("confirmed_dsp_streams")) limitations.push("No confirmed DSP stream totals were available; community listening indicators are not DSP streams.");
  if (!metrics.has("audience_engagement_rate")) limitations.push("No verified saves, shares, comments or engagement-rate dataset was supplied.");
  if (!metrics.has("audience_geography")) limitations.push("No verified audience-geography evidence was available.");
  if (usable.length < 3) limitations.push("The evidence base is too small for a dependable commercial forecast.");
  return {
    artist: input.artist, score, band, confidence, evidenceCount: usable.length,
    observedMetrics: usable.map(item => ({
      metric: item.metric, value: item.value, unit: item.unit, source: item.source, retrievedAt: item.retrievedAt,
    })),
    limitations,
    method: "Transparent evidence coverage and freshness score. It is a readiness signal, not a forecast of streams, revenue, or guaranteed outcomes.",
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
