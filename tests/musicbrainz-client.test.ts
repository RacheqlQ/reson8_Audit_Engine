import { afterEach, describe, expect, it, vi } from "vitest";
import { MusicBrainzClient, normalizeIsrc } from "../src/providers/musicbrainz/client.js";
import { collectIsrcCatalogMetadata } from "../src/providers/dsp/isrc-catalog.js";
import { providerDecision } from "../src/providers/provider-policy.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("MusicBrainz ISRC catalogue client", () => {
  it("normalizes valid ISRCs and rejects malformed identifiers", () => {
    expect(normalizeIsrc("GB-AYE-12-12345")).toBe("GBAYE1212345");
    expect(normalizeIsrc("usabc2300001")).toBe("USABC2300001");
    expect(() => normalizeIsrc("not-an-isrc")).toThrow(/ISRC/i);
  });

  it("resolves an ISRC to recording identity and release label evidence", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const requestedUrl = new URL(String(input));
      if (requestedUrl.pathname === "/ws/2/release/release-mbid") {
        return new Response(JSON.stringify({
          id: "release-mbid",
          "label-info": [{ label: { name: "Example Records" } }],
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({
        recordings: [{
          id: "recording-mbid",
          title: "Example Track",
          "artist-credit": [{ name: "Example Artist" }],
          releases: [{
            id: "release-mbid",
            title: "Example EP",
            date: "2024-03-01",
            "release-group": { id: "release-group-mbid", title: "Example Release Group" },
            tags: [{ name: "afrobeats" }],
          }],
          tags: [{ name: "afro-fusion" }],
          relations: [{ type: "streaming", url: { resource: "https://open.spotify.com/track/spotify-track-id" } }],
        }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await new MusicBrainzClient().lookupIsrc("GB-AYE-12-12345");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const isrcUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(isrcUrl.pathname).toBe("/ws/2/isrc/GBAYE1212345");
    expect(isrcUrl.searchParams.get("inc")).toBe("artist-credits+releases+tags+url-rels");
    expect(isrcUrl.searchParams.get("inc")).not.toContain("labels");
    expect(isrcUrl.searchParams.get("inc")).not.toContain("recordings");
    expect(isrcUrl.searchParams.get("fmt")).toBe("json");
    const releaseUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(releaseUrl.pathname).toBe("/ws/2/release/release-mbid");
    expect(releaseUrl.searchParams.get("inc")).toBe("labels");
    expect(releaseUrl.searchParams.get("fmt")).toBe("json");
    const requestInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect((requestInit.headers as Record<string, string>)["User-Agent"]).toContain("https://reson8-audit-engine.onrender.com");
    expect(result).toEqual([{
      recordingId: "recording-mbid",
      title: "Example Track",
      artist: "Example Artist",
      releases: [{
        releaseId: "release-mbid",
        title: "Example EP",
        date: "2024-03-01",
        label: "Example Records",
        releaseGroupId: "release-group-mbid",
        tags: ["afrobeats"],
      }],
      tags: ["afro-fusion"],
      externalUrls: [{ relationType: "streaming", resource: "https://open.spotify.com/track/spotify-track-id" }],
      source: "musicbrainz",
    }]);
  });


  it("withholds recording identity when one ISRC returns multiple MusicBrainz recordings", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      recordings: [
        { id: "recording-a", title: "Candidate A", "artist-credit": [{ name: "Artist A" }], releases: [] },
        { id: "recording-b", title: "Candidate B", "artist-credit": [{ name: "Artist B" }], releases: [] },
      ],
    }), { status: 200, headers: { "content-type": "application/json" } })));

    const result = await collectIsrcCatalogMetadata("GBAYE1212345");

    expect(result.metadata).toHaveLength(1);
    expect(result.metadata[0]).toMatchObject({
      platform: "musicbrainz",
      evidenceStatus: "partial",
      title: null,
      artist: null,
      catalogId: null,
      isrc: "GBAYE1212345",
    });
    expect(result.outcomes.find((outcome) => outcome.provider === "musicbrainz")).toMatchObject({
      status: "partial",
      reason: expect.stringContaining("Multiple recording candidates"),
    });
  });

  it("retains only unanimous title and artist metadata across duplicate ISRC recordings", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      recordings: [
        { id: "recording-a", title: "Shared Track", "artist-credit": [{ name: "Shared Artist" }], releases: [] },
        { id: "recording-b", title: "Shared Track", "artist-credit": [{ name: "Shared Artist" }], releases: [] },
      ],
    }), { status: 200, headers: { "content-type": "application/json" } })));

    const result = await collectIsrcCatalogMetadata("GBAYE1212345");

    expect(result.metadata[0]).toMatchObject({
      platform: "musicbrainz",
      evidenceStatus: "partial",
      title: "Shared Track",
      artist: "Shared Artist",
      catalogId: null,
      album: null,
      releaseDate: null,
    });
    expect(result.metadata[0].raw).toMatchObject({
      unanimousFields: { title: true, artist: true },
      releaseSelection: "not_selected_ambiguous_or_unavailable",
    });
    expect(result.outcomes.find((outcome) => outcome.provider === "musicbrainz")?.reason).toContain("Recording ID and release edition remain unresolved");
  });

  it("keeps a valid recording match when the optional release-label lookup is unavailable", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const requestedUrl = new URL(String(input));
      if (requestedUrl.pathname === "/ws/2/release/release-mbid") {
        return new Response("temporarily unavailable", { status: 503 });
      }
      return new Response(JSON.stringify({
        recordings: [{
          id: "recording-mbid",
          title: "Example Track",
          "artist-credit": [{ name: "Example Artist" }],
          releases: [{ id: "release-mbid", title: "Example EP" }],
        }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await new MusicBrainzClient().lookupIsrc("GBAYE1212345");

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      recordingId: "recording-mbid",
      title: "Example Track",
      artist: "Example Artist",
      releases: [{ releaseId: "release-mbid", title: "Example EP", label: null }],
    });
  });

  it("returns an empty result for a valid ISRC with no recording match", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ recordings: [] }), { status: 200 })));
    await expect(new MusicBrainzClient().lookupIsrc("GBAYE1212345")).resolves.toEqual([]);
  });

  it("uses the configured contact identifier in the MusicBrainz User-Agent", async () => {
    vi.stubEnv("MUSICBRAINZ_CONTACT", "ops@reson8.example");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ recordings: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await new MusicBrainzClient().lookupIsrc("GBAYE1212345");

    const requestInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect((requestInit.headers as Record<string, string>)["User-Agent"]).toBe("Reson8AuditEngine/1.0 (ops@reson8.example)");
  });

  it("enables live MusicBrainz ISRC lookup for evaluation without treating credentials as commercial authorization", async () => {
    vi.stubEnv("MUSICBRAINZ_API_KEY", "present-but-not-an-entitlement");
    vi.stubEnv("MUSICBRAINZ_ID", "account-id-is-not-contact-or-commercial-permission");
    vi.stubEnv("SPOTIFY_CLIENT_ID", "");
    vi.stubEnv("SPOTIFY_CLIENT_SECRET", "");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      recordings: [{
        id: "evaluation-recording-id",
        title: "Evaluation Track",
        "artist-credit": [{ name: "Evaluation Artist" }],
        releases: [{ id: "evaluation-release-id", title: "Evaluation EP", date: "2025-01-01" }],
      }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    expect(providerDecision("musicbrainz")).toMatchObject({ enabled: true, commercialStatus: "unverified" });
    const result = await collectIsrcCatalogMetadata("GBAYE1212345");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.metadata[0]).toMatchObject({
      platform: "musicbrainz",
      artist: "Evaluation Artist",
      title: "Evaluation Track",
      isrc: "GBAYE1212345",
      retrievedAt: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(result.metadata[0].retrievedAt!))).toBe(false);
    expect(result.metadata[0].raw).toMatchObject({ lookupType: "isrc" });
    expect(result.outcomes.find((outcome) => outcome.provider === "musicbrainz")).toMatchObject({
      status: "recognized",
      reason: expect.stringContaining("ISRC recording match"),
    });
  });

  it("fails closed on HTTP errors and never treats provider errors as empty matches", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", { status: 503 })));
    await expect(new MusicBrainzClient().lookupIsrc("GBAYE1212345")).rejects.toThrow(/HTTP 503/);
  });
});
