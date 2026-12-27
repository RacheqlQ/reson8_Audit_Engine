import {
  buildPredictiveTrendResult,
  type MarketObservation,
  type SonicFeatureVector,
} from "../../intelligence/predictive-trend-engine.js";
import { CURATED_REGIONAL_CONTEXT_REFERENCES, INITIAL_REGIONAL_POCKET_COVERAGE } from "../../intelligence/regional-pocket-profiles.js";
import { isReliableTempo, sanitizeAssessmentForEvidence } from "../evidence-guardrails.js";
import { isRelevantExternalResearchItem } from "../../providers/research/web-research.js";
import { legacyHumanArrangementReviewForAudit } from "./human-arrangement-reviews.js";

type RecordValue = Record<string, unknown>;
export type RegionalMarketVisual = { territory: string; city?: string; cityPoint?: readonly [number, number]; metric: string; status: string; kind?: "OBSERVED" | "PREDICTED_CULTURAL_FIT" | "RESEARCH_COVERAGE"; growthRate: number | null; acceleration: number | null; concentrationShare: number | null; observationCount: number; basis?: string[]; sourceTitle?: string; sourceUrl?: string };
type OutlookBlock = { label: string; value: string; provenance: string; marketVisuals?: RegionalMarketVisual[] };
type PredictiveOutlookInput = { generatedAt: string; auditId?: string; sonicDna: unknown; evidence?: unknown; assessment?: unknown; tonalResolution?: unknown; vocalAndSectionPageData?: unknown; marketObservations?: readonly MarketObservation[] };
const record = (value: unknown): RecordValue =>
  value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const clean = (value: unknown): string => typeof value === "string" ? value.trim() : "";

const GENERIC_CAMPAIGN_COPY = [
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
  /^demonstrate a clear artist proposition with approved recordings\b/i,
  /^provide complete rights and credits information\b/i,
  /^show a consistent creative direction\b/i,
  /^document a credible release plan and responsibilities\b/i,
  /^search verified releases for similar arrangement and vocal treatment\b/i,
  /^compare tempo feel and sound palette using full recordings\b/i,
  /^verify release identity and context before naming a reference\b/i,
  /^the source record provides a traceable identity field for this assessment\b/i,
  /^the supplied evidence supports a limited and clearly bounded analysis\b/i,
  /^the assessment records the outstanding verification requirements\b/i,
];
function trackSpecificCopy(value:string):boolean{
 return value.trim().length>0&&!GENERIC_CAMPAIGN_COPY.some(pattern=>pattern.test(value.trim()));
}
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
  const pageArrangement = record(input.vocalAndSectionPageData);
  const persistedArrangement = record(sonic.vocalArrangementAnalysis);
  // A page-level projection is authoritative when present: report pages must
  // not independently resurrect stale nested role hypotheses after Page 3 has
  // separated roles from measured boundaries. Merge other feature fields, but
  // retain an explicitly supplied empty canonical section map as authoritative.
  const arrangement = { ...persistedArrangement, ...pageArrangement };
  const hasPageCanonicalArrangement = pageArrangement.arrangementAnalysis !== undefined
    && pageArrangement.arrangementAnalysis !== null;
  const arrangementAnalysis = hasPageCanonicalArrangement
    ? record(pageArrangement.arrangementAnalysis)
    : record(persistedArrangement.arrangementAnalysis);
  const sections = hasPageCanonicalArrangement
    ? array(arrangementAnalysis.sections)
    : array(arrangementAnalysis.sections).length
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

function canonicalizeCreativeIdentityTonalClaims(value:string,input:{tonalResolution?:unknown;sonicDna?:unknown}):string{
 const audio=record(input.sonicDna);
 const explicitResolution=record(input.tonalResolution);
 const audioResolution=record(audio.tonalResolution);
 const harmonicResolution=record(record(audio.harmonicFeatures).tonalResolution);
 // Merge partial resolver projections without allowing a machine-only
 // top-level record to erase the operator review persisted with Sonic DNA.
 const resolution={...harmonicResolution,...audioResolution,...explicitResolution};
 const reviewedResolution=[explicitResolution,audioResolution,harmonicResolution].find(source=>{
  const candidate=record(source.humanReview);
  return String(candidate.source??"")==="operator_review"&&String(candidate.tonic??"").trim()
   &&(candidate.mode==="major"||candidate.mode==="minor");
 });
 if(reviewedResolution)resolution.humanReview=reviewedResolution.humanReview;
 const review=record(resolution.humanReview);
 const tonalClaimPattern=/\b(?:key|tonic|tonal cent(?:re|er)|circle of fifths|(?:competing\s+)?key\s+(?:readings?|candidates?))\b|signal-only estimator|reviewed (?:value|key)|tonal reference/i;
 const hasTonalClaim=tonalClaimPattern.test(value);
 const reviewedCanonical=String(review.source??"")==="operator_review"
  &&String(review.tonic??"").trim()&&(review.mode==="major"||review.mode==="minor")
  ?"Human-reviewed song key: "+String(review.tonic).trim()+" "+review.mode+". The signal-only estimator remains provisional; use the reviewed key as the approved tonal reference."
  :"";
 if(!hasTonalClaim)return reviewedCanonical?[value,reviewedCanonical].filter(Boolean).join(" "):value;
 const retained=value.split(/(?<=[.!?])\s+/).filter(sentence=>!tonalClaimPattern.test(sentence.trim()));
 let canonical=reviewedCanonical;
 if(!canonical&&resolution.status==="CONFIRMED"&&String(resolution.tonic??"").trim()&&(resolution.mode==="major"||resolution.mode==="minor")){
  canonical="Confirmed key: "+String(resolution.tonic).trim()+" "+resolution.mode+".";
 }else if(!canonical){
  canonical="The signal-derived tonal centre remains unconfirmed. Do not set key-dependent metadata or make key-specific arrangement changes until listening review resolves it.";
 }
 return [...retained,canonical].filter(Boolean).join(" ");
}

function artistPositioningBlock(input: { evidence?: unknown; assessment?: unknown; sonicDna?: unknown }): string {
  const evidence = record(input.evidence);
  const assessment = record(input.assessment);
  const artist = record(evidence.artistDevelopmentContext);
  const artistMarket = record(evidence.artistMarketContext ?? evidence.artistMarketPositioning);
  const positioning = record(assessment.aAndRPositioning);
  const audio = record(input.sonicDna);
  const genreClassification = record(audio.genreClassification);
  const sourceGenre = clean(evidence.genre) || clean(genreClassification.primaryGenre);
  const proposition = clean(artist.positioningStatement ?? artistMarket.positioningStatement ?? artistMarket.statement ?? assessment.creativeIdentity);
  const rationale = clean(positioning.rationale);
  const proposedLaneRaw = clean(positioning.primaryLane);
  // A model-proposed repertoire lane cannot overrule a source-returned recording
  // genre. Keep adjacent comparisons, but suppress any that merely repeat an
  // unverified conflicting Sonic-DNA genre tag.
  const proposedLane = sourceGenre && proposedLaneRaw.toLowerCase() !== sourceGenre.toLowerCase() ? "" : proposedLaneRaw;
  const unverifiedAudioGenres = array(audio.genreContext).map(clean).filter(Boolean);
  const adjacent = array(positioning.adjacentLanes).map(clean).filter(Boolean)
    .filter(value => value.toLowerCase() !== proposedLane.toLowerCase())
    .filter(value => !(sourceGenre && value.toLowerCase() !== sourceGenre.toLowerCase()
      && unverifiedAudioGenres.some(tag => tag.toLowerCase() === value.toLowerCase())))
    .slice(0, 2);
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
    : "CREATIVE PROPOSITION: Not supplied. Request an artist-approved bio, creative point of view, goals and wider repertoire; do not infer the artist story from one recording.");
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

const ARTIST_DEMONYM_COUNTRIES: Array<[string, string]> = [
  ["american", "United States"], ["british", "United Kingdom"], ["english", "United Kingdom"],
  ["scottish", "United Kingdom"], ["welsh", "United Kingdom"],
  ["nigerian", "Nigeria"], ["ghanaian", "Ghana"], ["south african", "South Africa"],
  ["jamaican", "Jamaica"], ["canadian", "Canada"], ["australian", "Australia"],
  ["new zealander", "New Zealand"], ["japanese", "Japan"], ["south korean", "South Korea"],
  ["indian", "India"], ["pakistani", "Pakistan"],
  ["bangladeshi", "Bangladesh"], ["brazilian", "Brazil"], ["mexican", "Mexico"],
  ["colombian", "Colombia"], ["argentinian", "Argentina"], ["french", "France"],
  ["german", "Germany"], ["dutch", "Netherlands"], ["swedish", "Sweden"],
  ["norwegian", "Norway"], ["danish", "Denmark"], ["spanish", "Spain"],
  ["italian", "Italy"], ["portuguese", "Portugal"], ["turkish", "Turkey"],
  ["kenyan", "Kenya"], ["ugandan", "Uganda"], ["tanzanian", "Tanzania"],
  ["senegalese", "Senegal"], ["ivorian", "Côte d'Ivoire"], ["malian", "Mali"],
  ["zimbabwean", "Zimbabwe"], ["ethiopian", "Ethiopia"], ["moroccan", "Morocco"],
  ["egyptian", "Egypt"], ["lebanese", "Lebanon"], ["iranian", "Iran"],
  ["iraqi", "Iraq"], ["israeli", "Israel"], ["russian", "Russia"],
  ["ukrainian", "Ukraine"], ["polish", "Poland"], ["greek", "Greece"],
  ["filipino", "Philippines"], ["indonesian", "Indonesia"], ["chinese", "China"],
  ["taiwanese", "Taiwan"], ["sri lankan", "Sri Lanka"], ["nepalese", "Nepal"],
  ["cameroonian", "Cameroon"],
  ["algerian", "Algeria"], ["tunisian", "Tunisia"], ["peruvian", "Peru"],
  ["chilean", "Chile"], ["cuban", "Cuba"], ["puerto rican", "Puerto Rico"],
];

function extractArtistOriginContexts(items: unknown[]): Array<{
  territory: string; demonym: string; title: string; url: string; summary: string; sourceQuality: string;
}> {
  const results: Array<{ territory: string; demonym: string; title: string; url: string; summary: string; sourceQuality: string }> = [];
  const normalizeText = (value: unknown) => clean(value).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  for (const item of items) {
    const value = record(item);
    const summary = clean(value.summary);
    const title = clean(value.title);
    const url = clean(value.sourceUrl);
    if (!summary || !title || !url.startsWith("https://")) continue;
    const searchable = " " + normalizeText(summary.slice(0, 360)) + " ";
    for (const [demonym, territory] of ARTIST_DEMONYM_COUNTRIES) {
      const term = " " + normalizeText(demonym) + " ";
      if (!searchable.includes(term)) continue;
      if (results.some(result => result.territory === territory)) continue;
      results.push({
        territory, demonym, title, url, summary,
        sourceQuality: clean(value.sourceQuality) || "secondary",
      });
    }
  }
  return results;
}

function matchedRegionalContextReferences(sonicDna: unknown, evidence: unknown, assessment?: unknown) {
  if (record(evidence).fixture === true) return [];
  const dna = record(sonicDna);
  const evidenceRecord = record(evidence);
  const normalize = (value: unknown) => clean(value).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const explicitTags = (...values: unknown[]) => values.flatMap((value) =>
    Array.isArray(value) ? value : typeof value === "string" ? [value] : []
  ).map(normalize).filter(Boolean);
  const classifiedPrimaryGenre = clean(record(dna.genreClassification).primaryGenre);
  const hasAuthoritativeGenre = Boolean(clean(evidenceRecord.genre) || classifiedPrimaryGenre);
  // The free-form genreContext field can contain conflicting model suggestions
  // (for example K-pop on a source-returned Pop recording). It is useful only
  // when no source-returned or primary classified genre exists. Explicit
  // genreTags/subgenres remain eligible alongside a broad Pop primary genre.
  const contextualGenreTags = hasAuthoritativeGenre
    ? []
    : [dna.genreContext, dna.genre, dna.primaryGenre];
  const genreTags = explicitTags(
    evidenceRecord.genre,
    classifiedPrimaryGenre,
    ...contextualGenreTags,
    dna.genreTags,
    dna.subgenres,
  )
    // Broad Pop is descriptive context, not a sufficiently specific scene cue.
    .filter(tag => !["pop", "popular music", "mainstream pop"].includes(tag));
  // Language is accepted only from explicit artist/evidence profile fields.
  // Sonic-DNA language and lyricLanguage fields are deliberately excluded:
  // inferred lyric content is not a valid market-positioning or report input.
  const artistContext = {
    ...record(evidenceRecord.artistProfile), ...record(evidenceRecord.artistDevelopmentContext),
  };
  const artistMarket = {
    ...record(evidenceRecord.artistMarketPositioning), ...record(evidenceRecord.artistMarketContext),
  };
  const externalResearch = record(evidenceRecord.externalResearch);
  const artistResearchItems = Array.isArray(externalResearch.items)
    ? externalResearch.items.filter(item => record(item).researchScope === "artist_context") : [];
  const genreResearchItems = Array.isArray(externalResearch.items)
    ? externalResearch.items.filter(item => record(item).researchScope === "genre_scene") : [];
  const artistResearchText = artistResearchItems.map(item => {
    const value = record(item);
    return clean(value.title) + " " + clean(value.summary);
  });
  const sourceBackedArtistOrigins = extractArtistOriginContexts(artistResearchItems);

  const languageTags = explicitTags(
    evidenceRecord.languages,
    evidenceRecord.languageTags,
    evidenceRecord.primaryLanguage,
    evidenceRecord.language,
    artistContext.languages,
    artistContext.language,
    artistContext.primaryLanguage,
    artistMarket.languages,
    artistMarket.language,
  );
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
    ...artistResearchText,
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
  const matchedReferences = CURATED_REGIONAL_CONTEXT_REFERENCES.flatMap((reference) => {
    const matchedBy: string[] = [];
    if (matches(reference.matchTerms, genreTags)) matchedBy.push("genre");
    if (reference.languageMatchTerms?.length && matches(reference.languageMatchTerms, languageTags)) matchedBy.push("language");
    if (reference.artistMatchTerms?.length && matches(reference.artistMatchTerms, artistIdentityTags)) matchedBy.push("artist identity");
    // Genre is valid evidence for a *scene opportunity hypothesis*, not for
    // audience demand or artist-origin claims. A curated source match may therefore
    // qualify on genre alone; keep the match basis explicit and the map marker
    // distinct from observed performance.
    if (!matchedBy.length) return [];
    const genreMatched=matchedBy.includes("genre");
    const matchedTerm = [
      ...reference.matchTerms.filter(term => matches([term], genreTags)),
      ...(reference.languageMatchTerms ?? []).filter(term => matches([term], languageTags)),
      ...(reference.artistMatchTerms ?? []).filter(term => matches([term], artistIdentityTags)),
    ][0];
    const matchedArtistResearch = artistResearchItems.find(item => {
      const value = record(item);
      return matches(reference.artistMatchTerms ?? [], [normalize(clean(value.title) + " " + clean(value.summary))]);
    });
    const matchedArtistResearchRecord = record(matchedArtistResearch);
    const matchedGenreResearch = genreResearchItems.find(item => {
      const value = record(item);
      const researchText = normalize(clean(value.title) + " " + clean(value.summary));
      const genreMatch = matches(reference.matchTerms ?? [], [researchText]);
      const territoryTerms = [reference.territory]
        .map(value => normalize(clean(value))).filter(Boolean);
      return genreMatch && territoryTerms.some(term => researchText.includes(term));
    });
    const matchedGenreResearchRecord = record(matchedGenreResearch);
    return [{
      ...reference,
      genreLane: genreMatched ? reference.genreLane
        : matchedBy.includes("language") && matchedBy.includes("artist identity")
          ? "Language and artist-origin context"
          : matchedBy.includes("language") ? "Language-led context" : "Artist-context research anchor",
      city: undefined,
      cityPoint: undefined,
      matchBasis: matchedBy.join(" + ") + " supplied: " + matchedTerm,
      ...(matchedArtistResearch ? {
        artistContextSourceTitle: clean(matchedArtistResearchRecord.title),
        artistContextSourceUrl: clean(matchedArtistResearchRecord.sourceUrl),
        artistContextSourceSummary: clean(matchedArtistResearchRecord.summary),
        artistContextSourceQuality: clean(matchedArtistResearchRecord.sourceQuality) || "secondary",
      } : {}),
      ...(matchedGenreResearch ? {
        genreSceneSourceTitle: clean(matchedGenreResearchRecord.title),
        genreSceneSourceUrl: clean(matchedGenreResearchRecord.sourceUrl),
        genreSceneSourceSummary: clean(matchedGenreResearchRecord.summary),
      } : {}),
    }];
  });
  const dynamicArtistOrigins = sourceBackedArtistOrigins
    .filter(origin => !matchedReferences.some(reference =>
      reference.territory === origin.territory && /artist identity/i.test(reference.matchBasis)))
    .map(origin => ({
      id: "artist-origin-" + origin.territory.toLowerCase().replaceAll(" ", "-"),
      territory: origin.territory,
      genreLane: "Artist-context research anchor",
      context: "The matched artist profile explicitly describes the artist with this country-related context. It is a research anchor only, not evidence of local scene fit, audience demand or commercial performance.",
      sourceTitle: origin.title,
      sourceUrl: origin.url,
      matchTerms: [],
      artistMatchTerms: [],
      matchBasis: "artist identity from artist profile source: " + origin.demonym,
      artistContextSourceTitle: origin.title,
      artistContextSourceUrl: origin.url,
      artistContextSourceSummary: origin.summary,
      artistContextSourceQuality: origin.sourceQuality,
    }));
  return [...matchedReferences, ...dynamicArtistOrigins];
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
  const externalResearch = record(record(context.evidence).externalResearch);
  const evidenceRecord = record(context.evidence);
  const sonicDnaRecord = record(context.sonicDna);
  const researchScope = {
    artist: clean(evidenceRecord.artist) || clean(evidenceRecord.artistName),
    title: clean(evidenceRecord.title) || clean(evidenceRecord.trackTitle),
    genre: clean(evidenceRecord.genre) || clean(record(sonicDnaRecord.genreClassification).primaryGenre),
  };
  const externalItems = array(externalResearch.items).map(record).filter(item =>
    typeof item.title === "string" && typeof item.sourceUrl === "string" && /^https:\/\//i.test(item.sourceUrl)
      && isRelevantExternalResearchItem(item, researchScope)
  ).slice(0, 4);
  const externalResearchLines = externalItems.length
    ? ["EXTERNAL RESEARCH CONTEXT (CONTEXT ONLY; NOT AUDIENCE OR DEMAND EVIDENCE):",
      ...externalItems.map(item => {
        const summary = clean(item.summary);
        const retrieved = clean(item.retrievedAt).slice(0, 10);
        return clean(item.sourceName) + " — " + clean(item.title) + (summary ? ": " + summary : "")
          + " Source: " + clean(item.sourceUrl) + (retrieved ? " (retrieved " + retrieved + ")" : "") + ".";
      })]
    : [];
  if (!result.marketMomentum.length) {
    const lines=[releaseLine,"MARKET MOMENTUM: No attributable territory or audience-performance telemetry was supplied; reach, growth and demand are not inferred. Action: establish a first-party baseline and review source-attributed performance by territory and reporting period."];
    if(hypotheses.length)lines.push("CONDITIONAL TERRITORY RESEARCH DIRECTIONS (PROPOSED; NOT A DEMAND RANKING):",...hypotheses);
    lines.push(...externalResearchLines);
    return lines.join("\n");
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
  if (hypotheses.length) contextLines.push("CONDITIONAL TERRITORY RESEARCH DIRECTIONS (PROPOSED; NOT A DEMAND RANKING):", ...hypotheses);
  contextLines.push(...externalResearchLines);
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
    lines.push("No evidence-supported regional opportunity was generated from comparable market observations; no territory is ranked.");
  }
  if (result.marketMomentum.some(item=>item.status==="OBSERVED")&&result.crossBorderOpportunities.length) {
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
  auditId?: string;
  evidence?: unknown;
  sonicDna?: unknown;
  vocalAndSectionPageData?: unknown;
}): string {
  const evidence=record(input.evidence);
  if (evidence.fixture === true) return "";
  const audio = record(input.sonicDna);
  const durationSeconds = audio.durationSeconds;
  if (audio.provenance !== "uploaded_audio_master" || typeof durationSeconds !== "number" || !finite(durationSeconds) || durationSeconds < 12) return "";
  const persisted = record(audio.vocalArrangementAnalysis);
  const arrangement = {
    ...record(audio.vocalFeatures),
    ...persisted,
    ...record(persisted.vocalAndSectionPageData),
    ...record(input.vocalAndSectionPageData),
  };
  const pageArrangement=record(record(input.vocalAndSectionPageData).arrangementAnalysis);
  const pageCanonicalMapPresent=Array.isArray(pageArrangement.sections);
  const pageCanonicalSections=array(pageArrangement.sections);
  const pageInferredSections=array(record(input.vocalAndSectionPageData).inferredSections);
  const pageSectionProjection=pageCanonicalMapPresent?pageCanonicalSections:pageInferredSections;
  const hasPageSectionProjection=pageCanonicalMapPresent||pageInferredSections.length>0;
  const pageTransitions=pageCanonicalMapPresent
    ?(Array.isArray(pageArrangement.transitions)?pageArrangement.transitions:[])
    :pageInferredSections.length>0
      ?(Array.isArray(record(input.vocalAndSectionPageData).detectedTransitions)?record(input.vocalAndSectionPageData).detectedTransitions:[])
      :(Array.isArray(pageArrangement.transitions)?pageArrangement.transitions:[]);
  const analysis=hasPageSectionProjection
    ?{...record(persisted.arrangementAnalysis),...pageArrangement,
      sections:pageSectionProjection,transitions:pageTransitions}
    :record(arrangement.arrangementAnalysis??persisted.arrangementAnalysis);
  const sections = hasPageSectionProjection
    ? pageSectionProjection
    : array(analysis.sections).length
      ? array(analysis.sections)
      : array(arrangement.inferredSections).length
        ? array(arrangement.inferredSections)
        : array(persisted.inferredSections);
  const transitions = array(analysis.transitions).map(record).filter(transition =>
    finite(transition.timestampSeconds??transition.timeSeconds??transition.timeSec)
  ).sort((left,right)=>Number(left.timestampSeconds??left.timeSeconds??left.timeSec)-Number(right.timestampSeconds??right.timeSeconds??right.timeSec));
  const usable:RecordValue[] = sections.map(record).map((section):RecordValue=>({
    ...section,
    startSeconds:section.startSeconds??section.startSec,
    endSeconds:section.endSeconds??section.endSec,
  })).filter(section =>
    typeof (section.label ?? section.displayLabel ?? section.role ?? section.candidateRole) === "string" &&
    finite(section.startSeconds) && finite(section.endSeconds) &&
    section.startSeconds >= 0 && section.endSeconds > section.startSeconds &&
    section.endSeconds <= durationSeconds + 1
  ).sort((left, right) => Number(left.startSeconds) - Number(right.startSeconds));
  if (!usable.length) return "";
  const auditId=clean(input.auditId);
  const suppliedReview=record(arrangement.humanArrangementReview);
  const suppliedReviewValid=suppliedReview.source==="USER_REVIEW"&&suppliedReview.status==="CONFIRMED"&&
    !!auditId&&suppliedReview.auditId===auditId&&["terminal_sections","section_intervals"].includes(String(suppliedReview.scope??""));
  const listeningReview=record(evidence.humanListeningReview);
  const listeningReviewBelongsToAudit=!!auditId&&clean(listeningReview.auditId)===auditId;
  const eventSections=listeningReviewBelongsToAudit?array(listeningReview.decisions).map(record)
    .filter(item=>item.category==="section"&&["confirm","correct","reject"].includes(String(item.decision??"").toLowerCase())
      &&finite(item.startSeconds)&&finite(item.endSeconds)&&Number(item.endSeconds)>Number(item.startSeconds))
    .map(item=>({
      label:String(item.decision).toLowerCase()==="reject"?"Section":
        String(item.decision).toLowerCase()==="correct"?clean(item.correctedLabel):clean(item.automatedLabel),
      startSeconds:Number(item.startSeconds),endSeconds:Number(item.endSeconds),
      decision:String(item.decision).toLowerCase(),decisionId:clean(item.id??item.decisionId??item.markerId),
      note:clean(item.note),automatedLabel:clean(item.automatedLabel),correctedLabel:clean(item.correctedLabel),
    })).filter(section=>section.decision==="reject"||!!section.label):[];
  const eventReview=eventSections.length?{
    auditId,source:"USER_REVIEW",status:"CONFIRMED",scope:"section_intervals",
    reason:"Human listening decisions apply only to their recorded time ranges; all other measured intervals remain neutral.",
    sections:eventSections,
  }:null;
  const legacyReview=auditId?legacyHumanArrangementReviewForAudit(
    auditId,clean(evidence.artist??evidence.artistName),clean(evidence.title??evidence.trackTitle),durationSeconds
  ):null;
  const review=eventReview??(suppliedReviewValid?suppliedReview:legacyReview);
  const reviewSections=review&&review.source==="USER_REVIEW"&&review.status==="CONFIRMED"&&review.auditId===auditId
    ?array(review.sections).map(record).filter(section=>
      typeof section.label==="string"&&finite(section.startSeconds)&&finite(section.endSeconds)&&Number(section.endSeconds)>Number(section.startSeconds)
    ):[];

  const canonicalSections:RecordValue[]=usable.map((section,index)=>{
    const start=Number(section.startSeconds),end=Number(section.endSeconds);
    const match=reviewSections.map(candidate=>{
      const candidateStart=Number(candidate.startSeconds),candidateEnd=Number(candidate.endSeconds);
      const overlap=Math.max(0,Math.min(end,candidateEnd)-Math.max(start,candidateStart));
      const coverage=overlap/Math.max(end-start,candidateEnd-candidateStart);
      const exact=Math.abs(start-candidateStart)<=3&&Math.abs(end-candidateEnd)<=3;
      return {candidate,coverage,exact};
    }).filter(item=>item.exact||item.coverage>=0.7)
      .sort((a,b)=>Number(b.exact)-Number(a.exact)||b.coverage-a.coverage)[0]?.candidate;
    if(match){
      const rejected=String(match.decision??"").toLowerCase()==="reject"||String(match.label??"")==="Section";
      const reviewedLabel=rejected?"Section":clean(match.label);
      return {...section,label:reviewedLabel,displayLabel:reviewedLabel,status:"HUMAN_REVIEWED",
        humanReviewSource:"USER_REVIEW",humanReviewAuditId:auditId,
        ...(match.decisionId?{humanReviewDecisionId:match.decisionId}:{}),
        reason:clean(match.note)||"Section role supplied by human listening review.",
        abstained:rejected,provisional:rejected,confidence:rejected?0.25:1};
    }
    const alreadyReviewed=String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
      section.humanReviewSource==="USER_REVIEW"&&!!auditId&&clean(section.humanReviewAuditId)===auditId;
    if(alreadyReviewed)return {...section};
    const roleHypothesis=clean(section.candidateRole??section.role??section.displayLabel??section.label);
    const neutralLabel="Section "+(index+1);
    return {...section,label:neutralLabel,displayLabel:neutralLabel,
      ...(roleHypothesis&&!/^(?:section(?:\s+\d+)?|unknown(?:\s+\d+)?|unclassified)$/i.test(roleHypothesis)?{candidateRole:roleHypothesis}:{}),
      status:String(section.status??"PROVISIONAL"),roleStatus:"UNASSIGNED"};
  });
  // Match Page 3's chronological role occurrence policy without promoting
  // these machine hypotheses into public section labels.
  let verseOccurrence=0,chorusOccurrence=0;
  for(const section of canonicalSections){
    if(String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
      section.humanReviewSource==="USER_REVIEW"&&clean(section.humanReviewAuditId)===auditId)continue;
    const candidate=clean(section.candidateRole);
    if(/^verse(?:\s+\d+)?$/i.test(candidate)){
      verseOccurrence++;
      section.candidateRole="Verse "+verseOccurrence;
      if(verseOccurrence>3)section.candidateRoleStatus="ABSTAINED";
    }else if(/^chorus(?:\s+\d+)?$/i.test(candidate)){
      chorusOccurrence++;
      section.candidateRole="Chorus "+chorusOccurrence;
    }
  }
  // Keep the Page 4 candidate-role sequence consistent with the report's
  // chronological occurrence policy. These remain hypotheses, not labels.
    const roleLabel=(section:RecordValue)=>clean(section.label??section.displayLabel??section.role);
  const humanReviewedSections=canonicalSections.filter(section=>
    String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&
    section.humanReviewSource==="USER_REVIEW"&&!!auditId&&clean(section.humanReviewAuditId)===auditId&&
    section.abstained!==true
  );
  const reviewedSequence=humanReviewedSections.slice(0,8).map(section=>
    roleLabel(section)+" "+formatTrackTimestamp(Number(section.startSeconds))+
    "–"+formatTrackTimestamp(Number(section.endSeconds))
  );
  const firstChorus=humanReviewedSections.find(section=>/chorus/i.test(roleLabel(section)));
  const firstVerse=humanReviewedSections.find(section=>/verse/i.test(roleLabel(section)));
  const roleHypotheses=canonicalSections.filter(section=>
    typeof section.candidateRole==="string"&&String(section.candidateRole).trim()&&
    String(section.candidateRoleStatus??"").toUpperCase()!=="ABSTAINED"&&
    !(String(section.status??"").toUpperCase()==="HUMAN_REVIEWED"&&section.abstained===true)
  );
  const transitionTimes=canonicalSections.slice(1).map(section=>formatTrackTimestamp(Number(section.startSeconds)));
  const boundarySummary="The uploaded-master analysis maps "+canonicalSections.length+" sections across "+
    transitionTimes.length+" measured transitions"+(transitionTimes.length?" at "+transitionTimes.join(", "):"")+
    ". These timestamps identify section boundaries, not confirmed musical roles.";
  const hypothesisSummary=roleHypotheses.length
    ?" Provisional model role hypotheses (not confirmed): "+roleHypotheses.map(section=>String(section.label)+" may be "+String(section.candidateRole)).join("; ")+"."
    :"";
  const reviewSummary=reviewedSequence.length
    ?"User listening review confirms these role labels: "+reviewedSequence.join(" · ")+". All other boundaries remain neutral."
    :"No musical role labels are human-reviewed; musical role labels remain unassigned pending listening review, and song-form roles are not established; section numbers identify boundaries only.";
  const canonicalTransitions=canonicalSections.slice(1).map((section,index)=>({
    timestampSeconds:Number(section.startSeconds),
    fromLabel:roleLabel(canonicalSections[index]!),
    toLabel:roleLabel(section),
  }));
  const transitionSummary=canonicalTransitions.length
    ?"Canonical section transitions from the Page 3 arrangement: "+canonicalTransitions.slice(0,8).map(transition=>
      formatTrackTimestamp(transition.timestampSeconds)+" ("+clean(transition.fromLabel)+" → "+clean(transition.toLabel)+")"
    ).join("; ")+"."
    :"No canonical transition cues are available; review phrase changes against the full recording.";
  const transitionNote=firstVerse&&firstChorus
    ?"The first human-reviewed Verse-to-Chorus transition begins at "+formatTrackTimestamp(Number(firstChorus.startSeconds))+
      "; audition the lead-in and opening passage before selecting an excerpt."
    :firstChorus
      ?"The first human-reviewed Chorus begins at "+formatTrackTimestamp(Number(firstChorus.startSeconds))+
        "; audition its lead-in and opening passage before selecting an excerpt."
      :"No human-reviewed Verse or Chorus role is available; do not infer a hand-off between sections or select a hook from section position alone.";
  const actionableReview=humanReviewedSections.length
    ?"Use only the reviewed role labels for section-specific edits; review the remaining neutral boundaries before selecting an excerpt."
    :"Do not infer Verse, Chorus, Bridge, Intro or Outro from section position; complete listening review before section-specific edits or excerpt selection.";
  return "RECORDING-LED CREATIVE OPPORTUNITY: Use the canonical section and transition map on page 3 as the single reference; role names appear as hypotheses unless user listening review confirms them. "+
    boundarySummary+hypothesisSummary+" "+transitionSummary+" "+reviewSummary+" "+transitionNote+" "+actionableReview+
    " Select an excerpt only after listening review; this does not establish lyrical meaning, melody quality, hook memorability or audience response.";
}

function recommendationsBlock(
  culturalReferences: readonly ((typeof CURATED_REGIONAL_CONTEXT_REFERENCES)[number] & { matchBasis: string })[],
  input: { evidence?: unknown; assessment?: unknown; sonicDna?: unknown; tonalResolution?: unknown; vocalAndSectionPageData?: unknown },
  marketEvidenceAvailable: boolean,
): string {
  const evidence=record(input.evidence),rawAssessment=record(input.assessment),audio=record(input.sonicDna);
  const assessment=sanitizeAssessmentForEvidence(rawAssessment,audio,evidence);
  const fixture=evidence.fixture===true;
  const promotion=fixture?{}:record(assessment.promotionPlan??assessment.releaseStrategy);
  const suppliedGenre=clean(evidence.genre);
  const audioGenre=clean(record(audio.genreClassification).primaryGenre);
  const sceneFitReferences = culturalReferences.filter(reference => /(?:genre|language)/i.test(reference.matchBasis));
  const artistContextReferences = culturalReferences.filter(reference =>
    /artist (?:identity|profile)/i.test(reference.matchBasis) && !/(?:genre|language)/i.test(reference.matchBasis));
  const creativeIdentity=fixture?"":canonicalizeCreativeIdentityTonalClaims(clean(assessment.creativeIdentity),input);
  const recordingOpportunity=recordingLedCreativeOpportunity(input);
  const normalizeCopy=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const repeatedCreativeCopy=new Set([creativeIdentity,recordingOpportunity].filter(Boolean).map(normalizeCopy));
  const strengths=(fixture?[]:array(assessment.strengths)).map(clean)
    .filter(value=>value.length>=20&&trackSpecificCopy(value)&&!/fixture|synthetic test|not supplied|not provided/i.test(value)
      &&!(/\b(?:measured|median|mean|ratio|percentile|confidence score|RMS|LUFS|spectral centroid|spectral rolloff|zero[- ]crossing rate|dynamic range|crest factor|BPM|Hz|kHz|dB)\b/i.test(value)&&/\d/.test(value))
      &&!/\b(?:metadata|catalog(?:ue)? identity|recording identity|ISRC|UPC|release date|provider records?)\b/i.test(value)).slice(0,3);
  const explicitTonalResolution=record(input.tonalResolution);
  const audioTonalResolution=record(audio.tonalResolution);
  const harmonicTonalResolution=record(record(audio.harmonicFeatures).tonalResolution);
  const tonalResolution={...harmonicTonalResolution,...audioTonalResolution,...explicitTonalResolution};
  const reviewedTonalSource=[explicitTonalResolution,audioTonalResolution,harmonicTonalResolution].find(source=>{
    const candidate=record(source.humanReview);
    return candidate.source==="operator_review"&&Boolean(clean(candidate.tonic))
      &&(candidate.mode==="major"||candidate.mode==="minor");
  });
  if(reviewedTonalSource)tonalResolution.humanReview=reviewedTonalSource.humanReview;
  const humanReview=record(tonalResolution.humanReview);
  const humanKeyReviewed=humanReview.source==="operator_review"&&Boolean(clean(humanReview.tonic))
    &&(humanReview.mode==="major"||humanReview.mode==="minor");
  const supersededTonalClaim=/\b(?:key|tonic|tonal cent(?:re|er)|circle of fifths|(?:competing\s+)?key\s+(?:readings?|candidates?)|key[- ]dependent)\b|signal-only estimator|reviewed (?:value|key)|tonal reference|too close to assign one key/i;
  const removeSupersededTonalSentence=(value:string)=>humanKeyReviewed
    ?value.split(/(?<=[.!?])\s+/).filter(sentence=>!supersededTonalClaim.test(sentence.trim())).join(" ").trim()
    :value;
  const risks=(fixture?[]:array(assessment.risks)).map(clean).map(removeSupersededTonalSentence)
    .filter(value=>value.length>=20&&trackSpecificCopy(value)&&!/fixture|synthetic test|not supplied|not provided/i.test(value)
      &&!repeatedCreativeCopy.has(normalizeCopy(value))).slice(0,3);
  const playlistCategories=array(promotion.playlistCategories).map(clean).filter(trackSpecificCopy).slice(0,4);
  const pitchingAngles=array(promotion.pitchingAngles).map(clean).filter(value=>trackSpecificCopy(value)&&!/fixture|synthetic test/i.test(value)).slice(0,2);
  const campaignBrief=record(evidence.currentCampaignBrief??evidence.campaignBrief??assessment.campaignBrief);
  const visualContextValues=[evidence.artistVisualIdentity,evidence.visualIdentity,evidence.visualReferences,evidence.approvedVisualAssets,
    evidence.visualDirection,campaignBrief.visualDirection,campaignBrief.visualReferences,campaignBrief.approvedAssets];
  const hasApprovedVisualContext=visualContextValues.some(value=>typeof value==="string"?value.trim().length>=12:Array.isArray(value)?value.length>0:Boolean(value&&typeof value==="object"&&Object.keys(value as Record<string,unknown>).length>0));
  const contentIdeas=hasApprovedVisualContext?array(promotion.contentIdeas).map(clean).filter(value=>trackSpecificCopy(value)&&!/fixture|synthetic test/i.test(value)).slice(0,3):[];
  const career=fixture?{}:record(evidence.artistDevelopmentContext);
  const artistGoals=array(career.artistGoals??career.goals??evidence.artistGoals).map(clean).filter(Boolean).slice(0,3);
  const careerStage=clean(career.careerStage??evidence.careerStage);
  const repertoire=array(career.repertoire??evidence.repertoire)
    .map(value=>typeof value==="string"?value.trim():clean(record(value).title??record(value).description)).filter(Boolean).slice(0,3);
  const partner=fixture?{}:record(assessment.labelPartnerFit);
  const partnerCriteria=array(partner.criteriaToDemonstrate).map(clean).filter(trackSpecificCopy).slice(0,2);
  const rightsGates=array(record(assessment.releaseStrategy).catalogueAndRightsGates??assessment.catalogueAndRightsGates)
    .map(clean).filter(Boolean).slice(0,3);
  const lines:string[]=[];
  const specificCount=[
    creativeIdentity,recordingOpportunity,marketEvidenceAvailable? "market evidence":"",strengths.join(" "),
    risks.join(" "),playlistCategories.join(" "),pitchingAngles.join(" "),contentIdeas.join(" "),
    careerStage,artistGoals.join(" "),repertoire.join(" "),culturalReferences.length?"regional context":"",
    suppliedGenre,audioGenre,
    rightsGates.join(" "),partnerCriteria.join(" ")
  ].filter(Boolean).length;
  if(!specificCount){
    return [
      "A&R SCOPE: This review covers the submitted recording only. artist story, career stage, live capability, audience demand and deal readiness require an approved artist profile, wider repertoire and source-backed market context; they are not inferred here.",
      "PLAYLIST STRATEGY: No named playlist target is supported by this audit. Research current playlist archetypes only after human listening review and confirmation of the recording lane; verify eligibility and submission routes, and do not imply placement or audience fit.",
      "PITCH ANGLE: External pitching remains on hold until the artist approves a positioning statement and campaign objective. Build any later pitch from confirmed credits, a human-reviewed excerpt and source-backed recording details.",
      "CONTENT CONCEPTS: No visual concept is approved. Request the artist's visual direction and approved assets before commissioning content; do not infer visual identity or story from the audio alone.",
      "REGIONAL FIT: No target territory is established. Obtain artist-approved language, origin and community context before selecting regional research leads; do not infer demand from genre alone.",
      "VISUAL DIRECTION: Request an artist-approved visual identity, references and asset permissions before artwork or campaign production.",
      "RIGHTS / DELIVERY: Confirm master and composition ownership, splits, sample clearance and delivery permissions before external pitching or distribution.",
      "ROLL-OUT: Keep activation on hold until the campaign brief, rights approvals, asset schedule and accountable release-team owners are approved.",
      "COMMERCIAL EVIDENCE BOUNDARY: No attributable commercial-performance, audience or territory telemetry was supplied; demand and campaign outcomes are not inferred.",
    ].join("\n");
  }
  if(creativeIdentity)lines.push("A&R CREATIVE READ: "+creativeIdentity);
  if(recordingOpportunity)lines.push(recordingOpportunity);
  if(marketEvidenceAvailable)lines.push("COMMERCIAL EVIDENCE BOUNDARY: Source-attributed market observations are reported separately; recording-led recommendations do not establish demand or forecast outcomes.");
  else lines.push("COMMERCIAL EVIDENCE BOUNDARY: No attributable commercial-performance, audience or territory telemetry was supplied; demand and campaign outcomes are not inferred.");
  if(suppliedGenre)lines.push("RECORDING LANE: Supplied genre cue: "+suppliedGenre+"; this is a recording descriptor, not a confirmed artist lane or audience-demand result.");
  else if(audioGenre)lines.push("RECORDING LANE: Audio-derived genre candidate: "+audioGenre+"; provisional classification only, not a source-confirmed artist lane or audience-demand result.");
  if(strengths.length)lines.push("RECORDING STRENGTHS: "+strengths.join(" "));
  if(risks.length)lines.push("DEVELOPMENT POINTS: "+risks.join(" "));
  if(playlistCategories.length)lines.push("PLAYLIST STRATEGY: Research categories returned by the assessment: "+playlistCategories.join("; ")+". These are research directions, not named playlists or placement claims.");
  else lines.push("PLAYLIST STRATEGY: No named playlist target is supported by this audit. Research current playlist archetypes for the source-returned genre cue after human listening review; verify eligibility and submission routes, and do not imply placement or audience fit.");
  if(pitchingAngles.length)lines.push("PITCH ANGLE: "+pitchingAngles.join(" "));
  else lines.push("PITCH ANGLE: External pitching remains on hold until the artist approves a positioning statement and campaign objective. Build any later pitch from confirmed credits, a human-reviewed excerpt and source-backed recording details.");
  if(contentIdeas.length)lines.push("CONTENT CONCEPTS: "+contentIdeas.join(" "));
  else lines.push("CONTENT CONCEPTS: No visual concept is approved. Request the artist’s visual direction and approved assets before commissioning content; do not infer visual identity or story from the audio alone.");
  if(careerStage||artistGoals.length||repertoire.length){
    lines.push("ARTIST DEVELOPMENT CONTEXT: "+[careerStage?"Career stage: "+careerStage:"",artistGoals.length?"Artist goals: "+artistGoals.join("; "):"",repertoire.length?"Supplied repertoire: "+repertoire.join("; "):""].filter(Boolean).join(" · "));
  }else{
    lines.push("SCOPE LIMIT: This review covers a single recording; artist story, career stage, live capability and deal readiness are not established without an approved artist profile and wider repertoire.");
  }
  if(artistContextReferences.length){
    lines.push("ARTIST-CONTEXT RESEARCH ANCHORS: "+artistContextReferences.slice(0,2).map(reference =>
      reference.territory+" / "+reference.genreLane+"; match basis: "+reference.matchBasis
    ).join("; ")+". These are research anchors only, not evidence of local scene fit or audience demand.");
  }
  if(culturalReferences.length){
    lines.push("REGIONAL RESEARCH LEADS: "+culturalReferences.slice(0,3).map(reference =>
      reference.territory+" / "+reference.genreLane+"; match basis: "+reference.matchBasis
    ).join("; ")+". Proposed investigation prompts only; not a demand ranking.");
  }
  const externalResearch=record(evidence.externalResearch);
  const researchScope={artist:clean(evidence.artist)||clean(evidence.artistName),title:clean(evidence.title)||clean(evidence.trackTitle),genre:suppliedGenre||audioGenre};
  const compactExternalResearch=array(externalResearch.items).map(record).filter(item => {
    const title=clean(item.title),summary=clean(item.summary);
    const genreTerm=researchScope.genre.toLowerCase();
    const genreContextMatches=Boolean(genreTerm&&(title+" "+summary).toLowerCase().includes(genreTerm));
    return typeof item.sourceUrl==="string"&&/^https:\/\//i.test(item.sourceUrl)
      &&(item.researchScope==="genre_scene"||(item.use==="context_only"&&genreContextMatches));
  }).slice(0,2);
  if(compactExternalResearch.length){
    lines.push("EXTERNAL RESEARCH CONTEXT (CONTEXT ONLY; NOT AUDIENCE EVIDENCE; NOT DEMAND EVIDENCE): "+
      compactExternalResearch.map(item=>clean(item.sourceName)+" — "+clean(item.title)+
        (clean(item.summary)?": "+clean(item.summary).slice(0,140):"")+
        (clean(item.retrievedAt)?" (retrieved "+clean(item.retrievedAt).slice(0,10)+")":"")+
        " ["+clean(item.sourceUrl)+"]").join("; ")+".");
  }
  if(sceneFitReferences.length||artistContextReferences.length){
    lines.push("REGIONAL RESEARCH ACTION: Use the dated, source-linked research leads shown in the regional map as investigation prompts only. Validate local relevance with artist-approved context and a measurable low-risk test; the markers do not establish audience demand, fanbase or market ranking.");
  }else if(suppliedGenre||audioGenre){
    lines.push("REGIONAL RESEARCH ACTION: Investigate relevant local scenes using the recording's "+(suppliedGenre?"supplied genre cue "+suppliedGenre:"provisional audio genre cue "+audioGenre)+" as a starting point only. No territory or audience demand is inferred.");
  }else{
    lines.push("REGIONAL RESEARCH: No defensible territory lead is established. Obtain artist-approved context and dated local research before prioritising a market.");
  }
  if(rightsGates.length)lines.push("RIGHTS / DELIVERY FINDINGS: "+rightsGates.join(" "));
  else lines.push("RIGHTS / DELIVERY: Confirm master and composition ownership, splits, sample clearance and delivery permissions before external pitching or distribution.");
  if(!hasApprovedVisualContext)lines.push("VISUAL DIRECTION: Request an artist-approved visual identity, references and asset permissions before artwork or campaign production.");
  const hasCurrentCampaignBrief=Boolean(record(evidence.currentCampaignBrief??evidence.campaignBrief).objective
    ??record(evidence.currentCampaignBrief??evidence.campaignBrief).objectives
    ??record(evidence.currentCampaignBrief??evidence.campaignBrief).goal);
  if(!hasCurrentCampaignBrief)lines.push("ROLL-OUT: Keep activation on hold until the campaign brief, rights approvals, asset schedule and accountable release-team owners are approved.");
  if(partnerCriteria.length)lines.push("PARTNER READINESS CRITERIA: "+partnerCriteria.join(" "));
  return lines.join("\n");
}

/** Guarantees Page 4 has both required content blocks and rebuilds missing blocks from the report's evidence. */
export function ensurePredictiveOutlookBlocks(
  blocks: readonly OutlookBlock[],
  input?: PredictiveOutlookInput,
): OutlookBlock[] {
  const rebuilt=input?buildPredictiveOutlookBlocks(input):[];
  const regional=rebuilt.find(block=>block.label==="REGIONAL MARKET MAP")
    ??(input?blocks.find(block=>block.label==="REGIONAL MARKET MAP"):undefined)
    ??{label:"REGIONAL MARKET MAP",value:"No regional evidence is available to build a track-specific map. Request artist-approved context and gather dated cultural research before assigning a target territory.",provenance:"RESEARCH CONTEXT REQUIRED",marketVisuals:[]};
  const recommendations=rebuilt.find(block=>block.label==="A&R RECOMMENDATIONS")
    ??(input?blocks.find(block=>block.label==="A&R RECOMMENDATIONS"):undefined)
    ??{label:"A&R RECOMMENDATIONS",value:"No A&R recommendation input is available. Complete recording identity, human listening review and an approved artist brief before making track-specific recommendations.",provenance:"RESEARCH ACTION REQUIRED"};
  return [regional,recommendations];
}

export function buildPredictiveOutlookBlocks(input: PredictiveOutlookInput): OutlookBlock[] {
  const result = buildPredictiveTrendResult({
    generatedAt: input.generatedAt,
    audioFeatures: measuredAudioFeatures(input),
    regionalProfiles: INITIAL_REGIONAL_POCKET_COVERAGE,
    marketObservations: input.marketObservations ?? [],
  });
  const regionalReferences = matchedRegionalContextReferences(input.sonicDna, input.evidence, input.assessment);
  const evidenceRecord=record(input.evidence),audioRecord=record(input.sonicDna);
  const mapResearchItems=array(record(evidenceRecord.externalResearch).items).map(record).filter(item =>
    typeof item.title==="string"&&typeof item.sourceUrl==="string"&&/^https:\/\//i.test(item.sourceUrl)
  );
  const normalizedNeedle=(value:string)=>value.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const recordingContextItems=mapResearchItems.filter(item=>{
    const scope=clean(item.researchScope);
    const pageTitle=normalizedNeedle(clean(item.title));
    const artist=normalizedNeedle(clean(evidenceRecord.artist));
    const title=normalizedNeedle(clean(evidenceRecord.title));
    return isRelevantExternalResearchItem(item,{
      artist:clean(evidenceRecord.artist)||null,
      title:clean(evidenceRecord.title)||null,
      genre:clean(evidenceRecord.genre)||clean(record(audioRecord.genreClassification).primaryGenre)||null,
    })&&(scope==="recording_context"||(Boolean(artist&&title)&&pageTitle.includes(artist)&&pageTitle.includes(title)));
  }).slice(0,2);
  const referencesByTerritory = new Map<string, typeof regionalReferences>();
  for (const reference of regionalReferences) {
    const existing = referencesByTerritory.get(reference.territory) ?? [];
    existing.push(reference);
    referencesByTerritory.set(reference.territory, existing);
  }
  const mapReferences = [...referencesByTerritory.entries()].map(([territory, references]) => {
    const artistSource = references.find(reference => "artistContextSourceUrl" in reference && Boolean(reference.artistContextSourceUrl));
    const artistSummary = artistSource && "artistContextSourceSummary" in artistSource ? clean(artistSource.artistContextSourceSummary) : "";
    const artistSourceTitle = artistSource && "artistContextSourceTitle" in artistSource ? clean(artistSource.artistContextSourceTitle) : "";
    const artistSourceUrl = artistSource && "artistContextSourceUrl" in artistSource ? clean(artistSource.artistContextSourceUrl) : "";
    const artistSourceQuality = artistSource && "artistContextSourceQuality" in artistSource ? clean(artistSource.artistContextSourceQuality) : "";
    const genreSource = references.find(reference => "genreSceneSourceUrl" in reference && Boolean(reference.genreSceneSourceUrl));
    const genreSourceTitle = genreSource && "genreSceneSourceTitle" in genreSource ? clean(genreSource.genreSceneSourceTitle) : "";
    const genreSourceUrl = genreSource && "genreSceneSourceUrl" in genreSource ? clean(genreSource.genreSceneSourceUrl) : "";
    const genreSummary = genreSource && "genreSceneSourceSummary" in genreSource ? clean(genreSource.genreSceneSourceSummary) : "";
    const context = [...new Set(references.map(reference => reference.context))].join(" ")
      + (artistSummary ? " Artist-profile source context: " + artistSummary : "")
      + (artistSourceTitle && artistSourceUrl ? " Artist-profile source: " + artistSourceTitle + " (" + artistSourceUrl + ")." : "")
      + (artistSourceQuality ? " Artist-profile source quality: " + artistSourceQuality + "." : "")
      + (genreSummary ? " Genre-scene research source context: " + genreSummary : "")
      + (genreSourceTitle && genreSourceUrl ? " Genre-scene research source: " + genreSourceTitle + " (" + genreSourceUrl + ")." : "");
    return {
      ...references[0],
      territory,
      genreLane: [...new Set(references.map(reference => reference.genreLane))].join(" / "),
      matchBasis: [...new Set(references.map(reference => reference.matchBasis))].join("; "),
      context,
    };
  });
  const sceneFitReferences = mapReferences.filter(reference => /(?:genre|language)/i.test(reference.matchBasis));
  const artistOriginReferences = mapReferences.filter(reference =>
    /artist (?:identity|profile)/i.test(reference.matchBasis) && !/(?:genre|language)/i.test(reference.matchBasis));
  const artistOriginTerritories = new Set(artistOriginReferences.map(reference => reference.territory));
  const multiRegionCoverageAliases: Record<string, string[]> = {
    "Europe, East Asia and South Africa": ["Europe", "East Asia", "South Africa"],
    "United Kingdom, North America and Africa": ["United Kingdom", "North America", "Africa"],
    "Jamaica, United Kingdom and United States": ["Jamaica", "United Kingdom", "United States"],
  };
  const researchCoverageByReference = new Map<string, { reference: (typeof CURATED_REGIONAL_CONTEXT_REFERENCES)[number]; territory: string; city?: string }>();
  for (const reference of CURATED_REGIONAL_CONTEXT_REFERENCES) {
    if (!reference.sourceTitle.trim() || !(reference.sourceUrl.startsWith("https://") || reference.sourceUrl.startsWith("http://"))) continue;
    const territories = multiRegionCoverageAliases[reference.territory] ?? [reference.territory];
    for (const territory of territories) {
      const city = territories.length === 1 ? reference.city : undefined;
      const key = territory + "|" + (city ?? "");
      if (!researchCoverageByReference.has(key)) researchCoverageByReference.set(key, { reference, territory, ...(city ? { city } : {}) });
    }
  }
  const coverageReferences = [...researchCoverageByReference.values()];
  const coveragePriority = [
    "South Africa", "Nigeria", "Ghana", "Senegal", "Côte d’Ivoire and relevant Ivorian diaspora contexts",
    "United Kingdom", "North America", "United States", "Latin America and the Spanish-speaking Caribbean",
    "South Korea, with wider East Asian and global K-pop discovery contexts", "Jamaica", "Europe",
    "Kenya", "Cameroon", "North Africa, with particular attention to Algeria", "Democratic Republic of the Congo and Central African diaspora contexts",
  ];
  const prioritizedCoverage = coveragePriority
    .map(territory => coverageReferences.find(reference => reference.territory === territory))
    .filter((reference): reference is (typeof coverageReferences)[number] => Boolean(reference));
  const prioritizedKeys = new Set(prioritizedCoverage.map(reference => reference.territory + "|" + (reference.city ?? "")));
  const researchCoverage = record(input.evidence).fixture === true ? [] : [...prioritizedCoverage, ...coverageReferences.filter(reference =>
    !prioritizedKeys.has(reference.territory + "|" + (reference.city ?? ""))
  )].filter(reference => !artistOriginTerritories.has(reference.territory)).slice(0, 16);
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
    ...mapReferences.map(reference => {
      const hasSceneFitEvidence = /(?:genre|language)/i.test(reference.matchBasis);
      const visualKind: RegionalMarketVisual["kind"] = hasSceneFitEvidence ? "PREDICTED_CULTURAL_FIT" : "RESEARCH_COVERAGE";
      return {
        territory: reference.territory,
        metric: "cultural_context",
        status: hasSceneFitEvidence ? "PREDICTED_CULTURAL_FIT" : "RESEARCH_COVERAGE",
        kind: visualKind,
        growthRate: null,
        acceleration: null,
        concentrationShare: null,
        observationCount: 0,
        basis: [reference.genreLane, reference.matchBasis, reference.context,
          hasSceneFitEvidence ? "Strategic scene-fit hypothesis only; not audience demand."
            : "Artist-origin research context only; not a market-fit or audience-demand signal."],
        sourceTitle: !hasSceneFitEvidence && "artistContextSourceTitle" in reference
          ? clean(reference.artistContextSourceTitle) || reference.sourceTitle : reference.sourceTitle,
        sourceUrl: !hasSceneFitEvidence && "artistContextSourceUrl" in reference
          ? clean(reference.artistContextSourceUrl) || reference.sourceUrl : reference.sourceUrl,
      };
    }),
    ...researchCoverage.map(({ reference, territory, city }) => ({
      territory,
      ...(city ? { city } : {}),
      metric: "cultural_context",
      status: "RESEARCH_COVERAGE",
      kind: "RESEARCH_COVERAGE" as const,
      growthRate: null,
      acceleration: null,
      concentrationShare: null,
      observationCount: 0,
      basis: [reference.genreLane, "Curated source-backed cultural research coverage only; not a track-specific fit or audience-demand signal.", reference.context],
      sourceTitle: reference.sourceTitle,
      sourceUrl: reference.sourceUrl,
    })),
  ];
  const culturalBasis=[...new Set(sceneFitReferences.map(reference=>reference.matchBasis))];
  const recordingResearchDisclosure=recordingContextItems.length
    ? "Recording-specific secondary research context: "+recordingContextItems.map(item=>{
        const summary=clean(item.summary),retrievedAt=clean(item.retrievedAt);
        return clean(item.title)+(summary?": "+summary:"")+" Source: "+clean(item.sourceUrl)+(retrievedAt?" (retrieved "+retrievedAt.slice(0,10)+")":"");
      }).join(" | ")+". This is contextual reference material, not audio evidence, audience demand or performance data."
    : "";
  const mapDisclosure=visuals.length ? [
    "The global atlas includes clickable, source-backed cultural research references; grey coverage markers show where documented context is available, not where this recording has proven audience fit.",
    sceneFitReferences.length
      ? "Track-specific scene-fit hypotheses are separately marked and use explicitly supplied "+culturalBasis.join("; ")+". "
      : "No track-specific genre- or language-led scene-fit hypothesis is established from the current evidence. ",
    artistOriginReferences.length
      ? "Artist-context markers are research anchors only; they do not establish local scene fit, audience demand or commercial performance."
      : "",
    recordingResearchDisclosure,
    result.marketMomentum.some(item=>item.status==="OBSERVED")
      ? "Observed market records are shown separately; they are not inferred from cultural references."
      : "No attributable territory or audience-performance telemetry was supplied; audience reach, growth and territory performance are not inferred.",
  ].filter(Boolean).join(" ") : "No track-specific regional observations or qualified cultural-context matches are available. Request artist-approved origin, language and scene context, then collect current source-backed research; no audience reach or territory performance is inferred.";
  return [
    {
      label: "REGIONAL MARKET MAP",
      value: mapDisclosure,
      provenance: visuals.length ? "CURATED GLOBAL RESEARCH COVERAGE / SOURCE-ATTRIBUTED MARKET OBSERVATIONS / QUALIFIED CULTURAL CONTEXT" : "RESEARCH CONTEXT REQUIRED",
      marketVisuals: visuals,
    },
    {
      label: "A&R RECOMMENDATIONS",
      value: recommendationsBlock(regionalReferences, input, result.marketMomentum.some(item => item.status === "OBSERVED")),
      provenance: "ASSESSMENT OUTPUT · track-specific findings and explicit missing-result states",
    },
  ];
}
