import { afterEach, describe, expect, it, vi } from "vitest";
import { LastFmClient } from "../src/providers/lastfm/client.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Last.fm metadata discovery client", () => {
  it("normalizes track identity and deliberately excludes audience metrics", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({
      results: { trackmatches: { track: [{
        name: "Example Song", artist: "Example Artist", url: "https://www.last.fm/music/Example/+tracks/Example",
        mbid: "recording-id", listeners: "12345", playcount: "98765",
      }] } },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const client = new LastFmClient("test-key", fetcher as typeof fetch, () => new Date("2026-12-29T00:00:00.000Z"));

    const result = await client.searchTracks("Example Song");

    expect(result).toEqual([{
      provider: "lastfm", title: "Example Song", artist: "Example Artist",
      url: "https://www.last.fm/music/Example/+tracks/Example", mbid: "recording-id",
      retrievedAt: "2026-12-29T00:00:00.000Z",
    }]);
    const requested = new URL(String(fetcher.mock.calls[0][0]));
    expect(requested.searchParams.get("method")).toBe("track.search");
    expect(requested.searchParams.get("api_key")).toBe("test-key");
    expect(result[0]).not.toHaveProperty("listeners");
    expect(result[0]).not.toHaveProperty("playcount");
  });

  it("normalizes artist search without exposing listener totals", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({
      results: { artistmatches: { artist: [{ name: "Example Artist", url: "https://www.last.fm/music/Example+Artist", mbid: "artist-id", listeners: "5000" }] } },
    }), { status: 200 }));
    const result = await new LastFmClient("test-key", fetcher as typeof fetch).searchArtists("Example Artist");
    expect(result[0]).toMatchObject({ provider: "lastfm", name: "Example Artist", mbid: "artist-id" });
    expect(result[0]).not.toHaveProperty("listeners");
  });

  it("fails closed when credentials are missing or the provider returns an error", async () => {
    await expect(new LastFmClient("").searchTracks("Example Song")).rejects.toThrow("LASTFM_API_KEY is not configured");
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({ error: 6, message: "Invalid parameters" }), { status: 200 }));
    await expect(new LastFmClient("test-key", fetcher as typeof fetch).searchTracks("Example Song")).rejects.toThrow("Last.fm API error 6");
  });

  it("rejects malformed queries and HTTP failures", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response("unavailable", { status: 503 }));
    const client = new LastFmClient("test-key", fetcher as typeof fetch);
    await expect(client.searchTracks("x")).rejects.toThrow("2–160");
    await expect(client.searchTracks("Example Song")).rejects.toThrow("HTTP 503");
  });
});
