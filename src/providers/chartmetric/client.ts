export interface ChartmetricArtistCandidate {
  id: number;
  name: string;
  imageUrl: string | null;
  isni: string | null;
  spotifyFollowers: number | null;
  spotifyMonthlyListeners: number | null;
  chartmetricArtistScore: number | null;
  sourceUrl: string;
  retrievedAt: string;
}

export interface ChartmetricArtistProfile {
  provider: "chartmetric";
  id: number;
  name: string;
  isni: string | null;
  countryCode: string | null;
  chartmetricRank: number | null;
  chartmetricScore: number | null;
  platformStatistics: Record<string, unknown> | null;
  sourceUrl: string;
  retrievedAt: string;
  metricMeaning: "vendor_aggregated_platform_metrics_not_direct_dsp_credentials_or_raw_first_party_analytics";
}

export const CHARTMETRIC_ARTIST_RESOURCES = [
  "urls", "tracks", "albums", "relatedartists", "cpp", "artist-rank",
  "past-artist-rank", "milestones", "news", "venues", "career",
  "noteworthy-insights", "cmStats", "neighboring-artists",
  "market-coverage-views-youtube", "tvmaze",
  "events-upcoming", "events-past",
  "top-tracks-cm", "top-tracks-youtubeforartist", "top-tracks-tiktok",
  "charts-spotify-viral-daily", "charts-spotify-viral-weekly",
  "charts-spotify-top-daily", "charts-spotify-top-weekly",
  "charts-applemusic-top", "charts-applemusic-daily", "charts-applemusic-albums",
  "charts-itunes-top", "charts-itunes-albums", "charts-shazam",
  "charts-beatport", "charts-youtube", "charts-youtube-tracks",
  "charts-youtube-videos", "charts-youtube-trends", "charts-amazon",
] as const;

export type ChartmetricArtistResource = typeof CHARTMETRIC_ARTIST_RESOURCES[number];

const ARTIST_RESOURCE_PATHS: Record<ChartmetricArtistResource, string> = {
  urls: "/urls", tracks: "/tracks", albums: "/albums",
  relatedartists: "/relatedartists", cpp: "/cpp", "artist-rank": "/artist-rank",
  "past-artist-rank": "/past-artist-rank", milestones: "/milestones",
  news: "/news", venues: "/venues", career: "/career",
  "noteworthy-insights": "/noteworthy-insights", cmStats: "/cmStats",
  "neighboring-artists": "/neighboring-artists",
  "market-coverage-views-youtube": "/market-coverage-views/youtube",
  tvmaze: "/tvmaze",
  "events-upcoming": "/upcoming/events", "events-past": "/past/events",
  "top-tracks-cm": "/top-tracks/cm",
  "top-tracks-youtubeforartist": "/top-tracks/youtubeforartist",
  "top-tracks-tiktok": "/top-tracks/tiktok",
  "charts-spotify-viral-daily": "/spotify_viral_daily/charts",
  "charts-spotify-viral-weekly": "/spotify_viral_weekly/charts",
  "charts-spotify-top-daily": "/spotify_top_daily/charts",
  "charts-spotify-top-weekly": "/spotify_top_weekly/charts",
  "charts-applemusic-top": "/applemusic_top/charts",
  "charts-applemusic-daily": "/applemusic_daily/charts",
  "charts-applemusic-albums": "/applemusic_albums/charts",
  "charts-itunes-top": "/itunes_top/charts",
  "charts-itunes-albums": "/itunes_albums/charts",
  "charts-shazam": "/shazam/charts",
  "charts-beatport": "/beatport/charts",
  "charts-youtube": "/youtube/charts",
  "charts-youtube-tracks": "/youtube_tracks/charts",
  "charts-youtube-videos": "/youtube_videos/charts",
  "charts-youtube-trends": "/youtube_trends/charts",
  "charts-amazon": "/amazon/charts",
};

type Fetcher = typeof fetch;
type TokenPayload = { token?: unknown; expires_in?: unknown };
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const finite = (value: unknown): number | null => {
  const parsed = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const safeId = (value: unknown): number | null => {
  const parsed = finite(value);
  return parsed !== null && Number.isSafeInteger(parsed) && parsed >= 2 ? parsed : null;
};

/**
 * Optional Chartmetric adapter. It is not called by the audit worker unless the
 * operator explicitly enables the provider and configures a valid refresh token.
 * API access is a separate Chartmetric subscription and may consume credits.
 */
export class ChartmetricClient {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(
    private readonly refreshToken = process.env.CHARTMETRIC_REFRESH_TOKEN?.trim(),
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private async bearer(signal?: AbortSignal): Promise<string> {
    if (!this.refreshToken) throw new Error("CHARTMETRIC_REFRESH_TOKEN is not configured");
    if (this.accessToken && this.now() < this.tokenExpiresAt - 60_000) return this.accessToken;
    const response = await this.fetcher("https://api.chartmetric.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refreshtoken: this.refreshToken }),
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("Chartmetric token exchange failed with HTTP " + response.status);
    const payload = object(await response.json()) as TokenPayload;
    const token = clean(payload.token);
    const expiresIn = finite(payload.expires_in);
    if (!token || expiresIn === null || expiresIn <= 0) throw new Error("Chartmetric token response was incomplete");
    this.accessToken = token;
    this.tokenExpiresAt = this.now() + expiresIn * 1000;
    return token;
  }

  private async get(path: string, query: Record<string, string>, signal?: AbortSignal, options: { acceptPartialData?: boolean } = {}): Promise<Record<string, unknown>> {
    const token = await this.bearer(signal);
    const url = new URL("https://api.chartmetric.com" + path);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const response = await this.fetcher(url, {
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
        ...(options.acceptPartialData ? { "x-accept-partial-data": "true" } : {}),
      },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("Chartmetric request failed with HTTP " + response.status);
    return object(await response.json());
  }

  async searchArtists(artistQuery: string, signal?: AbortSignal): Promise<ChartmetricArtistCandidate[]> {
    const normalized = artistQuery.trim();
    if (!normalized || normalized.length > 100) throw new Error("Chartmetric artist search requires 1–100 characters");
    const queryParams = { q: normalized, limit: "10", type: "artists" };
    const payload = await this.get("/api/search", queryParams, signal);
    const sourceUrl = "https://api.chartmetric.com/api/search?" + new URLSearchParams(queryParams).toString();
    const retrievedAt = new Date(this.now()).toISOString();
    const obj = object(payload.obj);
    const artists = Array.isArray(obj.artists) ? obj.artists : [];
    return artists.flatMap((entry): ChartmetricArtistCandidate[] => {
      const row = object(entry);
      const id = safeId(row.id);
      const name = clean(row.name);
      if (id === null || !name) return [];
      return [{
        id, name, imageUrl: clean(row.image_url), isni: clean(row.isni),
        spotifyFollowers: finite(row.sp_followers),
        spotifyMonthlyListeners: finite(row.sp_monthly_listeners),
        chartmetricArtistScore: finite(row.cm_artist_score),
        sourceUrl, retrievedAt,
      }];
    });
  }

  async artistFanMetrics(
    artistId: number,
    source: "spotify" | "deezer" | "facebook" | "twitter" | "youtube_channel" | "youtube_artist" | "instagram" | "wikipedia" | "bandsintown" | "soundcloud" | "tiktok" | "twitch" | "line" | "melon" | "bilibili" | "snap",
    options: { since?: string; until?: string; field?: string; latest?: boolean; interpolated?: boolean; cityId?: number; countryCode?: string } = {},
    signal?: AbortSignal,
  ): Promise<{ sourceUrl: string; retrievedAt: string; data: unknown }> {
    if (!Number.isSafeInteger(artistId) || artistId < 2) throw new Error("A valid Chartmetric artist ID is required");
    if (options.cityId !== undefined && options.countryCode) throw new Error("Chartmetric city and country filters are mutually exclusive");
    if (options.cityId !== undefined && (!Number.isSafeInteger(options.cityId) || options.cityId < 0)) throw new Error("A valid Chartmetric city ID is required");
    if (options.countryCode && !/^[A-Z]{2}$/.test(options.countryCode)) throw new Error("Country code must be ISO alpha-2 uppercase");
    const query: Record<string, string> = {};
    if (options.since) query.since = options.since;
    if (options.until) query.until = options.until;
    if (options.field) query.field = options.field;
    if (options.latest !== undefined) query.latest = String(options.latest);
    if (options.interpolated !== undefined) query.interpolated = String(options.interpolated);
    if (options.cityId !== undefined) query.city_id = String(options.cityId);
    if (options.countryCode) query.code2 = options.countryCode;
    const path = "/api/artist/" + artistId + "/stat/" + source;
    const payload = await this.get(path, query, signal);
    return { sourceUrl: "https://api.chartmetric.com" + path + (Object.keys(query).length ? "?" + new URLSearchParams(query).toString() : ""), retrievedAt: new Date(this.now()).toISOString(), data: payload.obj ?? null };
  }

  async artistWherePeopleListen(
    artistId: number,
    options: { since?: string; until?: string; offset?: number; limit?: number; latest?: boolean; date?: string; includeEstimates?: boolean } = {},
    signal?: AbortSignal,
  ): Promise<{ sourceUrl: string; retrievedAt: string; data: unknown; estimatesIncluded: boolean }> {
    if (!Number.isSafeInteger(artistId) || artistId < 2) throw new Error("A valid Chartmetric artist ID is required");
    if (options.offset !== undefined && (!Number.isSafeInteger(options.offset) || options.offset < 0)) throw new Error("Chartmetric offset must be a non-negative integer");
    if (options.limit !== undefined && (!Number.isSafeInteger(options.limit) || options.limit < 0 || options.limit > 50)) throw new Error("Chartmetric territory limit must be between 0 and 50");
    const query: Record<string, string> = { includeEstimates: String(options.includeEstimates ?? false) };
    if (options.since) query.since = options.since;
    if (options.until) query.until = options.until;
    if (options.offset !== undefined) query.offset = String(options.offset);
    if (options.limit !== undefined) query.limit = String(options.limit);
    if (options.latest !== undefined) query.latest = String(options.latest);
    if (options.date) query.date = options.date;
    const path = "/api/artist/" + artistId + "/where-people-listen";
    const payload = await this.get(path, query, signal);
    return {
      sourceUrl: "https://api.chartmetric.com" + path + "?" + new URLSearchParams(query).toString(),
      retrievedAt: new Date(this.now()).toISOString(),
      data: payload.obj ?? null,
      estimatesIncluded: options.includeEstimates ?? false,
    };
  }

  async artistPlaylists(
    artistId: number,
    platform: "spotify" | "applemusic" | "deezer" | "amazon" | "youtube" | "soundcloud",
    status: "current" | "past",
    options: { since?: string; until?: string; offset?: number; limit?: number; editorial?: boolean; indie?: boolean; majorCurator?: boolean; showPositionStats?: boolean } = {},
    signal?: AbortSignal,
  ): Promise<{ sourceUrl: string; retrievedAt: string; data: unknown }> {
    if (!Number.isSafeInteger(artistId) || artistId < 2) throw new Error("A valid Chartmetric artist ID is required");
    if (options.offset !== undefined && (!Number.isSafeInteger(options.offset) || options.offset < 0)) throw new Error("Chartmetric offset must be a non-negative integer");
    if (options.limit !== undefined && (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > 100)) throw new Error("Chartmetric playlist limit must be between 1 and 100");
    const query: Record<string, string> = {
      editorial: String(options.editorial ?? false),
      showPositionStats: String(options.showPositionStats ?? false),
    };
    if (options.since) query.since = options.since;
    if (options.until) query.until = options.until;
    if (options.offset !== undefined) query.offset = String(options.offset);
    if (options.limit !== undefined) query.limit = String(options.limit);
    if (options.indie !== undefined) query.indie = String(options.indie);
    if (options.majorCurator !== undefined) query.majorCurator = String(options.majorCurator);
    const path = "/api/artist/" + artistId + "/" + platform + "/" + status + "/playlists";
    const payload = await this.get(path, query, signal);
    return { sourceUrl: "https://api.chartmetric.com" + path + "?" + new URLSearchParams(query).toString(), retrievedAt: new Date(this.now()).toISOString(), data: payload.obj ?? null };
  }

  async artistResearchResource(
    artistId: number,
    resource: ChartmetricArtistResource,
    options: { since?: string; until?: string; offset?: number; limit?: number; date?: string } = {},
    signal?: AbortSignal,
  ): Promise<{ sourceUrl: string; retrievedAt: string; data: unknown }> {
    if (!Number.isSafeInteger(artistId) || artistId < 2) throw new Error("A valid Chartmetric artist ID is required");
    const pathSuffix = ARTIST_RESOURCE_PATHS[resource];
    if (!pathSuffix) throw new Error("Unsupported Chartmetric artist research resource");
    if (options.offset !== undefined && (!Number.isSafeInteger(options.offset) || options.offset < 0)) throw new Error("Chartmetric offset must be a non-negative integer");
    const maxLimit = resource === "tracks" || resource === "albums" ? 200 : 100;
    if (options.limit !== undefined && (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > maxLimit)) throw new Error("Chartmetric limit must be between 1 and " + maxLimit);
    const query: Record<string, string> = {};
    if (options.since) query.since = options.since;
    if (options.until) query.until = options.until;
    if (options.offset !== undefined) query.offset = String(options.offset);
    if (options.limit !== undefined) query.limit = String(options.limit);
    if (options.date) query.date = options.date;
    const path = "/api/artist/" + artistId + pathSuffix;
    const payload = await this.get(path, query, signal);
    const suffix = Object.keys(query).length ? "?" + new URLSearchParams(query).toString() : "";
    return {
      sourceUrl: "https://api.chartmetric.com" + path + suffix,
      retrievedAt: new Date(this.now()).toISOString(),
      data: payload.obj ?? null,
    };
  }

  async artistProfile(artistId: number, signal?: AbortSignal): Promise<ChartmetricArtistProfile | null> {
    if (!Number.isSafeInteger(artistId) || artistId < 2) throw new Error("A valid Chartmetric artist ID is required");
    // Chartmetric documents this header for artist metadata while its Elasticsearch cache rebuilds.
    const payload = await this.get("/api/artist/" + artistId, {}, signal, { acceptPartialData: true });
    const row = object(payload.obj);
    const id = safeId(row.id);
    const name = clean(row.name);
    if (id !== artistId || !name) return null;
    const statistics = row.cm_statistics;
    return {
      provider: "chartmetric",
      id,
      name,
      isni: clean(row.isni),
      countryCode: clean(row.code2),
      chartmetricRank: finite(row.cm_artist_rank),
      chartmetricScore: finite(row.cm_artist_score),
      platformStatistics: statistics && typeof statistics === "object" && !Array.isArray(statistics)
        ? statistics as Record<string, unknown> : null,
      sourceUrl: "https://api.chartmetric.com/api/artist/" + artistId,
      retrievedAt: new Date(this.now()).toISOString(),
      metricMeaning: "vendor_aggregated_platform_metrics_not_direct_dsp_credentials_or_raw_first_party_analytics",
    };
  }
}
