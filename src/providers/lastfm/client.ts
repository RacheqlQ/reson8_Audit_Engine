export interface LastFmTrackCandidate {
  provider: "lastfm";
  title: string;
  artist: string;
  url: string | null;
  mbid: string | null;
  retrievedAt: string;
}

export interface LastFmArtistCandidate {
  provider: "lastfm";
  name: string;
  url: string | null;
  mbid: string | null;
  retrievedAt: string;
}

type Fetcher = typeof fetch;

function clean(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function requireQuery(value: string): string {
  const query = value.trim();
  if (query.length < 2 || query.length > 160 || /[\u0000-\u001f]/.test(query)) {
    throw new Error("Search query must contain 2–160 printable characters");
  }
  return query;
}

export class LastFmClient {
  constructor(
    private readonly apiKey = process.env.LASTFM_API_KEY?.trim(),
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async request(method: string, query: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    if (!this.apiKey) throw new Error("LASTFM_API_KEY is not configured");
    signal?.throwIfAborted();
    const url = new URL("https://ws.audioscrobbler.com/2.0/");
    url.searchParams.set("method", method);
    url.searchParams.set("api_key", this.apiKey);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "10");
    url.searchParams.set(method === "track.search" ? "track" : "artist", requireQuery(query));

    const response = await this.fetcher(url, {
      headers: { Accept: "application/json" },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error(`Last.fm ${method} failed with HTTP ${response.status}`);
    const payload = await response.json() as Record<string, unknown>;
    if (typeof payload.error === "number") {
      const message = clean(payload.message) ?? "Last.fm returned an API error";
      throw new Error(`Last.fm API error ${payload.error}: ${message.slice(0, 160)}`);
    }
    return payload;
  }

  async searchTracks(query: string, signal?: AbortSignal): Promise<LastFmTrackCandidate[]> {
    const payload = await this.request("track.search", query, signal);
    const results = payload.results && typeof payload.results === "object"
      ? payload.results as Record<string, unknown> : {};
    const matches = results.trackmatches && typeof results.trackmatches === "object"
      ? results.trackmatches as Record<string, unknown> : {};
    const rows = Array.isArray(matches.track) ? matches.track : [];
    const retrievedAt = this.now().toISOString();

    return rows.flatMap((row): LastFmTrackCandidate[] => {
      if (!row || typeof row !== "object") return [];
      const item = row as Record<string, unknown>;
      const title = clean(item.name);
      const artist = clean(item.artist);
      if (!title || !artist) return [];
      return [{
        provider: "lastfm",
        title,
        artist,
        url: clean(item.url),
        mbid: clean(item.mbid),
        retrievedAt,
      }];
    });
  }

  async searchArtists(query: string, signal?: AbortSignal): Promise<LastFmArtistCandidate[]> {
    const payload = await this.request("artist.search", query, signal);
    const results = payload.results && typeof payload.results === "object"
      ? payload.results as Record<string, unknown> : {};
    const matches = results.artistmatches && typeof results.artistmatches === "object"
      ? results.artistmatches as Record<string, unknown> : {};
    const rows = Array.isArray(matches.artist) ? matches.artist : [];
    const retrievedAt = this.now().toISOString();

    return rows.flatMap((row): LastFmArtistCandidate[] => {
      if (!row || typeof row !== "object") return [];
      const item = row as Record<string, unknown>;
      const name = clean(item.name);
      if (!name) return [];
      return [{
        provider: "lastfm",
        name,
        url: clean(item.url),
        mbid: clean(item.mbid),
        retrievedAt,
      }];
    });
  }
}
