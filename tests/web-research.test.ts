import { afterEach, describe, expect, it, vi } from "vitest";
import { isRelevantExternalResearchItem, researchArtistAndRelease } from "../src/providers/research/web-research.js";

afterEach(() => vi.restoreAllMocks());

describe("A&R external research", () => {
  it("rejects stale cached dictionary pages that match only the track title, not the artist", () => {
    const dictionaryPage = {
      source: "wikipedia", sourceName: "Wikipedia",
      sourceUrl: "https://en.wikipedia.org/wiki/Human_nature",
      title: "Human nature",
      summary: "Human nature comprises fundamental dispositions and characteristics, including ways of thinking, feeling and acting.",
      sourceQuality: "secondary", confidence: 0.62,
      retrievedAt: "2026-12-23T12:32:13.897Z", use: "context_only",
    };
    expect(isRelevantExternalResearchItem(dictionaryPage, {
      artist: "Michael Jackson", title: "Human Nature", genre: null,
    })).toBe(false);
  });

  it("retains cached recording context only when both artist and track title are supported", () => {
    const recordingPage = {
      source: "wikipedia", sourceName: "Wikipedia",
      sourceUrl: "https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)",
      title: "Human Nature (Michael Jackson song)",
      summary: "Human Nature is a song performed by Michael Jackson and appears on Thriller.",
      sourceQuality: "secondary", confidence: 0.62,
      retrievedAt: "2026-12-23T12:32:13.897Z", use: "context_only",
    };
    expect(isRelevantExternalResearchItem(recordingPage, {
      artist: "Michael Jackson", title: "Human Nature", genre: null,
    })).toBe(true);
  });

  it("retrieves bounded Wikimedia context with canonical source URLs and quality labels", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        query: { search: [{ title: "Test Artist", snippet: "Artist background" }, { title: "Example Song", snippet: "Track context" }] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Test Artist", extract: "A concise, sourced artist biography.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Test_Artist" } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Example Song", extract: "A concise track-context summary for Test Artist's recording.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Example_Song" } },
      }), { status: 200 }));

    const result = await researchArtistAndRelease({
      artist: "Test Artist", title: "Example Song", fetcher: fetcher as typeof fetch, lastFmApiKey: "",
    });

    expect(result.status).toBe("available");
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      source: "wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Test_Artist",
      sourceQuality: "secondary", use: "context_only",
    });
    expect(result.items[1]).toMatchObject({
      source: "wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Example_Song",
      sourceQuality: "secondary", use: "context_only",
    });
    expect(result.items.every(item => item.retrievedAt && item.confidence > 0 && item.confidence <= 1)).toBe(true);
    expect(JSON.stringify(result)).not.toContain("Artist background");
  });

  it("rejects same-title dictionary results and separately retrieves artist context", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        query: { search: [
          { title: "Human Nature (Michael Jackson song)" },
          { title: "Human nature" },
        ] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Human Nature (Michael Jackson song)",
        extract: "Human Nature is a song by Michael Jackson from the Thriller album.",
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)" } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Human nature",
        extract: "Human nature comprises the fundamental dispositions and characteristics of people.",
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Human_nature" } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        query: { search: [{ title: "Michael Jackson" }] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Michael Jackson",
        extract: "Michael Jackson was an American singer, songwriter and dancer.",
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Michael_Jackson" } },
      }), { status: 200 }));

    const result = await researchArtistAndRelease({
      artist: "Michael Jackson", title: "Human Nature",
      fetcher: fetcher as typeof fetch, lastFmApiKey: "",
    });

    expect(result.items).toHaveLength(2);
    expect(result.items.some(item => item.researchScope === "recording_context"
      && item.sourceUrl === "https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)")).toBe(true);
    expect(result.items.some(item => item.researchScope === "artist_context"
      && item.sourceUrl === "https://en.wikipedia.org/wiki/Michael_Jackson")).toBe(true);
    expect(result.items.some(item => item.sourceUrl.endsWith("/Human_nature"))).toBe(false);
  });

  it("revalidates legacy cached pages against the current artist and recording identity", () => {
    const identity = { artist: "Michael Jackson", title: "Human Nature", genre: "Pop" };
    const matchedSong = {
      source: "wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Human_Nature_(Michael_Jackson_song)",
      title: "Human Nature (Michael Jackson song)",
      summary: "Human Nature is a song performed by Michael Jackson.",
    };
    const artistProfile = {
      source: "wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Michael_Jackson",
      title: "Michael Jackson", summary: "Michael Jackson was an American singer and songwriter.",
    };
    const dictionary = {
      source: "wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Human_nature",
      title: "Human nature", summary: "Human nature comprises the fundamental dispositions of people.",
    };
    expect(isRelevantExternalResearchItem(matchedSong, identity)).toBe(true);
    expect(isRelevantExternalResearchItem(artistProfile, identity)).toBe(true);
    expect(isRelevantExternalResearchItem(dictionary, identity)).toBe(false);
    expect(isRelevantExternalResearchItem({
      ...matchedSong, sourceUrl: "https://example.com/Human_Nature_(Michael_Jackson_song)",
    }, identity)).toBe(false);
  });

  it("returns an explicit unavailable state rather than inventing research when sources fail", async () => {
    const result = await researchArtistAndRelease({
      artist: "Unknown Artist", title: "Unknown Track", lastFmApiKey: "",
      fetcher: vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 })) as typeof fetch,
    });
    expect(result.status).toBe("unavailable");
    expect(result.items).toEqual([]);
  });


  it("uses Last.fm community tags without importing its audience or play-count metrics", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        track: { name: "Example Song", artist: { name: "Test Artist" }, url: "https://www.last.fm/music/Test+Artist/_/Example+Song", toptags: { tag: [{ name: "alt-R&B" }, { name: "Afrobeats" }] }, listeners: "999999", playcount: "888888" },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { search: [] } }), { status: 200 }));
    const result = await researchArtistAndRelease({
      artist: "Test Artist", title: "Example Song", lastFmApiKey: "test-key",
      fetcher: fetcher as typeof fetch,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      source: "lastfm", sourceQuality: "community_catalog",
      summary: "Community-applied track tags: alt-R&B, Afrobeats",
    });
    expect(JSON.stringify(result)).not.toMatch(/999999|888888|listeners|playcount/i);
  });

  it("continues Wikipedia research when Last.fm returns a mismatched track", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        track: { name: "Different Song", artist: { name: "Another Artist" }, toptags: { tag: [{ name: "pop" }] } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        query: { search: [{ title: "Test Artist" }] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Test Artist", extract: "Independent artist background.",
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Test_Artist" } },
      }), { status: 200 }));
    const result = await researchArtistAndRelease({
      artist: "Test Artist", title: "Example Song", lastFmApiKey: "test-key",
      fetcher: fetcher as typeof fetch,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].source).toBe("wikipedia");
    expect(result.limitations.some(item => item.includes("exact artist-and-track match"))).toBe(true);
  });

  it("does not research when artist identity is missing or conflicted", async () => {
    const fetcher = vi.fn();
    const result = await researchArtistAndRelease({ artist: null, title: "Unknown Track", fetcher: fetcher as typeof fetch });
    expect(result.status).toBe("not_attempted");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("researches a specific genre scene without requiring a reconciled artist identity", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "en.wikipedia.org" && url.pathname === "/w/api.php") {
        return new Response(JSON.stringify({ query: { search: [{ title: "Amapiano" }] } }), { status: 200 });
      }
      return new Response(JSON.stringify({
        title: "Amapiano",
        extract: "Amapiano is a style of house music that emerged in South Africa.",
        content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Amapiano" } },
        type: "standard",
      }), { status: 200 });
    });
    const result = await researchArtistAndRelease({
      artist: null, title: null, genre: "Amapiano",
      fetcher: fetcher as typeof fetch, lastFmApiKey: "",
    });
    expect(result.status).toBe("available");
    expect(result.query.genre).toBe("Amapiano");
    expect(result.items.some(item => item.sourceUrl === "https://en.wikipedia.org/wiki/Amapiano")).toBe(true);
    expect(result.items.some(item => item.researchScope === "genre_scene")).toBe(true);
    expect(result.items.every(item => item.use === "context_only")).toBe(true);
  });

  it("does not launch genre-only research from an uninformative broad Pop tag", async () => {
    const fetcher = vi.fn();
    const result = await researchArtistAndRelease({
      artist: null, title: null, genre: "Pop",
      fetcher: fetcher as typeof fetch, lastFmApiKey: "",
    });
    expect(result.status).toBe("not_attempted");
    expect(fetcher).not.toHaveBeenCalled();
  });

});
