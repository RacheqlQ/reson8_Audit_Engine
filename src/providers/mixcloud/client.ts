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

export interface MixcloudSearchResult {
  key: string;
  name: string;
  url: string;
  tags: string[];
  uploaderName: string | null;
  uploaderUrl: string | null;
  playCount: number | null;
  listenerCount: number | null;
  favoriteCount: number | null;
  createdAt: string | null;
  sourceUrl: string;
  retrievedAt: string;
}

export interface MixcloudSearchResultSet {
  query: string;
  items: MixcloudSearchResult[];
  pagesFetched: number;
  hasMore: boolean;
  sourceUrl: string;
  retrievedAt: string;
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
      url: canonicalPage.toString(),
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

  async searchCloudcasts(query: string, limit = 20, maxPages = 2, signal?: AbortSignal): Promise<MixcloudSearchResultSet> {
    const normalized = query.trim();
    if (normalized.length < 2 || normalized.length > 160 || /[\u0000-\u001f]/.test(normalized)) {
      throw new Error("Mixcloud search query must contain 2 to 160 safe characters");
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error("Mixcloud search limit must be between 1 and 50");
    if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 3) throw new Error("Mixcloud search pages must be between 1 and 3");
    const first = new URL("https://api.mixcloud.com/search/");
    first.searchParams.set("q", normalized);
    first.searchParams.set("type", "cloudcast");
    first.searchParams.set("limit", String(limit));
    first.searchParams.set("offset", "0");
    const sourceUrl = first.toString();
    const retrievedAt = this.now().toISOString();
    const items: MixcloudSearchResult[] = [];
    let next: URL | null = first;
    let pagesFetched = 0;
    let hasMore = false;
    while (next && pagesFetched < maxPages) {
      signal?.throwIfAborted();
      const pageUrl = next;
      const response = await this.fetcher(pageUrl, {
        headers: { Accept: "application/json" },
        signal,
        redirect: "error",
      });
      if (!response.ok) throw new Error("Mixcloud cloudcast search failed with HTTP " + response.status);
      const payload = object(await response.json());
      pagesFetched += 1;
      const rows = Array.isArray(payload.data) ? payload.data : [];
      for (const rowValue of rows) {
        const row = object(rowValue);
        const key = clean(row.key), name = clean(row.name), page = clean(row.url);
        if (!key || !name || !page || !key.startsWith("/") || key.startsWith("//")) continue;
        let canonical: URL;
        try { canonical = new URL(page); } catch { continue; }
        if (canonical.protocol !== "https:" || !["mixcloud.com", "www.mixcloud.com"].includes(canonical.hostname)
          || canonical.pathname.toLocaleLowerCase() !== key.toLocaleLowerCase()) continue;
        const user = object(row.user);
        const userKey = clean(user.key);
        const safeUserUrl = userKey && userKey.startsWith("/") && !userKey.startsWith("//") && !userKey.split("/").includes("..")
          ? "https://www.mixcloud.com" + userKey : null;
        items.push({
          key, name, url: canonical.toString(), tags: tags(row.tags),
          uploaderName: clean(user.name), uploaderUrl: safeUserUrl,
          playCount: count(row.play_count), listenerCount: count(row.listener_count),
          favoriteCount: count(row.favorite_count), createdAt: clean(row.created_time),
          sourceUrl: pageUrl.toString(), retrievedAt,
        });
      }
      const paging = object(payload.paging);
      const nextHref = clean(paging.next);
      if (!nextHref) {
        next = null;
        hasMore = false;
        continue;
      }
      let candidate: URL;
      try { candidate = new URL(nextHref); } catch { next = null; hasMore = false; continue; }
      if (candidate.protocol !== "https:" || candidate.origin !== "https://api.mixcloud.com"
        || candidate.pathname !== "/search/" || candidate.searchParams.get("type") !== "cloudcast"
        || candidate.searchParams.get("q") !== normalized) {
        next = null;
        hasMore = false;
        continue;
      }
      hasMore = true;
      next = candidate;
    }
    if (next && pagesFetched >= maxPages) hasMore = true;
    return { query: normalized, items, pagesFetched, hasMore, sourceUrl, retrievedAt };
  }
}
