import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";

const OPERATOR_KEY = "metadata-discovery-test-key-32-characters";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("operator metadata discovery route", () => {
  it("requires operator authorization and validates the query", async () => {
    const app = buildServer({} as any);
    try {
      const denied = await app.inject({ method: "GET", url: "/v1/internal/metadata/track/search?query=Example" });
      expect(denied.statusCode).toBe(401);

      vi.stubEnv("RESON8_OPERATOR_KEY", OPERATOR_KEY);
      const invalid = await app.inject({
        method: "GET", url: "/v1/internal/metadata/track/search?query=x",
        headers: { "x-reson8-operator-key": OPERATOR_KEY },
      });
      expect(invalid.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });

  it("returns source-attributed identity candidates without audience metrics", async () => {
    vi.stubEnv("RESON8_OPERATOR_KEY", OPERATOR_KEY);
    vi.stubEnv("LASTFM_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: { trackmatches: { track: [{
        name: "Example Song", artist: "Example Artist", url: "https://www.last.fm/music/Example/+tracks/Example",
        mbid: "recording-id", listeners: "1234", playcount: "5678",
      }] } },
    }), { status: 200, headers: { "content-type": "application/json" } })));

    const app = buildServer({} as any);
    try {
      const response = await app.inject({
        method: "GET", url: "/v1/internal/metadata/track/search?query=Example%20Song",
        headers: { "x-reson8-operator-key": OPERATOR_KEY },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("private, no-store");
      expect(response.json()).toMatchObject({
        status: "available", source: "lastfm",
        candidates: [{ provider: "lastfm", title: "Example Song", artist: "Example Artist", mbid: "recording-id" }],
        excludedFields: ["listeners", "playcount", "audience_metrics"],
      });
      expect(response.body).not.toContain("1234");
      expect(response.body).not.toContain("5678");
    } finally {
      await app.close();
    }
  });
});
