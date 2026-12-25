import { describe, expect, it } from "vitest";
import { buildMarketPlacementPlan, buildPlaylistMoodContext } from "../src/strategy/market-placement.js";

const master = {
  provenance: "uploaded_audio_master",
  durationSeconds: 180,
  bpm: 120,
  alternateTempo: 60,
  tempoConfidence: 0.86,
  key: "A",
  mode: "minor",
  keyConfidence: 0.86,
  keySegmentAgreement: 0.88,
  rhythmFeatures: {
    beatGridStatus: "tentative",
    onsetEnvelope: [0.05, 0.1, 0.18, 0.92, 0.3, 0.1, 0.08, 0.72, 0.2, 0.1, 0.05, 0.1],
  },
  acousticFeatureProfile: {
    predictions: {
      energy: { status: "provisional", label: "high", score: 78, probability: null },
      mood: { status: "provisional", labels: ["driving", "warm"], probability: null },
    },
    windowSummaries: [
      { startSeconds: 42, endSeconds: 42.05, rmsDbfs: -8 },
      { startSeconds: 112, endSeconds: 112.05, rmsDbfs: -10 },
    ],
  },
};

const playlists = {
  status: "available",
  candidates: [
    {
      provider: "spotify", id: "sp-1", name: "Afrobeats Select", url: "https://open.spotify.com/playlist/sp-1",
      retrievedAt: "2026-11-20T10:00:00.000Z", containsIsrc: null,
      genreMatches: ["Afrobeats"], moodMatches: ["driving"], matchBasis: ["Primary genre match: Afrobeats"],
    },
    {
      provider: "apple_music", id: "am-1", name: "Track already included", url: "https://music.apple.com/ng/playlist/am-1",
      retrievedAt: "2026-11-20T10:00:00.000Z", containsIsrc: true,
      genreMatches: ["Afrobeats"], moodMatches: [], matchBasis: ["The audited recording ISRC is already present in this playlist"],
    },
  ],
  outcomes: [],
};

describe("Phase 5 market placement strategy", () => {
  it("ranks provider-returned playlist targets by exact ISRC presence before similarity-only matches", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: { isrc: "NGABC2600001", rightsStatus: "unknown" },
      sonicDna: master,
      playlistDiscovery: playlists,
    });
    expect(plan.playlistPresence[0]).toMatchObject({
      provider: "apple_music",
      name: "Track already included",
      matchStatus: "isrc_present",
    });
    expect(plan.playlistTargets[0]).toMatchObject({
      provider: "spotify",
      name: "Afrobeats Select",
      matchStatus: "membership_unverified",
    });
    expect(plan.playlistTargets[0].limitations.join(" ")).toMatch(/not curator interest/i);
  });

  it("does not invent territory priorities when verified audience geography is absent", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: { isrc: "NGABC2600001" },
      sonicDna: master,
      playlistDiscovery: playlists,
    });
    expect(plan.territoryPriorities).toMatchObject({
      status: "unavailable",
      territories: [],
    });
    expect(plan.territoryPriorities.reason).toMatch(/No territory-level audience telemetry is available from a named provider/i);
  });

  it("ranks territories only from verified, provider-attributed audience telemetry with a reporting period", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: {
        audienceTelemetry: {
          verified: true,
          provider: "spotify",
          metric: "monthly_listeners",
          reportingPeriod: "2026-10-01/2026-10-31",
          retrievedAt: "2026-11-01T00:00:00.000Z",
          territories: [
            { countryCode: "NG", value: 1200 },
            { countryCode: "GB", value: 3000 },
          ],
        },
      },
      sonicDna: master,
      playlistDiscovery: playlists,
    });
    expect(plan.territoryPriorities).toMatchObject({
      status: "available",
      provider: "spotify",
      metric: "monthly_listeners",
      reportingPeriod: "2026-10-01/2026-10-31",
      territories: [{ countryCode: "GB", value: 3000 }, { countryCode: "NG", value: 1200 }],
    });
  });

  it("creates bounded timestamped short-form edit candidates from master onset and energy peaks", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: {},
      sonicDna: master,
    });
    expect(plan.shortFormHooks.status).toBe("available");
    expect(plan.shortFormHooks.segments.length).toBeGreaterThan(0);
    expect(plan.shortFormHooks.segments.length).toBeLessThanOrEqual(3);
    for (const segment of plan.shortFormHooks.segments) {
      expect(segment.startSeconds).toBeGreaterThanOrEqual(0);
      expect(segment.endSeconds).toBeLessThanOrEqual(180);
      expect(segment.endSeconds - segment.startSeconds).toBe(12);
      expect(segment.score).toBeGreaterThanOrEqual(0);
      expect(segment.score).toBeLessThanOrEqual(100);
    }
    expect(plan.shortFormHooks.limitations.join(" ")).toMatch(/Candidates are edit suggestions, not confirmed musical hooks/i);
  });

  it("withholds timestamped hook claims when no uploaded master is present", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "dsp_link",
      evidence: {},
      sonicDna: { ...master, provenance: "RECOGNIZED" },
    });
    expect(plan.shortFormHooks).toMatchObject({ status: "unavailable", segments: [] });
  });

  it("keeps sync positioning blocked until rights and master approval are verified", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: { rightsStatus: "unknown", masterApproved: false },
      sonicDna: master,
    });
    expect(plan.positioning.sync).toMatchObject({ status: "blocked" });
    expect(plan.positioning.sync.reason).toMatch(/rights clearance and approved master/i);
  });

  it("uses tempo and beat-grid evidence for DJ/club review without claiming commercial fit", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: {},
      sonicDna: master,
    });
    expect(plan.positioning.dj.status).toBe("review_required");
    expect(plan.positioning.club.status).toBe("review_required");
    expect(plan.positioning.dj.basis.join(" ")).toMatch(/120 BPM/);
    expect(plan.positioning.dj.basis.join(" ")).toMatch(/60 BPM; this is an alternate half\/double-time reading/);
    expect(plan.positioning.dj.basis.join(" ")).toMatch(/A minor/);
    expect(plan.positioning.club.limitations.join(" ")).toMatch(/not evidence of venue demand/i);
  });
  it("rejects malformed country codes and incomplete retrieval timestamps", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: {
        audienceTelemetry: {
          verified: true, provider: "spotify", metric: "monthly_listeners",
          reportingPeriod: "2026-10", retrievedAt: "2026-11-01",
          territories: [{ countryCode: "ZZ", value: 100 }],
        },
      },
      sonicDna: master,
    });
    expect(plan.territoryPriorities.status).toBe("unavailable");
    expect(plan.territoryPriorities.territories).toEqual([]);
  });

  it("withholds hook candidates when windowed RMS context is absent", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: {},
      sonicDna: {
        ...master,
        acousticFeatureProfile: { predictions: master.acousticFeatureProfile.predictions, windowSummaries: [] },
      },
    });
    expect(plan.shortFormHooks).toMatchObject({ status: "unavailable", segments: [] });
    expect(plan.shortFormHooks.limitations.join(" ")).toMatch(/windowed RMS summaries were unavailable/i);
  });

  it("builds ISRC-anchored coverage and measurable commercial strategy without inventing demand", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: {
        isrc: "NGABC2600001",
        artist: "Test Artist",
        title: "Night Drive",
        album: "Night Drive - EP",
        upc: "123456789012",
        label: "Test Label",
        releaseDate: "2025-08-27",
        fieldProvenance: { releaseDate: "musicbrainz" },
        reconciliation: { reconciledFields: ["releaseDate"], conflicts: [] },
        dspLink: "https://open.spotify.com/track/market-placement-fixture",
        generatedAt: "2026-11-23T12:00:00.000Z",
        metadataSources: [
          { platform: "musicbrainz", evidenceStatus: "recognized", catalogId: "mb-rec-1", isrc: "NGABC2600001", album: "Night Drive", releaseDate: "2025-08-27", upc: null, label: "Test Label", retrievedAt: "2026-11-23T12:00:00.000Z", externalIds: { musicbrainz: "mb-rec-1" }, raw: { recordings: [{ releases: [{ releaseId: "rel-1" }, { releaseId: "rel-2" }] }] } },
          { platform: "spotify", evidenceStatus: "recognized", catalogId: "sp-1", isrc: "NGABC2600001", album: "Night Drive - EP", upc: "123456789012", label: "Test Label", externalIds: { spotify: "sp-1" } },
          { platform: "apple_music", evidenceStatus: "recognized", catalogId: "am-1", isrc: "NGABC2600001", releaseDate: "2025-08-27", externalIds: { apple_music: "am-1" } },
        ],
        genreClassification: { primaryGenre: "Afrobeats", adjacentLanes: ["Afro-fusion", "Alt-R&B"] },
      },
      sonicDna: { ...master, loudnessLufs: -9.2, truePeakDbfs: -1.1, loudnessRangeLu: 5.4, vocalFeatures: { voicePresence: "undetermined", vocalPresencePct: 42, cadence: "syncopated" } },
    });
    expect(plan.isrcCoverage).toMatchObject({
      status: "RESOLVED", isrc: "NGABC2600001", resolvedVia: "musicbrainz",
      linkedReleasesCount: 2, matchedPlatforms: ["musicbrainz", "spotify", "apple_music"],
      catalogPresenceTier: "MULTI_PLATFORM",
    });
    expect(plan.isrcCoverage.boundaryNote).toMatch(/not streams, listeners or commercial demand/i);
    expect(plan.commercialStrategy.marketVerdict).toBe("PROPOSED");
    expect(plan.commercialStrategy.releaseDateVerdict).toBe("DETERMINED");
    expect(plan.commercialStrategy.releaseLifecycle).toBe("POST_RELEASE");
    expect(plan.commercialStrategy.primaryLane.label).toBe("Afrobeats");
    expect(plan.commercialStrategy.primaryLane.verdict).toBe("PROPOSED");
    expect(plan.commercialStrategy.adjacentLanes.map(lane => lane.label)).toContain("Afro-fusion");
    expect(plan.commercialStrategy.kpis.some((kpi) => /metadata parity/i.test(kpi.metric))).toBe(false);
    expect(plan.commercialStrategy.kpis.some((kpi) => /streams|listeners/i.test(kpi.metric) && kpi.status === "awaiting_telemetry")).toBe(true);
    expect(JSON.stringify(plan.commercialStrategy)).not.toMatch(/streamCount|monthlyListeners|conversionRate/i);
  });

  it("does not mark an ambiguous multi-recording MusicBrainz ISRC result as resolved", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: {
        isrc: "GBAYE1212345",
        metadataSources: [{
          platform: "musicbrainz",
          evidenceStatus: "partial",
          isrc: "GBAYE1212345",
          catalogId: null,
          raw: {
            matchedRecordingCount: 2,
            recordings: [
              { recordingId: "candidate-a", title: "Shared Title", artist: "Shared Artist", releases: [] },
              { recordingId: "candidate-b", title: "Shared Title", artist: "Shared Artist", releases: [] },
            ],
          },
        }],
      },
      sonicDna: master,
    });
    expect(plan.isrcCoverage).toMatchObject({
      status: "ISRC_UNRESOLVED",
      resolvedVia: "unresolved",
      isrc: "GBAYE1212345",
    });
  });

  it("determines a historical date from two providers but keeps a master-only audit PRE_RELEASE", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: {
        releaseDate: "2025-08-27",
        fieldProvenance: { releaseDate: "musicbrainz" },
        metadataSources: [
          { platform: "apple_music", evidenceStatus: "recognized", catalogId: "am-historical", releaseDate: "2025-08-27" },
          { platform: "tidal", evidenceStatus: "recognized", catalogId: "tidal-historical", releaseDate: "2025-08-27" },
        ],
        reconciliation: { reconciledFields: ["releaseDate"], conflicts: [] },
        generatedAt: "2026-11-23T12:00:00.000Z",
      },
      sonicDna: master,
    });
    expect(plan.commercialStrategy).toMatchObject({
      releaseDateVerdict: "DETERMINED",
      releaseLifecycle: "PRE_RELEASE",
    });
    expect(plan.commercialStrategy.catalogueAndRightsGates.join(" ")).toMatch(/distributor|launch|pitch/i);
    expect(plan.rollout[0].actions.join(" ")).toMatch(/Complete distributor delivery/i);
    expect(plan.rollout[0].actions.join(" ")).not.toMatch(/Audit the original distributor delivery/i);
  });

  it("keeps master-derived strategy evidence identical when DSP context changes", () => {
    const pre = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: {},
      sonicDna: master,
    });
    const post = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: { dspLink: "https://open.spotify.com/track/audio-invariance-fixture" },
      sonicDna: master,
    });

    expect(pre.commercialStrategy.releaseLifecycle).toBe("PRE_RELEASE");
    expect(post.commercialStrategy.releaseLifecycle).toBe("POST_RELEASE");
    expect(post.shortFormHooks).toEqual(pre.shortFormHooks);
    expect(post.positioning).toEqual(pre.positioning);
    expect(post.commercialStrategy.primaryLane).toEqual(pre.commercialStrategy.primaryLane);
    expect(post.commercialStrategy.adjacentLanes).toEqual(pre.commercialStrategy.adjacentLanes);
  });

  it("selects POST_RELEASE for a supplied DSP link even when the release date is upcoming", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "combined",
      evidence: {
        dspLink: "https://open.spotify.com/track/upcoming-market-fixture",
        releaseDate: "2027-06-01",
        fieldProvenance: { releaseDate: "musicbrainz" },
        metadataSources: [
          { platform: "apple_music", evidenceStatus: "recognized", catalogId: "am-upcoming", releaseDate: "2027-06-01" },
          { platform: "tidal", evidenceStatus: "recognized", catalogId: "tidal-upcoming", releaseDate: "2027-06-01" },
        ],
        reconciliation: { reconciledFields: ["releaseDate"], conflicts: [] },
        generatedAt: "2026-11-23T12:00:00.000Z",
      },
      sonicDna: master,
    });
    expect(plan.commercialStrategy).toMatchObject({
      releaseDateVerdict: "DETERMINED",
      releaseLifecycle: "POST_RELEASE",
    });
    expect(plan.commercialStrategy.catalogueAndRightsGates.join(" ")).toMatch(/catalog|identity|re-pitch|metadata/i);
    expect(plan.rollout[0].actions.join(" ")).toMatch(/Audit the original distributor delivery/i);
    expect(plan.rollout[2].actions.join(" ")).toMatch(/Re-pitch only to qualified curators/i);
  });

  it("marks unresolved ISRC and preserves pre-release framing with an unverified future date", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: { isrc: "NGABC2600001", releaseDate: "2027-02-01", fieldProvenance: { releaseDate: "musicbrainz" }, generatedAt: "2026-11-23T12:00:00.000Z", artist: "Test Artist", title: "Future Single", metadataSources: [] },
      sonicDna: master,
    });
    expect(plan.isrcCoverage).toMatchObject({ status: "ISRC_UNRESOLVED", isrc: "NGABC2600001", resolvedVia: "unresolved", matchedPlatforms: [], linkedReleasesCount: 0 });
    expect(plan.commercialStrategy).toMatchObject({ marketVerdict: "PROPOSED", releaseDateVerdict: "UNDETERMINED", releaseLifecycle: "PRE_RELEASE" });
    expect(plan.commercialStrategy.catalogueAndRightsGates.join(" ")).toMatch(/ISRC|UPC|label/i);
  });

  it("combines provider mood tags with provisional master mood while retaining both sources", () => {
    const context = buildPlaylistMoodContext(
      ["warm", "upbeat"],
      { acousticFeatureProfile: { predictions: { mood: { status: "provisional", labels: ["driving", "warm"] } } } },
    );
    expect(context.moodTags).toEqual(["warm", "upbeat", "driving"]);
    expect(context.moodSource).toContain("DSP catalogue sonic profile");
    expect(context.moodSource).toContain("uploaded-master provisional audio_feature_heuristics_v1");
  });

});


describe("market strategy and signal separation", () => {
  it("does not turn BPM, key, mood or loudness measurements into audience or market positioning", () => {
    const plan = buildMarketPlacementPlan({
      executionMode: "master",
      evidence: {
        artistMarketContext: {
          positioningStatement: "Independent Port Harcourt alté-soul artist making reflective songs for young urban listeners.",
          audienceSegments: [{ label: "Existing engaged listeners", source: "artist-owned mailing list", status: "observed" }],
          differentiators: ["Distinctive lyric perspective", "Strong live performance identity"],
          territoryResearch: [{ territory: "Nigeria", basis: "artist-owned ticketing and audience records", status: "observed" }],
        },
      },
      sonicDna: {
        ...master,
        bpm: 173,
        key: "F#",
        mode: "major",
        loudnessLufs: -5.1,
        truePeakDbfs: 0.4,
        loudnessRangeLu: 2.1,
        vocalFeatures: { cadence: "rapid-fire" },
        acousticFeatureProfile: {
          ...master.acousticFeatureProfile,
          predictions: {
            energy: { status: "provisional", label: "high" },
            mood: { status: "provisional", labels: ["aggressive", "euphoric"] },
          },
        },
      },
    });

    const strategyText = JSON.stringify(plan.commercialStrategy);
    const practiceText = plan.commercialStrategy.industryPractice.join(" ");
    expect(practiceText).toMatch(/artist proposition|positioning/i);
    expect(practiceText).toMatch(/audience segments|audience research/i);
    expect(practiceText).toMatch(/territor/i);
    expect(practiceText).toMatch(/platform-native|content pillars/i);
    expect(practiceText).toMatch(/pre-release.*release-window.*post-release/i);
    expect(practiceText).toMatch(/baseline.*metric/i);
    expect(practiceText).toMatch(/never promise.*editorial placement|no guaranteed.*placement/i);
    expect(strategyText).toContain("Independent Port Harcourt alté-soul artist");
    expect(strategyText).toContain("Existing engaged listeners");
    expect(strategyText).not.toMatch(/173 BPM|F# major|aggressive|euphoric|rapid-fire|-5\.1 LUFS|true-peak/i);
    expect(plan.commercialStrategy.kpis.some((kpi) => /loudness|true-peak|dBTP/i.test(kpi.metric))).toBe(false);
  });

  it("keeps artist-market positioning stable when only audio measurements change", () => {
    const evidence = {
      artistMarketContext: {
        positioningStatement: "Independent Port Harcourt alté-soul artist making reflective songs for young urban listeners.",
        audienceSegments: [{ label: "Existing engaged listeners", source: "artist-owned mailing list", status: "observed" }],
        differentiators: ["Distinctive lyric perspective"],
      },
    };
    const first = buildMarketPlacementPlan({ executionMode: "master", evidence, sonicDna: master });
    const changed = buildMarketPlacementPlan({
      executionMode: "master",
      evidence,
      sonicDna: { ...master, bpm: 173, key: "F#", mode: "major", acousticFeatureProfile: { predictions: { mood: { status: "provisional", labels: ["aggressive"] } } } },
    });
    expect(changed.commercialStrategy.artistMarketPositioning).toEqual(first.commercialStrategy.artistMarketPositioning);
    expect(changed.commercialStrategy.audienceContexts).toEqual(first.commercialStrategy.audienceContexts);
    expect(changed.commercialStrategy.playlistPitchHooks).toEqual(first.commercialStrategy.playlistPitchHooks);
    expect(changed.commercialStrategy.industryPractice).toEqual(first.commercialStrategy.industryPractice);
  });
});
