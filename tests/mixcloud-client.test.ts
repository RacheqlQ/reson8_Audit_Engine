import { describe, expect, it, vi } from "vitest";
import { MixcloudClient } from "../src/providers/mixcloud/client.js";

const payload = {
  key: "/stunixx/night-vibes/",
  name: "Night Vibes",
  url: "https://www.mixcloud.com/stunixx/night-vibes/",
  play_count: 1200,
  listener_count: 420,
  favorite_count: 35,
  comment_count: 4,
  repost_count: 8,
  audio_length: 3600,
  created_time: "2026-10-01T10:00:00Z",
  updated_time: "2026-12-01T10:00:00Z",
  tags: [{ name: "Afrobeats" }, { name: "Afro-Soul" }],
  user: {
    key: "/stunixx/",
    username: "stunixx",
    name: "Stunixx",
    follower_count: 250,
    listen_count: 8000,
    cloudcast_count: 12,
  },
};

describe("Mixcloud public API client", () => {
  it("reads public cloudcast and uploader profile indicators with their correct boundaries", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify(payload), { status: 200 }));
    const client = new MixcloudClient(fetcher as typeof fetch, () => new Date("2026-12-29T08:00:00.000Z"));
    const result = await client.cloudcastInfo("https://www.mixcloud.com/stunixx/night-vibes/");
    expect(result).toMatchObject({
      provider: "mixcloud",
      key: "/stunixx/night-vibes/",
      name: "Night Vibes",
      playCount: 1200,
      listenerCount: 420,
      favoriteCount: 35,
      tags: ["Afrobeats", "Afro-Soul"],
      uploader: {
        username: "stunixx",
        name: "Stunixx",
        followerCount: 250,
        listenCount: 8000,
        cloudcastCount: 12,
        url: "https://www.mixcloud.com/stunixx/",
      },
      sourceUrl: "https://api.mixcloud.com/stunixx/night-vibes/",
      retrievedAt: "2026-12-29T08:00:00.000Z",
      metricMeaning: "mixcloud_cloudcast_and_uploader_profile_indicators_not_dsp_streams_or_unique_artist_audience",
    });
    expect(String(fetcher.mock.calls[0][0])).toBe("https://api.mixcloud.com/stunixx/night-vibes/");
  });

  it("rejects non-Mixcloud, credential-bearing and non-cloudcast URLs", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }));
    const client = new MixcloudClient(fetcher as typeof fetch);
    await expect(client.cloudcastInfo("https://example.com/stunixx/night-vibes/")).rejects.toThrow("public HTTPS Mixcloud");
    await expect(client.cloudcastInfo("https://user:pass@www.mixcloud.com/stunixx/night-vibes/")).rejects.toThrow("public HTTPS Mixcloud");
    await expect(client.cloudcastInfo("https://www.mixcloud.com/stunixx/")).rejects.toThrow("uploader and show slug");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not accept a response for a different cloudcast", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({ ...payload, key: "/other/show/" }), { status: 200 }));
    const result = await new MixcloudClient(fetcher as typeof fetch).cloudcastInfo("https://www.mixcloud.com/stunixx/night-vibes/");
    expect(result).toBeNull();
  });

  it("rejects mismatched or off-platform canonical URLs", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({
      ...payload, url: "https://example.com/stunixx/night-vibes/",
    }), { status: 200 }));
    const result = await new MixcloudClient(fetcher as typeof fetch)
      .cloudcastInfo("https://www.mixcloud.com/stunixx/night-vibes/");
    expect(result).toBeNull();
  });

  it("reports HTTP failures without leaking response bodies", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response("private", { status: 429 }));
    await expect(new MixcloudClient(fetcher as typeof fetch).cloudcastInfo("https://www.mixcloud.com/stunixx/night-vibes/"))
      .rejects.toThrow("HTTP 429");
  });
});
