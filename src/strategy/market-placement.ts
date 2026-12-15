import { resolveMarketingLifecycle } from "./release-lifecycle.js";

export type StrategyStatus = "available" | "unavailable" | "review_required" | "blocked";

export interface MarketPlacementInput {
  executionMode: "master" | "combined" | "dsp_link";
  evidence: Record<string, unknown>;
  sonicDna: Record<string, unknown> | null;
  playlistDiscovery?: unknown;
}

export interface PlaylistTarget {
  rank: number;
  provider: string;
  name: string;
  url: string;
  retrievedAt: string | null;
  matchStatus: "isrc_present" | "isrc_not_found" | "membership_unverified";
  priorityScore: number;
  matchBasis: string[];
  limitations: string[];
}

export interface TerritoryPriorities {
  status: "available" | "unavailable";
  reason: string;
  provider: string | null;
  metric: string | null;
  reportingPeriod: string | null;
  retrievedAt: string | null;
  territories: Array<{ countryCode: string; value: number }>;
}

export interface ShortFormHooks {
  status: "available" | "unavailable";
  method: string;
  segments: Array<{
    startSeconds: number;
    endSeconds: number;
    score: number;
    scoreType: "relative_signal_peak_priority";
    signals: string[];
  }>;
  limitations: string[];
}

export interface PositioningRecommendation {
  status: "review_required" | "blocked";
  reason: string;
  basis: string[];
  limitations: string[];
}

export interface IsrcCoverageSummary {
  status: "RESOLVED" | "ISRC_UNRESOLVED";
  isrc: string | null;
  resolvedVia: "musicbrainz" | "dsp_metadata" | "id3_metadata" | "unresolved";
  linkedReleasesCount: number;
  matchedPlatforms: string[];
  catalogPresenceTier: "MULTI_PLATFORM" | "SINGLE_PLATFORM" | "MUSICBRAINZ_ONLY" | "NO_CATALOG_MATCH";
  boundaryNote: string;
}
export interface CommercialStrategy {
  marketVerdict: "PROPOSED";
  releaseDateVerdict: "DETERMINED" | "UNDETERMINED";
  releaseLifecycle: "POST_RELEASE" | "PRE_RELEASE";
  primaryLane: { label: string; rationale: string; verdict: "PROPOSED" };
  adjacentLanes: Array<{ label: string; rationale: string; verdict: "PROPOSED" }>;
  artistMarketPositioning: { status: "observed" | "proposed" | "not_supplied"; statement: string; audienceSegments: string[]; differentiators: string[]; territoryApproach: string };
  audienceContexts: string[];
  shortFormAngles: string[];
  playlistPitchHooks: string[];
  partnerFitCriteria: string[];
  industryPractice: string[];
  syncFit: { status: "REVIEW_REQUIRED" | "BLOCKED"; rationale: string };
  catalogueAndRightsGates: string[];
  kpis: Array<{ metric: string; target: string; verification: string; status: "actionable" | "awaiting_telemetry" | "verify_source" }>;
  limitations: string[];
}
export interface MarketPlacementPlan {
  version: "market-placement-v1";
  isrcCoverage: IsrcCoverageSummary;
  commercialStrategy: CommercialStrategy;
  playlistPresence: PlaylistTarget[];
  playlistTargets: PlaylistTarget[];
  acousticSimilarity: { status: "unavailable"; reason: string };
  territoryPriorities: TerritoryPriorities;
  shortFormHooks: ShortFormHooks;
  positioning: {
    dj: PositioningRecommendation;
    club: PositioningRecommendation;
    sync: PositioningRecommendation;
  };
  rollout: Array<{
    phase: "pre_release" | "release_window" | "post_release";
    actions: string[];
    gates: string[];
  }>;
  globalLimitations: string[];
}

const arrayValue = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const finite = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const clean = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const unique = (values: string[]): string[] => [...new Set(values.filter(Boolean))];

function playlistTargets(value: unknown): PlaylistTarget[] {
  const discovery = record(value);
  const candidates = Array.isArray(discovery.candidates) ? discovery.candidates : [];
  const targets = candidates.flatMap((raw) => {
    const item = record(raw);
    const provider = clean(item.provider);
    const name = clean(item.name);
    const url = clean(item.url);
    if (!provider || !name || !/^https:\/\//i.test(url)) return [];
    const matchBasis = Array.isArray(item.matchBasis)
      ? unique(item.matchBasis.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()))
      : [];
    const containsIsrc = item.containsIsrc === true;
    const genreMatches = Array.isArray(item.genreMatches) ? item.genreMatches.filter((entry) => typeof entry === "string") : [];
    const moodMatches = Array.isArray(item.moodMatches) ? item.moodMatches.filter((entry) => typeof entry === "string") : [];
    const priorityScore = Math.min(85, (genreMatches.length ? 55 : 0) + Math.min(20, genreMatches.length * 5) + Math.min(10, moodMatches.length * 5));
    return [{
      rank: 0,
      provider,
      name,
      url,
      retrievedAt: clean(item.retrievedAt) || null,
      matchStatus: containsIsrc ? "isrc_present" as const : item.containsIsrc === false ? "isrc_not_found" as const : "membership_unverified" as const,
      priorityScore,
      matchBasis,
      limitations: [
        "A catalogue match is a targeting lead, not curator interest, editorial acceptance, playlist placement or audience demand.",
        ...(item.containsIsrc === null || item.containsIsrc === undefined ? ["Playlist membership was not established for this provider result."] : []),
      ],
    }];
  });
  targets.sort((a, b) => b.priorityScore - a.priorityScore || a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name));
  return targets.slice(0, 8).map((item, index) => ({ ...item, rank: index + 1 }));
}

function isIsoCountryCode(value: string): boolean {
  if (!/^[A-Z]{2}$/.test(value)) return false;
  const name = new Intl.DisplayNames(["en"], { type: "region" }).of(value);
  return Boolean(name && name !== value && name !== "Unknown Region");
}

function territoryPriorities(evidence: Record<string, unknown>): TerritoryPriorities {
  const telemetry = record(evidence.audienceTelemetry);
  const provider = clean(telemetry.provider);
  const metric = clean(telemetry.metric);
  const reportingPeriod = clean(telemetry.reportingPeriod);
  const retrievedAt = clean(telemetry.retrievedAt);
  const rawTerritories = Array.isArray(telemetry.territories) ? telemetry.territories : [];
  const valid = telemetry.verified === true
    && provider.length > 0
    && metric.length > 0
    && reportingPeriod.length > 0
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(retrievedAt)
    && Number.isFinite(Date.parse(retrievedAt))
    && rawTerritories.length > 0
    && rawTerritories.every((raw) => {
      const item = record(raw);
      return isIsoCountryCode(clean(item.countryCode))
        && finite(item.value) !== null
        && (finite(item.value) as number) >= 0;
    });
  if (!valid) {
    return {
      status: "unavailable",
      reason: "No territory-level audience telemetry is available from a named provider, metric, reporting period and retrieval timestamp. Territory priorities are withheld rather than inferred from genre or artist location.",
      provider: null, metric: null, reportingPeriod: null, retrievedAt: null, territories: [],
    };
  }
  const territories = rawTerritories.map((raw) => ({
    countryCode: clean(record(raw).countryCode),
    value: finite(record(raw).value) as number,
  })).sort((a, b) => b.value - a.value || a.countryCode.localeCompare(b.countryCode));
  return { status: "available", reason: "Ranked by the supplied provider metric; values are not combined across providers or reporting periods.", provider, metric, reportingPeriod, retrievedAt, territories };
}

function shortFormHooks(sonicDna: Record<string, unknown> | null, executionMode: MarketPlacementInput["executionMode"]): ShortFormHooks {
  const unavailable = (reason: string): ShortFormHooks => ({
    status: "unavailable", method: "onset and signal-level review", segments: [],
    limitations: [reason, "Candidates are edit suggestions, not confirmed musical hooks; human listening and rights review are required before publication."],
  });
  if (executionMode === "dsp_link" || clean(sonicDna?.provenance) !== "uploaded_audio_master") {
    return unavailable("Timestamped excerpts require an uploaded master; catalogue metadata cannot establish audio peak locations.");
  }
  const duration = finite(sonicDna?.durationSeconds);
  const rhythm = record(sonicDna?.rhythmFeatures);
  const envelope = Array.isArray(rhythm.onsetEnvelope) ? rhythm.onsetEnvelope.map(finite) : [];
  if (duration === null || duration < 8 || envelope.length < 4 || envelope.some((value) => value === null || value < 0)) {
    return unavailable("A usable master duration and bounded onset envelope were not available for excerpt selection.");
  }
  const peaks = envelope as number[];
  if (Math.max(...peaks) <= 0) return unavailable("The onset envelope contains no positive transient peaks to prioritize.");
  const profile = record(sonicDna?.acousticFeatureProfile);
  const summaries = Array.isArray(profile.windowSummaries) ? profile.windowSummaries.map(record) : [];
  const rmsValues = summaries.map((item) => finite(item.rmsDbfs)).filter((value): value is number => value !== null);
  if (!summaries.length || !rmsValues.length) return unavailable("Windowed RMS summaries were unavailable, so onset peaks cannot be paired with energy context.");
  const minRms = rmsValues.length ? Math.min(...rmsValues) : 0;
  const maxRms = rmsValues.length ? Math.max(...rmsValues) : 0;
  const energyAt = (time: number): number => {
    if (!summaries.length || !rmsValues.length) return 0.5;
    let nearest: Record<string, unknown> | null = null, distance = Number.POSITIVE_INFINITY;
    for (const item of summaries) {
      const start = finite(item.startSeconds);
      if (start === null) continue;
      const delta = Math.abs(start - time);
      if (delta < distance) { distance = delta; nearest = item; }
    }
    const rms = nearest ? finite(nearest.rmsDbfs) : null;
    return rms === null || maxRms === minRms ? 0.5 : Math.max(0, Math.min(1, (rms - minRms) / (maxRms - minRms)));
  };
  const localPeaks = peaks.map((value, index) => ({ value, index }))
    .filter(({ value, index }) => value > 0 && value >= (peaks[index - 1] ?? -1) && value >= (peaks[index + 1] ?? -1))
    .map(({ value, index }) => {
      const peakTime = (index + 0.5) / peaks.length * duration;
      const energy = energyAt(peakTime);
      return { peakTime, score: Math.round(Math.max(0, Math.min(100, (value * 0.7 + energy * 0.3) * 100))), energy, onset: value };
    })
    .sort((a, b) => b.score - a.score || a.peakTime - b.peakTime);
  const clipLength = Math.min(12, duration);
  const segments: ShortFormHooks["segments"] = [];
  for (const peak of localPeaks) {
    if (segments.some((segment) => Math.abs((segment.startSeconds + segment.endSeconds) / 2 - peak.peakTime) < clipLength)) continue;
    const startSeconds = Math.max(0, Math.min(duration - clipLength, peak.peakTime - clipLength / 2));
    const endSeconds = startSeconds + clipLength;
    segments.push({
      startSeconds: Number(startSeconds.toFixed(2)),
      endSeconds: Number(endSeconds.toFixed(2)),
      score: peak.score,
      scoreType: "relative_signal_peak_priority",
      signals: unique([...(peak.onset > 0 ? ["onset/transient peak"] : []), ...(peak.energy > 0.5 ? ["higher relative windowed RMS"] : ["windowed RMS context"]) ]),
    });
    if (segments.length === 3) break;
  }
  if (!segments.length) return unavailable("No distinct local onset peaks were found in the uploaded master.");
  return {
    status: "available", method: "Onset and relative signal-level review", segments,
    limitations: [
      "Priority scores are relative signal-ranking aids, not probabilities, retention predictions or proof of a memorable hook.",
      "The downsampled onset envelope and sparse windowed RMS summaries locate candidate excerpts; human listening must confirm musical context, lyrics, clean edit boundaries and suitability.",
      "Candidates are edit suggestions, not confirmed musical hooks; human listening and rights review are required before publication.",
    ],
  };
}

function positioning(sonicDna: Record<string, unknown> | null, evidence: Record<string, unknown>): MarketPlacementPlan["positioning"] {
  const bpm = finite(sonicDna?.bpm);
  const alternateTempo = finite(sonicDna?.alternateTempo);
  const confidence = finite(sonicDna?.tempoConfidence);
  const key = clean(sonicDna?.key);
  const mode = clean(sonicDna?.mode);
  const keyConfidence = finite(sonicDna?.keyConfidence);
  const keyAgreement = finite(sonicDna?.keySegmentAgreement);
  const rhythm = record(sonicDna?.rhythmFeatures);
  const energy = record(record(sonicDna?.acousticFeatureProfile).predictions);
  const energyPrediction = record(energy.energy);
  const masterProvenance = clean(sonicDna?.provenance) === "uploaded_audio_master";
  const reliableTempo = masterProvenance && bpm !== null && bpm >= 40 && bpm <= 240 && confidence !== null && confidence >= 0.5;
  const beatGrid = clean(rhythm.beatGridStatus) === "tentative";
  const energyAvailable = energyPrediction.status === "provisional" && ["low", "moderate", "high"].includes(clean(energyPrediction.label));
  const reliableKey = masterProvenance && Boolean(key) && ["major", "minor"].includes(mode) && keyConfidence !== null && keyConfidence >= 0.8 && keyAgreement !== null && keyAgreement >= 0.8;
  const djBasis = [ "Measured tempo: " + bpm + " BPM", "Tentative beat-grid evidence is present" ];
  if (alternateTempo !== null && bpm !== null && alternateTempo !== bpm) djBasis.push("Alternate metrical interpretation: " + alternateTempo + " BPM; this is an alternate half/double-time reading, not a second independent tempo.");
  if (reliableKey) djBasis.push("Harmonic estimate: " + key + " " + mode + " (key consistency across the analyzed sections).");
  const dj: PositioningRecommendation = reliableTempo && beatGrid
    ? { status: "review_required", reason: "The uploaded master has a reportable tempo and a tentative beat guide; audition and DJ transition testing are still required.", basis: djBasis, limitations: ["Tempo and beat-grid evidence do not establish DJ demand, mix compatibility or venue support.", ...(reliableKey ? ["The key estimate is a harmonic-mixing cue only; human confirmation is still required."] : [])] }
    : { status: "blocked", reason: "DJ positioning requires a reliable tempo reading and a tentative beat guide.", basis: [], limitations: ["No DJ suitability claim is made from metadata-only or low-confidence tempo candidates."] };
  const club: PositioningRecommendation = reliableTempo && beatGrid && energyAvailable
    ? { status: "review_required", reason: "Tempo, tentative beat-grid and provisional energy evidence justify a human club-play test, not a venue or audience claim.", basis: ["Measured tempo: " + bpm + " BPM", "Provisional audio energy: " + clean(energyPrediction.label), "Tentative beat-grid evidence is present"], limitations: ["Provisional energy is heuristic, not a calibrated perceptual score; these signals are not evidence of venue demand or dancefloor response."] }
    : { status: "blocked", reason: "Club positioning requires a reportable tempo, a tentative beat guide and a provisional energy estimate.", basis: [], limitations: ["No club-fit conclusion is inferred from genre labels or catalogue popularity alone."] };
  const rights = clean(evidence.rightsStatus).toLowerCase();
  const rightsCleared = ["cleared", "rights_cleared"].includes(rights);
  const approved = evidence.masterApproved === true;
  const sync: PositioningRecommendation = rightsCleared && approved
    ? { status: "review_required", reason: "Rights and master-approval fields are marked complete; a human sync brief, edit/version review and chain-of-title check are still required.", basis: ["Rights status: " + rights, "Master approval: confirmed"], limitations: ["This is not a sync match or clearance; no brief, usage, territory, term, media or fee has been supplied."] }
    : { status: "blocked", reason: "Sync outreach remains on hold until rights clearance and approved master are in place.", basis: [], limitations: ["No sync suitability or clearance is inferred from audio features, ISRC or catalogue presence."] };
  return { dj, club, sync };
}

function rollout(targetCount: number, hooksAvailable: boolean, territoryStatus: TerritoryPriorities["status"], lifecycle: CommercialStrategy["releaseLifecycle"]): MarketPlacementPlan["rollout"] {
  const preRelease = lifecycle === "PRE_RELEASE";
  return [
    {
      phase: "pre_release",
      actions: preRelease ? [
        "Confirm artist, title, ISRC, ownership, splits and sample-clearance details before third-party pitching.",
        targetCount ? "Review provider-returned playlist leads, eligibility rules and submission routes; do not describe a lead as a placement." : "Do not invent playlist targets; prepare a shortlist only when identity and provider access are available.",
        "Complete distributor delivery, artwork, credits, EPK and approved campaign assets; configure pre-save/pre-add only where supported by the destination platform.",
        hooksAvailable ? "Have a human listener audition timestamped excerpt candidates, select clean edit boundaries and approve captions and visual assets." : "Select any short-form excerpt through human listening; no master-derived timestamp candidate is currently available.",
      ] : [
        "Audit the original distributor delivery, rights, credits, artwork and release-version records; correct gaps without presenting the catalogue as an upcoming launch.",
        targetCount ? "Verify each provider-returned playlist lead against the supplied DSP catalogue link; distinguish confirmed ISRC presence from playlist placement." : "Review catalogue and playlist evidence before selecting re-pitch targets; do not infer placement.",
        "Reconcile artist, title, ISRC, ownership, splits and sample-clearance evidence before catalogue-specific outreach.",
      ],
      gates: ["Rights and identity confirmed", "Final master and release metadata checked", "No unsupported audience or placement claims"],
    },
    {
      phase: "release_window",
      actions: preRelease ? [
        "Confirm distributor delivery and platform ingestion; validate the live destination URL and metadata before announcing availability.",
        "Submit eligible platform pitches within each provider's actual lead time and record submission status, not assumed acceptance.",
        "Coordinate approved social, video, press and direct-to-fan assets with trackable campaign links.",
      ] : [
        "Audit actual release-window delivery and pitch records; record reported outcomes and correct missing metadata or version mappings.",
        "Re-check current playlist membership separately from editorial placement, saves, streams and audience engagement.",
        "Test DJ/club positioning or sync outreach only after human review, rights clearance and an appropriate partner brief.",
      ],
      gates: ["Delivery and release identity independently checked", "Campaign or catalogue assets approved", "Partner outreach recorded with source and response status"],
    },
    {
      phase: "post_release",
      actions: preRelease ? [
        "After the release is live, establish a dated platform-native baseline for streams, unique listeners, saves, playlist adds and territory metrics.",
        "Compare campaign outcomes only where platform-native reports or attributable analytics supply the measurements.",
        "Record actual outreach, responses and campaign outcomes; update the next cycle from observed results rather than assumed conversion.",
      ] : [
        "Audit catalogue metadata, artwork, credits and release-version parity across the supplied DSP record and independent sources.",
        "Re-pitch only to qualified curators and partners using confirmed identity, documented prior outcomes and current eligibility rules.",
        "Create creator/UGC cutdowns from human-approved hook windows; measure saves, completion, visits and territory response only from attributable reporting.",
        territoryStatus === "available" ? "Prioritize territories using the supplied provider-attributed metric and its stated reporting period; do not combine incomparable measures." : "Collect provider-attributed territory, listener and engagement telemetry with a named reporting period before ranking markets.",
      ],
      gates: ["Reporting window and provider defined", "Metrics retained with retrieval timestamps", "No inferred revenue, audience demand or campaign success"],
    },
  ];
}


function metadataRecords(evidence: Record<string, unknown>): Record<string, unknown>[] {
  return (Array.isArray(evidence.metadataSources) ? evidence.metadataSources : [])
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item));
}
function isrcCoverage(evidence: Record<string, unknown>): IsrcCoverageSummary {
  const records = metadataRecords(evidence);
  const claims = [clean(evidence.isrc), clean(record(evidence.identity).isrc), ...records.map(item => clean(item.isrc))]
    .filter(value => /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(value.replace(/[\s-]/g,"").toUpperCase()))
    .map(value => value.replace(/[\s-]/g,"").toUpperCase());
  const isrc = claims[0] ?? null;
  const matched = isrc ? records.filter(item => clean(item.isrc).replace(/[\s-]/g,"").toUpperCase() === isrc) : [];
  const usableMatched = matched.filter(item =>
    clean(item.status || item.evidenceStatus).toLowerCase() === "recognized"
      || clean(item.platform) === "id3",
  );
  const musicBrainz = usableMatched.find(item => clean(item.platform) === "musicbrainz");
  const raw = record(musicBrainz?.raw);
  const recordings = Array.isArray(raw.recordings) ? raw.recordings : [];
  const linkedPlatforms = recordings.flatMap(item => {
    const links = Array.isArray(record(item).externalUrls) ? record(item).externalUrls as unknown[] : [];
    return links.flatMap(link => {
      const resource = clean(record(link).resource).toLowerCase();
      if (resource.includes("spotify.com")) return ["spotify"];
      if (resource.includes("music.apple.com") || resource.includes("itunes.apple.com")) return ["apple_music"];
      if (resource.includes("tidal.com")) return ["tidal"];
      if (resource.includes("deezer.com")) return ["deezer"];
      if (resource.includes("youtube.com") || resource.includes("youtu.be")) return ["youtube_music"];
      if (resource.includes("audiomack.com")) return ["audiomack"];
      return [];
    });
  });
  const platforms = unique([...usableMatched.map(item => clean(item.platform)), ...linkedPlatforms].filter(Boolean));
  const releases = new Set<string>();
  for (const item of recordings) {
    const linked = Array.isArray(record(item).releases) ? record(item).releases as unknown[] : [];
    for (const release of linked) {
      const id = clean(record(release).releaseId) || clean(record(release).id);
      if (id) releases.add(id);
    }
  }
  const resolvedVia = !isrc ? "unresolved"
    : musicBrainz ? "musicbrainz"
    : usableMatched.some(item => ["spotify","apple_music","youtube_music","deezer","tidal","audiomack"].includes(clean(item.platform))) ? "dsp_metadata"
    : usableMatched.some(item => clean(item.platform) === "id3") ? "id3_metadata"
    : "unresolved";
  const status = isrc && usableMatched.length > 0 ? "RESOLVED" : "ISRC_UNRESOLVED";
  const tier = platforms.length > 1 ? "MULTI_PLATFORM"
    : platforms.length === 1 && platforms[0] === "musicbrainz" ? "MUSICBRAINZ_ONLY"
    : platforms.length === 1 ? "SINGLE_PLATFORM" : "NO_CATALOG_MATCH";
  return {
    status, isrc, resolvedVia: status === "RESOLVED" ? resolvedVia : "unresolved",
    linkedReleasesCount: releases.size, matchedPlatforms: platforms, catalogPresenceTier: tier,
    boundaryNote: "Catalogue presence indicates availability only; it is not streams, listeners or commercial demand, playlist reach or revenue.",
  };
}
function commercialStrategy(
  evidence: Record<string, unknown>, _sonicDna: Record<string, unknown> | null,
  executionMode: MarketPlacementInput["executionMode"],
  coverage: IsrcCoverageSummary, hooks: ShortFormHooks, fit: MarketPlacementPlan["positioning"],
): CommercialStrategy {
  const marketingContext = resolveMarketingLifecycle({ evidence, executionMode });
  const dspLinkSupplied = marketingContext.dspLinkSupplied;
  const lifecycle: CommercialStrategy["releaseLifecycle"] = marketingContext.lifecycle;
  const releaseDateConflict = Boolean([...arrayValue(record(evidence.reconciliation).conflicts), ...arrayValue(record(evidence.reconciliation).releaseContextDifferences)].some(item => clean(record(item).field) === "releaseDate"));
  const releaseDate = releaseDateConflict ? "" : clean(evidence.releaseDate) || clean(record(evidence.identity).releaseDate);
  const releaseDateSource = clean(record(evidence.fieldProvenance).releaseDate)
    || clean(record(record(evidence.identity).fieldProvenance).releaseDate)
    || (metadataRecords(evidence).some(item => Boolean(clean(item.releaseDate) && clean(item.retrievedAt))) ? "catalogue_record" : "");
  const releaseTime = releaseDate && releaseDateSource && Number.isFinite(Date.parse(releaseDate)) ? Date.parse(releaseDate) : null;
  const releaseDateVerdict = releaseTime === null ? "UNDETERMINED" : "DETERMINED";
  const genre = record(evidence.genreClassification);
  const primary = clean(genre.primaryGenre) || clean(evidence.genre) || "Unclassified sonic lane";
  const adjacent = Array.isArray(genre.adjacentLanes) ? genre.adjacentLanes.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0,3) : [];
  const artistMarket = record(evidence.artistMarketContext);
  const rawAudienceSegments = Array.isArray(artistMarket.audienceSegments) ? artistMarket.audienceSegments : [];
  const audienceSegments = rawAudienceSegments.map(value => record(value))
    .map(item => clean(item.label) || clean(item.segment))
    .filter(Boolean).slice(0, 5);
  const differentiators = (Array.isArray(artistMarket.differentiators) ? artistMarket.differentiators : [])
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0).slice(0, 5);
  const positioningStatement = clean(artistMarket.positioningStatement);
  const positioningStatus = positioningStatement
    ? (artistMarket.positioningSource || artistMarket.verified === true ? "observed" as const : "proposed" as const)
    : "not_supplied" as const;
  const territoryResearch = Array.isArray(artistMarket.territoryResearch) ? artistMarket.territoryResearch.map(value => record(value)) : [];
  const territoryApproach = territoryResearch.length
    ? territoryResearch.slice(0, 4).map(item => clean(item.territory) + " — " + clean(item.basis || item.status)).filter(Boolean).join("; ")
    : "No territory ranking is supplied. Build a research shortlist and validate it with dated artist-owned or platform-native audience, ticketing or sales evidence.";
  const reconciliation = record(evidence.reconciliation);
  const conflicts = Array.isArray(reconciliation.releaseContextDifferences) ? reconciliation.releaseContextDifferences : [];
  const catalogueAndRightsGates: string[] = [];
  if (lifecycle === "POST_RELEASE") {
    if (coverage.status !== "RESOLVED") catalogueAndRightsGates.push("Verify the exact artist, title, ISRC and release-version mapping against the supplied DSP link before making catalogue-specific claims.");
    if (!clean(evidence.upc) && !recordsHaveField(evidence, "upc")) catalogueAndRightsGates.push("Audit UPC/EAN and release-version metadata against the current DSP catalogue record; record missing fields for correction.");
    if (!clean(evidence.label) && !recordsHaveField(evidence, "label")) catalogueAndRightsGates.push("Verify label or self-releasing imprint attribution against the live catalogue and distributor record.");
    catalogueAndRightsGates.push("Audit current artwork, credits, metadata parity and confirmed playlist/catalogue presence; distinguish catalogue presence from playlist placement and engagement.");
    catalogueAndRightsGates.push("Re-pitch only to qualified curators and partners using confirmed identity, documented prior outcomes and current eligibility rules.");
    catalogueAndRightsGates.push("Collect provider-attributed streams, listeners, saves and territory metrics with a named reporting period before making growth claims.");
  } else {
    if (!coverage.isrc) catalogueAndRightsGates.push("Resolve and register the recording ISRC; verify it against the final master and distributor delivery.");
    if (!clean(evidence.upc) && !recordsHaveField(evidence, "upc")) catalogueAndRightsGates.push("Confirm the release UPC/EAN with the distributor and align it across delivery records.");
    if (!clean(evidence.label) && !recordsHaveField(evidence, "label")) catalogueAndRightsGates.push("Confirm the label or self-releasing imprint and ensure label metadata is consistent across delivery records.");
    catalogueAndRightsGates.push("Prepare distributor delivery, rights and master-clearance checks, approved artwork, credits, EPK and creator assets; submit only eligible pre-release DSP pitches.");
  }
  if (conflicts.length) catalogueAndRightsGates.push("Resolve release-edition metadata differences ("+conflicts.map(item => clean(record(item).field)).filter(Boolean).join(", ")+") before external claims or partner pitching.");
  if (!clean(evidence.rightsStatus) || !["cleared","rights_cleared"].includes(clean(evidence.rightsStatus).toLowerCase())) catalogueAndRightsGates.push("Document master ownership, writer/publisher splits, sample/interpolation clearance and authorized contact before commercial outreach.");
  const artistPositioning = {
    status: positioningStatus,
    statement: positioningStatement || "Positioning hypothesis pending artist story, career-stage, repertoire, audience and competitive research. Do not infer a market position from the recording's signal profile or catalogue metadata.",
    audienceSegments,
    differentiators,
    territoryApproach,
  };
  const contexts = [
    ...(audienceSegments.length
      ? audienceSegments.map((segment, index) => "Audience " + (index + 1) + " — " + segment + (positioningStatus === "observed" ? " (artist-context supplied)" : " (hypothesis to validate)"))
      : ["Audience segmentation is not yet supported by artist-owned or platform-native audience evidence. Define primary and secondary segments through artist interviews, fan/community research and attributable analytics."]),
    ...(differentiators.length ? ["Artist differentiation to develop: " + differentiators.join("; ") + "."] : ["Identify differentiators through the artist's story, repertoire, point of view, live presentation, collaborations and verified audience response."]),
    territoryApproach,
  ];
  const shortFormAngles = hooks.status === "available"
    ? hooks.segments.map((segment,index)=>"Audition excerpt "+(index+1)+" ("+Math.round(segment.startSeconds)+"–"+Math.round(segment.endSeconds)+"s); human-select the story, performance or visual treatment that best expresses the artist's positioning.")
    : ["Select a human-approved performance or story moment that expresses the artist's positioning; no master-derived edit candidate is available."];
  const pitchHooks = [
    positioningStatement
      ? "Lead with the artist's approved positioning: " + positioningStatement
      : "Build the pitch around a verified artist story, a clear audience proposition and a specific reason this release matters now; the positioning statement is not yet supplied.",
    ...(differentiators.length ? ["Support the pitch with documented differentiators: " + differentiators.join("; ") + "."] : []),
    "Describe the recording accurately after human listening; do not use signal measurements as audience or market evidence.",
  ];
  const kpis: CommercialStrategy["kpis"] = [
    { metric:"Streams and unique listeners", target:"Establish a dated baseline only when artist-owned or authenticated platform reporting is supplied; never estimate missing counts", verification:"Record provider, metric definition, territory and reporting period. Streams are not unique listeners or proof of conversion.", status:"awaiting_telemetry" },
    { metric:"Qualified audience engagement", target:"Set a baseline for active listeners, repeat engagement, saves, follows or direct fan actions using the artist's available platform-native/owned data", verification:"Record provider, metric definition, territory and reporting period; do not infer results from audio or catalogue presence.", status:"awaiting_telemetry" },
    { metric:"Campaign asset outputs", target:"Prepare a rights-cleared artist story, visual identity pack and a small set of platform-native content assets matched to the campaign objective", verification:"Count completed and approved deliverables in the campaign log; no output count is presumed.", status:"actionable" },
    { metric:"Qualified partner outreach", target:"Build a researched shortlist of relevant curators, media, creators, live and commercial partners; contact only where artist fit and rights are clear", verification:"Maintain a dated outreach register with source, rationale, deliverable, terms and response; target list is not existing interest.", status:"actionable" },
    { metric:"Audience and territory learning", target:"Test one or two priority audience/territory hypotheses against comparable, dated engagement or ticketing evidence", verification:"Use artist-owned or platform-native reporting with provider, metric and period; keep unsupported territories as research hypotheses.", status:"awaiting_telemetry" },
  ];
  const syncBlocked = fit.sync.status === "blocked";
  return {
    marketVerdict:"PROPOSED",releaseDateVerdict,releaseLifecycle:lifecycle,
    primaryLane:{label:primary,rationale:"Working creative/catalogue lane from supplied genre context only; this is not an artist market position, audience segment or demand claim.",verdict:"PROPOSED"},
    adjacentLanes:adjacent.map(label=>({label,rationale:"Adjacent creative-lane hypothesis only; validate through artist repertoire, scene research and audience response rather than popularity assumptions.",verdict:"PROPOSED" as const})),
    artistMarketPositioning:artistPositioning,
    audienceContexts:contexts,shortFormAngles,playlistPitchHooks:pitchHooks,
    partnerFitCriteria:[
      "Partner roster and campaign remit align with the proposed primary/adjacent lanes and the actual release stage.",
      "Partner can document deliverables, reporting access, fees/commission, territory, term and ownership of campaign assets before engagement.",
      "Any playlist, creator, sync or distribution claim is supported by a dated source record and written terms; no placement or reach guarantee is accepted.",
    ],
    industryPractice:[
      "Define the artist proposition before tactics: story, repertoire, point of view, cultural context, intended audience and credible differentiators; use comparable artists to test positioning, not to imply equal popularity.",
      "Separate observed audience segments from hypotheses. Use authenticated artist-owned or platform-native analytics, CRM, ticketing and direct-to-fan evidence; match each segment to a channel and action.",
      "Research territories through dated listener, engagement, ticketing or sales evidence plus local scene, language, media, radio, DSP, creator and live infrastructure; do not rank markets from genre popularity or artist location alone.",
      "Plan coordinated pre-release, release-window and post-release activity around a measurable objective, approved assets, named owners, dependencies and confirmed resources; release day is one milestone, not the end of the campaign.",
      "Use accurate, artist-specific DSP pitches through official tools and current submission windows. Include the artist/release story, collaborators, cultural context and planned promotion; never promise or pay for editorial placement.",
      "Build platform-native content pillars around performance, artist story, creative process, community and collaborations; adapt formats to each platform and measure meaningful engagement rather than reach alone.",
      "Prioritize identifier, master/composition rights, splits, sample clearance and written terms before royalty-bearing distribution, playlist pitching, sync or partnership outreach.",
      "Set a dated baseline and define each KPI, provider, metric definition, territory, reporting window and decision threshold before activation. Streams, unique listeners, saves, playlist adds, follows, ticket actions and revenue are distinct outcomes.",
      "Use a small, individually qualified pitch and partner batch with approved assets and logged responses; expand only after evidence of relevant engagement. Catalogue availability is not proof of performance or demand.",
    ],
    syncFit:{status:syncBlocked?"BLOCKED":"REVIEW_REQUIRED",rationale:fit.sync.reason+" Audio and catalogue descriptors do not constitute a sync match or rights clearance."},
    catalogueAndRightsGates,
    kpis,
    limitations:["Artist market positioning, audience segmentation and territory priorities must come from artist context, market research and attributable audience evidence, not audio measurements or catalogue reconciliation.","Audio-derived mood, cadence, tempo, key and excerpt cues are confined to creative description and human-reviewed content editing; they are not audience, demand or commercial evidence.","Marketing lifecycle is selected by submitted DSP-link presence (POST_RELEASE when supplied; PRE_RELEASE when absent); release-date review qualifies date claims but never overrides that branch.","Catalogue identity and metadata checks create operational delivery/pitching dependencies only; they do not constitute market positioning or audience evidence.","No stream, listener, chart, revenue, conversion or campaign-success values are generated from ISRC or catalogue matches."],
  };
}
function recordsHaveField(evidence: Record<string, unknown>, field: string): boolean {
  return metadataRecords(evidence).some(item => Boolean(clean(item[field])));
}

export function buildPlaylistMoodContext(
  providerMoodTags: readonly string[],
  sonicDna: { acousticFeatureProfile?: unknown } | null,
): { moodTags: string[]; moodSource: string | null } {
  const providerTags = unique([...providerMoodTags]);
  const profile = record(sonicDna?.acousticFeatureProfile);
  const predictions = record(profile.predictions);
  const mood = record(predictions.mood);
  const audioTags = mood.status === "provisional" && Array.isArray(mood.labels)
    ? mood.labels.filter((label): label is string => typeof label === "string").map((label) => label.trim()).filter(Boolean)
    : [];
  const sources = [
    ...(providerTags.length ? ["DSP catalogue sonic profile"] : []),
    ...(audioTags.length ? ["uploaded-master provisional audio_feature_heuristics_v1"] : []),
  ];
  return { moodTags: unique([...providerTags, ...audioTags]), moodSource: sources.length ? sources.join("; ") : null };
}

export function buildMarketPlacementPlan(input: MarketPlacementInput): MarketPlacementPlan {
  const allPlaylistMatches = playlistTargets(input.playlistDiscovery);
  const presence = allPlaylistMatches.filter((item) => item.matchStatus === "isrc_present").map((item, index) => ({ ...item, rank: index + 1 }));
  const targets = allPlaylistMatches.filter((item) => item.matchStatus !== "isrc_present").map((item, index) => ({ ...item, rank: index + 1 }));
  const territories = territoryPriorities(input.evidence);
  const hooks = shortFormHooks(input.sonicDna, input.executionMode);
  const fit = positioning(input.sonicDna, input.evidence);
  const coverage = isrcCoverage(input.evidence);
  const strategy = commercialStrategy(input.evidence, input.sonicDna, input.executionMode, coverage, hooks, fit);
  return {
    version: "market-placement-v1",
    isrcCoverage: coverage,
    commercialStrategy: strategy,
    playlistPresence: presence,
    playlistTargets: targets,
    acousticSimilarity: { status: "unavailable", reason: "The configured playlist endpoints do not expose candidate-track BPM, key, energy and acoustic feature vectors. Playlist targeting therefore uses exact ISRC presence plus provider-returned genre/mood metadata; no track-to-playlist acoustic similarity score is asserted." },
    territoryPriorities: territories,
    shortFormHooks: hooks,
    positioning: fit,
    rollout: rollout(targets.length, hooks.status === "available", territories.status, strategy.releaseLifecycle),
    globalLimitations: [
      "This plan reconciles supplied track evidence and provider-returned catalogue metadata; it does not create audience, sales, revenue or campaign telemetry.",
      "Playlist similarity, provisional mood/energy and acoustic peak scores are targeting aids or hypotheses, not calibrated success predictions.",
      "Territory rankings require provider-attributed audience data; artist location, genre popularity and ISRC matches are not substitutes.",
      "MusicBrainz-derived data remains evaluation-only for commercial distribution until commercial-use and retention permissions are confirmed.",
    ],
  };
}
