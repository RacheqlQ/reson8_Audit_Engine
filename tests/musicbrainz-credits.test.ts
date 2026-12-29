import { afterEach, describe, expect, it, vi } from "vitest";
import { MusicBrainzCreditsClient } from "../src/providers/musicbrainz/credits.js";

afterEach(() => vi.unstubAllGlobals());

describe("MusicBrainz contributor credits", () => {
  it("returns only explicitly linked contributors with role and source provenance", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      relations: [
        { type: "producer", artist: { id: "producer-id", name: "Producer One" } },
        { type: "engineer", artist: { id: "engineer-id", name: "Engineer One" } },
        { type: "producer", artist: { id: "producer-id", name: "Producer One" } },
        { type: "streaming", url: { resource: "https://open.spotify.com/track/example" } },
      ],
    }), { status: 200 }));
    const client = new MusicBrainzCreditsClient(fetcher as typeof fetch, () => new Date("2026-12-29T00:00:00Z"));
    const credits = await client.lookupRecordingCredits("123e4567-e89b-42d3-a456-426614174000");
    expect(credits).toHaveLength(2);
    expect(credits[0]).toMatchObject({
      name: "Producer One", role: "producer", artistId: "producer-id",
      source: "musicbrainz", recordingId: "123e4567-e89b-42d3-a456-426614174000",
    });
    expect(credits[0].sourceUrl).toContain("/recording/");
    const requested = new URL(String(fetcher.mock.calls[0][0]));
    expect(requested.searchParams.get("inc")).toBe("artist-rels+work-rels");
  });

  it("rejects invalid recording identifiers and provider errors", async () => {
    const client = new MusicBrainzCreditsClient(vi.fn(async () => new Response("error", { status: 503 })) as typeof fetch);
    await expect(client.lookupRecordingCredits("not-a-mbid")).rejects.toThrow("valid MusicBrainz recording ID");
    await expect(client.lookupRecordingCredits("123e4567-e89b-42d3-a456-426614174000")).rejects.toThrow("HTTP 503");
  });
});
