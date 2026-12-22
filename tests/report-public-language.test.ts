import { describe, expect, it } from "vitest";
import { sanitizePublicReportLine, sanitizePublicReportLines, sanitizePublicReportText } from "../src/reports/v2/public-language.js";

describe("public report language", () => {
  it("preserves a wrapped executive release-readiness label", () => {
    expect(sanitizePublicReportLine("Release readiness:")).toBe("Release readiness:");
  });
  it("translates incomplete-generation markers into explicit evidence limitations", () => {
    expect(sanitizePublicReportLine("NOT GENERATED — no artist positioning or audience evidence was supplied."))
      .toBe("Not established from the supplied evidence: no artist positioning or audience evidence was supplied.");
    expect(sanitizePublicReportLine("Playlist discovery not run: no normalized ISRC or persisted provider outcome was available; no playlist target is asserted."))
      .toMatch(/^No playlist shortlist is available:/);
    expect(sanitizePublicReportLine("The release code is undefined and the UPC is null."))
      .toBe("The release code is not supplied and the UPC is not supplied.");
  });


  it("keeps reviewed human-vocal presence confirmed while performer attribution follows the identified song artist", () => {
    const lines = sanitizePublicReportLines([
      "Human vocals detected · review confirmed.",
      "Human-vocal identity remains unconfirmed.",
      "Human vocals are not confirmed by the signal-only model.",
      "A named singer has been verified.",
    ]);
    expect(lines).toContain("Human vocals detected · review confirmed.");
    expect(lines).toContain("Performer attribution follows the identified song artist; singer count was not assessed.");
    expect(lines).not.toContain("Human vocals are not confirmed by the signal-only model.");
    expect(lines).not.toContain("A named singer has been verified.");
  });


  it("replaces stale verification and cross-check wording with direct reader language", () => {
    expect(sanitizePublicReportLine("Rights clearance remains unverified; release identity is unverified."))
      .toBe("Rights clearance remains pending; release identity is pending.");
    expect(sanitizePublicReportLine("A cross-checked recording identifier is present and source-backed."))
      .toBe("A matched recording identifier is present and source-backed.");
  });

  it("renders the compound source-reconciliation term once, not as garbled source-source review", () => {
    // The generic reconciliation -> source review rule must not fire on the
    // "source-reconciliation" compound and produce "source-source review".
    expect(sanitizePublicReportLine("Deliverable: dated source-reconciliation record."))
      .toBe("Deliverable: dated source review record.");
    expect(sanitizePublicReportLine("Deliverable: dated source-reconciliation record."))
      .not.toContain("source-source");
  });


  it("preserves explicit evidence gaps instead of rewriting them as positive proposals", () => {
    expect(sanitizePublicReportLine(
      "Page 2 shows a source-returned genre tag (Pop); a cross-platform genre match is not established.",
    )).toBe(
      "Page 2 shows a source-returned genre tag (Pop); a cross-platform genre match is not established.",
    );
  });

  it("does not turn an absence of commercial evidence into a proposed positive claim", () => {
    expect(sanitizePublicReportLine(
      "Audience demand and commercial performance are not established by the supplied evidence; do not use them to justify spend.",
    )).toBe(
      "Audience demand and commercial performance are not supported by the supplied evidence; do not use them to justify spend.",
    );
  });

  it("removes confidence labels without changing the underlying measurement", () => {
    expect(sanitizePublicReportLine("100 BPM · Medium confidence · Uploaded-master tempo evidence"))
      .toBe("100 BPM · Measured from the uploaded recording");
  });

  it("replaces internal key-analysis terminology with a plain-language finding", () => {
    expect(sanitizePublicReportLine("Key method: fft_harmonic_chroma_ensemble · Uploaded-master harmonic evidence"))
      .toBe("");
    expect(sanitizePublicReportLine("Not yet measured: A minor (provisional harmonic candidate; alternatives: F major, D minor; no single key asserted)."))
      .toBe("Song key pending. Candidate tonal centres: A minor, F major, D minor.");
  });

  it("removes model, prompt, raw detector and signal-processing diagnostics", () => {
    const lines = sanitizePublicReportLines([
      "Assessment model provenance: gemini / model-x · prompt audit-v6",
      "Primary key raw confidence score: 0.061 (not a calibrated probability).",
      "Tuning offset: -1.57 cents; evidence windows: 5.",
      "Technical descriptors: RMS level -13.2 dBFS · Spectral centroid 1423 Hz.",
      "Primary detector candidates: 96 BPM (score 0.812).",
      "Alternate half/double-time candidate: 192 BPM.",
      "Independent low-frequency envelope estimate: 95.8 BPM.",
      "Primary tonal candidates: A minor (score 0.710).",
      "Verify the release title across music platforms."
    ]);
    expect(lines).toEqual(["Check the release title across music platforms."]);
  });

  it("replaces raw provider API exceptions and URLs with a safe public explanation", () => {
    const raw = "Spotify API returned HTTP 403 Forbidden for https://api.spotify.com/v1/search. Spotify message: user not registered.";
    expect(sanitizePublicReportLine(raw)).toBe("A music-platform search could not be completed.");
  });

  it("retains a provider HTTP status in an attempted-lookup disclosure without exposing raw diagnostics", () => {
    const raw = "MusicBrainz lookup was attempted but did not return a recording match. MusicBrainz ISRC lookup failed with HTTP 503";
    expect(sanitizePublicReportLine(raw)).toBe("MusicBrainz lookup was attempted but the request failed (HTTP 503).");
  });
  it("never prints any confidence wording in public report text", () => {
    expect(sanitizePublicReportLine("High confidence · Confidence: 0.91 · confidence-qualified key"))
      .not.toMatch(/confidence/i);
  });
  it("converts internal vocal and arrangement labels into direct reader language", () => {
    expect(sanitizePublicReportLine("MIXED-MASTER ONLY · INFERRED - PROVISIONAL: Vocal-like activity spans 78.4%; human-vocal identity remains unconfirmed."))
      .toBe("Full-mix audio estimate · Listening guide: Vocal-like activity spans 78.4%; Performer attribution follows the identified song artist; singer count was not assessed.");
    expect(sanitizePublicReportLine("INFERRED - PROVISIONAL LABELS: Normalized macro arrangement: Intro, Verse 1, Chorus 1, Outro."))
      .toBe("Listening guide: Normalized macro arrangement: Intro, Verse 1, Chorus 1, Outro.");
    expect(sanitizePublicReportLine("The section label is provisional and should be reviewed."))
      .toBe("The section label is a listening guide and requires review.");
  });

  it("preserves explicit not-determined measurements and not-analysed metadata-only findings", () => {
    const missing = "Not determined — no dedicated vocal-band energy measurement is available."; 
    const notAnalysed = "Not analysed — no uploaded master recording was supplied."; 
    expect(sanitizePublicReportLine(missing)).toBe(missing);
    expect(sanitizePublicReportLine(notAnalysed)).toBe(notAnalysed);
    expect(sanitizePublicReportLine("Release date: DETERMINED.")).toBe("Release date: established.");
  });
  it("uses precise technical English for inferred findings and standard terminology", () => {
    expect(sanitizePublicReportLine("The section label is provisional and should be reviewed."))
      .toBe("The section label is a listening guide and requires review.");
    expect(sanitizePublicReportLine("The tonal center is not confirmed."))
      .toBe("The tonal centre is not confirmed.");
    expect(sanitizePublicReportLine("The recording has 100 BPMs."))
      .toBe("The recording has a tempo of 100 BPM.");
  });

  it("keeps a confirmed tonal finding and removes a stale unconfirmed-key caveat", () => {
    expect(sanitizePublicReportLines([
      "Song key pending. The recording did not provide a consistent tonal centre.",
      "Confirmed song key: A minor."
    ])).toEqual(["Confirmed song key: A minor."]);
  });

  it("rewrites dense assessment phrases into clear technical English", () => {
    expect(sanitizePublicReportLine("The tonal centre: Provisional: F# major, which may impact downstream tonal compatibility mapping."))
      .toBe("The tonal centre is a candidate (F# major); treat downstream tonal-compatibility matching as tentative.");
    expect(sanitizePublicReportLine("Measured tempo signal: 100 BPM CANDIDATE."))
      .toBe("Tempo estimate: 100 BPM (candidate).");
    expect(sanitizePublicReportLine("Low-band energy ratio measurements demonstrate a solid foundational weight with a median of 0.63 across the analyzed duration."))
      .toBe("The measured low-band energy ratio has a median of 0.63 across the analysed duration.");
    expect(sanitizePublicReportLine("Release identity and delivery diligence remains open for: isrc, upc, label, album."))
      .toBe("Release identity and delivery checks remain open for the ISRC, UPC, label and album metadata.");
  });

  it("removes claims that directly contradict an explicit evidence limitation", () => {
    const lines = sanitizePublicReportLines([
      "No matched recording identifier is present in the supplied records.",
      "A matched recording identifier is present and source-backed.",
      "Song key not confirmed. The recording did not provide a consistent tonal centre.",
      "Confirmed song key: A minor.",
      "No uploaded master audio was supplied; master-derived measurements are unavailable.",
      "Integrated loudness measures -12.4 LUFS."
    ]);
    expect(lines).toEqual([
      "No recording identifier is present in the supplied records.",
      "Song key not confirmed. The recording did not provide a consistent tonal centre.",
      "No uploaded master audio was supplied; master-derived measurements are unavailable."
    ]);
  });


  it("rewrites internal reconciled-metadata language without overstating commercial evidence", () => {
    expect(sanitizePublicReportLine(
      'RECONCILED metadata that lists Apple Music as a provider assigning the primary genre "Pop" with confidence 1, and Tidal also supplying the same classification.',
    )).toBe(
      "Catalogue sources return Pop as a genre tag; use it as a starting point for repertoire research.",
    );
    expect(sanitizePublicReportLine(
      "Reconciled metadata confirms the recording identity and release details.",
    )).toBe(
      "Catalogue sources provide identification and release metadata for catalogue research.",
    );
  });

  it("sanitizes the exact Human Nature fixture metadata sentence without exposing confidence", () => {
    expect(sanitizePublicReportLine(
      "Reconciled metadata from tidal and apple_music confirms title, artist, album, ISRC, and primary genre Pop with confidence 1, providing a solid identity foundation.",
    )).toBe(
      "Catalogue sources return Pop as a genre tag; use it as a starting point for repertoire research.",
    );
  });

  it("removes backend exception names, failure codes, invalidation labels and stack details", () => {
    const unsafe = [
      "UNCLASSIFIED_STAGE_ERROR: report generation failed",
      "provider_unavailable after completion_truncated",
      "TypeError: Cannot read properties of undefined",
      "stackFingerprint stk-4c3d811f",
      "validationField scorecard.tempoLaneFit.rationale",
      "DATABASE_CONNECTION_FAILED",
      "INVALIDATED",
      "WORKER_LEASE_EXPIRED",
      "JOB_STALE_RETRY_EXHAUSTED",
      "PROVIDER_PROMPT_BUDGET_EXCEEDED",
      "SUPABASE_ROW_NOT_FOUND",
      "PDF dependency: pdf-lib 1.17.1",
    ];
    for (const line of unsafe) expect(sanitizePublicReportLine(line)).toBe("");
  });

  it("removes credentials, database details, and implementation dependencies from public report lines", () => {
    const unsafe = [
      "Database host: db.internal.example; schema: public.",
      "Supabase request failed: https://project.supabase.co/rest/v1/audits",
      "Authorization: Bearer abcdef0123456789abcdef0123456789",
      "GROQ_API_KEY is missing from the environment.",
      "GROQ_TPM_BUDGET=7000",
      "DATABASE_URL=postgres://internal:secret@db.internal/app",
      "AWS_SECRET_ACCESS_KEY=example-secret-value",
      "gsk_exampleCredentialValue1234567890",
      "AIzaSyDexampleCredentialValue123456789012345678",
      "AKIA1234567890ABCDEF",
      "ghp_1234567890abcdefghijklmnopqrstuv",
      "Gemini model request failed in Fastify.",
      "PostgreSQL connection string: postgres://user:password@db.example/app",
      "See package.json dependencies for the audit implementation.",
      "Internal service URL: https://reson8-audit-engine.onrender.com/health"
    ];
    for (const line of unsafe) {
      expect(sanitizePublicReportLine(line)).toBe("");
    }
  });


  it("removes unsupported Wikipedia citations and provider authorization diagnostics", () => {
    expect(sanitizePublicReportLine("General guidance: Standard industry practice is described here (https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song), retrieved 2026-12-07).")).toBe("");
    expect(sanitizePublicReportLine("Spotify playlist search unavailable: HTTP 403: the platform connection needs authorization.")).toBe("A music-platform search could not be completed.");
    expect(sanitizePublicReportLine("Apple Music playlist search unavailable: platform credentials are not configured. The platform connection needs attention.")).toBe("A music-platform search could not be completed.");
  });

  it("preserves decimal measurements while filtering diagnostic sentences", () => {
    expect(sanitizePublicReportText("Vocal-like activity spans 41.4% of the arrangement. DATABASE_CONNECTION_FAILED. Median register estimate: 174.7 Hz."))
      .toBe("Vocal-like activity spans 41.4% of the arrangement. Median register estimate: 174.7 Hz.");
  });

  it("preserves clean report sentences beside a backend diagnostic sentence", () => {
    expect(sanitizePublicReportText("The arrangement has a clear final chorus. DATABASE_CONNECTION_FAILED. Confirm the outro by listening."))
      .toBe("The arrangement has a clear final chorus. Confirm the outro by listening.");
  });

  it("removes adjacent duplicated words from public report copy", () => {
    expect(sanitizePublicReportLine("Release date and catalogue identity are pending independent source source review."))
      .toBe("Release date and catalogue identity are pending independent source review.");
  });

});
