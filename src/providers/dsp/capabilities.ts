import type { DspPlatform } from "./catalog.js";

export type CapabilityEvidence =
  | "direct_catalogue_adapter"
  | "public_catalogue_api"
  | "public_channel_indicators"
  | "community_metrics"
  | "vendor_aggregated"
  | "artist_authorized_export"
  | "public_playlist_metadata"
  | "pending_authorized_capture"
  | "link_recognition_only"
  | "not_publicly_available";

export interface DspCapability {
  catalogue: CapabilityEvidence;
  artistProfile: CapabilityEvidence;
  credits: CapabilityEvidence;
  streamCounts: CapabilityEvidence;
  audienceEngagement: CapabilityEvidence;
  audienceGeography: CapabilityEvidence;
  playlistPlacements: CapabilityEvidence;
  revenue: CapabilityEvidence;
  notes: string;
}

const unavailable = "not_publicly_available" as const;
const pending = "pending_authorized_capture" as const;
const linkOnly = "link_recognition_only" as const;
const artistExport = "artist_authorized_export" as const;
const vendor = "vendor_aggregated" as const;
const playlistPublic = "public_playlist_metadata" as const;

/**
 * Evidence coverage is deliberately separate from URL recognition and from
 * provider availability. A capability value describes the kind of evidence
 * that may be collected; it is not a claim that a live account or endpoint is
 * configured. Runtime provider policy and the returned evidence record remain
 * authoritative for each audit.
 */
export const DSP_CAPABILITY_REGISTRY = {
  spotify: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_catalogue_api",
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: playlistPublic,
    revenue: artistExport,
    notes: "Public catalogue metadata is integrated. Spotify Web API artist followers/popularity fields were removed in the February 2026 changelog; do not interpret absent values as zero. Spotify for Artists data requires an authorised export or approved access.",
  },
  apple_music: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_catalogue_api",
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Apple Music catalogue metadata is integrated. Catalogue charts and artist-library resources are not stream counts; private performance data requires authorised Apple Music for Artists evidence.",
  },
  youtube_music: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_channel_indicators",
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Public YouTube channel subscriber and view indicators are not YouTube Music stream counts. Channel matching must remain identity-checked; private analytics require owner-authorised YouTube Analytics evidence.",
  },
  deezer: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_catalogue_api",
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Public track metadata is integrated. Do not infer artist streams or audience from track metadata; use authorised Deezer for Creators or distributor evidence where available.",
  },
  tidal: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_catalogue_api",
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Public track metadata is integrated. Private artist performance and audience evidence requires authorised TIDAL artist or distributor reporting.",
  },
  audiomack: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_catalogue_api",
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Track metadata is integrated. Public counters, when returned, must retain their exact object and metric meaning; do not promote them to cross-platform stream totals.",
  },
  soundcloud: {
    catalogue: pending,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Link recognition is not a working catalogue or analytics adapter. OAuth/app registration and applicable account permissions are required; no access restrictions are bypassed.",
  },
  amazon_music: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only in the current integration. Artist performance requires authorised Amazon Music for Artists or distributor evidence.",
  },
  boomplay: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  anghami: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. Private performance data requires artist-authorised Anghami reporting.",
  },
  pandora: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. Pandora AMP or distributor reporting is required for private artist performance evidence.",
  },
  qobuz: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or artist analytics adapter is claimed.",
  },
  napster: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. Private reporting requires authorised provider or distributor evidence.",
  },
  joox: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  netease: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  qq_music: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  kugou: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  kuwo: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  gaana: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  jiosaavn: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  wynk: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  mixcloud: {
    catalogue: "direct_catalogue_adapter",
    artistProfile: "public_catalogue_api",
    credits: pending,
    streamCounts: "community_metrics",
    audienceEngagement: "community_metrics",
    audienceGeography: unavailable,
    playlistPlacements: unavailable,
    revenue: artistExport,
    notes: "Public show/cloudcast metadata and uploader counters are integrated. Cloudcast plays, listens and favourites are not DSP music streams or listener demographics.",
  },
  vk_music: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  yandex_music: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: pending,
    revenue: artistExport,
    notes: "Recognised links only. No live catalogue or private analytics adapter is claimed.",
  },
  bandcamp: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: artistExport,
    audienceEngagement: artistExport,
    audienceGeography: artistExport,
    playlistPlacements: unavailable,
    revenue: "artist_authorized_export",
    notes: "Recognised links only. Artist-authorised Bandcamp sales reports can evidence direct-to-fan revenue; they are not streaming counts.",
  },
  shazam: {
    catalogue: linkOnly,
    artistProfile: pending,
    credits: pending,
    streamCounts: unavailable,
    audienceEngagement: pending,
    audienceGeography: unavailable,
    playlistPlacements: unavailable,
    revenue: unavailable,
    notes: "Recognised links only. Shazam recognition or chart rank is not a stream count, listener count or revenue figure.",
  },
  musicbrainz: {
    catalogue: "public_catalogue_api",
    artistProfile: "public_catalogue_api",
    credits: "public_catalogue_api",
    streamCounts: unavailable,
    audienceEngagement: unavailable,
    audienceGeography: unavailable,
    playlistPlacements: unavailable,
    revenue: unavailable,
    notes: "Open contributor and release-credit records support identity and human review; database credits are not proof of contractual rights or royalty splits.",
  },
  unknown: {
    catalogue: unavailable,
    artistProfile: unavailable,
    credits: unavailable,
    streamCounts: unavailable,
    audienceEngagement: unavailable,
    audienceGeography: unavailable,
    playlistPlacements: unavailable,
    revenue: unavailable,
    notes: "No provider identity or evidence source has been established.",
  },
} as const satisfies Record<DspPlatform, DspCapability>;

export function getDspCapability(platform: DspPlatform): DspCapability {
  return DSP_CAPABILITY_REGISTRY[platform];
}

export function getDspEvidenceGaps(platform: DspPlatform): Array<keyof Omit<DspCapability, "notes">> {
  const capability = getDspCapability(platform);
  return ([
    "catalogue",
    "artistProfile",
    "credits",
    "streamCounts",
    "audienceEngagement",
    "audienceGeography",
    "playlistPlacements",
    "revenue",
  ] as const).filter((key) =>
    capability[key] === "link_recognition_only"
    || capability[key] === "pending_authorized_capture"
    || capability[key] === "not_publicly_available"
  );
}
