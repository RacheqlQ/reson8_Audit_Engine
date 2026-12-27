import {
  MetadataEngine,
  type MetadataEngineInput,
  type TrackIdentity,
} from "./MetadataEngine.js";

export type ReconciliationStatus = "reconciled" | "conflict" | "partial";

export interface MetadataConflict {
  field: "title" | "artist" | "album" | "isrc" | "upc" | "label" | "releaseDate";
  values: readonly string[];
  /** Original field claims in caller-supplied provider order. */
  sources?: readonly { provider: string; value: string }[];
}

export type MetadataEvidenceStatus = "verified" | "partial" | "unresolved";

/**
 * A global verified status is reserved for complete field-level corroboration.
 * Recording identity can be matched while release-edition fields or identifiers
 * remain single-source, absent or conflicting; those cases are partial.
 */
export function metadataEvidenceStatus(reconciliation: MetadataReconciliation): MetadataEvidenceStatus {
  const requiredFields = ["title", "artist", "album", "isrc", "upc", "label", "releaseDate"];
  const fullyReconciled = requiredFields.every(field => reconciliation.reconciledFields.includes(field)) &&
    reconciliation.conflicts.length === 0 && reconciliation.releaseContextDifferences.length === 0;
  if (fullyReconciled) return "verified";
  const identity = reconciliation.identity;
  return identity.artist || identity.title || identity.album || identity.isrc || identity.label || identity.releaseDate
    ? "partial" : "unresolved";
}

export interface MetadataReconciliation {
  status: ReconciliationStatus;
  identity: TrackIdentity;
  /** All matching provider fields, retained for compatibility. */
  reconciledFields: readonly string[];
  /** Recording-level fields independently corroborated by providers. */
  reconciledRecordingFields: readonly ("title" | "artist" | "isrc")[];
  /** Release-edition fields independently corroborated by providers. */
  releaseContextFields: readonly ("album" | "upc" | "label" | "releaseDate")[];
  /** Recording-level identity disagreements. */
  conflicts: readonly MetadataConflict[];
  /** Release-edition differences that do not imply different recordings. */
  releaseContextDifferences: readonly MetadataConflict[];
}

const PROVIDERS = ["spotify", "musicbrainz", "tidal", "apple_music", "deezer", "youtube_music", "audiomack", "audd", "id3"] as const;
const FIELDS = [
  "title",
  "artist",
  "album",
  "isrc",
  "upc",
  "label",
  "releaseDate",
] as const;

export type MetadataFieldStatus = "conflict" | "source_difference" | "reconciled" | "single_source" | "unavailable";

/** Field-level verification status; release-context differences are not recording-identity conflicts. */
export function metadataFieldStatuses(reconciliation: MetadataReconciliation): Record<(typeof FIELDS)[number], MetadataFieldStatus> {
  const recordingConflicts = new Set(reconciliation.conflicts.map(item => item.field));
  const releaseDifferences = new Set(reconciliation.releaseContextDifferences.map(item => item.field));
  const statuses = Object.fromEntries(FIELDS.map(field => {
    const matched = reconciliation.reconciledFields.includes(field);
    const source = reconciliation.identity.fieldProvenance[field];
    const releaseDateAppleIsCanonical = field === "releaseDate"
      && reconciliation.releaseContextDifferences.some(difference =>
        difference.field === "releaseDate" &&
        difference.sources?.some(claim => claim.provider === "apple_music" && claim.value === reconciliation.identity.releaseDate));
    return [field, recordingConflicts.has(field) ? "conflict"
      : releaseDateAppleIsCanonical ? "single_source"
      : releaseDifferences.has(field) ? "source_difference"
      : matched ? "reconciled"
      : source ? "single_source"
      : "unavailable"];
  }));
  return statuses as Record<(typeof FIELDS)[number], MetadataFieldStatus>;
}
const RECORDING_FIELDS = new Set<string>(["title", "artist", "isrc"]);
const RELEASE_CONTEXT_FIELDS = new Set<string>(["album", "upc", "label", "releaseDate"]);

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || null;
}

function normalizeForComparison(
  field: (typeof FIELDS)[number],
  value: unknown,
): string | null {
  const normalized = clean(value);
  if (!normalized) return null;

  const canonical = normalized.normalize("NFKC")
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  if (field === "isrc") {
    const isrc = canonical.replace(/[\s-]/g, "").toUpperCase();
    return /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(isrc) ? isrc : null;
  }

  return canonical.toLowerCase();
}

function providerMetadata(
  input: MetadataEngineInput,
  provider: (typeof PROVIDERS)[number],
): Record<string, unknown> | null {
  const value = input[provider];
  if (!value) return null;
  if (provider === "audd" && "matched" in value && value.matched === false) return null;
  if (provider === "audd" && "result" in value && value.result) {
    return value.result as Record<string, unknown>;
  }
  return value as Record<string, unknown>;
}

export function reconcileMetadata(
  input: MetadataEngineInput,
): MetadataReconciliation {
  const identity = MetadataEngine.normalize(input);
  const reconciledFields: string[] = [];
  const reconciledRecordingFields: Array<"title" | "artist" | "isrc"> = [];
  const releaseContextFields: Array<"album" | "upc" | "label" | "releaseDate"> = [];
  const conflicts: MetadataConflict[] = [];
  const releaseContextDifferences: MetadataConflict[] = [];

  // The canonical identity still uses MetadataEngine provider precedence.
  // Discrepancy presentation follows input order so source values remain stable
  // and traceable to the provider response order supplied by the caller.
  const providerOrder = Object.keys(input)
    .filter((provider): provider is (typeof PROVIDERS)[number] =>
      (PROVIDERS as readonly string[]).includes(provider),
    );

  for (const field of FIELDS) {
    const fieldProviders = field === "releaseDate" ? providerOrder : PROVIDERS;
    const claims = fieldProviders
      .map((provider) => ({
        provider,
        value: normalizeForComparison(
          field,
          providerMetadata(input, provider)?.[field],
        ),
      }))
      .filter((claim): claim is { provider: typeof PROVIDERS[number]; value: string } =>
        Boolean(claim.value),
      );

    const uniqueValues = [...new Set(claims.map((claim) => claim.value))];

    if (uniqueValues.length >= 2) {
      const sourceClaims = claims.map((claim) => ({
        provider: claim.provider,
        value: clean(providerMetadata(input, claim.provider)?.[field]) ?? claim.value,
      }));
      const difference: MetadataConflict = {
        field,
        values: sourceClaims
          .filter((claim, index) => sourceClaims.findIndex((other) => other.value === claim.value) === index)
          .map((claim) => claim.value),
        ...(RELEASE_CONTEXT_FIELDS.has(field) ? { sources: sourceClaims } : {}),
      };
      if (RELEASE_CONTEXT_FIELDS.has(field)) releaseContextDifferences.push(difference);
      else conflicts.push(difference);
      continue;
    }

    if (claims.length >= 2) {
      reconciledFields.push(field);
      if (RECORDING_FIELDS.has(field)) reconciledRecordingFields.push(field as "title" | "artist" | "isrc");
      if (RELEASE_CONTEXT_FIELDS.has(field)) releaseContextFields.push(field as "album" | "upc" | "label" | "releaseDate");
    }
  }

  const status: ReconciliationStatus =
    conflicts.length > 0
      ? "conflict"
      : reconciledFields.length > 0
        ? "reconciled"
        : "partial";

  return Object.freeze({
    status,
    identity,
    reconciledFields: Object.freeze(reconciledFields),
    reconciledRecordingFields: Object.freeze(reconciledRecordingFields),
    releaseContextFields: Object.freeze(releaseContextFields),
    conflicts: Object.freeze(conflicts.map((conflict) => Object.freeze({
      ...conflict,
      values: Object.freeze([...conflict.values]),
      ...(conflict.sources ? { sources: Object.freeze(conflict.sources.map(source => Object.freeze({ ...source }))) } : {}),
    }))),
    releaseContextDifferences: Object.freeze(releaseContextDifferences.map((difference) => Object.freeze({
      ...difference,
      values: Object.freeze([...difference.values]),
      ...(difference.sources ? { sources: Object.freeze(difference.sources.map(source => Object.freeze({ ...source }))) } : {}),
    }))),
  });
}
