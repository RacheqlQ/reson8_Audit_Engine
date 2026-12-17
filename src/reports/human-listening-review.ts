export type HumanListeningCategory = "vocal" | "key" | "tempo" | "section" | "transition" | "mix" | "instrumentation" | "rhythm" | "dynamics" | "stereo" | "other";
export type HumanListeningDecision = "confirm" | "correct" | "reject";

export interface HumanListeningDecisionRecord {
  timeSeconds: number;
  startSeconds?: number;
  endSeconds?: number;
  category: HumanListeningCategory;
  decision: HumanListeningDecision;
  automatedLabel?: string;
  correctedLabel?: string;
  note?: string;
}

export interface HumanListeningReview {
  reviewer: "human_listener";
  overallNotes: string;
  decisions: HumanListeningDecisionRecord[];
  /** Explicit opt-in; aggregate calibration stores only category/decision counts. */
  contributeToEngineLearning: boolean;
}

const categories = new Set<HumanListeningCategory>(["vocal", "key", "tempo", "section", "transition", "mix", "instrumentation", "rhythm", "dynamics", "stereo", "other"]);
const decisions = new Set<HumanListeningDecision>(["confirm", "correct", "reject"]);
const boundedText = (value: unknown, field: string, max: number): string => {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error(`Invalid listening review ${field}`);
  const normalized = value.trim();
  if (normalized.length > max) throw new Error(`Listening review ${field} exceeds ${max} characters`);
  return normalized;
};

/** Strict allow-list projection: caller-supplied identity, keys and arbitrary fields never persist. */
export function validateHumanListeningReview(value: unknown, durationSeconds: number): HumanListeningReview {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error("A measured master duration is required for listening review");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Listening review must be an object");
  }
  const input = value as Record<string, unknown>;
  if (input.contributeToEngineLearning !== undefined && typeof input.contributeToEngineLearning !== "boolean") {
    throw new Error("Listening review learning consent must be a boolean");
  }
  if (!Array.isArray(input.decisions) || input.decisions.length < 1) {
    throw new Error("At least one timestamped listening decision is required");
  }
  if (input.decisions.length > 500) throw new Error("A listening review may contain at most 500 decisions");
  const normalized = input.decisions.map((entry, index): HumanListeningDecisionRecord => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid listening decision ${index + 1}`);
    }
    const item = entry as Record<string, unknown>;
    const timeSeconds = item.startSeconds ?? item.timeSeconds;
    const endSeconds = item.endSeconds;
    if (typeof timeSeconds !== "number" || !Number.isFinite(timeSeconds) || timeSeconds < 0 || timeSeconds > durationSeconds) {
      throw new Error(`Listening decision ${index + 1} timestamp must be within the measured master duration`);
    }
    if (endSeconds !== undefined && (typeof endSeconds !== "number" || !Number.isFinite(endSeconds) || endSeconds < timeSeconds || endSeconds > durationSeconds)) throw new Error(`Listening decision ${index + 1} range end must be after its start and within the measured master duration`);
    if (typeof item.category !== "string" || !categories.has(item.category as HumanListeningCategory)) {
      throw new Error(`Invalid listening decision ${index + 1} category`);
    }
    if (typeof item.decision !== "string" || !decisions.has(item.decision as HumanListeningDecision)) {
      throw new Error(`Invalid listening decision ${index + 1} decision`);
    }
    const automatedLabel = boundedText(item.automatedLabel, "automated label", 100);
    const correctedLabel = boundedText(item.correctedLabel, "corrected label", 100);
    const note = boundedText(item.note, "note", 500);
    if (item.decision === "correct" && !correctedLabel) {
      throw new Error(`Listening decision ${index + 1} needs a corrected label`);
    }
    return {
      timeSeconds: Math.round(timeSeconds * 100) / 100,
      ...(endSeconds !== undefined ? { startSeconds: Math.round(timeSeconds * 100) / 100, endSeconds: Math.round(endSeconds * 100) / 100 } : {}),
      category: item.category as HumanListeningCategory,
      decision: item.decision as HumanListeningDecision,
      ...(automatedLabel ? { automatedLabel } : {}),
      ...(correctedLabel ? { correctedLabel } : {}),
      ...(note ? { note } : {}),
    };
  }).sort((a, b) => a.timeSeconds - b.timeSeconds);
  return {
    reviewer: "human_listener",
    contributeToEngineLearning: input.contributeToEngineLearning === true,
    overallNotes: boundedText(input.overallNotes, "overall notes", 1500),
    decisions: normalized,
  };
}
