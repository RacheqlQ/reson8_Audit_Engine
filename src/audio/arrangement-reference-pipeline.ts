import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type ArrangementSectionLabel =
  | "Intro" | "Verse" | "Pre-Chorus" | "Chorus" | "Post-Chorus"
  | "Bridge" | "Breakdown" | "Build" | "Drop" | "Instrumental"
  | "Solo" | "Outro" | "Interlude" | "Break" | "Section";

export interface ArrangementDetectorSection {
  startSeconds: number;
  endSeconds: number;
  label: string;
  confidence?: number;
  repetitionGroup?: string | null;
}

export interface ArrangementDetectorPrediction {
  detectorId: string;
  modelVersion: string;
  sections: ArrangementDetectorSection[];
}

export interface ReconciledArrangementSection {
  id: string;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
  label: ArrangementSectionLabel;
  confidence: number;
  supportingDetectors: string[];
  repetitionGroup: string | null;
  reviewStatus: "machine_provisional" | "needs_review";
  reviewReasons: string[];
}

export interface ArrangementReconciliation {
  schemaVersion: "1.0.0";
  durationSeconds: number;
  status: "CONSENSUS_CANDIDATE" | "SINGLE_MODEL_PROVISIONAL" | "DISAGREEMENT_REVIEW";
  provenance: {
    source: "automated_local_detectors";
    reviewStatus: "machine_provisional";
    detectorIds: string[];
    modelVersions: Record<string, string>;
    boundaryToleranceSeconds: number;
    note: string;
  };
  sections: ReconciledArrangementSection[];
}

export interface ArrangementCheckpoint {
  schemaVersion: "1.0.0";
  trackId: string;
  audioSha256: string;
  durationSeconds: number;
  pipelineVersion: string;
  status: "pending" | "running" | "completed" | "needs_review" | "failed";
  completedStages: string[];
}

const LABELS: Record<string, ArrangementSectionLabel> = {
  intro: "Intro", opening: "Intro", verse: "Verse", "verse 1": "Verse", "verse 2": "Verse",
  prechorus: "Pre-Chorus", "pre chorus": "Pre-Chorus", "pre-chorus": "Pre-Chorus",
  chorus: "Chorus", refrain: "Chorus", hook: "Chorus", "post chorus": "Post-Chorus", "post-chorus": "Post-Chorus",
  bridge: "Bridge", breakdown: "Breakdown", build: "Build", build_up: "Build", drop: "Drop",
  instrumental: "Instrumental", solo: "Solo", outro: "Outro", ending: "Outro",
  interlude: "Interlude", break: "Break",
};

function normalizeLabel(value: string): ArrangementSectionLabel {
  const key = value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  return LABELS[key] ?? "Section";
}

function validatePredictions(durationSeconds: number, predictions: ArrangementDetectorPrediction[]): string[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error("Arrangement duration must be a positive finite number.");
  }
  if (!Array.isArray(predictions) || predictions.length === 0) {
    throw new Error("At least one detector prediction is required.");
  }
  const ids = predictions.map(item => item.detectorId?.trim());
  if (ids.some(id => !id) || new Set(ids).size !== ids.length) {
    throw new Error("Detector identities must be non-empty and unique.");
  }
  for (const prediction of predictions) {
    if (!prediction.modelVersion?.trim() || !Array.isArray(prediction.sections) || !prediction.sections.length) {
      throw new Error(`Detector ${prediction.detectorId} has no versioned section predictions.`);
    }
    for (const section of prediction.sections) {
      if (!Number.isFinite(section.startSeconds) || !Number.isFinite(section.endSeconds) ||
          section.startSeconds < 0 || section.endSeconds > durationSeconds ||
          section.endSeconds <= section.startSeconds) {
        throw new Error(`Detector ${prediction.detectorId} returned an interval outside the audio duration range.`);
      }
      if (!section.label?.trim()) throw new Error(`Detector ${prediction.detectorId} returned an empty section label.`);
      if (section.confidence !== undefined &&
          (!Number.isFinite(section.confidence) || section.confidence < 0 || section.confidence > 1)) {
        throw new Error(`Detector ${prediction.detectorId} returned confidence outside [0, 1].`);
      }
    }
  }
  return ids as string[];
}

interface BoundaryVote { time: number; detectorId: string; }

function clusterBoundaries(votes: BoundaryVote[], duration: number, tolerance: number) {
  const sorted = votes.filter(vote => vote.time > 0 && vote.time < duration).sort((a, b) => a.time - b.time);
  const clusters: BoundaryVote[][] = [];
  for (const vote of sorted) {
    const current = clusters.at(-1);
    const center = current?.reduce((sum, item) => sum + item.time, 0)! / (current?.length || 1);
    if (current && vote.time - center <= tolerance) current.push(vote);
    else clusters.push([vote]);
  }
  return [
    { time: 0, detectorIds: [] as string[] },
    ...clusters.map(cluster => ({
      time: cluster.reduce((sum, item) => sum + item.time, 0) / cluster.length,
      detectorIds: [...new Set(cluster.map(item => item.detectorId))],
    })),
    { time: duration, detectorIds: [] as string[] },
  ];
}

export function reconcileArrangementPredictions(
  durationSeconds: number,
  predictions: ArrangementDetectorPrediction[],
  boundaryToleranceSeconds = 2,
): ArrangementReconciliation {
  const detectorIds = validatePredictions(durationSeconds, predictions);
  if (!Number.isFinite(boundaryToleranceSeconds) || boundaryToleranceSeconds < 0 || boundaryToleranceSeconds > 10) {
    throw new Error("Boundary tolerance must be between 0 and 10 seconds.");
  }
  const boundaryVotes: BoundaryVote[] = [];
  for (const prediction of predictions) for (const section of prediction.sections) {
    boundaryVotes.push({ time: section.startSeconds, detectorId: prediction.detectorId });
    boundaryVotes.push({ time: section.endSeconds, detectorId: prediction.detectorId });
  }
  const boundaries = clusterBoundaries(boundaryVotes, durationSeconds, boundaryToleranceSeconds);
  const draft: Array<Omit<ReconciledArrangementSection, "id">> = [];
  let disagreement = false;
  for (let index = 0; index < boundaries.length - 1; index++) {
    const start = boundaries[index]!.time;
    const end = boundaries[index + 1]!.time;
    if (end - start < 0.05) continue;
    const midpoint = (start + end) / 2;
    const votes = predictions.flatMap(prediction => {
      const match = prediction.sections.find(section =>
        midpoint >= section.startSeconds && midpoint < section.endSeconds
      );
      return match ? [{
        detectorId: prediction.detectorId,
        label: normalizeLabel(match.label),
        confidence: match.confidence ?? 0.5,
        rawLabel: match.label,
        repetitionGroup: match.repetitionGroup ?? null,
      }] : [];
    });
    if (!votes.length) continue;
    const tally = new Map<ArrangementSectionLabel, typeof votes>();
    for (const vote of votes) tally.set(vote.label, [...(tally.get(vote.label) ?? []), vote]);
    const ranked = [...tally.entries()].sort((a, b) => b[1].length - a[1].length);
    const tied = ranked.length > 1 && ranked[0]![1].length === ranked[1]![1].length;
    const winningVotes = ranked[0]![1];
    const unknownOnly = winningVotes.every(vote => vote.label === "Section");
    const reasons: string[] = [];
    if (tied || ranked.length > 1 && ranked[0]![1].length < votes.length) {
      disagreement = true;
      reasons.push("detectors_disagree_on_section_label");
    }
    if (unknownOnly) reasons.push("no_supported_semantic_label");
    const supportingDetectors = [...new Set(winningVotes.map(vote => vote.detectorId))];
    const label = tied || unknownOnly ? "Section" : ranked[0]![0];
    const confidence = winningVotes.reduce((sum, vote) => sum + vote.confidence, 0) / winningVotes.length;
    const repetitionVotes = new Map<string, Set<string>>();
    for (const vote of winningVotes) {
      if (!vote.repetitionGroup) continue;
      const supporters = repetitionVotes.get(vote.repetitionGroup) ?? new Set<string>();
      supporters.add(vote.detectorId);
      repetitionVotes.set(vote.repetitionGroup, supporters);
    }
    const agreedRepetitionGroup = [...repetitionVotes.entries()]
      .filter(([, supporters]) => supporters.size >= 2)
      .sort((a, b) => b[1].size - a[1].size)[0]?.[0] ?? null;
    draft.push({
      startSeconds: Number(start.toFixed(3)),
      endSeconds: Number(end.toFixed(3)),
      durationSeconds: Number((end - start).toFixed(3)),
      label,
      confidence: Number(confidence.toFixed(3)),
      supportingDetectors,
      repetitionGroup: agreedRepetitionGroup,
      reviewStatus: reasons.length || supportingDetectors.length < 2 ? "needs_review" : "machine_provisional",
      reviewReasons: reasons.length ? reasons : supportingDetectors.length < 2 ? ["single_detector_support"] : [],
    });
  }

  const repetitionGroupCounts = new Map<string, number>();
  for (const section of draft) {
    if (section.repetitionGroup) {
      repetitionGroupCounts.set(section.repetitionGroup, (repetitionGroupCounts.get(section.repetitionGroup) ?? 0) + 1);
    }
  }
  const sections = draft.map((section, index) => ({
    ...section,
    id: `S${index + 1}`,
    repetitionGroup: section.repetitionGroup && repetitionGroupCounts.get(section.repetitionGroup)! >= 2
      ? section.repetitionGroup
      : null,
  }));
  const hasConsensus = detectorIds.length >= 2 &&
    sections.length > 0 && sections.every(section =>
      section.supportingDetectors.length >= 2 && section.reviewReasons.length === 0
    );
  const status = disagreement ? "DISAGREEMENT_REVIEW" :
    hasConsensus ? "CONSENSUS_CANDIDATE" : "SINGLE_MODEL_PROVISIONAL";
  return {
    schemaVersion: "1.0.0",
    durationSeconds,
    status,
    provenance: {
      source: "automated_local_detectors",
      reviewStatus: "machine_provisional",
      detectorIds: [...detectorIds].sort(),
      modelVersions: Object.fromEntries(predictions.map(item => [item.detectorId, item.modelVersion])),
      boundaryToleranceSeconds,
      note: "Detector agreement is a machine-generated candidate, never human ground truth. Validate against licensed human-annotated references before promotion.",
    },
    sections,
  };
}

export function createArrangementCheckpoint(input: Omit<ArrangementCheckpoint, "schemaVersion" | "completedStages"> & {
  completedStages?: string[];
}): ArrangementCheckpoint {
  if (!input.trackId.trim()) throw new Error("Checkpoint trackId is required.");
  if (!/^[a-f0-9]{64}$/i.test(input.audioSha256)) throw new Error("Checkpoint audioSha256 must be a 64-character SHA-256 hex digest.");
  if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) throw new Error("Checkpoint duration must be positive.");
  if (!input.pipelineVersion.trim()) throw new Error("Checkpoint pipelineVersion is required.");
  return {
    schemaVersion: "1.0.0",
    ...input,
    audioSha256: input.audioSha256.toLowerCase(),
    completedStages: [...new Set(input.completedStages ?? [])].sort(),
  };
}

export function isArrangementCheckpointReusable(
  checkpoint: ArrangementCheckpoint | null,
  expected: { audioSha256: string; pipelineVersion: string },
): boolean {
  return !!checkpoint && checkpoint.schemaVersion === "1.0.0" &&
    checkpoint.status === "completed" &&
    checkpoint.audioSha256 === expected.audioSha256.toLowerCase() &&
    checkpoint.pipelineVersion === expected.pipelineVersion;
}

export function readArrangementCheckpoint(path: string): ArrangementCheckpoint | null {
  if (!existsSync(path)) return null;
  try {
    const value = JSON.parse(readFileSync(path, "utf8")) as Partial<ArrangementCheckpoint>;
    if (value.schemaVersion !== "1.0.0" || typeof value.trackId !== "string" ||
        typeof value.audioSha256 !== "string" || !/^[a-f0-9]{64}$/i.test(value.audioSha256) ||
        !Number.isFinite(value.durationSeconds) || typeof value.pipelineVersion !== "string" ||
        !["pending", "running", "completed", "needs_review", "failed"].includes(value.status ?? "") ||
        !Array.isArray(value.completedStages) || !value.completedStages.every(stage => typeof stage === "string")) {
      return null;
    }
    return value as ArrangementCheckpoint;
  } catch {
    return null;
  }
}

export function writeArrangementCheckpoint(path: string, checkpoint: ArrangementCheckpoint): void {
  const directory = dirname(path);
  mkdirSync(directory, { recursive: true });
  const temporaryPath = `${path}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, `${JSON.stringify(checkpoint, null, 2)}\n`, { encoding: "utf8", flag: "w" });
  renameSync(temporaryPath, path);
}
