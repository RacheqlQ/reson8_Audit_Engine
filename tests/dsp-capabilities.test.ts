import { describe, expect, it } from "vitest";
import { DSP_CAPABILITY_REGISTRY, getDspCapability, getDspEvidenceGaps } from "../src/providers/dsp/capabilities.js";
import { collectCatalogMetadata } from "../src/providers/dsp/catalog.js";

describe("DSP evidence capability registry", () => {
  it("defines an explicit capability record for every recognised DSP", () => {
    const platforms = [
      "spotify", "apple_music", "youtube_music", "deezer", "tidal", "audiomack",
      "soundcloud", "amazon_music", "boomplay", "anghami", "pandora", "qobuz",
      "napster", "joox", "netease", "qq_music", "kugou", "kuwo", "gaana",
      "jiosaavn", "wynk", "mixcloud", "vk_music", "yandex_music", "bandcamp",
      "shazam", "musicbrainz", "unknown",
    ];
    expect(Object.keys(DSP_CAPABILITY_REGISTRY).sort()).toEqual([...platforms].sort());
  });

  it("attaches the evidence coverage record to recognised but unintegrated DSP links", async () => {
    const metadata = await collectCatalogMetadata("https://www.boomplay.com/song/12345");
    expect(metadata.capabilities?.catalogue).toBe("link_recognition_only");
    expect(metadata.capabilities?.streamCounts).toBe("pending_authorized_capture");
    expect(metadata.raw.catalogLookup).toMatchObject({ status: "recognized_link_adapter_pending" });
  });

  it("does not confuse Spotify catalogue access with private stream analytics", () => {
    const spotify = getDspCapability("spotify");
    expect(spotify.catalogue).toBe("direct_catalogue_adapter");
    expect(spotify.streamCounts).toBe("artist_authorized_export");
    expect(spotify.audienceGeography).toBe("artist_authorized_export");
    expect(spotify.notes).toMatch(/February 2026 changelog/);
  });

  it("keeps YouTube public channel counters distinct from music stream counts", () => {
    const youtube = getDspCapability("youtube_music");
    expect(youtube.artistProfile).toBe("public_channel_indicators");
    expect(youtube.streamCounts).toBe("pending_authorized_capture");
  });

  it("keeps Mixcloud community counters distinct from DSP streams and geography", () => {
    const mixcloud = getDspCapability("mixcloud");
    expect(mixcloud.streamCounts).toBe("not_publicly_available");
    expect(mixcloud.audienceEngagement).toBe("community_metrics");
    expect(mixcloud.audienceGeography).toBe("not_publicly_available");
  });

  it("identifies the evidence still missing for link-only platforms", () => {
    expect(getDspEvidenceGaps("boomplay")).toContain("catalogue");
    expect(getDspEvidenceGaps("boomplay")).toContain("streamCounts");
    expect(getDspEvidenceGaps("musicbrainz")).not.toContain("credits");
  });

  it("does not describe Bandcamp sales reports as streaming counts", () => {
    const bandcamp = getDspCapability("bandcamp");
    expect(bandcamp.revenue).toBe("artist_authorized_export");
    expect(bandcamp.streamCounts).toBe("not_publicly_available");
    expect(bandcamp.notes).toMatch(/not streaming counts/);
  });
});
