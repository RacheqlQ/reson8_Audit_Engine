export type EvidenceSourceType =
  | "human_review"
  | "external_record"
  | "benchmark_annotation"
  | "reson8_analysis"
  | "reson8_report"
  | "llm_output";

export interface EvidenceSource {
  type: EvidenceSourceType;
  reference: string;
}

export interface InferenceRecord {
  id: string;
  auditId: string;
  kind: string;
  value: unknown;
  confidence: number;
  source: EvidenceSource;
  evaluatorVersion: string;
  createdAt: string;
}

export interface IndependentOutcome {
  id: string;
  inferenceId: string;
  value: unknown;
  source: EvidenceSource;
  recordedAt: string;
}

export type ValidationStatus = "supported" | "contradicted" | "inconclusive";

export interface InferenceEvaluation {
  inferenceId: string;
  status: ValidationStatus;
  originalValue: unknown;
  outcomeValue: unknown | null;
  confidence: number;
  reason: string;
  evaluatorVersion: string;
  outcomeId: string | null;
}

export interface EvaluationSummary {
  total: number;
  resolved: number;
  inconclusive: number;
  supported: number;
  contradicted: number;
  coverage: number;
  accuracy: number | null;
  brierScore: number | null;
}

const INDEPENDENT_SOURCES = new Set<EvidenceSourceType>([
  "human_review",
  "external_record",
  "benchmark_annotation",
]);

const ALL_SOURCES = new Set<EvidenceSourceType>([
  ...INDEPENDENT_SOURCES,
  "reson8_analysis",
  "reson8_report",
  "llm_output",
]);

function validateSource(source: EvidenceSource): void {
  if (!source || typeof source !== "object" || !ALL_SOURCES.has(source.type)) {
    throw new Error("Unsupported evidence source provenance");
  }
  if (typeof source.reference !== "string" || source.reference.trim().length === 0) {
    throw new Error("Evidence source reference is required");
  }
}

function validateInference(inference: InferenceRecord): void {
  if (!inference || typeof inference.id !== "string" || !inference.id.trim()) {
    throw new Error("Inference id is required");
  }
  if (!inference.auditId || !inference.kind || !inference.evaluatorVersion) {
    throw new Error("Inference audit, kind, and evaluator version are required");
  }
  if (!Number.isFinite(inference.confidence) || inference.confidence < 0 || inference.confidence > 1) {
    throw new Error("Inference confidence must be between 0 and 1");
  }
  if (Number.isNaN(Date.parse(inference.createdAt))) {
    throw new Error("Inference creation timestamp must be valid");
  }
  validateSource(inference.source);
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date
      && left.getTime() === right.getTime();
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => valuesEqual(value, right[index]));
  }
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") {
    return false;
  }
  const leftPrototype = Object.getPrototypeOf(left);
  const rightPrototype = Object.getPrototypeOf(right);
  if (leftPrototype !== rightPrototype || (leftPrototype !== Object.prototype && leftPrototype !== null)) {
    return false;
  }
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key, index) => key === rightKeys[index]
      && valuesEqual((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key]));
}

/**
 * Compares an immutable inference snapshot with one independently sourced outcome.
 * This deliberately uses exact value equality: domain-specific tolerances must be
 * supplied by a separately versioned evaluator rather than silently assumed here.
 */
export function evaluateInference(
  inference: InferenceRecord,
  outcome: IndependentOutcome | null,
): InferenceEvaluation {
  validateInference(inference);

  const base = {
    inferenceId: inference.id,
    originalValue: inference.value,
    confidence: inference.confidence,
    evaluatorVersion: inference.evaluatorVersion,
  };

  if (!outcome) {
    return {
      ...base, status: "inconclusive", outcomeValue: null, outcomeId: null,
      reason: "No independent validation outcome is available",
    };
  }

  validateSource(outcome.source);
  if (outcome.inferenceId !== inference.id) {
    return {
      ...base, status: "inconclusive", outcomeValue: outcome.value, outcomeId: outcome.id,
      reason: "Validation outcome references a different inference",
    };
  }
  if (!INDEPENDENT_SOURCES.has(outcome.source.type)) {
    return {
      ...base, status: "inconclusive", outcomeValue: outcome.value, outcomeId: outcome.id,
      reason: "Outcome source is not independent of Reson8-generated analysis",
    };
  }
  if (!outcome.id || Number.isNaN(Date.parse(outcome.recordedAt))) {
    throw new Error("Validation outcome id and valid timestamp are required");
  }

  const supported = valuesEqual(inference.value, outcome.value);
  return {
    ...base,
    status: supported ? "supported" : "contradicted",
    outcomeValue: outcome.value,
    outcomeId: outcome.id,
    reason: supported
      ? "Inference agrees with independently sourced outcome"
      : "Inference disagrees with independently sourced outcome",
  };
}

export function summarizeEvaluations(
  evaluations: readonly InferenceEvaluation[],
): EvaluationSummary {
  const supported = evaluations.filter((item) => item.status === "supported").length;
  const contradicted = evaluations.filter((item) => item.status === "contradicted").length;
  const inconclusive = evaluations.length - supported - contradicted;
  const resolved = supported + contradicted;
  const brierTotal = evaluations.reduce((sum, item) => {
    if (item.status === "inconclusive") return sum;
    const observed = item.status === "supported" ? 1 : 0;
    return sum + Math.pow(item.confidence - observed, 2);
  }, 0);
  return {
    total: evaluations.length,
    resolved,
    inconclusive,
    supported,
    contradicted,
    coverage: evaluations.length === 0 ? 0 : resolved / evaluations.length,
    accuracy: resolved === 0 ? null : supported / resolved,
    brierScore: resolved === 0 ? null : brierTotal / resolved,
  };
}
