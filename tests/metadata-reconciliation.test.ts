import { describe, expect, it } from "vitest";
import { metadataEvidenceStatus, metadataFieldStatuses, reconcileMetadata } from "../src/metadata/ReconciliationEngine.js";

describe("Metadata reconciliation", () => {
  it("keeps Apple Music canonical release date available when another DSP reports a different date", () => {
    const reconciliation = reconcileMetadata({
      apple_music: { title: "Human Nature", artist: "Michael Jackson", releaseDate: "1982-11-29" },
      tidal: { title: "Human Nature", artist: "Michael Jackson", releaseDate: "1982-11-30" },
    });
    expect(reconciliation.identity.releaseDate).toBe("1982-11-29");
    expect(reconciliation.releaseContextDifferences.some(item => item.field === "releaseDate")).toBe(true);
    expect(metadataFieldStatuses(reconciliation).releaseDate).toBe("single_source");
  });

  it("marks matching independent provider identity as reconciled", () => {
    const result = reconcileMetadata({
      spotify: {
        title: "Dock of the Bay",
        artist: "Otis Redding",
        album: "The Dock of the Bay",
        isrc: "USAT26600001",
      },
      tidal: {
        title: "Dock of the Bay",
        artist: "Otis Redding",
        album: "The Dock of the Bay",
        isrc: "US-AT2-66-00001",
      },
      audd: {
        title: "Dock of the Bay",
        artist: "Otis Redding",
        isrc: "USAT26600001",
      },
    });

    expect(result.status).toBe("reconciled");
    expect(result.identity).toMatchObject({
      title: "Dock of the Bay",
      artist: "Otis Redding",
      album: "The Dock of the Bay",
      isrc: "USAT26600001",
    });
    expect(result.reconciledFields).toEqual([
      "title",
      "artist",
      "album",
      "isrc",
    ]);
    expect(result.conflicts).toEqual([]);
  });

  it("reconciles MusicBrainz ISRC metadata with an independent DSP source", () => {
    const result = reconcileMetadata({
      musicbrainz: {
        title: "Free Mind",
        artist: "Tems",
        isrc: "NGABC2000001",
      },
      tidal: {
        title: "Free Mind",
        artist: "Tems",
        isrc: "NG-ABC-20-00001",
      },
    });

    expect(result.status).toBe("reconciled");
    expect(result.reconciledFields).toEqual(["title", "artist", "isrc"]);
    expect(result.identity.sourceProviders).toEqual(["musicbrainz", "tidal"]);
    expect(result.identity.fieldProvenance).toMatchObject({
      title: "musicbrainz",
      artist: "musicbrainz",
      isrc: "musicbrainz",
    });
  });

  it("does not call conflicting provider claims reconciled", () => {
    const result = reconcileMetadata({
      spotify: {
        title: "Dock of the Bay",
        artist: "Otis Redding",
        isrc: "USAT26600001",
      },
      tidal: {
        title: "Wrong Track",
        artist: "Wrong Artist",
        isrc: "USAT26600002",
      },
    });

    expect(result.status).toBe("conflict");
    expect(result.conflicts).toEqual([
      { field: "title", values: ["Dock of the Bay", "Wrong Track"] },
      { field: "artist", values: ["Otis Redding", "Wrong Artist"] },
      { field: "isrc", values: ["USAT26600001", "USAT26600002"] },
    ]);
    expect(result.identity.title).toBe("Dock of the Bay");
    expect(result.identity.artist).toBe("Otis Redding");
    expect(result.identity.isrc).toBe("USAT26600001");
  });

  it("reconciles Apple Music, Deezer and YouTube Music as named independent DSP sources", () => {
    const result = reconcileMetadata({
      apple_music: { title: "Free Mind", artist: "Tems", isrc: "NGABC2000001" },
      deezer: { title: "Free Mind", artist: "Tems", isrc: "NGABC2000001" },
      youtube_music: { title: "Free Mind", artist: "Tems", isrc: "NGABC2000001" },
    });

    expect(result.status).toBe("reconciled");
    expect(result.reconciledFields).toEqual(["title", "artist", "isrc"]);
    expect(result.identity.sourceProviders).toEqual(["apple_music", "deezer", "youtube_music"]);
  });

  it("ignores metadata attached to an explicitly unmatched AudD response", () => {
    const result = reconcileMetadata({
      spotify: { title: "Verified Catalog Title", artist: "Catalog Artist" },
      audd: { matched: false, result: { title: "False Match", artist: "Wrong Artist" } },
    });

    expect(result.status).toBe("partial");
    expect(result.conflicts).toEqual([]);
    expect(result.identity.title).toBe("Verified Catalog Title");
    expect(result.identity.sourceProviders).toEqual(["spotify"]);
  });

  it("treats a single provider as recognized metadata, not reconciliation", () => {
    const result = reconcileMetadata({
      tidal: {
        title: "Dock of the Bay",
        artist: "Otis Redding",
      },
    });

    expect(result.status).toBe("partial");
    expect(result.reconciledFields).toEqual([]);
    expect(result.identity).toMatchObject({
      title: "Dock of the Bay",
      artist: "Otis Redding",
    });
  });

  it("keeps release-edition differences separate from recording identity", () => {
    const result = reconcileMetadata({
      spotify: {
        title: "Don't Stop", artist: "Example Artist", isrc: "USABC2400001",
        album: "Original Album", upc: "111111111111", label: "Original Label", releaseDate: "2024-01-01",
      },
      tidal: {
        title: "Don’t   Stop", artist: "Example Artist", isrc: "US-ABC-24-00001",
        album: "Deluxe Edition", upc: "222222222222", label: "Deluxe Label", releaseDate: "2025-02-01",
      },
    });
    expect(result.status).toBe("reconciled");
    expect(result.conflicts).toEqual([]);
    expect(result.reconciledRecordingFields).toEqual(["title", "artist", "isrc"]);
    expect(result.releaseContextFields).toEqual([]);
    expect(result.releaseContextDifferences).toEqual([
      { field: "album", values: ["Original Album", "Deluxe Edition"], sources: [{ provider: "spotify", value: "Original Album" }, { provider: "tidal", value: "Deluxe Edition" }] },
      { field: "upc", values: ["111111111111", "222222222222"], sources: [{ provider: "spotify", value: "111111111111" }, { provider: "tidal", value: "222222222222" }] },
      { field: "label", values: ["Original Label", "Deluxe Label"], sources: [{ provider: "spotify", value: "Original Label" }, { provider: "tidal", value: "Deluxe Label" }] },
      { field: "releaseDate", values: ["2024-01-01", "2025-02-01"], sources: [{ provider: "spotify", value: "2024-01-01" }, { provider: "tidal", value: "2025-02-01" }] },
    ]);
    expect(result.identity).toMatchObject({
      title: "Don't Stop", artist: "Example Artist", isrc: "USABC2400001", album: "Original Album",
    });
  });

  it("keeps global metadata status partial when ISRC is single-source and release dates differ", () => {
    const result = reconcileMetadata({
      apple_music: {
        title: "Human Nature", artist: "Michael Jackson", album: "Thriller",
        releaseDate: "1982-11-29",
      },
      tidal: {
        title: "Human Nature", artist: "Michael Jackson", album: "Thriller",
        releaseDate: "1982-11-30", isrc: "USSM19902992",
      },
    });

    expect(result.status).toBe("reconciled");
    expect(result.reconciledRecordingFields).toEqual(["title", "artist"]);
    expect(result.releaseContextDifferences).toEqual([
      { field: "releaseDate", values: ["1982-11-29", "1982-11-30"], sources: [{ provider: "apple_music", value: "1982-11-29" }, { provider: "tidal", value: "1982-11-30" }] },
    ]);
    expect(metadataEvidenceStatus(result)).toBe("partial");
  });

  it("preserves release-date claim order when provider response order is reversed", () => {
    const result = reconcileMetadata({
      tidal: { title: "Human Nature", artist: "Michael Jackson", releaseDate: "1982-11-30" },
      apple_music: { title: "Human Nature", artist: "Michael Jackson", releaseDate: "1982-11-29" },
    });
    expect(result.releaseContextDifferences).toEqual([
      { field: "releaseDate", values: ["1982-11-30", "1982-11-29"], sources: [
        { provider: "tidal", value: "1982-11-30" },
        { provider: "apple_music", value: "1982-11-29" },
      ] },
    ]);
  });

  it("keeps a single available release date as single-source when another provider omits it", () => {
    const result = reconcileMetadata({
      apple_music: { title: "Example", artist: "Artist", releaseDate: "2024-03-01" },
      tidal: { title: "Example", artist: "Artist" },
    });
    expect(result.releaseContextDifferences).toEqual([]);
    expect(metadataFieldStatuses(result).releaseDate).toBe("single_source");
  });

  it("reconciles identical release dates while retaining a single-source ISRC", () => {
    const result = reconcileMetadata({
      apple_music: { title: "Example", artist: "Artist", releaseDate: "2024-03-01" },
      tidal: { title: "Example", artist: "Artist", releaseDate: "2024-03-01", isrc: "USABC2400001" },
    });
    expect(result.releaseContextDifferences).toEqual([]);
    expect(result.releaseContextFields).toContain("releaseDate");
    expect(metadataFieldStatuses(result).isrc).toBe("single_source");
    expect(metadataEvidenceStatus(result)).toBe("partial");
  });

  it("retains every source claim when three providers disagree on release date", () => {
    const result = reconcileMetadata({
      apple_music: { title: "Example", artist: "Artist", releaseDate: "2024-03-01" },
      tidal: { title: "Example", artist: "Artist", releaseDate: "2024-03-02" },
      deezer: { title: "Example", artist: "Artist", releaseDate: "2024-03-01" },
    });
    expect(result.releaseContextDifferences).toEqual([
      { field: "releaseDate", values: ["2024-03-01", "2024-03-02"], sources: [
        { provider: "apple_music", value: "2024-03-01" },
        { provider: "tidal", value: "2024-03-02" },
        { provider: "deezer", value: "2024-03-01" },
      ] },
    ]);
  });

  it("retains source-difference, single-source and unavailable status per field", () => {
    const result = reconcileMetadata({
      apple_music: {
        title: "Human Nature", artist: "Michael Jackson", album: "Thriller",
        releaseDate: "1982-11-29",
      },
      tidal: {
        title: "Human Nature", artist: "Michael Jackson", album: "Thriller",
        releaseDate: "1982-11-30", isrc: "USSM19902992",
      },
    });
    const fields = metadataFieldStatuses(result);
    expect(fields.title).toBe("reconciled");
    expect(fields.isrc).toBe("single_source");
    expect(fields.releaseDate).toBe("source_difference");
    expect(fields.upc).toBe("unavailable");
  });

  it("marks metadata globally verified only when every required field is corroborated", () => {
    const provider = {
      title: "Human Nature",
      artist: "Michael Jackson",
      album: "Thriller",
      isrc: "USSM19902992",
      upc: "074643852322",
      label: "Epic Records",
      releaseDate: "1982-11-30",
    };
    const result = reconcileMetadata({
      apple_music: provider,
      tidal: { ...provider },
    });
    expect(metadataEvidenceStatus(result)).toBe("verified");
  });

  it("ignores malformed ISRC claims instead of reconciling or conflicting on them", () => {
    const result = reconcileMetadata({
      musicbrainz: { title: "Example Track", isrc: "not-an-isrc" },
      tidal: { title: "Example Track", isrc: "also-invalid" },
    });

    expect(result.status).toBe("reconciled");
    expect(result.reconciledFields).toEqual(["title"]);
    expect(result.conflicts).toEqual([]);
    expect(result.identity.isrc).toBeNull();
    expect(result.identity.fieldProvenance.isrc).toBeNull();
  });
});
