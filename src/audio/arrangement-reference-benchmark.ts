export interface BoundaryMetric {
  toleranceSeconds: number;
  truePositives: number;
  predictedBoundaries: number;
  referenceBoundaries: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface BenchmarkResult {
  status: "BLOCKED_REFERENCE_NOT_HUMAN_APPROVED" | "BLOCKED_AUDIO_HASH_MISMATCH" | "COMPUTED";
  reason: string;
  metrics?: {
    boundary: BoundaryMetric[];
    boundaryErrorSeconds: { median: number; p90: number };
    labelAgreement: { compared: number; exact: number; role: number };
    repeatedSectionMatch: { referenceGroups: number; matchedGroups: number };
  };
}

export interface HumanReferenceCorpus {
  schema: "reson8.human-arrangement-reference-corpus";
  schema_version: "1.0.0";
  corpusType: "human_approved";
  humanReview: { status: "approved"; approvedBy: string; approvedAt: string };
  rights: { permissionStatus: "authorized" | "permission_granted" | "licensed" | "owned" | "public_domain"; internalEvaluationPermitted: boolean };
  audio: { sha256: string; durationSeconds: number };
  sections: Array<{ startSeconds: number; endSeconds: number; label: string; repeatGroup?: string | null }>;
}

export interface MachinePredictionSet {
  audio: { sha256: string; durationSeconds: number };
  sections: Array<{ startSeconds: number; endSeconds: number; label: string; repeatGroup?: string | null }>;
}

const round = (value: number) => Number(value.toFixed(4));

function canonicalRole(label: string): string {
  const normalized = label.trim().toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+\d+$/, "");
  const aliases: Record<string, string> = {
    refrain: "chorus", hook: "chorus", opening: "intro", ending: "outro",
  };
  return aliases[normalized] ?? normalized;
}

function repeatedGroupMembers(
  sections: Array<{ startSeconds: number; endSeconds: number; label: string; repeatGroup?: string | null }>,
): Map<string, string[]> {
  const groups = new Map<string, Array<{ startSeconds: number; label: string }>>();
  for (const section of sections) {
    if (!section.repeatGroup) continue;
    const members = groups.get(section.repeatGroup) ?? [];
    members.push({ startSeconds: section.startSeconds, label: canonicalRole(section.label) });
    groups.set(section.repeatGroup, members);
  }
  return new Map([...groups].map(([id, members]) => [
    id,
    members.sort((a, b) => a.startSeconds - b.startSeconds).map(member => member.label),
  ]));
}

function matchBoundaryTimes(predicted: number[], reference: number[], toleranceSeconds: number): number[] {
  // Sorted two-pointer matching maximizes one-to-one matches for interval
  // tolerance on a timeline. It avoids greedy nearest-neighbour undercounts.
  const left = [...predicted].sort((a, b) => a - b);
  const right = [...reference].sort((a, b) => a - b);
  const errors: number[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const delta = right[j]! - left[i]!;
    if (Math.abs(delta) <= toleranceSeconds) {
      errors.push(Math.abs(delta));
      i += 1;
      j += 1;
    } else if (delta < -toleranceSeconds) {
      j += 1;
    } else {
      i += 1;
    }
  }
  return errors;
}

function boundaryMetric(predicted: number[], reference: number[], toleranceSeconds: number): BoundaryMetric {
  const truePositives = matchBoundaryTimes(predicted, reference, toleranceSeconds).length;
  const precision = predicted.length ? truePositives / predicted.length : 0;
  const recall = reference.length ? truePositives / reference.length : 0;
  return {
    toleranceSeconds,
    truePositives,
    predictedBoundaries: predicted.length,
    referenceBoundaries: reference.length,
    precision: round(precision),
    recall: round(recall),
    f1: round(precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0),
  };
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.round((sorted.length - 1) * p))]!;
}

export function benchmarkArrangementReferences(
  predictions: MachinePredictionSet,
  references: HumanReferenceCorpus,
  tolerancesSeconds: number[] = [2, 5],
): BenchmarkResult {
  const allowed = new Set(["authorized", "permission_granted", "licensed", "owned", "public_domain"]);
  if (references.schema !== "reson8.human-arrangement-reference-corpus" ||
      references.schema_version !== "1.0.0" ||
      references.corpusType !== "human_approved" ||
      references.humanReview?.status !== "approved" ||
      !references.humanReview.approvedBy ||
      !allowed.has(references.rights?.permissionStatus) ||
      references.rights?.internalEvaluationPermitted !== true) {
    return {
      status: "BLOCKED_REFERENCE_NOT_HUMAN_APPROVED",
      reason: "Reference corpus must be human_approved, attributed, rights-cleared for internal_evaluation and schema v1.0.0.",
    };
  }
  if (predictions.audio.sha256.toLowerCase() !== references.audio.sha256.toLowerCase()) {
    return {
      status: "BLOCKED_AUDIO_HASH_MISMATCH",
      reason: "Prediction audio SHA-256 does not match the human reference corpus.",
    };
  }
  // Section starts/ends describe the same shared edge twice for contiguous
  // sections. Deduplicate them so counts and precision/recall are boundary-based.
  const predictedBoundaries = Array.from(new Set(
    predictions.sections.flatMap(section => [section.startSeconds, section.endSeconds])
      .filter(time => time > 0 && time < references.audio.durationSeconds),
  )).sort((a, b) => a - b);
  const referenceBoundaries = Array.from(new Set(
    references.sections.flatMap(section => [section.startSeconds, section.endSeconds])
      .filter(time => time > 0 && time < references.audio.durationSeconds),
  )).sort((a, b) => a - b);
  const errors = matchBoundaryTimes(
    predictedBoundaries,
    referenceBoundaries,
    Math.max(0, ...tolerancesSeconds),
  );
  let compared = 0;
  let exact = 0;
  let role = 0;
  for (const reference of references.sections) {
    const midpoint = (reference.startSeconds + reference.endSeconds) / 2;
    const match = predictions.sections.find(section =>
      midpoint >= section.startSeconds && midpoint < section.endSeconds);
    if (!match) continue;
    compared += 1;
    if (match.label === reference.label) exact += 1;
    if (canonicalRole(match.label) === canonicalRole(reference.label)) role += 1;
  }
  // Annotation group IDs are local. Compare ordered role patterns instead.
  const referenceGroups = repeatedGroupMembers(references.sections);
  const predictedGroups = repeatedGroupMembers(predictions.sections);
  const unmatchedPredicted = [...predictedGroups.values()];
  let matchedGroups = 0;
  for (const referenceMembers of referenceGroups.values()) {
    const matchIndex = unmatchedPredicted.findIndex(predictedMembers =>
      predictedMembers.length === referenceMembers.length &&
      predictedMembers.every((member, index) => member === referenceMembers[index]));
    if (matchIndex < 0) continue;
    matchedGroups += 1;
    unmatchedPredicted.splice(matchIndex, 1);
  }
  return {
    status: "COMPUTED",
    reason: "Computed against the cited human-approved reference corpus only.",
    metrics: {
      boundary: tolerancesSeconds.map(tolerance => boundaryMetric(predictedBoundaries, referenceBoundaries, tolerance)),
      boundaryErrorSeconds: { median: round(percentile(errors, 0.5)), p90: round(percentile(errors, 0.9)) },
      labelAgreement: { compared, exact, role },
      repeatedSectionMatch: { referenceGroups: referenceGroups.size, matchedGroups },
    },
  };
}
