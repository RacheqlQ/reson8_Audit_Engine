import { describe, expect, it, vi } from "vitest";
import { LastFmMetricsClient } from "../src/providers/lastfm/metrics.js";

describe("Last.fm community metrics", () => {
  it("returns listeners and playcount as community metrics, not DSP streams", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      artist: {
        name: "Example Artist", mbid: "artist-mbid", url: "https://www.last.fm/music/Example",
        stats: { listeners: "1234", playcount: "5678" },
        tags: { tag: [{ name: "afrobeats" }, { name: "afro-soul" }] },
      },
    }), { status: 200 }));
    const client = new LastFmMetricsClient("key", fetcher as typeof fetch, () => new Date("2026-12-29T00:00:00Z"));
    const result = await client.artistInfo("Example Artist");
    expect(result).toMatchObject({
      provider: "lastfm", listeners: 1234, playcount: 5678,
      metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams",
      tags: ["afrobeats", "afro-soul"],
    });
    expect(result).not.toHaveProperty("spotifyStreams");
    expect(result).not.toHaveProperty("monthlyListeners");
  });

  it("does not turn malformed or negative counts into metrics", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      artist: { name: "Example Artist", stats: { listeners: "-1", playcount: "not-a-number" } },
    }), { status: 200 }));
    const result = await new LastFmMetricsClient("key", fetcher as typeof fetch).artistInfo("Example Artist");
    expect(result.listeners).toBeNull();
    expect(result.playcount).toBeNull();
  });

  it("returns track-level community metrics without relabelling them as streams", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      track: {
        name: "Example Song", mbid: "recording-mbid", url: "https://www.last.fm/music/Example/_/Example+Song",
        artist: { name: "Example Artist" }, stats: { listeners: "321", playcount: "654" },
      },
    }), { status: 200 }));
    const client = new LastFmMetricsClient("key", fetcher as typeof fetch, () => new Date("2026-12-29T00:00:00Z"));
    const result = await client.trackInfo("Example Artist", "Example Song");
    expect(result).toMatchObject({
      provider: "lastfm", title: "Example Song", artist: "Example Artist",
      listeners: 321, playcount: 654,
      metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams",
    });
  });

  it("fails when provider credentials are absent", async () => {
    await expect(new LastFmMetricsClient("").artistInfo("Example Artist"))
      .rejects.toThrow("LASTFM_API_KEY is not configured");
  });
});
