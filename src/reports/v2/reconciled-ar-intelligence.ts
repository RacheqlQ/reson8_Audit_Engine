import { isReliableKey, isReliableTempo } from "../evidence-guardrails.js";
import { getCatalogueEvidenceSources, isReleaseDateIndependentlyReconciled, isTrackSpecificCatalogueReference, resolveMarketingLifecycle } from "../../strategy/release-lifecycle.js";
export type ReleaseDateStatus = {
  verdict: "DETERMINED" | "UNVERIFIED";
  context: "POST-RELEASE" | "UPCOMING" | "SOURCE-REPORTED RELEASE DATE" | "RELEASE DATE NOT RECONCILED";
  date: string;
  source: string;
};
export type MarketingContext = {
  lifecycle: "PRE_RELEASE" | "POST_RELEASE";
  identityConfidence: "NOT_APPLICABLE" | "MATCHED" | "UNVERIFIED";
  dspLinkSupplied: boolean;
  matchedProviders: string[];
  nextGate: string;
};
export type SmartAction = {
  window: "Days 1–14" | "Days 15–30" | "Days 31–60" | "Days 61–90";
  specific: string;
  measurable: string;
  achievable: string;
  relevant: string;
  timeBound: string;
};
export type SwotItem = { category: "Strengths" | "Weaknesses" | "Opportunities" | "Threats"; items: string[] };
export type ReconciledArIntelligence = {
  answers: Array<{ question: string; answer: string }>;
  releaseDate: ReleaseDateStatus;
  marketingContext: MarketingContext;
  marketVerdict: "PROPOSED" | "PERFORMANCE VERIFIED";
  vocalCadence: {
    provenance: "HEURISTIC_SIGNAL_DERIVED";
    findings: string[];
    vocalPresencePct: number | null;
    vocalMedianF0Hz: number | null;
    vocalF0RangeHz: { p10: number; p90: number } | null;
    vocalActivityIntervals: Array<{ startSeconds: number; endSeconds: number }>;
    inferredSections: Array<{ label: string; startSeconds: number; endSeconds: number }>;
    detectedTransitions: Array<{ id: string; timestampSeconds: number; fromLabel: string; toLabel: string; reason: string }>;
  };
  swot: SwotItem[];
  smartActions: SmartAction[];
};

type UnknownRecord = Record<string, unknown>;
const record = (value: unknown): UnknownRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter((item): item is string => Boolean(item)) : [];
const cleanPlaceholder = (value: string) =>
  !/^(?:not supplied|not provided|not available|unknown|n\/a)(?: in the assessment)?\.?$/i.test(value.trim());
function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day;
}
function verifiedCommercialEvidence(evidence: UnknownRecord): boolean {
  for (const key of ["commercialEvidence", "commercialPerformance", "commercialMetrics"]) {
    const item = record(evidence[key]);
    if (item.verified !== true || !text(item.source) || !text(item.reportingPeriod)) continue;
    const metrics = record(item.metrics ?? item);
    if (["streams", "monthlyListeners", "listeners", "saves", "sales", "revenue", "playlistAdds", "conversions", "completionRate"]
      .some(key => { const value = metrics[key]; return finite(value) && value >= 0; })) return true;
  }
  return false;
}
function releaseDateStatus(evidence: UnknownRecord, generatedAt: unknown): ReleaseDateStatus {
  const provenance = record(evidence.fieldProvenance);
  const reconciliationIdentity = record(record(evidence.reconciliation).identity);
  const releaseDateProvenance = record(provenance.releaseDate ?? record(reconciliationIdentity.fieldProvenance).releaseDate);
  const rawSource = text(evidence.releaseDateSource)
    ?? text(provenance.releaseDate)
    ?? text(releaseDateProvenance.source)
    ?? text(releaseDateProvenance.provider)
    ?? text(record(reconciliationIdentity.fieldProvenance).releaseDate)
    ?? "";
  const sourceRecords = getCatalogueEvidenceSources(evidence).map(record);
  const expectedArtist = text(reconciliationIdentity.artist) ?? text(reconciliationIdentity.canonicalArtist) ?? text(evidence.artist);
  const expectedTitle = text(reconciliationIdentity.title) ?? text(reconciliationIdentity.canonicalTitle) ?? text(evidence.title);
  const normalizeIdentity = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const dateClaims = sourceRecords.flatMap(item => {
    const provider = text(item.platform) ?? text(item.provider) ?? text(item.source);
    const date = (text(item.releaseDate) ?? text(record(item.fields).releaseDate) ?? text(record(item.metadata).releaseDate)
      ?? text(record(item.catalogMetadata).releaseDate) ?? "").slice(0, 10);
    const sourceArtist = text(item.artist) ?? text(item.canonicalArtist);
    const sourceTitle = text(item.title) ?? text(item.trackTitle) ?? text(item.canonicalTitle);
    const status = String(item.status ?? item.evidenceStatus ?? item.evidence_status ?? item.evidenceClass ?? "").toLowerCase();
    const catalogId = text(item.catalogId) ?? text(item.catalog_id) ?? text(item.id);
    const sourceUrl = item.canonicalUrl ?? item.canonical_url ?? item.sourceUrl ?? item.url;
    const identityMatches = sourceArtist || sourceTitle
      ? Boolean(expectedArtist && expectedTitle && sourceArtist && sourceTitle
        && normalizeIdentity(expectedArtist) === normalizeIdentity(sourceArtist)
        && normalizeIdentity(expectedTitle) === normalizeIdentity(sourceTitle))
      : Boolean(catalogId && isTrackSpecificCatalogueReference(sourceUrl, provider));
    const recognized = ["recognized", "matched", "cross_checked", "reconciled", "confirmed", "verified"].includes(status);
    return provider && validCalendarDate(date) && identityMatches && catalogId
      && isTrackSpecificCatalogueReference(sourceUrl, provider) && recognized
      && !/^(?:reconciled_tracks|catalogue|catalog|source_returned|unknown|unavailable)$/i.test(provider)
      ? [{ provider, date }]
      : [];
  });
  const distinctDates = [...new Set(dateClaims.map(item => item.date))];
  const appleDateClaim = dateClaims.find(item => item.provider.toLowerCase().replace(/[^a-z0-9]/g, "") === "applemusic");
  const rawEvidenceDate = text(evidence.releaseDate) ?? text(reconciliationIdentity.releaseDate);
  const evidenceDate = rawEvidenceDate && validCalendarDate(rawEvidenceDate) ? rawEvidenceDate : "";
  const date = appleDateClaim?.date ?? evidenceDate ?? dateClaims[0]?.date ?? "";
  const reconciliation = record(evidence.reconciliation);
  const releaseDateEvidence = record(record(reconciliation.fieldEvidence ?? evidence.fieldEvidence).releaseDate);
  // Apple Music is the designated canonical release-date source. Other DSP
  // dates remain visible as source differences, but do not block the canonical
  // date or the post-release lifecycle. Explicit hard conflicts still block.
  const releaseDateConflictRows = (Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : [])
    .map(record).filter(item =>
      String(item.field ?? "").replace(/[^a-z]/gi, "").toLowerCase() === "releasedate");
  const releaseDateStatuses = [releaseDateEvidence.verificationStatus, releaseDateEvidence.conflictStatus]
    .map(value => String(value ?? "").toLowerCase());
  const explicitSourceConflict = releaseDateConflictRows.length > 0
    || releaseDateStatuses.some(status => ["conflict", "conflicted"].includes(status));
  const dateConflict = explicitSourceConflict || (!appleDateClaim && (
    distinctDates.length > 1
    || (distinctDates.length === 1 && evidenceDate && distinctDates[0] !== evidenceDate)
    || releaseDateStatuses.includes("source_difference")
  ));
  const source = dateClaims.length
    ? dateClaims.map(item => {
        const provider = item.provider.toLowerCase() === "apple_music" ? "Apple Music"
          : item.provider.toLowerCase() === "tidal" ? "TIDAL"
          : item.provider.replace(/[_-]+/g, " ").replace(/(^|[ _-])([a-z])/g, (_match, prefix, letter) => prefix + letter.toUpperCase());
        return provider + " (" + item.date + ")";
      }).join("; ")
    : rawSource.toLowerCase() === "apple_music" ? "Apple Music"
    : rawSource.toLowerCase() === "musicbrainz" ? "MusicBrainz"
    : rawSource.toLowerCase() === "id3" ? "ID3"
    : rawSource.replace(/[_-]+/g, " ").replace(/(^|[ _-])([a-z])/g, (_match, prefix, letter) => prefix + letter.toUpperCase());
  const independentlyReconciled = !dateConflict && isReleaseDateIndependentlyReconciled({ ...evidence, releaseDate: date });
  if (dateConflict) {
    return { verdict: "UNVERIFIED", context: "RELEASE DATE NOT RECONCILED", date: "Date not reconciled", source: source || "Source dates differ" };
  }
  if (!validCalendarDate(date)) {
    return { verdict: "UNVERIFIED", context: "RELEASE DATE NOT RECONCILED", date: "Date not reconciled", source: source || "Source not reconciled" };
  }
  if (!independentlyReconciled) {
    return { verdict: "UNVERIFIED", context: "SOURCE-REPORTED RELEASE DATE", date, source: source || "Source not reconciled" };
  }
  const auditDate = typeof generatedAt === "string" ? generatedAt.slice(0, 10) : "";
  const auditValid = validCalendarDate(auditDate);
  const isHistorical = auditValid && date < auditDate;
  // Date reconciliation and campaign lifecycle are separate decisions: a
  // source-backed date can be determined while release activation remains
  // pre-release until the recording identity and catalogue destination align.
  return {
    verdict: "DETERMINED",
    context: isHistorical ? "POST-RELEASE" : "UPCOMING",
    date,
    source,
  };
}
function descriptor(profile: UnknownRecord, key: string): number | null {
  const item = record(record(profile.descriptors)[key]);
  return finite(item.median) ? item.median : null;
}
function quantile(values: number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * Math.min(1, Math.max(0, fraction));
  const lower = Math.floor(position), upper = Math.ceil(position);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
}
function signalHeuristics(sonicDna: UnknownRecord, assessment: UnknownRecord = {}): ReconciledArIntelligence["vocalCadence"] {
  const profile = record(sonicDna.acousticFeatureProfile);
  const arrangement = record(sonicDna.vocalArrangementAnalysis);
  const canonical = record(arrangement.arrangementAnalysis);
  const canonicalSummary = record(canonical.vocalSummary);
  const hasCanonicalModel = typeof canonical.status === "string";
  const canonicalAvailable = hasCanonicalModel && canonical.status !== "UNAVAILABLE";
  const findings: string[] = [];
  const canonicalIntervals = Array.isArray(canonicalSummary.intervals)
    ? canonicalSummary.intervals.map(value => record(value)).map(item => ({
        ...item,
        startSeconds: finite(item.startSeconds) ? item.startSeconds : item.startSec,
        endSeconds: finite(item.endSeconds) ? item.endSeconds : item.endSec,
      } as UnknownRecord))
      .filter(item => finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
    : [];
  const registerCandidates = canonicalIntervals.map(item => item.medianF0Hz)
    .filter((value): value is number => finite(value) && value >= 70 && value <= 500);
  const vocalPresencePct = hasCanonicalModel
    ? canonicalAvailable && finite(canonicalSummary.coverageRatio)
      ? Math.round(Math.min(1, Math.max(0, canonicalSummary.coverageRatio)) * 1000) / 10 : null
    : finite(arrangement.vocalPresencePct) ? arrangement.vocalPresencePct : null;
  const vocalMedianF0Hz = hasCanonicalModel
    ? canonicalAvailable && finite(canonicalSummary.medianRegisterHz) ? canonicalSummary.medianRegisterHz : null
    : finite(arrangement.vocalMedianF0Hz) ? arrangement.vocalMedianF0Hz : null;
  const vocalF0RangeHz = hasCanonicalModel
    ? registerCandidates.length
      ? { p10: Number(quantile(registerCandidates, .1)!.toFixed(1)), p90: Number(quantile(registerCandidates, .9)!.toFixed(1)) }
      : null
    : (() => {
        const rawRange = record(arrangement.vocalF0RangeHz);
        return finite(rawRange.p10) && finite(rawRange.p90) ? { p10: rawRange.p10, p90: rawRange.p90 } : null;
      })();
  const vocalActivityIntervals = hasCanonicalModel
    ? canonicalAvailable ? canonicalIntervals.map(item => ({
        startSeconds: item.startSeconds as number, endSeconds: item.endSeconds as number,
      })) : []
    : (() => {
        const intervalSource = arrangement.vocalActivityIntervals ?? arrangement.vocalIntervals;
        return Array.isArray(intervalSource)
          ? intervalSource.map(value => record(value))
            .filter(item => finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
            .map(item => ({ startSeconds: item.startSeconds as number, endSeconds: item.endSeconds as number }))
          : [];
      })();
  const inferredSections = hasCanonicalModel
    ? canonicalAvailable && Array.isArray(canonical.sections)
      ? canonical.sections.map(value => record(value))
        .map(item => ({ ...item, startSeconds: finite(item.startSeconds) ? item.startSeconds : item.startSec, endSeconds: finite(item.endSeconds) ? item.endSeconds : item.endSec } as UnknownRecord))
        .filter(item => text(item.displayLabel ?? item.label) && finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
        .map(item => ({ label: text(item.displayLabel ?? item.label)!, startSeconds: item.startSeconds as number, endSeconds: item.endSeconds as number }))
      : []
    : Array.isArray(arrangement.inferredSections)
      ? arrangement.inferredSections.map(value => record(value))
        .filter(item => text(item.label) && finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
        .map(item => ({ label: text(item.label)!, startSeconds: item.startSeconds as number, endSeconds: item.endSeconds as number }))
      : [];
  const detectedTransitions = hasCanonicalModel
    ? canonicalAvailable && Array.isArray(canonical.transitions)
      ? canonical.transitions.map(value => record(value))
        .map(item => ({ ...item, timestampSeconds: finite(item.timestampSeconds) ? item.timestampSeconds : item.timeSec } as UnknownRecord))
        .filter(item => text(item.id) && finite(item.timestampSeconds) && text(item.fromLabel) && text(item.toLabel))
        .map(item => ({
          id: text(item.id)!, timestampSeconds: item.timestampSeconds as number,
          fromLabel: text(item.fromLabel)!, toLabel: text(item.toLabel)!,
          reason: text(item.reason) ?? text(item.evidenceSummary) ?? ([
            finite(item.energyDeltaDb) ? "Energy shift " + (Number(item.energyDeltaDb) > 0 ? "+" : "") + Number(item.energyDeltaDb).toFixed(1) + " dB" : null,
            finite(item.noveltyScore) ? "spectral novelty " + Number(item.noveltyScore).toFixed(2) : null,
            text(item.ruleFired),
          ].filter((value): value is string => Boolean(value)).join("; ") || "Provisional section boundary; transition evidence was not separately persisted."),
        }))
      : []
    : Array.isArray(arrangement.detectedTransitions)
      ? arrangement.detectedTransitions.map(value => record(value))
        .filter(item => text(item.id) && finite(item.timestampSeconds) && text(item.reason))
        .map(item => ({
          id: text(item.id)!, timestampSeconds: item.timestampSeconds as number,
          fromLabel: text(item.fromLabel) ?? "Section", toLabel: text(item.toLabel) ?? "Section",
          reason: text(item.reason)!,
        }))
      : [];
  if (canonicalAvailable && finite(canonicalSummary.coverageRatio)) {
    const humanReview=record(assessment.humanVocalReview);
    const humanReviewConfirmed=humanReview.status==="CONFIRMED"&&humanReview.scope==="human_vocal_presence"&&humanReview.source==="USER_REVIEW";
    findings.push(humanReviewConfirmed
      ?"Human-vocal presence is confirmed by listening review; vocal timing and register remain estimates, while performer attribution follows the identified song artist and singer count is not assessed."
      :"Vocal-range activity covers "+vocalPresencePct!.toFixed(1)+"% of the recording; confirm by listening whether the activity is human voice or instrumentation.");
    const note = text(canonicalSummary.provenanceNote);
    if (note) findings.push(note);
  }
  if (profile.status === "measured") {
    const mid = descriptor(profile, "midBandEnergyRatio");
    const high = descriptor(profile, "highBandEnergyRatio");
    const flux = descriptor(profile, "spectralFlux");
    const zcr = descriptor(profile, "zeroCrossingRate");
    const centroid = descriptor(profile, "spectralCentroidHz");
    const crest = descriptor(profile, "crestFactorDb");
    if (mid !== null) findings.push("Mid-band energy proxy: " + (mid >= 0.3 ? "relatively prominent" : mid <= 0.12 ? "relatively restrained" : "moderate") + " in the supplied windowed profile.");
    if (high !== null) findings.push("High-band energy proxy: " + (high >= 0.3 ? "relatively prominent" : high <= 0.12 ? "relatively restrained" : "moderate") + " in the supplied windowed profile.");
    if (flux !== null) findings.push("Spectral flux proxy: " + (flux >= 0.2 ? "high" : flux <= 0.06 ? "low" : "moderate") + " frame-to-frame change.");
    if (zcr !== null) findings.push("Zero-crossing proxy: " + (zcr >= 0.12 ? "bright/noisy" : zcr <= 0.04 ? "smooth" : "moderate") + " texture.");
    if (centroid !== null) findings.push("Spectral centroid proxy: " + Math.round(centroid) + " Hz.");
    if (crest !== null) findings.push("Crest factor proxy: " + crest.toFixed(1) + " dB.");
  }
  if (!findings.length) findings.push("Vocal and cadence characteristics are not determined from the available signal evidence; no human-vocal identity is asserted.");
  return {
    provenance: "HEURISTIC_SIGNAL_DERIVED",
    findings,
    vocalPresencePct,
    vocalMedianF0Hz,
    vocalF0RangeHz,
    vocalActivityIntervals,
    inferredSections,
    detectedTransitions,
  };
}
function formatSeconds(value: number): string {
  const seconds = Math.max(0, Math.floor(value));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function releaseGaps(evidence: UnknownRecord): string[] {
  const reconciliation = record(evidence.reconciliation);
  const conflicts = Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : [];
  const gaps = ["isrc", "upc", "label", "album"].filter(key => !text(evidence[key]));
  const conflictFields = conflicts.map(value => text(record(value).field)).filter((value): value is string => Boolean(value));
  const labels:Record<string,string>={isrc:"ISRC",upc:"UPC",label:"label",album:"album",releaseDate:"release date",artist:"artist",title:"track title",genre:"genre"};
  return [...new Set([...gaps, ...conflictFields])].map(field=>labels[field]??field);
}
function isTrackSpecificCampaignCopy(value: string): boolean {
  const generic = [
    /^create an approved performance excerpt\b/i,
    /^prepare a verified artist-story clip\b/i,
    /^develop a rights-cleared production breakdown\b/i,
    /^test an approved visual motif\b/i,
    /^lead with the verified musical feature that distinguishes the approved recording\b/i,
    /^connect the artist story to a specific and source-checked release reason\b/i,
    /^frame the track for a relevant lane category without implying acceptance\b/i,
    /^lane-specific .+ discovery$/i,
    /^alternative .+ programming$/i,
    /^mood-led .+ discovery$/i,
  ];
  return value.trim().length > 0 && !generic.some(pattern => pattern.test(value.trim()));
}
function buildSwot(assessment: UnknownRecord, evidence: UnknownRecord, marketing: MarketingContext, smartActions: SmartAction[]): SwotItem[] {
  const technicalOrIdentity = /(?:\bBPM\b|tempo|tonal centre|key reading|spectral|loudness|RMS|vocal-band|signal-derived|ISRC|UPC|metadata parity|reconciliation|release date conflict)/i;
  const strengths = [...new Set(list(assessment.strengths).filter(cleanPlaceholder).filter(value => !technicalOrIdentity.test(value)))].slice(0, 10);
  const risks = [...new Set(list(assessment.risks).filter(cleanPlaceholder).filter(value => !technicalOrIdentity.test(value)))].slice(0, 10);
  const market = record(evidence.artistMarketContext);
  const opportunities = list(market.opportunities).filter(cleanPlaceholder).slice(0, 4);
  const fixture = evidence.fixture === true;
  const threats = list(market.threats).filter(cleanPlaceholder).slice(0, 4);
  return [
    { category: "Strengths", items: fixture ? [] : strengths },
    { category: "Weaknesses", items: fixture ? [] : risks },
    { category: "Opportunities", items: opportunities },
    { category: "Threats", items: threats }
  ];
}
export function hasExecutableCampaignBrief(evidence: UnknownRecord): boolean {
  const development = record(evidence.artistDevelopmentContext);
  const brief = record(evidence.currentCampaignBrief ?? evidence.campaignBrief
    ?? development.currentCampaignBrief ?? development.campaignBrief);
  const meaningful = (value: unknown): boolean => {
    if (typeof value === "string") return value.trim().length >= 8;
    if (Array.isArray(value)) return value.some(meaningful);
    if (value && typeof value === "object") return Object.entries(value as UnknownRecord)
      .some(([key, item]) => !/(?:status|source|confidence|provenance|updatedAt)/i.test(key) && meaningful(item));
    return value !== null && value !== undefined && typeof value === "number" && Number.isFinite(value);
  };
  const objective = brief.objective ?? brief.objectives ?? brief.goal ?? brief.goals;
  const audience = brief.targetAudience ?? brief.audience ?? brief.audienceSegments ?? brief.demographic;
  const resources = brief.resources ?? brief.budget ?? brief.teamCapacity ?? brief.assets ?? brief.owner;
  return meaningful(objective) && meaningful(audience) && meaningful(resources);
}

function buildSmartActions(
  release: ReleaseDateStatus,
  evidence: UnknownRecord,
  marketing: MarketingContext,
  genreLanePending = false,
): SmartAction[] {
  if (!hasExecutableCampaignBrief(evidence)) {
    const reconciliation = record(evidence.reconciliation);
    const identityPending = marketing.identityConfidence !== "MATCHED";
    const releasePending = release.verdict !== "DETERMINED";
    const rightsPending = evidence.rightsClearanceVerified !== true || evidence.masterApprovalVerified !== true;
    const review = record(evidence.humanListeningReview ?? evidence.humanArrangementReview ?? evidence.listeningReview);
    const reviewStatus = String(review.status ?? "").trim().toLowerCase();
    const reviewSource = String(review.source ?? "").trim().toLowerCase();
    const listeningReviewSupplied = reviewStatus === "confirmed" || reviewStatus === "reviewed"
      || reviewSource === "operator_review" || reviewSource === "user_review";
    const conflictCount = Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts.length : 0;
    const campaignBriefPending = !hasExecutableCampaignBrief(evidence);
  const gateOpen = identityPending || releasePending || conflictCount > 0 || rightsPending || !listeningReviewSupplied || genreLanePending || campaignBriefPending;
    if (!gateOpen) return [];
    const postRelease = marketing.lifecycle === "POST_RELEASE";
    const identityAction = identityPending || conflictCount > 0
      ? "Reconcile recording identity and release-version differences against distributor and DSP records; confirm master and composition rights before external use; keep source-returned fields distinct from matched fields."
      : "Record the matched recording identity and release-version sources in the audit file.";
    return [
      {
        window: "Days 1–14",
        specific: identityAction,
        measurable: "By day 14, document each identity field as matched, conflicting or not supplied; do not approve catalogue copy while a material conflict remains.",
        achievable: "A&R / label-operations owner to be assigned; no external spend or placement is assumed.",
        relevant: "Prevents a mismatched master, title, album or identifier from entering external campaign materials.",
        timeBound: "Close the identity review or record an explicit hold by day 14."
      },
      {
        window: "Days 15–30",
        specific: listeningReviewSupplied
          ? "Use the existing human listening review to retain the reviewed section boundaries. Then corroborate any supplied genre cue against independent catalogue sources and artist-approved repertoire, or leave the lane unclassified."
          : "Complete a human listening review of the submitted master. Then corroborate any supplied genre cue against independent catalogue sources and artist-approved repertoire, or leave the lane unclassified.",
        measurable: listeningReviewSupplied
          ? "By day 30, preserve the supplied listener decision and record either a corroborated genre lane or an explicit decision not to assign one."
          : "By day 30, record the listener decision and either a corroborated genre lane or an explicit decision not to assign one.",
        achievable: "Use the submitted master and available catalogue records; reviewer assignment remains with the release team.",
        relevant: "Separates audible recording evidence from metadata labels and unsupported audience assumptions.",
        timeBound: "Complete the listening and lane review by day 30."
      },
      {
        window: "Days 31–60",
        specific: postRelease
          ? "For this released track, keep pitches and cutdown approvals on hold until recording identity, release version and genre/curator lane are corroborated"+(listeningReviewSupplied?" and the supplied listening review is retained":" and the human-listening gate is closed")+"; collect an artist-approved campaign objective, audience and resources before activation."
          : "Keep distributor delivery and DSP-pitch submission on hold until recording identity, rights, master approval and"+(listeningReviewSupplied?" the supplied listening review is retained":" human-listening gates are closed")+"; collect an artist-approved campaign objective, audience and resources before activation.",
        measurable: "Keep pitches and cutdown approvals on hold until identity, release-version, genre-lane and rights gates are closed"+(listeningReviewSupplied?"; retain the supplied human listening review":" and the human listening review is complete")+"; document the campaign brief before any activation.",
        achievable: "No campaign budget, channel or partner placement is assumed until the artist and release team approve the brief.",
        relevant: "Prevents generic promotion from being substituted for missing artist goals, audience evidence or release approvals.",
        timeBound: "Complete the readiness review and record a go / hold decision by day 60."
      },
      {
        window: "Days 61–90",
        specific: postRelease
          ? "For this post-release review, do not activate or scale playlist pitching, cutdowns, partner outreach or any campaign until the artist-approved brief, rights approvals and recording-evidence gates are complete; use only approved resources and attributable measurement."
          : "For this pre-release review, do not activate or scale playlist pitching, cutdowns, partner outreach or any campaign until the artist-approved brief, rights approvals and recording-evidence gates are complete; use only approved resources and attributable measurement.",
        measurable: "Record a final go / hold decision; do not report campaign outcomes without platform-native, source-attributed performance data.",
        achievable: "Activation owner and resources must be approved by the release team; no spend is inferred.",
        relevant: "Keeps campaign activity and executive reporting tied to confirmed evidence and approved objectives.",
        timeBound: "Document the final go / hold decision and remaining evidence gaps by day 90."
      }
    ];
  }
  const development = record(evidence.artistDevelopmentContext);
  const brief = record(evidence.currentCampaignBrief ?? evidence.campaignBrief
    ?? development.currentCampaignBrief ?? development.campaignBrief);
  const objective = text(brief.objective ?? brief.goal) ?? list(brief.objectives ?? brief.goals)[0] ?? "";
  const intendedAudience = text(brief.targetAudience ?? brief.audience) ?? list(brief.audienceSegments)[0] ?? "";
  const campaignResources = text(brief.resources ?? brief.teamCapacity ?? brief.assets ?? brief.owner)
    ?? (finite(brief.budget) ? "Budget: " + brief.budget : "");
  const artistMarket = record(evidence.artistMarketContext);
  const positioning = text(artistMarket.positioningStatement);
  const audienceSegments = (Array.isArray(artistMarket.audienceSegments) ? artistMarket.audienceSegments : [])
    .map(value => record(value)).map(item => text(item.label ?? item.segment)).filter((value): value is string => Boolean(value)).slice(0, 5);
  const differentiators = list(artistMarket.differentiators).filter(cleanPlaceholder).slice(0, 5);
  const goals = list(artistMarket.goals ?? artistMarket.objectives).filter(cleanPlaceholder).slice(0, 4);
  const resources = campaignResources;
  const postRelease = marketing.lifecycle === "POST_RELEASE";
  const releaseAnchor = release.verdict === "DETERMINED" ? "the documented release schedule" : "the release schedule once confirmed";
  return [
    {
      window: "Days 1–14",
      specific: "Campaign objective: " + objective + ". Intended audience: " + intendedAudience + ". " + (positioning
        ? "Validate the supplied artist proposition against the supplied objective and audience; sharpen only the differentiators supported by repertoire and source-backed research."
        : "Develop the artist proposition from the supplied artist story and repertoire in service of the stated objective; do not invent a different audience or campaign goal.")
        + (audienceSegments.length ? " Validate these audience segments and their evidence status: " + audienceSegments.join("; ") + "." : "")
        + (differentiators.length ? " Test these proposed differentiators against researched peers: " + differentiators.join("; ") + "." : "")
        + (goals.length ? " Align the proposition to these stated goals: " + goals.join("; ") + "." : ""),
      measurable: "By day 14, approve a positioning statement and baseline plan tied to the objective (" + objective + ") and audience (" + intendedAudience + "); record the metric source and evidence status for each audience claim.",
      achievable: resources,
      relevant: "Advances the supplied objective (" + objective + ") for the intended audience (" + intendedAudience + ") without deriving demand or positioning from audio measurements.",
      timeBound: "Complete the objective-linked positioning and research brief within 14 days."
    },
    {
      window: "Days 15–30",
      specific: "Translate the approved positioning into a channel plan for the objective (" + objective + ") and stated audience (" + intendedAudience + "); prepare only the assets and channels listed in the campaign brief (" + campaignResources + "). Confirm rights and approvals before external use.",
      measurable: "By day 30, deliver only the approved assets and channel materials required for (" + objective + ") with a documented baseline for (" + intendedAudience + ").",
      achievable: resources,
      relevant: "Keeps asset production and channel selection aligned to the supplied objective, audience and confirmed resources.",
      timeBound: "Complete the briefed campaign toolkit and activation decision by day 30, aligned to " + releaseAnchor + "."
    },
    {
      window: "Days 31–60",
      specific: postRelease
        ? "Test the supplied campaign objective (" + objective + ") with the stated audience (" + intendedAudience + ") using only approved assets and channels in the brief. Before pitching or cutdown approval, complete recording identity, release-version, genre-lane and human-listening reviews."
        : "Execute only the briefed pre-release and release-window campaign actions for " + intendedAudience + " against the objective: " + objective + "; do not add unbudgeted channels or assets.",
      measurable: "Log each activation and attributable response against (" + objective + ") for (" + intendedAudience + "); compare with the supplied baseline and do not equate reach or placement with conversion." + (postRelease && marketing.identityConfidence !== "MATCHED" ? " Keep pitches and cutdown approvals on hold until recording identity, release version, genre lane and human listening review are complete." : ""),
      achievable: resources,
      relevant: "Tests whether the approved campaign actions advance the supplied objective with the intended audience; it does not infer demand from audio or metadata.",
      timeBound: "Complete the objective and audience learning review by day 60."
    },
    {
      window: "Days 61–90",
      specific: postRelease && marketing.identityConfidence !== "MATCHED"
        ? "Hold external pitching, cutdowns and partner outreach for the objective " + objective + " until recording identity, release version, genre lane and human-listening reviews are complete; use only the briefed resources for evidence gathering."
        : "Review results against the stated objective (" + objective + ") and intended audience (" + intendedAudience + "); retain only the channels, assets and partner opportunities supported by measured responses.",
      measurable: "By day 90, compare source-attributed outcomes with (" + objective + ") and response from (" + intendedAudience + "); document evidence gaps and a go/hold decision before scaling.",
      achievable: resources,
      relevant: "Makes the next-cycle decision accountable to the stated objective, intended audience and observed results rather than assumed commercial outcomes.",
      timeBound: "Document the objective-led next-cycle decision, owners and evidence gaps by day 90."
    }
  ];
}
export function classifyMarketingContext(evidenceValue: unknown, generatedAt?: string): MarketingContext {
  return resolveMarketingLifecycle({ evidence: record(evidenceValue), generatedAt });
}
export function buildReconciledArIntelligence(input: {
  evidence?: Record<string, unknown>;
  sonicDna?: Record<string, unknown> | null;
  assessment?: Record<string, unknown>;
  tonalResolution?: unknown;
  tempoResolution?: Record<string, unknown> | null;
  generatedAt?: string;
}): ReconciledArIntelligence {
  const evidence = record(input.evidence), audio = record(input.sonicDna), assessment = record(input.assessment);
  const explicitTonalResolution = record(input.tonalResolution);
  const audioTonalResolution = record(audio.tonalResolution);
  const harmonicTonalResolution = record(record(audio.harmonicFeatures).tonalResolution);
  // Merge partial projections while retaining a separately persisted operator
  // review when the top-level machine resolver payload does not carry it.
  const tonalResolution = { ...harmonicTonalResolution, ...audioTonalResolution, ...explicitTonalResolution };
  const reviewedTonalSource = [explicitTonalResolution, audioTonalResolution, harmonicTonalResolution].find(source => {
    const review = record(source.humanReview);
    return review.source === "operator_review" && Boolean(text(review.tonic))
      && (review.mode === "major" || review.mode === "minor");
  });
  if (reviewedTonalSource) tonalResolution.humanReview = reviewedTonalSource.humanReview;
  const hasCanonicalTonalResolution = Object.keys(tonalResolution).length > 0;
  const humanKeyReview = record(tonalResolution.humanReview);
  const humanKeyReviewed = humanKeyReview.source === "operator_review"
    && Boolean(text(humanKeyReview.tonic) && (humanKeyReview.mode === "major" || humanKeyReview.mode === "minor"));
  const canonicalKeyConfirmed = tonalResolution.status === "CONFIRMED" && Boolean(text(tonalResolution.tonic) && text(tonalResolution.mode));
  const canonicalKey = humanKeyReviewed
    ? [text(humanKeyReview.tonic), text(humanKeyReview.mode)].filter(Boolean).join(" ")
    : [text(tonalResolution.tonic), text(tonalResolution.mode)].filter(Boolean).join(" ");
  const release = releaseDateStatus(evidence, input.generatedAt);
  const marketingContext = classifyMarketingContext(evidence, input.generatedAt);
  const commercial = verifiedCommercialEvidence(evidence);
  const signal = signalHeuristics(audio, assessment);
  const signalFinding = signal.findings.find(value =>
    !humanKeyReviewed || !/(?:competing key readings|too close to assign one key|(?:song )?key (?:candidate|reading)|tonal cent(?:re|er))/i.test(value),
  );
  const conflicts = Array.isArray(record(evidence.reconciliation).conflicts) ? record(evidence.reconciliation).conflicts as unknown[] : [];
  const conflictText = conflicts.map(value => record(value)).map(item => {
    const field = text(item.field) ?? "metadata";
    const values = Array.isArray(item.values) ? item.values.map(text).filter(Boolean).join(" vs ") : "conflicting source values";
    return field + ": " + values;
  }).filter(Boolean);
  const genreClassification=record(audio.genreClassification);
  const providerGenre=text(genreClassification.primaryGenre)??(Array.isArray(genreClassification.genres)?text(record(genreClassification.genres[0]).label):null);
  const sourceGenre=text(evidence.genre)??"";
  const genre = sourceGenre || providerGenre || list(audio.genreContext)[0] || "";
  const genreBasis = sourceGenre ? "source-returned recording genre cue" : "provisional audio-derived genre candidate";
  const reconciliation = record(evidence.reconciliation);
  const reconciledGenreFields = Array.isArray(reconciliation.reconciledRecordingFields)
    ? reconciliation.reconciledRecordingFields
    : Array.isArray(reconciliation.reconciledFields) ? reconciliation.reconciledFields : [];
  const genreMatched = reconciledGenreFields.includes("genre");
  const structureSource = Array.isArray(audio.vocalArrangementAnalysis) ? audio.vocalArrangementAnalysis : record(audio.vocalArrangementAnalysis).inferredSections;
  const structure = Array.isArray(structureSource) ? structureSource.map(value => {
    const item = record(value);
    return [text(item.label ?? item.name), finite(item.startSeconds) ? item.startSeconds + "s" : null].filter(Boolean).join(" at ");
  }).filter(Boolean) : [];
  const hookEvidence = list(audio.flaggedMoments).length > 0 || Array.isArray(audio.flaggedMoments) && audio.flaggedMoments.length > 0 || signal.detectedTransitions.length > 0;
  const gaps = releaseGaps(evidence);
  const artistMarket = record(evidence.artistMarketContext);
  const artistPosition = text(artistMarket.positioningStatement);
  const audienceSegments = (Array.isArray(artistMarket.audienceSegments) ? artistMarket.audienceSegments : [])
    .map(value => record(value)).map(item => {
      const label = text(item.label ?? item.segment);
      const status = text(item.status) ?? "hypothesis";
      return label ? label + " (" + status + ")" : null;
    }).filter((value): value is string => Boolean(value)).slice(0, 5);
  const territoryResearch = (Array.isArray(artistMarket.territoryResearch) ? artistMarket.territoryResearch : [])
    .map(value => record(value)).map(item => [text(item.territory), text(item.basis ?? item.status)].filter(Boolean).join(" — "))
    .filter(Boolean).slice(0, 5);
  const differentiators = list(artistMarket.differentiators).filter(cleanPlaceholder).slice(0, 5);
  const hasCanonicalTempoResolution = input.tempoResolution !== undefined && input.tempoResolution !== null;
  const canonicalTempoBpm = hasCanonicalTempoResolution && finite(input.tempoResolution?.value) ? Number(input.tempoResolution?.value) : null;
  const tempoConfirmed = hasCanonicalTempoResolution ? canonicalTempoBpm !== null : isReliableTempo(audio as Parameters<typeof isReliableTempo>[0]);
  const tempoReading = hasCanonicalTempoResolution ? canonicalTempoBpm : finite(audio.bpm) ? Number(audio.bpm) : null;
  const keyConfirmed = canonicalKeyConfirmed || (!hasCanonicalTonalResolution && isReliableKey(audio));
  const keyReading = humanKeyReviewed ? canonicalKey : canonicalKeyConfirmed ? canonicalKey : hasCanonicalTonalResolution ? null : [text(audio.key), text(audio.mode)].filter(Boolean).join(" ");
  const relativeMinor = text(humanKeyReview.relativeMinor);
  const tonalCandidates = Array.isArray(tonalResolution.candidates)
    ? tonalResolution.candidates.map(value => record(value)).filter(item => text(item.tonic) && (item.mode === "major" || item.mode === "minor")).slice(0, 3)
    : [];
  const tonalDetail = humanKeyReviewed
    ? "Human-reviewed song key: " + canonicalKey + (relativeMinor ? "; relative minor " + relativeMinor + " minor" : "") + ". The signal-only tonal estimator remains provisional; the reviewed key is the report's human-approved reference, not a direct machine confirmation."
    : canonicalKeyConfirmed
      ? "Tonal centre " + canonicalKey + " is confirmed across " + (finite(tonalResolution.validWindowCount) ? tonalResolution.validWindowCount + " analysis windows" : "the analyzed windows")
        + (finite(tonalResolution.windowAgreement) ? " with " + Math.round(tonalResolution.windowAgreement * 100) + "% window agreement" : "")
        + (tonalCandidates.length > 1 ? "; the nearest competing colour is " + text(tonalCandidates[1]!.tonic) + " " + text(tonalCandidates[1]!.mode) + ", so arrangement and melody should be judged against the confirmed centre rather than assuming every section is harmonically static." : ".")
      : tonalCandidates.length
        ? "The leading tonal candidate is " + text(tonalCandidates[0]!.tonic) + " " + text(tonalCandidates[0]!.mode) + ", but it remains provisional; " + list(tonalResolution.reasonCodes).join(", ").replace(/_/g, " ").toLowerCase() + ". Do not use it as a confirmed pitch reference."
        : "No reliable tonal centre is available; avoid key-dependent transposition or harmony claims.";
  const keyAnswer = humanKeyReviewed
    ? "Human-reviewed song key: " + canonicalKey + (relativeMinor ? "; relative minor " + relativeMinor + " minor." : ".")
    : keyConfirmed ? "Confirmed key: " + (keyReading ?? "not available") + "." : "Key is not confirmed.";
  const tempoAlternatives = Array.isArray(input.tempoResolution?.octaveAlternatives)
    ? input.tempoResolution!.octaveAlternatives.filter(finite).filter(value => value !== tempoReading)
    : Array.isArray(audio.tempoOctaveAlternatives) ? (audio.tempoOctaveAlternatives as unknown[]).filter(finite) : [];
  const tempoDetail = tempoConfirmed && tempoReading !== null
    ? "The working pulse is " + tempoReading + " BPM" + (tempoAlternatives.length ? " with supported half/double-time readings at " + tempoAlternatives.join(" and ") + " BPM" : "")
      + (finite(input.tempoResolution?.windowAgreement) ? "; window agreement is " + Math.round(Number(input.tempoResolution!.windowAgreement) * 100) + "%" : "")
      + ". Use the pulse as a creative and programming descriptor, not a proxy for energy, danceability or audience demand."
    : "Tempo is not sufficiently stable to set a definitive groove or programming brief.";
  const arrangementModel = record(record(audio.vocalArrangementAnalysis).arrangementAnalysis);
  const arrangementSections = Array.isArray(arrangementModel.sections) ? arrangementModel.sections.map(value => record(value)) : [];
  const arrangementTransitions = Array.isArray(arrangementModel.transitions) ? arrangementModel.transitions.map(value => record(value)) : [];
  const validArrangementSections = arrangementSections.filter(item => finite(item.startSeconds ?? item.startSec) && finite(item.endSeconds ?? item.endSec) && Number(item.endSeconds ?? item.endSec) > Number(item.startSeconds ?? item.startSec));
  const energyValues = validArrangementSections.map(item => item.relativeEnergy).filter(finite);
  const energyArc = energyValues.length >= 2
    ? (energyValues[energyValues.length - 1]! > energyValues[0]! + 0.08 ? "builds toward the later sections"
      : energyValues[energyValues.length - 1]! < energyValues[0]! - 0.08 ? "settles toward the ending"
      : "maintains a broadly level opening-to-ending energy")
    : null;
  const regionalContext = record(evidence.artistMarketContext);
  const regionalOrigins = [text(regionalContext.artistOrigin), text(regionalContext.baseCity), text(regionalContext.homeTerritory)].filter((value): value is string => Boolean(value));
  const regionalLanguages = list(regionalContext.languages ?? regionalContext.language);
  const regionalCultures = list(regionalContext.culturalContext ?? regionalContext.culturalReferences);
  const regionalScenes = list(regionalContext.sceneAffiliations ?? regionalContext.localScenes);
  const regionalFit = regionalOrigins.length || regionalLanguages.length || regionalCultures.length || regionalScenes.length
    ? "Regional fit hypothesis: " + [
      regionalOrigins.length ? "artist-origin context (" + regionalOrigins.join(", ") + ")" : null,
      regionalLanguages.length ? "language context (" + regionalLanguages.join(", ") + ")" : null,
      regionalCultures.length ? "cultural context (" + regionalCultures.join(", ") + ")" : null,
      regionalScenes.length ? "scene affiliation (" + regionalScenes.join(", ") + ")" : null,
      "proposed cultural/scene context only; no audience size or demand is inferred"
    ].filter(Boolean).join("; ") + "."
    : genre
      ? "Regional scene fit hypothesis: the " + genreBasis + " (" + genre + ") is a starting point for researching relevant regional scenes, local media, radio, live circuits and genre communities. This is a research direction, not a confirmed territory, artist audience, reach or demand; validate it with dated independent sources and the artist's strategy."
      : "No target territory is proposed because no usable genre or artist-market context was supplied. Obtain an approved artist brief and research relevant local scenes using dated independent sources; do not infer audience demand.";
  const answers = [
    { question: "1. What is the sonic and groove identity?", answer: [tempoConfirmed ? "Confirmed tempo: " + (tempoReading ?? "not available") + " BPM." : "Tempo is not confirmed.", humanKeyReviewed ? "" : keyAnswer, tempoDetail, humanKeyReviewed ? "" : tonalDetail, signal.vocalPresencePct !== null ? "Signal-derived vocal-band activity: " + signal.vocalPresencePct.toFixed(1) + "%." : "Vocal-band activity not analysed.", signal.vocalMedianF0Hz !== null ? "F0 candidate median: " + signal.vocalMedianF0Hz.toFixed(1) + " Hz." : "No reliable F0 candidate.", signalFinding].filter(Boolean).join(" ") },
    { question: "2. What is the hook and arrangement arc?", answer: validArrangementSections.length ? "The master yields " + validArrangementSections.length + " provisional sections across " + (finite(arrangementModel.durationSec) ? Math.round(arrangementModel.durationSec) + " seconds" : "the recording") + (energyArc ? "; the measured energy contour " + energyArc : "") + (arrangementTransitions.length ? "; " + arrangementTransitions.length + " detected transition(s), including " + arrangementTransitions.slice(0, 2).map(item => formatSeconds(Number(item.timestampSeconds ?? item.timeSec ?? 0)) + " " + (text(item.reason) ?? text(item.evidenceSummary) ?? "a measured section change")).join("; ") : "") + ". This describes master-level development; section roles remain provisional and the master alone does not establish conventional song-form labels. Human listening must identify the memorable hook or motif and judge whether the transitions create a satisfying payoff." : signal.inferredSections.length ? "Provisional sections: " + signal.inferredSections.slice(0, 3).map(item => item.label + " " + formatSeconds(item.startSeconds)).join("; ") + (signal.detectedTransitions.length ? ". " + signal.detectedTransitions.slice(0, 2).map(item => item.id + " " + formatSeconds(item.timestampSeconds) + " " + item.reason).join("; ") : "") + ". Confirm labels and hook impact by listening." : structure.length ? "Supplied structure markers: " + structure.join("; ") + ". Confirm hook recall and section impact by human listening." : hookEvidence ? "Timestamped moments were supplied; verify hook recall and arrangement arc by listening to those moments. No unprovided section labels are inferred." : "No validated section map or hook timestamps are available. Review the full master, annotate the strongest hook candidate and confirm section boundaries against measured transitions before selecting an excerpt." },
    { question: "3. Is the mix/master release-ready?", answer: "No mix/master release-readiness conclusion is supported. Before delivery, review true peak, loudness, dynamics, stereo translation and codec playback against the distributor specification, then obtain mastering approval; signal measurements alone do not certify quality." },
    { question: "4. Which musical genre descriptors should be tested?", answer: genreMatched
      ? "PROPOSED lane to test: " + genre + ". The supplied genre field is cross-checked; confirm the musical fit against the recording and verified references before pitching."
      : text(evidence.genre)
        ? "Supplied genre tag: " + genre + ". It is not corroborated across platform records, so use it only as a research cue; do not present it as a confirmed primary lane or audience classification."
        : providerGenre
          ? "A music-platform source returned the genre tag: " + providerGenre + ". It is not corroborated across platform records, so use it only as a research cue; do not present it as a confirmed primary lane or audience classification."
          : "No source-backed or audio-derived genre descriptor is available. Complete a human genre listening review against a verified reference set and corroborate any tags with independent catalogue sources before setting a repertoire lane." },
    { question: "5. Who is the intended audience and where is the market opportunity?", answer: [
      "Market context: " + marketingContext.lifecycle.replace("_", "-") + ". Regional-fit and audience evidence: ",
      regionalFit,
      artistPosition ? "Artist positioning: " + artistPosition : "Artist positioning is not supplied. Request an approved artist bio, creative proposition, goals and comparable repertoire before defining a positioning statement.",
      audienceSegments.length ? "Audience segments: " + audienceSegments.join("; ") + "." : "No audience segment is supported by the supplied record. Obtain platform-native audience data or conduct documented qualitative listener research before defining segments.",
      differentiators.length ? "Differentiators: " + differentiators.join("; ") + "." : "No differentiated creative feature is confirmed. After human listening, compare the recording with an approved reference set and document audible distinctions with timestamps before pitching.",
      territoryResearch.length ? "Territory research: " + territoryResearch.join("; ") + "." : "No observed territory priority or audience-performance evidence is established. Use the supplied genre and track characteristics to identify relevant local scenes for dated independent research, then validate any opportunity with the artist and local expertise; do not infer demand."
    ].join(" ") },
    { question: "6. What is the catalogue and release status?", answer: "Marketing lifecycle: " + marketingContext.lifecycle + " (DSP link " + (marketingContext.dspLinkSupplied ? "supplied" : "not supplied") + "; identity " + marketingContext.identityConfidence + "). Release date: " + release.verdict + " — " + release.date + " (" + release.context + "). " + (gaps.length ? "Open catalogue fields: " + gaps.join(", ") + "." : "No missing core catalogue fields were identified in the supplied record.") + (conflictText.length ? " Conflicts: " + conflictText.join("; ") + "." : "") },
    { question: "7. What is the positioning-led marketing plan?", answer: [
      artistPosition ? "Artist positioning: " + artistPosition : "",
      differentiators.length ? "Track-specific differentiators: " + differentiators.join("; ") + "." : "",
      audienceSegments.length ? "Audience segments: " + audienceSegments.join("; ") + "." : "",
      territoryResearch.length ? "Territory research: " + territoryResearch.join("; ") + "." : "",
      hasExecutableCampaignBrief(evidence) && list(record(assessment.promotionPlan).playlistCategories).filter(isTrackSpecificCampaignCopy).length ? "Proposed playlist research categories (not targets): " + list(record(assessment.promotionPlan).playlistCategories).filter(isTrackSpecificCampaignCopy).join("; ") + ". No playlist name, placement or curator relationship is asserted." : "",
      hasExecutableCampaignBrief(evidence) && list(record(assessment.promotionPlan).pitchingAngles).filter(isTrackSpecificCampaignCopy).length ? "Proposed pitching angles for internal review: " + list(record(assessment.promotionPlan).pitchingAngles).filter(isTrackSpecificCampaignCopy).join("; ") + "." : "",
      hasExecutableCampaignBrief(evidence) && list(record(assessment.promotionPlan).contentIdeas).filter(isTrackSpecificCampaignCopy).length ? "Proposed content concepts for artist and rights approval: " + list(record(assessment.promotionPlan).contentIdeas).filter(isTrackSpecificCampaignCopy).join("; ") + "." : ""
    ].filter(Boolean).join(" ") || "No positioning-led marketing plan is approved. Obtain artist objectives, audience context, rights-cleared assets and campaign resources, then prepare a sourced internal plan for approval." },
     { question: "8. What is the next market-strategy decision?", answer: (() => {
       const market=record(evidence.artistMarketContext);
       const hasArtistMarketEvidence=[
         market.positioningStatement,market.audienceSegments,market.differentiators,
         market.goals,market.objectives,market.territoryResearch,market.sceneAffiliations
       ].some(value=>Array.isArray(value)?value.some(item=>Boolean(text(item)??text(record(item).label))):Boolean(text(value)));
       return hasArtistMarketEvidence
         ? text(assessment.nextAction) || text(record(assessment.releaseStrategy).recommendation)
           || "Next decision: collect artist-approved positioning, objectives and territory context, then complete source-backed audience and scene research before considering market activation."
         : "Next decision: request the artist-approved positioning, objectives and audience context; then prepare a dated research brief. Hold external market activation until the evidence and approvals are recorded.";
     })() }
  ];
  const smartActions = buildSmartActions(release, evidence, marketingContext, !genreMatched);
  return { answers, releaseDate: release, marketingContext, marketVerdict: commercial ? "PERFORMANCE VERIFIED" : "PROPOSED", vocalCadence: signal, swot: buildSwot(assessment, evidence, marketingContext, smartActions), smartActions };
}
