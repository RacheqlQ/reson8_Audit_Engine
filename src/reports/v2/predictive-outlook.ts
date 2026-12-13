import {
  buildPredictiveTrendResult,
  type MarketObservation,
  type SonicFeatureVector,
} from "../../intelligence/predictive-trend-engine.js";
import { CURATED_REGIONAL_CONTEXT_REFERENCES, INITIAL_REGIONAL_POCKET_COVERAGE } from "../../intelligence/regional-pocket-profiles.js";
import { isReliableTempo } from "../evidence-guardrails.js";

type RecordValue = Record<string, unknown>;
export type RegionalMarketVisual = { territory: string; city?: string; cityPoint?: readonly [number, number]; metric: string; status: string; kind?: "OBSERVED" | "PREDICTED_CULTURAL_FIT"; growthRate: number | null; acceleration: number | null; concentrationShare: number | null; observationCount: number; basis?: string[]; sourceTitle?: string; sourceUrl?: string };
type OutlookBlock = { label: string; value: string; provenance: string; marketVisuals?: RegionalMarketVisual[] };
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

function matchedRegionalContextReferences(sonicDna: unknown, evidence: unknown) {
  if (record(evidence).fixture === true) return [];
  const dna = record(sonicDna);
  const normalize = (value: unknown) => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // Only consume explicit, structured identity fields. Do not infer a language,
  // ethnicity or cultural identity from the waveform or artist name.
  const explicitTags = (...values: unknown[]) => values.flatMap((value) =>
    Array.isArray(value) ? value : typeof value === "string" ? [value] : []
  ).map(normalize).filter(Boolean);
  // A reconciled/source-returned recording genre takes precedence over
  // free-form Sonic DNA context. Conflicting model or legacy tags must not
  // redirect a recording into an unrelated regional/cultural lane.
  const evidenceGenre = clean(record(evidence).genre);
  const classifiedGenre = clean(record(dna.genreClassification).primaryGenre);
  const genreTags = evidenceGenre
    ? explicitTags(evidenceGenre)
    : classifiedGenre
      ? explicitTags(classifiedGenre)
      : explicitTags(dna.genreContext, dna.genre, dna.primaryGenre, dna.genreTags, dna.subgenres);
  const languageTags = explicitTags(
    dna.languageContext, dna.languages, dna.lyricLanguage, dna.detectedLanguage,
    dna.language, dna.lyricLanguages,
  );
  const matches = (terms: readonly string[], tags: string[]) => terms.some((term) => {
    const normalized = normalize(term);
    // Match complete normalized tags or complete tag tokens only. Substring
    // matching made broad "Pop" labels falsely match the specific "K-pop" lane.
    return tags.some(tag => tag === normalized || tag.split(" ").includes(normalized));
  });
  return CURATED_REGIONAL_CONTEXT_REFERENCES.flatMap((reference) => {
    const genreMatch = matches(reference.matchTerms, genreTags);
    const languageMatch = reference.languageMatchTerms ? matches(reference.languageMatchTerms, languageTags) : false;
    if (!genreMatch && !languageMatch) return [];
    const matchBasis = genreMatch
      ? "Genre context supplied: " + reference.matchTerms.find(term => matches([term], genreTags))
      : "Language context supplied: " + reference.languageMatchTerms?.find(term => matches([term], languageTags));
    // Cultural-fit hypotheses are deliberately territory-level. City-level
    // cultural resonance is too ambiguous to infer from genre/language context;
    // city detail is reserved for separately supplied observed telemetry.
    return [{
      ...reference,
      city: undefined,
      cityPoint: undefined,
      matchBasis: matchBasis + (genreMatch && languageMatch ? " · language context also supplied" : ""),
    }];
  });
}

function conditionalRegionalHypotheses(sonicDna: unknown, evidence: unknown): string[] {
  return matchedRegionalContextReferences(sonicDna, evidence).map((reference) =>
    reference.territory + " — " + reference.genreLane + ". Match basis: " + reference.matchBasis + ". " + reference.context +
    " Source: " + reference.sourceTitle + " (" + reference.sourceUrl + ")."
  );
}

function regionalMarketBlock(result: ReturnType<typeof buildPredictiveTrendResult>, context: { evidence: unknown; generatedAt: string; sonicDna: unknown }): string {
  const releaseLine = releaseMaturityLine(context.evidence, context.generatedAt);
  const hypotheses = conditionalRegionalHypotheses(context.sonicDna, context.evidence);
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

function recommendationsBlock(
  culturalReferences: readonly ((typeof CURATED_REGIONAL_CONTEXT_REFERENCES)[number] & { matchBasis: string })[],
  input: { evidence?: unknown; assessment?: unknown },
): string {
  const evidence = record(input.evidence);
  const assessment = record(input.assessment);
  const artist = record(evidence.artistDevelopmentContext ?? assessment.artistDevelopmentContext);
  const strengths = array(assessment.strengths).map(clean).filter(value => value.length >= 20 && !/fixture|synthetic test|not supplied|not provided/i.test(value)).slice(0, 3);
  const risks = array(assessment.risks).map(clean).filter(value => value.length >= 20 && !/fixture|synthetic test|not supplied|not provided/i.test(value)).slice(0, 3);
  const goals = array(artist.artistGoals ?? artist.goals ?? evidence.artistGoals).map(clean).filter(Boolean).slice(0, 3);
  const careerStage = clean(artist.careerStage ?? evidence.careerStage);
  const repertoire = array(artist.repertoire ?? evidence.repertoire).map(value => typeof value === "string" ? value.trim() : clean(record(value).title ?? record(value).description)).filter(Boolean).slice(0, 3);
  const partner = record(assessment.labelPartnerFit);
  const partnerProfile = clean(partner.partnerProfile);
  const partnerCriteria = array(partner.criteriaToDemonstrate).map(clean).filter(Boolean).slice(0, 2);
  const development = [
    strengths.length
      ? "A&R STRENGTHS TO VERIFY: " + strengths.join(" ")
      : "A&R STRENGTHS: Not established from the supplied assessment. Complete a human listening review of the writing, melodic identity, performance, hook and arrangement before assigning strengths.",
    risks.length
      ? "DEVELOPMENT QUESTIONS: " + risks.join(" ")
      : "DEVELOPMENT QUESTIONS: Review repertoire breadth and consistency across several recordings; a single track cannot establish repeatable strengths, live capability or long-term development needs.",
    (careerStage || goals.length || repertoire.length)
      ? "ARTIST DEVELOPMENT CONTEXT: " + (careerStage ? "career stage " + careerStage + ". " : "Career stage not supplied. ") + (goals.length ? "Artist goals: " + goals.join("; ") + ". " : "Artist goals not supplied. ") + (repertoire.length ? "Supplied repertoire context: " + repertoire.join("; ") + "." : "Wider repertoire evidence is limited.")
      : "ARTIST DEVELOPMENT CONTEXT: Artist goals, career stage, wider repertoire, live-performance evidence and team capacity were not supplied. Request these before assessing artist-level readiness.",
    partnerProfile
      ? "PARTNER FIT TO TEST: " + partnerProfile + (partnerCriteria.length ? " Demonstrate: " + partnerCriteria.join("; ") + "." : "")
      : "PARTNER PATHWAY: Do not recommend signing or infer partner interest from one recording. Compare independent distribution, label services, licensing, publishing administration and management against documented artist goals, rights, resources and service needs.",
    "MARKET DECISION: No attributable audience or territory observations were supplied. Treat audience segments and markets as hypotheses; establish a source-backed baseline before ranking territories or allocating spend."
  ];
  const seenMarketTests = new Set<string>();
  const marketTestPlans = culturalReferences.filter(reference => {
    const key = reference.territory + "::" + reference.genreLane;
    if (seenMarketTests.has(key)) return false;
    seenMarketTests.add(key);
    return true;
  }).slice(0, 2).map(reference =>
    "LOCAL RESEARCH LEAD — " + reference.territory + " / " + reference.genreLane + " (" + reference.matchBasis + "): obtain a knowledgeable local review and verify language, cultural fit and realistic campaign access. This is a research lead, not a demand ranking. Source: " + reference.sourceTitle + "."
  );
  const actions = [
    "NEXT A&R REVIEW: compare a representative set of the artist's recordings; annotate writing, melody, lyrical point of view, hook, arrangement and performance, and record which strengths recur.",
    "CAREER / TEAM REVIEW: document the artist's goals, career stage, management and production support, live capability, available resources and development priorities before choosing a partner route.",
    "RIGHTS / RELEASE GATE: verify master and composition ownership separately, writer and producer splits, samples/interpolations, performer agreements, credits and release-version metadata before external pitching."
  ];
  return [...development, ...marketTestPlans, ...actions].join("\n");
}

export function buildPredictiveOutlookBlocks(input: {
  generatedAt: string;
  sonicDna: unknown;
  evidence?: unknown;
  vocalAndSectionPageData?: unknown;
  marketObservations?: readonly MarketObservation[];
  assessment?: unknown;
}): OutlookBlock[] {
  const features = measuredAudioFeatures(input);
  const result = buildPredictiveTrendResult({
    generatedAt: input.generatedAt,
    audioFeatures: features,
    regionalProfiles: INITIAL_REGIONAL_POCKET_COVERAGE,
    marketObservations: input.marketObservations ?? [],
  });
  const regionalReferences = matchedRegionalContextReferences(input.sonicDna, input.evidence);
  // Predicted cultural fit is shown at territory level only. Keep one
  // source-backed marker per territory; observed telemetry may still carry
  // city detail independently through result.marketMomentum.
  const mapReferences = [...new Map(regionalReferences.map((reference) => [
    reference.territory, reference,
  ])).values()];
  return [
    {
      label: "ARTIST & REPERTOIRE POSITIONING · PROPOSED",
      value: artistPositioningBlock(input),
      provenance: "A&R ASSESSMENT HYPOTHESIS · artist and repertoire context retained only where supplied",
    },
    {
      label: "REGIONAL MARKET INTELLIGENCE",
      value: regionalMarketBlock(result, { evidence: input.evidence, generatedAt: input.generatedAt, sonicDna: input.sonicDna }),
      provenance: "EXTERNAL MARKET OBSERVATION · source, observation date, geography, sample and measurement window retained where supplied",
      marketVisuals: [
        ...result.marketMomentum.slice(0, 8).map((item) => ({ territory: item.territory, ...(item.city ? { city: item.city } : {}), metric: item.metric, status: item.status, kind: "OBSERVED" as const, growthRate: item.status === "OBSERVED" ? item.growthRate : null, acceleration: item.status === "OBSERVED" ? item.acceleration : null, concentrationShare: item.regionalConcentrationShare, observationCount: item.observationCount })),
        ...mapReferences.map((reference) => ({ territory: reference.territory, ...(reference.city ? { city: reference.city } : {}), ...(reference.cityPoint ? { cityPoint: reference.cityPoint } : {}), metric: "cultural_context", status: "PREDICTED_CULTURAL_FIT", kind: "PREDICTED_CULTURAL_FIT" as const, growthRate: null, acceleration: null, concentrationShare: null, observationCount: 0, basis: [reference.genreLane, reference.matchBasis, reference.context], sourceTitle: reference.sourceTitle, sourceUrl: reference.sourceUrl })),
      ],
    },
    {
      label: "BREAKOUT & OPPORTUNITY OUTLOOK",
      value: breakoutBlock(result),
      provenance: "MODEL-BASED FORECAST · unavailable until a validated forecasting model is established",
    },
    {
      label: "A&R RECOMMENDATIONS",
      value: recommendationsBlock(regionalReferences, input),
      provenance: "STRATEGIC RECOMMENDATION · PROPOSED · not a statement of achieved market performance",
    },
  ];
}
