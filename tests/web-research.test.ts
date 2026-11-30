import { afterEach, describe, expect, it, vi } from "vitest";
import { researchArtistAndRelease } from "../src/providers/research/web-research.js";

afterEach(() => vi.restoreAllMocks());

describe("A&R external research", () => {
  it("retrieves bounded MusicBrainz and Wikipedia context with source URLs and quality labels", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        artists: [{ id: "mb-artist-1", name: "Test Artist", country: "NG", disambiguation: "Nigerian singer", tags: [{ name: "afrobeats", count: 12 }] }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        query: { search: [{ title: "Test Artist", snippet: "Artist background" }, { title: "Example Album", snippet: "Album context" }] },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Test Artist", extract: "A concise, sourced artist biography.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Test_Artist" } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        title: "Example Album", extract: "A concise release-context summary.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Example_Album" } },
      }), { status: 200 }));

    const result = await researchArtistAndRelease({
      artist: "Test Artist", title: "Example Song", fetcher: fetcher as typeof fetch,
    });

    expect(result.status).toBe("available");
    expect(result.items).toHaveLength(3);
    expect(result.items[0]).toMatchObject({
      source: "musicbrainz", sourceUrl: "https://musicbrainz.org/artist/mb-artist-1",
      sourceQuality: "high", use: "context_only",
    });
    expect(result.items[1]).toMatchObject({
      source: "wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Test_Artist",
      sourceQuality: "secondary", use: "context_only",
    });
    expect(result.items.every(item => item.retrievedAt && item.confidence > 0 && item.confidence <= 1)).toBe(true);
    expect(JSON.stringify(result)).not.toContain("Artist background");
  });

  it("returns an explicit unavailable state rather than inventing research when sources fail", async () => {
    const result = await researchArtistAndRelease({
      artist: "Unknown Artist", title: "Unknown Track",
      fetcher: vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 })) as typeof fetch,
    });
    expect(result.status).toBe("unavailable");
    expect(result.items).toEqual([]);
  });

  it("does not research when artist identity is missing or conflicted", async () => {
    const fetcher = vi.fn();
    const result = await researchArtistAndRelease({ artist: null, title: "Unknown Track", fetcher: fetcher as typeof fetch });
    expect(result.status).toBe("not_attempted");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
