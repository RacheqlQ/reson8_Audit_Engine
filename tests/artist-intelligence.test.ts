import { describe, expect, it } from "vitest";
import {
  buildArtistProjection,
  matchesArtistChannelTitle,
  normalizeContributorCredits,
  rankPlacementOpportunities,
  validateEvidence,
  type EvidenceRecord,
} from "../src/intelligence/artist-intelligence.js";

const now = "2026-12-29T00:00:00.000Z";
const evidence = (metric: string, kind: EvidenceRecord["kind"] = "external_record"): EvidenceRecord => ({
  id: metric, subject: "Test Artist", metric, value: 42, unit: "count",
  source: "Test source", sourceUrl: "https://example.com/evidence",
  retrievedAt: now, kind, confidence: 0.9,
  observed: kind !== "model_prediction" && kind !== "strategic_synthesis", notes: null,
});

describe("artist intelligence evidence model", () => {
  it("rejects unprovenanced evidence and observed predictions", () => {
    expect(() => validateEvidence({ ...evidence("x"), source: "" })).toThrow();
    expect(() => validateEvidence({ ...evidence("x", "model_prediction"), observed: true })).toThrow();
  });

  it("does not manufacture a projection from sparse community evidence", () => {
    const result = buildArtistProjection({
      artist: "Test Artist",
      evidence: [evidence("lastfm_community_listeners", "community_indicator")],
    }, Date.parse(now));
    expect(result.score).toBeNull();
    expect(result.band).toBe("insufficient_evidence");
    expect(result.limitations.join(" ")).toContain("No confirmed DSP stream totals");
  });

  it("requires multiple evidence dimensions before returning a readiness signal", () => {
    const result = buildArtistProjection({
      artist: "Test Artist",
      evidence: [
        evidence("lastfm_community_listeners", "community_indicator"),
        evidence("lastfm_community_playcount", "community_indicator"),
        { ...evidence("catalogue_identity", "external_record"), source: "Catalogue" },
        { ...evidence("catalogue_release", "external_record"), source: "Catalogue" },
      ],
    }, Date.parse(now));
    expect(result.score).not.toBeNull();
    expect(result.confidence).toBe("moderate");
    expect(result.method).toContain("not a forecast");
  });

  it("normalizes contributor roles and deduplicates exact source records", () => {
    const credits = normalizeContributorCredits([
      { name: "Ada", role: "producer", source: "MusicBrainz", sourceId: "1" },
      { name: "Ada", role: "producer", source: "MusicBrainz", sourceId: "1" },
      { name: "Bola", role: "lyricist", source: "MusicBrainz", sourceId: "2" },
    ]);
    expect(credits).toHaveLength(2);
    expect(credits.map(item => item.role)).toEqual(["producer", "lyricist"]);
  });

  it("ranks placement candidates only from supplied, attributable candidate evidence", () => {
    const ranked = rankPlacementOpportunities(["afrobeats"], ["nigeria"], [
      { id: "p1", name: "Relevant", source: "Public list", sourceUrl: "https://example.com/p1",
        genres: ["afrobeats"], markets: ["nigeria"], editorialStatus: "independent_curator", acceptingSubmissions: true },
      { id: "p2", name: "Unrelated", source: "Public list", sourceUrl: "https://example.com/p2",
        genres: ["metal"], markets: ["japan"], editorialStatus: "unknown", acceptingSubmissions: null },
    ]);
    expect(ranked[0].candidate.id).toBe("p1");
    expect(ranked[0].status).toBe("high_relevance");
    expect(ranked[1].evidenceGaps.length).toBeGreaterThan(0);
  });
});

describe("artist channel identity matching", () => {
  it("matches exact channel titles case-insensitively and the official Topic suffix", () => {
    expect(matchesArtistChannelTitle("Stunixx", "STUNIXX")).toBe(true);
    expect(matchesArtistChannelTitle("Stunixx - Topic", "Stunixx")).toBe(true);
  });

  it("does not attribute a different uploader channel to the artist", () => {
    expect(matchesArtistChannelTitle("Afrobeats Uploads", "Stunixx")).toBe(false);
    expect(matchesArtistChannelTitle("", "Stunixx")).toBe(false);
  });
});
