export interface MusicBrainzReleaseEvidence {
  releaseId: string;
  title: string | null;
  date: string | null;
  label: string | null;
  releaseGroupId: string | null;
  tags: string[];
}

export interface MusicBrainzRecordingEvidence {
  recordingId: string;
  title: string | null;
  artist: string | null;
  releases: MusicBrainzReleaseEvidence[];
  tags: string[];
  externalUrls: Array<{ relationType: string | null; resource: string }>;
  source: "musicbrainz";
}

const API_BASE = "https://musicbrainz.org/ws/2";
const DEFAULT_CONTACT = "https://reson8-audit-engine.onrender.com";

function musicBrainzUserAgent(): string {
  const configuredContact = process.env.MUSICBRAINZ_CONTACT?.trim();
  const contact = configuredContact && !/[\r\n]/.test(configuredContact)
    ? configuredContact
    : DEFAULT_CONTACT;
  return `Reson8AuditEngine/1.0 (${contact})`;
}
const ISRC_PATTERN = /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/;

let requestQueue: Promise<void> = Promise.resolve();
let lastRequestStartedAt = 0;

export function normalizeIsrc(value: string): string {
  const normalized = value.trim().replace(/[\s-]/g, "").toUpperCase();
  if (!ISRC_PATTERN.test(normalized)) {
    throw new Error("A valid 12-character ISRC is required");
  }
  return normalized;
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function firstLabel(release: Record<string, unknown>): string | null {
  const labelInfo = Array.isArray(release["label-info"]) ? release["label-info"] : [];
  for (const item of labelInfo) {
    if (!item || typeof item !== "object") continue;
    const label = (item as Record<string, unknown>).label;
    if (!label || typeof label !== "object") continue;
    const name = stringValue((label as Record<string, unknown>).name);
    if (name) return name;
  }
  return null;
}

function artistName(recording: Record<string, unknown>): string | null {
  const credits = Array.isArray(recording["artist-credit"]) ? recording["artist-credit"] : [];
  const names = credits.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const credit = entry as Record<string, unknown>;
    const name = stringValue(credit.name)
      ?? (credit.artist && typeof credit.artist === "object"
        ? stringValue((credit.artist as Record<string, unknown>).name)
        : null);
    return name ? [name] : [];
  });
  return names.length ? names.join("") : null;
}

function normalizeRecording(value: unknown): MusicBrainzRecordingEvidence | null {
  if (!value || typeof value !== "object") return null;
  const recording = value as Record<string, unknown>;
  const recordingId = stringValue(recording.id);
  if (!recordingId) return null;
  const releases = (Array.isArray(recording.releases) ? recording.releases : [])
    .flatMap((entry): MusicBrainzReleaseEvidence[] => {
      if (!entry || typeof entry !== "object") return [];
      const release = entry as Record<string, unknown>;
      const releaseId = stringValue(release.id);
      if (!releaseId) return [];
      const releaseGroup = release["release-group"] && typeof release["release-group"] === "object"
        ? release["release-group"] as Record<string, unknown> : {};
      return [{
        releaseId,
        title: stringValue(release.title),
        date: stringValue(release.date),
        label: firstLabel(release),
        releaseGroupId: stringValue(releaseGroup.id),
        tags: (Array.isArray(release.tags) ? release.tags : []).flatMap(tag => {
          if (!tag || typeof tag !== "object") return [];
          const name = stringValue((tag as Record<string, unknown>).name);
          return name ? [name] : [];
        }),
      }];
    });
  const tags = (Array.isArray(recording.tags) ? recording.tags : []).flatMap(tag => {
    if (!tag || typeof tag !== "object") return [];
    const name = stringValue((tag as Record<string, unknown>).name);
    return name ? [name] : [];
  });
  const externalUrls = (Array.isArray(recording.relations) ? recording.relations : []).flatMap(relation => {
    if (!relation || typeof relation !== "object") return [];
    const item = relation as Record<string, unknown>;
    const url = item.url && typeof item.url === "object" ? item.url as Record<string, unknown> : {};
    const resource = stringValue(url.resource);
    if (!resource || !/^https:\/\//i.test(resource)) return [];
    return [{ relationType: stringValue(item.type), resource }];
  });
  return {
    recordingId,
    title: stringValue(recording.title),
    artist: artistName(recording),
    releases,
    tags,
    externalUrls,
    source: "musicbrainz",
  };
}

async function acquireRateLimitSlot(signal?: AbortSignal): Promise<void> {
  const previous = requestQueue;
  let release!: () => void;
  requestQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    signal?.throwIfAborted();
    const delay = Math.max(0, 1_000 - (Date.now() - lastRequestStartedAt));
    if (delay > 0) {
      await new Promise<void>((resolve, reject) => {
        const cleanup = () => signal?.removeEventListener("abort", abort);
        const timer = setTimeout(() => {
          cleanup();
          resolve();
        }, delay);
        const abort = () => {
          clearTimeout(timer);
          cleanup();
          reject(signal?.reason ?? new Error("MusicBrainz request aborted"));
        };
        signal?.addEventListener("abort", abort, { once: true });
        if (signal?.aborted) abort();
      });
    }
    signal?.throwIfAborted();
    lastRequestStartedAt = Date.now();
  } finally {
    release();
  }
}

async function lookupReleaseLabel(releaseId: string, signal?: AbortSignal): Promise<string | null> {
  await acquireRateLimitSlot(signal);
  const url = new URL(`${API_BASE}/release/${encodeURIComponent(releaseId)}`);
  url.searchParams.set("inc", "labels");
  url.searchParams.set("fmt", "json");
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": musicBrainzUserAgent(),
    },
    signal,
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`MusicBrainz release-label lookup failed with HTTP ${response.status}`);
  }
  const payload = await response.json() as Record<string, unknown>;
  return firstLabel(payload);
}

export class MusicBrainzClient {
  async lookupIsrc(value: string, signal?: AbortSignal): Promise<MusicBrainzRecordingEvidence[]> {
    const isrc = normalizeIsrc(value);
    await acquireRateLimitSlot(signal);
    const url = new URL(`${API_BASE}/isrc/${encodeURIComponent(isrc)}`);
    // ISRC lookups return recordings by definition. Their supported recording
    // includes are artist-credits and releases; `recordings` and `labels`
    // are invalid here and cause MusicBrainz to reject the request with HTTP 400.
    // Release labels require a separate /release/{mbid}?inc=labels lookup.
    url.searchParams.set("inc", "artist-credits+releases+tags+url-rels");
    url.searchParams.set("fmt", "json");

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": musicBrainzUserAgent(),
      },
      signal,
      redirect: "error",
    });
    if (!response.ok) {
      throw new Error(`MusicBrainz ISRC lookup failed with HTTP ${response.status}`);
    }
    const payload = await response.json() as { recordings?: unknown };
    if (!Array.isArray(payload.recordings)) return [];
    const recordings = payload.recordings
      .map(normalizeRecording)
      .filter((recording): recording is MusicBrainzRecordingEvidence => recording !== null);

    // Release labels are not part of the ISRC lookup response. Enrich only a
    // single, unambiguous recording with a single release; never guess which
    // release/label belongs to an ambiguous ISRC. This second call is separately
    // rate-limited and best-effort so label-service failure cannot erase a
    // valid recording identity.
    if (recordings.length === 1 && recordings[0].releases.length === 1 && !recordings[0].releases[0].label) {
      try {
        const label = await lookupReleaseLabel(recordings[0].releases[0].releaseId, signal);
        if (label) recordings[0].releases[0] = { ...recordings[0].releases[0], label };
      } catch (error) {
        if (signal?.aborted) throw signal.reason ?? error;
      }
    }
    return recordings;
  }
}
