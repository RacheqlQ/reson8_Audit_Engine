import { providerDecision } from "../provider-policy.js";

export type ExternalResearchSource = "wikipedia" | "lastfm" | "musicbrainz";
export type ExternalResearchQuality = "community_catalog" | "secondary" | "catalog_record";

export interface ExternalResearchItem {
  source: ExternalResearchSource;
  sourceName: string;
  sourceUrl: string;
  title: string;
  summary: string;
  sourceQuality: ExternalResearchQuality;
  confidence: number;
  retrievedAt: string;
  use: "context_only";
}

export interface ExternalResearchResult {
  status: "available" | "partial" | "unavailable" | "not_attempted";
  cacheStatus?: "hit" | "miss";
  query: { artist: string | null; title: string | null; genre?: string | null };
  items: ExternalResearchItem[];
  limitations: string[];
}

interface ResearchInput {
  artist: string | null;
  title: string | null;
  genre?: string | null;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  now?: () => Date;
  lastFmApiKey?: string;
  sources?: ExternalResearchSource[];
}

const WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php";
const WIKIPEDIA_SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/";
const MAX_SUMMARY_CHARS = 720;
const MAX_WIKIPEDIA_PAGES = 2;
function clean(value: unknown, max = MAX_SUMMARY_CHARS): string {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, " ").replace(/&(?:amp|quot|#39|lt|gt);/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function normalized(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function validHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "en.wikipedia.org" || url.hostname.endsWith(".wikipedia.org")) ? url.toString() : null;
  } catch { return null; }
}
function validLastFmUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "www.last.fm" || url.hostname === "last.fm")
      ? url.toString() : null;
  } catch { return null; }
}
function unavailable(artist: string | null, title: string | null, genre: string | null, status: ExternalResearchResult["status"], reason: string): ExternalResearchResult {
  return { status, query: { artist, title, genre }, items: [], limitations: [reason] };
}

/**
 * Retrieves public, source-attributed artist/release context from documented
 * Wikimedia APIs and optional Last.fm community tags. This is not a general-purpose web scraper:
 * arbitrary page URLs, lyrics, comments, social posts and engagement counts
 * are deliberately excluded. Retrieved text is untrusted context, never proof
 * of audio quality, rights, commercial performance or audience demand.
 */
export async function researchArtistAndRelease(input: ResearchInput): Promise<ExternalResearchResult> {
  const artist = clean(input.artist, 160) || null;
  const title = clean(input.title, 160) || null;
  const genre = clean(input.genre, 100) || null;
  const genreResearchEligible = Boolean(genre && !/^(?:pop|popular music|music)$/i.test(genre));
  if (!artist && !genreResearchEligible) return unavailable(artist, title, genre, "not_attempted", "No reconciled artist identity or sufficiently specific genre cue was available; external research was not attempted.");

  const fetcher = input.fetcher ?? fetch;
  const now = (input.now ?? (() => new Date()))().toISOString();
  const items: ExternalResearchItem[] = [];
  const limitations: string[] = [];
  const shouldResearch = (source: ExternalResearchSource) => input.sources ? input.sources.includes(source) : source !== "musicbrainz";
  const headers = { Accept: "application/json", "User-Agent": "Reson8AuditEngine/1.0 (https://reson8-audit-engine.onrender.com)" };

  const lastFmApiKey = input.lastFmApiKey ?? process.env.LASTFM_API_KEY;
  if (shouldResearch("lastfm") && artist && lastFmApiKey && title && providerDecision("lastfm").enabled) {
    try {
      input.signal?.throwIfAborted();
      const lastFmUrl = new URL("https://ws.audioscrobbler.com/2.0/");
      lastFmUrl.searchParams.set("method", "track.getInfo");
      lastFmUrl.searchParams.set("api_key", lastFmApiKey);
      lastFmUrl.searchParams.set("format", "json");
      lastFmUrl.searchParams.set("artist", artist);
      lastFmUrl.searchParams.set("track", title);
      const response = await fetcher(lastFmUrl, { headers: { Accept: "application/json" }, signal: input.signal, redirect: "error" });
      if (!response.ok) throw new Error("Last.fm track context HTTP " + response.status);
      const payload = await response.json() as {
        track?: {
          name?: string;
          url?: string;
          artist?: { name?: string } | string;
          toptags?: { tag?: Array<{ name?: string }> };
        };
      };
      const returnedArtist = typeof payload.track?.artist === "string"
        ? payload.track.artist
        : payload.track?.artist?.name ?? "";
      if (normalized(clean(payload.track?.name, 160)) !== normalized(title)
        || normalized(clean(returnedArtist, 160)) !== normalized(artist)) {
        limitations.push("Last.fm did not return an exact artist-and-track match; its tags were excluded.");
      } else {
        const lastFmTrackUrl = validLastFmUrl(payload.track?.url);
        const tags = Array.isArray(payload.track?.toptags?.tag)
          ? payload.track!.toptags!.tag!.flatMap(tag => {
              const name = clean(tag?.name, 60);
              return name ? [name] : [];
            }).slice(0, 8)
          : [];
        if (tags.length && lastFmTrackUrl) {
          items.push({
            source: "lastfm", sourceName: "Last.fm",
            sourceUrl: lastFmTrackUrl,
            title: "Community track tags",
            summary: "Community-applied track tags: " + tags.join(", "),
            sourceQuality: "community_catalog", confidence: 0.58,
            retrievedAt: now, use: "context_only",
          });
        } else {
          limitations.push("Last.fm returned no usable community tags or canonical track URL for this artist and track.");
        }
      }
    } catch (error) {
      if (input.signal?.aborted) throw input.signal.reason;
      limitations.push("Last.fm track context unavailable: " + (error instanceof Error ? error.message.slice(0, 100) : "request failed"));
    }
  } else if (shouldResearch("lastfm") && lastFmApiKey && title && artist) {
    limitations.push("Last.fm research is disabled by source policy.");
  }

  // MusicBrainz is used only to compare exact recording/version catalogue
  // candidates after artist and title reconciliation. It never supplies
  // uploaded-master section boundaries or overrides audio-derived timing.
  if (shouldResearch("musicbrainz") && artist && title && providerDecision("musicbrainz").enabled) {
    try {
      input.signal?.throwIfAborted();
      const musicBrainzUrl = new URL("https://musicbrainz.org/ws/2/recording/");
      musicBrainzUrl.searchParams.set("query", 'recording:"' + title + '" AND artist:"' + artist + '"');
      musicBrainzUrl.searchParams.set("fmt", "json");
      musicBrainzUrl.searchParams.set("limit", "5");
      const response = await fetcher(musicBrainzUrl, {
        headers: { ...headers, Accept: "application/json" }, signal: input.signal, redirect: "error",
      });
      if (!response.ok) throw new Error("MusicBrainz recording search HTTP " + response.status);
      const payload = await response.json() as {
        recordings?: Array<{
          id?: string; title?: string; length?: number; disambiguation?: string;
          "artist-credit"?: Array<{ name?: string; artist?: { name?: string } } | string>;
          releases?: Array<{ title?: string; date?: string; status?: string; country?: string }>;
        }>;
      };
      const candidates = Array.isArray(payload.recordings) ? payload.recordings : [];
      const matched = candidates.filter(recording => {
        const recordingTitle = normalized(clean(recording.title, 180));
        const artistCredits = (recording["artist-credit"] ?? []).flatMap(credit =>
          typeof credit === "string" ? [clean(credit, 160)] :
            [clean(credit.artist?.name ?? credit.name, 160)].filter(Boolean));
        return recordingTitle === normalized(title) && artistCredits.some(name => normalized(name) === normalized(artist));
      }).slice(0, 3);
      for (const recording of matched) {
        if (!recording.id || !/^[0-9a-f-]{36}$/i.test(recording.id)) continue;
        const duration = typeof recording.length === "number" && Number.isFinite(recording.length) && recording.length > 0
          ? Math.floor(recording.length / 1000) : null;
        const durationText = duration === null ? "" : " Catalogue duration " + Math.floor(duration / 60) + ":" + String(duration % 60).padStart(2, "0") + ".";
        const releases = (recording.releases ?? []).flatMap(release => {
          const name = clean(release.title, 120);
          return name ? [name + (release.date ? " (" + clean(release.date, 20) + ")" : "")] : [];
        }).slice(0, 3);
        const detail = clean(recording.disambiguation, 180);
        items.push({
          source: "musicbrainz", sourceName: "MusicBrainz",
          sourceUrl: "https://musicbrainz.org/recording/" + recording.id,
          title: clean(recording.title, 180) || title,
          summary: "Exact artist/title recording candidate." + durationText
            + (detail ? " Version note: " + detail + "." : "")
            + (releases.length ? " Associated releases: " + releases.join("; ") + "." : ""),
          sourceQuality: "catalog_record", confidence: 0.82,
          retrievedAt: now, use: "context_only",
        });
      }
      if (!matched.length) limitations.push("MusicBrainz returned no exact artist-and-title recording/version match; candidate versions were not inferred.");
    } catch (error) {
      if (input.signal?.aborted) throw input.signal.reason;
      limitations.push("MusicBrainz recording/version research unavailable: " + (error instanceof Error ? error.message.slice(0, 100) : "request failed"));
    }
  }

  if (shouldResearch("wikipedia") && providerDecision("wikipedia").enabled) {
    try {
    input.signal?.throwIfAborted();
    const searchUrl = new URL(WIKIPEDIA_API);
    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("list", "search");
    searchUrl.searchParams.set("srsearch", artist ? [artist, title].filter(Boolean).join(" ") : genre + " music scene");
    searchUrl.searchParams.set("format", "json");
    searchUrl.searchParams.set("utf8", "1");
    searchUrl.searchParams.set("srlimit", String(MAX_WIKIPEDIA_PAGES));
    const searchResponse = await fetcher(searchUrl, { headers, signal: input.signal, redirect: "error" });
    if (!searchResponse.ok) throw new Error("Wikimedia search HTTP " + searchResponse.status);
    const searchPayload = await searchResponse.json() as { query?: { search?: Array<{ title?: string }> } };
    const pages = Array.isArray(searchPayload.query?.search) ? searchPayload.query!.search! : [];
    for (const page of pages.slice(0, MAX_WIKIPEDIA_PAGES)) {
      const pageTitle = clean(page.title, 180);
      if (!pageTitle) continue;
      const pageKey = normalized(pageTitle);
      const matchesArtist = Boolean(artist && pageKey.includes(normalized(artist)));
      const matchesTrack = Boolean(title && pageKey.includes(normalized(title)));
      const matchesGenre = Boolean(genreResearchEligible && genre && pageKey.includes(normalized(genre)));
      if (!matchesArtist && !matchesTrack && !matchesGenre) continue;
      input.signal?.throwIfAborted();
      try {
        const summaryResponse = await fetcher(WIKIPEDIA_SUMMARY + encodeURIComponent(pageTitle), {
          headers, signal: input.signal, redirect: "error",
        });
        if (!summaryResponse.ok) continue;
        const summary = await summaryResponse.json() as {
          title?: string; extract?: string; content_urls?: { desktop?: { page?: string } };
          type?: string; description?: string;
        };
        const excerpt = clean(summary.extract);
        const sourceUrl = validHttpUrl(summary.content_urls?.desktop?.page);
        if (!excerpt || !sourceUrl || summary.type === "disambiguation") continue;
        items.push({
          source: "wikipedia", sourceName: "Wikipedia",
          sourceUrl, title: clean(summary.title, 180) || pageTitle,
          summary: excerpt, sourceQuality: "secondary", confidence: 0.62,
          retrievedAt: now, use: "context_only",
        });
      } catch (error) {
        if (input.signal?.aborted) throw input.signal.reason;
        limitations.push("A Wikimedia summary page could not be retrieved.");
      }
    }
  } catch (error) {
    if (input.signal?.aborted) throw input.signal.reason;
    limitations.push("Wikimedia artist/release context search unavailable: " + (error instanceof Error ? error.message.slice(0, 100) : "request failed"));
    }
  } else if (shouldResearch("wikipedia")) {
    limitations.push("Wikimedia research is disabled by source policy.");
  }

  return {
    status: items.length === 0 ? "unavailable" : limitations.length ? "partial" : "available",
    query: { artist, title, genre },
    items: items.slice(0, 2 + MAX_WIKIPEDIA_PAGES),
    limitations,
  };
}
