import {
  buildPredictiveTrendResult,
  type MarketObservation,
  type SonicFeatureVector,
} from "../../intelligence/predictive-trend-engine.js";
import { CURATED_REGIONAL_CONTEXT_REFERENCES, INITIAL_REGIONAL_POCKET_COVERAGE } from "../../intelligence/regional-pocket-profiles.js";
import { isReliableTempo } from "../evidence-guardrails.js";

type RecordValue = Record<string, unknown>;
export type RegionalMarketVisual = { territory: string; city?: string; cityPoint?: readonly [number, number]; metric: string; status: string; kind?: "OBSERVED" | "PREDICTED_CULTURAL_FIT" | "RESEARCH_COVERAGE"; growthRate: number | null; acceleration: number | null; concentrationShare: number | null; observationCount: number; basis?: string[]; sourceTitle?: string; sourceUrl?: string };
const RESEARCH_COVERAGE_REGIONS = ["North America", "United States", "United Kingdom", "Latin America", "Europe", "Africa", "MENA", "Asia-Pacific"] as const;
function researchCoverageVisuals(): RegionalMarketVisual[] {
  return RESEARCH_COVERAGE_REGIONS.map(territory => ({
    territory,
    metric: "research_coverage",
    status: "RESEARCH_COVERAGE_ONLY",
    kind: "RESEARCH_COVERAGE" as const,
    growthRate: null,
    acceleration: null,
    concentrationShare: null,
    observationCount: 0,
    basis: ["Broad atlas coverage only; no track-specific cultural match has been established."],
  }));
}
type OutlookBlock = { label: string; value: string; provenance: string; marketVisuals?: RegionalMarketVisual[] };
type PredictiveOutlookInput = { generatedAt: string; sonicDna: unknown; evidence?: unknown; assessment?: unknown; vocalAndSectionPageData?: unknown; marketObservations?: readonly MarketObservation[] };
const record = (value: unknown): RecordValue =>
  value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const clean = (value: unknown): string => typeof value === "string" ? value.trim() : "";

function intervalRatio(values: unknown[], duration: number): number | undefined {
  if (!(duration > 0)) return undefined;
  const sorted = values.map(record)
    .filter((item) => finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
    .map((item) => ({ start: Math.max(0, Number(item.startSeconds)), end: Math.min(duration, Number(item.endSeconds)) }))
    .filter((item) => item.end > item.start)
    .sort((left, right) => left.start - right.start);
  if (!sorted.length) return undefined;
  let total = 0;
  let start = sorted[0]!.start;
  let end = sorted[0]!.end;
  for (const item of sorted.slice(1)) {
    if (item.start <= end) end = Math.max(end, item.end);
    else { total += end - start; start = item.start; end = item.end; }
  }
  total += end - start;
  return Math.max(0, Math.min(1, total / duration));
}

function linearSlope(values: unknown[]): number | undefined {
  const points = values.map(record)
    .filter((item) => finite(item.timeSeconds) && finite(item.value))
    .map((item) => ({ x: Number(item.timeSeconds), y: Number(item.value) }));
  if (points.length < 3) return undefined;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const denominator = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
  if (denominator <= 0) return undefined;
  return points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0) / denominator;
}

function averageEnergyInSections(
  energy: unknown[],
  sections: unknown[],
  expression: RegExp,
): number | undefined {
  const ranges = sections.map(record).filter((section) =>
    expression.test(clean(section.label ?? section.displayLabel ?? section.role)) &&
    finite(section.startSeconds) && finite(section.endSeconds) && Number(section.endSeconds) > Number(section.startSeconds)
  );
  const selected = energy.map(record).filter((point) =>
    finite(point.timeSeconds) && finite(point.value) &&
    ranges.some((section) => Number(point.timeSeconds) >= Number(section.startSeconds) &&
      Number(point.timeSeconds) <= Number(section.endSeconds))
  );
  if (!selected.length) return undefined;
  return selected.reduce((sum, point) => sum + Number(point.value), 0) / selected.length;
}

function measuredAudioFeatures(input: {
  sonicDna: unknown;
  vocalAndSectionPageData?: unknown;
}): SonicFeatureVector {
  const sonic = record(input.sonicDna);
  const rhythm = record(sonic.rhythmFeatures);
  const vocal = record(sonic.vocalFeatures);
  const arrangement = record(sonic.vocalArrangementAnalysis ?? input.vocalAndSectionPageData);
  const arrangementAnalysis = record(arrangement.arrangementAnalysis);
  const sections = array(arrangementAnalysis.sections).length
    ? array(arrangementAnalysis.sections)
    : array(arrangement.inferredSections);
  const energy = array(sonic.energyOverTime);
  const duration = finite(sonic.durationSeconds) ? sonic.durationSeconds : 0;
  const features: SonicFeatureVector = {};

  if (finite(sonic.bpm) && isReliableTempo(sonic as Parameters<typeof isReliableTempo>[0])) {
    features.tempoBpm = sonic.bpm;
  }
  if (finite(sonic.spectralCentroidHz)) features.spectralCentroidHz = sonic.spectralCentroidHz;
  if (finite(sonic.spectralBandwidthHz)) features.spectralBandwidthHz = sonic.spectralBandwidthHz;

  const activity = array(vocal.vocalActivityIntervals).length
    ? array(vocal.vocalActivityIntervals)
    : array(arrangement.vocalActivityIntervals);
  const vocalRatio = intervalRatio(activity, duration);
  if (vocalRatio !== undefined) features.vocalActivityRatio = vocalRatio;

  const slope = linearSlope(energy);
  if (slope !== undefined) features.energyArcSlope = slope;

  const chorus = averageEnergyInSections(energy, sections, /chorus/i);
  const verse = averageEnergyInSections(energy, sections, /verse/i);
  if (chorus !== undefined && verse !== undefined) features.chorusEnergyLiftDb = chorus - verse;

  const firstHook = sections.map(record)
    .filter((section) => /chorus/i.test(clean(section.label ?? section.displayLabel ?? section.role)) && finite(section.startSeconds))
    .sort((left, right) => Number(left.startSeconds) - Number(right.startSeconds))[0];
  if (firstHook && finite(firstHook.startSeconds)) features.hookEntrySeconds = firstHook.startSeconds;

  // Rhythm-density and low-band ratios are deliberately omitted: the current
  // canonical analyzer does not persist those measurements.
  void rhythm;
  return features;
}

function formatMetric(value: number, suffix = ""): string {
  return Number(value.toFixed(2)).toString() + suffix;
}

function artistPositioningBlock(input: { evidence?: unknown; assessment?: unknown; sonicDna?: unknown }): string {
  const evidence = record(input.evidence);
  const assessment = record(input.assessment);
  const artist = record(evidence.artistDevelopmentContext ?? assessment.artistDevelopmentContext);
  const artistMarket = record(evidence.artistMarketContext ?? assessment.artistMarketPositioning);
  const positioning = record(assessment.aAndRPositioning);
  const audio = record(input.sonicDna);
  const genreClassification = record(audio.genreClassification);
  const sourceGenre = clean(evidence.genre) || clean(genreClassification.primaryGenre);
  const proposition = clean(artist.positioningStatement ?? artistMarket.positioningStatement ?? artistMarket.statement ?? assessment.creativeIdentity);
  const rationale = clean(positioning.rationale);
  const proposedLane = clean(positioning.primaryLane);
  const adjacent = array(positioning.adjacentLanes).map(clean).filter(Boolean).filter(value => value.toLowerCase() !== proposedLane.toLowerCase()).slice(0, 2);
  const goals = array(artist.artistGoals ?? artist.goals ?? evidence.artistGoals).map(clean).filter(Boolean).slice(0, 3);
  const repertoire = array(artist.repertoire ?? evidence.repertoire).map(value => typeof value === "string" ? value.trim() : clean(record(value).title ?? record(value).description)).filter(Boolean).slice(0, 3);
  const careerStage = clean(artist.careerStage ?? evidence.careerStage);
  const lines: string[] = [];

  if (evidence.fixture === true) {
    lines.push("ARTIST PROFILE: Synthetic renderer data is excluded; no artist-specific positioning or development conclusion is made from this fixture.");
    lines.push("REVIEW REQUIRED: Use a real artist profile, approved repertoire and human listening review before making A&R or market decisions.");
    return lines.join("\n");
  }

  lines.push(proposition
    ? "CREATIVE PROPOSITION · A&R HYPOTHESIS: " + proposition
    : "CREATIVE PROPOSITION: Not established. The artist story, point of view and approved creative identity were not supplied; do not infer them from one recording.");
  if (sourceGenre) lines.push("RECORDING GENRE CUE: " + sourceGenre + " is a source-returned recording descriptor; it is not, by itself, a complete artist identity or proof of audience demand.");
  if (proposedLane && proposedLane.toLowerCase() !== sourceGenre.toLowerCase()) {
    lines.push("PROPOSED REPERTOIRE LANE: " + proposedLane + (adjacent.length ? " · adjacent comparisons to test: " + adjacent.join(" / ") : "") + ". Treat as an A&R hypothesis and validate against the wider catalogue.");
  } else if (adjacent.length) {
    lines.push("ADJACENT REPERTOIRE COMPARISONS: " + adjacent.join(" / ") + ". These are listening references, not audience or popularity claims.");
  }
  if (rationale) lines.push("A&R RATIONALE: " + rationale);
  if (goals.length || careerStage) lines.push("ARTIST CONTEXT: " + (careerStage ? "career stage " + careerStage : "career stage not supplied") + (goals.length ? " · goals: " + goals.join("; ") : " · artist goals not supplied") + ".");
  else lines.push("ARTIST CONTEXT: Career stage, artist goals, team capacity and intended development path were not supplied; do not infer deal readiness.");
  if (repertoire.length) lines.push("REPERTOIRE CONTEXT: " + repertoire.join("; ") + ".");
  else lines.push("REPERTOIRE EVIDENCE: One recording cannot establish catalogue depth, consistency or the artist's repeatable strengths; review a representative catalogue before artist-level conclusions.");
  return lines.join("\n");
}


function releaseMaturityLine(evidence: unknown, generatedAt: string): string {
  const metadata = record(evidence);
  if (metadata.fixture === true) return "RELEASE MATURITY: NOT ASSESSED — synthetic fixture data is excluded from release interpretation.";
  const releaseDate = clean(metadata.releaseDate);
  if (!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(releaseDate)) {
    return releaseDate
      ? "RELEASE MATURITY: NOT ESTABLISHED — the supplied release date is not a valid calendar date."
      : "RELEASE MATURITY: NOT ESTABLISHED — no release date was supplied.";
  }
  const reportDate = new Date(generatedAt);
  const suppliedDate = new Date(releaseDate.slice(0, 10) + "T00:00:00.000Z");
  if (Number.isNaN(reportDate.getTime()) || Number.isNaN(suppliedDate.getTime())) {
    return "RELEASE MATURITY: NOT ESTABLISHED — report or release date could not be interpreted.";
  }
  const reportDay = Date.UTC(reportDate.getUTCFullYear(), reportDate.getUTCMonth(), reportDate.getUTCDate());
  const releaseDay = Date.UTC(suppliedDate.getUTCFullYear(), suppliedDate.getUTCMonth(), suppliedDate.getUTCDate());
  const days = Math.floor((reportDay - releaseDay) / 86_400_000);
  if (days < 0) return "RELEASE MATURITY: PRE-RELEASE — the supplied release date is " + Math.abs(days) + " day(s) after the report date. Confirm the date before finalising campaign timing.";
  if (days <= 7) return "RELEASE MATURITY: EARLY RELEASE WINDOW — " + days + (days === 1 ? " day" : " days") + " since the supplied release date. A short reporting history is expected; missing telemetry is not evidence of weak demand. Begin with artist-owned response tests and compare equivalent reporting windows.";
  if (days <= 30) return "RELEASE MATURITY: EARLY POST-RELEASE WINDOW — " + days + " days since the supplied release date. Build comparable observations before describing momentum; missing data is not evidence of weak demand.";
  return "RELEASE MATURITY: CATALOGUE WINDOW — " + days + " days since the supplied release date. Assess current catalogue activity separately from launch-week performance.";
}

function matchedRegionalContextReferences(sonicDna: unknown, evidence: unknown, assessment?: unknown) {
  if (record(evidence).fixture === true) return [];
  const dna = record(sonicDna);
  const evidenceRecord = record(evidence);
  const assessmentRecord = record(assessment);
  const normalize = (value: unknown) => clean(value).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const explicitTags = (...values: unknown[]) => values.flatMap((value) =>
    Array.isArray(value) ? value : typeof value === "string" ? [value] : []
  ).map(normalize).filter(Boolean);
  const evidenceGenre = clean(evidenceRecord.genre);
  const classifiedGenre = clean(record(dna.genreClassification).primaryGenre);
  const genreTags = evidenceGenre
    ? explicitTags(evidenceGenre)
    : classifiedGenre
      ? explicitTags(classifiedGenre)
      : explicitTags(dna.genreContext, dna.genre, dna.primaryGenre, dna.genreTags, dna.subgenres);
  const languageTags = explicitTags(
    dna.languages,
    dna.languageTags,
    dna.primaryLanguage,
    dna.lyricLanguage,
    dna.language,
    evidenceRecord.languages,
    evidenceRecord.languageTags,
    evidenceRecord.primaryLanguage,
    evidenceRecord.language,
    evidenceRecord.lyricLanguage,
  );
  // Only explicit artist-profile fields are considered. Artist display names
  // are deliberately excluded: a name is not reliable evidence of heritage.
  const artistContext = record(evidenceRecord.artistDevelopmentContext
    ?? evidenceRecord.artistProfile
    ?? assessmentRecord.artistDevelopmentContext
    ?? assessmentRecord.artistProfile);
  const artistMarket = record(evidenceRecord.artistMarketContext
    ?? assessmentRecord.artistMarketPositioning);
  const artistIdentityTags = explicitTags(
    artistContext.nationality, artistContext.nationalities,
    artistContext.country, artistContext.countryOfOrigin, artistContext.originCountry, artistContext.homeCountry,
    artistContext.artistOrigin, artistContext.origin, artistContext.culturalBackground, artistContext.heritage,
    artistContext.diaspora, artistContext.artistIdentity, artistContext.identity,
    artistMarket.nationality, artistMarket.country, artistMarket.countryOfOrigin, artistMarket.originCountry,
    artistMarket.artistOrigin, artistMarket.culturalBackground, artistMarket.heritage, artistMarket.diaspora,
    artistMarket.artistIdentity,
    evidenceRecord.artistNationality, evidenceRecord.artistOrigin, evidenceRecord.artistCountry,
    evidenceRecord.artistCulturalBackground, evidenceRecord.artistHeritage, evidenceRecord.artistIdentity,
  );
  const matches = (terms: readonly string[], tags: string[]) => terms.some((term) => {
    const normalized = normalize(term);
    if (!normalized) return false;
    // Match complete normalized phrases in either direction so supplied values
    // such as "Nigerian Pidgin English" can match curated "Nigerian Pidgin"
    // without relying on exact field formatting or unsafe substring matches.
    return tags.some(tag => (" " + tag + " ").includes(" " + normalized + " ") ||
      (" " + normalized + " ").includes(" " + tag + " "));
  });
  return CURATED_REGIONAL_CONTEXT_REFERENCES.flatMap((reference) => {
    const matchedBy: string[] = [];
    if (matches(reference.matchTerms, genreTags)) matchedBy.push("genre");
    if (reference.languageMatchTerms?.length && matches(reference.languageMatchTerms, languageTags)) matchedBy.push("language");
    if (reference.artistMatchTerms?.length && matches(reference.artistMatchTerms, artistIdentityTags)) matchedBy.push("artist identity");
    // A genre label alone identifies a listening lineage, not a track-specific
    // cultural fit. Require at least one independent identity or language signal
    // in addition to the genre match before placing a cultural-fit marker.
    if (!matchedBy.includes("language") && !matchedBy.includes("artist identity")) return [];
    const matchedTerm = [
      ...reference.matchTerms.filter(term => matches([term], genreTags)),
      ...(reference.languageMatchTerms ?? []).filter(term => matches([term], languageTags)),
      ...(reference.artistMatchTerms ?? []).filter(term => matches([term], artistIdentityTags)),
    ][0];
    return [{
      ...reference,
      city: undefined,
      cityPoint: undefined,
      matchBasis: matchedBy.join(" + ") + " supplied: " + matchedTerm,
    }];
  });
}

function conditionalRegionalHypotheses(sonicDna: unknown, evidence: unknown, assessment?: unknown): string[] {
  return matchedRegionalContextReferences(sonicDna, evidence, assessment).map((reference) =>
    reference.territory + " — " + reference.genreLane + ". Match basis: " + reference.matchBasis + ". " + reference.context +
    " Source: " + reference.sourceTitle + " (" + reference.sourceUrl + ")."
  );
}

function regionalMarketBlock(result: ReturnType<typeof buildPredictiveTrendResult>, context: { evidence: unknown; generatedAt: string; sonicDna: unknown; assessment?: unknown }): string {
  const releaseLine = releaseMaturityLine(context.evidence, context.generatedAt);
  const hypotheses = conditionalRegionalHypotheses(context.sonicDna, context.evidence, context.assessment);
  if (!result.marketMomentum.length) {
    const fallbackLines = [
      "MARKET MOMENTUM: UNSCORED. No attributable regional performance observations were supplied; audience size, growth, acceleration and territory concentration are not established.",
      "MARKET SELECTION: No territory is recommended from a genre label or audio similarity alone. Use the artist's approved identity, language, lyrical/cultural context, distribution access and local scene research to decide where a test is relevant.",
      "VALIDATION: Establish a dated baseline from artist-owned or platform-native reporting. Record source, territory, metric, sample and comparable observation windows before ranking markets or allocating spend."
    ];
    if (hypotheses.length) {
      fallbackLines.push("PREDICTED CULTURAL-FIT MARKETS — CONDITIONAL TERRITORY HYPOTHESES (PROPOSED RESEARCH ONLY; NOT OBSERVED AUDIENCE ACTIVITY):", ...hypotheses);
    }
    fallbackLines.unshift(releaseLine);
    return fallbackLines.join("\n");
  }
  const lines = result.marketMomentum.slice(0, 5).map((item) => {
    if (item.status !== "OBSERVED" || item.growthRate === null || item.acceleration === null) {
      const concentration = item.regionalConcentrationShare === null
        ? " · geographic concentration unavailable (matched, sample-qualified snapshots required)"
        : " · " + (item.regionalConcentrationScope === "CITY" ? "city share within territory " : "territory share ") +
          formatMetric(item.regionalConcentrationShare * 100, "%") +
          " · concentration index " + formatMetric(item.regionalConcentrationIndex ?? 0);
      return item.territory + (item.city ? " / " + item.city : "") + " · VELOCITY UNSCORED · " +
        item.observationCount + " usable observations" + concentration + " · " + item.limitations.join(" ");
    }
    const windows = item.observationProvenance;
    const first = windows[0];
    const last = windows[windows.length - 1];
    const windowText = first && last ? " · window " + first.periodStart.slice(0, 10) + " to " + last.periodEnd.slice(0, 10) : "";
    const observedText = last ? " · last observed " + last.observedAt.slice(0, 10) : "";
    const sampleText = windows.every((entry) => entry.sampleSize !== undefined)
      ? " · sample sizes " + windows.map((entry) => entry.sampleSize).join("/")
      : " · sample-size evidence limited";
    const outperformance = item.regionalOutperformance === null
      ? " · no comparable global baseline"
      : " · outperformance " + formatMetric(item.regionalOutperformance * 100, " pp");
    return item.territory + (item.city ? " / " + item.city : "") + " · " + item.metric +
      " growth " + formatMetric(item.growthRate * 100, "%") +
      " · acceleration " + formatMetric(item.acceleration * 100, " pp") +
      " · persistence " + (item.persistentGrowth ? "positive across both intervals" : "not persistent") +
      outperformance +
      (item.regionalConcentrationShare === null
        ? " · geographic concentration unavailable"
        : " · " + (item.regionalConcentrationScope === "CITY" ? "city share within territory " : "territory share ") +
          formatMetric(item.regionalConcentrationShare * 100, "%") +
          " · concentration index " + formatMetric(item.regionalConcentrationIndex ?? 0)) +
      windowText + observedText + sampleText +
      " · source " + item.sources.join(", ") + ".";
  });
  const contextLines = [releaseLine];
  if (hypotheses.length) contextLines.push("PREDICTED CULTURAL-FIT MARKETS (PROPOSED RESEARCH ONLY; NOT OBSERVED AUDIENCE ACTIVITY):", ...hypotheses);
  return contextLines.join("\n") + "\nEXTERNAL MARKET OBSERVATIONS. " + lines.join("\n") +
    (result.marketMomentum.length > 5 ? "\nAdditional observed groups are retained in the source telemetry record." : "");
}

function breakoutBlock(result: ReturnType<typeof buildPredictiveTrendResult>): string {
  const lines = [
    "BREAKOUT FORECAST: UNAVAILABLE. No validated forecast model exists; no breakout probability or forecast horizon is reported.",
    "Sonic pocket alignment is not a demand signal and must not be presented as proof of popularity, streams, audience size or breakout probability.",
  ];
  if (result.regionalOpportunities.length) {
    lines.push("Evidence-supported regional tests (not forecasts): " + result.regionalOpportunities.slice(0, 3).map((item) =>
      item.rank + ". " + item.territory + (item.city ? " / " + item.city : "") +
      " · " + item.pocketName + " · observed " + item.metric + " growth " + formatMetric(item.growthRate * 100, "%")
    ).join("; ") + ".");
  } else {
    lines.push("No territory can be ranked for demand without comparable market observations. In the absence of telemetry, provide conditional opportunity hypotheses from measured audio, language, cultural context and artist identity; never turn the global research-coverage list into a demand ranking.");
  }
  if (result.crossBorderOpportunities.length) {
    lines.push("Cross-border research: " + result.crossBorderOpportunities.map((item) =>
      item.pocketName + " across " + item.territories.join(", ") + " — proposed for further validation only."
    ).join("; "));
  }
  return lines.join("\n");
}

function formatTrackTimestamp(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return String(Math.floor(whole / 60)).padStart(2, "0") + ":" + String(whole % 60).padStart(2, "0");
}

function recordingLedCreativeOpportunity(input: {
  evidence?: unknown;
  sonicDna?: unknown;
  vocalAndSectionPageData?: unknown;
}): string {
  if (record(input.evidence).fixture === true) return "";
  const audio = record(input.sonicDna);
  const durationSeconds = audio.durationSeconds;
  if (audio.provenance !== "uploaded_audio_master" || typeof durationSeconds !== "number" || !finite(durationSeconds) || durationSeconds < 12) return "";
  const arrangement = record(audio.vocalArrangementAnalysis ?? input.vocalAndSectionPageData);
  const analysis = record(arrangement.arrangementAnalysis);
  const sections = array(analysis.sections).length ? array(analysis.sections) : array(arrangement.inferredSections);
  const usable = sections.map(record).filter(section =>
    typeof (section.label ?? section.displayLabel ?? section.role) === "string" &&
    finite(section.startSeconds) && finite(section.endSeconds) &&
    section.startSeconds >= 0 && section.endSeconds > section.startSeconds &&
    section.endSeconds <= durationSeconds + 1
  ).sort((left, right) => Number(left.startSeconds) - Number(right.startSeconds));
  if (!usable.length) return "";
  const roleLabel = (section: RecordValue) => clean(section.label ?? section.displayLabel ?? section.role);
  const semanticSections = usable.filter(section => !/^section\s*\d+$/i.test(roleLabel(section)));
  const sequence = semanticSections.slice(0, 8).map(section =>
    roleLabel(section) + " " + formatTrackTimestamp(Number(section.startSeconds)) +
    "–" + formatTrackTimestamp(Number(section.endSeconds))
  );
  const firstChorus = semanticSections.find(section => /chorus/i.test(roleLabel(section)));
  const firstVerse = semanticSections.find(section => /verse/i.test(roleLabel(section)));
  const allHumanReviewed = usable.every(section => /human|reviewed|confirmed/i.test(clean(section.provenance ?? section.labelSource ?? section.source)));
  const confidenceNote = allHumanReviewed
    ? "The supplied section annotations are marked human-reviewed."
    : "Treat these machine-derived section roles as provisional and confirm each boundary by listening.";
  const transitionNote = firstVerse && firstChorus
    ? "The first mapped Verse-to-Chorus transition begins at " + formatTrackTimestamp(Number(firstChorus.startSeconds)) +
      "; audition the lead-in and the first 10–15 seconds after that boundary before selecting a campaign excerpt or proposing an edit."
    : firstChorus
      ? "The first mapped Chorus begins at " + formatTrackTimestamp(Number(firstChorus.startSeconds)) +
        "; audition its lead-in and opening passage before selecting an excerpt."
      : "No Chorus role is established in the supplied section map; identify the strongest repeatable musical moment by listening rather than relabelling another section as a hook.";
  const structureSummary = sequence.length
    ? "The uploaded-master analysis maps these candidate song-form regions: " + sequence.join(" · ") + "."
    : "The uploaded-master analysis separates " + usable.length + " candidate regions at " +
      usable.slice(0, 8).map(section => formatTrackTimestamp(Number(section.startSeconds))).join(", ") +
      (usable.length > 8 ? " and additional boundaries" : "") +
      "; song-form roles are not established, so do not label these regions Verse, Chorus or Hook without listening review.";
  const actionableReview = sequence.length
    ? transitionNote
    : "Audition the opening, each detected boundary and the closing passage against the approved master; note where the groove, vocal/instrumental balance or energy materially changes, then approve only audible role labels and excerpt in/out points.";
  return "RECORDING-LED CREATIVE OPPORTUNITY: " + structureSummary +
    " " + confidenceNote + " " + actionableReview +
    " This supports a timestamped listening and excerpt-selection task; it does not establish lyrical meaning, melody quality, hook memorability or audience response.";
}

function recommendationsBlock(
  culturalReferences: readonly ((typeof CURATED_REGIONAL_CONTEXT_REFERENCES)[number] & { matchBasis: string })[],
  input: { evidence?: unknown; assessment?: unknown; sonicDna?: unknown; vocalAndSectionPageData?: unknown },
  marketEvidenceAvailable: boolean,
): string {
  const evidence = record(input.evidence);
  const assessment = record(input.assessment);
  const audio = record(input.sonicDna);
  const fixture = evidence.fixture === true;
  const promotion = fixture ? {} : record(assessment.promotionPlan ?? assessment.releaseStrategy);
  const sourceGenre = clean(evidence.genre) || clean(record(audio.genreClassification).primaryGenre);
  const creativeIdentity = fixture ? "" : clean(assessment.creativeIdentity);
  const strengths = (fixture ? [] : array(assessment.strengths)).map(clean)
    .filter(value => value.length >= 20
      && !/fixture|synthetic test|not supplied|not provided/i.test(value)
      // Metadata reconciliation belongs on the identity page, not in the
      // creative-strength list for A&R positioning.
      && !/\b(?:metadata|catalog(?:ue)? identity|recording identity|ISRC|UPC|release date|provider records?)\b/i.test(value)
    ).slice(0, 3);
  const risks = (fixture ? [] : array(assessment.risks)).map(clean)
    .filter(value => value.length >= 20 && !/fixture|synthetic test|not supplied|not provided/i.test(value)).slice(0, 3);
  const playlistCategories = array(promotion.playlistCategories).map(clean).filter(Boolean).slice(0, 4);
  const pitchingAngles = array(promotion.pitchingAngles).map(clean)
    .filter(value => value && !/fixture|synthetic test/i.test(value)).slice(0, 2);
  const contentIdeas = array(promotion.contentIdeas).map(clean)
    .filter(value => value && !/fixture|synthetic test/i.test(value)).slice(0, 3);
  const career = fixture ? {} : record(evidence.artistDevelopmentContext ?? assessment.artistDevelopmentContext);
  const artistGoals = array(career.artistGoals ?? career.goals ?? evidence.artistGoals).map(clean).filter(Boolean).slice(0, 3);
  const careerStage = clean(career.careerStage ?? evidence.careerStage);
  const repertoire = array(career.repertoire ?? evidence.repertoire)
    .map(value => typeof value === "string" ? value.trim() : clean(record(value).title ?? record(value).description))
    .filter(Boolean).slice(0, 3);
  const partner = fixture ? {} : record(assessment.labelPartnerFit);
  const partnerCriteria = array(partner.criteriaToDemonstrate).map(clean).filter(Boolean).slice(0, 2);
  const lines: string[] = [];
  const recordingOpportunity = recordingLedCreativeOpportunity(input);

  lines.push("A&R CREATIVE READ: " + (creativeIdentity
    ? creativeIdentity
    : "A track-specific creative proposition and artist story have not been supplied. A single recording is not enough to establish a repeatable artist identity; complete a human listening review and catalogue review first."));
  if (recordingOpportunity) lines.push(recordingOpportunity);
  lines.push(marketEvidenceAvailable
    ? "COMMERCIAL EVIDENCE BOUNDARY: Commercial observations are reported separately. The recording-led recommendations below do not imply audience demand, playlist acceptance or forecast outcomes."
    : "COMMERCIAL EVIDENCE BOUNDARY: Commercial audience and territory-performance data were not supplied or did not meet observation requirements. The recommendations below are recording-led actions and conditional research hypotheses, not evidence of audience demand, territory performance, playlist traction or forecast outcomes.");
  if (sourceGenre) {
    lines.push("RECORDING LANE: Start with the source-returned " + sourceGenre + " recording descriptor. Keep adjacent-lane language as a listening hypothesis until the wider catalogue supports it.");
  } else {
    lines.push("RECORDING LANE: No source-backed primary genre is available. Do not assign a market lane from model prose alone; resolve the recording identity and review the wider catalogue first.");
  }
  lines.push(strengths.length
    ? "RECORDING STRENGTHS TO LEAD WITH: " + strengths.join(" ")
    : recordingOpportunity
      ? "RECORDING STRENGTHS TO ESTABLISH: Use the timestamped section map above to audition the opening, first mapped refrain and return sections; document audible strengths with exact timecodes after listening. The section map alone does not establish a memorable hook, lyrical distinction or performance quality."
      : "RECORDING STRENGTHS TO ESTABLISH: Review the hook, melody, lyric point of view, performance, arrangement development and mix translation by listening; do not promote synthetic fixture notes as track findings.");
  lines.push(risks.length
    ? "DEVELOPMENT POINTS TO TEST: " + risks.join(" ")
    : recordingOpportunity
      ? "DEVELOPMENT REVIEW: Compare the mapped opening, verse-to-refrain hand-off and final return against the approved master. Test whether the transition earns its arrival, whether repeated sections add development and whether the ending resolves intentionally; log only audible findings and timestamps."
      : "DEVELOPMENT REVIEW: Check whether the opening earns attention, the hook is memorable, each section advances the idea and the ending feels intentional. Record specific timestamps and audition any proposed edits against the approved master.");

  lines.push("PLAYLIST STRATEGY: " + (playlistCategories.length
    ? "Research these playlist archetypes, then confirm current eligibility, editorial fit, release timing and submission route: " + playlistCategories.join("; ") + ". These are categories to investigate, not named playlists or promised placements."
    : "Build a short list of relevant editorial and independent playlist archetypes only after the recording genre, release status, clean version, rights and artist story are confirmed. Do not imply a playlist relationship or placement."));
  if (pitchingAngles.length) {
    lines.push("PITCH ANGLE TO DEVELOP: " + pitchingAngles.join(" "));
  } else {
    lines.push("PITCH ANGLE: Write a concise, artist-approved track story around one audible distinction and a clear reason for release now. Support every credit, comparison and biographical detail with an approved source.");
  }

  lines.push("PRESS KIT / EPK: Prepare an approved short and long biography, track synopsis, artist statement, verified credits and splits, contact details, cleared press images, artwork, DSP links and a one-paragraph release note. Leave unavailable fields blank rather than filling them by inference.");
  lines.push("VISUAL CAMPAIGN: Develop one coherent visual treatment that reflects the approved artist identity and the recording's strongest audible motif. Create a performance-led video or visualiser brief plus 2–3 short-form edits; choose exact excerpts only after human listening confirms the hook and timestamps, and clear all image, composition and performer rights.");
  if (contentIdeas.length) lines.push("CONTENT STARTING POINTS: " + contentIdeas.join(" "));
  lines.push("RELEASE ROLL-OUT: PREPARE — close identity, rights, master/version, credits, artwork and delivery checks; RELEASE WINDOW — coordinate the approved video, EPK, artist-owned posts and eligible pitches; FOLLOW-THROUGH — publish approved short-form assets, respond to real listener/creator activity and review comparable platform reporting windows. Set dates and owners from the confirmed release lifecycle, not from assumed campaign status.");

  // Put the strongest evidence-backed cultural matches first. A combined
  // genre/language/artist-profile match must not be hidden behind generic
  // genre-only references when the recommendation list is intentionally short.
  const prioritizedCulturalReferences = [...culturalReferences].sort((left, right) => {
    const specificity = (basis: string) => basis.split(";").reduce((total, item) =>
      total + item.split(" + ").length, 0);
    return specificity(right.matchBasis) - specificity(left.matchBasis);
  });
  const uniqueMarkets = new Set<string>();
  for (const reference of prioritizedCulturalReferences) {
    const key = reference.territory + "::" + reference.genreLane;
    if (uniqueMarkets.has(key)) continue;
    uniqueMarkets.add(key);
    if (uniqueMarkets.size > 2) break;
    lines.push("REGIONAL TEST — " + reference.territory + " / " + reference.genreLane + ": Match basis: " + reference.matchBasis + ". Obtain local listener / curator review; verify language, cultural context and realistic campaign access; test one rights-cleared artist-owned asset. This is a proposed research lead, not evidence of current demand. Set numeric targets only after establishing the artist baseline; GO on positive local review plus comparable response, HOLD on mixed signals, and STOP or rework on weak fit, rights or response. Source context: " + reference.sourceTitle + ".");
  }
  if (!culturalReferences.length) {
    lines.push("REGIONAL TESTING: No territory-specific fit is supported by the supplied identity and language context. Select a test market only after artist-approved identity, local scene research, distribution access and a measurable baseline are available.");
  }

  lines.push((careerStage || artistGoals.length || repertoire.length)
    ? "ARTIST DEVELOPMENT: Current context — " + (careerStage || "career stage not supplied") + (artistGoals.length ? "; goals: " + artistGoals.join("; ") : "; goals not supplied") + (repertoire.length ? "; supplied repertoire: " + repertoire.join("; ") : "; wider repertoire still needs review") + ". Build the plan around the artist's stated objectives and available team capacity."
    : "ARTIST DEVELOPMENT: Career stage, goals, representative repertoire, live capability, management/production support and available resources were not supplied. Request these before recommending a signing, management or development route.");
  lines.push("RIGHTS / DELIVERY GATE: Verify master and composition ownership separately, writer and producer splits, samples/interpolations, performer agreements, credits, clean/instrumental versions, artwork permissions and distributor delivery status before pitching or licensing.");
  lines.push("DEAL READINESS: Not assessed from this recording alone. A decision requires representative catalogue review, documented artist goals, rights position, live capability, team capacity and execution resources.");
  lines.push(partnerCriteria.length
    ? "PARTNER READINESS CRITERIA: " + partnerCriteria.join(" ") + " Compare independent distribution, label services, licensing, publishing administration and management against the artist's documented goals and rights position; no partner interest is implied."
    : "PARTNER PATHWAY: Do not infer deal readiness or partner interest from one recording. Compare independent distribution, label services, licensing, publishing administration and management only after catalogue, goals, rights, live capability and execution resources have been reviewed.");

  return lines.join("\n");
}

/** Guarantees Page 4 has both required content blocks and rebuilds missing blocks from the report's evidence. */
export function ensurePredictiveOutlookBlocks(
  blocks: readonly OutlookBlock[],
  input?: PredictiveOutlookInput,
): OutlookBlock[] {
  const rebuilt = input ? buildPredictiveOutlookBlocks(input) : [];
  // Rebuild from current report evidence whenever it is available. A stale
  // upstream Page 4 block may exist but contain only a genre cue, suppressing
  // the recording-led recommendations that the current inputs can generate.
  const regional = (input ? rebuilt.find(block => block.label === "REGIONAL MARKET MAP") : undefined) ??
    blocks.find(block => block.label === "REGIONAL MARKET MAP") ?? {
      label: "REGIONAL MARKET MAP",
      value: "Broad regional and country markers are shown for research coverage only. North America, the United States and the United Kingdom are distinguished geographically; none is asserted as a track-specific cultural fit or proven audience market. Collect dated, source-attributed territory observations before making market claims.",
      provenance: "EVIDENCE-AWARE FALLBACK · broad atlas coverage only; no song-to-region claim is made",
      marketVisuals: researchCoverageVisuals(),
    };
  const recommendations = (input ? rebuilt.find(block => block.label === "A&R RECOMMENDATIONS") : undefined) ??
    blocks.find(block => block.label === "A&R RECOMMENDATIONS") ?? {
      label: "A&R RECOMMENDATIONS",
      value: [
        "A&R CREATIVE READ: No report-specific creative evidence was available to rebuild this section. Complete a human listening review and confirm the artist-approved creative proposition before positioning.",
        "PLAYLIST STRATEGY: Build a shortlist of relevant editorial and independent playlist archetypes after confirming genre, release eligibility, rights and delivery status. Archetypes are research targets, not promised placements.",
        "PRESS KIT / EPK: Prepare approved biographies, track synopsis, verified credits and splits, contact details, cleared press images, artwork, DSP links and a release note.",
        "VISUAL CAMPAIGN: Develop an artist-approved visual treatment and performance-led video or visualiser brief. Select excerpts only after human listening and clear all rights.",
        "RELEASE ROLL-OUT: Confirm release lifecycle, metadata, assets, delivery deadlines and owners before scheduling preparation, release-window and follow-through activity.",
        "REGIONAL TESTING: No territory-specific demand is established. Choose test markets only after local scene research, distribution access and a dated baseline are available.",
        "RIGHTS / DELIVERY GATE: Verify master and composition ownership, splits, samples, performer agreements, credits, artwork permissions and distributor delivery before pitching.",
      ].join("\n"),
      provenance: "PROPOSED ACTION PLAN · evidence-aware fallback because report inputs were unavailable",
    };
  return [regional, recommendations];
}

export function buildPredictiveOutlookBlocks(input: PredictiveOutlookInput): OutlookBlock[] {
  const result = buildPredictiveTrendResult({
    generatedAt: input.generatedAt,
    audioFeatures: measuredAudioFeatures(input),
    regionalProfiles: INITIAL_REGIONAL_POCKET_COVERAGE,
    marketObservations: input.marketObservations ?? [],
  });
  const regionalReferences = matchedRegionalContextReferences(input.sonicDna, input.evidence, input.assessment);
  const referencesByTerritory = new Map<string, typeof regionalReferences>();
  for (const reference of regionalReferences) {
    const existing = referencesByTerritory.get(reference.territory) ?? [];
    existing.push(reference);
    referencesByTerritory.set(reference.territory, existing);
  }
  const mapReferences = [...referencesByTerritory.entries()].map(([territory, references]) => ({
    ...references[0],
    territory,
    genreLane: [...new Set(references.map(reference => reference.genreLane))].join(" / "),
    matchBasis: [...new Set(references.map(reference => reference.matchBasis))].join("; "),
    context: [...new Set(references.map(reference => reference.context))].join(" "),
  }));
  const hasObservedMarketActivity = result.marketMomentum.some(item => item.status === "OBSERVED");
  // A missing cultural match must not produce an empty atlas. These six broad
  // regions are a research-coverage layer only, never a claim about this song,
  // its audience, demand or commercial opportunity.
  const representedTerritories = new Set([
    ...mapReferences.map(reference => reference.territory),
    ...result.marketMomentum.map(item => item.territory),
  ]);
  const broadCoverage = researchCoverageVisuals();
  // Keep the complete global research-coverage layer even when one or more
  // cultural-fit markets are supported. A fit marker replaces only the
  // corresponding coverage marker; it never hides unrelated world regions.
  const researchCoverage: RegionalMarketVisual[] = broadCoverage
    .filter(item => !representedTerritories.has(item.territory));
  const visuals: RegionalMarketVisual[] = [
    ...result.marketMomentum.slice(0, 8).map(item => ({
      territory: item.territory,
      ...(item.city ? { city: item.city } : {}),
      metric: item.metric,
      status: item.status,
      kind: "OBSERVED" as const,
      growthRate: item.status === "OBSERVED" ? item.growthRate : null,
      acceleration: item.status === "OBSERVED" ? item.acceleration : null,
      concentrationShare: item.regionalConcentrationShare,
      observationCount: item.observationCount,
    })),
    ...mapReferences.map(reference => ({
      territory: reference.territory,
      metric: "cultural_context",
      status: "PREDICTED_CULTURAL_FIT",
      kind: "PREDICTED_CULTURAL_FIT" as const,
      growthRate: null,
      acceleration: null,
      concentrationShare: null,
      observationCount: 0,
      basis: [reference.genreLane, reference.matchBasis, reference.context],
      sourceTitle: reference.sourceTitle,
      sourceUrl: reference.sourceUrl,
    })),
    ...researchCoverage,
  ];
  const mapDisclosure = [
    "The world map shows global research coverage only, not global audience reach; broad coverage markers are not asserted as a track-specific cultural fit or a proven audience market.",
    "A cultural-fit marker appears only when a curated, linked regional source matches the genre and at least one independent supplied language or artist-identity signal; genre alone is never sufficient.",
    "Genre-only matches remain research context and are not promoted to cultural fit.",
    "The map separates measured territory records, source-backed cultural context and unassessed coverage; none should be read as a demand ranking."
  ].join(" ");
  return [
    {
      label: "REGIONAL MARKET MAP",
      value: mapDisclosure,
      provenance: "GLOBAL RESEARCH COVERAGE · source-backed cultural-fit matches require language or artist-identity support",
      marketVisuals: visuals,
    },
    {
      label: "A&R RECOMMENDATIONS",
      value: recommendationsBlock(regionalReferences, input, result.marketMomentum.some(item => item.status === "OBSERVED")),
      provenance: "PROPOSED ACTION PLAN · grounded in supplied assessment, source-returned identity and conditional research context",
    },
  ];
}
