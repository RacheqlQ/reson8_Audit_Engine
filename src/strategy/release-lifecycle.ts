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
/** A source-attributed, valid DSP/distributor date is usable as release context.
 * DSP availability dates can legitimately differ by territory or ingestion delay.
 * Those differences are retained as platform-specific context, not identity conflicts.
 */
export function isReleaseDateIndependentlyReconciled(evidenceValue: unknown): boolean {
  const evidence = record(evidenceValue);
  const identity = record(evidence.identity);
  const date = text(evidence.releaseDate) ?? text(identity.releaseDate);
  if (!date) return false;
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return false;

  const reconciliation = record(evidence.reconciliation);
  const reconciledFields = Array.isArray(reconciliation.reconciledFields) ? reconciliation.reconciledFields : [];
  const fieldEvidence = record(reconciliation.fieldEvidence ?? evidence.fieldEvidence);
  const releaseDateEvidence = record(fieldEvidence.releaseDate);
  // releaseContextDifferences may describe platform availability/territory
  // dates rather than a canonical release-date conflict. Treat only explicit
  // reconciliation conflicts as hard conflicts here; independently returned
  // metadata/catalogue releaseDate values are compared below and still block
  // determination when their actual dates disagree.
  const conflictRows = (Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : []).map(record);
  const hasDateConflict = conflictRows.some(item =>
    String(item.field ?? "").replace(/[^a-z]/gi, "").toLowerCase() === "releasedate");
  const sourceRecords = [
    ...(Array.isArray(evidence.metadataSources) ? evidence.metadataSources : []),
    ...(Array.isArray(evidence.catalogSources) ? evidence.catalogSources : []),
  ].map(record);
  const sourceDates = sourceRecords.map(item =>
    (text(item.releaseDate) ?? text(record(item.metadata).releaseDate)
      ?? text(record(item.catalogMetadata).releaseDate) ?? "").slice(0, 10))
    .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value));
  const distinctSourceDates = [...new Set(sourceDates)];
  const sourceDateConflict = distinctSourceDates.length > 1
    || (distinctSourceDates.length === 1 && distinctSourceDates[0] !== date.slice(0, 10));
  const releaseDateStatuses = [releaseDateEvidence.verificationStatus, releaseDateEvidence.conflictStatus]
    .map(value => String(value ?? "").toLowerCase());
  if (hasDateConflict || sourceDateConflict || releaseDateStatuses.some(status =>
    ["source_difference", "conflict", "conflicted"].includes(status))) return false;

  const explicitlyReconciled = reconciledFields.includes("releaseDate")
    || String(releaseDateEvidence.verificationStatus ?? "").toLowerCase() === "reconciled";
  const provenance = record(evidence.fieldProvenance).releaseDate
    ?? record(identity.fieldProvenance).releaseDate
    ?? evidence.releaseDateSource;
  const source = typeof provenance === "string"
    ? text(provenance)
    : text(record(provenance).source) ?? text(record(provenance).provider) ?? text(record(provenance).platform);
  const normalizeProvider = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const providerKey = normalizeProvider(source);
  const hasSingleRecognizedSourceDate = Boolean(providerKey) && sourceRecords.some(item => {
    const itemProvider = normalizeProvider(item.provider ?? item.platform ?? item.source);
    const status = String(item.status ?? item.evidenceStatus ?? item.evidence_status ?? item.evidenceClass ?? "").toLowerCase();
    const catalogId = String(item.catalogId ?? item.catalog_id ?? item.id ?? "").trim();
    const itemDate = (text(item.releaseDate) ?? text(record(item.metadata).releaseDate)
      ?? text(record(item.catalogMetadata).releaseDate) ?? text(record(evidence.catalogMetadata).releaseDate) ?? text(identity.releaseDate) ?? "").slice(0, 10);
    return itemProvider === providerKey && Boolean(catalogId) && itemDate === date.slice(0, 10)
      && ["recognized", "matched", "reconciled", "confirmed", "verified"].includes(status);
  });
  // A named field-level provenance source is itself an explicit attribution.
  // Do not require a second DSP date claim or a catalogue ID to repeat that
  // attribution; genuine disagreement remains blocked above by sourceDates.
  const trustedProviders = new Set(["spotify", "applemusic", "tidal", "deezer", "amazonmusic", "youtubemusic", "musicbrainz", "discogs", "distributor", "distributorrecords"]);
  const usableProvenance = Boolean(source && (trustedProviders.has(providerKey) || explicitlyReconciled));
  const providerRows = providerKey
    ? sourceRecords.filter(item => normalizeProvider(item.provider ?? item.platform ?? item.source) === providerKey)
    : [];
  const providerHasUsableRecord = providerRows.some(item => {
    const status = String(item.status ?? item.evidenceStatus ?? item.evidence_status ?? item.evidenceClass ?? "").toLowerCase();
    return ["recognized", "partial", "matched", "reconciled", "confirmed", "verified"].includes(status);
  });
  const provenanceProviderUnavailable = providerRows.length > 0 && !providerHasUsableRecord;
  return Boolean(usableProvenance && !provenanceProviderUnavailable
    && (explicitlyReconciled || hasSingleRecognizedSourceDate));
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
  // A reconciled historical release date establishes post-release context,
  // independently of whether a DSP link was supplied at intake.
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
  const releaseDate = text(evidence.releaseDate);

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
      nextGate: "Prepare a pre-release campaign; confirm the recording identity, distributor delivery, rights and release date before scheduling. An unverified historical date alone does not establish a released track.",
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
