export const LISTENING_LEARNING_CATEGORIES = ["vocal", "key", "tempo", "section", "transition", "mix", "instrumentation", "rhythm", "dynamics", "stereo", "other"] as const;
export type ListeningLearningCategory = typeof LISTENING_LEARNING_CATEGORIES[number];

export interface ListeningCalibrationCategory {
  /** One category-level outcome per independently reviewed audit. */
  observations: number;
  independentAudits: number;
  confirmations: number;
  corrections: number;
  rejections: number;
  /** Conservative 95% Wilson lower bound across independent audits. */
  agreementLowerBound: number;
  eligible: boolean;
}

export interface ListeningCorrectionPattern {
  correctedLabel: string;
  independentAudits: number;
}

export interface ListeningCalibrationProfile {
  version: "listening-calibration-v3";
  consentedReviewCount: number;
  minimumObservations: number;
  categories: Record<ListeningLearningCategory, ListeningCalibrationCategory>;
  recurringCorrections: Record<ListeningLearningCategory, ListeningCorrectionPattern[]>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function wilsonLowerBound(successes: number, total: number): number {
  if (total <= 0) return 0;
  const z = 1.96;
  const p = successes / total;
  const z2 = z * z;
  const denominator = 1 + z2 / total;
  const centre = p + z2 / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  return Math.max(0, Math.min(1, (centre - margin) / denominator));
}

/** Keep only short, generic music-label text; never learn notes, URLs, IDs or timestamps. */
function normalizeCorrectionLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (label.length < 2 || label.length > 64) return null;
  if (!/^[a-z][a-z0-9 +#/'-]*$/.test(label) || /\d{4,}/.test(label)) return null;
  return label;
}

/**
 * Build calibration from explicitly opted-in, successfully regenerated reviews.
 * Each supplied review represents one distinct audit. Multiple markers on one
 * recording are reduced to one conservative category outcome. Correction labels
 * are exposed only after the same generic label recurs across five distinct audits.
 */
export function buildListeningCalibrationProfile(
  eventPayloads: unknown[],
  minimumObservations = 30,
  minimumCorrectionAudits = 5,
): ListeningCalibrationProfile {
  const counts = Object.fromEntries(LISTENING_LEARNING_CATEGORIES.map(category => [
    category, { observations: 0, independentAudits: 0, confirmations: 0, corrections: 0, rejections: 0 },
  ])) as Record<ListeningLearningCategory, {
    observations: number; independentAudits: number; confirmations: number; corrections: number; rejections: number;
  }>;
  const correctionAudits = new Map<ListeningLearningCategory, Map<string, Set<string>>>();
  let consentedReviewCount = 0;

  for (const [index, payload] of eventPayloads.entries()) {
    if (!isRecord(payload) || !isRecord(payload.review) || payload.review.contributeToEngineLearning !== true) continue;
    const decisions = payload.review.decisions;
    if (!Array.isArray(decisions)) continue;
    consentedReviewCount += 1;
    const auditId = typeof payload.auditJobId === "string" ? payload.auditJobId : "review-" + index;
    const auditVotes = new Map<ListeningLearningCategory, { confirm: number; correct: number; reject: number }>();
    for (const decision of decisions) {
      if (!isRecord(decision)) continue;
      const category = decision.category;
      const result = decision.decision;
      if (typeof category !== "string" || !LISTENING_LEARNING_CATEGORIES.includes(category as ListeningLearningCategory)) continue;
      if (result !== "confirm" && result !== "correct" && result !== "reject") continue;
      const key = category as ListeningLearningCategory;
      const votes = auditVotes.get(key) ?? { confirm: 0, correct: 0, reject: 0 };
      votes[result] += 1;
      auditVotes.set(key, votes);
      if (result === "correct") {
        const label = normalizeCorrectionLabel(decision.correctedLabel);
        if (label) {
          const byLabel = correctionAudits.get(key) ?? new Map<string, Set<string>>();
          const audits = byLabel.get(label) ?? new Set<string>();
          audits.add(auditId);
          byLabel.set(label, audits);
          correctionAudits.set(key, byLabel);
        }
      }
    }
    for (const [category, votes] of auditVotes) {
      const item = counts[category];
      item.observations += 1;
      item.independentAudits += 1;
      if (votes.confirm > votes.correct + votes.reject) item.confirmations += 1;
      else if (votes.correct >= votes.reject) item.corrections += 1;
      else item.rejections += 1;
    }
  }

  const categories = Object.fromEntries(LISTENING_LEARNING_CATEGORIES.map(category => {
    const item = counts[category];
    const agreementLowerBound = Number(wilsonLowerBound(item.confirmations, item.observations).toFixed(3));
    return [category, {
      ...item,
      agreementLowerBound,
      eligible: item.independentAudits >= minimumObservations,
    }];
  })) as Record<ListeningLearningCategory, ListeningCalibrationCategory>;

  const recurringCorrections = Object.fromEntries(LISTENING_LEARNING_CATEGORIES.map(category => {
    const patterns = [...(correctionAudits.get(category)?.entries() ?? [])]
      .filter(([, audits]) => audits.size >= minimumCorrectionAudits)
      .map(([correctedLabel, audits]) => ({ correctedLabel, independentAudits: audits.size }))
      .sort((a, b) => b.independentAudits - a.independentAudits || a.correctedLabel.localeCompare(b.correctedLabel))
      .slice(0, 8);
    return [category, patterns];
  })) as Record<ListeningLearningCategory, ListeningCorrectionPattern[]>;

  return {
    version: "listening-calibration-v3",
    consentedReviewCount,
    minimumObservations,
    categories,
    recurringCorrections,
  };
}

/** Prompt context is advisory: it cannot rewrite measured audio values or labels. */
export function formatListeningCalibrationContext(profile: ListeningCalibrationProfile): string {
  const calibrated = LISTENING_LEARNING_CATEGORIES
    .filter(category => profile.categories[category].eligible)
    .map(category => {
      const item = profile.categories[category];
      return category + ": " + item.independentAudits + " independent human-reviewed audits; conservative agreement lower bound "
        + item.agreementLowerBound.toFixed(3) + "; corrections " + item.corrections + "; rejections " + item.rejections;
    });
  const patterns = LISTENING_LEARNING_CATEGORIES.flatMap(category =>
    profile.recurringCorrections[category].map(item =>
      category + " → " + item.correctedLabel + " (" + item.independentAudits + " independent audits)",
    ),
  );
  if (!calibrated.length && !patterns.length) {
    return "HUMAN-FEEDBACK CALIBRATION: Not enough explicitly opted-in, independently reviewed and regenerated audits to calibrate any category. Do not infer accuracy from sparse feedback; keep uncertain findings provisional.";
  }
  return "HUMAN-FEEDBACK CALIBRATION (opted-in, successfully regenerated reviews only): "
    + (calibrated.length ? calibrated.join("; ") : "Category sample threshold not yet met")
    + (patterns.length ? ". RECURRING HUMAN CORRECTION PATTERNS (minimum five distinct audits): " + patterns.join("; ") : "")
    + ". Use these outcomes and recurring labels as review hypotheses only. Verify each against the current recording; never copy a label automatically or transfer it as a track-specific fact. They are not track-specific probabilities, must not change measured audio values, and must not be presented as commercial evidence.";
}
