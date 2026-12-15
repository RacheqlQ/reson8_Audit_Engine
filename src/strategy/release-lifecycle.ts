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

/** A source-attributed date is not established until the reconciliation ledger
 * explicitly includes releaseDate and contains no release-date conflict. */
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

  const provenance = record(evidence.fieldProvenance ?? identity.fieldProvenance).releaseDate ?? evidence.releaseDateSource;
  const source = typeof provenance === "string"
    ? text(provenance)
    : text(record(provenance).source) ?? text(record(provenance).provider);
  if (!source || /^(?:unknown|unavailable|unverified|not[_ -]?supplied)$/i.test(source)) return false;

  const reconciliation = record(evidence.reconciliation);
  const reconciledFields = Array.isArray(reconciliation.reconciledFields) ? reconciliation.reconciledFields : [];
  if (!reconciledFields.includes("releaseDate")) return false;
  const conflicts = [
    ...(Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : []),
    ...(Array.isArray(reconciliation.releaseContextDifferences) ? reconciliation.releaseContextDifferences : []),
  ];
  return !conflicts.some(item =>
    text(record(item).field)?.replace(/[^a-z]/gi, "").toLowerCase() === "releasedate"
  );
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
  const reconciledFields = Array.isArray(reconciliation.reconciledFields)
    ? reconciliation.reconciledFields
    : [];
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
    && matchedProviders.length > 0;
  const postRelease = dspLinkSupplied || historicalReleaseDateReconciled;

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
    nextGate = "A source-attributed historical release date was reconciled before this report; use the post-release strategy branch while confirming live DSP availability and the exact recording version.";
  } else {
    nextGate = "A DSP link was supplied, so use the post-release strategy branch; verify the exact ISRC, artist, title and release-version mapping before making catalogue-specific claims. Reconcile any conflicting release-date evidence independently.";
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
