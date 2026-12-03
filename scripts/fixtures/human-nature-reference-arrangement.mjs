/**
 * Provisional reference arrangement for Michael Jackson - "Human Nature".
 *
 * WHAT THIS IS
 *   A secondary-source transcription of the published song form, kept in the
 *   repo so arrangement work has a documented target to discuss and test
 *   against. It is NOT a human annotation of the uploaded master and NOT a
 *   validated reference agreed by independent reviewers.
 *
 * WHAT IT IS NOT
 *   - No boundary timestamps are available from the sources below. The
 *     `startSeconds`/`endSeconds` fields are deliberately null.
 *   - It must never be injected into production report labels. A chord chart
 *     is not evidence measured from a submitted master; doing so would be the
 *     hard-coded guess the acceptance criteria explicitly forbid.
 *   - It does not establish real-world arrangement accuracy. The acceptance
 *     gate for that still requires rights-cleared audio plus independent
 *     human annotations (see docs/VOCAL_ARRANGEMENT_VALIDATION.md).
 *
 * SOURCES (retrieved 2026-12-03)
 *   1. Chordog transcription "Human Nature - Michael Jackson", tabbed by Joel,
 *      cLuMsY, Bristol, 2005; section markers reproduced as an ordered list:
 *      https://chordog.com/tabs/31633
 *      Sections in order: Intro, Verse 1, Verse 2, Chorus 1, Verse 3,
 *      Chorus 2, Interlude, Verse 5, Chorus 3, Outro.
 *      NOTE: the chart labels the post-interlude verse "Verse 5" and has no
 *      "Verse 4" marker. This is preserved verbatim rather than silently
 *      corrected; it indicates the source's own numbering is inconsistent.
 *   2. Wikipedia "Human Nature (Michael Jackson song)" for album version
 *      length 4:06, genre R&B / quiet storm / soft rock, and the production
 *      facts (Quincy Jones produced; Steve Porcaro composed/arranged; John
 *      Bettis wrote the verses; performed largely by Toto members):
 *      https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)
 *
 * The two sources are independent: one is a performance transcription with
 * section markers, the other an encyclopaedia entry with duration and
 * production detail. Neither provides section timings, so no timed scoring
 * against an engine output is possible from this fixture alone.
 */

export const humanNatureReferenceArrangement = {
  fixtureId: "hn-ref-001",
  track: { artist: "Michael Jackson", title: "Human Nature", release: "Thriller", releaseDate: "1982-11-30" },
  referenceTier: "PROVISIONAL_SECONDARY_SOURCE",
  validationStatus: "NOT_VALIDATED_AGAINST_MASTER",
  boundaryTimingsAvailable: false,
  albumVersionDurationSeconds: 246, // 4:06 per Wikipedia
  durationSource: "wikipedia:Human_Nature_(Michael_Jackson_song):Length=4:06 album version",
  sources: [
    {
      id: "chordog-31633",
      url: "https://chordog.com/tabs/31633",
      retrievedAt: "2026-12-03",
      kind: "published_chord_transcription",
      reviewerCount: 1,
      contributes: "ordered section labels",
    },
    {
      id: "wikipedia-human-nature",
      url: "https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)",
      retrievedAt: "2026-12-03",
      kind: "encyclopaedia_entry",
      reviewerCount: 1,
      contributes: "album duration, genre, production facts",
    },
  ],
  // Section labels exactly as marked in the chord transcription.
  sections: [
    { index: 0, label: "Intro", startSeconds: null, endSeconds: null, instrumentLike: true },
    { index: 1, label: "Verse 1", startSeconds: null, endSeconds: null },
    { index: 2, label: "Verse 2", startSeconds: null, endSeconds: null },
    { index: 3, label: "Chorus 1", startSeconds: null, endSeconds: null },
    { index: 4, label: "Verse 3", startSeconds: null, endSeconds: null },
    { index: 5, label: "Chorus 2", startSeconds: null, endSeconds: null },
    { index: 6, label: "Interlude", startSeconds: null, endSeconds: null, instrumentLike: true },
    { index: 7, label: "Verse 5", startSeconds: null, endSeconds: null, sourceNumberingAnomaly: "no Verse 4 marker in source" },
    { index: 8, label: "Chorus 3", startSeconds: null, endSeconds: null },
    { index: 9, label: "Outro", startSeconds: null, endSeconds: null, instrumentLike: true },
  ],
  // Structural facts usable in tests without invented timings.
  structuralFacts: {
    sectionCount: 10,
    orderedLabels: ["Intro", "Verse 1", "Verse 2", "Chorus 1", "Verse 3", "Chorus 2", "Interlude", "Verse 5", "Chorus 3", "Outro"],
    repeatedFamilies: {
      verse: ["Verse 1", "Verse 2", "Verse 3", "Verse 5"],
      chorus: ["Chorus 1", "Chorus 2", "Chorus 3"],
    },
    instrumentalSections: ["Intro", "Interlude", "Outro"],
    genre: ["R&B", "quiet storm", "soft rock"],
    production: {
      producer: "Quincy Jones",
      composerArranger: "Steve Porcaro",
      verseLyricist: "John Bettis",
      performedBy: "Michael Jackson with members of Toto",
    },
  },
};
