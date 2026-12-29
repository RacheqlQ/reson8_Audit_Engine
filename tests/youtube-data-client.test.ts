import { describe, expect, it, vi } from "vitest";
import { YouTubeDataClient } from "../src/providers/youtube-data/client.js";

const CHANNEL = "UC1234567890123456789012";

describe("YouTube Data API channel metrics", () => {
  it("returns public channel statistics without relabelling them as music streams", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({
      items: [{
        id: CHANNEL,
        snippet: { title: "Example Artist", customUrl: "@example", country: "NG" },
        statistics: { subscriberCount: "1000", viewCount: "50000", videoCount: "42", hiddenSubscriberCount: false },
      }],
    }), { status: 200 }));
    const result = await new YouTubeDataClient("test-key", fetcher as typeof fetch, () => new Date("2026-12-29T00:00:00Z")).channelInfo(CHANNEL);
    expect(result).toMatchObject({
      provider: "youtube_data_api", channelTitle: "Example Artist", channelCountry: "NG",
      subscriberCount: 1000, totalChannelViews: 50000, videoCount: 42,
      metricMeaning: "public_youtube_channel_metrics_not_music_dsp_streams_or_listener_geography",
    });
    const url = new URL(String(fetcher.mock.calls[0][0]));
    expect(url.searchParams.get("part")).toBe("snippet,statistics");
    expect(url.searchParams.get("key")).toBe("test-key");
  });

  it("withholds hidden subscriber counts and validates configuration and channel IDs", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      items: [{ id: CHANNEL, snippet: { title: "Example" }, statistics: { hiddenSubscriberCount: true, subscriberCount: "999" } }],
    }), { status: 200 }));
    const client = new YouTubeDataClient("test-key", fetcher as typeof fetch);
    const result = await client.channelInfo(CHANNEL);
    expect(result?.subscriberCount).toBeNull();
    expect(result?.subscriberCountHidden).toBe(true);
    await expect(client.channelInfo("bad-id")).rejects.toThrow("valid YouTube channel ID");
    await expect(new YouTubeDataClient("").channelInfo(CHANNEL)).rejects.toThrow("YOUTUBE_DATA_API_KEY is not configured");
  });
});

describe("YouTube video-to-channel attribution", () => {
  it("resolves the channel from the submitted video before reading channel statistics", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/videos")) {
        return new Response(JSON.stringify({ items: [{ id: "abcdefghijk", snippet: { channelId: CHANNEL } }] }), { status: 200 });
      }
      return new Response(JSON.stringify({
        items: [{
          id: CHANNEL, snippet: { title: "Example Artist", country: "NG" },
          statistics: { subscriberCount: "25", viewCount: "1200", videoCount: "8", hiddenSubscriberCount: false },
        }],
      }), { status: 200 });
    });
    const result = await new YouTubeDataClient("test-key", fetcher as typeof fetch).videoChannelInfo("abcdefghijk");
    expect(result).toMatchObject({
      channelId: CHANNEL, channelTitle: "Example Artist", subscriberCount: 25,
      totalChannelViews: 1200,
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetcher.mock.calls[0][0])).pathname).toBe("/youtube/v3/videos");
    expect(new URL(String(fetcher.mock.calls[1][0])).pathname).toBe("/youtube/v3/channels");
  });

  it("returns null when the video has no attributable channel", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 }));
    await expect(new YouTubeDataClient("test-key", fetcher as typeof fetch).videoChannelInfo("abcdefghijk"))
      .resolves.toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("resolves a submitted video to its uploader channel but flags identity for operator review", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        items: [{ id: "dQw4w9WgXcQ", snippet: { channelId: CHANNEL, title: "Example track video" } }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        items: [{
          id: CHANNEL, snippet: { title: "Uploader channel" },
          statistics: { subscriberCount: "250", viewCount: "12000", videoCount: "8", hiddenSubscriberCount: false },
        }],
      }), { status: 200 }));
    const result = await new YouTubeDataClient("test-key", fetcher as typeof fetch).videoChannelInfo("dQw4w9WgXcQ");
    expect(result).toMatchObject({
      channelId: CHANNEL, channelTitle: "Uploader channel", matchedVideoId: "dQw4w9WgXcQ",
      matchedVideoTitle: "Example track video", channelIdentityStatus: "requires_operator_confirmation",
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

});
