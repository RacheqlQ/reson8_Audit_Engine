export type DspTrackPlatform =
  | "spotify" | "apple_music" | "deezer" | "tidal" | "youtube_music" | "audiomack"
  | "soundcloud" | "amazon_music" | "boomplay" | "anghami" | "pandora" | "qobuz"
  | "napster" | "joox" | "netease" | "qq_music" | "kugou" | "kuwo" | "gaana"
  | "jiosaavn" | "wynk" | "mixcloud" | "vk_music" | "yandex_music" | "bandcamp" | "shazam";

export interface NormalizedDspTrackLink {
  platform: DspTrackPlatform;
  catalogId: string;
  canonicalUrl: string;
}

const TRACK_HOSTS: Readonly<Record<string, DspTrackPlatform>> = Object.freeze({
  "open.spotify.com": "spotify",
  "play.spotify.com": "spotify",
  "music.apple.com": "apple_music",
  "geo.music.apple.com": "apple_music",
  "itunes.apple.com": "apple_music",
  "www.deezer.com": "deezer",
  "deezer.com": "deezer",
  "tidal.com": "tidal",
  "listen.tidal.com": "tidal",
  "music.youtube.com": "youtube_music",
  "audiomack.com": "audiomack",
  "www.audiomack.com": "audiomack",
  "soundcloud.com": "soundcloud",
  "www.soundcloud.com": "soundcloud",
  "m.soundcloud.com": "soundcloud",
  "music.amazon.com": "amazon_music",
  "music.amazon.co.uk": "amazon_music",
  "boomplay.com": "boomplay",
  "www.boomplay.com": "boomplay",
  "anghami.com": "anghami",
  "www.anghami.com": "anghami",
  "play.anghami.com": "anghami",
  "pandora.com": "pandora",
  "www.pandora.com": "pandora",
  "qobuz.com": "qobuz",
  "www.qobuz.com": "qobuz",
  "napster.com": "napster",
  "www.napster.com": "napster",
  "joox.com": "joox",
  "www.joox.com": "joox",
  "music.163.com": "netease",
  "y.qq.com": "qq_music",
  "kugou.com": "kugou",
  "www.kugou.com": "kugou",
  "kuwo.cn": "kuwo",
  "www.kuwo.cn": "kuwo",
  "gaana.com": "gaana",
  "www.gaana.com": "gaana",
  "jiosaavn.com": "jiosaavn",
  "www.jiosaavn.com": "jiosaavn",
  "wynk.in": "wynk",
  "www.wynk.in": "wynk",
  "mixcloud.com": "mixcloud",
  "www.mixcloud.com": "mixcloud",
  "vk.com": "vk_music",
  "music.vk.com": "vk_music",
  "music.yandex.com": "yandex_music",
  "music.yandex.ru": "yandex_music",
  "shazam.com": "shazam",
  "www.shazam.com": "shazam",
});

const RESERVED_SOUNDCLOUD_PATHS = new Set(["sets", "likes", "reposts", "stream", "discover"]);

function platformForHost(hostname: string): DspTrackPlatform | null {
  const host = hostname.toLowerCase();
  return TRACK_HOSTS[host] ?? (host.endsWith(".bandcamp.com") ? "bandcamp" : null);
}

function requireTrackId(value: string | null | undefined): string {
  const id = value?.trim() ?? "";
  if (!id || id.length > 160 || !/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error("Only individual DSP track links are supported");
  }
  return id;
}

function unwrapPastedUrl(input: string): string {
  const value = input.trim();
  const markdown = value.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/i);
  if (markdown) return markdown[2];
  const angle = value.match(/^<([^<>]+)>$/);
  return angle ? angle[1].trim() : value;
}

function afterSegment(segments: string[], names: string[]): string | null {
  for (const name of names) {
    const index = segments.indexOf(name);
    if (index >= 0 && segments[index + 1]) return segments[index + 1];
  }
  return null;
}

function normalizeOne(input: string): NormalizedDspTrackLink {
  if (typeof input !== "string" || input.length > 2048) {
    throw new Error("DSP track URL is invalid");
  }

  let url: URL;
  try {
    url = new URL(unwrapPastedUrl(input));
  } catch {
    throw new Error("DSP track URL is invalid");
  }

  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("DSP URL must be a credential-free HTTPS link on a supported host");
  }

  const host = url.hostname.toLowerCase();
  const platform = platformForHost(host);
  if (!platform) throw new Error("Unsupported DSP or catalog URL");

  const segments = url.pathname.split("/").filter(Boolean);
  let catalogId: string;
  let canonicalUrl: string;

  switch (platform) {
    case "spotify": {
      const index = segments.indexOf("track");
      catalogId = requireTrackId(index >= 0 ? segments[index + 1] : null);
      canonicalUrl = "https://open.spotify.com/track/" + catalogId;
      break;
    }
    case "apple_music": {
      const songIndex = segments.indexOf("song");
      const albumIndex = segments.indexOf("album");
      const isSongPath = songIndex >= 0 && (albumIndex < 0 || songIndex < albumIndex);
      const pathStorefront = segments[0] && /^[a-z]{2}(?:-[a-z]{2})?$/i.test(segments[0]) ? segments[0].toLowerCase() : null;
      const queryStorefront = url.searchParams.get("country");
      const storefront = pathStorefront
        ?? (queryStorefront && /^[a-z]{2}$/i.test(queryStorefront) ? queryStorefront.toLowerCase() : "us");

      if (isSongPath) {
        const firstSongPart = segments[songIndex + 1];
        const trackId = /^\d+$/.test(firstSongPart ?? "") ? firstSongPart : segments[songIndex + 2];
        catalogId = requireTrackId(trackId);
        if (!/^\d+$/.test(catalogId)) {
          throw new Error("Apple Music song URLs must contain a numeric track ID");
        }
        const trackQuery = url.searchParams.get("i");
        if (trackQuery && (!/^\d+$/.test(trackQuery) || trackQuery !== catalogId)) {
          throw new Error("Apple Music song URL contains conflicting track identifiers");
        }
        const songPath = segments.slice(songIndex).join("/");
        canonicalUrl = "https://music.apple.com/" + storefront + "/" + songPath;
        break;
      }

      const albumId = albumIndex >= 0 ? segments[albumIndex + 2] : null;
      if (!albumId || !/^\d+$/.test(albumId)) {
        throw new Error("Apple Music requires an individual track URL, not an album or collection link");
      }
      const trackId = url.searchParams.get("i");
      if (!trackId || !/^\d+$/.test(trackId)) {
        throw new Error("Apple Music album links identify a collection. Submit a track-specific song URL or include ?i={trackId}.");
      }
      catalogId = requireTrackId(trackId);
      const slug = segments[albumIndex + 1] && !/^\d+$/.test(segments[albumIndex + 1]) ? segments[albumIndex + 1] : "track";
      canonicalUrl = "https://music.apple.com/" + storefront + "/album/" + slug + "/" + albumId + "?i=" + catalogId;
      break;
    }
    case "deezer": {
      const index = segments.indexOf("track");
      catalogId = requireTrackId(index >= 0 ? segments[index + 1] : null);
      canonicalUrl = "https://www.deezer.com/track/" + catalogId;
      break;
    }
    case "tidal": {
      const index = segments.indexOf("track");
      catalogId = requireTrackId(index >= 0 ? segments[index + 1] : null);
      canonicalUrl = "https://tidal.com/browse/track/" + catalogId;
      break;
    }
    case "audiomack": {
      if (!(segments.length === 2 || (segments.length === 3 && segments[1] === "song"))) {
        throw new Error("Only individual DSP track links are supported");
      }
      const artistSlug = requireTrackId(segments[0]);
      const trackSlug = requireTrackId(segments[1] === "song" ? segments[2] : segments[1]);
      catalogId = artistSlug + "/" + trackSlug;
      canonicalUrl = "https://audiomack.com/" + artistSlug + "/song/" + trackSlug;
      break;
    }
    case "youtube_music": {
      if (host !== "music.youtube.com" || url.pathname !== "/watch") {
        throw new Error("Only individual YouTube Music track links are supported");
      }
      catalogId = requireTrackId(url.searchParams.get("v"));
      canonicalUrl = "https://music.youtube.com/watch?v=" + catalogId;
      break;
    }
    case "soundcloud": {
      if (segments.length !== 2 || RESERVED_SOUNDCLOUD_PATHS.has(segments[1].toLowerCase())) {
        throw new Error("Only individual SoundCloud track links are supported");
      }
      const artistSlug = requireTrackId(segments[0]);
      const trackSlug = requireTrackId(segments[1]);
      catalogId = artistSlug + "/" + trackSlug;
      canonicalUrl = "https://" + host + "/" + artistSlug + "/" + trackSlug;
      break;
    }
    case "amazon_music": {
      const index = segments.indexOf("tracks");
      catalogId = requireTrackId(index >= 0 ? segments[index + 1] : null);
      if (!/^(?:B0|amzn1\.)/i.test(catalogId)) {
        throw new Error("Amazon Music track URLs must contain a track identifier");
      }
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "boomplay":
    case "anghami": {
      catalogId = requireTrackId(afterSegment(segments, ["song", "songs", "track"]));
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "pandora": {
      const songIndex = segments.indexOf("song");
      if (songIndex < 0 || !segments[songIndex + 1]) {
        throw new Error("Only individual Pandora song links are supported");
      }
      const last = segments[segments.length - 1];
      catalogId = requireTrackId(/^\d+$/.test(last ?? "") ? last : segments[songIndex + 1]);
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "qobuz":
    case "napster":
    case "joox":
    case "yandex_music": {
      const markers = platform === "joox" ? ["song", "single"] : ["track"];
      catalogId = requireTrackId(afterSegment(segments, markers));
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "netease": {
      const queryId = url.searchParams.get("id");
      catalogId = requireTrackId(queryId ?? afterSegment(segments, ["song"]));
      canonicalUrl = "https://music.163.com/song?id=" + encodeURIComponent(catalogId);
      break;
    }
    case "qq_music": {
      catalogId = requireTrackId(afterSegment(segments, ["songDetail", "song"]));
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "kugou": {
      catalogId = requireTrackId(afterSegment(segments, ["song"]) ?? segments[segments.length - 1]);
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "kuwo": {
      catalogId = requireTrackId(afterSegment(segments, ["play_detail", "playDetail"]));
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "gaana":
    case "jiosaavn":
    case "wynk": {
      const songIndex = segments.indexOf("song");
      catalogId = requireTrackId(songIndex >= 0 ? segments[segments.length - 1] : null);
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "mixcloud": {
      if (segments.length !== 2) throw new Error("Only individual Mixcloud cloudcasts are supported");
      const creator = requireTrackId(segments[0]);
      const cloudcast = requireTrackId(segments[1]);
      catalogId = creator + "/" + cloudcast;
      canonicalUrl = "https://" + host + "/" + creator + "/" + cloudcast + "/";
      break;
    }
    case "vk_music": {
      if (!url.pathname.startsWith("/music/")) throw new Error("Only individual VK Music track links are supported");
      catalogId = requireTrackId(segments[1]);
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "bandcamp": {
      const index = segments.indexOf("track");
      catalogId = requireTrackId(index >= 0 ? segments[index + 1] : null);
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    case "shazam": {
      const index = segments.indexOf("song");
      catalogId = requireTrackId(index >= 0 ? segments[index + 1] : null);
      canonicalUrl = url.origin + url.pathname;
      break;
    }
    default:
      throw new Error("Unsupported DSP or catalog URL");
  }

  return { platform, catalogId, canonicalUrl };
}

export function normalizeDspTrackLinks(inputs: readonly string[]): NormalizedDspTrackLink[] {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new Error("Provide at least one DSP track link");
  }
  if (inputs.length > 8) {
    throw new Error("A maximum of 8 DSP track links is allowed");
  }

  const unique = new Map<string, NormalizedDspTrackLink>();
  const platformTrack = new Map<DspTrackPlatform, string>();
  for (const input of inputs) {
    const link = normalizeOne(input);
    const priorTrack = platformTrack.get(link.platform);
    if (priorTrack && priorTrack !== link.catalogId) {
      throw new Error("Only one distinct track per DSP platform is allowed in a single audit");
    }
    platformTrack.set(link.platform, link.catalogId);
    const key = link.platform + ":" + link.catalogId;
    if (!unique.has(key)) unique.set(key, link);
  }
  return [...unique.values()];
}
