import { describe, expect, it } from "vitest";
import { sanitizePublicReportLine, sanitizePublicReportLines } from "../src/reports/v2/public-language.js";

describe("public report language", () => {
  it("replaces stale unverified wording with a clear confirmation state", () => {
    expect(sanitizePublicReportLine("Rights clearance remains unverified; release identity is unverified."))
      .toBe("Rights clearance remains not confirmed; release identity is not confirmed.");
  });


  it("removes confidence labels without changing the underlying measurement", () => {
    expect(sanitizePublicReportLine("100 BPM · Medium confidence · Uploaded-master tempo evidence"))
      .toBe("100 BPM · Measured from the uploaded recording");
  });

  it("replaces internal key-analysis terminology with a plain-language finding", () => {
    expect(sanitizePublicReportLine("Key method: fft_harmonic_chroma_ensemble · Uploaded-master harmonic evidence"))
      .toBe("");
    expect(sanitizePublicReportLine("Not yet measured: A minor (provisional harmonic candidate; alternatives: F major, D minor; no single key asserted)."))
      .toBe("Song key not confirmed. Possible tonal centres: A minor, F major, D minor.");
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
    expect(lines).toEqual(["Verify the release title across music platforms."]);
  });

  it("replaces raw provider API exceptions and URLs with a safe public explanation", () => {
    const raw = "Spotify API returned HTTP 403 Forbidden for https://api.spotify.com/v1/search. Spotify message: user not registered.";
    expect(sanitizePublicReportLine(raw)).toBe("A music-platform search could not be completed.");
  });

  it("never prints any confidence wording in public report text", () => {
    expect(sanitizePublicReportLine("High confidence · Confidence: 0.91 · confidence-qualified key"))
      .not.toMatch(/confidence/i);
  });
  it("preserves mandatory inferred-provisional provenance labels while normalizing ordinary prose", () => {
    expect(sanitizePublicReportLine("MIXED-MASTER ONLY · INFERRED - PROVISIONAL: Vocal-like activity spans 78.4%; human-vocal identity remains unconfirmed."))
      .toBe("MIXED-MASTER ONLY · INFERRED - PROVISIONAL: Vocal-like activity spans 78.4%; human-vocal identity remains unconfirmed.");
    expect(sanitizePublicReportLine("INFERRED - PROVISIONAL LABELS: Normalized macro arrangement: Intro, Verse 1, Chorus 1, Outro."))
      .toBe("INFERRED - PROVISIONAL LABELS: Normalized macro arrangement: Intro, Verse 1, Chorus 1, Outro.");
    expect(sanitizePublicReportLine("The section label is provisional and should be reviewed."))
      .toBe("The section label is inferred and requires review.");
  });

  it("uses precise technical English for inferred findings and standard terminology", () => {
    expect(sanitizePublicReportLine("The section label is provisional and should be reviewed."))
      .toBe("The section label is inferred and requires review.");
    expect(sanitizePublicReportLine("The tonal center is not confirmed."))
      .toBe("The tonal centre is not confirmed.");
    expect(sanitizePublicReportLine("The recording has 100 BPMs."))
      .toBe("The recording has a tempo of 100 BPM.");
  });

  it("keeps a confirmed tonal finding and removes a stale unconfirmed-key caveat", () => {
    expect(sanitizePublicReportLines([
      "Song key not confirmed. The recording did not provide a consistent tonal centre.",
      "Confirmed song key: A minor."
    ])).toEqual(["Confirmed song key: A minor."]);
  });

  it("rewrites dense assessment phrases into clear technical English", () => {
    expect(sanitizePublicReportLine("The tonal centre: Provisional: F# major, which may impact downstream tonal compatibility mapping."))
      .toBe("The tonal centre is provisional (F# major); downstream tonal-compatibility matching should be treated as tentative.");
    expect(sanitizePublicReportLine("Measured tempo signal: 100 BPM CANDIDATE."))
      .toBe("Tempo estimate: 100 BPM (candidate).");
    expect(sanitizePublicReportLine("Low-band energy ratio measurements demonstrate a solid foundational weight with a median of 0.63 across the analyzed duration."))
      .toBe("The measured low-band energy ratio has a median of 0.63 across the analysed duration.");
    expect(sanitizePublicReportLine("Release identity and delivery diligence remains open for: isrc, upc, label, album."))
      .toBe("Release identity and delivery checks remain open for the ISRC, UPC, label and album metadata.");
  });

  it("removes claims that directly contradict an explicit evidence limitation", () => {
    const lines = sanitizePublicReportLines([
      "No cross-checked ISRC is present in the supplied records.",
      "A cross-checked ISRC is present and verified.",
      "Song key not confirmed. The recording did not provide a consistent tonal centre.",
      "Confirmed song key: A minor.",
      "No uploaded master audio was supplied; master-derived measurements are unavailable.",
      "Integrated loudness measures -12.4 LUFS."
    ]);
    expect(lines).toEqual([
      "No cross-checked ISRC is present in the supplied records.",
      "Song key not confirmed. The recording did not provide a consistent tonal centre.",
      "No uploaded master audio was supplied; master-derived measurements are unavailable."
    ]);
  });


  it("removes credentials, database details, and implementation dependencies from public report lines", () => {
    const unsafe = [
      "Database host: db.internal.example; schema: public.",
      "Supabase request failed: https://project.supabase.co/rest/v1/audits",
      "Authorization: Bearer abcdef0123456789abcdef0123456789",
      "GROQ_API_KEY is missing from the environment.",
      "Gemini model request failed in Fastify.",
      "PostgreSQL connection string: postgres://user:password@db.example/app",
      "See package.json dependencies for the audit implementation.",
      "Internal service URL: https://reson8-audit-engine.onrender.com/health"
    ];
    for (const line of unsafe) {
      expect(sanitizePublicReportLine(line)).toBe("");
    }
  });

});
