/**
 * Explicit human-listening corrections for individual audit records.
 * These are editorial review records, never DSP classifications.
 */
export type HumanArrangementReview = {
  auditId?: string;
  source: "USER_REVIEW";
  status: "CONFIRMED";
  scope: "terminal_sections";
  reason: string;
  sections: Array<{ label: string; startSeconds: number; endSeconds: number }>;
};

const reviews: Record<string, HumanArrangementReview> = {
  "45cdc1e9-547f-40e4-a5da-d7a357d71523": {
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "The user’s listening review identifies the closing sequence as Final Chorus followed by Outro; the signal-derived labels are not the source of this correction.",
    sections: [
      { label: "Final Chorus", startSeconds: 159, endSeconds: 179 },
      { label: "Outro", startSeconds: 179, endSeconds: 192 }
    ]
  },
  "d2790023-0b4d-431b-a00a-3d7b484ebf33": {
    source: "USER_REVIEW",
    status: "CONFIRMED",
    scope: "terminal_sections",
    reason: "The user’s listening review identifies the closing sequence as Final Chorus followed by Outro; the signal-derived labels are not the source of this correction.",
    sections: [
      { label: "Final Chorus", startSeconds: 159, endSeconds: 179 },
      { label: "Outro", startSeconds: 179, endSeconds: 192 }
    ]
  }
};

export function humanArrangementReviewForAudit(auditId: string): HumanArrangementReview | null {
  const review=reviews[auditId];
  return review?{...review,auditId}:null;
}
