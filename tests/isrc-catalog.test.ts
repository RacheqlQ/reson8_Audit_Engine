import { describe, expect, it } from "vitest";
import { buildMusicBrainzIsrcMetadata } from "../src/providers/dsp/isrc-catalog.js";
import type { MusicBrainzRecordingEvidence } from "../src/providers/musicbrainz/client.js";

const recording = (overrides: Partial<MusicBrainzRecordingEvidence>): MusicBrainzRecordingEvidence => ({
  recordingId: "recording-1",
  title: "Shared Track",
  artist: "Example Artist",
  releases: [{
    releaseId: "release-1",
    title: "Shared Album",
    date: "2020-01-01",
    label: "Example Label",
    releaseGroupId: "group-1",
    tags: [],
  }],
  tags: [],
  externalUrls: [],
  source: "musicbrainz",
  ...overrides,
});

describe("MusicBrainz ISRC candidate consensus", () => {
  it("retains fields independently shared by every ambiguous recording candidate", () => {
    const result = buildMusicBrainzIsrcMetadata("USABC2000001", [
      recording({ recordingId: "recording-1" }),
      recording({ recordingId: "recording-2", title: " shared   track " }),
    ], "2026-12-15T00:00:00.000Z");

    expect(result).toMatchObject({
      catalogId: null,
      title: "Shared Track",
      artist: "Example Artist",
      album: "Shared Album",
      releaseDate: "2020-01-01",
      label: "Example Label",
      isrc: "USABC2000001",
      evidenceStatus: "partial",
    });
  });

  it("withholds only fields that disagree across ambiguous candidates", () => {
    const result = buildMusicBrainzIsrcMetadata("USABC2000001", [
      recording({ recordingId: "recording-1" }),
      recording({ recordingId: "recording-2", title: "Different Track", artist: "Different Artist" }),
    ], "2026-12-15T00:00:00.000Z");

    expect(result?.title).toBeNull();
    expect(result?.artist).toBeNull();
    expect(result?.catalogId).toBeNull();
    expect(result?.isrc).toBe("USABC2000001");
    expect(result?.evidenceStatus).toBe("partial");
  });

  it("withholds release-specific fields when candidate editions disagree", () => {
    const result = buildMusicBrainzIsrcMetadata("USABC2000001", [
      recording({ recordingId: "recording-1" }),
      recording({
        recordingId: "recording-2",
        releases: [{
          releaseId: "release-2", title: "Different Edition", date: "2021-01-01",
          label: "Different Label", releaseGroupId: "group-2", tags: [],
        }],
      }),
    ], "2026-12-15T00:00:00.000Z");

    expect(result?.title).toBe("Shared Track");
    expect(result?.artist).toBe("Example Artist");
    expect(result?.album).toBeNull();
    expect(result?.releaseDate).toBeNull();
    expect(result?.label).toBeNull();
  });
});
