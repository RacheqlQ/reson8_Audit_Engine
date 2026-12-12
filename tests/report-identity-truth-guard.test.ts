import { describe, expect, it } from "vitest";
import { buildStrengthRiskSummary, sanitizeExecutiveSummaryIdentityClaims } from "../src/reports/v2/render.js";

describe("executive summary identity truth guard", () => {
  it("does not repeat positive album or release-date claims when Page 2 identity fields are unresolved", () => {
    const input = {
      evidence: {
        artist: "Michael Jackson",
        title: "Human Nature",
        album: "Thriller",
        releaseDate: "1982-11-30",
        reconciliation: { conflicts: [{ field: "album", values: ["Thriller", "Thriller 25"] }] },
      },
      sonicDna: {},
    } as any;
    const summary = "The recording is fully identified and its core release details are reconciled across TIDAL and Apple Music, confirming a Pop classification from the Thriller album (release date 1982-11-30).";
    const result = sanitizeExecutiveSummaryIdentityClaims(summary, input);
    expect(result).not.toMatch(/fully identified|release details are reconciled|confirming.*Thriller album|release date 1982-11-30/i);
    expect(result).toMatch(/identity|reconciliation|unconfirmed|unavailable|conflict/i);
  });

  it("removes broad Apple Music and ID3 cross-source confirmation when any critical identity field remains unresolved", () => {
    const input = {
      evidence: {
        artist: "Stunixx",
        title: "Phillo",
        album: "Hole-Hearted - EP",
        releaseDate: "2025-08-24",
        sources: [
          { provider: "apple_music", evidenceClass: "RECOGNIZED" },
          { provider: "id3", evidenceClass: "RECOGNIZED" },
        ],
        reconciliation: {
          conflicts: [{ field: "album", values: ["Hole-Hearted - EP", "Hole-Hearted"] }],
        },
      },
      sonicDna: {},
    } as any;
    const summary = "The track Phillo by Stunixx was released on 2025-08-24 and is confirmed (RECONCILED) across Apple Music and ID3 metadata.";
    const result = sanitizeExecutiveSummaryIdentityClaims(summary, input);
    expect(result).not.toMatch(/confirmed\s*\(RECONCILED\)\s*across Apple Music and ID3 metadata/i);
    expect(result).toMatch(/recording identity needs a final check/i);
  });

  it("does not promote unsupported cross-source metadata claims into SWOT strengths", () => {
    const input = {
      evidence: {
        artist: "Stunixx",
        title: "Phillo",
        album: "Hole-Hearted - EP",
        releaseDate: "2025-08-24",
        sources: [
          { provider: "apple_music", evidenceClass: "RECOGNIZED" },
          { provider: "id3", evidenceClass: "RECOGNIZED" },
        ],
        reconciliation: {
          conflicts: [{ field: "album", values: ["Hole-Hearted - EP", "Hole-Hearted"] }],
        },
      },
      sonicDna: {},
      assessment: {
        strengths: ["Release date and title are matched across Apple Music and ID3 metadata."],
        risks: [],
      },
    } as any;
    const result = buildStrengthRiskSummary(input);
    expect(result.strengths.join(" ")).not.toMatch(/matched across Apple Music and ID3/i);
  });

  it("does not present a single-provider genre tag as a confirmed A&R strength", () => {
    const input = {
      evidence: {
        artist: "Stunixx",
        title: "Phillo",
        genre: "Afro Soul",
        catalogSources: [{ status: "recognized", platform: "apple_music" }],
      },
      sonicDna: {},
      assessment: {
        strengths: [
          "Genre classification as Afro Soul is confirmed with confidence 1 by Apple Music, giving a clear stylistic lane for targeted curation and playlist placement.",
        ],
        risks: [],
      },
    } as any;
    const result = buildStrengthRiskSummary(input);
    expect(result.strengths.join(" ")).not.toMatch(/genre classification.*confirmed.*Apple Music/i);
  });

  it("preserves neutral assessment copy when no positive identity claim is made", () => {
    const input = { evidence: { artist: "Artist", title: "Track" }, sonicDna: {} } as any;
    const summary = "The mix presents a spacious low-mid balance and a restrained rhythmic profile.";
    expect(sanitizeExecutiveSummaryIdentityClaims(summary, input)).toContain(summary);
  });
});
