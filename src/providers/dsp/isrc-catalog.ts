import { MusicBrainzClient, normalizeIsrc } from "../musicbrainz/client.js";
import { SpotifyClient } from "../spotify/client.js";
import { normalizeSpotifyTrack } from "../spotify/normalize.js";
import { providerDecision } from "../provider-policy.js";
import type { CatalogMetadata } from "./catalog.js";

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
function consensusText(values: readonly (string | null)[]): string | null {
  if (!values.length || values.some(value => typeof value !== "string" || !value.trim())) return null;
  const normalized = values.map(value => value!.trim().replace(/\\s+/g, " ").toLocaleLowerCase());
  if (new Set(normalized).size !== 1) return null;
  return values[0]!.trim().replace(/\\s+/g, " ");
}

function consensusReleaseField(
  recordings: Awaited<ReturnType<MusicBrainzClient["lookupIsrc"]>>,
  field: "title" | "date" | "label",
): string | null {
  if (recordings.some(recording => recording.releases.length === 0)) return null;
  return consensusText(recordings.flatMap(recording => recording.releases.map(release => release[field])));
}

export function buildMusicBrainzIsrcMetadata(
  isrc: string,
  recordings: Awaited<ReturnType<MusicBrainzClient["lookupIsrc"]>>,
  retrievedAt: string,
): CatalogMetadata | null {
  if (!recordings.length) return null;
  const uniqueIdentity = recordings.length === 1;
  const recording = uniqueIdentity ? recordings[0] : null;
  const recordingId = recording?.recordingId ?? null;
  // An ambiguous ISRC can still yield useful fields when every returned
  // recording independently agrees. Never select one candidate arbitrarily.
  const title = uniqueIdentity ? recording?.title ?? null : consensusText(recordings.map(item => item.title));
  const artist = uniqueIdentity ? recording?.artist ?? null : consensusText(recordings.map(item => item.artist));
  const album = uniqueIdentity
    ? recording?.releases.length === 1 ? recording.releases[0]?.title ?? null : null
    : consensusReleaseField(recordings, "title");
  const releaseDate = uniqueIdentity
    ? recording?.releases.length === 1 ? recording.releases[0]?.date ?? null : null
    : consensusReleaseField(recordings, "date");
  const label = uniqueIdentity
    ? recording?.releases.length === 1 ? recording.releases[0]?.label ?? null : null
    : consensusReleaseField(recordings, "label");
  const linkedPlatformUrls = (recording?.externalUrls ?? []).filter(item => platformFromUrl(item.resource));
  const externalIds: Record<string,string> = recordingId ? { musicbrainz: recordingId } : {};
  for (const item of linkedPlatformUrls) {
    const platform = platformFromUrl(item.resource);
    if (platform && !externalIds[platform]) externalIds[platform] = item.resource;
  }
  const releaseSelected = uniqueIdentity && recording?.releases.length === 1;
  return {
    platform: "musicbrainz",
    sourceUrl: `https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(isrc)}`,
    canonicalUrl: recordingId
      ? `https://musicbrainz.org/recording/${encodeURIComponent(recordingId)}`
      : `https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(isrc)}`,
    catalogId: recordingId,
    artist,
    title,
    album,
    releaseDate,
    isrc,
    upc: null,
    catalogPopularity: null,
    catalogPopularityScale: null,
    label,
    genre: null,
    artworkUrl: null,
    previewUrl: null,
    externalIds,
    sonicProfile: null,
    raw: {
      provider: "musicbrainz",
      matchedRecordingCount: recordings.length,
      recordings,
      tags: [...new Set(recordings.flatMap(item => item.tags))],
      externalPlatformUrls: linkedPlatformUrls,
      releaseSelection: releaseSelected ? "single_release_match"
        : uniqueIdentity ? "not_selected_ambiguous_or_unavailable"
        : "candidate_consensus_only",
    },
    evidenceStatus: uniqueIdentity && title && artist ? "recognized" : "partial",
    retrievedAt,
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
      const source = buildMusicBrainzIsrcMetadata(isrc, recordings, retrievedAt);
      if (source) metadata.push(source);
      outcomes.push({
        provider: "musicbrainz",
        status: source?.evidenceStatus ?? "partial",
        reason: source
          ? recordings.length > 1
            ? "Multiple recording candidates returned; ambiguous fields were withheld."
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
        const source = { ...normalizeSpotifyTrack(sourceUrl, track), retrievedAt: new Date().toISOString() };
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
