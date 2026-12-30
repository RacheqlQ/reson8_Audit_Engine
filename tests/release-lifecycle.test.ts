import { describe, expect, it } from "vitest";
import { resolveMarketingLifecycle } from "../src/strategy/release-lifecycle.js";

describe("shared marketing lifecycle resolver", () => {
  it("selects PRE_RELEASE for a master-only intake even when catalogue metadata exists", () => {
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

  it("keeps a master-only lifecycle pre-release even when the release date is independently reconciled", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2025-08-24",
        releaseDateSource: "Apple Music",
        fieldProvenance: { releaseDate: "Apple Music" },
        catalogSources: [
          { platform: "apple_music", catalogId: "apple-1", releaseDate: "2025-08-24", status: "recognized" },
          { platform: "tidal", catalogId: "tidal-1", releaseDate: "2025-08-24", status: "recognized" },
        ],
        reconciliation: { reconciledFields: ["releaseDate"] },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.releaseDateDetermined).toBe(true);
    expect(result.nextGate).toMatch(/historical release date is source-reconciled, but the recording is not linked to a verified catalogue identity/i);
  });


  it("selects POST_RELEASE for a master-only intake when a historical date and exact source-linked catalogue identity are reconciled", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2025-08-24",
        catalogSources: [{
          platform: "apple_music",
          catalogId: "apple-track-1",
          artist: "Example Artist",
          title: "Released Track",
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

  it("requires independent release-date agreement even when DSP availability dates differ by one day", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2025-08-24",
        fieldProvenance: { releaseDate: "apple_music" },
        catalogSources: [
          { platform: "apple_music", catalogId: "apple-1", status: "recognized", releaseDate: "2025-08-24" },
          { platform: "tidal", catalogId: "tidal-1", status: "recognized", releaseDate: "2025-08-24" },
        ],
        catalogMetadata: { releaseDate: "2025-08-24T12:00:00Z" },
        reconciliation: {
          reconciledFields: ["releaseDate"],
          releaseContextDifferences: [{ field: "releaseDate", values: ["2025-08-24", "2025-08-25"] }],
        },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.releaseDateDetermined).toBe(true);
  });

  it("treats a source-linked catalogue record for reconciled artist and title as post-release without calling it a supplied DSP link", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        reconciliation: {
          identity: { artist: "Example Artist", title: "Released Track" },
          reconciledFields: ["artist", "title"],
        },
        catalogSources: [{
          platform: "apple_music",
          catalogId: "1834560222",
          canonicalUrl: "https://music.apple.com/us/album/released-track/1834560222?i=1834560222",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("POST_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
    expect(result.identityConfidence).toBe("UNVERIFIED");
    expect(result.nextGate).toMatch(/source-linked catalogue record/i);
  });

  it("uses matching provider field provenance and a linked track record for master-only lifecycle", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        artist: "Stunixx",
        title: "Phillo",
        catalogPlatform: "apple_music",
        catalogId: "1834560222",
        catalogMetadata: {
          artistName: "Stunixx",
          trackName: "Phillo",
          releaseDate: "2025-08-24",
          trackId: 1834560222,
        },
        fieldProvenance: {},
        reconciliation: {
          fieldProvenance: { artist: "apple_music", title: "apple_music" },
        },
        catalogSources: [{
          platform: "apple_music",
          catalogId: "1834560222",
          canonicalUrl: "https://music.apple.com/ng/album/phillo/1834560217?i=1834560222",
          status: "recognized",
        }],
      },
      executionMode: "master",
      generatedAt: "2026-12-30T00:00:00.000Z",
    });
    expect(result).toMatchObject({
      lifecycle: "POST_RELEASE",
      dspLinkSupplied: false,
      identityConfidence: "UNVERIFIED",
      releaseDateDetermined: true,
    });
  });

  it("rejects an album-only catalogue page without a track identity", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        reconciliation: {
          identity: { artist: "Example Artist", title: "Released Track" },
          reconciledFields: ["artist", "title"],
        },
        catalogSources: [{
          platform: "apple_music",
          catalogId: "1834560222",
          canonicalUrl: "https://music.apple.com/us/album/collection/1834560217",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
  });

  it("does not collapse distinct non-Latin recording identities during catalogue matching", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        reconciliation: {
          identity: { artist: "東京アーティスト", title: "夜の歌" },
          reconciledFields: ["artist", "title"],
        },
        catalogSources: [{
          platform: "apple_music",
          catalogId: "non-latin-track",
          artist: "東京アーティスト",
          title: "朝の歌",
          canonicalUrl: "https://music.apple.com/jp/song/non-latin-track/123456",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
  });

  it("rejects a source-linked catalogue record whose artist or title differs from the reconciled identity", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        reconciliation: {
          identity: { artist: "Example Artist", title: "Released Track" },
          reconciledFields: ["artist", "title"],
        },
        catalogSources: [{
          platform: "apple_music",
          catalogId: "apple-other-track",
          artist: "Different Artist",
          title: "Different Track",
          canonicalUrl: "https://music.apple.com/us/song/different-track/123456",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
  });

  it("requires reconciled artist and title fields before a catalogue record changes lifecycle", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        reconciliation: {
          identity: { artist: "Example Artist", title: "Unreleased Track" },
          reconciledFields: ["artist"],
        },
        catalogSources: [{
          platform: "apple_music",
          catalogId: "1834560222",
          canonicalUrl: "https://music.apple.com/us/album/unreleased-track/1834560222",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
  });

  it("does not infer catalogue presence from a generic search source or a mismatched provider domain", () => {
    const genericSearch = resolveMarketingLifecycle({
      evidence: {
        reconciliation: { identity: { artist: "Example Artist", title: "Unreleased Track" } },
        catalogSources: [{
          platform: "search",
          catalogId: "123",
          canonicalUrl: "https://example.com/track/123",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    const mismatchedProvider = resolveMarketingLifecycle({
      evidence: {
        reconciliation: { identity: { artist: "Example Artist", title: "Unreleased Track" } },
        catalogSources: [{
          platform: "spotify",
          catalogId: "123",
          canonicalUrl: "https://example.com/track/123",
          status: "recognized",
        }],
      },
      executionMode: "master",
    });
    expect(genericSearch.lifecycle).toBe("PRE_RELEASE");
    expect(mismatchedProvider.lifecycle).toBe("PRE_RELEASE");
  });

  it("rejects impossible calendar dates even when source-attributed and marked reconciled", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2025-02-30",
        releaseDateSource: "Apple Music",
        reconciliation: { reconciledFields: ["releaseDate"] },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.dspLinkSupplied).toBe(false);
  });

  it("accepts a valid leap-day release date when source-attributed and reconciled", () => {
    const result = resolveMarketingLifecycle({
      evidence: {
        releaseDate: "2024-02-29",
        releaseDateSource: "Apple Music",
        catalogSources: [
          { platform: "apple_music", catalogId: "apple-leap", releaseDate: "2024-02-29", status: "recognized" },
          { platform: "tidal", catalogId: "tidal-leap", releaseDate: "2024-02-29", status: "recognized" },
        ],
        reconciliation: { reconciledFields: ["releaseDate"] },
      },
      generatedAt: "2026-12-15T05:00:00.000Z",
      executionMode: "master",
    });
    expect(result.lifecycle).toBe("PRE_RELEASE");
    expect(result.releaseDateDetermined).toBe(true);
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
