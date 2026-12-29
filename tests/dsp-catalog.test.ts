import { afterEach, describe, expect, it, vi } from "vitest";
import { collectCatalogMetadata, detectDspPlatform } from "../src/providers/dsp/catalog.js";

describe("DSP catalog URL detection", () => {
  it("detects supported track hosts", () => {
    expect(detectDspPlatform("https://open.spotify.com/track/123")).toBe("spotify");
    expect(detectDspPlatform("https://music.apple.com/us/album/x/1?i=2")).toBe("apple_music");
    expect(detectDspPlatform("https://music.youtube.com/watch?v=abc")).toBe("youtube_music");
    expect(detectDspPlatform("https://www.youtube.com/watch?v=abc")).toBe("unknown");
    expect(detectDspPlatform("https://youtu.be/abc")).toBe("unknown");
    expect(detectDspPlatform("https://www.deezer.com/track/123")).toBe("deezer");
    expect(detectDspPlatform("https://tidal.com/browse/track/123")).toBe("tidal");
    expect(detectDspPlatform("https://audiomack.com/artist/song/track-title")).toBe("audiomack");
    expect(detectDspPlatform("https://soundcloud.com/artist/track-title")).toBe("soundcloud");
    expect(detectDspPlatform("https://music.amazon.com/albums/B0ABC12345")).toBe("amazon_music");
    expect(detectDspPlatform("https://www.boomplay.com/songs/123456")).toBe("boomplay");
    expect(detectDspPlatform("https://play.anghami.com/song/123456")).toBe("anghami");
    expect(detectDspPlatform("https://www.pandora.com/artist/example/123")).toBe("pandora");
    expect(detectDspPlatform("https://www.qobuz.com/album/example/123")).toBe("qobuz");
    expect(detectDspPlatform("https://www.napster.com/artist/example/album/123")).toBe("napster");
    expect(detectDspPlatform("https://www.joox.com/song/abc")).toBe("joox");
    expect(detectDspPlatform("https://music.163.com/song?id=123")).toBe("netease");
    expect(detectDspPlatform("https://music.yandex.com/album/123/track/456")).toBe("yandex_music");
    expect(detectDspPlatform("https://artist.bandcamp.com/track/example")).toBe("bandcamp");
    expect(detectDspPlatform("https://www.shazam.com/song/123/example")).toBe("shazam");
    expect(detectDspPlatform("https://y.qq.com/song/123")).toBe("qq_music");
    expect(detectDspPlatform("https://www.kugou.com/song/123")).toBe("kugou");
    expect(detectDspPlatform("https://www.kuwo.cn/play_detail/123")).toBe("kuwo");
    expect(detectDspPlatform("https://gaana.com/song/example")).toBe("gaana");
    expect(detectDspPlatform("https://www.jiosaavn.com/song/example")).toBe("jiosaavn");
    expect(detectDspPlatform("https://wynk.in/music/song/example")).toBe("wynk");
    expect(detectDspPlatform("https://www.mixcloud.com/artist/show")).toBe("mixcloud");
    expect(detectDspPlatform("https://vk.com/music/album/123")).toBe("vk_music");
    expect(detectDspPlatform("https://vk.com/artist")).toBe("unknown");
  });


  it("accepts additional DSP links without inventing unavailable catalogue metadata", async () => {
    const urls = [
      ["https://soundcloud.com/artist/track-title", "soundcloud"],
      ["https://music.amazon.com/albums/B0ABC12345", "amazon_music"],
      ["https://www.boomplay.com/songs/123456", "boomplay"],
      ["https://play.anghami.com/song/123456", "anghami"],
      ["https://www.pandora.com/artist/example/123", "pandora"],
      ["https://www.qobuz.com/album/example/123", "qobuz"],
      ["https://www.napster.com/artist/example/album/123", "napster"],
      ["https://www.joox.com/song/abc", "joox"],
      ["https://music.163.com/song?id=123", "netease"],
      ["https://music.yandex.com/album/123/track/456", "yandex_music"],
      ["https://artist.bandcamp.com/track/example", "bandcamp"],
      ["https://www.shazam.com/song/123/example", "shazam"],
      ["https://y.qq.com/song/123", "qq_music"],
      ["https://www.kugou.com/song/123", "kugou"],
      ["https://www.kuwo.cn/play_detail/123", "kuwo"],
      ["https://gaana.com/song/example", "gaana"],
      ["https://www.jiosaavn.com/song/example", "jiosaavn"],
      ["https://wynk.in/music/song/example", "wynk"],
      ["https://vk.com/music/album/123", "vk_music"],
    ] as const;
    for (const [url, platform] of urls) {
      const result = await collectCatalogMetadata(url);
      expect(result.platform).toBe(platform);
      expect(result.evidenceStatus).toBe("partial");
      expect(result.raw.catalogLookup).toMatchObject({ status: "recognized_link_adapter_pending", platform });
      expect(result.title).toBeNull();
      expect(result.isrc).toBeNull();
      expect(result.retrievedAt).toBeUndefined();
    }
  });

  it("resolves a Mixcloud cloudcast and preserves show-level metric meaning", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe("https://api.mixcloud.com/stunixx/night-vibes/");
      return new Response(JSON.stringify({
        key: "/stunixx/night-vibes/",
        name: "Night Vibes",
        url: "https://www.mixcloud.com/stunixx/night-vibes/",
        play_count: 1200,
        listener_count: 420,
        favorite_count: 35,
        tags: [{ name: "Afrobeats" }],
        user: {
          key: "/stunixx/", username: "stunixx", name: "Stunixx",
          follower_count: 250, listen_count: 8000, cloudcast_count: 12,
        },
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const result = await collectCatalogMetadata("https://www.mixcloud.com/stunixx/night-vibes/");
      expect(result).toMatchObject({
        platform: "mixcloud",
        artist: "Stunixx",
        title: "Night Vibes",
        genre: "Afrobeats",
        evidenceStatus: "recognized",
        raw: {
          mixcloudMetrics: {
            playCount: 1200,
            listenerCount: 420,
            uploader: { followerCount: 250, listenCount: 8000 },
          },
        },
      });
      expect(result.retrievedAt).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects unsupported or unsafe URLs and TIDAL playlists", async () => {
    expect(detectDspPlatform("http://open.spotify.com/track/123")).toBe("unknown");
    expect(detectDspPlatform("https://example.com/track/123")).toBe("unknown");
    expect(detectDspPlatform("https://user:pass@open.spotify.com/track/123")).toBe("unknown");
    await expect(collectCatalogMetadata("https://www.youtube.com.evil.com/watch?v=abc")).rejects.toThrow("Unsupported DSP or catalog URL");
    await expect(collectCatalogMetadata("https://www.youtube.com/watch?v=abc")).rejects.toThrow("Unsupported DSP or catalog URL");
    await expect(collectCatalogMetadata("https://youtu.be/abc")).rejects.toThrow("Unsupported DSP or catalog URL");
    await expect(collectCatalogMetadata("https://tidal.com/playlist/406948b1-a8d4-493d-9672-90df47580540"))
      .rejects.toThrow("TIDAL playlist URLs are not supported for single-track audits");
  });
});

describe("authorized catalogue calls without per-provider opt-in flags", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.AUDIOMACK_CONSUMER_KEY;
    delete process.env.AUDIOMACK_CONSUMER_SECRET;
    delete process.env.APPLE_MUSIC_DEVELOPER_TOKEN;
    delete process.env.APPLE_MUSIC_STOREFRONT;
  });

  it("calls Apple Music, YouTube Music oEmbed and Deezer when their implemented public endpoints are available", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("itunes.apple.com/lookup")) {
        return new Response(JSON.stringify({ resultCount: 1, results: [{ kind: "song", trackId: 67890, trackName: "Apple Track", artistName: "Apple Artist" }] }), { status: 200 });
      }
      if (url.includes("youtube.com/oembed")) {
        return new Response(JSON.stringify({ title: "YouTube Music Track", author_name: "YouTube Artist" }), { status: 200 });
      }
      if (url.includes("api.deezer.com/track/")) {
        return new Response(JSON.stringify({ id: 98765, title: "Deezer Track", artist: { name: "Deezer Artist" }, album: { title: "Deezer Album" }, link: "https://www.deezer.com/track/98765" }), { status: 200 });
      }
      throw new Error("Unexpected catalogue request: " + url);
    });
    vi.stubGlobal("fetch", fetchMock);

    const apple = await collectCatalogMetadata("https://music.apple.com/ng/album/song/12345?i=67890");
    const youtube = await collectCatalogMetadata("https://music.youtube.com/watch?v=youtube-123");
    const deezer = await collectCatalogMetadata("https://www.deezer.com/track/98765");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(apple).toMatchObject({ platform: "apple_music", title: "Apple Track", artist: "Apple Artist", evidenceStatus: "recognized" });
    expect(youtube).toMatchObject({ platform: "youtube_music", title: "YouTube Music Track", artist: "YouTube Artist", evidenceStatus: "recognized" });
    expect(deezer).toMatchObject({ platform: "deezer", title: "Deezer Track", artist: "Deezer Artist", evidenceStatus: "recognized" });
    for (const result of [apple, youtube, deezer]) {
      expect(result.raw).not.toHaveProperty("providerPolicy");
    expect(result.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(Number.isFinite(Date.parse(result.retrievedAt!))).toBe(true);
      expect(result.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(Number.isFinite(Date.parse(result.retrievedAt!))).toBe(true);
    }
  });

  it("uses Apple Music catalog metadata to retrieve the track ISRC when a developer token is configured", async () => {
    process.env.APPLE_MUSIC_DEVELOPER_TOKEN = "test-apple-developer-token";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toContain("/v1/catalog/ng/songs/67890");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-apple-developer-token");
      return new Response(JSON.stringify({ data: [{ id: "67890", type: "songs", attributes: {
        name: "Apple Track", artistName: "Apple Artist", albumName: "Apple Album",
        releaseDate: "2025-08-24", genreNames: ["Afro Soul"], isrc: "NGABC2500001",
        url: "https://music.apple.com/ng/song/apple-track/67890",
      } }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await collectCatalogMetadata("https://music.apple.com/ng/album/song/12345?i=67890");

    expect(result).toMatchObject({
      platform: "apple_music", title: "Apple Track", artist: "Apple Artist",
      album: "Apple Album", isrc: "NGABC2500001", releaseDate: "2025-08-24",
      evidenceStatus: "recognized",
    });
    expect(result.externalIds.apple_music).toBe("67890");
    expect(result.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(Number.isFinite(Date.parse(result.retrievedAt!))).toBe(true);
  });

  it("calls Audiomack official signed Data API with credentials and no provider enable flag", async () => {
    process.env.AUDIOMACK_CONSUMER_KEY = "consumer-key";
    process.env.AUDIOMACK_CONSUMER_SECRET = "consumer-secret";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ results: {
      id: "audiomack-123", type: "song", title: "Audiomack Track", artist: "Audiomack Artist",
      album: "Audiomack Album", genre: "Afrobeats", uploader: { name: "Audiomack Artist" },
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await collectCatalogMetadata("https://audiomack.com/artist/song/track-title");

    expect(fetchMock).toHaveBeenCalledOnce();
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization).toContain("OAuth ");
    expect(result).toMatchObject({ platform: "audiomack", title: "Audiomack Track", artist: "Audiomack Artist", evidenceStatus: "recognized" });
    expect(result.raw).not.toHaveProperty("providerPolicy");
  });

  it("reports missing Audiomack credentials as configuration, not policy denial", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(collectCatalogMetadata("https://audiomack.com/artist/song/track-title"))
      .rejects.toThrow("Audiomack official API credentials are not configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
