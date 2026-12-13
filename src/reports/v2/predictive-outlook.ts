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

function sonicPocketBlock(result: ReturnType<typeof buildPredictiveTrendResult>, features: SonicFeatureVector): string {
  const scored = result.sonicPocketFit.filter((fit) => fit.status === "PROVISIONAL" && fit.alignmentScore !== null);
  const lines: string[] = [];
  if (scored.length) {
    lines.push("PRIMARY POCKET: " + scored[0]!.name + " — " + scored[0]!.alignmentScore + "/100 PROVISIONAL.");
    if (scored[1]) lines.push("SECONDARY POCKET: " + scored[1].name + " — " + scored[1].alignmentScore + "/100 PROVISIONAL.");
    for (const fit of scored.slice(0, 2)) {
      lines.push(fit.territory + " / " + fit.genreLane + " · profile " + fit.profileVersion +
        " · matched features: " + fit.matchedFeatures.join(", ") +
        " · provenance: " + fit.provenance.join("; ") + ".");
    }
  } else {
    lines.push("PRIMARY / SECONDARY POCKET: NOT ESTABLISHED. No curated regional reference profile is approved for scoring.");
    lines.push("The initial regional lanes are research coverage only: " +
      result.regionalProfileCoverage.map((profile) => profile.name + " (" + profile.status + ")").join("; ") + ".");
    lines.push("Scoring remains unavailable until at least three measured feature matches and 50% weighted profile coverage are available.");
  }
  const featureLabels: Array<[keyof SonicFeatureVector, string, string]> = [
    ["tempoBpm", "Tempo", " BPM"],
    ["rhythmicDensity", "Rhythmic density", ""],
    ["vocalActivityRatio", "Vocal-range activity", "% of duration"],
    ["spectralCentroidHz", "Spectral centroid", " Hz"],
    ["spectralBandwidthHz", "Spectral bandwidth", " Hz"],
    ["energyArcSlope", "Energy progression slope", " dB/s"],
    ["hookEntrySeconds", "First chorus entry", " s"],
    ["chorusEnergyLiftDb", "Chorus / verse energy difference", " dB"],
  ];
  const measured = featureLabels.flatMap(([key, label, suffix]) => {
    const value = features[key];
    if (!finite(value)) return [];
    return [label + ": " + formatMetric(key === "vocalActivityRatio" ? value * 100 : value, suffix) +
      (key === "vocalActivityRatio" ? " (full-mix vocal-range activity proxy; not proof of human voice)" : "")];
  });
  lines.push(measured.length
    ? "DIRECT AUDIO MEASUREMENTS: " + measured.join("; ") + "."
    : "DIRECT AUDIO MEASUREMENTS: No supported pocket-comparison feature was available from this recording.");
  lines.push("Genre crossover remains a listening-led creative reference; sonic similarity is not evidence of audience demand.");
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
  const genreTags = explicitTags(
    dna.genreContext, dna.genre, dna.primaryGenre, dna.genreTags, dna.subgenres,
  );
  const languageTags = explicitTags(
    dna.languageContext, dna.languages, dna.lyricLanguage, dna.detectedLanguage,
    dna.language, dna.lyricLanguages,
  );
  const matches = (terms: readonly string[], tags: string[]) => terms.some((term) => {
    const normalized = normalize(term);
    return tags.some((tag) => tag === normalized || tag.includes(normalized) || normalized.includes(tag));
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
      "MARKET MOMENTUM: UNSCORED. MARKET EVIDENCE: NOT YET AVAILABLE. No attributable regional performance observations were supplied; audience size, traction, growth, acceleration and territory concentration are not established.",
      "POSITIONING MODE: OPPORTUNITY-LED. Use the measured audio identity, release context, artist-approved identity and human A&R listening to form testable regional hypotheses. These are places to investigate, not ranked demand markets.",
      "GLOBAL RESEARCH LANES: West Africa (Nigeria, Ghana, Senegal, Côte d’Ivoire and neighbouring markets); Southern Africa (South Africa and regional markets); East Africa (Kenya, Tanzania, Uganda); Central Africa (including DR Congo and Cameroon); North Africa; African diaspora (UK, Europe and North America); wider Latin American, Caribbean, Middle Eastern, South Asian, East Asian, Southeast Asian and Pacific markets.",
      "SELECTION RULE: Prioritise only territories supported by the track’s measured musical characteristics, language, lyrical/cultural context, artist identity and realistic distribution or campaign access. Where those signals do not support a territory, do not recommend it merely because it appears in the global coverage library.",
      "VALIDATION: Start with low-cost organic tests and artist-owned channels. Record territory, source, date, sample and observation window. Reassess after comparable observations exist; do not infer demand from sonic similarity."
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

function recommendationsBlock(result: ReturnType<typeof buildPredictiveTrendResult>, culturalReferences: readonly ((typeof CURATED_REGIONAL_CONTEXT_REFERENCES)[number] & { matchBasis: string })[]): string {
  const generated = result.aAndRRecommendations.map((item) =>
    item.title + ": " + item.recommendation
  );
  const seenMarketTests = new Set<string>();
  const marketTestPlans = culturalReferences.filter((reference) => {
    const key = reference.territory + "::" + reference.genreLane;
    if (seenMarketTests.has(key)) return false;
    seenMarketTests.add(key);
    return true;
  }).slice(0, 2).map((reference) =>
    "TEST MARKET — " + reference.territory + " / " + reference.genreLane + " (" + reference.matchBasis + "): obtain local listener / curator review; validate language and cultural fit; test one rights-cleared short-form asset; track qualified reach, completion, saves, shares and creator response. Set numeric targets only after establishing the artist baseline. GO on positive local review plus comparable response; HOLD on mixed signals; STOP or rework on weak fit, rights or response. Cultural source: " + reference.sourceTitle + " (context only, not demand)."
  );
  const actions = [
    "ARTIST / GENRE POSITIONING: retain the artist-approved primary identity; test adjacent crossover language only after human A&R listening and catalogue review.",
    "PLAYLIST PITCHING: research eligible playlist archetypes and current submission criteria only after recording identity, release timing, rights and genre are supported; no placement, contact or target is asserted.",
    "PRESS KIT: prepare an artist-approved biography, track synopsis, credits, contact details, cleared artwork and verified DSP links; leave unavailable fields blank.",
    "VISUAL IDENTITY / MUSIC VIDEO / SHORT FORM: develop a rights-cleared visual treatment and performance-led music-video direction; select short-form excerpts only after a human listener confirms the hook and exact timestamps.",
    "REGIONAL MARKETING / ROLLOUT: build a small, low-cost test around the strongest audio- and identity-supported territory first; use local creator/community context and artist-owned channels. Expand to a second region only when response is observable. Do not allocate paid regional spend from sonic fit alone; use documented go / hold gates."
  ];
  return [
    ...generated,
    ...marketTestPlans,
    ...actions,
  ].join("\n");
}

export function buildPredictiveOutlookBlocks(input: {
  generatedAt: string;
  sonicDna: unknown;
  evidence?: unknown;
  vocalAndSectionPageData?: unknown;
  marketObservations?: readonly MarketObservation[];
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
      label: "SONIC IDENTITY & POCKET ALIGNMENT · PROVISIONAL",
      value: sonicPocketBlock(result, features),
      provenance: "DIRECT AUDIO MEASUREMENT · REFERENCE-PROFILE COMPARISON · profile versions " + [...new Set(result.regionalProfileCoverage.map((profile) => profile.profileVersion))].join(", ") + " · engine schema v" + result.schemaVersion,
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
      value: recommendationsBlock(result, regionalReferences),
      provenance: "STRATEGIC RECOMMENDATION · PROPOSED · not a statement of achieved market performance",
    },
  ];
}
