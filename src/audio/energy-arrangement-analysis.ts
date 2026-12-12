import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AnalysisWindow, DetectedArrangementTransition, InferredArrangementSection } from "./vocal-arrangement-analysis.js";

export type ReferenceSectionRole = "Intro" | "Verse" | "Pre-Chorus" | "Chorus" | "Bridge" | "Breakdown" | "Instrumental" | "Final Chorus" | "Outro";
export interface ReferenceSectionTemplate {
  role: ReferenceSectionRole;
  startRatio: number;
  endRatio: number;
  relativeEnergy: number;
  energySlope: number;
  recurrenceGroup: string;
}
export interface ReferenceArrangementManifest {
  schemaVersion: "1.0.0";
  id: string;
  title: string;
  artist: string;
  genre: string;
  structureType: string;
  durationSec: number;
  timingBasis: string;
  timingConfidence: "low" | "medium" | "high";
  energyBasis: string;
  sections: ReferenceSectionTemplate[];
  grooveTraits: string;
  transitionNotes: string;
  sourceEvidence: Array<{ url: string; description: string }>;
}
export type CanonicalSectionRole = ReferenceSectionRole | "Section";
export interface CanonicalArrangementSection extends InferredArrangementSection {
  id: string;
  role: CanonicalSectionRole;
  displayLabel: string;
  durationSec: number;
  meanRmsDb: number;
  meanRmsDbfs: number;
  relativeEnergy: number;
  energySlope: number;
  recurrenceCluster: number;
  vocalLikeCoverage: number;
  abstained: boolean;
}
export interface CanonicalArrangementTransition extends DetectedArrangementTransition {
  fromSectionId: string;
  toSectionId: string;
  energyDeltaDb: number;
  noveltyScore: number;
}
export interface EnergyArrangementResult {
  status: "INFERRED_PROVISIONAL" | "ABSTAINED" | "UNAVAILABLE";
  provenanceLabel: "INFERRED - PROVISIONAL LABELS";
  durationSec: number;
  dynamicRangeDb: number;
  sections: CanonicalArrangementSection[];
  transitions: CanonicalArrangementTransition[];
  vocalSummary: {
    coverageRatio: number;
    intervalCount: number;
    medianRegisterHz: number | null;
    intervals: Array<{ startSeconds: number; endSeconds: number; meanScore: number; medianF0Hz: number | null }>;
    provenanceNote: string;
  };
  contourPoints: Array<{ timeSeconds: number; normalizedEnergy: number; sectionId: string; displayLabel: string }>;
  /** Internal library provenance: SALAMI is a validation corpus, never a direct label source for another recording. */
  referenceKnowledge?: { curatedReferenceCount: number; salamiPolicy: "VALIDATION_ONLY"; salamiAppliedToSectionRoles: false };
}
const MIN_DYNAMIC_RANGE_DB = 2.2;
const MIN_SECTION_SECONDS = 12;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
const quantile = (values: number[], p: number) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))]!;
};
function movingAverage(values: number[], radius: number): number[] {
  return values.map((_, index) => mean(values.slice(Math.max(0, index - radius), Math.min(values.length, index + radius + 1))));
}
function normalizeManifest(value: unknown): ReferenceArrangementManifest | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<ReferenceArrangementManifest>;
  if (item.schemaVersion !== "1.0.0" || !item.id || !item.genre || !Array.isArray(item.sections) || !item.sections.length) return null;
  const valid = item.sections.every(section =>
    !!section && typeof section.role === "string" &&
    Number.isFinite(section.startRatio) && Number.isFinite(section.endRatio) &&
    section.startRatio! >= 0 && section.endRatio! <= 1 && section.endRatio! > section.startRatio! &&
    Number.isFinite(section.relativeEnergy) && section.relativeEnergy! >= 0 && section.relativeEnergy! <= 1 &&
    Number.isFinite(section.energySlope) && typeof section.recurrenceGroup === "string"
  );
  return valid ? item as ReferenceArrangementManifest : null;
}
let corpusCache: ReferenceArrangementManifest[] | null = null;
/** Loads only the checked-in JSON corpus; malformed files are ignored rather than guessed. */
export function loadReferenceArrangementCorpus(directory = resolve(process.cwd(), "fixtures/reference-arrangements")): ReferenceArrangementManifest[] {
  if (corpusCache && directory === resolve(process.cwd(), "fixtures/reference-arrangements")) return corpusCache;
  if (!existsSync(directory)) return [];
  const manifests = readdirSync(directory).filter(name => name.endsWith(".json")).sort().flatMap(name => {
    try {
      const parsed: unknown = JSON.parse(readFileSync(resolve(directory, name), "utf8"));
      const manifest = normalizeManifest(parsed);
      return manifest ? [manifest] : [];
    } catch { return []; }
  });
  if (directory === resolve(process.cwd(), "fixtures/reference-arrangements")) corpusCache = manifests;
  return manifests;
}
export function matchReferenceArrangements(
  references: ReferenceArrangementManifest[],
  genreHint?: string,
): ReferenceArrangementManifest[] {
  if (!genreHint?.trim()) return references;
  const tokens: string[] = genreHint.toLowerCase().match(/[a-z0-9]+(?:&[a-z0-9]+)?/g) ?? [];
  const meaningfulTokens = tokens.filter(token => token.length >= 3 || token === "r&b");
  return references.filter(reference => {
    const genreTokens: string[] = reference.genre.toLowerCase().match(/[a-z0-9]+(?:&[a-z0-9]+)?/g) ?? [];
    return meaningfulTokens.some(token => genreTokens.includes(token));
  });
}

/** A missing DSP genre must never receive the full weight of a genre-matched template. */
export function arrangementReferencePriorWeight(genreHint?: string): number {
  return genreHint?.trim() ? 0.12 : 0.035;
}

/** Maximum proximity of a normalized audio time to any internal reference section boundary. */
export function referenceBoundaryAffinity(normalizedTime: number, references: ReferenceArrangementManifest[]): number {
  if (!Number.isFinite(normalizedTime)) return 0;
  let affinity = 0;
  for (const reference of references) for (const section of reference.sections) {
    for (const boundary of [section.startRatio, section.endRatio]) {
      if (boundary <= 0 || boundary >= 1) continue;
      affinity = Math.max(affinity, clamp(1 - Math.abs(normalizedTime - boundary) / 0.035));
    }
  }
  return affinity;
}
function frameVector(windows: AnalysisWindow[]): number[] {
  if (!windows.length) return [];
  const average = (pick: (window: AnalysisWindow) => number) => mean(windows.map(pick).filter(Number.isFinite));
  const chroma = Array.from({ length: 12 }, (_, index) => average(window => window.chroma?.[index] ?? 0));
  const mfcc = Array.from({ length: 13 }, (_, index) => average(window => window.mfcc?.[index] ?? 0));
  const contrast = Array.from({ length: 6 }, (_, index) => average(window => window.spectralContrast?.[index] ?? 0));
  const centroid = average(window => (window.spectralCentroidHz ?? 0) / 8000);
  const bass = average(window => (window.lowBandRatio ?? window.spectralBandEnergy?.[0] ?? 0));
  const vector = [...chroma, ...mfcc.slice(1).map(value => value / 100), ...contrast.map(value => value / 40), centroid, bass];
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return norm > 1e-9 ? vector.map(value => value / norm) : [];
}
function similarity(left: number[], right: number[]): number {
  if (!left.length || left.length !== right.length) return 0;
  return clamp(left.reduce((sum, value, index) => sum + value * right[index]!, 0));
}
function abstained(duration: number, dynamicRangeDb: number, windows: AnalysisWindow[]): EnergyArrangementResult {
  const meanRmsDb = mean(windows.map(window => window.rmsDbfs));
  const vocalSummary = buildVocalSummary(windows, duration);
  const section: CanonicalArrangementSection = {
    id: "S1", role: "Section", displayLabel: "Section 1", index: 1, label: "Section 1",
    startSeconds: 0, endSeconds: duration, durationSec: duration, meanRmsDb, meanRmsDbfs: meanRmsDb,
    relativeEnergy: 0.5, energySlope: 0, recurrenceCluster: 0, vocalLikeCoverage: vocalSummary.coverageRatio,
    provisional: true, abstained: true, ruleFired: "ENERGY_CONTRAST_BELOW_MINIMUM", confidence: 0.25, status: "ABSTAINED",
    reason: "Flat/degenerate energy profile or duration below 12 seconds; musical role deliberately withheld."
  };
  return {
    // The measured full-track interval is still a provisional arrangement result;
    // only its musical role is abstained. Keep the two statuses distinct.
    status: "INFERRED_PROVISIONAL", provenanceLabel: "INFERRED - PROVISIONAL LABELS", durationSec: duration, dynamicRangeDb,
    sections: [section], transitions: [], vocalSummary, contourPoints: [],
  };
}
function buildVocalSummary(windows: AnalysisWindow[], duration: number): EnergyArrangementResult["vocalSummary"] {
  const active = windows.map(window => ({ window, active: window.vocalActivity && window.rmsDbfs > -60 }));
  const coverageRatio = active.length ? active.filter(item => item.active).length / active.length : 0;
  const intervals: EnergyArrangementResult["vocalSummary"]["intervals"] = [];
  let start = -1, scores: number[] = [];
  for (let index = 0; index <= active.length; index++) {
    const isActive = index < active.length && active[index]!.active;
    if (isActive && start < 0) { start = index; scores = []; }
    if (isActive) scores.push(clamp(active[index]!.window.midBandRatio ?? 0));
    if (!isActive && start >= 0) {
      const first = active[start]!.window, last = active[index - 1]!.window;
      const startSeconds = Math.max(0, first.startSeconds), endSeconds = Math.min(duration, last.endSeconds);
      if (endSeconds - startSeconds >= 0.35) {
        const register = active.slice(start, index).map(item => item.window.f0Hz)
          .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 70 && value <= 500);
        intervals.push({ startSeconds, endSeconds, meanScore: Number(mean(scores).toFixed(3)),
          medianF0Hz: register.length ? Number(median(register).toFixed(1)) : null });
      }
      start = -1; scores = [];
    }
  }
  const registerValues = intervals.map(interval => interval.medianF0Hz).filter((value): value is number => value !== null);
  return { coverageRatio: Number(coverageRatio.toFixed(3)), intervalCount: intervals.length, medianRegisterHz: registerValues.length ? Number(median(registerValues).toFixed(1)) : null, intervals,
    provenanceNote: "Mixed-master 70–500 Hz/mid-band activity proxy only; inferred and provisional, not isolated stems or confirmed human vocals. " + (registerValues.length ? "Median register is a bounded candidate F0 estimate, not proof of vocal identity." : "Median register estimate is unavailable because no supported 70–500 Hz candidate F0 windows were found.") };
}
function segmentEnergy(windows: AnalysisWindow[], start: number, end: number, smoothed: number[]) {
  const group = windows.map((window, index) => ({ window, energy: smoothed[index]! }))
    .filter(item => item.window.startSeconds < end && item.window.endSeconds > start);
  const values = group.map(item => item.energy);
  const third = Math.max(1, Math.floor(values.length / 3));
  const slope = values.length > 1 ? (mean(values.slice(-third)) - mean(values.slice(0, third))) / Math.max(1, end - start) : 0;
  return { group: group.map(item => item.window), meanDb: mean(values), slope, lowBand: mean(group.map(item => item.window.lowBandRatio ?? item.window.spectralBandEnergy?.[0] ?? 0)),
    flux: mean(group.map(item => Math.max(0, item.window.spectralFlux))), vocal: mean(group.map(item => item.window.vocalActivity ? 1 : 0)) };
}
/**
 * Attach the legacy perturbation-agreement measurement as an independent
 * robustness diagnostic. It must never rescore or abstain energy-first roles:
 * section labels are decided by measured energy, novelty, recurrence and
 * optional reference priors, not by the former vocal-mask consensus gate.
 */
export function attachPerturbationDiagnostic(
  result: EnergyArrangementResult,
  score: number | null,
): EnergyArrangementResult {
  if (score !== null && Number.isFinite(score)) {
    const bounded = clamp(score);
    for (const section of result.sections) section.perturbationAgreementScore = bounded;
  }
  return result;
}

export interface MergeableArrangementFragment {
  start: number;
  end: number;
  role: string;
  cluster: number;
  vector: number[];
  meanDb: number;
  slope: number;
  lowBand: number;
  flux: number;
  vocal: number;
  relativeEnergy: number;
  confidence: number;
  /** Measured novelty at this fragment's leading boundary; used only for safe continuation merges. */
  boundaryNovelty?: number;
}

/**
 * Merge adjacent same-role detector fragments when either recurrence identity
 * and feature similarity agree, or a short fragment has a measured, moderate
 * boundary and compatible features. Strong transitions and dissimilar profiles
 * remain separate.
 */
export function mergeAdjacentSameRoleFragments<T extends MergeableArrangementFragment>(
  fragments: T[], maxGapSeconds = 0.15, minimumSimilarity = 0.9,
): T[] {
  const mergeableRoles = new Set(["Verse", "Pre-Chorus", "Chorus", "Bridge", "Instrumental", "Breakdown"]);
  const merged: T[] = [];
  for (const fragment of fragments) {
    const previous = merged[merged.length - 1];
    const gap = previous ? fragment.start - previous.end : Number.POSITIVE_INFINITY;
    const leftDuration = previous ? Math.max(0, previous.end - previous.start) : 0;
    const rightDuration = Math.max(0, fragment.end - fragment.start);
    const featureSimilarity = previous ? similarity(previous.vector, fragment.vector) : 0;
    const sameCluster = previous?.cluster === fragment.cluster;
    const roleDurationLimit = fragment.role === "Verse" ? 48 : fragment.role === "Chorus" ? 64 : 32;
    const measuredEnergyDeltaDb = previous ? Math.abs(previous.meanDb - fragment.meanDb) : Number.POSITIVE_INFINITY;
    // A spectral/novelty change inside a verse is not automatically a new verse.
    // Keep adjacent same-role fragments together when energy remains continuous;
    // reserve a genuinely strong novelty boundary or material level jump as a
    // macro-section split. This prevents phrase-sized verse fragments becoming
    // Verse 1 ... Verse 6 in the report.
    const safeContinuation = !!previous && !sameCluster && fragment.role === previous.role &&
      Math.min(leftDuration, rightDuration) <= 12 &&
      leftDuration + rightDuration <= roleDurationLimit &&
      featureSimilarity >= 0.5 &&
      measuredEnergyDeltaDb <= 2.0 &&
      Math.abs(previous.relativeEnergy - fragment.relativeEnergy) <= (fragment.role === "Verse" ? 0.5 : 0.35) &&
      (fragment.boundaryNovelty ?? 1) < 0.9;
    const sameClusterMerge = !!previous && sameCluster && featureSimilarity >= minimumSimilarity;
    if (!previous || !mergeableRoles.has(fragment.role) || fragment.role !== previous.role ||
      gap < -0.05 || gap > maxGapSeconds || (!sameClusterMerge && !safeContinuation)) {
      merged.push({ ...fragment });
      continue;
    }
    const totalDuration = Math.max(1e-9, leftDuration + rightDuration);
    const weighted = (left: number, right: number) => (left * leftDuration + right * rightDuration) / totalDuration;
    const vector = previous.vector.map((value, index) => weighted(value, fragment.vector[index] ?? 0));
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    merged[merged.length - 1] = {
      ...previous,
      end: fragment.end,
      meanDb: weighted(previous.meanDb, fragment.meanDb),
      slope: weighted(previous.slope, fragment.slope),
      lowBand: weighted(previous.lowBand, fragment.lowBand),
      flux: weighted(previous.flux, fragment.flux),
      vocal: weighted(previous.vocal, fragment.vocal),
      relativeEnergy: weighted(previous.relativeEnergy, fragment.relativeEnergy),
      confidence: Math.max(previous.confidence, fragment.confidence),
      vector: norm > 1e-9 ? vector.map(value => value / norm) : vector,
    };
  }
  return merged;
}

type TerminalOutroCandidate = {
  role: string;
  start: number;
  end: number;
  relativeEnergy: number;
  cluster: number;
  confidence: number;
  ruleFired?: string;
  reason?: string;
  status?: "PROVISIONAL" | "ABSTAINED" | "NOT_CALCULATED";
};

/**
 * A short terminal section after a repeated, high-energy chorus is more
 * plausibly an Outro than another verse. This is deliberately a provisional
 * role rule: it preserves the measured boundary and records why the role was
 * changed. Longer terminal sections are left untouched.
 */
export function promoteTerminalOutro<T extends TerminalOutroCandidate>(
  sections: T[],
  durationSeconds: number,
  clusterCounts: ReadonlyMap<number, number>,
): T[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || sections.length < 2) return sections;
  const lastIndex = sections.length - 1;
  const terminal = sections[lastIndex]!;
  const previous = sections[lastIndex - 1]!;
  const terminalDuration = terminal.end - terminal.start;
  const isShortClosingBlock = terminalDuration > 0 && terminalDuration <= Math.min(18, durationSeconds * 0.1)
    && terminal.start / durationSeconds >= 0.85;
  const followsRepeatedChorus = (previous.role === "Chorus" || previous.role === "Final Chorus")
    && previous.relativeEnergy >= 0.72
    && (clusterCounts.get(previous.cluster) ?? 0) >= 2;
  if (terminal.role !== "Verse" || !isShortClosingBlock || !followsRepeatedChorus) return sections;
  return sections.map((section, index) => index === lastIndex ? {
    ...section,
    role: "Outro",
    confidence: section.confidence,
    ruleFired: "SHORT_TERMINAL_AFTER_REPEATED_CHORUS",
    status: "PROVISIONAL",
    reason: "Short terminal section follows a repeated high-energy chorus; Outro is a provisional role hypothesis.",
  } as T : section);
}

/** A Pre-Chorus is only labelled as such when it leads directly into a Chorus. */
export function normalizePreChorusSequence<T extends { role: string; confidence: number }>(sections: T[]): T[] {
  return sections.map((section, index) => {
    const nextRole = sections[index + 1]?.role;
    if (section.role === "Pre-Chorus" && nextRole !== "Chorus" && nextRole !== "Final Chorus") {
      return { ...section, role: "Section", confidence: 0.25 } as T;
    }
    return section;
  });
}

export function analyzeEnergyFirstArrangement(
  inputWindows: AnalysisWindow[], durationSeconds: number, references = loadReferenceArrangementCorpus(), genreHint?: string
): EnergyArrangementResult {
  const windows = [...inputWindows].filter(window => Number.isFinite(window.startSeconds) && Number.isFinite(window.endSeconds) &&
    window.endSeconds > window.startSeconds && Number.isFinite(window.rmsDbfs)).sort((a, b) => a.startSeconds - b.startSeconds);
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds :
    windows.length ? Math.max(...windows.map(window => window.endSeconds)) : 0;
  if (!windows.length || duration <= 0) return { status: "UNAVAILABLE", provenanceLabel: "INFERRED - PROVISIONAL LABELS", durationSec: 0, dynamicRangeDb: 0, sections: [], transitions: [], contourPoints: [],
    vocalSummary: { coverageRatio: 0, intervalCount: 0, medianRegisterHz: null, intervals: [], provenanceNote: "Audio not supplied; arrangement and vocal-band metrics unavailable." } };
  const step = median(windows.slice(1, 80).map((window, index) => window.startSeconds - windows[index]!.startSeconds).filter(value => value > 0)) || 0.05;
  const smooth = movingAverage(windows.map(window => window.rmsDbfs), Math.max(1, Math.round(1.5 / step)));
  const dynamicRangeDb = Number((quantile(smooth, .98) - quantile(smooth, .02)).toFixed(2));
  const vocalSummary = buildVocalSummary(windows, duration);
  if (duration < 12 || dynamicRangeDb < MIN_DYNAMIC_RANGE_DB) return abstained(duration, dynamicRangeDb, windows);

  const refs = matchReferenceArrangements(references, genreHint);
  const referenceBoundaryBoost = refs.length ? arrangementReferencePriorWeight(genreHint) : 0;
  const radius = Math.max(2, Math.round(3 / step)), low = windows.map(window => window.lowBandRatio ?? window.spectralBandEnergy?.[0] ?? 0);
  const flux = movingAverage(windows.map(window => Math.max(0, window.spectralFlux)), Math.max(1, Math.round(.25 / step)));
  const candidates: Array<{ index: number; score: number }> = [];
  const fluxP95 = Math.max(1e-6, quantile(flux, .95));
  const novelty: number[] = new Array(windows.length).fill(0);
  for (let index = radius; index < windows.length - radius; index++) {
    const beforeEnergy = mean(smooth.slice(index - radius, index)), afterEnergy = mean(smooth.slice(index, index + radius));
    const beforeLow = mean(low.slice(index - radius, index)), afterLow = mean(low.slice(index, index + radius));
    const localFlux = flux[index]!;
    const fluxScale = Math.max(1e-6, fluxP95);
    const measuredNovelty = .48 * clamp(Math.abs(afterEnergy - beforeEnergy) / 5) +
      .24 * clamp(Math.abs(afterLow - beforeLow) / .25) + .28 * clamp(localFlux / fluxScale);
    // Reference section boundaries can reinforce a real acoustic transition, but
    // cannot create one: the measured novelty score remains the candidate gate.
    const normalizedTime = windows[index]!.startSeconds / duration;
    const boundaryAffinity = referenceBoundaryAffinity(normalizedTime, refs);
    novelty[index] = measuredNovelty * (1 + referenceBoundaryBoost * boundaryAffinity);
  }
  const novMedian = median(novelty), novMad = median(novelty.map(value => Math.abs(value - novMedian))) || .01;
  const threshold = Math.max(novMedian + 2.2 * novMad, quantile(novelty, .90));
  for (let index = radius; index < windows.length - radius; index++) {
    if (novelty[index]! < threshold || novelty[index]! < novelty[index - 1]! || novelty[index]! < novelty[index + 1]!) continue;
    const time = windows[index]!.startSeconds;
    const prior = candidates[candidates.length - 1];
    if (!prior || time - windows[prior.index]!.startSeconds >= MIN_SECTION_SECONDS) candidates.push({ index, score: novelty[index]! });
    else if (novelty[index]! > prior.score) candidates[candidates.length - 1] = { index, score: novelty[index]! };
  }
  const boundaries = [0, ...candidates.map(candidate => windows[candidate.index]!.startSeconds).filter(time => time >= MIN_SECTION_SECONDS && duration - time >= MIN_SECTION_SECONDS), duration];
  const merged = [boundaries[0]!];
  for (let index = 1; index < boundaries.length; index++) {
    const previous = merged[merged.length - 1]!;
    if (boundaries[index]! - previous < MIN_SECTION_SECONDS) {
      if (index === boundaries.length - 1 && merged.length > 1) merged[merged.length - 1] = duration;
      continue;
    }
    merged.push(boundaries[index]!);
  }
  if (merged.length < 3) return abstained(duration, dynamicRangeDb, windows);

  const raw = merged.slice(0, -1).map((start, index) => {
    const end = merged[index + 1]!, profile = segmentEnergy(windows, start, end, smooth);
    const segmentWindows = windows.filter(window => window.startSeconds < end && window.endSeconds > start);
    const boundaryIndex = windows.findIndex(window => Math.abs(window.startSeconds - start) <= step * 0.25);
    const boundaryNovelty = index === 0 ? 0 : boundaryIndex >= 0 ? novelty[boundaryIndex] ?? 1 : 1;
    return { start, end, ...profile, vector: frameVector(segmentWindows), relativeEnergy: 0, cluster: -1, boundaryNovelty };
  });
  raw.forEach(segment => { segment.relativeEnergy = raw.length <= 1 ? .5 : (raw.filter(other => other.meanDb <= segment.meanDb).length - 1) / (raw.length - 1); });
  let nextCluster = 0;
  for (let index = 0; index < raw.length; index++) {
    if (raw[index]!.cluster >= 0) continue;
    raw[index]!.cluster = nextCluster;
    for (let other = index + 1; other < raw.length; other++) {
      const left = raw[index]!, right = raw[other]!;
      const ratio = Math.max(left.end - left.start, right.end - right.start) / Math.max(1, Math.min(left.end - left.start, right.end - right.start));
      if (right.cluster >= 0) continue;
      if (ratio <= 1.6 && similarity(left.vector, right.vector) >= .85 &&
        Math.abs(left.relativeEnergy - right.relativeEnergy) <= .4) right.cluster = nextCluster;
    }
    nextCluster++;
  }
  const clusterCounts = new Map<number, number>();
  raw.forEach(segment => clusterCounts.set(segment.cluster, (clusterCounts.get(segment.cluster) ?? 0) + 1));
  const scored = mergeAdjacentSameRoleFragments(raw.map((segment, index) => {
    const first = index === 0, last = index === raw.length - 1, ratio = segment.start / duration;
    const count = clusterCounts.get(segment.cluster) ?? 1, repeats = count >= 2;
    const scores: Record<ReferenceSectionRole, number> = { Intro: 0, Verse: 0, "Pre-Chorus": 0, Chorus: 0, Bridge: 0, Breakdown: 0, Instrumental: 0, "Final Chorus": 0, Outro: 0 };
    const previous = raw[index - 1], next = raw[index + 1];
    if (first && segment.relativeEnergy <= .45 && next && segment.meanDb <= next.meanDb - 1.5) scores.Intro = .64;
    if (last && previous && segment.meanDb <= previous.meanDb - 1.5) scores.Outro = .66;
    if (repeats && segment.relativeEnergy < .72) scores.Verse = .57;
    if (repeats && segment.relativeEnergy >= .72) scores.Chorus = .55 + segment.relativeEnergy * .22;
    if (!first && !last && segment.slope >= .08 && segment.end - segment.start <= 24 && next && next.relativeEnergy >= segment.relativeEnergy + .12) scores["Pre-Chorus"] = .62;
    if (!first && !last && !repeats && ratio > .38 && ratio < .84 && segment.relativeEnergy < .68) scores.Bridge = .56;
    if (!first && !last && !repeats && segment.relativeEnergy < .42 && segment.lowBand < .28 && segment.flux < quantile(flux, .6)) scores.Breakdown = .56;
    if (!first && !last && !repeats && segment.relativeEnergy >= .72 && segment.flux < quantile(flux, .85)) scores.Instrumental = .57;
    const referenceBonuses: Partial<Record<ReferenceSectionRole, number>> = {};
    for (const reference of refs) for (const template of reference.sections) {
      const mid = (segment.start + segment.end) / (2 * duration), templateMid = (template.startRatio + template.endRatio) / 2;
      const positionSimilarity = clamp(1 - Math.abs(mid - templateMid) * 2);
      const energySimilarity = clamp(1 - Math.abs(segment.relativeEnergy - template.relativeEnergy));
      const durationRatio = (segment.end - segment.start) / duration;
      const templateDuration = template.endRatio - template.startRatio;
      const durationSimilarity = clamp(1 - Math.abs(durationRatio - templateDuration) * 2);
      const groupSize = reference.sections.filter(item => item.recurrenceGroup === template.recurrenceGroup).length;
      const recurrenceSimilarity = (groupSize >= 2) === repeats ? 1 : .35;
      // Convert the measured dB/s slope to a within-track [-1, 1] change
      // before comparing it with the manifest's normalized qualitative prior.
      const normalizedSlope = clamp(segment.slope * (segment.end - segment.start) / Math.max(2.2, dynamicRangeDb), -1, 1);
      const slopeSimilarity = clamp(1 - Math.abs(normalizedSlope - template.energySlope) / 2);
      const referencePriorWeight = arrangementReferencePriorWeight(genreHint);
      const bonus = referencePriorWeight * (.40 * positionSimilarity + .25 * energySimilarity +
        .15 * durationSimilarity + .10 * slopeSimilarity + .10 * recurrenceSimilarity);
      referenceBonuses[template.role] = Math.max(referenceBonuses[template.role] ?? 0, bonus);
    }
    for (const [role, bonus] of Object.entries(referenceBonuses) as Array<[ReferenceSectionRole, number]>) {
      scores[role] += bonus;
    }
    const role = (Object.entries(scores) as Array<[ReferenceSectionRole, number]>).sort((a, b) => b[1] - a[1])[0]!;
    // The role score is a provisional evidence score, not a calibrated
    // probability. Retain only roles supported at or above the shared 0.63
    // reporting floor; weaker hypotheses keep their measured boundaries but
    // become neutral Section labels. Preserve the actual score in the output.
    const minimumRoleConfidence = 0.63;
    return { ...segment, role: role[1] >= minimumRoleConfidence ? role[0] : "Section" as const, confidence: role[1] >= minimumRoleConfidence ? clamp(role[1], minimumRoleConfidence, .82) : .25, ruleFired: undefined as string | undefined, reason: undefined as string | undefined, status: undefined as "PROVISIONAL" | "ABSTAINED" | "NOT_CALCULATED" | undefined };
  }), Math.max(0.15, step * 1.5), 0.9);
  scored.splice(0, scored.length, ...normalizePreChorusSequence(scored));
  scored.splice(0, scored.length, ...promoteTerminalOutro(scored, duration, clusterCounts));
  const chorusIndexes = scored.map((section, index) => section.role === "Chorus" ? index : -1).filter(index => index >= 0);
  const finalChorusIndex = chorusIndexes.filter(index => index >= scored.length - 3).at(-1);
  if (finalChorusIndex !== undefined) scored[finalChorusIndex]!.role = "Final Chorus";
  const counters = new Map<string, number>();
  const sections: CanonicalArrangementSection[] = scored.map((section, index) => {
    const key = section.role === "Final Chorus" ? "Final Chorus" : section.role;
    const number = (counters.get(key) ?? 0) + 1; counters.set(key, number);
    const label = section.role === "Section" ? "Section " + (index + 1) :
      ["Intro", "Outro", "Final Chorus", "Bridge", "Breakdown", "Instrumental"].includes(section.role) ? section.role :
      section.role + " " + number;
    return { id: "S" + (index + 1), role: section.role, displayLabel: label,
      index: index + 1, label, startSeconds: section.start, endSeconds: section.end,
      durationSec: Number((section.end - section.start).toFixed(2)), meanRmsDb: Number(section.meanDb.toFixed(2)), meanRmsDbfs: Number(section.meanDb.toFixed(2)),
      relativeEnergy: Number(section.relativeEnergy.toFixed(3)), energySlope: Number(section.slope.toFixed(4)),
      recurrenceCluster: section.cluster, vocalLikeCoverage: Number(section.vocal.toFixed(3)),
      provisional: true, abstained: section.role === "Section",
      ruleFired: section.ruleFired ?? (section.role === "Section" ? "ENERGY_RECURRENCE_ROLE_ABSTAIN" : "ENERGY_RECURRENCE_REFERENCE_PRIOR"),
      confidence: section.confidence, clusterId: "R" + section.cluster, similarityScore: null,
      status: section.role === "Section" ? "ABSTAINED" : section.status ?? "PROVISIONAL",
      reason: section.reason ?? (section.role === "Section" ? "Energy, recurrence and position evidence did not support a canonical role." :
        "Provisional role from measured section energy, spectral novelty, recurrence and optional genre-matched reference prior.") };
  });
  const transitions: CanonicalArrangementTransition[] = sections.slice(1).map((section, index) => {
    const left = scored[index]!, right = scored[index + 1]!, boundary = section.startSeconds;
    const nearest = windows.reduce((best, window) => Math.abs(window.startSeconds - boundary) < Math.abs(best.startSeconds - boundary) ? window : best, windows[0]!);
    const delta = right.meanDb - left.meanDb;
    const reason: DetectedArrangementTransition["reason"] = Math.abs(delta) >= 3 ? delta > 0 ? "Energy rise" : "Energy drop" : "Spectral change";
    const fluxScale = Math.max(1e-6, quantile(flux, .95));
    return { id: "T" + (index + 1), timestampSeconds: boundary, fromLabel: sections[index]!.label, toLabel: section.label,
      fromSectionId: sections[index]!.id, toSectionId: section.id, energyDeltaDb: Number(delta.toFixed(2)),
      noveltyScore: Number(clamp(nearest.spectralFlux / fluxScale).toFixed(3)),
      reason, ruleFired: "ENERGY_BASS_SPECTRAL_NOVELTY", confidence: Number(clamp(.45 + Math.abs(delta) / 12 + nearest.spectralFlux).toFixed(2)),
      evidenceRef: "analysis-window:" + nearest.startSeconds.toFixed(3), status: "PROVISIONAL" };
  });
  const contourPoints: EnergyArrangementResult["contourPoints"] = [];
  const rmsMin = quantile(smooth, .02), rmsMax = quantile(smooth, .98), rmsSpan = Math.max(.5, rmsMax - rmsMin);
  let frameIndex = 0;
  for (let timeSeconds = 0; timeSeconds <= duration; timeSeconds += 1) {
    while (frameIndex + 1 < windows.length && windows[frameIndex + 1]!.startSeconds <= timeSeconds) frameIndex++;
    const section = sections.find(item => timeSeconds >= item.startSeconds && timeSeconds < item.endSeconds) ?? sections[sections.length - 1]!;
    contourPoints.push({ timeSeconds: Number(timeSeconds.toFixed(2)),
      normalizedEnergy: Number(clamp((smooth[frameIndex]! - rmsMin) / rmsSpan).toFixed(3)),
      sectionId: section.id, displayLabel: section.label });
  }
  return { status: "INFERRED_PROVISIONAL",
    provenanceLabel: "INFERRED - PROVISIONAL LABELS", durationSec: Number(duration.toFixed(2)),
    dynamicRangeDb, sections, transitions, vocalSummary, contourPoints,
    referenceKnowledge: { curatedReferenceCount: refs.length, salamiPolicy: "VALIDATION_ONLY", salamiAppliedToSectionRoles: false } };
}
