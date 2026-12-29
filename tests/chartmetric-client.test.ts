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
