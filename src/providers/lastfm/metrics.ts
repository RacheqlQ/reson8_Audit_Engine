export interface LastFmArtistMetrics {
  provider: "lastfm";
  artist: string;
  listeners: number | null;
  playcount: number | null;
  tags: string[];
  url: string | null;
  mbid: string | null;
  retrievedAt: string;
  metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams";
}

export interface LastFmTrackMetrics {
  provider: "lastfm";
  title: string;
  artist: string;
  listeners: number | null;
  playcount: number | null;
  url: string | null;
  mbid: string | null;
  retrievedAt: string;
  metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams";
}

type Fetcher = typeof fetch;
const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const count = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? value as Record<string, unknown> : {};

function tags(value: unknown): string[] {
  const raw = object(value).tag;
  const rows = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
  return rows.flatMap(row => {
    const name = clean(object(row).name);
    return name ? [name] : [];
  }).slice(0, 20);
}

export class LastFmMetricsClient {
  constructor(
    private readonly apiKey = process.env.LASTFM_API_KEY?.trim(),
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async get(method: string, fields: Record<string, string>, signal?: AbortSignal): Promise<Record<string, unknown>> {
    if (!this.apiKey) throw new Error("LASTFM_API_KEY is not configured");
    const url = new URL("https://ws.audioscrobbler.com/2.0/");
    url.searchParams.set("method", method);
    url.searchParams.set("api_key", this.apiKey);
    url.searchParams.set("format", "json");
    for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, value);
    const response = await this.fetcher(url, { headers: { Accept: "application/json" }, signal, redirect: "error" });
    if (!response.ok) throw new Error(`Last.fm ${method} failed with HTTP ${response.status}`);
    const payload = object(await response.json());
    if (typeof payload.error === "number") throw new Error(`Last.fm API error ${payload.error}`);
    return payload;
  }

  async artistInfo(artist: string, signal?: AbortSignal): Promise<LastFmArtistMetrics> {
    const name = artist.trim();
    if (name.length < 2 || name.length > 160 || /[\u0000-\u001f]/.test(name)) throw new Error("Artist name is invalid");
    const payload = object(await this.get("artist.getInfo", { artist: name, autocorrect: "0" }, signal));
    const item = object(payload.artist);
    const stats = object(item.stats);
    const retrievedAt = this.now().toISOString();
    return {
      provider: "lastfm", artist: clean(item.name) ?? name,
      listeners: count(stats.listeners), playcount: count(stats.playcount),
      tags: tags(item.tags), url: clean(item.url), mbid: clean(item.mbid), retrievedAt,
      metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams",
    };
  }

  async trackInfo(artist: string, track: string, signal?: AbortSignal): Promise<LastFmTrackMetrics> {
    const artistName = artist.trim(), title = track.trim();
    if (artistName.length < 2 || artistName.length > 160 || title.length < 1 || title.length > 160 ||
        /[\u0000-\u001f]/.test(artistName + title)) throw new Error("Track identity is invalid");
    const payload = object(await this.get("track.getInfo", { artist: artistName, track: title, autocorrect: "0" }, signal));
    const item = object(payload.track);
    const stats = object(item.stats);
    const artistValue = object(item.artist);
    const retrievedAt = this.now().toISOString();
    return {
      provider: "lastfm", title: clean(item.name) ?? title,
      artist: clean(artistValue.name) ?? artistName,
      listeners: count(stats.listeners), playcount: count(stats.playcount),
      url: clean(item.url), mbid: clean(item.mbid), retrievedAt,
      metricMeaning: "lastfm_community_listening_indicators_not_dsp_streams",
    };
  }
}
