export interface YouTubeChannelMetrics {
  provider: "youtube_data_api";
  channelId: string;
  channelTitle: string;
  customUrl: string | null;
  channelCountry: string | null;
  subscriberCount: number | null;
  subscriberCountHidden: boolean;
  totalChannelViews: number | null;
  videoCount: number | null;
  sourceUrl: string;
  retrievedAt: string;
  metricMeaning: "public_youtube_channel_metrics_not_music_dsp_streams_or_listener_geography";
  matchedVideoId?: string;
  matchedVideoTitle?: string | null;
  channelIdentityStatus?: "requires_operator_confirmation";
}

type Fetcher = typeof fetch;
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const count = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};

export class YouTubeDataClient {
  constructor(
    private readonly apiKey = process.env.YOUTUBE_DATA_API_KEY?.trim(),
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async videoChannelInfo(videoId: string, signal?: AbortSignal): Promise<YouTubeChannelMetrics | null> {
    if (!this.apiKey) throw new Error("YOUTUBE_DATA_API_KEY is not configured");
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("A valid YouTube video ID is required");
    const url = new URL("https://youtube.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("id", videoId);
    url.searchParams.set("key", this.apiKey);
    const response = await this.fetcher(url, {
      headers: { Accept: "application/json" },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("YouTube Data API video lookup failed with HTTP " + response.status);
    const payload = object(await response.json());
    const items = Array.isArray(payload.items) ? payload.items : [];
    const item = object(items[0]);
    if (!items.length || clean(item.id) !== videoId) return null;
    const snippet = object(item.snippet);
    const channelId = clean(snippet.channelId);
    if (!channelId) return null;
    return this.channelInfo(channelId, signal);
  }

  async videoChannelInfo(videoId: string, signal?: AbortSignal): Promise<YouTubeChannelMetrics | null> {
    if (!this.apiKey) throw new Error("YOUTUBE_DATA_API_KEY is not configured");
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("A valid YouTube video ID is required");
    const url = new URL("https://youtube.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("id", videoId);
    url.searchParams.set("key", this.apiKey);
    const response = await this.fetcher(url, {
      headers: { Accept: "application/json" },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("YouTube Data API video lookup failed with HTTP " + response.status);
    const payload = object(await response.json());
    const items = Array.isArray(payload.items) ? payload.items : [];
    const item = object(items[0]);
    if (!items.length || clean(item.id) !== videoId) return null;
    const snippet = object(item.snippet);
    const channelId = clean(snippet.channelId);
    if (!channelId) return null;
    const channel = await this.channelInfo(channelId, signal);
    if (!channel) return null;
    return {
      ...channel,
      matchedVideoId: videoId,
      matchedVideoTitle: clean(snippet.title),
      channelIdentityStatus: "requires_operator_confirmation",
    };
  }

  async channelInfo(channelId: string, signal?: AbortSignal): Promise<YouTubeChannelMetrics | null> {
    if (!this.apiKey) throw new Error("YOUTUBE_DATA_API_KEY is not configured");
    if (!/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) throw new Error("A valid YouTube channel ID is required");
    const url = new URL("https://youtube.googleapis.com/youtube/v3/channels");
    url.searchParams.set("part", "snippet,statistics");
    url.searchParams.set("id", channelId);
    url.searchParams.set("key", this.apiKey);
    const response = await this.fetcher(url, {
      headers: { Accept: "application/json" },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("YouTube Data API channel lookup failed with HTTP " + response.status);
    const payload = object(await response.json());
    const items = Array.isArray(payload.items) ? payload.items : [];
    const item = object(items[0]);
    if (!items.length || clean(item.id) !== channelId) return null;
    const snippet = object(item.snippet);
    const statistics = object(item.statistics);
    const hidden = statistics.hiddenSubscriberCount === true;
    return {
      provider: "youtube_data_api",
      channelId,
      channelTitle: clean(snippet.title) ?? "Unknown channel",
      customUrl: clean(snippet.customUrl),
      channelCountry: clean(snippet.country),
      subscriberCount: hidden ? null : count(statistics.subscriberCount),
      subscriberCountHidden: hidden,
      totalChannelViews: count(statistics.viewCount),
      videoCount: count(statistics.videoCount),
      sourceUrl: "https://www.youtube.com/channel/" + channelId,
      retrievedAt: this.now().toISOString(),
      metricMeaning: "public_youtube_channel_metrics_not_music_dsp_streams_or_listener_geography",
    };
  }
}
