import { afterEach, describe, expect, it, vi } from "vitest";
import { researchArtistAndRelease } from "../src/providers/research/web-research.js";

afterEach(() => vi.restoreAllMocks());

describe("A&R external research", () => {
  it("retrieves bounded Wikimedia context with canonical source URLs and quality labels", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        query: { search: [{ title: "Test Artist", snippet: "Artist background" }, { title: "Example Song", snippet: "Track context" }] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Test Artist", extract: "A concise, sourced artist biography.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Test_Artist" } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Example Song", extract: "A concise track-context summary.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Example_Song" } },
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
  it("retrieves exact recording-version candidates without treating them as arrangement timings", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("musicbrainz.org");
      return new Response(JSON.stringify({
        recordings: [{
          id: "12345678-1234-4234-8234-123456789abc",
          title: "Human Nature",
          length: 245000,
          disambiguation: "album version",
          "artist-credit": [{ name: "Michael Jackson", artist: { name: "Michael Jackson" } }],
          releases: [{ title: "Thriller", date: "1982-11-30" }],
        }],
      }), { status: 200 });
    });
    const result = await researchArtistAndRelease({
      artist: "Michael Jackson", title: "Human Nature",
      sources: ["musicbrainz"], fetcher: fetcher as typeof fetch, lastFmApiKey: "",
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      source: "musicbrainz", sourceQuality: "catalog_record", use: "context_only",
      sourceUrl: "https://musicbrainz.org/recording/12345678-1234-4234-8234-123456789abc",
    });
    expect(result.items[0]?.summary).toContain("Catalogue duration 4:05");
    expect(result.items[0]?.summary).toContain("album version");
    expect(result.items[0]?.summary).toContain("Thriller (1982-11-30)");
    expect(result.items[0]?.summary).not.toMatch(/section boundary|Verse|Chorus|arrangement timing/i);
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
