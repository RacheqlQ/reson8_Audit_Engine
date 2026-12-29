import { describe, expect, it, vi } from "vitest";
import { ChartmetricClient } from "../src/providers/chartmetric/client.js";

describe("Chartmetric API adapter", () => {
  it("exchanges and reuses a token, searches artist candidates, and reads platform stats", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/token") {
        return new Response(JSON.stringify({ token: "access-token", expires_in: 3600 }), { status: 200 });
      }
      if (url.pathname === "/api/search") {
        expect(url.searchParams.get("type")).toBe("artists");
        return new Response(JSON.stringify({ obj: { artists: [
          { id: 123, name: "Example Artist", isni: "0000000123456789", sp_followers: 500, sp_monthly_listeners: 2500, cm_artist_score: 71.2 },
          { id: "bad", name: "Invalid" },
        ] } }), { status: 200 });
      }
      if (url.pathname === "/api/artist/123") {
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer access-token");
        return new Response(JSON.stringify({ obj: {
          id: 123, name: "Example Artist", code2: "NG", cm_artist_rank: 900, cm_artist_score: 71.2,
          cm_statistics: { spotify: { followers: 500 }, boomplay: { followers: 50 } },
        } }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
    let now = 1_800_000_000_000;
    const client = new ChartmetricClient("refresh-token", fetcher as typeof fetch, () => now);
    const candidates = await client.searchArtists("Example Artist");
    expect(candidates).toEqual([expect.objectContaining({
      id: 123, name: "Example Artist", spotifyFollowers: 500, spotifyMonthlyListeners: 2500,
    })]);
    const profile = await client.artistProfile(123);
    const artistRequest = fetcher.mock.calls.find(call => new URL(String(call[0])).pathname === "/api/artist/123");
    expect(new Headers(artistRequest?.[1]?.headers).get("x-accept-partial-data")).toBe("true");
    expect(profile).toMatchObject({
      provider: "chartmetric", id: 123, name: "Example Artist", countryCode: "NG",
      chartmetricRank: 900, platformStatistics: { spotify: { followers: 500 }, boomplay: { followers: 50 } },
    });
    expect(fetcher.mock.calls.filter(call => new URL(String(call[0])).pathname === "/api/token")).toHaveLength(1);
    expect(profile?.metricMeaning).toContain("not_direct_dsp_credentials");
    now += 3_700_000;
    await client.searchArtists("Example Artist");
    expect(fetcher.mock.calls.filter(call => new URL(String(call[0])).pathname === "/api/token")).toHaveLength(2);
  });

  it("rejects missing credentials and malformed identities", async () => {
    const client = new ChartmetricClient("");
    await expect(client.searchArtists("Artist")).rejects.toThrow("CHARTMETRIC_REFRESH_TOKEN is not configured");
    await expect(new ChartmetricClient("token").artistProfile(1)).rejects.toThrow("valid Chartmetric artist ID");
    await expect(new ChartmetricClient("token").searchArtists(" ")).rejects.toThrow("requires 1–100 characters");
  });
});

describe("Chartmetric platform, audience and playlist endpoints", () => {
  it("preserves fan-metric time series, estimated territory flags and playlist source records", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/token") return new Response(JSON.stringify({ token: "token", expires_in: 3600 }), { status: 200 });
      if (url.pathname.endsWith("/stat/spotify")) {
        expect(url.searchParams.get("field")).toBe("listeners");
        return new Response(JSON.stringify({ obj: { listeners: [{ value: 1200, timestp: "2026-12-01T00:00:00Z", interpolated: false }] } }), { status: 200 });
      }
      if (url.pathname.endsWith("/where-people-listen")) {
        expect(url.searchParams.get("includeEstimates")).toBe("false");
        return new Response(JSON.stringify({ obj: { countries: { Nigeria: [{ listeners: 500, code2: "NG", is_estimate: false }] } } }), { status: 200 });
      }
      if (url.pathname.endsWith("/spotify/current/playlists")) {
        expect(url.searchParams.get("editorial")).toBe("false");
        return new Response(JSON.stringify({ obj: [{ playlist: { name: "Afrobeats Rising", followers: 1000, editorial: false } }] }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
    const client = new ChartmetricClient("refresh-token", fetcher as typeof fetch, () => 1_800_000_000_000);
    const fan = await client.artistFanMetrics(123, "spotify", { field: "listeners", latest: true });
    const territory = await client.artistWherePeopleListen(123, { latest: true });
    const playlists = await client.artistPlaylists(123, "spotify", "current", { limit: 10 });
    expect(fan.data).toMatchObject({ listeners: [{ value: 1200, interpolated: false }] });
    expect(territory).toMatchObject({ estimatesIncluded: false, data: { countries: { Nigeria: [{ code2: "NG", is_estimate: false }] } } });
    expect(playlists.data).toMatchObject([{ playlist: { name: "Afrobeats Rising", editorial: false } }]);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("retrieves Chartmetric artist catalogue, identity URLs, related artists and career resources with provenance", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/token") return new Response(JSON.stringify({ token: "token", expires_in: 3600 }), { status: 200 });
      if (url.pathname === "/api/artist/123/tracks") return new Response(JSON.stringify({ obj: [{ id: 900, name: "Example Track" }] }), { status: 200 });
      if (url.pathname === "/api/artist/123/urls") return new Response(JSON.stringify({ obj: [{ domain: "spotify", url: "https://open.spotify.com/artist/abc" }] }), { status: 200 });
      if (url.pathname === "/api/artist/123/cpp") return new Response(JSON.stringify({ obj: { score: 71, rank: 900 } }), { status: 200 });
      return new Response("not found", { status: 404 });
    });
    const client = new ChartmetricClient("refresh-token", fetcher as typeof fetch, () => 1_800_000_000_000);
    const tracks = await client.artistResearchResource(123, "tracks", { limit: 10 });
    const urls = await client.artistResearchResource(123, "urls");
    const cpp = await client.artistResearchResource(123, "cpp");
    expect(tracks).toMatchObject({ data: [{ id: 900, name: "Example Track" }], sourceUrl: "https://api.chartmetric.com/api/artist/123/tracks?limit=10" });
    expect(urls.data).toMatchObject([{ domain: "spotify" }]);
    expect(cpp.data).toMatchObject({ score: 71, rank: 900 });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("uses documented artist routes for charts, events, discovery and paginated catalogue", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/token") return new Response(JSON.stringify({ token: "token", expires_in: 3600 }), { status: 200 });
      return new Response(JSON.stringify({ obj: { ok: true, path: url.pathname, query: Object.fromEntries(url.searchParams) } }), { status: 200 });
    });
    const client = new ChartmetricClient("refresh-token", fetcher as typeof fetch, () => 1_800_000_000_000);
    const charts = await client.artistResearchResource(123, "charts-spotify-top-weekly", { since: "2026-01-01", until: "2026-01-31" });
    const tracks = await client.artistResearchResource(123, "tracks", { offset: 200, limit: 200 });
    const events = await client.artistResearchResource(123, "events-upcoming");
    const topTracks = await client.artistResearchResource(123, "top-tracks-tiktok", { limit: 10 });
    expect(charts.sourceUrl).toContain("/api/artist/123/spotify_top_weekly/charts?");
    expect(charts.data).toMatchObject({ ok: true, path: "/api/artist/123/spotify_top_weekly/charts" });
    expect(tracks.sourceUrl).toContain("/api/artist/123/tracks?offset=200&limit=200");
    expect(events.sourceUrl).toBe("https://api.chartmetric.com/api/artist/123/upcoming/events");
    expect(topTracks.sourceUrl).toBe("https://api.chartmetric.com/api/artist/123/top-tracks/tiktok?limit=10");
    await expect(client.artistResearchResource(123, "tracks", { limit: 201 })).rejects.toThrow("between 1 and 200");
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("rejects invalid territory and playlist request bounds before making calls", async () => {
    const fetcher = vi.fn();
    const client = new ChartmetricClient("refresh-token", fetcher as typeof fetch);
    await expect(client.artistWherePeopleListen(123, { limit: 51 })).rejects.toThrow("territory limit");
    await expect(client.artistPlaylists(123, "spotify", "current", { limit: 101 })).rejects.toThrow("playlist limit");
    await expect(client.artistFanMetrics(123, "spotify", { cityId: 1, countryCode: "NG" })).rejects.toThrow("mutually exclusive");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
