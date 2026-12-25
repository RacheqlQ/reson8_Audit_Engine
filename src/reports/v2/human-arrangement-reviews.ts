/**
 * Legacy, explicitly user-reviewed arrangement records.
 *
 * These are human annotations, not DSP classifications or model priors.
 * New reviews must be persisted as audit-scoped human_listening_review events;
 * this registry is retained only for the two historical Phillo audits whose
 * review was supplied before event-backed review persistence existed.
 */
export type HumanArrangementReview = {
  auditId: string;
  expectedArtist: string;
  expectedTitle: string;
  expectedDurationSeconds: number;
  durationToleranceSeconds: number;
  source: "USER_REVIEW";
  status: "CONFIRMED";
  scope: "terminal_sections";
  reason: string;
  sections: Array<{ label: string; startSeconds: number; endSeconds: number }>;
};

export const LEGACY_HUMAN_ARRANGEMENT_REVIEWS: readonly HumanArrangementReview[] = [
  {
    auditId: "45cdc1e9-547f-40e4-a5da-d7a357d71523",
    expectedArtist: "Stunixx",
    expectedTitle: "Phillo",
    expectedDurationSeconds: 192.048,
    durationToleranceSeconds: 0.75,
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "The user's listening review identifies the closing sequence as Final Chorus followed by Outro; the signal-derived labels are not the source of this correction.",
    sections: [
      { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
      { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 }
    ]
  },
  {
    auditId: "d2790023-0b4d-431b-a00a-3d7b484ebf33",
    expectedArtist: "Stunixx",
    expectedTitle: "Phillo",
    expectedDurationSeconds: 192.037,
    durationToleranceSeconds: 0.75,
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "The user's listening review identifies the closing sequence as Final Chorus followed by Outro; the signal-derived labels are not the source of this correction.",
    sections: [
      { label: "Final Chorus", startSeconds: 159.289, endSeconds: 179.397 },
      { label: "Outro", startSeconds: 179.397, endSeconds: 192.037 }
    ]
  }
];

export function legacyHumanArrangementReviewForAudit(
  auditId: string,
  artist: string,
  title: string,
  durationSeconds: number | null,
): HumanArrangementReview | null {
  const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
  const review = LEGACY_HUMAN_ARRANGEMENT_REVIEWS.find(item =>
    item.auditId === auditId &&
    normalize(artist) === normalize(item.expectedArtist) &&
    normalize(title) === normalize(item.expectedTitle) &&
    durationSeconds !== null &&
    Math.abs(durationSeconds - item.expectedDurationSeconds) <= item.durationToleranceSeconds
  );
  if (!review) return null;
  const valid = review.sections.length > 0 && review.sections.every(section =>
    Number.isFinite(section.startSeconds) && Number.isFinite(section.endSeconds) &&
    section.startSeconds >= 0 && section.endSeconds > section.startSeconds &&
    durationSeconds !== null && section.endSeconds <= durationSeconds + review.durationToleranceSeconds
  );
  return valid ? { ...review, sections: review.sections.map(section => ({ ...section })) } : null;
}
