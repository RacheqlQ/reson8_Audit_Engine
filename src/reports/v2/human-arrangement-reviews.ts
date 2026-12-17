/**
 * Explicit human-listening corrections for individual audit records.
 * These are editorial review records, never DSP classifications.
 */
export type HumanArrangementReview = {
  auditId?: string;
  expectedArtist?: string;
  expectedTitle?: string;
  expectedDurationSeconds: number;
  durationToleranceSeconds: number;
  source: "USER_REVIEW";
  status: "CONFIRMED";
  scope: "terminal_sections";
  reason: string;
  sections: Array<{ label: string; startSeconds: number; endSeconds: number }>;
};

const reviews: Record<string, HumanArrangementReview> = {
  "45cdc1e9-547f-40e4-a5da-d7a357d71523": {
    expectedArtist: "Stunixx",
    expectedTitle: "Phillo",
    expectedDurationSeconds: 192.048,
    durationToleranceSeconds: 0.75,
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "The user’s listening review identifies the closing sequence as Final Chorus followed by Outro; the signal-derived labels are not the source of this correction.",
    sections: [
      { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
      { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 }
    ]
  },
  "d2790023-0b4d-431b-a00a-3d7b484ebf33": {
    expectedArtist: "Stunixx",
    expectedTitle: "Phillo",
    expectedDurationSeconds: 192.048,
    durationToleranceSeconds: 0.75,
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "The user’s listening review identifies the closing sequence as Final Chorus followed by Outro; the signal-derived labels are not the source of this correction.",
    sections: [
      { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
      { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 }
    ]
  }
};

export function humanArrangementReviewForAudit(
  auditId: string,
  artist: string,
  title: string,
  durationSeconds: number | null,
  sourceSections: unknown[],
): HumanArrangementReview | null {
  const review = reviews[auditId];
  const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
  const hasMeasuredSectionContext = Array.isArray(sourceSections) && sourceSections.filter(value => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const section = value as Record<string, unknown>;
    const start = section.startSeconds ?? section.startSec;
    const end = section.endSeconds ?? section.endSec;
    return typeof start === "number" && Number.isFinite(start)
      && typeof end === "number" && Number.isFinite(end) && end > start;
  }).length >= 2;
  if (!review ||
      normalize(artist) !== normalize(review.expectedArtist ?? "") ||
      normalize(title) !== normalize(review.expectedTitle ?? "") ||
      durationSeconds === null ||
      Math.abs(durationSeconds - review.expectedDurationSeconds) > review.durationToleranceSeconds ||
      !hasMeasuredSectionContext) {
    return null;
  }

  // The review is independently tied to this audit ID, artist, title and
  // master duration. Validate the human-reviewed intervals themselves; do not
  // make the review depend on machine section coverage, which may abstain.
  const reviewedSectionsValid = review.sections.length > 0 && review.sections.every(section =>
    Number.isFinite(section.startSeconds) && Number.isFinite(section.endSeconds)
    && section.startSeconds >= 0 && section.endSeconds > section.startSeconds
    && section.endSeconds <= durationSeconds + review.durationToleranceSeconds
  );
  if (!reviewedSectionsValid) return null;

  return { ...review, auditId };
}
