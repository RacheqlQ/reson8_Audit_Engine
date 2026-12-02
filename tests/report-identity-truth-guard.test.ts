import { describe, expect, it } from "vitest";
import { sanitizeExecutiveSummaryIdentityClaims } from "../src/reports/v2/render.js";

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

  it("preserves neutral assessment copy when no positive identity claim is made", () => {
    const input = { evidence: { artist: "Artist", title: "Track" }, sonicDna: {} } as any;
    const summary = "The mix presents a spacious low-mid balance and a restrained rhythmic profile.";
    expect(sanitizeExecutiveSummaryIdentityClaims(summary, input)).toContain(summary);
  });
});
