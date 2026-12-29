import { describe, expect, it, vi } from "vitest";
import { ListenBrainzClient } from "../src/providers/listenbrainz/client.js";

describe("ListenBrainz artist metrics", () => {
  it("keeps aggregate community listens and discards listener identities", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({
      payload: {
        artist_mbid: "123e4567-e89b-42d3-a456-426614174000",
        artist_name: "Example Artist",
        total_listen_count: 987,
        listeners: [{ user_name: "private-user", listen_count: 12 }],
        range: "year", from_ts: 1700000000, to_ts: 1800000000, last_updated: 1799999000,
      },
    }), { status: 200 }));
    const result = await new ListenBrainzClient(fetcher as typeof fetch, () => new Date("2026-12-29T00:00:00Z"))
      .artistStats("123e4567-e89b-42d3-a456-426614174000", "year");
    expect(result).toMatchObject({
      provider: "listenbrainz", artistName: "Example Artist", totalListenCount: 987,
      topListenerSampleSize: 1, range: "year",
      metricMeaning: "listenbrainz_community_listens_not_dsp_streams_or_unique_audience",
    });
    expect(JSON.stringify(result)).not.toContain("private-user");
    expect(new URL(String(fetcher.mock.calls[0][0])).pathname).toContain("/1/stats/artist/");
  });

  it("returns null for no content and rejects malformed IDs", async () => {
    const client = new ListenBrainzClient(vi.fn(async () => new Response(null, { status: 204 })) as typeof fetch);
    await expect(client.artistStats("not-an-mbid")).rejects.toThrow("valid MusicBrainz artist ID");
    await expect(client.artistStats("123e4567-e89b-42d3-a456-426614174000")).resolves.toBeNull();
  });
});
