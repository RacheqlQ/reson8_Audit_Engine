export type ReleaseLifecycle = "PRE_RELEASE" | "POST_RELEASE";
export type IdentityConfidence = "NOT_APPLICABLE" | "MATCHED" | "UNVERIFIED";
export type MarketingLifecycleContext = {
  lifecycle: ReleaseLifecycle;
  identityConfidence: IdentityConfidence;
  dspLinkSupplied: boolean;
  matchedProviders: string[];
  nextGate: string;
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
  // Release-date metadata can establish a historical release date, but it
  // must never masquerade as a supplied DSP link. The marketing branch is
  // also follows a source-attributed, reconciled release date that predates the report.
  const dspLinkSupplied = suppliedLinks || intakeConfirmsDspLink || executionConfirmsDspLink;

  const catalogSources = Array.isArray(evidence.catalogSources)
    ? evidence.catalogSources.map(record)
    : [];
  const matchedProviders = catalogSources
    .filter(source => ["recognized", "matched", "cross_checked"].includes(String(source.status ?? "").toLowerCase()))
    .map(source => text(source.platform) ?? text(source.provider) ?? "DSP")
    .filter((value): value is string => Boolean(value));
  const reconciliation = record(evidence.reconciliation);
  const reconciledFields = Array.isArray(reconciliation.reconciledFields)
    ? reconciliation.reconciledFields
    : [];
  const releaseDate = text(evidence.releaseDate);
  const releaseDateProvenance = record(evidence.fieldProvenance).releaseDate;
  const releaseDateSource = text(evidence.releaseDateSource)
    ?? (typeof releaseDateProvenance === "string" ? text(releaseDateProvenance)
      : text(record(releaseDateProvenance).source) ?? text(record(releaseDateProvenance).provider));
  // Date.parse normalizes impossible ISO dates (for example, February 30) into
  // another calendar day. Validate the supplied calendar components before
  // allowing a reconciled date to change the marketing lifecycle.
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
  const releaseDateConflictRecords = [
    ...(Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : []),
    ...(Array.isArray(reconciliation.releaseContextDifferences) ? reconciliation.releaseContextDifferences : []),
  ];
  const releaseDateConflict = releaseDateConflictRecords
    .some(value => text(record(value).field)?.replace(/[^a-z]/gi, "").toLowerCase() === "releasedate");
  const historicalReleaseDateReconciled = Boolean(
    releaseDateSource
    && reconciledFields.includes("releaseDate")
    && !releaseDateConflict
    && Number.isFinite(releaseDateMs)
    && Number.isFinite(reportDateMs)
    && releaseDateMs < reportDateMs
  );
  const isrcMatched = Boolean(text(evidence.isrc))
    && reconciledFields.includes("isrc")
    && matchedProviders.length > 0;
  const postRelease = dspLinkSupplied || historicalReleaseDateReconciled;

  if (!postRelease) {
    return {
      lifecycle: "PRE_RELEASE",
      identityConfidence: "NOT_APPLICABLE",
      dspLinkSupplied: false,
      matchedProviders: [],
      nextGate: "Prepare a pre-release campaign; confirm the recording identity, distributor delivery, rights and release date before scheduling. An unverified historical date alone does not establish a released track.",
    };
  }

  return {
    lifecycle: "POST_RELEASE",
    identityConfidence: isrcMatched ? "MATCHED" : "UNVERIFIED",
    dspLinkSupplied,
    matchedProviders,
    nextGate: isrcMatched
      ? "Use matched provider and ISRC evidence to guide post-release growth; verify each additional release field independently."
      : historicalReleaseDateReconciled && !dspLinkSupplied
        ? "A source-attributed historical release date was reconciled before this report; use the post-release strategy branch while confirming live DSP availability and the exact recording version."
        : "A DSP link was supplied, so use the post-release strategy branch; verify the exact ISRC, artist, title and release-version mapping before making catalogue-specific claims. Reconcile any conflicting release-date evidence independently.",
  };
}
