export interface MusicBrainzContributorCredit {
  name: string;
  role: string;
  artistId: string | null;
  source: "musicbrainz";
  sourceUrl: string;
  recordingId: string;
  retrievedAt: string;
}

type Fetcher = typeof fetch;
const clean = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? value as Record<string, unknown> : {};

export class MusicBrainzCreditsClient {
  constructor(
    private readonly fetcher: Fetcher = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async lookupRecordingCredits(recordingId: string, signal?: AbortSignal): Promise<MusicBrainzContributorCredit[]> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordingId)) {
      throw new Error("A valid MusicBrainz recording ID is required");
    }
    const url = new URL("https://musicbrainz.org/ws/2/recording/" + encodeURIComponent(recordingId));
    url.searchParams.set("inc", "artist-rels+work-rels");
    url.searchParams.set("fmt", "json");
    const response = await this.fetcher(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Reson8AuditEngine/1.0 (https://reson8-audit-engine.onrender.com)",
      },
      signal,
      redirect: "error",
    });
    if (!response.ok) throw new Error("MusicBrainz recording credits failed with HTTP " + response.status);
    const payload = object(await response.json());
    const retrievedAt = this.now().toISOString();
    const sourceUrl = "https://musicbrainz.org/recording/" + encodeURIComponent(recordingId);
    const relations = Array.isArray(payload.relations) ? payload.relations : [];
    const unique = new Map<string, MusicBrainzContributorCredit>();
    for (const relationValue of relations) {
      const relation = object(relationValue);
      const artist = object(relation.artist);
      const name = clean(artist.name);
      const role = clean(relation.type);
      if (!name || !role) continue;
      const artistId = clean(artist.id);
      const key = [name.toLowerCase(), role.toLowerCase(), artistId ?? ""].join("|");
      if (unique.has(key)) continue;
      unique.set(key, {
        name, role, artistId, source: "musicbrainz", sourceUrl,
        recordingId, retrievedAt,
      });
    }
    return [...unique.values()];
  }
}
