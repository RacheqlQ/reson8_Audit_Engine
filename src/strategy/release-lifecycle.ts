export type ReleaseLifecycle = "PRE_RELEASE" | "POST_RELEASE";
export type IdentityConfidence = "NOT_APPLICABLE" | "MATCHED" | "UNVERIFIED";
export type MarketingLifecycleContext = {
  lifecycle: ReleaseLifecycle;
  identityConfidence: IdentityConfidence;
  dspLinkSupplied: boolean;
  matchedProviders: string[];
  nextGate: string;
  releaseDateDetermined: boolean;
};

type UnknownRecord = Record<string, unknown>;
const record = (value: unknown): UnknownRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const hasHttpUrl = (value: unknown): boolean =>
  typeof value === "string"
    ? /^https?:\/\//i.test(value.trim())
    : Array.isArray(value) && value.some(item => typeof item === "string" && /^https?:\/\//i.test(item.trim()));

function hasTraceableCataloguePresence(sources: UnknownRecord[], identity: UnknownRecord): boolean {
  const artist = text(identity.artist) ?? text(identity.canonicalArtist);
  const title = text(identity.title) ?? text(identity.canonicalTitle);
  if (!artist || !title) return false;
  const expectedHosts: Record<string, string[]> = {
    spotify: ["open.spotify.com", "spotify.com"],
    applemusic: ["music.apple.com"],
    tidal: ["tidal.com"],
    deezer: ["deezer.com"],
    amazonmusic: ["amazon.com", "amazon.co.uk", "amazon.de", "amazon.co.jp"],
    youtubemusic: ["music.youtube.com", "youtube.com"],
    musicbrainz: ["musicbrainz.org"],
    discogs: ["discogs.com"],
  };
  return sources.some(source => {
    const provider = (text(source.platform) ?? text(source.provider) ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const catalogId = text(source.catalogId) ?? text(source.catalog_id);
    const canonicalUrl = text(source.canonicalUrl) ?? text(source.sourceUrl) ?? text(source.url);
    const status = String(source.status ?? source.evidenceClass ?? "").toLowerCase();
    if (!canonicalUrl || !["recognized", "matched", "cross_checked"].includes(status)) return false;
    // Parse the HTTPS authority without depending on runtime URL globals in
    // test/worker sandboxes. Reject credentials, malformed authorities and
    // provider/domain mismatches before treating the record as release evidence.
    const match = canonicalUrl.match(/^https:\/\/([^/?#]+)(?:[/?#]|$)/i);
    if (!match || match[1].includes("@")) return false;
    const hostname = match[1].replace(/:\d+$/, "").toLowerCase();
    const providerHostMatches=(expectedHosts[provider] ?? []).some(host =>
      hostname === host || hostname.endsWith("." + host));
    const trackPath=/\/(?:track|song|recording)\/[^/?#]+/i.test(canonicalUrl);
    return providerHostMatches && Boolean(catalogId || trackPath);
  });
}
/** A recognized Apple Music catalogue record establishes the canonical
 * release date when its calendar date and catalogue reference are valid.
 * Other DSP date differences remain attributed platform context; explicit
 * hard reconciliation conflicts still prevent determination.
 */
export function isReleaseDateIndependentlyReconciled(evidenceValue: unknown): boolean {
  const evidence = record(evidenceValue);
  const sourceRecords = [
    ...(Array.isArray(evidence.metadataSources) ? evidence.metadataSources : []),
    ...(Array.isArray(evidence.catalogSources) ? evidence.catalogSources : []),
  ].map(record);
  const normalizeProvider = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const sourceDate = (item: UnknownRecord) =>
    (text(item.releaseDate) ?? text(record(item.fields).releaseDate) ?? text(record(item.metadata).releaseDate)
      ?? text(record(item.catalogMetadata).releaseDate) ?? "").slice(0, 10);
  const validDate = (value: string) => {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return false;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
  };
  // Apple Music is the designated canonical source for the release date.
  // A different DSP date is retained as platform context, not treated as a
  // conflicting canonical release date.
  const appleRecord = sourceRecords.find(item => {
    const provider = normalizeProvider(item.provider ?? item.platform ?? item.source);
    const status = String(item.status ?? item.evidenceStatus ?? item.evidence_status ?? item.evidenceClass ?? "").toLowerCase();
    const catalogReference = String(item.catalogId ?? item.catalog_id ?? item.id ?? item.canonicalUrl ?? item.canonical_url ?? "").trim();
    return provider === "applemusic" && validDate(sourceDate(item)) && Boolean(catalogReference)
      && ["recognized", "matched", "reconciled", "confirmed", "verified"].includes(status);
  });
  const date = appleRecord ? sourceDate(appleRecord)
    : text(evidence.releaseDate) ?? text(record(evidence.identity).releaseDate) ?? "";
  if (!validDate(date)) return false;

  const reconciliation = record(evidence.reconciliation);
  const fieldEvidence = record(reconciliation.fieldEvidence ?? evidence.fieldEvidence);
  const releaseDateEvidence = record(fieldEvidence.releaseDate);
  const conflictRows = (Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : []).map(record);
  const hasDateConflict = conflictRows.some(item =>
    String(item.field ?? "").replace(/[^a-z]/gi, "").toLowerCase() === "releasedate");
  const releaseDateStatuses = [releaseDateEvidence.verificationStatus, releaseDateEvidence.conflictStatus]
    .map(value => String(value ?? "").toLowerCase());
  if (hasDateConflict || releaseDateStatuses.some(status => ["conflict", "conflicted"].includes(status))) return false;
  if (appleRecord) return true;

  const sourceDates = sourceRecords.map(sourceDate).filter(validDate);
  const distinctSourceDates = [...new Set(sourceDates)];
  const sourceDateConflict = distinctSourceDates.length > 1
    || (distinctSourceDates.length === 1 && distinctSourceDates[0] !== date);
  if (sourceDateConflict || releaseDateStatuses.includes("source_difference")) return false;

  const agreeingProviders = new Set(sourceRecords.flatMap(item => {
    const provider = normalizeProvider(item.provider ?? item.platform ?? item.source);
    const status = String(item.status ?? item.evidenceStatus ?? item.evidence_status ?? item.evidenceClass ?? "").toLowerCase();
    const catalogReference = String(item.catalogId ?? item.catalog_id ?? item.id ?? item.canonicalUrl ?? item.canonical_url ?? "").trim();
    return provider && catalogReference && sourceDate(item) === date
      && ["recognized", "matched", "reconciled", "confirmed", "verified"].includes(status)
      ? [provider] : [];
  }));
  return agreeingProviders.size >= 2;
}

export function resolveMarketingLifecycle(input: {
  evidence?: UnknownRecord | null;
  executionMode?: "master" | "combined" | "dsp_link";
  generatedAt?: string;
}): MarketingLifecycleContext {
  const evidence = record(input.evidence);
  const suppliedLinks = [
    evidence.dspLink,
    evidence.dspUrl,
    evidence.dspLinks,
    evidence.catalogUrl,
    evidence.catalogUrls,
  ].some(hasHttpUrl);
  const sourceCombination = text(evidence.sourceCombination);
  const intakeConfirmsDspLink = sourceCombination === "master_and_dsp" || sourceCombination === "dsp_only";
  const executionConfirmsDspLink = input.executionMode === "combined" || input.executionMode === "dsp_link";
  // Keep submitted-link provenance separate from the lifecycle decision.
  // A source-reconciled historical release date or a traceable catalogue record
  // tied to reconciled artist/title identity is independent post-release evidence.
  const dspLinkSupplied = suppliedLinks || intakeConfirmsDspLink || executionConfirmsDspLink;

  const catalogSources = Array.isArray(evidence.catalogSources)
    ? evidence.catalogSources.map(record)
    : [];
  const matchedProviders = catalogSources
    .filter(source => ["recognized", "matched", "cross_checked"].includes(String(source.status ?? "").toLowerCase()))
    .map(source => text(source.platform) ?? text(source.provider) ?? "DSP")
    .filter((value): value is string => Boolean(value));
  const reconciliation = record(evidence.reconciliation);
  const reconciledIdentity = { ...evidence, ...record(reconciliation.identity) };
  const reconciledFields = Array.isArray(reconciliation.reconciledFields)
    ? reconciliation.reconciledFields
    : [];
  const identityFieldsReconciled = reconciledFields.includes("artist") && reconciledFields.includes("title");
  const traceableCataloguePresence = identityFieldsReconciled
    && hasTraceableCataloguePresence(catalogSources, reconciledIdentity);
  const releaseDateSources = [
    ...(Array.isArray(evidence.metadataSources) ? evidence.metadataSources : []),
    ...(Array.isArray(evidence.catalogSources) ? evidence.catalogSources : []),
  ].map(record);
  const canonicalAppleReleaseRecord = releaseDateSources.find(source => {
    const provider = (text(source.provider) ?? text(source.platform) ?? text(source.source) ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const status = String(source.status ?? source.evidenceStatus ?? source.evidence_status ?? source.evidenceClass ?? "").toLowerCase();
    const catalogReference = text(source.catalogId) ?? text(source.catalog_id) ?? text(source.id)
      ?? text(source.canonicalUrl) ?? text(source.canonical_url);
    const date = text(source.releaseDate) ?? text(record(source.fields).releaseDate)
      ?? text(record(source.metadata).releaseDate) ?? text(record(source.catalogMetadata).releaseDate);
    return provider === "applemusic" && Boolean(catalogReference) && Boolean(date)
      && /^\\d{4}-\\d{2}-\\d{2}$/.test(date)
      && ["recognized", "matched", "reconciled", "confirmed", "verified"].includes(status);
  });
  const canonicalAppleDate = canonicalAppleReleaseRecord
    ? text(canonicalAppleReleaseRecord.releaseDate) ?? text(record(canonicalAppleReleaseRecord.fields).releaseDate)
      ?? text(record(canonicalAppleReleaseRecord.metadata).releaseDate) ?? text(record(canonicalAppleReleaseRecord.catalogMetadata).releaseDate)
    : null;
  // Use the same canonical Apple Music date that the independent reconciliation
  // function uses, even when the top-level projection omitted releaseDate.
  const releaseDate = canonicalAppleDate ?? text(evidence.releaseDate);

  // Validate ISO calendar dates before using them as lifecycle evidence.
  const isoCalendarDate = releaseDate?.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  const isoCalendarDateValid = !isoCalendarDate || (() => {
    const year = Number(isoCalendarDate[1]);
    const month = Number(isoCalendarDate[2]);
    const day = Number(isoCalendarDate[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year
      && parsed.getUTCMonth() === month - 1
      && parsed.getUTCDate() === day;
  })();
  const releaseDateMs = releaseDate && isoCalendarDateValid
    ? Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ? releaseDate + "T00:00:00.000Z" : releaseDate)
    : NaN;
  const reportDateMs = Date.parse(input.generatedAt ?? new Date().toISOString());
  const releaseDateDetermined = isReleaseDateIndependentlyReconciled(evidence);
  const historicalReleaseDateReconciled = Boolean(
    releaseDateDetermined
    && Number.isFinite(releaseDateMs)
    && Number.isFinite(reportDateMs)
    && releaseDateMs < reportDateMs
  );
  const isrcMatched = Boolean(text(evidence.isrc))
    && reconciledFields.includes("isrc")
    && traceableCataloguePresence;
  const postRelease = dspLinkSupplied || historicalReleaseDateReconciled || traceableCataloguePresence;

  if (!postRelease) {
    return {
      lifecycle: "PRE_RELEASE",
      identityConfidence: "NOT_APPLICABLE",
      dspLinkSupplied: false,
      matchedProviders: [],
      nextGate: "Prepare a pre-release campaign; confirm the recording identity, distributor delivery, rights and release date before scheduling. A historical date or unlinked catalogue fragment without independent reconciliation is not sufficient proof of release.",
      releaseDateDetermined,
    };
  }

  let nextGate: string;
  if (isrcMatched) {
    nextGate = "Use matched provider and ISRC evidence to guide post-release growth; verify each additional release field independently.";
  } else if (historicalReleaseDateReconciled && !dspLinkSupplied) {
    nextGate = "A source-attributed historical release date is available; use the post-release strategy branch while confirming live DSP availability and the exact recording version.";
  } else if (traceableCataloguePresence && !dspLinkSupplied && !historicalReleaseDateReconciled) {
    nextGate = "A recognized, source-linked catalogue record is available for the reconciled artist and title; use the post-release strategy branch while confirming the exact uploaded recording version and platform availability.";
  } else {
    nextGate = "A DSP link was supplied, so use the post-release strategy branch; verify the exact ISRC, artist, title and release-version mapping before making catalogue-specific claims. Retain platform-specific release and availability dates; normal DSP delivery or ingestion differences do not imply a different recording.";
  }

  return {
    lifecycle: "POST_RELEASE",
    identityConfidence: isrcMatched ? "MATCHED" : "UNVERIFIED",
    dspLinkSupplied,
    matchedProviders,
    nextGate,
    releaseDateDetermined,
  };
}
