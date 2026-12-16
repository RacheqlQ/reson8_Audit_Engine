import { isReliableKey, isReliableTempo } from "../evidence-guardrails.js";
import { resolveMarketingLifecycle } from "../../strategy/release-lifecycle.js";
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
  const releaseDateProvenance = record(provenance.releaseDate);
  const rawSource = text(evidence.releaseDateSource)
    ?? text(provenance.releaseDate)
    ?? text(releaseDateProvenance.source)
    ?? text(releaseDateProvenance.provider)
    ?? "";
  const directAttribution = Boolean(rawSource)
    && !/^(?:unknown|unavailable|unverified|not_supplied|reconciled_tracks|catalogue|catalog|source_returned)$/i.test(rawSource);
  const sourceRecords = [...(Array.isArray(evidence.metadataSources) ? evidence.metadataSources : []),
    ...(Array.isArray(evidence.catalogSources) ? evidence.catalogSources : [])].map(record);
  const dateClaims = sourceRecords.flatMap(item => {
    const provider = text(item.platform) ?? text(item.provider) ?? text(item.source);
    const date = (text(item.releaseDate) ?? text(record(item.metadata).releaseDate)
      ?? text(record(item.catalogMetadata).releaseDate) ?? "").slice(0, 10);
    return provider && validCalendarDate(date)
      && !/^(?:reconciled_tracks|catalogue|catalog|source_returned|unknown|unavailable)$/i.test(provider)
      ? [{ provider, date, day: Date.parse(date + "T00:00:00.000Z") / 86_400_000 }]
      : [];
  });
  const dateSpreadDays = dateClaims.length > 1
    ? (Math.max(...dateClaims.map(item => item.day)) - Math.min(...dateClaims.map(item => item.day)))
    : 0;
  // DSP release/availability dates can differ by up to two calendar days because
  // territory delivery and ingestion are not simultaneous. Keep each claim visible,
  // but do not turn that small difference into an identity/version conflict.
  const sourceClaimsUsable = dateClaims.length > 0 && dateSpreadDays <= 2;
  const evidenceDate = text(evidence.releaseDate) && validCalendarDate(text(evidence.releaseDate)!) ? text(evidence.releaseDate)! : "";
  const date = evidenceDate || dateClaims[0]?.date || "";
  const evidenceDateDay = evidenceDate ? Date.parse(evidenceDate + "T00:00:00.000Z") / 86_400_000 : null;
  const evidenceDateAligned = evidenceDateDay === null || !sourceClaimsUsable
    || dateClaims.some(item => Math.abs(item.day - evidenceDateDay) <= 2);
  const attributed = directAttribution || (sourceClaimsUsable && evidenceDateAligned);
  const source = sourceClaimsUsable
    ? [...new Set(dateClaims.map(item => item.provider))].join(" + ")
    : rawSource.toLowerCase() === "apple_music" ? "Apple Music"
    : rawSource.toLowerCase() === "musicbrainz" ? "MusicBrainz"
    : rawSource.toLowerCase() === "id3" ? "ID3"
    : rawSource.replace(/[_-]+/g, " ").replace(/(^|[ _-])([a-z])/g, (_match, prefix, letter) => prefix + letter.toUpperCase());
  if (!validCalendarDate(date) || !attributed || (dateClaims.length > 1 && dateSpreadDays > 2)) {
    return { verdict: "UNVERIFIED", context: "RELEASE DATE NOT RECONCILED", date: "Date not reconciled", source: "Source not reconciled" };
  }
  const auditDate = typeof generatedAt === "string" ? generatedAt.slice(0, 10) : "";
  const auditValid = validCalendarDate(auditDate);
  return {
    verdict: "DETERMINED",
    context: auditValid && date < auditDate ? "POST-RELEASE" : "UPCOMING",
    date,
    source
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
function buildSwot(assessment: UnknownRecord, evidence: UnknownRecord, marketing: MarketingContext): SwotItem[] {
  const technicalOrIdentity = /(?:\bBPM\b|tempo|tonal centre|key reading|spectral|loudness|RMS|vocal-band|signal-derived|ISRC|UPC|metadata parity|reconciliation|release date conflict)/i;
  const strengths = [...new Set(list(assessment.strengths).filter(cleanPlaceholder).filter(value => !technicalOrIdentity.test(value)))].slice(0, 10);
  const risks = [...new Set(list(assessment.risks).filter(cleanPlaceholder).filter(value => !technicalOrIdentity.test(value)))].slice(0, 10);
  const market = record(evidence.artistMarketContext);
  const opportunities = list(market.opportunities).filter(cleanPlaceholder).slice(0, 4);
  const threats = list(market.threats).filter(cleanPlaceholder).slice(0, 4);
  const fixture = evidence.fixture === true;
  const safeStrengths = fixture ? [] : strengths;
  const safeRisks = fixture ? [] : risks;
  return [
    { category: "Strengths", items: safeStrengths },
    { category: "Weaknesses", items: safeRisks },
    { category: "Opportunities", items: opportunities.length ? opportunities : marketing.lifecycle === "POST_RELEASE"
      ? [marketing.identityConfidence !== "MATCHED"
        ? "[PROPOSED] POST-RELEASE — develop the positioning-led catalogue campaign only after recording identity, release version and genre lane are corroborated and the recording has received human listening review; keep pitching and cutdown approvals on hold until those gates close."
        : "[PROPOSED] POST-RELEASE — develop a positioning-led catalogue campaign around the artist's differentiators, audience relationship and documented response; select channels after audience and territory research."]
      : ["[PROPOSED] PRE-RELEASE — define the artist proposition, target audience, competitive lane and campaign objective before choosing channels, creative assets or promotional spend."] },
    { category: "Threats", items: threats }
  ];
}
function buildSmartActions(
  release: ReleaseDateStatus,
  evidence: UnknownRecord,
  marketing: MarketingContext,
): SmartAction[] {
  const artistMarket = record(evidence.artistMarketContext);
  const positioning = text(artistMarket.positioningStatement);
  const audienceSegments = (Array.isArray(artistMarket.audienceSegments) ? artistMarket.audienceSegments : [])
    .map(value => record(value)).map(item => text(item.label ?? item.segment)).filter((value): value is string => Boolean(value)).slice(0, 5);
  const differentiators = list(artistMarket.differentiators).filter(cleanPlaceholder).slice(0, 5);
  const goals = list(artistMarket.goals ?? artistMarket.objectives).filter(cleanPlaceholder).slice(0, 4);
  const resources = text(artistMarket.resources) ?? "Use only confirmed team capacity, approved assets and available campaign resources; do not assume a budget.";
  const postRelease = marketing.lifecycle === "POST_RELEASE";
  const releaseAnchor = release.verdict === "DETERMINED" ? "the documented release schedule" : "the release schedule once confirmed";
  return [
    {
      window: "Days 1–14",
      specific: (positioning
        ? "Validate the supplied artist proposition against repertoire, artist goals, audience evidence and the competitive scene; sharpen the differentiators and agree the campaign objective."
        : "Develop the artist proposition from the artist's story, repertoire, point of view, career goals and cultural/scene context; define primary and secondary audience hypotheses before choosing campaign tactics.")
        + (audienceSegments.length ? " Validate these audience segments and their evidence status: " + audienceSegments.join("; ") + "." : "")
        + (differentiators.length ? " Test these proposed differentiators against researched peers: " + differentiators.join("; ") + "." : "")
        + (goals.length ? " Align the proposition to these stated goals: " + goals.join("; ") + "." : ""),
      measurable: "Produce one approved positioning statement, 2–3 audience segments labelled observed or hypothesis, 3–5 researched comparables with a reason for each comparison, and one measurable campaign objective.",
      achievable: resources,
      relevant: "Creates the strategic foundation for channel, content, press, DSP and partnership choices instead of deriving a market position from audio measurements or catalogue fields.",
      timeBound: "Complete the positioning and research brief within the first 14 days."
    },
    {
      window: "Days 15–30",
      specific: "Translate the positioning into a channel plan: artist biography and EPK, visual direction, content pillars, DSP/press pitch narrative, creator/community targets and relevant live or partner opportunities. Confirm rights and approvals before external use.",
      measurable: "Prepare an approved EPK and visual brief, 3 repeatable content pillars, a researched and individually qualified partner/media/creator shortlist, platform-specific pitch copy and a KPI baseline plan.",
      achievable: resources,
      relevant: "Connects the artist's differentiators to the audiences and channels most likely to understand the proposition; campaign scale must match confirmed capacity.",
      timeBound: "Complete the campaign toolkit and activation decision by day 30, aligned to " + releaseAnchor + "."
    },
    {
      window: "Days 31–60",
      specific: postRelease
        ? "Run a focused post-release positioning test: activate the strongest approved narrative and platform-native content, re-engage existing listeners, and test a small number of researched creator, media, live or curator relationships. Before any pitching or cutdown approval, complete recording identity review, release-version review, genre-lane corroboration and human listening review."
        : "Execute the pre-release and release-window campaign: sequence artist-story content, platform-native assets, eligible DSP submissions, press/creator outreach and direct fan communication around " + releaseAnchor + ".",
      measurable: "Log each activation, audience segment, channel, asset, cost if supplied, partner response and attributable outcome. Compare observed engagement with the dated baseline; do not report reach or placement as conversion." + (postRelease && marketing.identityConfidence !== "MATCHED" ? " Keep pitches and cutdown approvals on hold until recording identity, release version, genre lane and human listening review are complete." : ""),
      achievable: "Use approved assets, existing channels and confirmed team capacity; expand only when a relevant audience response is documented.",
      relevant: "Tests whether the positioning and campaign message connect with the intended audience, rather than treating signal measurements or metadata matches as evidence of demand.",
      timeBound: "Complete the first campaign learning review by day 60."
    },
    {
      window: "Days 61–90",
      specific: postRelease && marketing.identityConfidence !== "MATCHED"
        ? "Do not activate or scale external pitching, cutdowns or partner outreach until recording identity, release version, genre lane and human listening review are complete; continue only low-risk audience and positioning research."
        : "Review campaign and audience evidence, refine the artist proposition and channel mix, deepen the strongest fan/community relationships, and pursue only the partner or territory opportunities supported by the results.",
      measurable: "Deliver a post-campaign review covering audience growth and engagement by source, content performance, partner responses, territory evidence, rights/asset status and the next-cycle decisions. Record a final go / hold decision before expanding any external activity; keep missing metrics unavailable.",
      achievable: "Use platform-native analytics, artist-owned records and documented partner responses; do not estimate missing results or assume commercial conversion.",
      relevant: "Turns campaign learning into a repeatable artist-development and market-entry plan, with decisions tied to observed audience behaviour and the artist's goals.",
      timeBound: "Document the next-cycle strategy, owners and evidence gaps by day 90."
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
  const tonalResolution = record(input.tonalResolution ?? record(audio.harmonicFeatures).tonalResolution ?? audio.tonalResolution);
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
  const conflicts = Array.isArray(record(evidence.reconciliation).conflicts) ? record(evidence.reconciliation).conflicts as unknown[] : [];
  const conflictText = conflicts.map(value => record(value)).map(item => {
    const field = text(item.field) ?? "metadata";
    const values = Array.isArray(item.values) ? item.values.map(text).filter(Boolean).join(" vs ") : "conflicting source values";
    return field + ": " + values;
  }).filter(Boolean);
  const genreClassification=record(audio.genreClassification);
  const providerGenre=text(genreClassification.primaryGenre)??(Array.isArray(genreClassification.genres)?text(record(genreClassification.genres[0]).label):null);
  const genre = text(evidence.genre) ?? providerGenre ?? text(record(assessment.aAndRPositioning).primaryLane) ?? list(audio.genreContext)[0] ?? "a lane hypothesis to validate";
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
    ? "Human-reviewed key: " + canonicalKey + (relativeMinor ? "; relative minor " + relativeMinor + " minor." : ".")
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
  const genreEvidencePresent = Boolean(text(evidence.genre) || providerGenre);
  const afroSoulCue = genreEvidencePresent && /afro[ -]?(?:soul|r&b|rb|fusion)|afrobeats/i.test(genre);
  const regionalFit = regionalOrigins.length || regionalLanguages.length || regionalCultures.length || regionalScenes.length
    ? "Regional fit hypothesis: " + [
      regionalOrigins.length ? "artist-origin context (" + regionalOrigins.join(", ") + ")" : null,
      regionalLanguages.length ? "language context (" + regionalLanguages.join(", ") + ")" : null,
      regionalCultures.length ? "cultural context (" + regionalCultures.join(", ") + ")" : null,
      regionalScenes.length ? "scene affiliation (" + regionalScenes.join(", ") + ")" : null,
      "test the recording's sonic lane against those scenes through local tastemakers, comparable releases, radio/media and live-community research; this is cultural/scene relevance, not proof of audience size or demand"
    ].filter(Boolean).join("; ") + "."
    : afroSoulCue
      ? "Regional fit hypothesis: the Afro Soul/Afro-R&B cue makes contemporary West African soul scenes and diaspora-facing African-soul programming useful first research contexts. Validate against local releases and tastemakers; this is repertoire fit, not audience-demand evidence."
      : "Regional fit hypothesis cannot yet be assigned responsibly: artist origin, language, cultural references and scene affiliations are not present in the supplied evidence. Keep territory selection open rather than guessing from the master or genre tag.";
  const answers = [
    { question: "1. What is the sonic and groove identity?", answer: [tempoConfirmed ? "Confirmed tempo: " + (tempoReading ?? "not available") + " BPM." : "Tempo is not confirmed.", keyAnswer, tempoDetail, tonalDetail, signal.vocalPresencePct !== null ? "Signal-derived vocal-band activity: " + signal.vocalPresencePct.toFixed(1) + "%." : "Vocal-band activity not analysed.", signal.vocalMedianF0Hz !== null ? "F0 candidate median: " + signal.vocalMedianF0Hz.toFixed(1) + " Hz." : "No reliable F0 candidate.", signal.findings[0]].filter(Boolean).join(" ") },
    { question: "2. What is the hook and arrangement arc?", answer: validArrangementSections.length ? "The master yields " + validArrangementSections.length + " provisional sections across " + (finite(arrangementModel.durationSec) ? Math.round(arrangementModel.durationSec) + " seconds" : "the recording") + (energyArc ? "; the measured energy contour " + energyArc : "") + (arrangementTransitions.length ? "; " + arrangementTransitions.length + " detected transition(s), including " + arrangementTransitions.slice(0, 2).map(item => formatSeconds(Number(item.timestampSeconds ?? item.timeSec ?? 0)) + " " + (text(item.reason) ?? text(item.evidenceSummary) ?? "a measured section change")).join("; ") : "") + ". This describes master-level development; section roles remain provisional and the master alone does not establish conventional song-form labels. Human listening must identify the memorable hook or motif and judge whether the transitions create a satisfying payoff." : signal.inferredSections.length ? "Provisional sections: " + signal.inferredSections.slice(0, 3).map(item => item.label + " " + formatSeconds(item.startSeconds)).join("; ") + (signal.detectedTransitions.length ? ". " + signal.detectedTransitions.slice(0, 2).map(item => item.id + " " + formatSeconds(item.timestampSeconds) + " " + item.reason).join("; ") : "") + ". Confirm labels and hook impact by listening." : structure.length ? "Supplied structure markers: " + structure.join("; ") + ". Confirm hook recall and section impact by human listening." : hookEvidence ? "Timestamped moments were supplied; verify hook recall and arrangement arc by listening to those moments. No unprovided section labels are inferred." : "No validated structure or hook timestamps were supplied; hook recall and arrangement arc require human listening." },
    { question: "3. Is the mix/master release-ready?", answer: "Technical descriptors can describe the submitted signal, but they do not certify mastering quality. Check clipping, translation, balance, distortion and destination delivery specifications with a human engineer; rights and approved-master gates remain separate." },
    { question: "4. Which musical genre descriptors should be tested?", answer: genreMatched
      ? "PROPOSED lane to test: " + genre + ". The supplied genre field is cross-checked; confirm the musical fit against the recording and verified references before pitching."
      : text(evidence.genre)
        ? "Supplied genre tag: " + genre + ". It is not corroborated across platform records, so use it only as a research cue; do not present it as a confirmed primary lane or audience classification."
        : providerGenre
          ? "A music-platform source returned the genre tag: " + providerGenre + ". It is not corroborated across platform records, so use it only as a research cue; do not present it as a confirmed primary lane or audience classification."
          : "No source-backed primary genre is available. Keep lane selection open until provider records and listening review support a working direction." },
    { question: "5. Who is the intended audience and where is the market opportunity?", answer: [
      "Regional fit hypothesis; audience hypotheses, not analytics. " + marketingContext.lifecycle.replace("_", "-") + " market opportunity: ",
      regionalFit,
      artistPosition ? "Artist positioning: " + artistPosition : "Artist positioning has not yet been supplied; develop it from the artist's story, repertoire, point of view, goals and competitive context.",
      audienceSegments.length ? "Audience segments: " + audienceSegments.join("; ") + "." : "Audience segments are not yet defined. Research fan communities and use artist-owned or platform-native analytics to distinguish observed listeners from hypotheses.",
      differentiators.length ? "Differentiators: " + differentiators.join("; ") + "." : "Differentiation needs to be articulated against researched comparable artists; do not infer it from BPM, key or spectral descriptors.",
      territoryResearch.length ? "Territory research: " + territoryResearch.join("; ") + "." : "Territory priorities remain a research question until comparable listener, ticketing, sales or community evidence is available."
    ].join(" ") },
    { question: "6. What is the catalogue and release status?", answer: "Marketing lifecycle: " + marketingContext.lifecycle + " (DSP link " + (marketingContext.dspLinkSupplied ? "supplied" : "not supplied") + "; identity " + marketingContext.identityConfidence + "). Release date: " + release.verdict + " — " + release.date + " (" + release.context + "). " + (gaps.length ? "Open catalogue fields: " + gaps.join(", ") + "." : "No missing core catalogue fields were identified in the supplied record; verify all values against distributor records.") + (conflictText.length ? " Conflicts: " + conflictText.join("; ") + "." : "") },
    { question: "7. What is the positioning-led marketing plan?", answer: [
      marketingContext.lifecycle.replace("_", "-") + " campaign: deliver an approved one-page EPK, short/long artist biographies, press images, visual treatment and three repeatable content formats. ",
      artistPosition ? "Anchor the assets and campaign narrative to the approved artist proposition: " + artistPosition : "Build the proposition from the artist's point of view, repertoire and cultural context before finalizing the campaign narrative.",
      differentiators.length ? "Build press, DSP and creator narratives around these differentiators: " + differentiators.join("; ") + "." : "Build three distinct story pillars from the artist's point of view, strongest repertoire moments and cultural context; commission a visual identity that makes those pillars recognizable across cover art, press images and short-form video.",
      audienceSegments.length ? "Prioritize the supplied audience segments and match each to channels and calls to action: " + audienceSegments.join("; ") + "." : "Research 2–3 audience hypotheses from artist-owned analytics, comparable releases and relevant scene communities; label each as a hypothesis until platform or ticketing data confirms it.",
      territoryResearch.length ? "Use this territory research as a starting point, not an unsupported market ranking: " + territoryResearch.join("; ") + "." : "Build a territory shortlist only after comparing source-attributed listener, ticketing, media and community evidence; do not infer demand from genre or audio measurements.",
      "Deliver an approved one-page EPK, short and long artist biographies, press images, visual treatment, three repeatable content formats, a source-checked DSP pitch and a qualified press/creator shortlist. Human-listen to the recording and secure approval of the hook before pitching or cutdowns. Set KPIs before activation and report outcomes only from attributable sources."
    ].join(" ") },
    { question: "8. What is the next market-strategy decision?", answer: artistPosition && audienceSegments.length
      ? "Approve a focused campaign test against the stated positioning and audience segments; define the baseline, channel, creative asset, owner and decision threshold before activation. Expand only when attributable response supports it."
      : "Working A&R direction: use the source-returned genre only as a research cue; develop the artist proposition and audience and territory hypotheses from evidence. Approve the EPK, human-listen to the recording and secure a human-approved hook before pitching; shortlist editorial DSP lanes by repertoire fit; prepare three visual/content treatments and a qualified press/creator list. Pilot only after rights and identity clearance." }
  ];
  return { answers, releaseDate: release, marketingContext, marketVerdict: commercial ? "PERFORMANCE VERIFIED" : "PROPOSED", vocalCadence: signal, swot: buildSwot(assessment, evidence, marketingContext), smartActions: buildSmartActions(release, evidence, marketingContext) };
}
