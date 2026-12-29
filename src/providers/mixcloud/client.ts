export interface MixcloudCloudcastMetrics {
  provider: "mixcloud";
  key: string;
  name: string;
  url: string;
  tags: string[];
  playCount: number | null;
  listenerCount: number | null;
  favoriteCount: number | null;
  commentCount: number | null;
  repostCount: number | null;
  audioLengthSeconds: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  uploader: {
    username: string | null;
    name: string | null;
    followerCount: number | null;
    listenCount: number | null;
    cloudcastCount: number | null;
    url: string | null;
  };
  sourceUrl: string;
  retrievedAt: string;
  metricMeaning: "mixcloud_cloudcast_and_uploader_profile_indicators_not_dsp_streams_or_unique_artist_audience";
}

type Fetcher = typeof fetch;
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const count = (value: unknown): number | null => {
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};
const tags = (value: unknown): string[] => Array.isArray(value)
  ? value.map(item => clean(object(item).name)).filter((item): item is string => Boolean(item)).slice(0, 30)
  : [];

export class MixcloudClient {
  constructor(
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async cloudcastInfo(permalink: string, signal?: AbortSignal): Promise<MixcloudCloudcastMetrics | null> {
    const page = new URL(permalink);
    if (page.protocol !== "https:" || !["mixcloud.com", "www.mixcloud.com"].includes(page.hostname)
      || page.username || page.password || page.port) {
      throw new Error("A public HTTPS Mixcloud cloudcast URL is required");
    }
    const segments = page.pathname.split("/").filter(Boolean);
    if (segments.length !== 2 || segments.some(segment => segment === "." || segment === "..")) {
      throw new Error("A Mixcloud cloudcast permalink must contain an uploader and show slug");
    }
    const path = "/" + segments.map(segment => encodeURIComponent(decodeURIComponent(segment))).join("/") + "/";
    const url = new URL(path, "https://api.mixcloud.com");
    const response = await this.fetcher(url, {
      headers: { Accept: "application/json" },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("Mixcloud cloudcast lookup failed with HTTP " + response.status);
    const payload = object(await response.json());
    const key = clean(payload.key);
    const name = clean(payload.name);
    const canonicalUrl = clean(payload.url);
    if (!key || !name || !canonicalUrl) return null;
    const expectedKey = path.toLocaleLowerCase();
    if (key.toLocaleLowerCase() !== expectedKey) return null;
    let canonicalPage: URL;
    try {
      canonicalPage = new URL(canonicalUrl);
    } catch {
      return null;
    }
    if (canonicalPage.protocol !== "https:" || !["mixcloud.com", "www.mixcloud.com"].includes(canonicalPage.hostname)
      || canonicalPage.pathname.toLocaleLowerCase() !== expectedKey) return null;
    const uploader = object(payload.user);
    const userKey = clean(uploader.key);
    const safeUserKey = userKey && userKey.startsWith("/") && !userKey.startsWith("//")
      && !userKey.split("/").includes("..") ? userKey : null;
    const username = clean(uploader.username);
    return {
      provider: "mixcloud",
      key,
      name,
      url: canonicalUrl,
      tags: tags(payload.tags),
      playCount: count(payload.play_count),
      listenerCount: count(payload.listener_count),
      favoriteCount: count(payload.favorite_count),
      commentCount: count(payload.comment_count),
      repostCount: count(payload.repost_count),
      audioLengthSeconds: count(payload.audio_length),
      createdAt: clean(payload.created_time),
      updatedAt: clean(payload.updated_time),
      uploader: {
        username,
        name: clean(uploader.name),
        followerCount: count(uploader.follower_count),
        listenCount: count(uploader.listen_count),
        cloudcastCount: count(uploader.cloudcast_count),
        url: safeUserKey ? "https://www.mixcloud.com" + safeUserKey : null,
      },
      sourceUrl: url.toString(),
      retrievedAt: this.now().toISOString(),
      metricMeaning: "mixcloud_cloudcast_and_uploader_profile_indicators_not_dsp_streams_or_unique_artist_audience",
    };
  }
}
