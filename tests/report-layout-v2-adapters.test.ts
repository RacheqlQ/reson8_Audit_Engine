import { describe, expect, it } from "vitest";
import { adaptReportV2, buildDecisionDimensions } from "../src/reports/v2/adapters.js";
import { ambiguousAudioFixture } from "../scripts/fixtures/ambiguous-audio.mjs";
import { metadataOnlyFixture, fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";
import { buildCoverKeyLabel, buildIdentityReconciliationRows, buildRecordingOverviewKeyLabel } from "../src/reports/v2/render.js";

describe("v2 read-only evidence adapters", () => {
  it("uses the canonical confirmed tonal resolver over a stale legacy key string", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.key = "E";
    input.sonicDna.mode = "minor";
    input.sonicDna.keyConfidence = 0.99;
    input.sonicDna.keySegmentAgreement = 0.99;
    input.sonicDna.harmonicFeatures = { ...(input.sonicDna.harmonicFeatures ?? {}), tonalResolution: { status: "PROVISIONAL", tonic: "E", mode: "minor" } };
    input.tonalResolution = {
      status: "CONFIRMED", tonic: "B", mode: "minor", reasonCodes: [],
      candidates: [], bootstrapShare: 0.94, windowAgreement: 0.92,
      runnerUpMargin: 0.08, validWindowCount: 12, downbeatAnchorWindowCount: 8,
      cadenceWeightedWindowCount: 2, meanSalience: 0.7,
      method: "circle_of_fifths_audio_first_v1",
      thresholds: { minWindows: 3, minMeanSalience: 0.12, minBootstrapShare: 0.8,
        minWindowAgreement: 0.7, minRunnerUpMargin: 0.025,
        relativePairAmbiguityMargin: 0.04, adjacentFifthsAmbiguityMargin: 0.04,
        bootstrapIterations: 256 },
    };
    const data = adaptReportV2(input);
    expect(data.key.value).toBe("B minor");
    expect(buildCoverKeyLabel(input, data)).toBe("B minor");
    expect(buildRecordingOverviewKeyLabel(data)).toBe("B minor");
  });

  it("does not let a stale legacy key override a provisional tonal candidate", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.key = "E";
    input.sonicDna.mode = "minor";
    input.sonicDna.keyConfidence = 0.99;
    input.sonicDna.keySegmentAgreement = 0.99;
    input.tonalResolution = {
      status: "PROVISIONAL", tonic: "B", mode: "minor", reasonCodes: ["LOW_WINDOW_CONSENSUS"],
      candidates: [], bootstrapShare: 0.52, windowAgreement: 0.42,
      runnerUpMargin: 0.01, validWindowCount: 12, downbeatAnchorWindowCount: 2,
      cadenceWeightedWindowCount: 0, meanSalience: 0.6,
      method: "circle_of_fifths_audio_first_v1",
      thresholds: { minWindows: 3, minMeanSalience: 0.12, minBootstrapShare: 0.8,
        minWindowAgreement: 0.7, minRunnerUpMargin: 0.025,
        relativePairAmbiguityMargin: 0.04, adjacentFifthsAmbiguityMargin: 0.04,
        bootstrapIterations: 256 },
    };
    const data = adaptReportV2(input);
    expect(data.key.value).toBeNull();
    expect(buildCoverKeyLabel(input, data)).toBe("B minor · provisional");
    expect(buildRecordingOverviewKeyLabel(data)).toBe("B minor · provisional");
  });


  it("retains provisional tonal candidates without promoting them to a confirmed key", () => {
    const data = adaptReportV2(ambiguousAudioFixture as any);
    expect(data.tempo.value).toBeNull();
    expect(data.tempo.confidence).toBe("Low");
    expect(data.notYetMeasured.join(" ")).not.toMatch(/128\s*BPM|64\s*BPM/i);
    expect(data.key.value).toBeNull();
    expect(data.key.confidence).toBe("Low");
    expect(data.notYetMeasured.join(" ")).toContain("C major");
    expect(data.notYetMeasured.join(" ")).not.toContain("A minor");
    expect(data.notYetMeasured.join(" ")).not.toMatch(/alternatives:/i);
    expect(data.notYetMeasured.join(" ")).not.toMatch(/LOW_WINDOW_CONSENSUS|RELATIVE_MAJOR_MINOR_AMBIGUITY/);
    expect(data.comparables).toBeNull();
    expect(data.sonicAxes).toBeNull();
  });

  it("keeps audio-derived provisional candidates visible when legacy key confidence is low", () => {
    const input = structuredClone(ambiguousAudioFixture) as any;
    input.sonicDna.keyConfidence = 0.12;
    const data = adaptReportV2(input);
    expect(data.notYetMeasured.join(" ")).toContain("C major");
  });

  it("returns null for gated evidence absent from an audio-only fixture", () => {
    const input = { ...metadataOnlyFixture, evidence: { ...metadataOnlyFixture.evidence, artist: null, title: null } };
    const data = adaptReportV2(input as any);
    expect(data.structure).toBeNull();
    expect(data.energySeries).toBeNull();
    expect(data.sonicAxes).toBeNull();
    expect(data.comparables).toBeNull();
    expect(data.moments).toBeNull();
    expect(data.hasVerifiedCommercialEvidence).toBe(false);
  });

  it("accepts complete page-gating evidence only when every required value is valid and source-attributed", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      tempoConfidence: 0.9,
      keyConfidence: 0.9,
      keySegmentAgreement: 0.9,
      structure: [{ label: "Intro", startSeconds: 0, endSeconds: 12 }],
      energyOverTime: [{ timeSeconds: 0, value: 20 }, { timeSeconds: 12, value: 70 }],
      sonicDnaAxes: Object.fromEntries(["Rhythm", "Harmony", "Texture", "Vocal", "Space"].map((name) => [name, { score: 70, note: "Fixture-only note" }])),
      flaggedMoments: [{ timestampSeconds: 12, title: "Hook entry", note: "Fixture-only observation", tag: "Strength" }],
    };
    input.evidence.verifiedComparables = [{
      title: "Fixture Comparable", year: 2024, lane: "Fixture lane", similarity: 75,
      basis: "Fixture-only arrangement comparison", source: "Fixture-only source",
      provider: "apple_music", sourceUrl: "https://music.apple.com/us/song/fixture-comparable/123456",
      catalogId: "123456", artist: "Fixture Artist", recordingTitle: "Fixture Comparable",
      verificationStatus: "verified",
    }];
    input.evidence.commercialMetrics = { verified: true, source: "fixture-only source", reportingPeriod: "fixture-only period", streams: 100 };
    const data = adaptReportV2(input);
    expect(data.structure).toHaveLength(1);
    expect(data.energySeries).toHaveLength(2);
    expect(Object.keys(data.sonicAxes ?? {})).toHaveLength(5);
    expect(data.comparables).toHaveLength(1);
    expect(data.moments).toHaveLength(1);
    expect(data.hasVerifiedCommercialEvidence).toBe(true);
  });

  it("rejects a track URL whose catalogue title does not match the reported comparable", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.verifiedComparables = [{
      title: "Claimed Recording", year: 2024, lane: "Lane", similarity: 80,
      basis: "Narrative comparison", source: "Apple Music catalogue",
      provider: "apple_music", sourceUrl: "https://music.apple.com/us/song/different-recording/123456",
      catalogId: "123456", artist: "Fixture Artist", recordingTitle: "Different Recording",
      verificationStatus: "verified",
    }];
    expect(adaptReportV2(input).comparables).toBeNull();
  });

  it("rejects a comparable that has descriptive source text but no independently checkable catalogue URL and identity", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.verifiedComparables = [{
      title: "Untraceable Reference", year: 2024, lane: "Lane", similarity: 80,
      basis: "Narrative comparison", source: "claimed verified source",
      provider: "apple_music", catalogId: "123456", verificationStatus: "verified",
    }];
    expect(adaptReportV2(input).comparables).toBeNull();
  });

  it("does not promote unverified comparable suggestions into source-backed references", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.comparables = [{
      title: "Unverified Reference",
      year: 2024,
      lane: "Afro Soul",
      similarity: 80,
      basis: "Unverified narrative suggestion",
      source: "model suggestion",
    }];
    input.evidence.marketComparables = input.evidence.comparables;
    expect(adaptReportV2(input).comparables).toBeNull();
  });

  it("rejects incomplete five-axis data, unsourced comparables and non-monotonic time series", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      sonicDnaAxes: { Rhythm: { score: 80 }, Harmony: { score: 70 }, Texture: { score: 60 }, Vocal: { score: 50 } },
      energyOverTime: [{ timeSeconds: 5, value: 20 }, { timeSeconds: 4, value: 30 }],
    };
    input.evidence.verifiedComparables = [{ title: "No source", year: 2024, lane: "Lane", similarity: 80, basis: "Basis" }];
    const data = adaptReportV2(input);
    expect(data.sonicAxes).toBeNull();
    expect(data.energySeries).toBeNull();
    expect(data.comparables).toBeNull();
  });


  it("bounds large energy charts while preserving endpoints and bucket extrema", () => {
    const input = structuredClone(fullAudioFixture) as any;
    const raw = Array.from({ length: 100_000 }, (_, index) => ({
      timeSeconds: index / 10,
      value: Math.sin(index / 37) * 4,
    }));
    raw[12_345]!.value = -80;
    raw[54_321]!.value = 95;
    input.sonicDna = { ...input.sonicDna, energyOverTime: raw };
    const data = adaptReportV2(input);
    expect(data.energySeriesPointCount).toBe(100_000);
    expect(data.energySeries).not.toBeNull();
    expect(data.energySeries!.length).toBeLessThanOrEqual(258);
    expect(data.energySeries![0]).toEqual(raw[0]);
    expect(data.energySeries![data.energySeries!.length - 1]).toEqual(raw[raw.length - 1]);
    expect(data.energySeries!.some(point => point.value === -80)).toBe(true);
    expect(data.energySeries!.some(point => point.value === 95)).toBe(true);
    expect(data.energySeries!.every((point, index, points) =>
      index === 0 || point.timeSeconds > points[index - 1]!.timeSeconds
    )).toBe(true);
  });

  it("renders measured loudness components even when no composite energy confidence exists", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = {
      ...input.sonicDna,
      energy: null,
      energyConfidence: null,
      loudnessConfidence: null,
      loudnessLufs: -15.1,
      loudnessRangeLu: 10.8,
      truePeakDbfs: -2.3,
      rmsLevelDbfs: -18.4,
    };
    const data = adaptReportV2(input);
    expect(data.energy.value).toContain("Integrated loudness -15.1 LUFS");
    expect(data.energy.value).toContain("Loudness range 10.8 LU");
    expect(data.energy.value).toContain("True peak -2.3 dBFS");
    expect(data.energy.value).toContain("RMS level -18.4 dBFS");
  });

  it("splits the verdict into conservative audio, identity, market and release-readiness dimensions", () => {
    const input = structuredClone(metadataOnlyFixture) as any;
    const initial = buildDecisionDimensions(input);
    expect(initial.map(item => item.name)).toEqual(["Audio", "Identity", "Market", "Release readiness"]);
    expect(initial.map(item => item.status)).toEqual(["NOT MEASURED", "PENDING SOURCE MATCH", "PROPOSED", "PENDING RIGHTS CHECKS"]);

    input.sonicDna = {
      ...input.sonicDna,
      provenance: "uploaded_audio_master",
      bpm: 120,
      tempoConfidence: 0.9,
      key: "C",
      mode: "major",
      keyConfidence: 0.9,
      keySegmentAgreement: 0.9,
      loudnessLufs: -14.2,
    };
    input.evidence = {
      ...input.evidence,
      artist: "Fixture Artist",
      title: "Fixture Track",
      isrc: "USAAA2600001",
      sourceProviders: ["tidal", "apple_music"],
      fieldProvenance: { artist: "tidal", title: "apple_music", isrc: "tidal" },
      reconciliation: { reconciledFields: ["artist", "title", "isrc"], conflicts: [] },
      commercialMetrics: { verified: true, source: "fixture provider", reportingPeriod: "fixture period", streams: 1234 },
      rightsClearanceVerified: true,
      deliveryConfirmed: true,
      releaseStatusVerified: true,
      masterApprovalVerified: true,
    };
    const complete = buildDecisionDimensions(input);
    expect(complete.map(item => item.status)).toEqual(["MEASURED", "CROSS-CHECKED", "PERFORMANCE VERIFIED", "GATES VERIFIED"]);
    expect(complete[0].basis).toContain("Only supported findings are presented");
    expect(complete[0].basis).not.toMatch(/confidence|Goertzel|harmonic/i);
    expect(complete[3].basis).toContain("All four required release gates");

    input.evidence.reconciliation = { reconciledFields: ["artist", "title"], conflicts: [{ field: "isrc" }] };
    input.evidence.commercialMetrics = undefined;
    input.evidence.verifiedComparables = [{
      title: "Fixture comparable", year: 2024, lane: "Fixture lane", similarity: 70,
      basis: "Fixture-only comparison", source: "fixture provider",
    }];
    const conflict = buildDecisionDimensions(input);
    expect(conflict[1].status).toBe("CONFLICTS OPEN");
    expect(conflict[2].status).toBe("PROPOSED");
  });

  it("does not print half-time or double-time BPM candidates outside 40–220 BPM", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, bpm: 55, tempoCandidateBpm: 55, tempoConfidence: 0.1 };
    const data = adaptReportV2(input);
    expect(data.notYetMeasured.join(" ")).not.toContain("27.5 BPM");
    expect(data.notYetMeasured.join(" ")).toContain("55 BPM");
  });
  it("does not let multiple tuning windows downgrade a confirmed song key", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna = { ...input.sonicDna, keyTuningCents: 1.5739155645363212, tuningEvidenceWindows: 4 };
    const data = adaptReportV2(input);
    expect(data.notYetMeasured.join(" ")).not.toMatch(/single tuning reference is not established|multiple analysis windows/i);
    expect(data.notYetMeasured.join(" ")).not.toContain("1.5739155645363212");
  });

});

  it("uses canonical arrangement sections instead of a stale legacy structure array", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.sonicDna.structure = [
      { label: "Verse 1", startSeconds: 0, endSeconds: 18 },
      { label: "Chorus 1", startSeconds: 18, endSeconds: 36 },
    ];
    input.sonicDna.vocalArrangementAnalysis = {
      arrangementAnalysis: {
        status: "INFERRED_PROVISIONAL",
        sections: [
          { label: "Intro", displayLabel: "Intro", startSeconds: 0, endSeconds: 12, status: "PROVISIONAL" },
          { label: "Section", displayLabel: "Section 2", startSeconds: 12, endSeconds: 36, status: "ABSTAINED", abstained: true },
        ],
      },
    };

    const data = adaptReportV2(input);
    expect(data.structure?.map(section => [section.label, section.startSeconds, section.endSeconds])).toEqual([
      ["Section 1", 0, 12],
      ["Section 2", 12, 36],
    ]);
    expect(data.structure?.map(section => section.candidateRole)).toEqual(["Intro", undefined]);
  });

  it("keeps DSP release-date variants as context rather than recording identity conflicts", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.reconciliation = {
      reconciledFields: ["artist", "title", "isrc"],
      conflicts: [],
      releaseContextDifferences: [{
        field: "releaseDate",
        values: ["1982-11-30", "1982-11-29"],
      }],
    };
    const identity = buildDecisionDimensions(input).find(item => item.name === "Identity");
    expect(identity?.status).toBe("CROSS-CHECKED");
    expect(identity?.basis).toMatch(/reconciled fields: artist, title, isrc/i);
    expect(identity?.basis).not.toMatch(/release-date difference|release-variant difference/i);
  });

  it("prints each DSP release date beside its originating platform", () => {
    const input = structuredClone(fullAudioFixture) as any;
    input.evidence.fixture = false;
    input.evidence.sources = ["apple_music", "tidal"];
    input.evidence.metadataSourcesChecked = ["apple_music", "tidal"];
    input.evidence.releaseDate = "1982-11-30";
    input.evidence.releaseDateSource = "Apple Music";
    input.evidence.fieldProvenance = { ...(input.evidence.fieldProvenance ?? {}), releaseDate: "Apple Music" };
    input.evidence.metadataSources = [
      { provider: "apple_music", releaseDate: "1982-11-30", status: "recognized" },
      { provider: "tidal", releaseDate: "1982-11-29", status: "recognized" },
    ];
    input.evidence.reconciliation = {
      reconciledFields: ["artist", "title", "isrc"],
      conflicts: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
      releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
    };
    const row = buildIdentityReconciliationRows(input).find(item => item.field === "Release date");
    expect(row?.status).toBe("UNVERIFIED");
    expect(row?.value).toContain("Apple Music: 1982-11-30");
    expect(row?.value).toContain("Tidal: 1982-11-29");
  });

