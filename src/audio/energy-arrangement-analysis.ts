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
// Canonical roles are intentionally broader than the current signal-only
// classifier. The additional terms are available for human-reviewed/local
// song-form annotations; they are not auto-assigned without role-specific evidence.
export type CanonicalSectionRole = ReferenceSectionRole
  | "Refrain" | "Post-Chorus" | "Hook" | "Drop" | "Build-up" | "Interlude"
  | "Solo" | "Repeated Motif" | "Evolving Passage" | "Through-composed"
  | "Unclassified" | "Section";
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
  referenceKnowledge?: { curatedReferenceCount: number; salamiPolicy: "VALIDATION_ONLY"; salamiAppliedToSectionRoles: false; roleLabelsInfluenced: false; boundariesInfluenced: false };
}
const MIN_DYNAMIC_RANGE_DB = 2.2;
const MIN_ANALYSIS_DURATION_SECONDS = 12;

/**
 * Recurring sections may be repeated at their original length or deliberately
 * extended by an integer phrase multiple (for example, a 16-bar final chorus
 * following 8-bar choruses). Duration compatibility is only a pre-filter:
 * feature similarity and energy compatibility remain independent gates.
 */
export function recurrenceDurationCompatible(leftSeconds: number, rightSeconds: number, maxRatio = 1.6): boolean {
  if (!Number.isFinite(leftSeconds) || !Number.isFinite(rightSeconds) || leftSeconds <= 0 || rightSeconds <= 0) return false;
  const ratio = Math.max(leftSeconds, rightSeconds) / Math.min(leftSeconds, rightSeconds);
  if (ratio <= maxRatio) return true;
  const phraseMultiple = Math.round(ratio);
  return phraseMultiple >= 2 && phraseMultiple <= 3 && Math.abs(ratio - phraseMultiple) <= 0.16;
}
/**
 * A phrase-grid boundary is retained only when at least one independent,
 * recording-derived transition cue supports it. Phrase similarity is
 * deliberately not a veto: separate verses can share the same backing.
 */
export function hasIndependentPhraseBoundaryEvidence(
  localFeatureChange: number,
  energyChangeDb: number,
  vocalChange: number,
): boolean {
  return (Number.isFinite(localFeatureChange) && localFeatureChange >= 0.1) ||
    (Number.isFinite(energyChangeDb) && energyChangeDb >= 1.25) ||
    (Number.isFinite(vocalChange) && vocalChange >= 0.18);
}

export interface ChorusRoleEvidence {
  repeated: boolean;
  vocalCoverage: number;
  relativeEnergy: number;
  vocalCoverageLift: number;
  boundaryNovelty: number;
}

/** A chorus is not inferred from energy rank alone; require independent vocal and transition evidence. */
export function hasIndependentChorusRoleEvidence(evidence: ChorusRoleEvidence): boolean {
  return evidence.repeated &&
    Number.isFinite(evidence.vocalCoverage) && evidence.vocalCoverage >= 0.35 &&
    Number.isFinite(evidence.relativeEnergy) && evidence.relativeEnergy >= 0.72 &&
    Number.isFinite(evidence.vocalCoverageLift) && evidence.vocalCoverageLift >= 0.12 &&
    Number.isFinite(evidence.boundaryNovelty) && evidence.boundaryNovelty >= 0.35;
}

export interface VerseRoleEvidence {
  repeated: boolean;
  vocalCoverage: number;
  relativeEnergy: number;
  boundaryNovelty: number;
  independentlySupportedChorusPresent: boolean;
}

/** A repeated vocal-led passage is not called a Verse unless the same recording
 * also contains an independently supported chorus contrast. Otherwise retain
 * the interval neutrally rather than forcing a conventional pop form. */
export function hasIndependentVerseRoleEvidence(evidence: VerseRoleEvidence): boolean {
  return evidence.repeated && evidence.independentlySupportedChorusPresent &&
    Number.isFinite(evidence.vocalCoverage) && evidence.vocalCoverage >= 0.18 &&
    Number.isFinite(evidence.relativeEnergy) && evidence.relativeEnergy < 0.72 &&
    Number.isFinite(evidence.boundaryNovelty) && evidence.boundaryNovelty >= 0.35;
}

export interface OpeningRoleEvidence {
  energyLiftDb: number;
  featureSimilarity: number;
  boundaryNovelty: number;
  vocalCoverageLift: number;
}

/**
 * Opening position and an energy lift are not enough to establish an Intro.
 * Require a distinct measured texture plus a transition cue and either a
 * meaningful vocal-activity change or unusually strong novelty.
 */
export function hasIndependentOpeningRoleEvidence(evidence: OpeningRoleEvidence): boolean {
  return Number.isFinite(evidence.energyLiftDb) && evidence.energyLiftDb >= 1.5 &&
    Number.isFinite(evidence.featureSimilarity) && evidence.featureSimilarity <= 0.78 &&
    Number.isFinite(evidence.boundaryNovelty) && evidence.boundaryNovelty >= 0.35 &&
    ((Number.isFinite(evidence.vocalCoverageLift) && evidence.vocalCoverageLift >= 0.18) ||
      evidence.boundaryNovelty >= 0.65);
}

export interface ClosingRoleEvidence {
  energyDropDb: number;
  fadeSlope: number;
  featureSimilarity: number;
  boundaryNovelty: number;
}

/**
 * A final position and falling level are not enough to establish an Outro.
 * Require a sustained fade and an independently measured change into a
 * distinct closing texture. Otherwise retain the measured interval neutrally.
 */
export function hasIndependentClosingRoleEvidence(evidence: ClosingRoleEvidence): boolean {
  return Number.isFinite(evidence.energyDropDb) && evidence.energyDropDb >= 1.5 &&
    Number.isFinite(evidence.fadeSlope) && evidence.fadeSlope <= -0.025 &&
    Number.isFinite(evidence.featureSimilarity) && evidence.featureSimilarity <= 0.78 &&
    Number.isFinite(evidence.boundaryNovelty) && evidence.boundaryNovelty >= 0.35;
}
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
function abstained(
  duration: number,
  dynamicRangeDb: number,
  windows: AnalysisWindow[],
  reason = "Energy contrast or track duration was below the minimum needed for segmentation; musical role deliberately withheld.",
  ruleFired = "ENERGY_CONTRAST_BELOW_MINIMUM",
): EnergyArrangementResult {
  const meanRmsDb = mean(windows.map(window => window.rmsDbfs));
  const vocalSummary = buildVocalSummary(windows, duration);
  const section: CanonicalArrangementSection = {
    id: "S1", role: "Section", displayLabel: "Section 1", index: 1, label: "Section 1",
    startSeconds: 0, endSeconds: duration, durationSec: duration, meanRmsDb, meanRmsDbfs: meanRmsDb,
    relativeEnergy: 0.5, energySlope: 0, recurrenceCluster: 0, vocalLikeCoverage: vocalSummary.coverageRatio,
    provisional: true, abstained: true, ruleFired, confidence: 0.25, status: "ABSTAINED",
    reason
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
 * section labels are decided by this recording's measured energy, novelty,
 * recurrence and positional evidence, never by reference-track templates.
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
  const mergeableRoles = new Set(["Verse", "Pre-Chorus", "Chorus", "Bridge", "Instrumental", "Breakdown", "Section", "Unclassified"]);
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
    // Cross-cluster verse joins require an explicit measured novelty score;
    // missing boundary evidence is not proof of continuity. Keep short joins
    // only when measured novelty, similarity and energy continuity agree.
    // This prevents phrase-sized verse fragments becoming Verse 1 ... Verse 6
    // while preserving repeated sections and meaningful macro-section splits.
    const safeContinuation = !!previous && !sameCluster && fragment.role === previous.role &&
      fragment.role === "Verse" &&
      Number.isFinite(fragment.boundaryNovelty) && fragment.boundaryNovelty! >= 0.35 && fragment.boundaryNovelty! < 0.9 &&
      Math.min(leftDuration, rightDuration) <= 12 &&
      leftDuration + rightDuration <= roleDurationLimit &&
      featureSimilarity >= 0.5 &&
      measuredEnergyDeltaDb <= 2.0 &&
      Math.abs(previous.relativeEnergy - fragment.relativeEnergy) <= 0.5;
    const neutralRole = fragment.role === "Section" || fragment.role === "Unclassified";
    const sameClusterMerge = !!previous && sameCluster && featureSimilarity >= minimumSimilarity &&
      // A recurrence cluster identifies a family, not one continuous occurrence.
      // For neutral roles, only collapse a weak detector seam: a measured,
      // moderate boundary may be a repeated phrase and must remain visible.
      Math.min(leftDuration, rightDuration) <= 12 &&
      (neutralRole
        ? Number.isFinite(fragment.boundaryNovelty) && fragment.boundaryNovelty! < 0.35 &&
          measuredEnergyDeltaDb <= 1.8 && Math.abs(previous.vocal - fragment.vocal) <= 0.2
        // For a named recurring role, the shared recurrence identity and
        // feature similarity support joining detector fragments when novelty
        // is absent; an explicitly strong measured boundary still blocks it.
        : !Number.isFinite(fragment.boundaryNovelty) || fragment.boundaryNovelty! < 0.9);
    // Neutral detector fragments need their own continuation path. They often
    // have different recurrence IDs because a six-to-twelve-second phrase is
    // too short for stable clustering, even when the recording shows no
    // meaningful macro-section change. Merge only when several independent
    // master-derived features agree; preserve same-cluster repetitions,
    // strong novelty boundaries, material vocal changes and macro-section
    // durations. The duration cap prevents a chain of local joins from
    // swallowing an entire recording into one neutral section.
    const neutralContinuation = !!previous && !sameCluster && fragment.role === previous.role &&
      neutralRole &&
      Math.min(leftDuration, rightDuration) <= 12 &&
      leftDuration + rightDuration <= 48 &&
      featureSimilarity >= 0.68 &&
      measuredEnergyDeltaDb <= 1.8 &&
      Math.abs(previous.relativeEnergy - fragment.relativeEnergy) <= 0.35 &&
      Math.abs(previous.vocal - fragment.vocal) <= 0.2 &&
      Number.isFinite(fragment.boundaryNovelty) && fragment.boundaryNovelty! < 0.9;
    if (!previous || !mergeableRoles.has(fragment.role) || fragment.role !== previous.role ||
      gap < -0.05 || gap > maxGapSeconds || (!sameClusterMerge && !safeContinuation && !neutralContinuation)) {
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

/** A final chorus is only defensible when it repeats an earlier chorus at the end of the recording. */
export function promoteFinalChorusOnlyWhenRepeated<T extends { role: string }>(sections: T[]): T[] {
  const chorusIndexes = sections.map((section, index) => section.role === "Chorus" ? index : -1).filter(index => index >= 0);
  if (chorusIndexes.length < 2) return sections;
  const finalChorusIndex = chorusIndexes.at(-1);
  if (finalChorusIndex === undefined) return sections;
  const terminal = finalChorusIndex === sections.length - 1 ||
    (finalChorusIndex === sections.length - 2 && /^(?:Outro|Ending|Coda)$/i.test(sections.at(-1)?.role ?? ""));
  if (!terminal) return sections;
  return sections.map((section, index) => index === finalChorusIndex
    ? { ...section, role: "Final Chorus" } as T
    : section);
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
  inputWindows: AnalysisWindow[], durationSeconds: number, references = loadReferenceArrangementCorpus(), _genreHint?: string,
  _tempoBpm: number | null = null, _downbeatOffsetSeconds = 0
): EnergyArrangementResult {
  const windows = [...inputWindows].filter(window => Number.isFinite(window.startSeconds) && Number.isFinite(window.endSeconds) &&
    window.endSeconds > window.startSeconds && Number.isFinite(window.rmsDbfs)).sort((a, b) => a.startSeconds - b.startSeconds);
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds :
    windows.length ? Math.max(...windows.map(window => window.endSeconds)) : 0;
  if (!windows.length || duration <= 0) return { status: "UNAVAILABLE", provenanceLabel: "INFERRED - PROVISIONAL LABELS", durationSec: 0, dynamicRangeDb: 0, sections: [], transitions: [], contourPoints: [],
    vocalSummary: { coverageRatio: 0, intervalCount: 0, medianRegisterHz: null, intervals: [], provenanceNote: "Audio not supplied; arrangement and vocal-band metrics unavailable." } };
  const step = median(windows.slice(1, 80).map((window, index) => window.startSeconds - windows[index]!.startSeconds).filter(value => value > 0)) || 0.05;
  // Do not make section granularity depend on a possibly absent or
  // mis-estimated tempo. A conservative six-second floor applies uniformly;
  // every retained cut must still clear recording-derived novelty evidence.
  const minimumSectionSeconds = 6;
  const smooth = movingAverage(windows.map(window => window.rmsDbfs), Math.max(1, Math.round(1.5 / step)));
  const dynamicRangeDb = Number((quantile(smooth, .98) - quantile(smooth, .02)).toFixed(2));
  const vocalSummary = buildVocalSummary(windows, duration);
  if (duration < MIN_ANALYSIS_DURATION_SECONDS || dynamicRangeDb < MIN_DYNAMIC_RANGE_DB) return abstained(duration, dynamicRangeDb, windows);

  // Keep the curated corpus available for validation metadata only; it does not score roles or boundaries.
  const refs = references;
  const radius = Math.max(2, Math.round(3 / step)), low = windows.map(window => window.lowBandRatio ?? window.spectralBandEnergy?.[0] ?? 0);
  const flux = movingAverage(windows.map(window => Math.max(0, window.spectralFlux)), Math.max(1, Math.round(.25 / step)));
  const candidates: Array<{ index: number; score: number }> = [];
  const fluxP95 = Math.max(1e-6, quantile(flux, .95));
  const novelty: number[] = new Array(windows.length).fill(0);
  const independentEvidence: boolean[] = new Array(windows.length).fill(false);
  const independentStrength: number[] = new Array(windows.length).fill(0);
  for (let index = radius; index < windows.length - radius; index++) {
    const beforeEnergy = mean(smooth.slice(index - radius, index)), afterEnergy = mean(smooth.slice(index, index + radius));
    const beforeLow = mean(low.slice(index - radius, index)), afterLow = mean(low.slice(index, index + radius));
    const localFlux = flux[index]!;
    const fluxScale = Math.max(1e-6, fluxP95);
    // Use independent musical dimensions, not only level/bass/transients:
    // melody/harmony, timbre and spectral contrast can change while loudness
    // stays constant. Window-local vectors are computed from this master only.
    const beforeVector = frameVector(windows.slice(index - radius, index));
    const afterVector = frameVector(windows.slice(index, index + radius));
    const featureChange = beforeVector.length && afterVector.length
      ? 1 - similarity(beforeVector, afterVector) : 0;
    // Vocal entrances/exits need finer temporal localization than broad
    // spectral/energy context. A three-second comparison smears a step change
    // across several candidate indices; because the novelty score saturates,
    // the earliest edge of that plateau can be selected as the boundary.
    // Probe a shorter, symmetric interval around the candidate while retaining
    // the wider context for timbral and energy changes.
    const vocalRadius = Math.max(1, Math.round(1 / step));
    const beforeVocal = mean(windows.slice(Math.max(0, index - vocalRadius), index)
      .map(window => window.vocalActivity ? 1 : 0));
    const afterVocal = mean(windows.slice(index, Math.min(windows.length, index + vocalRadius))
      .map(window => window.vocalActivity ? 1 : 0));
    const vocalChange = Math.abs(afterVocal - beforeVocal);
    const energyChangeDb = Math.abs(afterEnergy - beforeEnergy);
    // Treat the musical dimensions as independent evidence channels. A strong
    // vocal entrance, harmonic/timbral substitution, or measured level change
    // may define a real boundary even when the global novelty rank is low.
    // This is deliberately not a tempo grid: every candidate still needs a
    // local maximum and recording-derived evidence on both sides.
    independentEvidence[index] = hasIndependentPhraseBoundaryEvidence(featureChange, energyChangeDb, vocalChange);
    independentStrength[index] = Math.max(
      clamp(featureChange / .1),
      clamp(energyChangeDb / 1.25),
      clamp(vocalChange / .18),
    );
    const measuredNovelty = .24 * clamp(energyChangeDb / 5) +
      .08 * clamp(Math.abs(afterLow - beforeLow) / .25) +
      .14 * clamp(localFlux / fluxScale) +
      .32 * clamp(featureChange / .35) +
      .22 * clamp(vocalChange / .5);
    // Boundary novelty is measured from this recording only. Reference
    // arrangements cannot move or reinforce another recording's section cuts.
    novelty[index] = measuredNovelty;
  }
  const novMedian = median(novelty), novMad = median(novelty.map(value => Math.abs(value - novMedian))) || .01;
  // A whole-track percentile is useful as a noise guard, but must not veto a
  // genuine local event simply because another part of the song is louder or
  // more spectrally dramatic. The local robust threshold adapts to the
  // recording's own novelty distribution; independent cues provide a second
  // path for quieter, vocal-only and stable-loudness transitions.
  const threshold = Math.max(novMedian + 1.8 * novMad, quantile(novelty, .82));
  for (let index = radius; index < windows.length - radius; index++) {
    const isLocalMaximum = novelty[index]! >= novelty[index - 1]! && novelty[index]! >= novelty[index + 1]!;
    const robustNovelty = novelty[index]! >= threshold;
    const independentLocalEvent = independentEvidence[index]!;
    if (!isLocalMaximum || (!robustNovelty && !independentLocalEvent)) continue;
    const time = windows[index]!.startSeconds;
    const prior = candidates[candidates.length - 1];
    const score = novelty[index]! + (independentLocalEvent ? .08 * clamp(independentStrength[index]!) : 0);
    if (!prior || time - windows[prior.index]!.startSeconds >= minimumSectionSeconds) candidates.push({ index, score });
    else if (score > prior.score) candidates[candidates.length - 1] = { index, score };
  }

  const boundaries = [0, ...candidates.map(candidate => windows[candidate.index]!.startSeconds).filter(time => time >= minimumSectionSeconds && duration - time >= minimumSectionSeconds), duration];
  const merged = [boundaries[0]!];
  for (let index = 1; index < boundaries.length; index++) {
    const previous = merged[merged.length - 1]!;
    if (boundaries[index]! - previous < minimumSectionSeconds) {
      if (index === boundaries.length - 1 && merged.length > 1) merged[merged.length - 1] = duration;
      continue;
    }
    merged.push(boundaries[index]!);
  }
  if (merged.length < 3) return abstained(
    duration, dynamicRangeDb, windows,
    "No independent transition evidence supported an internal section boundary; the measured full-track interval is retained with its musical role withheld.",
    "SECTION_BOUNDARY_EVIDENCE_INSUFFICIENT",
  );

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
      const leftDuration = left.end - left.start, rightDuration = right.end - right.start;
      if (right.cluster >= 0) continue;
      if (recurrenceDurationCompatible(leftDuration, rightDuration) && similarity(left.vector, right.vector) >= .85 &&
        Math.abs(left.relativeEnergy - right.relativeEnergy) <= .4) right.cluster = nextCluster;
    }
    nextCluster++;
  }
  const clusterCounts = new Map<number, number>();
  raw.forEach(segment => clusterCounts.set(segment.cluster, (clusterCounts.get(segment.cluster) ?? 0) + 1));
  const trackVocalCoverage = mean(raw.map(segment => segment.vocal));
  const independentlySupportedChorusPresent = raw.some((segment, index) =>
    index > 0 && index < raw.length - 1 && hasIndependentChorusRoleEvidence({
      repeated: (clusterCounts.get(segment.cluster) ?? 1) >= 2,
      vocalCoverage: segment.vocal,
      relativeEnergy: segment.relativeEnergy,
      vocalCoverageLift: segment.vocal - trackVocalCoverage,
      boundaryNovelty: segment.boundaryNovelty ?? 0,
    }));
  const scored = mergeAdjacentSameRoleFragments(raw.map((segment, index) => {
    const first = index === 0, last = index === raw.length - 1, ratio = segment.start / duration;
    const count = clusterCounts.get(segment.cluster) ?? 1, repeats = count >= 2;
    const scores: Record<ReferenceSectionRole, number> = { Intro: 0, Verse: 0, "Pre-Chorus": 0, Chorus: 0, Bridge: 0, Breakdown: 0, Instrumental: 0, "Final Chorus": 0, Outro: 0 };
    const previous = raw[index - 1], next = raw[index + 1];
    const openingBuild = first && segment.vocal < .12 && segment.slope >= .025 && segment.end - segment.start >= 6;
    const openingRoleSupported = Boolean(first && next && segment.vector.length > 0 && next.vector.length > 0 && hasIndependentOpeningRoleEvidence({
      energyLiftDb: next.meanDb - segment.meanDb,
      featureSimilarity: similarity(segment.vector, next.vector),
      boundaryNovelty: next.boundaryNovelty ?? 0,
      vocalCoverageLift: next.vocal - segment.vocal,
    }));
    if (first && openingRoleSupported && (segment.relativeEnergy <= .45 || openingBuild)) scores.Intro = .68;

    const closingFade = last && segment.slope <= -.025 && segment.end - segment.start >= 6;
    const closingRoleSupported = Boolean(last && previous && segment.vector.length > 0 && previous.vector.length > 0 && hasIndependentClosingRoleEvidence({
      energyDropDb: previous.meanDb - segment.meanDb,
      fadeSlope: segment.slope,
      featureSimilarity: similarity(segment.vector, previous.vector),
      boundaryNovelty: segment.boundaryNovelty ?? 0,
    }));
    if (last && closingRoleSupported && closingFade) scores.Outro = .68;
    // Recurrence and energy alone cannot distinguish a Verse/Chorus from a
    // repeated instrumental motif. Require vocal-like activity as an additional
    // independent family; the role remains provisional and may still abstain.
    const verseRoleSupported = hasIndependentVerseRoleEvidence({
      repeated: repeats,
      vocalCoverage: segment.vocal,
      relativeEnergy: segment.relativeEnergy,
      boundaryNovelty: segment.boundaryNovelty ?? 0,
      independentlySupportedChorusPresent,
    });
    if (!first && !last && verseRoleSupported) scores.Verse = .65;
    if (!first && !last && hasIndependentChorusRoleEvidence({
      repeated: repeats,
      vocalCoverage: segment.vocal,
      relativeEnergy: segment.relativeEnergy,
      vocalCoverageLift: segment.vocal - trackVocalCoverage,
      boundaryNovelty: segment.boundaryNovelty ?? 0,
    })) scores.Chorus = .72;
    // Pre-Chorus requires a measured vocal-supported build into a repeated,
    // higher-energy section. Energy movement alone is not a song-form role.
    const nextRepeats = Boolean(next && (clusterCounts.get(next.cluster) ?? 1) >= 2);
    if (!first && !last && segment.vocal >= .12 && segment.slope >= .08 &&
      segment.end - segment.start <= 24 && next && nextRepeats && next.vocal >= .18 &&
      next.relativeEnergy >= segment.relativeEnergy + .12) scores["Pre-Chorus"] = .65;
    const distinctBridge = Boolean(previous && next && segment.vector.length &&
      similarity(segment.vector, previous.vector) < .78 && similarity(segment.vector, next.vector) < .78);
    if (!first && !last && !repeats && ratio > .38 && ratio < .84 &&
      segment.relativeEnergy < .68 && distinctBridge) scores.Bridge = .65;
    const surroundingEnergy = previous && next ? (previous.meanDb + next.meanDb) / 2 : segment.meanDb;
    const clearBreakdown = segment.meanDb <= surroundingEnergy - 3;
    if (!first && !last && !repeats && ratio > .25 && ratio < .9 && clearBreakdown &&
      segment.relativeEnergy < .42 && segment.lowBand < .28 && segment.flux < quantile(flux, .6)) scores.Breakdown = .65;
    // Mixed-master vocal absence is not sufficient proof of an instrumental section.
    // Retain that role as a human-listening decision rather than auto-labelling it.
    // Reference manifests are validation/evaluation material only. They must never
    // add role scores, alter boundaries or transfer another recording's song form.
    const role = (Object.entries(scores) as Array<[ReferenceSectionRole, number]>).sort((a, b) => b[1] - a[1])[0]!;
    // The role score is a provisional evidence score, not a calibrated
    // probability. Retain only roles supported at or above the shared 0.63
    // reporting floor; weaker hypotheses keep their measured boundaries but
    // become neutral Section labels. Preserve the actual score in the output.
    const minimumRoleConfidence = 0.63;
    return { ...segment, role: role[1] >= minimumRoleConfidence ? role[0] : "Section" as const, confidence: role[1] >= minimumRoleConfidence ? clamp(role[1], minimumRoleConfidence, .82) : .25 };
  }), Math.max(0.15, step * 1.5), 0.9);
  scored.splice(0, scored.length, ...normalizePreChorusSequence(scored));
  scored.splice(0, scored.length, ...promoteFinalChorusOnlyWhenRepeated(scored));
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
      ruleFired: section.role === "Section" ? "ENERGY_RECURRENCE_ROLE_ABSTAIN" : "ENERGY_RECURRENCE_ROLE_EVIDENCE",
      confidence: section.confidence, clusterId: "R" + section.cluster, similarityScore: null,
      status: section.role === "Section" ? "ABSTAINED" : "PROVISIONAL",
      reason: section.role === "Section" ? "Energy, recurrence and position evidence did not support a canonical role." :
        "Provisional role from this recording's measured section energy, spectral novelty, recurrence and positional evidence only." };
  });
  const transitions: CanonicalArrangementTransition[] = sections.slice(1).map((section, index) => {
    const left = scored[index]!, right = scored[index + 1]!, boundary = section.startSeconds;
    const nearestIndex = windows.reduce((bestIndex, window, candidateIndex) =>
      Math.abs(window.startSeconds - boundary) < Math.abs(windows[bestIndex]!.startSeconds - boundary) ? candidateIndex : bestIndex, 0);
    const delta = right.meanDb - left.meanDb;
    const reason: DetectedArrangementTransition["reason"] = Math.abs(delta) >= 3 ? delta > 0 ? "Energy rise" : "Energy drop" : "Spectral change";
    const boundaryNovelty = novelty[nearestIndex] ?? 0;
    return { id: "T" + (index + 1), timestampSeconds: boundary, fromLabel: sections[index]!.label, toLabel: section.label,
      fromSectionId: sections[index]!.id, toSectionId: section.id, energyDeltaDb: Number(delta.toFixed(2)),
      noveltyScore: Number(clamp(boundaryNovelty).toFixed(3)),
      reason, ruleFired: "MULTI_DIMENSIONAL_BOUNDARY_NOVELTY", confidence: Number(clamp(.45 + Math.abs(delta) / 12 + boundaryNovelty).toFixed(2)),
      evidenceRef: "analysis-window:" + windows[nearestIndex]!.startSeconds.toFixed(3), status: "PROVISIONAL" };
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
    referenceKnowledge: { curatedReferenceCount: refs.length, salamiPolicy: "VALIDATION_ONLY", salamiAppliedToSectionRoles: false, roleLabelsInfluenced: false, boundariesInfluenced: false } };
}
