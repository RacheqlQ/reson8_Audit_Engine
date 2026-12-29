import { describe, expect, it } from "vitest";
import { normalizeSpotifyTrack } from "../src/providers/spotify/normalize.js";

describe("Spotify current Web API field contract", () => {
  it("does not treat removed track popularity as catalogue evidence", () => {
    const normalized = normalizeSpotifyTrack("https://api.spotify.com/v1/tracks/example", {
      id: "example",
      name: "Example Track",
      popularity: 97,
      artists: [{ id: "artist-1", name: "Example Artist" }],
      album: { id: "album-1", name: "Example Album" },
    });
    expect(normalized.catalogPopularity).toBeNull();
    expect(normalized.catalogPopularityScale).toBeNull();
  });
});
