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
  // Marketing lifecycle is determined only by an explicitly supplied DSP link
  // or trusted intake/execution provenance that confirms one. A reconciled
  // historical release date determines release-date context, not DSP-link intake.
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
  const isrcMatched = Boolean(text(evidence.isrc))
    && reconciledFields.includes("isrc")
    && matchedProviders.length > 0;
  const postRelease = dspLinkSupplied;

  if (!postRelease) {
    return {
      lifecycle: "PRE_RELEASE",
      identityConfidence: "NOT_APPLICABLE",
      dspLinkSupplied: false,
      matchedProviders: [],
      nextGate: "Prepare a pre-release campaign; confirm the recording identity, distributor delivery, rights and release date before scheduling. A reconciled historical date does not establish that a DSP link was supplied.",
    };
  }

  return {
    lifecycle: "POST_RELEASE",
    identityConfidence: isrcMatched ? "MATCHED" : "UNVERIFIED",
    dspLinkSupplied,
    matchedProviders,
    nextGate: isrcMatched
      ? "Use matched provider and ISRC evidence to guide post-release growth; verify each additional release field independently."
      : "A DSP link was supplied, so use the post-release strategy branch; verify the exact ISRC, artist, title and release-version mapping before making catalogue-specific claims. Reconcile any conflicting release-date evidence independently.",
  };
}
