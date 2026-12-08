import { isReliableKey, isReliableTempo } from "../evidence-guardrails.js";
import { resolveMarketingLifecycle } from "../../strategy/release-lifecycle.js";
export type ReleaseDateStatus = {
  verdict: "DETERMINED" | "UNVERIFIED";
  context: "POST-RELEASE" | "UPCOMING" | "RELEASE DATE NOT RECONCILED";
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
  const date = text(evidence.releaseDate) ?? "";
  const provenance = record(evidence.fieldProvenance);
  const reconciliation = record(evidence.reconciliation);
  const reconciledFields = Array.isArray(reconciliation.reconciledFields) ? reconciliation.reconciledFields : [];
  const source = text(provenance.releaseDate) ?? text(evidence.releaseDateSource) ?? "";
  const attributed = Boolean(source) && !/^(?:unknown|unavailable|unverified)$/i.test(source);
  const independentlyReconciled = reconciledFields.includes("releaseDate");
  if (!validCalendarDate(date) || !attributed || !independentlyReconciled) {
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
          reason: "Energy/novelty boundary",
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
      ?"Human-vocal presence is confirmed by listening review; vocal timing and register remain estimates, while performer identity and singer count are not assessed."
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
  const strengths = list(assessment.strengths).filter(cleanPlaceholder).filter(value => !technicalOrIdentity.test(value)).slice(0, 3);
  const risks = list(assessment.risks).filter(cleanPlaceholder).filter(value => !technicalOrIdentity.test(value)).slice(0, 3);
  const market = record(evidence.artistMarketContext);
  const opportunities = list(market.opportunities).filter(cleanPlaceholder).slice(0, 4);
  const threats = list(market.threats).filter(cleanPlaceholder).slice(0, 4);
  const fixture = evidence.fixture === true;
  const safeStrengths = fixture ? [] : strengths;
  const safeRisks = fixture ? [] : risks;
  return [
    { category: "Strengths", items: safeStrengths.length ? safeStrengths : ["Artist-specific strengths require a documented review of the artist's story, repertoire, identity and audience response."] },
    { category: "Weaknesses", items: safeRisks.length ? safeRisks : ["Artist-development priorities have not yet been established from the artist profile, repertoire and career goals."] },
    { category: "Opportunities", items: opportunities.length ? opportunities : marketing.lifecycle === "POST_RELEASE"
      ? ["[PROPOSED] POST-RELEASE — develop a positioning-led catalogue campaign around the artist's differentiators, audience relationship and documented response; select channels after audience and territory research."]
      : ["[PROPOSED] PRE-RELEASE — define the artist proposition, target audience, competitive lane and campaign objective before choosing channels, creative assets or promotional spend."] },
    { category: "Threats", items: threats.length ? threats : ["Competitive conditions, territory demand and partner fit have not yet been researched; do not treat genre labels or audio descriptors as proof of market demand."] }
  ];
}
function buildSmartActions(
  release: ReleaseDateStatus,
  evidence: UnknownRecord,
  marketing: MarketingContext,
  gates: { humanReviewConfirmed: boolean; genreMatched: boolean }
): SmartAction[] {
  const releaseAnchor = release.verdict === "DETERMINED"
    ? "the reconciled " + release.date + " release"
    : "the release date once independently reconciled";
  const gaps = releaseGaps(evidence);
  const postRelease = marketing.lifecycle === "POST_RELEASE";
  const identityGate = marketing.identityConfidence === "MATCHED"
    ? "Use the matched DSP/ISRC record as the catalogue anchor; independently check remaining fields."
    : "Keep catalogue identity, recording-code mapping, version and release details pending until reconciled.";
  const campaignBlockers = [
    marketing.identityConfidence !== "MATCHED" ? "recording identity and release-version mapping" : "",
    !gates.genreMatched ? "genre and curator-lane corroboration" : "",
    !gates.humanReviewConfirmed ? "human listening review of the hook, vocal presence and section labels" : "",
  ].filter(Boolean);
  const campaignReady = campaignBlockers.length === 0;
  return [
    {
      window: "Days 1–14",
      specific: postRelease
        ? "Audit the supplied DSP destination, catalogue availability, recording/version mapping and source-backed metadata. " + identityGate
        : "Prepare the release record for distribution: confirm artist, track/version, ISRC, UPC, label, rights, approved master and target release date before delivery.",
      measurable: postRelease
        ? "Log the supplied DSP URL, lookup outcome and source for every identity field; record catalogue availability and any missing or conflicting fields without inferring performance."
        : "Create a delivery checklist with a named source and owner for every required metadata and rights field; leave unknown values pending rather than inventing them.",
      achievable: "Use the submitted master, supplied links and available provider/distributor records; do not require paid tooling or external audio workers.",
      relevant: postRelease
        ? "Establishes what is actually live and which catalogue facts can safely support post-release decisions."
        : "Makes the recording release-ready without treating an absent DSP link as proof of online non-existence.",
      timeBound: "Complete the relevant identity and readiness register by day 14; open fields: " + (gaps.join(", ") || "none recorded") + "."
    },
    {
      window: "Days 15–30",
      specific: postRelease
        ? "Review live DSP presentation, metadata accuracy, approved artwork, credits, links and available source-attributed performance baselines; correct documented catalogue gaps."
        : "Complete rights, ownership, approved-master, artwork, distributor delivery and metadata checks for " + releaseAnchor + "; prepare the EPK and platform-specific pitch materials.",
      measurable: postRelease
        ? "Record verified platform destinations and metadata corrections; capture dated baseline metrics only where provider reports are available and mark unavailable telemetry explicitly."
        : "Attach dated evidence for each required gate, prepare platform-specific pitch copy and record submission deadlines; do not claim delivery or pitching is complete without evidence.",
      achievable: "Assign one owner per missing document or correction and escalate only unresolved items.",
      relevant: postRelease
        ? "Improves the accuracy and discoverability of an existing catalogue entry without inventing placement or engagement."
        : "Prevents premature pitching or spend against an uncleared or incorrectly mapped release.",
      timeBound: "Close or formally hold each gate by day 30."
    },
    {
      window: "Days 31–60",
      specific: postRelease
        ? campaignReady
          ? "Select the strongest human-reviewed hook, produce rights-approved short-form and visual cutdowns, and re-pitch best-fit curator/lane targets using matched catalogue metadata."
          : "Resolve " + campaignBlockers.join(", ") + " before approving excerpts, cutdowns or curator pitching; keep the campaign in research and preparation."
        : "Complete the pre-release pitch and creator-seeding plan only after rights, identity and delivery gates are cleared; human-review inferred vocal activity and section changes before approving excerpts.",
      measurable: postRelease
        ? campaignReady
          ? "Prepare 3 distinct hook-led cutdowns, verify available ISRC/UPC and release metadata fields, and submit a documented re-pitch to 5 corroborated lane-matched targets; record attributable responses only."
          : "Record the identity, genre and listening-review decisions with their sources; keep pitches and cutdown approvals on hold until every blocker is closed."
        : "Document eligible submission routes and deadlines only after the recording identity and musical lane are supported; record a human-listening decision for every proposed excerpt.",
      achievable: "Use the submitted master and existing analysis; no stem-separation service or paid tooling is required.",
      relevant: "Turns provisional signal observations into human-approved creative and evidence-led campaign actions.",
      timeBound: "Complete the campaign-readiness or post-release test log by day 60."
    },
    {
      window: "Days 61–90",
      specific: postRelease
        ? campaignReady
          ? "Compound documented catalogue momentum with one approved catalyst drop (alternate visual, live/acoustic excerpt, remix/feature or creator activation), then re-pitch only lanes showing documented response."
          : "Do not activate or scale the campaign while " + campaignBlockers.join(", ") + " remain open; close the evidence gates and document a go / hold decision."
        : "Execute the release-window campaign when delivery and rights gates are cleared: coordinate launch assets, creator activation and follow-up pitching; otherwise hold the release plan and close remaining blockers.",
      measurable: postRelease
        ? campaignReady
          ? "Run 1 approved catalyst activation, complete 2 evidence-led follow-up rounds, and compare source-attributed saves, listeners, streams or conversions against a dated baseline; mark missing telemetry unavailable."
          : "Record the final go / hold decision, owner, source evidence and each outstanding blocker; do not report campaign outcomes unless activation is approved."
        : "Record delivery confirmation, pitch outcomes and campaign execution evidence; establish a dated post-release baseline only after provider data becomes available.",
      achievable: "Use platform-native exports and approved campaign assets; do not estimate missing results.",
      relevant: "Keeps pre-release work focused on a controlled launch and post-release work focused on verified catalogue growth.",
      timeBound: "Document the decision, owner and evidence still required by day 90."
    }
  ];
}
export function classifyMarketingContext(evidenceValue: unknown, _generatedAt?: string): MarketingContext {
  return resolveMarketingLifecycle({ evidence: record(evidenceValue) });
}
export function buildReconciledArIntelligence(input: {
  evidence?: Record<string, unknown>;
  sonicDna?: Record<string, unknown> | null;
  assessment?: Record<string, unknown>;
  generatedAt?: string;
}): ReconciledArIntelligence {
  const evidence = record(input.evidence), audio = record(input.sonicDna), assessment = record(input.assessment);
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
  const humanReview = record(assessment.humanVocalReview);
  const humanReviewConfirmed = humanReview.status === "CONFIRMED"
    && humanReview.scope === "human_vocal_presence" && humanReview.source === "USER_REVIEW";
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
  const market = commercial ? "PERFORMANCE VERIFIED — a source and reporting-period backed commercial metric is present; interpret only the metric actually supplied." : "PROPOSED — no verified commercial telemetry supports a performance verdict, audience-demand claim or forecast.";
  const tempoConfirmed = isReliableTempo(audio as Parameters<typeof isReliableTempo>[0]);
  const keyConfirmed = isReliableKey(audio);
  const answers = [
    { question: "1. What is the sonic and groove identity?", answer: [tempoConfirmed ? "Confirmed tempo: " + audio.bpm + " BPM." : "Tempo is not confirmed.", keyConfirmed ? "Confirmed key: " + text(audio.key) + " " + text(audio.mode) + "." : "Key is not confirmed.", signal.vocalPresencePct !== null ? "Signal-derived vocal-band activity: " + signal.vocalPresencePct.toFixed(1) + "%." : "Vocal-band activity not analysed.", signal.vocalMedianF0Hz !== null ? "F0 candidate median: " + signal.vocalMedianF0Hz.toFixed(1) + " Hz." : "No reliable F0 candidate.", signal.findings[0]].filter(Boolean).join(" ") },
    { question: "2. What is the hook and arrangement arc?", answer: signal.inferredSections.length ? "Provisional sections: " + signal.inferredSections.slice(0, 3).map(item => item.label + " " + formatSeconds(item.startSeconds)).join("; ") + (signal.detectedTransitions.length ? ". " + signal.detectedTransitions.slice(0, 2).map(item => item.id + " " + formatSeconds(item.timestampSeconds) + " " + item.reason).join("; ") : "") + ". Confirm labels by listening." : structure.length ? "Supplied structure markers: " + structure.join("; ") + ". Confirm hook recall and section impact by human listening." : hookEvidence ? "Timestamped moments were supplied; verify hook recall and arrangement arc by listening to those moments. No unprovided section labels are inferred." : "No validated structure or hook timestamps were supplied; hook recall and arrangement arc require human listening." },
    { question: "3. Is the mix/master release-ready?", answer: "Technical descriptors can describe the submitted signal, but they do not certify mastering quality. Check clipping, translation, balance, distortion and destination delivery specifications with a human engineer; rights and approved-master gates remain separate." },
    { question: "4. Which primary and adjacent genre lanes should be tested?", answer: genreMatched
      ? "PROPOSED lane to test: " + genre + ". The supplied genre field is cross-checked; confirm the musical fit against the recording and verified references before pitching."
      : text(evidence.genre)
        ? "Supplied genre tag: " + genre + ". It is not corroborated across platform records, so use it only as a research cue; do not present it as a confirmed primary lane or audience classification."
        : providerGenre
          ? "A music-platform source returned the genre tag: " + providerGenre + ". It is not corroborated across platform records, so use it only as a research cue; do not present it as a confirmed primary lane or audience classification."
          : "No source-backed primary genre is available. Keep lane selection open until provider records and listening review support a working direction." },
    { question: "5. Who is the intended audience and where is the opportunity?", answer: [
      artistPosition ? "Artist positioning: " + artistPosition : "Artist positioning has not yet been supplied; develop it from the artist's story, repertoire, point of view, goals and competitive context.",
      audienceSegments.length ? "Audience segments: " + audienceSegments.join("; ") + "." : "Audience segments are not yet defined. Research fan communities and use artist-owned or platform-native analytics to distinguish observed listeners from hypotheses.",
      differentiators.length ? "Differentiators: " + differentiators.join("; ") + "." : "Differentiation needs to be articulated against researched comparable artists; do not infer it from BPM, key or spectral descriptors.",
      territoryResearch.length ? "Territory research: " + territoryResearch.join("; ") + "." : "Territory priorities remain a research question until comparable listener, ticketing, sales or community evidence is available."
    ].join(" ") },
    { question: "6. What is the catalogue and release status?", answer: "Marketing lifecycle: " + marketingContext.lifecycle + " (DSP link " + (marketingContext.dspLinkSupplied ? "supplied" : "not supplied") + "; identity " + marketingContext.identityConfidence + "). Release date: " + release.verdict + " — " + release.date + " (" + release.context + "). " + (gaps.length ? "Open catalogue fields: " + gaps.join(", ") + "." : "No missing core catalogue fields were identified in the supplied record; verify all values against distributor records.") + (conflictText.length ? " Conflicts: " + conflictText.join("; ") + "." : "") },
    { question: "7. What is the positioning-led marketing plan?", answer: [
      marketingContext.lifecycle + " campaign: ",
      artistPosition ? "Use the approved artist proposition as the campaign's central narrative: " + artistPosition : "First establish the artist proposition and the audience problem, need or cultural context the release is intended to serve.",
      differentiators.length ? "Build press, DSP and creator narratives around these differentiators: " + differentiators.join("; ") + "." : "Develop distinct narrative pillars, visual direction and platform-native content from the artist's story and repertoire.",
      audienceSegments.length ? "Prioritize the supplied audience segments and match each to channels and calls to action: " + audienceSegments.join("; ") + "." : "Research audience segments before choosing channels or promotional spend.",
      territoryResearch.length ? "Use this territory research as a starting point, not an unsupported market ranking: " + territoryResearch.join("; ") + "." : "Research territories using source-attributed audience, ticketing, media and scene evidence.",
      "Set objectives and KPIs before activation; report campaign outcomes only from attributable sources."
    ].join(" ") },
    { question: "8. What is the next decision trigger?", answer: marketingContext.lifecycle === "PRE_RELEASE"
      ? "Proceed to distribution and pre-release pitching when recording identity, rights, delivery and approved-master checks are evidenced; then establish a provider-backed baseline after release."
      : "Proceed with catalogue-specific promotion only after the recording identity and release version are supported by matching source records; keep open identity fields, playlist placement and commercial metrics out of campaign claims." }
  ];
  return { answers, releaseDate: release, marketingContext, marketVerdict: commercial ? "PERFORMANCE VERIFIED" : "PROPOSED", vocalCadence: signal, swot: buildSwot(assessment, evidence, marketingContext), smartActions: buildSmartActions(release, evidence, marketingContext, { humanReviewConfirmed, genreMatched }) };
}
