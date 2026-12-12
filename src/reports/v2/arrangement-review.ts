export type ArrangementReviewCorrection = {
  startSeconds: number;
  endSeconds: number;
  label: string;
  expectedRole?: string;
  reason?: string;
};

type UnknownRecord = Record<string, unknown>;
const record = (value: unknown): UnknownRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const nonEmpty = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/**
 * Applies only explicit user-listening corrections to existing measured
 * section intervals. It never creates or moves a boundary and never relabels
 * a section unless its recorded interval and expected role match.
 */
export function applyHumanArrangementReview(
  values: unknown[],
  reviewValue: unknown,
  boundaryToleranceSeconds = 0.75,
): Array<UnknownRecord> {
  const review = record(reviewValue);
  if (review.status !== "CONFIRMED" || review.source !== "USER_REVIEW" || !Array.isArray(review.corrections)) {
    return values.map(value => ({ ...record(value) }));
  }

  return values.map(value => {
    const item = record(value);
    const startSeconds = item.startSeconds ?? item.startSec ?? item.start;
    const endSeconds = item.endSeconds ?? item.endSec ?? item.end;
    if (!finite(startSeconds) || !finite(endSeconds)) return { ...item };

    const corrections = review.corrections as unknown[];
    const correction = corrections
      .map((candidate: unknown) => record(candidate))
      .find((candidate: UnknownRecord) => finite(candidate.startSeconds) && finite(candidate.endSeconds) &&
        Math.abs(Number(candidate.startSeconds) - startSeconds) <= boundaryToleranceSeconds &&
        Math.abs(Number(candidate.endSeconds) - endSeconds) <= boundaryToleranceSeconds &&
        (!nonEmpty(candidate.expectedRole) ||
          nonEmpty(item.role) === nonEmpty(candidate.expectedRole) ||
          new RegExp("^" + String(candidate.expectedRole).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:\\s+\\d+)?$", "i").test(String(item.label ?? item.displayLabel ?? ""))));

    if (!correction || !nonEmpty(correction.label)) return { ...item };

    const reason = nonEmpty(correction.reason) ?? nonEmpty(review.note) ??
      "Human listening review corrected this section role; DSP did not independently establish the role.";
    return {
      ...item,
      label: String(correction.label).trim(),
      displayLabel: String(correction.label).trim(),
      role: nonEmpty(correction.role) ?? String(correction.label).trim(),
      status: "HUMAN_REVIEWED",
      ruleFired: "USER_LISTENING_REVIEW",
      reason,
      reviewSource: "USER_REVIEW",
      reviewStatus: "CONFIRMED",
      reviewNote: nonEmpty(review.note) ?? reason,
    };
  });
}
