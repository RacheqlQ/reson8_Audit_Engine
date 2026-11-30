import { providerDecision } from "../provider-policy.js";

export type ExternalResearchSource = "musicbrainz" | "wikipedia" | "lastfm";
export type ExternalResearchQuality = "community_catalog" | "secondary";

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
  query: { artist: string | null; title: string | null };
  items: ExternalResearchItem[];
  limitations: string[];
}

interface ResearchInput {
  artist: string | null;
  title: string | null;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  now?: () => Date;
  lastFmApiKey?: string;
  sources?: ExternalResearchSource[];
}

const MB_BASE = "https://musicbrainz.org/ws/2";
const WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php";
const WIKIPEDIA_SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/";
const MAX_SUMMARY_CHARS = 720;
const MAX_WIKIPEDIA_PAGES = 2;
let musicBrainzQueue: Promise<void> = Promise.resolve();
let musicBrainzLastRequestAt = 0;

async function acquireMusicBrainzSlot(signal?: AbortSignal): Promise<void> {
  const previous = musicBrainzQueue;
  let release!: () => void;
  musicBrainzQueue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try {
    signal?.throwIfAborted();
    const delay = Math.max(0, 1_000 - (Date.now() - musicBrainzLastRequestAt));
    if (delay > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delay);
        const abort = () => {
          clearTimeout(timer);
          reject(signal?.reason ?? new Error("MusicBrainz request aborted"));
        };
        signal?.addEventListener("abort", abort, { once: true });
        if (signal?.aborted) abort();
      });
    }
    signal?.throwIfAborted();
    musicBrainzLastRequestAt = Date.now();
  } finally {
    release();
  }
}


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
function unavailable(artist: string | null, title: string | null, status: ExternalResearchResult["status"], reason: string): ExternalResearchResult {
  return { status, query: { artist, title }, items: [], limitations: [reason] };
}

/**
 * Retrieves public, source-attributed artist/release context from MusicBrainz
 * and Wikimedia's documented APIs. This is not a general-purpose web scraper:
 * arbitrary page URLs, lyrics, comments, social posts and engagement counts
 * are deliberately excluded. Retrieved text is untrusted context, never proof
 * of audio quality, rights, commercial performance or audience demand.
 */
export async function researchArtistAndRelease(input: ResearchInput): Promise<ExternalResearchResult> {
  const artist = clean(input.artist, 160) || null;
  const title = clean(input.title, 160) || null;
  if (!artist) return unavailable(artist, title, "not_attempted", "No reconciled artist identity was available; external research was not attempted.");

  const fetcher = input.fetcher ?? fetch;
  const now = (input.now ?? (() => new Date()))().toISOString();
  const items: ExternalResearchItem[] = [];
  const limitations: string[] = [];
  const shouldResearch = (source: ExternalResearchSource) => !input.sources || input.sources.includes(source);
  const headers = { Accept: "application/json", "User-Agent": "Reson8AuditEngine/1.0 (https://reson8-audit-engine.onrender.com)" };

  if (shouldResearch("musicbrainz") && providerDecision("musicbrainz").enabled) {
    try {
    input.signal?.throwIfAborted();
    await acquireMusicBrainzSlot(input.signal);
    const mbUrl = new URL(MB_BASE + "/artist/");
    mbUrl.searchParams.set("query", 'artist:"' + artist.replace(/["\\]/g, " ") + '"');
    mbUrl.searchParams.set("fmt", "json");
    mbUrl.searchParams.set("limit", "3");
    const mbResponse = await fetcher(mbUrl, { headers, signal: input.signal, redirect: "error" });
    if (!mbResponse.ok) throw new Error("MusicBrainz artist search HTTP " + mbResponse.status);
    const payload = await mbResponse.json() as { artists?: Array<Record<string, unknown>> };
    const artists = Array.isArray(payload.artists) ? payload.artists : [];
    const exactMatches = artists.filter(row => normalized(clean(row.name, 160)) === normalized(artist));
    const exact = exactMatches.length === 1 ? exactMatches[0] : null;
    if (exact && typeof exact.id === "string") {
      const tags = Array.isArray(exact.tags) ? exact.tags.flatMap(tag => {
        if (!tag || typeof tag !== "object") return [];
        const row = tag as Record<string, unknown>;
        const name = clean(row.name, 60);
        return name ? [name] : [];
      }).slice(0, 8) : [];
      const descriptors = [
        clean(exact.type, 60), clean(exact.country, 60),
        clean(exact["life-span"] && typeof exact["life-span"] === "object"
          ? (exact["life-span"] as Record<string, unknown>).begin : "", 30),
        clean(exact.disambiguation, 120),
      ].filter(Boolean);
      items.push({
        source: "musicbrainz", sourceName: "MusicBrainz",
        sourceUrl: "https://musicbrainz.org/artist/" + encodeURIComponent(exact.id),
        title: "MusicBrainz artist record",
        summary: [...descriptors, ...(tags.length ? ["Community tags: " + tags.join(", ")] : [])].join(". ").slice(0, MAX_SUMMARY_CHARS),
        sourceQuality: "community_catalog", confidence: 0.78, retrievedAt: now, use: "context_only",
      });
    } else {
      limitations.push(exactMatches.length > 1
        ? "MusicBrainz returned multiple exact artist-name matches; identity was ambiguous and no record was used."
        : "MusicBrainz did not return an exact artist-name match; no approximate artist record was used.");
    }
  } catch (error) {
    if (input.signal?.aborted) throw input.signal.reason;
    limitations.push("MusicBrainz artist search unavailable: " + (error instanceof Error ? error.message.slice(0, 100) : "request failed"));
    }
  } else if (shouldResearch("musicbrainz")) {
    limitations.push("MusicBrainz research is disabled by source policy.");
  }

  const lastFmApiKey = input.lastFmApiKey ?? process.env.LASTFM_API_KEY;
  if (shouldResearch("lastfm") && lastFmApiKey && title && providerDecision("lastfm").enabled) {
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
        return {
          status: items.length === 0 ? "unavailable" : "partial",
          query: { artist, title }, items, limitations,
        };
      }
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
    } catch (error) {
      if (input.signal?.aborted) throw input.signal.reason;
      limitations.push("Last.fm track context unavailable: " + (error instanceof Error ? error.message.slice(0, 100) : "request failed"));
    }
  } else if (shouldResearch("lastfm") && lastFmApiKey && title) {
    limitations.push("Last.fm research is disabled by source policy.");
  }

  if (shouldResearch("wikipedia") && providerDecision("wikipedia").enabled) {
    try {
    input.signal?.throwIfAborted();
    const searchUrl = new URL(WIKIPEDIA_API);
    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("list", "search");
    searchUrl.searchParams.set("srsearch", [artist, title].filter(Boolean).join(" "));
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
      const matchesArtist = pageKey.includes(normalized(artist));
      const matchesTrack = Boolean(title && pageKey.includes(normalized(title)));
      if (!matchesArtist && !matchesTrack) continue;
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
    query: { artist, title },
    items: items.slice(0, 2 + MAX_WIKIPEDIA_PAGES),
    limitations,
  };
}
