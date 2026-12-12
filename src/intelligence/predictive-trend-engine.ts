export const SONIC_FEATURE_NAMES = [
  "tempoBpm",
  "rhythmicDensity",
  "vocalActivityRatio",
  "spectralCentroidHz",
  "spectralBandwidthHz",
  "lowBandEnergyRatio",
  "energyArcSlope",
  "hookEntrySeconds",
  "chorusEnergyLiftDb",
] as const;

export type SonicFeatureName = typeof SONIC_FEATURE_NAMES[number];
export type SonicFeatureVector = Partial<Record<SonicFeatureName, number>>;

export interface RegionalFeatureAnchor {
  center: number;
  tolerance: number;
  weight: number;
}

export type RegionalReferenceRights =
  | "PUBLIC_DOMAIN"
  | "CC0"
  | "CC_BY"
  | "CC_BY_SA"
  | "COMMERCIAL_LICENSE"
  | "CC_BY_NC"
  | "CC_BY_NC_SA"
  | "UNKNOWN";

export interface RegionalReferenceSet {
  id: string;
  referenceTrackCount: number;
  sourceUrls: readonly string[];
  rightsStatus: RegionalReferenceRights;
  rightsEvidenceUrl: string;
  curator: string;
  reviewer: string;
  reviewedAt: string;
  featureExtractionVersion: string;
}

export interface RegionalPocketProfile {
  id: string;
  name: string;
  territory: string;
  genreLane: string;
  version: string;
  status: "CURATED" | "DRAFT";
  curatedAt: string;
  provenance: readonly string[];
  referenceSet?: RegionalReferenceSet;
  features: Partial<Record<SonicFeatureName, RegionalFeatureAnchor>>;
}

export interface SonicPocketFitResult {
  pocketId: string;
  name: string;
  territory: string;
  genreLane: string;
  alignmentScore: number | null;
  status: "PROVISIONAL" | "INSUFFICIENT_EVIDENCE";
  matchedFeatures: SonicFeatureName[];
  featureCoverage: number;
  profileVersion: string;
  provenance: readonly string[];
  limitations: string[];
}

export type MarketMetric =
  | "streams"
  | "listeners"
  | "saves"
  | "playlist_adds"
  | "shazam"
  | "creator_uses"
  | "completion_rate"
  | "skip_rate"
  | "saves_per_listener";

const MARKET_METRICS: readonly MarketMetric[] = [
  "streams", "listeners", "saves", "playlist_adds", "shazam",
  "creator_uses", "completion_rate", "skip_rate", "saves_per_listener",
];

export interface MarketObservation {
  pocketId: string;
  territory: string;
  city?: string;
  metric: MarketMetric;
  value: number;
  periodStart: string;
  periodEnd: string;
  source: string;
  sourceRecordId?: string;
  observedAt: string;
  sampleSize?: number;
}

export interface MarketMomentumResult {
  pocketId: string;
  territory: string;
  city: string | null;
  metric: MarketMetric;
  status: "OBSERVED" | "INSUFFICIENT_EVIDENCE";
  growthRate: number | null;
  acceleration: number | null;
  regionalOutperformance: number | null;
  regionalConcentrationShare: number | null;
  regionalConcentrationIndex: number | null;
  regionalConcentrationScope: "TERRITORY" | "CITY" | null;
  persistentGrowth: boolean | null;
  observationCount: number;
  sources: string[];
  observationProvenance: Array<{
    source: string;
    sourceRecordId?: string;
    observedAt: string;
    periodStart: string;
    periodEnd: string;
    sampleSize?: number;
  }>;
  sampleSizeStatus: "ADEQUATE" | "LIMITED";
  limitations: string[];
}

export interface RegionalOpportunityResult {
  rank: number;
  pocketId: string;
  pocketName: string;
  territory: string;
  city: string | null;
  metric: MarketMetric;
  sonicAlignmentScore: number;
  growthRate: number;
  acceleration: number;
  persistentGrowth: boolean;
  observationCount: number;
  sources: string[];
}

export interface CrossBorderOpportunityResult {
  pocketId: string;
  pocketName: string;
  territories: string[];
  status: "PROPOSED";
  basis: string[];
}

export interface AandRRecommendation {
  id: string;
  category: "SONIC_POSITIONING" | "REGIONAL_TEST" | "CROSS_BORDER_RESEARCH" | "MARKET_DATA_COLLECTION";
  title: string;
  recommendation: string;
  territory: string | null;
  pocketId: string | null;
  status: "PROPOSED";
  basis: string[];
}

export interface RegionalProfileCoverageEntry {
  pocketId: string;
  name: string;
  territory: string;
  genreLane: string;
  profileVersion: string;
  status: "CURATED" | "DRAFT";
}

export interface PredictiveTrendInput {
  generatedAt: string;
  audioFeatures: SonicFeatureVector;
  regionalProfiles: readonly RegionalPocketProfile[];
  marketObservations: readonly MarketObservation[];
}

export interface PredictiveTrendResult {
  schemaVersion: "1.0";
  generatedAt: string;
  regionalProfileCoverage: RegionalProfileCoverageEntry[];
  sonicPocketFit: SonicPocketFitResult[];
  marketMomentum: MarketMomentumResult[];
  regionalOpportunities: RegionalOpportunityResult[];
  crossBorderOpportunities: CrossBorderOpportunityResult[];
  aAndRRecommendations: AandRRecommendation[];
  breakoutForecastStatus: "UNSCORED";
  breakoutForecasts: [];
  evidenceLimitations: string[];
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const SONIC_FEATURE_DOMAINS: Record<SonicFeatureName, { minimum: number; maximum: number }> = {
  tempoBpm: { minimum: 30, maximum: 300 },
  rhythmicDensity: { minimum: 0, maximum: 1 },
  vocalActivityRatio: { minimum: 0, maximum: 1 },
  spectralCentroidHz: { minimum: 0, maximum: 20_000 },
  spectralBandwidthHz: { minimum: 0, maximum: 20_000 },
  lowBandEnergyRatio: { minimum: 0, maximum: 1 },
  energyArcSlope: { minimum: -100, maximum: 100 },
  hookEntrySeconds: { minimum: 0, maximum: 480 },
  chorusEnergyLiftDb: { minimum: -60, maximum: 60 },
};

function isHttpsReference(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function isValidReferenceSet(referenceSet: RegionalReferenceSet | undefined): boolean {
  if (!referenceSet) return false;
  const commercialRights: readonly RegionalReferenceRights[] = [
    "PUBLIC_DOMAIN", "CC0", "CC_BY", "CC_BY_SA", "COMMERCIAL_LICENSE",
  ];
  return Boolean(
    referenceSet.id.trim() &&
    Number.isInteger(referenceSet.referenceTrackCount) && referenceSet.referenceTrackCount > 0 &&
    Array.isArray(referenceSet.sourceUrls) && referenceSet.sourceUrls.length > 0 &&
    referenceSet.sourceUrls.every((url) => typeof url === "string" && isHttpsReference(url)) &&
    commercialRights.includes(referenceSet.rightsStatus) &&
    isHttpsReference(referenceSet.rightsEvidenceUrl) &&
    referenceSet.curator.trim() &&
    referenceSet.reviewer.trim() &&
    Number.isFinite(Date.parse(referenceSet.reviewedAt)) &&
    referenceSet.featureExtractionVersion.trim()
  );
}

function isValidProfile(profile: RegionalPocketProfile): boolean {
  if (profile.status !== "CURATED") return false;
  if (!profile.id.trim() || !profile.name.trim() || !profile.territory.trim() || !profile.genreLane.trim()) return false;
  if (!profile.version.trim() || !Number.isFinite(Date.parse(profile.curatedAt))) return false;
  if (!Array.isArray(profile.provenance) || profile.provenance.length === 0 ||
    profile.provenance.some((source) => typeof source !== "string" || !source.trim())) return false;
  if (!isValidReferenceSet(profile.referenceSet)) return false;
  const anchors = Object.entries(profile.features);
  return anchors.length > 0 && anchors.every(([name, anchor]) => {
    if (!(SONIC_FEATURE_NAMES as readonly string[]).includes(name) || anchor === undefined) return false;
    const domain = SONIC_FEATURE_DOMAINS[name as SonicFeatureName];
    return finite(anchor.center) &&
      anchor.center >= domain.minimum && anchor.center <= domain.maximum &&
      finite(anchor.tolerance) && anchor.tolerance > 0 &&
      anchor.tolerance <= domain.maximum - domain.minimum &&
      finite(anchor.weight) && anchor.weight > 0;
  });
}

export function evaluateSonicPocketFit(
  audioFeatures: SonicFeatureVector,
  regionalProfiles: readonly RegionalPocketProfile[],
  options: { minimumMatchedFeatures?: number; minimumFeatureCoverage?: number } = {},
): SonicPocketFitResult[] {
  const minimumMatchedFeatures = Math.max(1, Math.floor(options.minimumMatchedFeatures ?? 3));
  const minimumFeatureCoverage = Math.min(1, Math.max(0, options.minimumFeatureCoverage ?? 0.5));

  return regionalProfiles
    .filter(isValidProfile)
    .map((profile): SonicPocketFitResult => {
      const anchors = Object.entries(profile.features)
        .filter((entry): entry is [SonicFeatureName, RegionalFeatureAnchor] =>
          (SONIC_FEATURE_NAMES as readonly string[]).includes(entry[0]) && entry[1] !== undefined
        );
      const totalWeight = anchors.reduce((sum, [, anchor]) => sum + anchor.weight, 0);
      const comparisons = anchors.flatMap(([name, anchor]) => {
        const value = audioFeatures[name];
        if (!finite(value)) return [];
        const similarity = Math.max(0, 1 - Math.abs(value - anchor.center) / anchor.tolerance);
        return [{ name, similarity, weight: anchor.weight }];
      });
      const matchedWeight = comparisons.reduce((sum, item) => sum + item.weight, 0);
      const featureCoverage = totalWeight > 0 ? matchedWeight / totalWeight : 0;
      const enoughEvidence = comparisons.length >= minimumMatchedFeatures &&
        featureCoverage >= minimumFeatureCoverage;
      const weightedSimilarity = matchedWeight > 0
        ? comparisons.reduce((sum, item) => sum + item.similarity * item.weight, 0) / matchedWeight
        : 0;

      return {
        pocketId: profile.id,
        name: profile.name,
        territory: profile.territory,
        genreLane: profile.genreLane,
        alignmentScore: enoughEvidence ? Math.round(weightedSimilarity * 100) : null,
        status: enoughEvidence ? "PROVISIONAL" : "INSUFFICIENT_EVIDENCE",
        matchedFeatures: comparisons.map((item) => item.name),
        featureCoverage: Number(featureCoverage.toFixed(4)),
        profileVersion: profile.version,
        provenance: [...profile.provenance],
        limitations: enoughEvidence
          ? ["Sonic alignment describes similarity to a curated reference profile; it does not establish regional demand or popularity."]
          : ["Too few measured features match this curated profile to support an alignment score."],
      };
    })
    .sort((left, right) =>
      (right.alignmentScore ?? -1) - (left.alignmentScore ?? -1) ||
      left.pocketId.localeCompare(right.pocketId)
    );
}

export interface MarketTelemetryParseResult {
  observations: MarketObservation[];
  rejectedRows: number;
  errors: string[];
}

function normalizeTelemetryRecord(value: unknown): MarketObservation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const text = (key: string, alternate?: string): string | undefined => {
    const item = row[key] ?? (alternate ? row[alternate] : undefined);
    return typeof item === "string" ? item.trim() : undefined;
  };
  const number = (key: string): number | undefined => {
    const item = row[key];
    if (typeof item === "number" && Number.isFinite(item)) return item;
    if (typeof item === "string" && item.trim() !== "" && Number.isFinite(Number(item))) return Number(item);
    return undefined;
  };
  const metric = text("metric") as MarketMetric | undefined;
  const observation: MarketObservation = {
    pocketId: text("pocketId", "pocket_id") ?? "",
    territory: text("territory", "region") ?? "",
    city: text("city"),
    metric: metric ?? ("" as MarketMetric),
    value: number("value") ?? Number.NaN,
    periodStart: text("periodStart", "period_start") ?? "",
    periodEnd: text("periodEnd", "period_end") ?? "",
    source: text("source") ?? "",
    sourceRecordId: text("sourceRecordId", "source_record_id"),
    observedAt: text("observedAt", "observed_at") ?? "",
    sampleSize: number("sampleSize") ?? number("sample_size"),
  };
  return MARKET_METRICS.includes(observation.metric) && validObservation(observation)
    ? observation : null;
}

/** Parse user-supplied JSON arrays/objects or RFC4180-style CSV snapshots without network access. */
export function parseMarketTelemetry(
  input: string,
  format: "csv" | "json",
): MarketTelemetryParseResult {
  const errors: string[] = [];
  let records: unknown[] = [];
  if (format === "json") {
    try {
      const parsed: unknown = JSON.parse(input);
      if (Array.isArray(parsed)) records = parsed;
      else if (parsed && typeof parsed === "object" &&
        Array.isArray((parsed as { observations?: unknown }).observations)) {
        records = (parsed as { observations: unknown[] }).observations;
      } else errors.push("JSON telemetry must be an array or an object with an observations array.");
    } catch {
      errors.push("Telemetry input is not valid JSON.");
    }
  } else {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;
    for (let index = 0; index < input.length; index += 1) {
      const character = input[index]!;
      if (character === '"') {
        if (quoted && input[index + 1] === '"') { field += '"'; index += 1; }
        else quoted = !quoted;
      } else if (character === "," && !quoted) {
        row.push(field); field = "";
      } else if ((character === "\n" || character === "\r") && !quoted) {
        if (character === "\r" && input[index + 1] === "\n") index += 1;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += character;
    }
    if (quoted) errors.push("CSV contains an unterminated quoted field.");
    else {
      if (field.length || row.length) { row.push(field); rows.push(row); }
      const headers = (rows.shift() ?? []).map((header) => header.trim());
      const normalizedHeaders = headers.map((header) => header.toLowerCase());
      const required = ["pocket_id", "territory", "metric", "value", "period_start", "period_end", "source", "observed_at"];
      const missing = required.filter((name) => !normalizedHeaders.includes(name) &&
        !normalizedHeaders.includes(name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())));
      if (headers.length < 2 || missing.length) {
        errors.push("CSV header is missing required telemetry columns: " + missing.join(", "));
      } else {
        records = rows.filter((values) => values.some((value) => value.trim() !== ""))
          .map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
      }
    }
  }

  const observations: MarketObservation[] = [];
  let rejectedRows = 0;
  for (const record of records) {
    const normalized = normalizeTelemetryRecord(record);
    if (normalized) observations.push(normalized);
    else rejectedRows += 1;
  }
  if (rejectedRows) errors.push(`${rejectedRows} telemetry row(s) were rejected because required fields or values were invalid.`);
  return { observations, rejectedRows, errors };
}

export function parseMarketObservations(
  input: string | readonly Record<string, unknown>[] | { observations: readonly Record<string, unknown>[] },
): MarketObservation[] {
  const source = typeof input === "string" ? input : JSON.stringify(input);
  const trimmed = source.trim();
  const format = typeof input === "string" && !trimmed.startsWith("[") && !trimmed.startsWith("{")
    ? "csv" : "json";
  const result = parseMarketTelemetry(source, format);
  if (result.errors.length) throw new TypeError(result.errors.join(" "));
  return result.observations;
}

interface ObservationGroup {
  pocketId: string;
  territory: string;
  city: string | null;
  metric: MarketMetric;
  observations: MarketObservation[];
  invalidCount: number;
  staleCount: number;
  futureCount: number;
  prematureCount: number;
}

function observationGroupKey(group: ObservationGroup): string {
  return [group.pocketId, group.territory, group.city ?? "", group.metric].join("\u001f");
}

function groupKey(observation: MarketObservation): string {
  return [observation.pocketId, observation.territory, observation.city ?? "", observation.metric].join("\u001f");
}

function validObservation(observation: MarketObservation): boolean {
  return Boolean(
    observation.pocketId?.trim() &&
    observation.territory?.trim() &&
    MARKET_METRICS.includes(observation.metric) &&
    finite(observation.value) && observation.value >= 0 &&
    Number.isFinite(Date.parse(observation.periodStart)) &&
    Number.isFinite(Date.parse(observation.periodEnd)) &&
    Date.parse(observation.periodEnd) > Date.parse(observation.periodStart) &&
    observation.source?.trim() &&
    Number.isFinite(Date.parse(observation.observedAt)) &&
    (observation.sampleSize === undefined || (finite(observation.sampleSize) && observation.sampleSize > 0))
  );
}

export function calculateRegionalMarketMomentum(
  observations: readonly MarketObservation[],
  options: {
    minimumObservations?: number;
    minimumSampleSize?: number;
    asOf?: string;
    maximumObservationAgeDays?: number;
  } = {},
): MarketMomentumResult[] {
  const minimumObservations = Math.max(3, Math.floor(options.minimumObservations ?? 3));
  const minimumSampleSize = Math.max(1, options.minimumSampleSize ?? 1);
  const asOfMs = options.asOf === undefined ? null : Date.parse(options.asOf);
  if (asOfMs !== null && !Number.isFinite(asOfMs)) {
    throw new TypeError("Market momentum asOf must be a valid timestamp.");
  }
  const maximumObservationAgeDays = Math.max(1, options.maximumObservationAgeDays ?? 90);
  const maximumObservationAgeMs = maximumObservationAgeDays * 86_400_000;
  const groups = new Map<string, ObservationGroup>();

  for (const observation of observations) {
    const key = groupKey(observation);
    let group = groups.get(key);
    if (!group) {
      group = {
        pocketId: observation.pocketId,
        territory: observation.territory,
        city: observation.city ?? null,
        metric: observation.metric,
        observations: [],
        invalidCount: 0,
        staleCount: 0,
        futureCount: 0,
        prematureCount: 0,
      };
      groups.set(key, group);
    }
    if (!validObservation(observation)) {
      group.invalidCount += 1;
      continue;
    }
    const observedAtMs = Date.parse(observation.observedAt);
    const periodEndMs = Date.parse(observation.periodEnd);
    if (observedAtMs < periodEndMs) {
      group.prematureCount += 1;
      continue;
    }
    if (asOfMs !== null && observedAtMs > asOfMs) {
      group.futureCount += 1;
      continue;
    }
    if (asOfMs !== null && asOfMs - observedAtMs > maximumObservationAgeMs) {
      group.staleCount += 1;
      continue;
    }
    group.observations.push(observation);
  }

  const prepared = [...groups.values()].map((group) => {
    const periods = new Map<string, MarketObservation[]>();
    for (const item of group.observations) {
      const key = item.periodStart + "|" + item.periodEnd;
      const values = periods.get(key) ?? [];
      values.push(item);
      periods.set(key, values);
    }
    const duplicates = [...periods.values()].filter((items) => items.length > 1).length;
    const unique = [...periods.values()].filter((items) => items.length === 1).map((items) => items[0]!);
    unique.sort((a, b) => Date.parse(a.periodEnd) - Date.parse(b.periodEnd));
    return { ...group, observations: unique, duplicates };
  });

  const concentrationByGroup = new Map<string, {
    share: number;
    index: number;
    scope: "TERRITORY" | "CITY";
  }>();
  const concentrationBuckets = new Map<string, Array<{
    group: ObservationGroup;
    observation: MarketObservation;
    scope: "TERRITORY" | "CITY";
  }>>();
  for (const group of prepared) {
    const latest = group.observations.at(-1);
    if (!latest || latest.sampleSize === undefined || latest.sampleSize < minimumSampleSize) continue;
    // Rate metrics are not additive and must not be used to infer geographic share.
    if (group.metric === "completion_rate" || group.metric === "skip_rate" ||
      group.metric === "saves_per_listener") continue;
    const scope = group.city ? "CITY" as const : "TERRITORY" as const;
    if (scope === "TERRITORY" && group.territory.toUpperCase() === "GLOBAL") continue;
    const windowKey = [group.pocketId, group.metric, Date.parse(latest.periodStart),
      Date.parse(latest.periodEnd), scope, scope === "CITY" ? group.territory : ""].join("|");
    const bucket = concentrationBuckets.get(windowKey) ?? [];
    bucket.push({ group, observation: latest, scope });
    concentrationBuckets.set(windowKey, bucket);
  }
  for (const bucket of concentrationBuckets.values()) {
    const geographyCount = new Set(bucket.map((item) =>
      item.scope === "CITY" ? item.group.city : item.group.territory
    )).size;
    const total = bucket.reduce((sum, item) => sum + item.observation.value, 0);
    if (geographyCount < 2 || total <= 0) continue;
    const index = bucket.reduce((sum, item) =>
      sum + (item.observation.value / total) ** 2, 0
    );
    for (const item of bucket) {
      concentrationByGroup.set(observationGroupKey(item.group), {
        share: Number((item.observation.value / total).toFixed(6)),
        index: Number(index.toFixed(6)),
        scope: item.scope,
      });
    }
  }

  const globalGrowth = new Map<string, number>();
  const raw = prepared.map((group) => {
    const values = group.observations;
    const last = values.at(-1);
    const previous = values.at(-2);
    const beforePrevious = values.at(-3);
    const sampleSizeStatus = values.length > 0 && values.every((item) =>
      item.sampleSize !== undefined && item.sampleSize >= minimumSampleSize
    ) ? "ADEQUATE" as const : "LIMITED" as const;
    const durations = values.map((item) => Date.parse(item.periodEnd) - Date.parse(item.periodStart));
    const comparableWindows = durations.length > 0 &&
      Math.max(...durations) - Math.min(...durations) <= 1_000;
    const nonOverlappingWindows = values.every((item, index) =>
      index === 0 || Date.parse(item.periodStart) >= Date.parse(values[index - 1]!.periodEnd)
    );
    const enough = values.length >= minimumObservations && Boolean(last && previous && beforePrevious) &&
      previous!.value > 0 && beforePrevious!.value > 0 &&
      sampleSizeStatus === "ADEQUATE" && comparableWindows && nonOverlappingWindows;
    const latestGrowth = enough ? last!.value / previous!.value - 1 : null;
    const previousGrowth = enough ? previous!.value / beforePrevious!.value - 1 : null;
    const limitations: string[] = [];
    if (group.invalidCount) limitations.push("One or more malformed observations were excluded.");
    if (group.prematureCount) limitations.push("Observations captured before the measurement window ended were excluded.");
    if (group.futureCount) limitations.push("Future-dated observations were excluded relative to the report generation time.");
    if (group.staleCount) limitations.push("Stale observations outside the configured freshness window were excluded.");
    if (group.duplicates) limitations.push("Duplicate measurement windows were excluded rather than arbitrarily selected.");
    if (sampleSizeStatus === "LIMITED") limitations.push("Sample-size evidence is missing or below the configured minimum.");
    if (!comparableWindows) limitations.push("Observation windows have inconsistent durations and cannot be compared safely.");
    if (!nonOverlappingWindows) limitations.push("Observation windows overlap and cannot be treated as independent time-series points.");
    if (!enough) limitations.push("At least three comparable, unique, positive-baseline observations are required to calculate velocity.");
    const status = enough ? "OBSERVED" as const : "INSUFFICIENT_EVIDENCE" as const;
    if (status === "OBSERVED" && group.territory.toUpperCase() === "GLOBAL" && latestGrowth !== null) {
      globalGrowth.set(group.pocketId + "|" + group.metric, latestGrowth);
    }
    return {
      group,
      status,
      latestGrowth,
      acceleration: enough ? latestGrowth! - previousGrowth! : null,
      persistentGrowth: enough ? latestGrowth! > 0 && previousGrowth! > 0 : null,
      sampleSizeStatus,
      limitations,
      observationCount: values.length,
    };
  });

  return raw.map((item): MarketMomentumResult => {
    const baseline = globalGrowth.get(item.group.pocketId + "|" + item.group.metric);
    const isGlobal = item.group.territory.toUpperCase() === "GLOBAL";
    return {
      pocketId: item.group.pocketId,
      territory: item.group.territory,
      city: item.group.city,
      metric: item.group.metric,
      status: item.status,
      growthRate: item.latestGrowth === null ? null : Number(item.latestGrowth.toFixed(6)),
      acceleration: item.acceleration === null ? null : Number(item.acceleration.toFixed(6)),
      regionalOutperformance: !isGlobal && baseline !== undefined && item.latestGrowth !== null
        ? Number((item.latestGrowth - baseline).toFixed(6))
        : null,
      regionalConcentrationShare: concentrationByGroup.get(observationGroupKey(item.group))?.share ?? null,
      regionalConcentrationIndex: concentrationByGroup.get(observationGroupKey(item.group))?.index ?? null,
      regionalConcentrationScope: concentrationByGroup.get(observationGroupKey(item.group))?.scope ?? null,
      persistentGrowth: item.persistentGrowth,
      observationCount: item.observationCount,
      sources: [...new Set(item.group.observations.map((observation) => observation.source))].sort(),
      observationProvenance: item.group.observations.map((observation) => ({
        source: observation.source,
        ...(observation.sourceRecordId ? { sourceRecordId: observation.sourceRecordId } : {}),
        observedAt: observation.observedAt,
        periodStart: observation.periodStart,
        periodEnd: observation.periodEnd,
        ...(observation.sampleSize !== undefined ? { sampleSize: observation.sampleSize } : {}),
      })),
      sampleSizeStatus: item.sampleSizeStatus,
      limitations: item.limitations,
    };
  }).sort((left, right) =>
    left.territory.localeCompare(right.territory) ||
    (left.city ?? "").localeCompare(right.city ?? "") ||
    left.metric.localeCompare(right.metric)
  );
}

function buildRegionalOpportunities(
  sonicPocketFit: readonly SonicPocketFitResult[],
  marketMomentum: readonly MarketMomentumResult[],
): RegionalOpportunityResult[] {
  const fits = new Map<string, SonicPocketFitResult>();
  for (const fit of sonicPocketFit) {
    if (fit.status === "PROVISIONAL" && fit.alignmentScore !== null) {
      fits.set(fit.pocketId + "|" + fit.territory, fit);
    }
  }
  const opportunities = marketMomentum.flatMap((momentum) => {
    if (momentum.status !== "OBSERVED" || momentum.growthRate === null ||
      momentum.acceleration === null || !momentum.persistentGrowth) return [];
    if (momentum.metric !== "listeners" && momentum.metric !== "streams") return [];
    const fit = fits.get(momentum.pocketId + "|" + momentum.territory);
    if (!fit || fit.alignmentScore === null) return [];
    return [{
      rank: 0,
      pocketId: fit.pocketId,
      pocketName: fit.name,
      territory: momentum.territory,
      city: momentum.city,
      metric: momentum.metric,
      sonicAlignmentScore: fit.alignmentScore,
      growthRate: momentum.growthRate,
      acceleration: momentum.acceleration,
      persistentGrowth: momentum.persistentGrowth,
      observationCount: momentum.observationCount,
      sources: momentum.sources,
    }];
  }).sort((left, right) =>
    right.growthRate - left.growthRate ||
    right.acceleration - left.acceleration ||
    right.sonicAlignmentScore - left.sonicAlignmentScore ||
    left.territory.localeCompare(right.territory)
  );
  return opportunities.map((item, index) => ({ ...item, rank: index + 1 }));
}

function buildCrossBorderOpportunities(
  opportunities: readonly RegionalOpportunityResult[],
): CrossBorderOpportunityResult[] {
  const byPocket = new Map<string, RegionalOpportunityResult[]>();
  for (const item of opportunities) {
    const group = byPocket.get(item.pocketId) ?? [];
    group.push(item);
    byPocket.set(item.pocketId, group);
  }
  return [...byPocket.entries()].flatMap(([pocketId, items]) => {
    const territories = [...new Set(items.map((item) => item.territory))].sort();
    if (territories.length < 2) return [];
    return [{
      pocketId,
      pocketName: items[0]!.pocketName,
      territories,
      status: "PROPOSED" as const,
      basis: [
        "The same curated sonic pocket has matching audio alignment and sustained observed listener/stream growth in multiple territories.",
        ...[...new Set(items.flatMap((item) => item.sources))].map((source) => "Market source: " + source),
      ],
    }];
  });
}

function buildAandRRecommendations(
  sonicPocketFit: readonly SonicPocketFitResult[],
  regionalOpportunities: readonly RegionalOpportunityResult[],
  crossBorderOpportunities: readonly CrossBorderOpportunityResult[],
  marketMomentum: readonly MarketMomentumResult[],
): AandRRecommendation[] {
  const recommendations: AandRRecommendation[] = [];
  const topFits = sonicPocketFit.filter((fit) =>
    fit.status === "PROVISIONAL" && fit.alignmentScore !== null
  ).slice(0, 2);
  for (const fit of topFits) {
    recommendations.push({
      id: "sonic-positioning-" + fit.pocketId,
      category: "SONIC_POSITIONING",
      title: "Evaluate " + fit.name + " positioning",
      recommendation: "Treat this pocket as a provisional sonic-positioning hypothesis. Validate it against the artist catalogue, creative identity and human A&R review before using it as a public genre claim.",
      territory: fit.territory,
      pocketId: fit.pocketId,
      status: "PROPOSED",
      basis: ["Reference-profile comparison", "Sonic alignment " + fit.alignmentScore + "/100", "Profile version " + fit.profileVersion],
    });
  }
  for (const opportunity of regionalOpportunities.slice(0, 3)) {
    recommendations.push({
      id: "regional-test-" + opportunity.pocketId + "-" + opportunity.territory + "-" + opportunity.metric,
      category: "REGIONAL_TEST",
      title: "Validate audience response in " + opportunity.territory,
      recommendation: "Consider a bounded audience-validation test in " + opportunity.territory +
        (opportunity.city ? " / " + opportunity.city : "") +
        ". The supplied " + opportunity.metric + " observations show persistent growth; this supports further testing, not a breakout or spend guarantee.",
      territory: opportunity.territory,
      pocketId: opportunity.pocketId,
      status: "PROPOSED",
      basis: [
        "Sonic alignment " + opportunity.sonicAlignmentScore + "/100",
        "Observed growth " + (opportunity.growthRate * 100).toFixed(1) + "%",
        "Observed acceleration " + (opportunity.acceleration * 100).toFixed(1) + " percentage points",
        ...opportunity.sources.map((source) => "Market source: " + source),
      ],
    });
  }
  for (const opportunity of crossBorderOpportunities) {
    recommendations.push({
      id: "cross-border-" + opportunity.pocketId,
      category: "CROSS_BORDER_RESEARCH",
      title: "Research cross-border adoption",
      recommendation: "Investigate whether the observed pocket can support a cross-border positioning test across " +
        opportunity.territories.join(", ") + ". Confirm audience overlap and local partner fit before campaign commitments.",
      territory: null,
      pocketId: opportunity.pocketId,
      status: "PROPOSED",
      basis: opportunity.basis,
    });
  }
  if (marketMomentum.length === 0 || marketMomentum.every((item) => item.status === "INSUFFICIENT_EVIDENCE")) {
    recommendations.push({
      id: "market-data-collection",
      category: "MARKET_DATA_COLLECTION",
      title: "Establish a regional evidence baseline",
      recommendation: "Do not rank territories by demand yet. Supply at least three comparable, non-overlapping, sample-qualified observation windows from traceable sources before describing regional momentum or allocating territory-specific promotional spend.",
      territory: null,
      pocketId: null,
      status: "PROPOSED",
      basis: ["Regional market telemetry is absent or insufficient."],
    });
  }
  return recommendations;
}

export function buildPredictiveTrendResult(input: PredictiveTrendInput): PredictiveTrendResult {
  const regionalProfileCoverage = input.regionalProfiles.map((profile) => ({
    pocketId: profile.id,
    name: profile.name,
    territory: profile.territory,
    genreLane: profile.genreLane,
    profileVersion: profile.version,
    status: isValidProfile(profile) ? "CURATED" : "DRAFT",
  }));
  const sonicPocketFit = evaluateSonicPocketFit(input.audioFeatures, input.regionalProfiles);
  const marketMomentum = calculateRegionalMarketMomentum(input.marketObservations, {
    asOf: input.generatedAt,
  });
  const regionalOpportunities = buildRegionalOpportunities(sonicPocketFit, marketMomentum);
  const crossBorderOpportunities = buildCrossBorderOpportunities(regionalOpportunities);
  const aAndRRecommendations = buildAandRRecommendations(
    sonicPocketFit, regionalOpportunities, crossBorderOpportunities, marketMomentum
  );
  const evidenceLimitations: string[] = [];

  if (regionalProfileCoverage.length === 0) {
    evidenceLimitations.push("No regional reference profiles were supplied.");
  } else if (sonicPocketFit.length === 0) {
    evidenceLimitations.push("Regional reference lanes are present, but none has approved curated feature centroids and provenance for scoring.");
  }
  if (marketMomentum.length === 0) evidenceLimitations.push("No regional market telemetry was supplied.");
  if (marketMomentum.some((item) => item.status === "INSUFFICIENT_EVIDENCE")) {
    evidenceLimitations.push("Some market groups lack enough comparable observations to establish velocity.");
  }
  if (marketMomentum.some((item) => item.sampleSizeStatus === "LIMITED")) {
    evidenceLimitations.push("Some market observations have missing or insufficient sample-size evidence.");
  }
  evidenceLimitations.push("No validated breakout forecasting model is configured.");

  return {
    schemaVersion: "1.0",
    generatedAt: input.generatedAt,
    regionalProfileCoverage,
    sonicPocketFit,
    marketMomentum,
    regionalOpportunities,
    crossBorderOpportunities,
    aAndRRecommendations,
    breakoutForecastStatus: "UNSCORED",
    breakoutForecasts: [],
    evidenceLimitations,
  };
}
