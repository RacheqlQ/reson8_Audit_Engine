/**
 * Explicit human-listening corrections for individual audit records.
 * These are editorial review records, never DSP classifications.
 */
export type HumanArrangementReview = {
  auditId?: string;
  expectedArtist?: string;
  expectedTitle?: string;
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
    expectedArtist: "Stunixx",
    expectedTitle: "Phillo",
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

export function humanArrangementReviewForAudit(auditId: string,artist:string,title:string): HumanArrangementReview | null {
  const review=reviews[auditId];
  const normalize=(value:string)=>value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g,"");
  if(!review||normalize(artist)!==normalize(review.expectedArtist??"")||normalize(title)!==normalize(review.expectedTitle??""))return null;
  return {...review,auditId};
}
