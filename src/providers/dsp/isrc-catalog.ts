import { MusicBrainzClient, normalizeIsrc } from "../musicbrainz/client.js";
import { SpotifyClient } from "../spotify/client.js";
import { normalizeSpotifyTrack } from "../spotify/normalize.js";
import { providerDecision } from "../provider-policy.js";
import type { CatalogMetadata } from "./catalog.js";
import { getDspCapability } from "./capabilities.js";

export interface IsrcProviderOutcome {
  provider: "musicbrainz" | "spotify";
  status: "recognized" | "partial" | "unavailable" | "not_configured";
  reason: string;
}

export interface IsrcCatalogLookup {
  isrc: string;
  metadata: CatalogMetadata[];
  outcomes: IsrcProviderOutcome[];
}

function platformFromUrl(value: string): string | null {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./,"");
    if (host === "open.spotify.com") return "spotify";
    if (host === "music.apple.com" || host === "itunes.apple.com") return "apple_music";
    if (host === "tidal.com" || host === "listen.tidal.com") return "tidal";
    if (host === "deezer.com") return "deezer";
    if (host === "music.youtube.com" || host === "youtube.com" || host === "youtu.be") return "youtube_music";
    if (host === "audiomack.com") return "audiomack";
    return null;
  } catch { return null; }
}
function musicBrainzMetadata(
  isrc: string,
  recordings: Awaited<ReturnType<MusicBrainzClient["lookupIsrc"]>>,
  retrievedAt: string,
): CatalogMetadata | null {
  if (!recordings.length) return null;
  const uniqueIdentity = recordings.length === 1;
  const recording = uniqueIdentity ? recordings[0] : null;
  // An ISRC may resolve to duplicate catalogue entries. Preserve only values
  // that agree across every candidate; never select the first result.
  const unanimous = (values: Array<string | null | undefined>): string | null => {
    const normalized = values.map(value => typeof value === "string" ? value.trim() : "");
    if (!normalized.length || normalized.some(value => !value)) return null;
    return normalized.every(value => value === normalized[0]) ? normalized[0]! : null;
  };
  const releaseCandidates = recording?.releases ?? [];
  const release = releaseCandidates.length === 1 ? releaseCandidates[0] : null;
  const recordingId = recording?.recordingId ?? null;
  const title = recording ? recording.title : unanimous(recordings.map(item => item.title));
  const artist = recording ? recording.artist : unanimous(recordings.map(item => item.artist));
  const linkedPlatformUrls = (recording?.externalUrls ?? []).filter(item => platformFromUrl(item.resource));
  const externalIds: Record<string,string> = recordingId ? { musicbrainz: recordingId } : {};
  for (const item of linkedPlatformUrls) {
    const platform = platformFromUrl(item.resource);
    if (platform && !externalIds[platform]) externalIds[platform] = item.resource;
  }
  return {
    platform: "musicbrainz",
    sourceUrl: `https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(isrc)}`,
    canonicalUrl: recordingId
      ? `https://musicbrainz.org/recording/${encodeURIComponent(recordingId)}`
      : `https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(isrc)}`,
    catalogId: recordingId,
    artist,
    title,
    album: release?.title ?? null,
    releaseDate: release?.date ?? null,
    isrc,
    upc: null,
    catalogPopularity: null,
    catalogPopularityScale: null,
    label: release?.label ?? null,
    genre: null,
    artworkUrl: null,
    previewUrl: null,
    externalIds,
    sonicProfile: null,
    raw: {
      provider: "musicbrainz",
      lookupType: "isrc",
      matchedRecordingCount: recordings.length,
      recordings,
      tags: recording?.tags ?? [],
      externalPlatformUrls: linkedPlatformUrls,
      releaseSelection: release ? "single_release_match" : "not_selected_ambiguous_or_unavailable",
      unanimousFields: { title: Boolean(title), artist: Boolean(artist) },
    },
    evidenceStatus: uniqueIdentity && title && artist ? "recognized" : "partial",
    retrievedAt,
    capabilities: getDspCapability("musicbrainz"),
  };
}

export async function collectIsrcCatalogMetadata(
  value: string,
  signal?: AbortSignal,
): Promise<IsrcCatalogLookup> {
  const isrc = value.trim().replace(/[\s-]/g, "").toUpperCase();
  const metadata: CatalogMetadata[] = [];
  const outcomes: IsrcProviderOutcome[] = [];

  const musicBrainzPolicy = providerDecision("musicbrainz");
  if (musicBrainzPolicy.enabled) {
    try {
      const recordings = await new MusicBrainzClient().lookupIsrc(isrc, signal);
      const retrievedAt = new Date().toISOString();
      const source = musicBrainzMetadata(isrc, recordings, retrievedAt);
      if (source) metadata.push(source);
      outcomes.push({
        provider: "musicbrainz",
        status: source?.evidenceStatus ?? "partial",
        reason: source
          ? recordings.length > 1
            ? "Multiple recording candidates returned; only title and artist fields that agree across every candidate were retained. Recording ID and release edition remain unresolved."
            : "MusicBrainz returned an ISRC recording match."
          : "MusicBrainz returned no recording for this ISRC.",
      });
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      outcomes.push({
        provider: "musicbrainz",
        status: "unavailable",
        reason: error instanceof Error ? error.message.slice(0, 240) : "MusicBrainz lookup failed.",
      });
    }
  } else {
    outcomes.push({ provider: "musicbrainz", status: "unavailable", reason: "MusicBrainz commercial-use authorization has not been verified; lookup is disabled by data policy." });
  }

  if (process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET && providerDecision("spotify").enabled) {
    try {
      const track = await new SpotifyClient().getTrackByIsrc(isrc, signal);
      if (track) {
        const sourceUrl = `https://api.spotify.com/v1/search?q=isrc%3A${encodeURIComponent(isrc)}&type=track`;
        const normalized = normalizeSpotifyTrack(sourceUrl, track);
        const source = {
          ...normalized,
          capabilities: getDspCapability("spotify"),
          raw: { ...(normalized.raw ?? {}), lookupType: "isrc" },
          retrievedAt: new Date().toISOString(),
        };
        metadata.push(source);
        outcomes.push({ provider: "spotify", status: source.evidenceStatus, reason: "Spotify returned a track for the supplied ISRC." });
      } else {
        outcomes.push({ provider: "spotify", status: "partial", reason: "Spotify returned no track for the supplied ISRC." });
      }
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      outcomes.push({
        provider: "spotify",
        status: "unavailable",
        reason: error instanceof Error ? error.message.slice(0, 240) : "Spotify ISRC lookup failed.",
      });
    }
  } else {
    outcomes.push({
      provider: "spotify",
      status: "not_configured",
      reason: "Spotify client credentials are not configured or provider policy is disabled.",
    });
  }

  return { isrc, metadata, outcomes };
}
