import { describe, expect, it } from "vitest";
import { resolveMarketingLifecycle } from "../src/strategy/release-lifecycle.js";

describe("shared marketing lifecycle resolver", () => {
  it("selects PRE_RELEASE for a master-only intake when catalogue metadata is not identity-linked", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        sourceCombination: "master_only",
        catalogSources: [{ platform: "Spotify", status: "recognized" }],
        releaseDate: "2026-10-01",
      },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.identityConfidence).toBe("NOT_APPLICABLE");
  });

  it("selects POST_RELEASE for a master-only intake when a historical date and exact source-linked catalogue identity are reconciled", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2025-08-24",
        catalogSources: [{
          platform: "apple_music",
          catalogId: "apple-track-1",
          canonicalUrl: "https://music.apple.com/us/song/released-track/123456",
          releaseDate: "2025-08-24",
          status: "recognized",
        }],
        reconciliation: {
          identity: { artist: "Example Artist", title: "Released Track" },
          reconciledFields: ["artist", "title", "releaseDate"],
        },
      },
      generatedAt: "2026-12-30T00:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("POST_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.identityConfidence).toBe("UNVERIFIED");
    expect(result.releaseDateDetermined).toBe(true);
    expect(result.nextGate).toMatch(/historical release date and source-linked catalogue identity/i);
  });

  it("does not determine a release date from one recognized catalogue alone", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2025-08-24",
        fieldProvenance: { releaseDate: "apple_music" },
        catalogSources: [{ platform: "apple_music", status: "recognized", catalogId: "1834560222" }],
        catalogMetadata: { releaseDate: "2025-08-24T12:00:00Z" },
        reconciliation: { conflicts: [{ field: "album", values: ["EP", "album"] }] },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.releaseDateDetermined).toBe(false);
  });

  it("does not infer a released lifecycle from an unverified historical date", () => {
    const result = resolveMarketingLifecycle({
      evidence: { releaseDate: "2025-08-24" },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
  });

  it("does not infer a released lifecycle from conflicting source-attributed release dates", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "1982-11-30",
        fieldProvenance: { releaseDate: "tidal" },
        metadataSources: [
          { provider: "tidal", releaseDate: "1982-11-30" },
          { provider: "apple_music", releaseDate: "1982-11-29" },
        ],
        reconciliation: {
          reconciledFields: ["artist", "title"],
          releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
        },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.releaseDateDetermined).toBe(false);
  });

  it("keeps a reconciled future release date in PRE_RELEASE", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2027-01-20",
        releaseDateSource: "Distributor",
        catalogSources: [
          { platform: "apple_music", catalogId: "apple-future", releaseDate: "2027-01-20", status: "recognized" },
          { platform: "tidal", catalogId: "tidal-future", releaseDate: "2027-01-20", status: "recognized" },
        ],
        reconciliation: { reconciledFields: ["releaseDate"] },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.releaseDateDetermined).toBe(true);
  });

  it("selects POST_RELEASE from an explicit DSP URL even when identity is unresolved", () => {
    const result = resolveMarketingLifecycle({
      evidence: { dspLink: "https://open.spotify.com/track/example", catalogSources: [] },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("POST_RELEASE");
    expect(result.identityConfidence).toBe("UNVERIFIED");
  });

  it("uses trusted intake provenance when the submitted DSP URL is absent from report evidence", () => {
    const result = resolveMarketingLifecycle({
      evidence: { sourceCombination: "master_and_dsp" },
    });
    expect(result.lifecycle).toBe("POST_RELEASE");
    expect(result.dspLinkSupplied).toBe(true);
    expect(result.identityConfidence).toBe("UNVERIFIED");
  });

  it("marks identity MATCHED only when ISRC and recording identity are reconciled to a source-linked catalogue record", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        sourceCombination: "master_and_dsp",
        isrc: "USAAA2600001",
        reconciliation: {
          identity: { artist: "Example Artist", title: "Released Track" },
          reconciledFields: ["artist", "title", "isrc"],
        },
        catalogSources: [{
          platform: "Spotify", status: "matched", catalogId: "example-track",
          canonicalUrl: "https://open.spotify.com/track/example-track",
        }],
      },
    });
    expect(result.lifecycle).toBe("POST_RELEASE");
    expect(result.identityConfidence).toBe("MATCHED");
    expect(result.matchedProviders).toEqual(["Spotify"]);
  });

  it("does not treat catalogue recognition without ISRC reconciliation as a matched identity", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        sourceCombination: "master_and_dsp",
        isrc: "USAAA2600001",
        reconciliation: { reconciledFields: [] },
        catalogSources: [{ platform: "Spotify", status: "recognized" }],
      },
    });
    expect(result.identityConfidence).toBe("UNVERIFIED");
  });

  it("treats combined and DSP-only execution modes as supplied DSP context", () => {
    for (const executionMode of ["combined", "dsp_link"] as const) {
      expect(resolveMarketingLifecycle({ evidence: {}, executionMode }).lifecycle).toBe("POST_RELEASE");
    }
  });
});
