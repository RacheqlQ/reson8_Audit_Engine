export interface ListenBrainzArtistMetrics {
  provider: "listenbrainz";
  artistMbid: string;
  artistName: string | null;
  totalListenCount: number;
  topListenerSampleSize: number;
  range: string;
  fromTimestamp: number | null;
  toTimestamp: number | null;
  lastUpdatedTimestamp: number | null;
  sourceUrl: string;
  retrievedAt: string;
  metricMeaning: "listenbrainz_community_listens_not_dsp_streams_or_unique_audience";
}

type Fetcher = typeof fetch;
type StatsRange = "all_time" | "year" | "month" | "week" | "this_week" | "this_month" | "this_year" | "half_yearly" | "quarter";

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const count = (value: unknown): number | null => {
  const parsed = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};
const timestamp = (value: unknown): number | null => {
  const parsed = count(value);
  return parsed !== null && parsed > 0 ? parsed : null;
};

export class ListenBrainzClient {
  constructor(
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async artistStats(artistMbid: string, range: StatsRange = "all_time", signal?: AbortSignal): Promise<ListenBrainzArtistMetrics | null> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(artistMbid)) {
      throw new Error("A valid MusicBrainz artist ID is required");
    }
    const url = new URL("https://api.listenbrainz.org/1/stats/artist/" + encodeURIComponent(artistMbid) + "/listeners");
    url.searchParams.set("range", range);
    const response = await this.fetcher(url, {
      headers: { Accept: "application/json", "User-Agent": "Reson8AuditEngine/1.0 (https://reson8-audit-engine.onrender.com)" },
      signal,
      redirect: "error",
    });
    if (response.status === 204) return null;
    if (!response.ok) throw new Error("ListenBrainz artist statistics failed with HTTP " + response.status);
    const payload = object(object(await response.json()).payload);
    const totalListenCount = count(payload.total_listen_count);
    if (totalListenCount === null) return null;
    const listeners = Array.isArray(payload.listeners) ? payload.listeners : [];
    return {
      provider: "listenbrainz",
      artistMbid,
      artistName: clean(payload.artist_name),
      totalListenCount,
      // The API returns named top listeners. Reson8 deliberately discards those identities
      // and retains only the size of the returned sample, not a unique-listener estimate.
      topListenerSampleSize: listeners.length,
      range: clean(payload.range) ?? range,
      fromTimestamp: timestamp(payload.from_ts),
      toTimestamp: timestamp(payload.to_ts),
      lastUpdatedTimestamp: timestamp(payload.last_updated),
      sourceUrl: url.toString(),
      retrievedAt: this.now().toISOString(),
      metricMeaning: "listenbrainz_community_listens_not_dsp_streams_or_unique_audience",
    };
  }
}
