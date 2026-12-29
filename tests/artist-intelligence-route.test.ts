import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";

const KEY = "artist-intelligence-test-key-32-characters";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("artist intelligence operator endpoints", () => {
  it("returns source-labelled Last.fm community metrics without inventing DSP streams", async () => {
    vi.stubEnv("RESON8_OPERATOR_KEY", KEY);
    vi.stubEnv("LASTFM_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      artist: {
        name: "Example Artist", url: "https://www.last.fm/music/Example+Artist",
        stats: { listeners: "1234", playcount: "5678" },
        tags: { tag: [{ name: "afrobeats" }] },
      },
    }), { status: 200, headers: { "content-type": "application/json" } })));
    const app = buildServer({} as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/artist/intelligence?artist=Example%20Artist",
        headers: { "x-reson8-operator-key": KEY },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("private, no-store");
      expect(response.json()).toMatchObject({
        source: "lastfm",
        communityMetrics: {
          listeners: 1234, playcount: 5678,
          metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams",
        },
        streaming: { confirmedDspStreams: null, status: "not_available_from_this_source" },
        audience: { verifiedEngagementRate: null, verifiedGeography: null },
        placement: { opportunities: [] },
        projection: { score: null, band: "insufficient_evidence" },
      });
      expect(response.body).not.toContain('"spotifyStreams"');
    } finally {
      await app.close();
    }
  });

  it("requires operator authorization and rejects malformed artist names", async () => {
    const app = buildServer({} as any);
    try {
      const denied = await app.inject({
        method: "GET", url: "/v1/internal/metadata/artist/intelligence?artist=Example",
      });
      expect(denied.statusCode).toBe(401);
      vi.stubEnv("RESON8_OPERATOR_KEY", KEY);
      const invalid = await app.inject({
        method: "GET", url: "/v1/internal/metadata/artist/intelligence?artist=x",
        headers: { "x-reson8-operator-key": KEY },
      });
      expect(invalid.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
