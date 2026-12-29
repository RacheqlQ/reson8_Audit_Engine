import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";

const KEY = "additional-artist-intelligence-test-key-32";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("additional artist intelligence routes", () => {
  it("returns ListenBrainz aggregate community listens without named listeners", async () => {
    vi.stubEnv("RESON8_OPERATOR_KEY", KEY);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      payload: {
        artist_mbid: "123e4567-e89b-42d3-a456-426614174000",
        artist_name: "Example Artist",
        total_listen_count: 987,
        listeners: [{ user_name: "private-user", listen_count: 12 }],
        range: "year", from_ts: 1700000000, to_ts: 1800000000, last_updated: 1799999000,
      },
    }), { status: 200 })));
    const app = buildServer({} as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/listenbrainz/artist?artistMbid=123e4567-e89b-42d3-a456-426614174000&range=year",
        headers: { "x-reson8-operator-key": KEY },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json().metrics).toMatchObject({ totalListenCount: 987, topListenerSampleSize: 1 });
      expect(response.body).not.toContain("private-user");
      expect(response.json().note).toContain("not DSP streams");
    } finally {
      await app.close();
    }
  });

  it("returns YouTube channel metrics with the correct metric boundary", async () => {
    vi.stubEnv("RESON8_OPERATOR_KEY", KEY);
    vi.stubEnv("YOUTUBE_DATA_API_KEY", "test-key");
    const channelId = "UC1234567890123456789012";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      items: [{
        id: channelId,
        snippet: { title: "Example Artist", country: "NG" },
        statistics: { subscriberCount: "1000", viewCount: "50000", videoCount: "42", hiddenSubscriberCount: false },
      }],
    }), { status: 200 })));
    const app = buildServer({} as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/youtube/channel?channelId=" + channelId,
        headers: { "x-reson8-operator-key": KEY },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json().metrics).toMatchObject({ subscriberCount: 1000, totalChannelViews: 50000 });
      expect(response.json().note).toContain("not music DSP streams");
    } finally {
      await app.close();
    }
  });
  it("exposes paginated Mixcloud show discovery as operator-reviewed leads", async () => {
    vi.stubEnv("RESON8_OPERATOR_KEY", KEY);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      data: [{
        key: "/curator/afrobeats-session/",
        name: "Afrobeats Session",
        url: "https://www.mixcloud.com/curator/afrobeats-session/",
        tags: [{ name: "Afrobeats" }],
        user: { key: "/curator/", name: "Curator" },
        play_count: 900,
      }],
      paging: { next: null },
    }), { status: 200 })));
    const app = buildServer({} as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/mixcloud/search?q=Afrobeats&limit=10&pages=1",
        headers: { "x-reson8-operator-key": KEY },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: "available", source: "Mixcloud",
        items: [{ name: "Afrobeats Session", uploaderName: "Curator", playCount: 900 }],
      });
      expect(response.json().note).toContain("does not confirm");
    } finally {
      await app.close();
    }
  });

  it("requires operator authorization before either provider is called", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const app = buildServer({} as any);
    try {
      const listenBrainz = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/listenbrainz/artist?artistMbid=123e4567-e89b-42d3-a456-426614174000",
      });
      const youtube = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/youtube/channel?channelId=UC1234567890123456789012",
      });
      const mixcloud = await app.inject({
        method: "GET",
        url: "/v1/internal/metadata/mixcloud/search?q=Afrobeats",
      });
      expect(listenBrainz.statusCode).toBe(401);
      expect(youtube.statusCode).toBe(401);
      expect(mixcloud.statusCode).toBe(401);
      expect(fetcher).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

});
