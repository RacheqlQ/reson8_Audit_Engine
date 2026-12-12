import { describe, expect, it } from "vitest";
import {
  buildPredictiveTrendResult,
  calculateRegionalMarketMomentum,
  evaluateSonicPocketFit,
  parseMarketObservations,
  parseMarketTelemetry,
  type MarketObservation,
  type RegionalPocketProfile,
} from "../src/intelligence/predictive-trend-engine.js";
import { INITIAL_REGIONAL_POCKET_COVERAGE } from "../src/intelligence/regional-pocket-profiles.js";

const profile: RegionalPocketProfile = {
  id: "ng-afrofusion-reference-v1",
  name: "Contemporary Afrofusion",
  territory: "Nigeria",
  genreLane: "Afro-fusion",
  version: "1.0.0",
  status: "CURATED",
  curatedAt: "2026-10-01T00:00:00.000Z",
  provenance: ["curation:label-panel-2026-10", "reference:rights-cleared-audio-set"],
  referenceSet: {
    id: "ng-afrofusion-reference-set-2026-10",
    referenceTrackCount: 12,
    sourceUrls: ["https://example.org/ng-afrofusion-reference-set"],
    rightsStatus: "CC0",
    rightsEvidenceUrl: "https://example.org/ng-afrofusion-license",
    curator: "Reson8 A&R research",
    reviewer: "Independent A&R reviewer",
    reviewedAt: "2026-10-02T00:00:00.000Z",
    featureExtractionVersion: "sonic-dna-test-v1",
  },
  features: {
    tempoBpm: { center: 104, tolerance: 18, weight: 1 },
    rhythmicDensity: { center: 0.72, tolerance: 0.25, weight: 1 },
    spectralCentroidHz: { center: 2400, tolerance: 1100, weight: 0.8 },
    lowBandEnergyRatio: { center: 0.31, tolerance: 0.2, weight: 0.8 },
  },
};

function observation(value: number, period: number): MarketObservation {
  const start = new Date(Date.UTC(2026, 10, period * 7 + 1)).toISOString();
  const end = new Date(Date.UTC(2026, 10, period * 7 + 7)).toISOString();
  return {
    pocketId: "ng-afrofusion-reference-v1",
    territory: "Nigeria",
    city: "Lagos",
    metric: "listeners",
    value,
    periodStart: start,
    periodEnd: end,
    source: "user_supplied_csv",
    sourceRecordId: "lagos-listeners-" + period,
    observedAt: end,
    sampleSize: 250,
  };
}

describe("regional profile coverage", () => {
  it("exposes the initial research lanes but never scores draft profiles", () => {
    const result = buildPredictiveTrendResult({
      generatedAt: "2026-12-12T12:00:00.000Z",
      audioFeatures: { tempoBpm: 104, rhythmicDensity: 0.72, spectralCentroidHz: 2400 },
      regionalProfiles: INITIAL_REGIONAL_POCKET_COVERAGE,
      marketObservations: [],
    });
    expect(result.regionalProfileCoverage.length).toBeGreaterThanOrEqual(25);
    expect(result.regionalProfileCoverage.map((item) => item.territory)).toContain("South Africa");
    expect(result.regionalProfileCoverage.map((item) => item.territory)).toContain("Latin America");
    expect(result.regionalProfileCoverage.every((item) => item.status === "DRAFT")).toBe(true);
    expect(result.sonicPocketFit).toEqual([]);
    expect(result.evidenceLimitations.join(" ")).toContain("none has approved curated feature centroids");
  });
});

describe("evaluateSonicPocketFit", () => {
  it("scores a curated profile from matching measured features and retains provenance", () => {
    const result = evaluateSonicPocketFit({
      tempoBpm: 104,
      rhythmicDensity: 0.72,
      spectralCentroidHz: 2400,
      lowBandEnergyRatio: 0.31,
    }, [profile]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      pocketId: profile.id,
      territory: "Nigeria",
      alignmentScore: 100,
      status: "PROVISIONAL",
      matchedFeatures: ["tempoBpm", "rhythmicDensity", "spectralCentroidHz", "lowBandEnergyRatio"],
      profileVersion: "1.0.0",
      provenance: profile.provenance,
    });
  });

  it("does not score draft or provenance-incomplete regional profiles", () => {
    const draft = { ...profile, status: "DRAFT" as const };
    const unprovenanced = { ...profile, provenance: [] };
    expect(evaluateSonicPocketFit({
      tempoBpm: 104,
      rhythmicDensity: 0.72,
      spectralCentroidHz: 2400,
    }, [draft, unprovenanced])).toEqual([]);
  });

  it("withholds an alignment score when too few profile features are measured", () => {
    const result = evaluateSonicPocketFit({ tempoBpm: 104, rhythmicDensity: 0.72 }, [profile]);
    expect(result[0]).toMatchObject({
      alignmentScore: null,
      status: "INSUFFICIENT_EVIDENCE",
    });
  });

  it("does not turn absent regional profiles into guessed regional classifications", () => {
    expect(evaluateSonicPocketFit({ tempoBpm: 104, rhythmicDensity: 0.72 }, [])).toEqual([]);
  });
});

describe("parseMarketObservations", () => {
  it("accepts JSON observation arrays and object envelopes", () => {
    const row = observation(123, 0);
    expect(parseMarketObservations(JSON.stringify({ observations: [row] }))).toEqual([row]);
  });

  it("accepts CSV with quoted fields and numeric columns", () => {
    const csv = [
      "pocket_id,territory,city,metric,value,period_start,period_end,source,observed_at,sample_size",
      'ng-afrofusion-reference-v1,Nigeria,"Lagos, Nigeria",listeners,123,2026-11-01T00:00:00.000Z,2026-11-07T00:00:00.000Z,user_csv,2026-11-07T00:00:00.000Z,250',
    ].join("\n");
    expect(parseMarketObservations(csv)[0]).toMatchObject({
      pocketId: "ng-afrofusion-reference-v1",
      city: "Lagos, Nigeria",
      value: 123,
      sampleSize: 250,
    });
  });

  it("rejects rows without source provenance or observation timestamps", () => {
    const row = observation(123, 0);
    const result = parseMarketTelemetry(JSON.stringify([{
      ...row,
      source: undefined,
      observedAt: undefined,
    }]), "json");
    expect(result.observations).toEqual([]);
    expect(result.rejectedRows).toBe(1);
    expect(result.errors.join(" ")).toContain("rejected");
  });

  it("rejects malformed JSON and unsupported payload shapes", () => {
    expect(() => parseMarketObservations("{broken")).toThrow("valid JSON");
    expect(() => parseMarketObservations("123")).toThrow("CSV header");
  });
});

describe("calculateRegionalMarketMomentum", () => {
  it("calculates growth, acceleration and persistence from three comparable observations", () => {
    const result = calculateRegionalMarketMomentum([
      observation(100, 0),
      observation(120, 1),
      observation(180, 2),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      pocketId: "ng-afrofusion-reference-v1",
      territory: "Nigeria",
      city: "Lagos",
      metric: "listeners",
      status: "OBSERVED",
      observationCount: 3,
      growthRate: 0.5,
      acceleration: 0.3,
      persistentGrowth: true,
      sources: ["user_supplied_csv"],
      observationProvenance: expect.arrayContaining([expect.objectContaining({ sourceRecordId: "lagos-listeners-0", observedAt: expect.any(String), periodStart: expect.any(String), periodEnd: expect.any(String), sampleSize: 250 })]),
    });
  });

  it("does not infer velocity from one market snapshot", () => {
    const result = calculateRegionalMarketMomentum([observation(100, 0)]);
    expect(result[0]).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      observationCount: 1,
      growthRate: null,
      acceleration: null,
      persistentGrowth: null,
    });
  });

  it("compares regional growth with a supplied global baseline for the same pocket and metric", () => {
    const regional = [observation(100, 0), observation(120, 1), observation(180, 2)];
    const global = [observation(100, 0), observation(110, 1), observation(120, 2)]
      .map((item) => ({ ...item, territory: "GLOBAL", city: undefined, sourceRecordId: "global-" + item.sourceRecordId }));
    const result = calculateRegionalMarketMomentum([...regional, ...global]);
    expect(result.find((item) => item.territory === "Nigeria")).toMatchObject({
      growthRate: 0.5,
      regionalOutperformance: 0.409091,
    });
  });

  it("withholds velocity when sample sizes are missing", () => {
    const result = calculateRegionalMarketMomentum([
      observation(100, 0), observation(120, 1), observation(180, 2),
    ].map((item) => ({ ...item, sampleSize: undefined })));
    expect(result[0]).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      growthRate: null,
      sampleSizeStatus: "LIMITED",
    });
  });

  it("withholds velocity when observation windows have different durations", () => {
    const first = observation(100, 0);
    const second = observation(120, 1);
    const third = {
      ...observation(180, 2),
      periodEnd: "2026-11-23T00:00:00.000Z",
      observedAt: "2026-11-23T00:00:00.000Z",
    };
    const result = calculateRegionalMarketMomentum([first, second, third]);
    expect(result[0]).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      growthRate: null,
    });
    expect(result[0]?.limitations.join(" ")).toContain("inconsistent durations");
  });

  it("rejects invalid, duplicated and non-comparable observations", () => {
    const first = observation(100, 0);
    const duplicate = { ...first, value: 120, sourceRecordId: "duplicate" };
    const invalid = { ...observation(-4, 1) };
    const result = calculateRegionalMarketMomentum([first, duplicate, invalid]);
    expect(result[0]?.status).toBe("INSUFFICIENT_EVIDENCE");
    expect(result[0]?.growthRate).toBeNull();
  });
});

describe("buildPredictiveTrendResult", () => {
  it("ranks a regional A&R opportunity only when sonic fit and sustained market growth both exist", () => {
    const result = buildPredictiveTrendResult({
      generatedAt: "2026-12-12T12:00:00.000Z",
      audioFeatures: { tempoBpm: 104, rhythmicDensity: 0.72, spectralCentroidHz: 2400 },
      regionalProfiles: [profile],
      marketObservations: [observation(100, 0), observation(120, 1), observation(180, 2)],
    });
    expect(result.regionalOpportunities[0]).toMatchObject({
      rank: 1,
      pocketId: profile.id,
      territory: "Nigeria",
      city: "Lagos",
      sonicAlignmentScore: 100,
      growthRate: 0.5,
      persistentGrowth: true,
    });
    expect(result.aAndRRecommendations.some((item) => item.category === "REGIONAL_TEST")).toBe(true);
    expect(result.breakoutForecastStatus).toBe("UNSCORED");
  });

  it("identifies cross-border research only when the same pocket has observed momentum in two territories", () => {
    const ukProfile = { ...profile, territory: "UK" };
    const ukObservations = [observation(100, 0), observation(120, 1), observation(180, 2)]
      .map((item) => ({ ...item, territory: "UK", city: "London", source: "uk_user_csv" }));
    const result = buildPredictiveTrendResult({
      generatedAt: "2026-12-12T12:00:00.000Z",
      audioFeatures: { tempoBpm: 104, rhythmicDensity: 0.72, spectralCentroidHz: 2400 },
      regionalProfiles: [profile, ukProfile],
      marketObservations: [
        observation(100, 0), observation(120, 1), observation(180, 2),
        ...ukObservations,
      ],
    });
    expect(result.crossBorderOpportunities[0]).toMatchObject({
      pocketId: profile.id,
      territories: ["Nigeria", "UK"],
      status: "PROPOSED",
    });
    expect(result.aAndRRecommendations.some((item) => item.category === "CROSS_BORDER_RESEARCH")).toBe(true);
  });

  it("keeps sonic alignment, market momentum and breakout forecasts separate", () => {
    const result = buildPredictiveTrendResult({
      generatedAt: "2026-12-12T12:00:00.000Z",
      audioFeatures: { tempoBpm: 104, rhythmicDensity: 0.72, spectralCentroidHz: 2400 },
      regionalProfiles: [profile],
      marketObservations: [],
    });

    expect(result.sonicPocketFit[0]?.status).toBe("PROVISIONAL");
    expect(result.marketMomentum).toEqual([]);
    expect(result.breakoutForecasts).toEqual([]);
    expect(result.regionalOpportunities).toEqual([]);
    expect(result.aAndRRecommendations.some((item) => item.category === "MARKET_DATA_COLLECTION")).toBe(true);
    expect(result.breakoutForecastStatus).toBe("UNSCORED");
    expect(result.evidenceLimitations).toContain("No regional market telemetry was supplied.");
    expect(result.evidenceLimitations).toContain("No validated breakout forecasting model is configured.");
  });
});

describe("parseMarketTelemetry", () => {
  it("accepts valid JSON observations and reports malformed rows", () => {
    const result = parseMarketTelemetry(JSON.stringify({
      observations: [
        observation(100, 0),
        { pocketId: "x", territory: "Nigeria", metric: "listeners", value: -1 },
      ],
    }), "json");
    expect(result.observations).toHaveLength(1);
    expect(result.rejectedRows).toBe(1);
    expect(result.errors).toHaveLength(1);
  });

  it("parses quoted CSV fields and normalizes snake_case headers", () => {
    const csv = [
      "pocket_id,territory,city,metric,value,period_start,period_end,source,observed_at,sample_size",
      'ng-afrofusion-reference-v1,Nigeria,"Lagos, Mainland",listeners,100,2026-11-01,2026-11-07,manual,2026-11-07,250',
    ].join("\n");
    const result = parseMarketTelemetry(csv, "csv");
    expect(result.rejectedRows).toBe(0);
    expect(result.observations[0]).toMatchObject({
      pocketId: "ng-afrofusion-reference-v1",
      city: "Lagos, Mainland",
      metric: "listeners",
      value: 100,
      sampleSize: 250,
    });
  });

  it("rejects malformed CSV and unsupported JSON shapes without fabricating observations", () => {
    expect(parseMarketTelemetry('pocket_id,territory\n"unfinished,Nigeria', "csv").observations).toEqual([]);
    expect(parseMarketTelemetry('{"results":[]}', "json")).toMatchObject({
      observations: [],
      errors: ["JSON telemetry must be an array or an object with an observations array."],
    });
  });
});

describe("initial regional profile coverage", () => {
  it("documents global research lanes without activating uncurated scores", () => {
    expect(INITIAL_REGIONAL_POCKET_COVERAGE.length).toBeGreaterThanOrEqual(25);
    expect(INITIAL_REGIONAL_POCKET_COVERAGE.map((profile) => profile.territory)).toContain("South Africa");
    expect(INITIAL_REGIONAL_POCKET_COVERAGE.map((profile) => profile.territory)).toContain("Latin America");
    expect(INITIAL_REGIONAL_POCKET_COVERAGE.every((profile) => profile.status === "DRAFT")).toBe(true);
    expect(INITIAL_REGIONAL_POCKET_COVERAGE.every((profile) => profile.provenance.length === 0)).toBe(true);
    expect(evaluateSonicPocketFit({
      tempoBpm: 100,
      rhythmicDensity: 0.7,
      spectralCentroidHz: 2200,
    }, INITIAL_REGIONAL_POCKET_COVERAGE)).toEqual([]);
  });
});


describe("regional market concentration", () => {
  it("calculates territory and city concentration from matched, adequately sampled snapshot windows", () => {
    const territories = [
      { ...observation(100, 0), territory: "Nigeria", city: undefined },
      { ...observation(50, 0), territory: "Ghana", city: undefined },
      { ...observation(50, 0), territory: "United Kingdom", city: undefined },
    ];
    const territoryResults = calculateRegionalMarketMomentum(territories);
    expect(territoryResults.find((item) => item.territory === "Nigeria")).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      growthRate: null,
      regionalConcentrationShare: 0.5,
      regionalConcentrationIndex: 0.375,
      regionalConcentrationScope: "TERRITORY",
    });

    const cities = [
      { ...observation(60, 0), territory: "Nigeria", city: "Lagos" },
      { ...observation(40, 0), territory: "Nigeria", city: "Abuja" },
    ];
    const cityResults = calculateRegionalMarketMomentum(cities);
    expect(cityResults.find((item) => item.city === "Lagos")).toMatchObject({
      regionalConcentrationShare: 0.6,
      regionalConcentrationIndex: 0.52,
      regionalConcentrationScope: "CITY",
    });
  });

  it("accepts saves-per-listener as a distinct market metric", () => {
    const row = { ...observation(0.12, 0), metric: "saves_per_listener" };
    const result = parseMarketTelemetry(JSON.stringify([row]), "json");
    expect(result.observations[0]?.metric).toBe("saves_per_listener");
    expect(result.rejectedRows).toBe(0);
  });
});


describe("market observation freshness controls", () => {
  it("excludes future-dated observations from momentum calculations", () => {
    const future = {
      ...observation(100, 0),
      periodStart: "2026-12-20T00:00:00.000Z",
      periodEnd: "2026-12-27T00:00:00.000Z",
      observedAt: "2026-12-28T00:00:00.000Z",
    };
    const result = calculateRegionalMarketMomentum([future], {
      asOf: "2026-12-12T00:00:00.000Z",
    });
    expect(result[0]).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      observationCount: 0,
      growthRate: null,
    });
    expect(result[0]?.limitations.join(" ")).toMatch(/future-dated/i);
  });

  it("excludes stale observations using the report generation date and configured age window", () => {
    const stale = {
      ...observation(100, 0),
      periodStart: "2026-01-01T00:00:00.000Z",
      periodEnd: "2026-01-07T00:00:00.000Z",
      observedAt: "2026-01-08T00:00:00.000Z",
    };
    const result = calculateRegionalMarketMomentum([stale], {
      asOf: "2026-12-12T00:00:00.000Z",
      maximumObservationAgeDays: 30,
    });
    expect(result[0]).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      observationCount: 0,
      growthRate: null,
    });
    expect(result[0]?.limitations.join(" ")).toMatch(/stale/i);
  });

  it("does not treat a snapshot observed before its measurement window ends as current evidence", () => {
    const premature = {
      ...observation(100, 0),
      periodStart: "2026-11-01T00:00:00.000Z",
      periodEnd: "2026-11-07T00:00:00.000Z",
      observedAt: "2026-11-06T00:00:00.000Z",
    };
    const result = calculateRegionalMarketMomentum([premature], {
      asOf: "2026-12-12T00:00:00.000Z",
    });
    expect(result[0]).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      observationCount: 0,
    });
    expect(result[0]?.limitations.join(" ")).toContain("before the measurement window ended");
  });
});
