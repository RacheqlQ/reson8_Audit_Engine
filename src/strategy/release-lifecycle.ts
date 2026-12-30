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

export function isTrackSpecificCatalogueReference(value: unknown, providerValue: unknown): boolean {
  if (typeof value !== "string") return false;
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const provider = String(providerValue ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const hosts: Record<string, string[]> = {
    spotify: ["open.spotify.com"], applemusic: ["music.apple.com"], tidal: ["tidal.com"],
    deezer: ["deezer.com"], amazonmusic: ["music.amazon.com", "amazon.com"],
    youtubemusic: ["music.youtube.com", "youtube.com"], musicbrainz: ["musicbrainz.org"],
    discogs: ["discogs.com"],
  };
  if (!(hosts[provider] ?? []).some(host => url.hostname === host || url.hostname.endsWith("." + host))) return false;
  return /\/(?:track|song|recording)\/[^/?#]+/i.test(url.pathname)
    || ["i", "track_id", "trackId", "v"].some(key => Boolean(url.searchParams.get(key)));
}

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
    const status = String(source.status ?? source.evidenceClass ?? source.evidenceStatus ?? source.evidence_status ?? "").toLowerCase();
    const sourceArtist = text(source.artist) ?? text(source.canonicalArtist);
    const sourceTitle = text(source.title) ?? text(source.trackTitle) ?? text(source.canonicalTitle);
    const normalizeIdentity = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    // If the provider adapter returned artist/title, require an exact normalized
    // match. Some recognized catalogue adapters expose only a track ID + canonical
    // URL; those remain usable only alongside reconciled artist/title identity here.
    const sourceIdentityPresent = Boolean(sourceArtist || sourceTitle);
    if (!canonicalUrl
      || (sourceIdentityPresent && (!sourceArtist || !sourceTitle
        || normalizeIdentity(sourceArtist) !== normalizeIdentity(artist)
        || normalizeIdentity(sourceTitle) !== normalizeIdentity(title)))
      || !["recognized", "matched", "cross_checked", "reconciled", "confirmed", "verified"].includes(status)) return false;
    const match = canonicalUrl.match(/^https:\/\/([^/?#]+)(?:[/?#]|$)/i);
    if (!match || match[1].includes("@")) return false;
    const hostname = match[1].replace(/:\d+$/, "").toLowerCase();
    const providerHostMatches = (expectedHosts[provider] ?? []).some(host =>
      hostname === host || hostname.endsWith("." + host));
    const trackPath = /\/(?:track|song|recording)\/[^/?#]+/i.test(canonicalUrl);
    const trackQuery = /[?&](?:i|track_id|trackId|v)=[^&#]+/i.test(canonicalUrl);
    // When the adapter omits artist/title, the URL itself must point to a
    // recording, not merely an album/collection page with a catalogue ID.
    const sourceReferenceIsTrackSpecific = sourceIdentityPresent || trackPath || trackQuery;
    return providerHostMatches && sourceReferenceIsTrackSpecific && Boolean(catalogId || trackPath || trackQuery);
  });
}

/** Return provider records with the raw catalogue snapshot joined only to
 * a recognized source row for the same provider + catalogue ID. This keeps
 * raw metadata from becoming independent evidence unless its source link is
 * also present in the audit evidence ledger.
 */
export function getCatalogueEvidenceSources(evidenceValue: unknown): Record<string, unknown>[] {
  const evidence = record(evidenceValue);
  const sources = [
    ...(Array.isArray(evidence.metadataSources) ? evidence.metadataSources : []),
    ...(Array.isArray(evidence.catalogSources) ? evidence.catalogSources : []),
  ].map(record);
  const metadata = record(evidence.catalogMetadata);
  const rawMetadata = record(metadata.raw);
  const metadataFields = {
    ...record(record(rawMetadata.data).attributes),
    ...rawMetadata,
    ...record(record(metadata.data).attributes),
    ...record(metadata.fields),
    ...metadata,
  };
  const normalizeProvider = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const idText = (value: unknown): string | null =>
    typeof value === "number" && Number.isFinite(value) ? String(value) : text(value);
  const provider = text(evidence.catalogPlatform) ?? text(metadata.platform) ?? text(metadata.provider)
    ?? text(rawMetadata.platform) ?? text(rawMetadata.provider);
  const providerKey = normalizeProvider(provider);
  const ids = [
    idText(metadataFields.catalogId),
    idText(metadataFields.trackId),
    idText(metadataFields.recordingId),
    idText(rawMetadata.catalogId),
    idText(rawMetadata.trackId),
    idText(rawMetadata.recordingId),
    idText(evidence.catalogId),
  ].filter((value): value is string => Boolean(value));
  const acceptedStatuses = ["recognized", "matched", "cross_checked", "reconciled", "confirmed", "verified"];
  if (providerKey && ids.length && Object.keys(metadataFields).length) {
    const matchingIndex = sources.findIndex(source => {
      const sourceProvider = normalizeProvider(source.platform ?? source.provider ?? source.source);
      const sourceId = idText(source.catalogId ?? source.catalog_id ?? source.id);
      const status = String(source.status ?? source.evidenceStatus ?? source.evidence_status ?? source.evidenceClass ?? "").toLowerCase();
      return sourceProvider === providerKey && Boolean(sourceId && ids.includes(sourceId))
        && acceptedStatuses.includes(status);
    });
    if (matchingIndex >= 0) {
      const matched = sources[matchingIndex];
      sources[matchingIndex] = {
        ...metadataFields,
        ...matched,
        platform: text(matched.platform) ?? provider,
        provider: text(matched.provider) ?? provider,
        catalogId: idText(matched.catalogId ?? matched.catalog_id ?? matched.id) ?? ids[0],
        canonicalUrl: text(matched.canonicalUrl) ?? text(matched.sourceUrl) ?? text(matched.url)
          ?? text(metadataFields.canonicalUrl) ?? text(metadataFields.sourceUrl),
        sourceUrl: text(matched.sourceUrl) ?? text(matched.canonicalUrl) ?? text(metadataFields.sourceUrl),
        artist: text(matched.artist) ?? text(metadataFields.artist) ?? text(metadataFields.artistName) ?? text(metadataFields.canonicalArtist),
        title: text(matched.title) ?? text(metadataFields.title) ?? text(metadataFields.trackTitle)
          ?? text(metadataFields.trackName) ?? text(metadataFields.canonicalTitle),
        releaseDate: text(matched.releaseDate) ?? text(metadataFields.releaseDate) ?? text(metadataFields.release_date),
        status: text(matched.status) ?? text(matched.evidenceStatus) ?? "recognized",
        evidenceStatus: text(matched.evidenceStatus) ?? text(matched.status) ?? "recognized",
      };
    }
  }
  return sources.map(source => ({
    ...source,
    artist: text(source.artist) ?? text(source.artistName) ?? text(source.canonicalArtist),
    title: text(source.title) ?? text(source.trackTitle) ?? text(source.trackName) ?? text(source.canonicalTitle),
  }));
}

/** A recognized Apple Music catalogue record establishes the canonical
 * release date when its calendar date and catalogue reference are valid.
 * Other DSP date differences remain attributed platform context; explicit
 * hard reconciliation conflicts still prevent determination.
 */
export function isReleaseDateIndependentlyReconciled(evidenceValue: unknown): boolean {
  const evidence = record(evidenceValue);
  const sourceRecords = getCatalogueEvidenceSources(evidence);
  const normalizeProvider = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const identity = record(evidence.reconciliation).identity && typeof record(evidence.reconciliation).identity === "object"
    ? record(record(evidence.reconciliation).identity) : record(evidence.identity);
  const expectedArtist = text(identity.artist) ?? text(identity.canonicalArtist) ?? text(evidence.artist);
  const expectedTitle = text(identity.title) ?? text(identity.canonicalTitle) ?? text(evidence.title);
  const normalizeIdentity = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const sourceIdentityMatches = (item: UnknownRecord) => {
    const artist = text(item.artist) ?? text(item.canonicalArtist);
    const title = text(item.title) ?? text(item.trackTitle) ?? text(item.canonicalTitle);
    if (artist || title) return Boolean(expectedArtist && expectedTitle && artist && title
      && normalizeIdentity(expectedArtist) === normalizeIdentity(artist)
      && normalizeIdentity(expectedTitle) === normalizeIdentity(title));
    if (!expectedArtist && !expectedTitle) return true;
    const provider = item.provider ?? item.platform ?? item.source;
    const url = item.canonicalUrl ?? item.canonical_url ?? item.sourceUrl ?? item.url;
    const catalogId = text(item.catalogId) ?? text(item.catalog_id) ?? text(item.id);
    return Boolean(catalogId && isTrackSpecificCatalogueReference(url, provider));
  };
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
  const appleRecord = sourceRecords.find(item => {
    const provider = normalizeProvider(item.provider ?? item.platform ?? item.source);
    const status = String(item.status ?? item.evidenceStatus ?? item.evidence_status ?? item.evidenceClass ?? "").toLowerCase();
    const catalogReference = String(item.catalogId ?? item.catalog_id ?? item.id ?? item.canonicalUrl ?? item.canonical_url ?? "").trim();
    return provider === "applemusic" && validDate(sourceDate(item)) && Boolean(catalogReference)
      && sourceIdentityMatches(item)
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
  const dspLinkSupplied = suppliedLinks || intakeConfirmsDspLink || executionConfirmsDspLink;

  const catalogSources = getCatalogueEvidenceSources(evidence);
  const matchedProviders = catalogSources
    .filter(source => ["recognized", "matched", "cross_checked", "reconciled", "confirmed", "verified"]
      .includes(String(source.status ?? source.evidenceStatus ?? source.evidence_status ?? "").toLowerCase()))
    .map(source => text(source.platform) ?? text(source.provider) ?? "DSP")
    .filter((value): value is string => Boolean(value));
  const reconciliation = record(evidence.reconciliation);
  const reconciledIdentity = { ...evidence, ...record(reconciliation.identity) };
  const reconciledFields = Array.isArray(reconciliation.reconciledFields)
    ? reconciliation.reconciledFields
    : [];
  const identityFieldsReconciled = reconciledFields.includes("artist") && reconciledFields.includes("title");
  const fieldProvenance = { ...record(reconciliation.fieldProvenance), ...record(evidence.fieldProvenance) };
  const normalizeProvider = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const artistProvider = normalizeProvider(fieldProvenance.artist);
  const titleProvider = normalizeProvider(fieldProvenance.title);
  const sameSourceIdentity = Boolean(artistProvider && artistProvider === titleProvider
    && catalogSources.some(source => normalizeProvider(source.platform ?? source.provider) === artistProvider
      && hasTraceableCataloguePresence([source], reconciledIdentity)));
  const traceableCataloguePresence = (identityFieldsReconciled
    || sameSourceIdentity) && hasTraceableCataloguePresence(catalogSources, reconciledIdentity);
  const releaseDate = text(evidence.releaseDate);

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
    releaseDateDetermined && Number.isFinite(releaseDateMs)
    && Number.isFinite(reportDateMs) && releaseDateMs < reportDateMs
  );
  const isrcMatched = Boolean(text(evidence.isrc))
    && reconciledFields.includes("isrc") && traceableCataloguePresence;

  // A source-linked catalogue record for reconciled artist + title is proof
  // of an existing release, even when this audit starts from a master upload
  // and no DSP URL was entered in the intake form. A date alone is not enough.
  const postRelease = dspLinkSupplied || traceableCataloguePresence;

  if (!postRelease) {
    return {
      lifecycle: "PRE_RELEASE",
      identityConfidence: "NOT_APPLICABLE",
      dspLinkSupplied: false,
      matchedProviders: [],
      nextGate: releaseDateDetermined && historicalReleaseDateReconciled
        ? "A historical release date is source-reconciled, but the recording is not linked to a verified catalogue identity; confirm the exact recording and release destination before treating it as post-release."
        : "Prepare a pre-release campaign; confirm the recording identity, distributor delivery, rights and release date before scheduling. A source-reported date alone does not establish a released track.",
      releaseDateDetermined,
    };
  }

  let nextGate: string;
  if (isrcMatched) {
    nextGate = "Use matched provider and ISRC evidence to guide post-release growth; verify each additional release field independently.";
  } else if (historicalReleaseDateReconciled) {
    nextGate = "A source-attributed historical release date and source-linked catalogue identity are established; use the post-release strategy branch while confirming the exact uploaded recording version and current platform availability.";
  } else if (traceableCataloguePresence) {
    nextGate = "A recognized, source-linked catalogue record is available for the reconciled artist and title; use the post-release strategy branch while confirming the exact uploaded recording version and platform availability.";
  } else {
    nextGate = "A DSP link was supplied, so use the post-release strategy branch; verify the exact ISRC, artist, title and release-version mapping before making catalogue-specific claims. Retain platform-specific release and availability dates; normal DSP delivery or ingestion differences do not imply a different recording.";
  }

  return {
    lifecycle: "POST_RELEASE",
    identityConfidence: isrcMatched ? "MATCHED" : "UNVERIFIED",
    dspLinkSupplied,
    matchedProviders: [...new Set(matchedProviders)],
    nextGate,
    releaseDateDetermined,
  };
}
