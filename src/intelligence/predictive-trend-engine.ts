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

export interface RegionalPocketProfile {
  id: string;
  name: string;
  territory: string;
  genreLane: string;
  version: string;
  status: "CURATED" | "DRAFT";
  curatedAt: string;
  provenance: readonly string[];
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
  | "skip_rate";

const MARKET_METRICS: readonly MarketMetric[] = [
  "streams", "listeners", "saves", "playlist_adds", "shazam",
  "creator_uses", "completion_rate", "skip_rate",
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
  persistentGrowth: boolean | null;
  observationCount: number;
  sources: string[];
  sampleSizeStatus: "ADEQUATE" | "LIMITED";
  limitations: string[];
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
  sonicPocketFit: SonicPocketFitResult[];
  marketMomentum: MarketMomentumResult[];
  breakoutForecastStatus: "UNSCORED";
  breakoutForecasts: [];
  evidenceLimitations: string[];
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function isValidProfile(profile: RegionalPocketProfile): boolean {
  if (profile.status !== "CURATED") return false;
  if (!profile.id.trim() || !profile.name.trim() || !profile.territory.trim() || !profile.genreLane.trim()) return false;
  if (!profile.version.trim() || !Number.isFinite(Date.parse(profile.curatedAt))) return false;
  if (!Array.isArray(profile.provenance) || profile.provenance.length === 0 ||
    profile.provenance.some((source) => typeof source !== "string" || !source.trim())) return false;
  const anchors = Object.entries(profile.features);
  return anchors.length > 0 && anchors.every(([name, anchor]) =>
    (SONIC_FEATURE_NAMES as readonly string[]).includes(name) &&
    anchor !== undefined &&
    finite(anchor.center) &&
    finite(anchor.tolerance) && anchor.tolerance > 0 &&
    finite(anchor.weight) && anchor.weight > 0
  );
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

type TelemetryRow = Record<string, unknown>;

function csvRows(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const character = source[index]!;
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && source[index + 1] === "\n") index++;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new TypeError("CSV contains an unterminated quoted field.");
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
  }
  return rows;
}

function rowValue(row: TelemetryRow, ...keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") return row[key];
  }
  return undefined;
}

function numericValue(value: unknown): number {
  if (finite(value)) return value;
  if (typeof value === "string" && value.trim()) return Number(value.trim());
  return Number.NaN;
}

function normalizeTelemetryRow(row: TelemetryRow): MarketObservation {
  const city = rowValue(row, "city");
  const sourceRecordId = rowValue(row, "sourceRecordId", "source_record_id");
  const sampleSize = rowValue(row, "sampleSize", "sample_size");
  return {
    pocketId: String(rowValue(row, "pocketId", "pocket_id") ?? ""),
    territory: String(rowValue(row, "territory", "region", "country") ?? ""),
    ...(city === undefined ? {} : { city: String(city) }),
    metric: String(rowValue(row, "metric") ?? "") as MarketMetric,
    value: numericValue(rowValue(row, "value", "metric_value")),
    periodStart: String(rowValue(row, "periodStart", "period_start") ?? ""),
    periodEnd: String(rowValue(row, "periodEnd", "period_end") ?? ""),
    source: String(rowValue(row, "source", "provider") ?? ""),
    ...(sourceRecordId === undefined ? {} : { sourceRecordId: String(sourceRecordId) }),
    observedAt: String(rowValue(row, "observedAt", "observed_at") ?? ""),
    ...(sampleSize === undefined ? {} : { sampleSize: numericValue(sampleSize) }),
  };
}

/** Parse user-supplied JSON or CSV without promoting malformed rows to evidence. */
export function parseMarketObservations(
  input: string | readonly TelemetryRow[] | { observations: readonly TelemetryRow[] },
): MarketObservation[] {
  if (typeof input !== "string") {
    if (Array.isArray(input)) return input.map((row) => normalizeTelemetryRow(row));
    if (input && "observations" in input && Array.isArray(input.observations)) {
      return input.observations.map((row) => normalizeTelemetryRow(row));
    }
    throw new TypeError("Telemetry must be a JSON array, an observations envelope, or CSV text.");
  }

  const source = input.trim();
  if (!source) throw new TypeError("Telemetry input is empty.");
  if (source.startsWith("[") || source.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(source);
    } catch {
      throw new TypeError("Telemetry input is not valid JSON.");
    }
    const normalizeRows = (rows: unknown[]): MarketObservation[] => rows.map((row) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        throw new TypeError("Each JSON telemetry observation must be an object.");
      }
      return normalizeTelemetryRow(row as TelemetryRow);
    });
    if (Array.isArray(parsed)) return normalizeRows(parsed);
    if (parsed && typeof parsed === "object" &&
      Array.isArray((parsed as { observations?: unknown }).observations)) {
      return normalizeRows((parsed as { observations: unknown[] }).observations);
    }
    throw new TypeError("JSON telemetry must be an array or contain an observations array.");
  }

  const rows = csvRows(source);
  const headers = rows.shift()?.map((header) => header.trim()) ?? [];
  const normalizedHeaders = headers.map((header) => header.toLowerCase());
  const required = ["pocket_id", "territory", "metric", "value", "period_start", "period_end", "source", "observed_at"];
  const missing = required.filter((name) => !normalizedHeaders.includes(name) &&
    !normalizedHeaders.includes(name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())));
  if (headers.length < 2 || missing.length) {
    throw new TypeError("CSV header is missing required telemetry columns: " + missing.join(", "));
  }
  return rows.map((values) => {
    const row: TelemetryRow = {};
    headers.forEach((header, index) => { row[header] = values[index] ?? ""; });
    return normalizeTelemetryRow(row);
  });
}


export interface MarketTelemetryParseResult {
  observations: MarketObservation[];
  rejectedRows: number;
  errors: string[];
}

const MARKET_METRICS = new Set<MarketMetric>([
  "streams", "listeners", "saves", "playlist_adds", "shazam",
  "creator_uses", "completion_rate", "skip_rate",
]);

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
    metric: metric ?? "listeners",
    value: number("value") ?? Number.NaN,
    periodStart: text("periodStart", "period_start") ?? "",
    periodEnd: text("periodEnd", "period_end") ?? "",
    source: text("source") ?? "user_supplied_telemetry",
    sourceRecordId: text("sourceRecordId", "source_record_id"),
    observedAt: text("observedAt", "observed_at") ?? text("periodEnd", "period_end") ?? "",
    sampleSize: number("sampleSize") ?? number("sample_size"),
  };
  return MARKET_METRICS.has(observation.metric) && validObservation(observation)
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
      errors.push("The supplied JSON telemetry could not be parsed.");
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
      if (!headers.length) errors.push("CSV telemetry is missing its header row.");
      else records = rows.filter((values) => values.some((value) => value.trim() !== ""))
        .map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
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

interface ObservationGroup {
  pocketId: string;
  territory: string;
  city: string | null;
  metric: MarketMetric;
  observations: MarketObservation[];
  invalidCount: number;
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
  options: { minimumObservations?: number; minimumSampleSize?: number } = {},
): MarketMomentumResult[] {
  const minimumObservations = Math.max(3, Math.floor(options.minimumObservations ?? 3));
  const minimumSampleSize = Math.max(1, options.minimumSampleSize ?? 1);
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
      };
      groups.set(key, group);
    }
    if (validObservation(observation)) group.observations.push(observation);
    else group.invalidCount += 1;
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
      persistentGrowth: item.persistentGrowth,
      observationCount: item.observationCount,
      sources: [...new Set(item.group.observations.map((observation) => observation.source))].sort(),
      sampleSizeStatus: item.sampleSizeStatus,
      limitations: item.limitations,
    };
  }).sort((left, right) =>
    left.territory.localeCompare(right.territory) ||
    (left.city ?? "").localeCompare(right.city ?? "") ||
    left.metric.localeCompare(right.metric)
  );
}

export function buildPredictiveTrendResult(input: PredictiveTrendInput): PredictiveTrendResult {
  const sonicPocketFit = evaluateSonicPocketFit(input.audioFeatures, input.regionalProfiles);
  const marketMomentum = calculateRegionalMarketMomentum(input.marketObservations);
  const evidenceLimitations: string[] = [];

  if (sonicPocketFit.length === 0) evidenceLimitations.push("No curated regional reference profiles were supplied.");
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
    sonicPocketFit,
    marketMomentum,
    breakoutForecastStatus: "UNSCORED",
    breakoutForecasts: [],
    evidenceLimitations,
  };
}
