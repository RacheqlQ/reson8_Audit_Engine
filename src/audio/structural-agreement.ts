/**
 * Detector-to-detector boundary agreement.
 *
 * This measures how closely two independent detectors place boundaries. It is
 * NOT an accuracy metric: neither side is assumed to be ground truth. The
 * report states this explicitly so a consumer cannot mistake agreement for
 * correctness. Accuracy requires a human-approved reference corpus and is
 * handled by arrangement-reference-benchmark.ts.
 */

export interface DetectorBoundarySet {
  detectorId: string;
  modelVersion?: string;
  durationSeconds?: number;
  boundaryTimesSeconds: number[];
}

export interface ToleranceAgreement {
  toleranceSeconds: number;
  matched: number;
  referenceCount: number;
  candidateCount: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface DetectorAgreementReport {
  schema: "reson8.detector-agreement";
  schemaVersion: "1.0.0";
  reference: { detectorId: string; modelVersion?: string; boundaryCount: number };
  candidate: { detectorId: string; modelVersion?: string; boundaryCount: number };
  tolerances: ToleranceAgreement[];
  boundaryErrorSeconds: { matched: number; mean: number | null; median: number | null; p90: number | null };
  interpretation: string;
}

const round = (value: number) => Number(value.toFixed(4));

/** Drop the shared start/end edges so trivial matches cannot inflate agreement. */
export function interiorBoundaries(set: DetectorBoundarySet): number[] {
  const duration = set.durationSeconds;
  const unique = Array.from(new Set(set.boundaryTimesSeconds.map((value) => round(value)))).sort((a, b) => a - b);
  if (duration === undefined) return unique;
  return unique.filter((time) => time > 0.05 && time < duration - 0.05);
}

function matchAtTolerance(reference: number[], candidate: number[], tolerance: number) {
  // For points on a line and one shared tolerance, sorted two-pointer matching
  // maximizes the number of one-to-one pairs. Greedy nearest-neighbour matching
  // can consume a candidate needed by a later reference boundary.
  const left = [...reference].sort((a, b) => a - b);
  const right = [...candidate].sort((a, b) => a - b);
  const errors: number[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const delta = right[j]! - left[i]!;
    if (Math.abs(delta) <= tolerance) {
      errors.push(Math.abs(delta));
      i += 1;
      j += 1;
    } else if (delta < -tolerance) {
      j += 1;
    } else {
      i += 1;
    }
  }
  return { matched: errors.length, errors };
}

function quantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)));
  return round(sorted[index]!);
}

export function compareDetectorBoundaries(
  reference: DetectorBoundarySet,
  candidate: DetectorBoundarySet,
  tolerances: number[] = [1, 2, 3, 5],
  errorToleranceSeconds = 2,
): DetectorAgreementReport {
  const referenceTimes = interiorBoundaries(reference);
  const candidateTimes = interiorBoundaries(candidate);

  const rows: ToleranceAgreement[] = tolerances.map((tolerance) => {
    const { matched } = matchAtTolerance(referenceTimes, candidateTimes, tolerance);
    const precision = candidateTimes.length ? matched / candidateTimes.length : 0;
    const recall = referenceTimes.length ? matched / referenceTimes.length : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      toleranceSeconds: tolerance,
      matched,
      referenceCount: referenceTimes.length,
      candidateCount: candidateTimes.length,
      precision: round(precision),
      recall: round(recall),
      f1: round(f1),
    };
  });

  const { errors } = matchAtTolerance(referenceTimes, candidateTimes, errorToleranceSeconds);
  const sorted = [...errors].sort((a, b) => a - b);
  const mean = sorted.length ? round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length) : null;

  return {
    schema: "reson8.detector-agreement",
    schemaVersion: "1.0.0",
    reference: {
      detectorId: reference.detectorId,
      modelVersion: reference.modelVersion,
      boundaryCount: referenceTimes.length,
    },
    candidate: {
      detectorId: candidate.detectorId,
      modelVersion: candidate.modelVersion,
      boundaryCount: candidateTimes.length,
    },
    tolerances: rows,
    boundaryErrorSeconds: {
      matched: sorted.length,
      mean,
      median: quantile(sorted, 0.5),
      p90: quantile(sorted, 0.9),
    },
    interpretation:
      "Agreement between two detectors, not accuracy. Neither detector is ground truth; " +
      "no correctness claim is implied and no human reference is involved.",
  };
}
