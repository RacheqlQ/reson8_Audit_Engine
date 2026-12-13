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
  if (!review ||
      normalize(artist) !== normalize(review.expectedArtist ?? "") ||
      normalize(title) !== normalize(review.expectedTitle ?? "") ||
      durationSeconds === null ||
      Math.abs(durationSeconds - review.expectedDurationSeconds) > review.durationToleranceSeconds) {
    return null;
  }

  // Audit IDs can be reused by derived test fixtures. Require the persisted
  // arrangement itself to cover the reviewed terminal boundary and master end.
  const validSections = sourceSections.map(value => value !== null && typeof value === "object" ? value as Record<string, unknown> : {})
    .map(section => ({
      start: Number(section.startSeconds ?? section.startSec ?? section.start),
      end: Number(section.endSeconds ?? section.endSec ?? section.end),
    }))
    .filter(section => Number.isFinite(section.start) && Number.isFinite(section.end) && section.end > section.start);
  const coversReviewedBoundary = validSections.some(section =>
    section.start <= 179.397 + 0.75 && section.end >= 179.397 - 0.75
  );
  const latestEnd = validSections.length ? Math.max(...validSections.map(section => section.end)) : null;
  // A signal-derived final section may stop at its last classified frame rather than
  // the exact master tail. The identity + duration match above is strict; allow a
  // bounded 2s source-timeline tail gap so a valid user review is not discarded.
  const sourceTailToleranceSeconds = Math.max(review.durationToleranceSeconds, 2);
  const coversMasterEnd = latestEnd !== null && Math.abs(latestEnd - durationSeconds) <= sourceTailToleranceSeconds;
  if (!coversReviewedBoundary || !coversMasterEnd) return null;

  return { ...review, auditId };
}
