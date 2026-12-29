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

  it("never turns community and catalogue indicators into a commercial performance score", () => {
    const result = buildArtistProjection({
      artist: "Test Artist",
      evidence: [
        evidence("lastfm_community_listeners", "community_indicator"),
        evidence("lastfm_community_playcount", "community_indicator"),
        { ...evidence("catalogue_identity", "external_record"), source: "Catalogue" },
        { ...evidence("catalogue_release", "external_record"), source: "Catalogue" },
      ],
    }, Date.parse(now));
    expect(result.score).toBeNull();
    expect(result.band).toBe("insufficient_evidence");
    expect(result.limitations.join(" ")).toContain("licensed or artist-authorised performance");
  });

  it("scores only distinct performance measures from licensed or artist-authorised sources", () => {
    const measures = [
      evidence("confirmed_dsp_streams"),
      evidence("audience_engagement_rate"),
      evidence("audience_geography"),
      evidence("returning_listener_rate"),
    ].map((item, index) => ({
      ...item,
      source: index < 2 ? "Artist dashboard" : "Licensed analytics",
      metricClass: "performance" as const,
      sourceLane: index < 2 ? "authorised_account" as const : "licensed" as const,
      sourceScope: index < 2 ? "account_authorised" as const : "vendor_aggregated" as const,
      identityConfidence: 1,
    }));
    const result = buildArtistProjection({ artist: "Test Artist", evidence: measures }, Date.parse(now));
    expect(result.score).not.toBeNull();
    expect(result.confidence).toBe("moderate");
    expect(result.method).toContain("multiple independent licensed or artist-authorised");
  });

  it("scores exactly three distinct authorised performance metrics across two independent sources", () => {
    const measures = [
      { ...evidence("confirmed_dsp_streams"), source: "Artist dashboard", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.95 },
      { ...evidence("audience_engagement_rate"), source: "Artist dashboard", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.95 },
      { ...evidence("audience_geography"), source: "Licensed analytics", metricClass: "performance" as const,
        sourceLane: "licensed" as const, sourceScope: "vendor_aggregated" as const, identityConfidence: 0.95 },
    ];
    const result = buildArtistProjection({ artist: "Test Artist", evidence: measures }, Date.parse(now));
    expect(result.score).not.toBeNull();
  });

  it("keeps separate reporting windows distinct without inflating metric coverage", () => {
    const measures = [
      { ...evidence("confirmed_dsp_streams"), id: "streams-week", source: "Artist dashboard",
        value: 1000, unit: "streams", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const,
        identityConfidence: 0.95, measurementWindow: { start: "2026-12-01T00:00:00.000Z", end: "2026-12-07T23:59:59.000Z" } },
      { ...evidence("confirmed_dsp_streams"), id: "streams-month", source: "Artist dashboard",
        value: 5000, unit: "streams", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const,
        identityConfidence: 0.95, measurementWindow: { start: "2026-12-01T00:00:00.000Z", end: "2026-12-28T23:59:59.000Z" } },
      { ...evidence("audience_engagement_rate"), source: "Artist dashboard", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.95 },
      { ...evidence("audience_geography"), source: "Licensed analytics", metricClass: "performance" as const,
        sourceLane: "licensed" as const, sourceScope: "vendor_aggregated" as const, identityConfidence: 0.95 },
    ];
    const result = buildArtistProjection({ artist: "Test Artist", evidence: measures }, Date.parse(now));
    expect(result.score).not.toBeNull();
    expect(result.observedMetrics.filter(item => item.metric === "confirmed_dsp_streams")).toHaveLength(2);
  });

  it("withholds scoring when identity confidence or source scope is missing or weak", () => {
    const measures = [
      { ...evidence("streams"), source: "A", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.95 },
      { ...evidence("engagement"), source: "A", metricClass: "performance" as const,
        sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.4 },
      { ...evidence("geography"), source: "B", metricClass: "performance" as const,
        sourceLane: "licensed" as const, sourceScope: "public" as const, identityConfidence: 0.95 },
    ];
    const result = buildArtistProjection({ artist: "Test Artist", evidence: measures }, Date.parse(now));
    expect(result.score).toBeNull();
    expect(result.band).toBe("insufficient_evidence");
  });

  it("does not count duplicate copies of one metric as distinct performance coverage", () => {
    const base = { ...evidence("confirmed_dsp_streams"), metricClass: "performance" as const,
      sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.95 };
    const result = buildArtistProjection({
      artist: "Test Artist",
      evidence: [
        { ...base, id: "stream-a", source: "A" },
        { ...base, id: "stream-b", source: "B" },
        { ...base, id: "stream-c", source: "C" },
      ],
    }, Date.parse(now));
    expect(result.score).toBeNull();
  });

  it("preserves conflicting values for human review instead of silently choosing one", async () => {
    const { reconcileEvidenceConflicts } = await import("../src/intelligence/artist-intelligence.js");
    const conflicts = reconcileEvidenceConflicts([
      { ...evidence("confirmed_dsp_streams"), metricClass: "performance", unit: "streams", value: 1200,
        measurementWindow: { start: "2026-12-01T00:00:00.000Z", end: "2026-12-28T23:59:59.000Z" } },
      { ...evidence("confirmed_dsp_streams"), id: "other-source", source: "Other provider", metricClass: "performance",
        unit: "streams", value: 1180,
        measurementWindow: { start: "2026-12-01T00:00:00.000Z", end: "2026-12-28T23:59:59.000Z" } },
    ]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.resolution).toBe("human_review_required");
    expect(conflicts[0]?.records.map(item => item.value)).toEqual([1200, 1180]);
  });

  it("does not score contradictory duplicate values from one metric source pair", () => {
    const base = { ...evidence("confirmed_dsp_streams"), metricClass: "performance" as const,
      sourceLane: "authorised_account" as const, sourceScope: "account_authorised" as const, identityConfidence: 0.95 };
    const measures = [
      { ...base, id: "stream-a1", source: "A", value: 1000 },
      { ...base, id: "stream-a2", source: "A", value: 1200 },
      { ...evidence("audience_engagement_rate"), source: "B", metricClass: "performance" as const,
        sourceLane: "licensed" as const, sourceScope: "vendor_aggregated" as const, identityConfidence: 0.95 },
      { ...evidence("audience_geography"), source: "B", metricClass: "performance" as const,
        sourceLane: "licensed" as const, sourceScope: "vendor_aggregated" as const, identityConfidence: 0.95 },
    ];
    const result = buildArtistProjection({ artist: "Test Artist", evidence: measures }, Date.parse(now));
    expect(result.score).toBeNull();
  });

  it("does not report conflicts between different metric classes or source scopes", async () => {
    const { reconcileEvidenceConflicts } = await import("../src/intelligence/artist-intelligence.js");
    const conflicts = reconcileEvidenceConflicts([
      { ...evidence("listeners"), metricClass: "audience", sourceScope: "public", value: 1200 },
      { ...evidence("listeners"), id: "licensed-listeners", source: "Licensed vendor",
        metricClass: "performance", sourceScope: "vendor_aggregated", value: 900 },
    ]);
    expect(conflicts).toHaveLength(0);
  });

  it("normalizes contributor roles and deduplicates exact source records", () => {
    const credits = normalizeContributorCredits([
      { name: "Ada", role: "producer", source: "MusicBrainz", sourceId: "1" },
      { name: "Ada", role: "producer", source: "MusicBrainz", sourceId: "1" },
      { name: "Bola", role: "lyricist", source: "MusicBrainz", sourceId: "2" },
    ]);
    expect(credits).toHaveLength(2);
    expect(credits.map(item => item.role)).toEqual(["producer", "lyricist"]);
    expect(credits.every(item => item.confirmed === false && item.verificationStatus === "source_listed_unverified")).toBe(true);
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
