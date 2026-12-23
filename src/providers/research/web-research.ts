import { providerDecision } from "../provider-policy.js";

export type ExternalResearchSource = "wikipedia" | "lastfm";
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
  researchScope?: "recording_context" | "artist_context" | "genre_scene";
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
function isRelevantRecordingResult(pageTitle: string, summary: string, artist: string | null, title: string | null): boolean {
  const searchableText = pageTitle + " " + summary;
  return Boolean(artist && title && containsNormalizedPhrase(searchableText, artist)
    && containsNormalizedPhrase(searchableText, title));
}

function containsNormalizedPhrase(text: string, phrase: string): boolean {
  const haystack = " " + normalized(text) + " ";
  const needle = " " + normalized(phrase) + " ";
  return needle.trim().length > 0 && haystack.includes(needle);
}

/** A title-only match is not enough when an artist identity is available:
 * generic dictionary pages can share a song title. Require the named artist
 * to appear in the result title or summary before retaining it as context. */
export function isRelevantResearchResult(
  pageTitle: string,
  summary: string,
  artist: string | null,
  genre: string | null,
): boolean {
  const searchableText = pageTitle + " " + summary;
  if (artist) return containsNormalizedPhrase(searchableText, artist);
  return Boolean(genre && containsNormalizedPhrase(searchableText, genre));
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

/** Revalidate persisted research before it can re-enter a new audit report.
 * Older cache rows may predate researchScope and relevance filtering. */
export function isRelevantExternalResearchItem(
  item: unknown,
  input: { artist: string | null; title: string | null; genre: string | null },
): boolean {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const value = item as Record<string, unknown>;
  const pageTitle = clean(value.title, 180);
  const summary = clean(value.summary);
  const searchable = pageTitle + " " + summary;
  const scope = value.researchScope;
  const source = value.source;
  if (source === "wikipedia") {
    if (!validHttpUrl(value.sourceUrl) || !pageTitle || !summary) return false;
    if (scope === "recording_context") {
      return isRelevantRecordingResult(pageTitle, summary, input.artist, input.title);
    }
    if (scope === "artist_context") {
      return Boolean(input.artist && containsNormalizedPhrase(pageTitle, input.artist));
    }
    if (scope === "genre_scene") {
      return Boolean(input.genre && containsNormalizedPhrase(searchable, input.genre));
    }
    if (isRelevantRecordingResult(pageTitle, summary, input.artist, input.title)) return true;
    if (input.artist && containsNormalizedPhrase(pageTitle, input.artist)) return true;
    return Boolean(input.genre && containsNormalizedPhrase(pageTitle, input.genre));
  }
  if (source === "lastfm") {
    const url = validLastFmUrl(value.sourceUrl);
    if (!url || !input.artist || !input.title) return false;
    try {
      const path = decodeURIComponent(new URL(url).pathname.replace(/\\+/g, " "));
      return containsNormalizedPhrase(path, input.artist) && containsNormalizedPhrase(path, input.title);
    } catch { return false; }
  }
  return false;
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
  const shouldResearch = (source: ExternalResearchSource) => !input.sources || input.sources.includes(source);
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
            retrievedAt: now, use: "context_only", researchScope: "recording_context",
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

  if (shouldResearch("wikipedia") && providerDecision("wikipedia").enabled) {
    const seenWikipediaUrls = new Set<string>();
    let foundArtistContext = false;
    const runWikipediaSearch = async (
      query: string,
      scope: "recording_context" | "artist_context" | "genre_scene",
      limit: number,
    ): Promise<void> => {
      try {
        input.signal?.throwIfAborted();
        const searchUrl = new URL(WIKIPEDIA_API);
        searchUrl.searchParams.set("action", "query");
        searchUrl.searchParams.set("list", "search");
        searchUrl.searchParams.set("srsearch", query);
        searchUrl.searchParams.set("format", "json");
        searchUrl.searchParams.set("utf8", "1");
        searchUrl.searchParams.set("srlimit", String(limit));
        const searchResponse = await fetcher(searchUrl, { headers, signal: input.signal, redirect: "error" });
        if (!searchResponse.ok) throw new Error("Wikimedia search HTTP " + searchResponse.status);
        const searchPayload = await searchResponse.json() as { query?: { search?: Array<{ title?: string }> } };
        const pages = Array.isArray(searchPayload.query?.search) ? searchPayload.query!.search! : [];
        for (const page of pages.slice(0, limit)) {
          const pageTitle = clean(page.title, 180);
          if (!pageTitle) continue;
          const pageKey = normalized(pageTitle);
          const matchesArtist = Boolean(artist && pageKey.includes(normalized(artist)));
          const matchesTrack = Boolean(title && pageKey.includes(normalized(title)));
          const matchesGenre = Boolean(genreResearchEligible && genre && pageKey.includes(normalized(genre)));
          if (scope === "recording_context" && !matchesArtist && !matchesTrack) continue;
          if (scope === "artist_context" && !matchesArtist) continue;
          if (scope === "genre_scene" && !matchesGenre) continue;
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
            const resolvedTitle = clean(summary.title, 180) || pageTitle;
            if (!excerpt || !sourceUrl || summary.type === "disambiguation" || seenWikipediaUrls.has(sourceUrl)) continue;

            let researchScope: "recording_context" | "artist_context" | "genre_scene" = scope;
            if (scope === "recording_context") {
              if (isRelevantRecordingResult(resolvedTitle, excerpt, artist, title)) {
                researchScope = "recording_context";
              } else if (artist && containsNormalizedPhrase(pageTitle, artist)) {
                researchScope = "artist_context";
              } else {
                continue;
              }
            } else if (scope === "artist_context") {
              if (!artist || !containsNormalizedPhrase(pageTitle, artist)) continue;
              researchScope = "artist_context";
            } else if (!isRelevantResearchResult(resolvedTitle, excerpt, null, genreResearchEligible ? genre : null)) {
              continue;
            }

            seenWikipediaUrls.add(sourceUrl);
            if (researchScope === "artist_context") foundArtistContext = true;
            items.push({
              source: "wikipedia", sourceName: "Wikipedia",
              sourceUrl, title: resolvedTitle,
              summary: excerpt, sourceQuality: "secondary", confidence: 0.62,
              retrievedAt: now, use: "context_only", researchScope,
            });
          } catch (error) {
            if (input.signal?.aborted) throw input.signal.reason;
            limitations.push("A Wikimedia summary page could not be retrieved.");
          }
        }
      } catch (error) {
        if (input.signal?.aborted) throw input.signal.reason;
        limitations.push("Wikimedia " + scope.replace(/_/g, " ") + " research unavailable: "
          + (error instanceof Error ? error.message.slice(0, 100) : "request failed"));
      }
    };

    if (artist && title) await runWikipediaSearch([artist, title].join(" "), "recording_context", MAX_WIKIPEDIA_PAGES);
    if (artist && !foundArtistContext) await runWikipediaSearch(artist, "artist_context", 1);
    if (genreResearchEligible && genre) await runWikipediaSearch(genre + " music scene", "genre_scene", 2);
  } else if (shouldResearch("wikipedia")) {
    limitations.push("Wikimedia research is disabled by source policy.");
  }

  return {
    status: items.length === 0 ? "unavailable" : limitations.length ? "partial" : "available",
    query: { artist, title, genre },
    items: items.slice(0, 6),
    limitations,
  };
}
