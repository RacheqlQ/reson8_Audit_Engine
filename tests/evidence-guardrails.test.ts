import { describe, expect, it } from "vitest";
import { isReliableKey, isReliableTempo, hasMultipleTuningWindows, isReportableSwotItem, sanitizeAssessmentForEvidence } from "../src/reports/evidence-guardrails.js";
import { buildTempoDiagnosticLines } from "../src/reports/v2/render.js";

const baseAssessment = {
  executiveSummary: "The recording is a 156 BPM high-energy release with a strong rhythmic lane.",
  creativeIdentity: "A fast tempo supports a definitive Afrobeats identity.",
  strengths: ["The 156 BPM pulse makes this a high-energy dance-floor record."],
  risks: ["Tempo and groove consistency require review."],
  aAndRPositioning: { primaryLane: "Afrobeats", adjacentLanes: ["Afro Soul"], rationale: "A fast tempo confirms this lane." },
  commercialRead: { marketability: "high", rationale: "The track is commercially attractive and should perform strongly." },
  laneHypothesis: "The 156 BPM tempo points to Afrobeats.",
  releaseStrategy: { recommendation: "Pitch the 156 BPM track to high-energy playlists.", priorities: ["Verify rights and delivery."] },
  promotionPlan: { pitchingAngles: ["Lead with the 156 BPM energy."], playlistCategories: ["High-energy Afrobeats party mixes"] },
  labelPartnerFit: {
    partnerProfile: "An instrumental-focused boutique label is a strong fit for this recording.",
    criteriaToDemonstrate: ["Demonstrate instrumental production quality and playlist fit."],
    diligenceBeforeContact: "Prepare an instrumental pitch for the label.",
  },
  executionPlan: {
    days30: "Prepare the instrumental campaign and pitch to suitable labels.",
    days60: "Release the instrumental edit and begin playlist outreach.",
    days90: "Scale the campaign based on playlist response.",
  },
  productionArrangementGuidance: "Add a new instrumental bridge and strengthen the bass arrangement.",
  confidence: 0.75,
  scorecard: {
    tempoLaneFit: { score: 80, rationale: "Tempo supports the lane." },
    rhythmicConsistency: { score: 75, rationale: "The rhythm is consistent." },
  },
  evidenceLabels: [{ label: "OBSERVED", claim: "The track measures 156 BPM.", source: "uploaded_audio_master" }],
};

describe("Phillo evidence guardrails", () => {
  it("preserves unscored human listening prompts when evidence sanitization removes commercial claims", () => {
    const prompts = [
      "Does the first section establish a clear musical reason to continue listening?",
      "Would a listener replay or share the track, and what real listening evidence would support that judgement?",
      "Can a first-time listener describe the lane without prompting, and which audible details support that description?",
    ];
    const sanitized = sanitizeAssessmentForEvidence(
      { ...baseAssessment, humanListeningChecklist: prompts },
      { bpm: null, tempoConfidence: 0, rhythmFeatures: { tempoVerdict: { confirmation_status: "UNDETERMINED" } } },
      {},
    );
    expect(sanitized.humanListeningChecklist).toEqual(prompts);
  });


  it("preserves a source-returned genre cue and adjacent research lanes without upgrading them to confirmed audience positioning", () => {
    const assessment = {
      ...baseAssessment,
      aAndRPositioning: {
        primaryLane: "Afro Soul",
        adjacentLanes: ["Afro-R&B", "Highlife", "R&B"],
        rationale: "Primary genre is source-returned; adjacent styles are proposed listening and repertoire research lanes.",
      },
    };
    const sanitized = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
    }, {
      genre: "Afro Soul",
      fieldProvenance: { genre: "apple_music" },
      sources: [{ provider: "apple_music", evidenceClass: "RECOGNIZED" }],
    });
    expect(sanitized.aAndRPositioning.primaryLane).toBe("Afro Soul");
    expect(sanitized.aAndRPositioning.adjacentLanes).toEqual(["Afro-R&B", "Highlife", "R&B"]);
    expect(sanitized.aAndRPositioning.rationale).toContain("not a confirmed audience position");
    expect(sanitized.aAndRPositioning.rationale).toContain("not evidence of audience demand or commercial performance");
  });

  it("keeps user-reviewed human-vocal presence separate from mixed-master stem limitations", () => {
    const review = {
      status: "CONFIRMED",
      scope: "human_vocal_presence",
      source: "USER_REVIEW",
      note: "The report owner confirmed human-vocal presence in the submitted master.",
    };
    const result = sanitizeAssessmentForEvidence({
      ...baseAssessment,
      executiveSummary: "Human vocal presence cannot be verified without stem separation.",
      productionArrangementGuidance: "The vocal identity requires isolated stems before it can be confirmed.",
      risks: ["Vocal presence is undetermined, as the vocal diagnostics are signal-only and lack stem analysis, creating uncertainty around vocal clarity and lyrical intelligibility."],
      humanVocalReview: review,
    }, {
      vocalFeatures: { analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL" },
    }, {});
    const serialized = JSON.stringify(result);
    expect(result.humanVocalReview).toEqual(review);
    expect(serialized).toContain("Human-vocal presence is confirmed by report-owner listening review");
    expect(serialized).not.toContain("human-vocal identity is not confirmed");
    expect(serialized).not.toContain("Vocal presence is undetermined");
  });

  it("withholds playlist archetypes when no artist or campaign context is supplied", () => {
    const categories = [
      "Contemporary Afro Soul Vibes",
      "Late Night R and B Essentials",
      "Global African Soundscapes",
    ];
    const result = sanitizeAssessmentForEvidence({
      ...baseAssessment,
      promotionPlan: { ...baseAssessment.promotionPlan, playlistCategories: categories },
    }, {
      bpm: null,
      tempoConfidence: 0,
      genreClassification: { primaryGenre: null, abstained: true },
    }, {});
    expect(result.promotionPlan.playlistCategories).toEqual([]);
    expect(result.aAndRPositioning.primaryLane).toBe("");
  });

  it("rejects zero-confidence tempo even when a BPM value is present", () => {
    expect(isReliableTempo({ bpm: 156, tempoConfidence: 0, rhythmFeatures: { status: "measured" } })).toBe(false);
  });

  it("uses the same tempo acceptance floor as the detector", () => {
    expect(isReliableTempo({ bpm: 120, tempoConfidence: 0.5 })).toBe(true);
    expect(isReliableTempo({ bpm: 120, tempoConfidence: 0.499 })).toBe(false);
    expect(isReliableTempo({ bpm: 120, tempoConfidence: 0.9, abstentionReason: "ambiguous pulse" })).toBe(false);
    expect(isReliableTempo({ bpm: 120, tempoConfidence: 0.9, rhythmFeatures: { status: "measured", abstentionReason: "ambiguous pulse" } })).toBe(false);
    expect(isReliableTempo({ bpm: 0, tempoConfidence: 0.9 })).toBe(false);
    expect(isReliableTempo({ bpm: null, tempoConfidence: 0.9 })).toBe(false);
  });

  it("accepts only 40–220 BPM as a reportable tempo measurement", () => {
    expect(isReliableTempo({ bpm: 40, tempoConfidence: 0.9 })).toBe(true);
    expect(isReliableTempo({ bpm: 220, tempoConfidence: 0.9 })).toBe(true);
    expect(isReliableTempo({ bpm: 39.99, tempoConfidence: 0.9 })).toBe(false);
    expect(isReliableTempo({ bpm: 220.01, tempoConfidence: 0.9 })).toBe(false);
  });

  it("removes mismatched numeric tempo and loudness claims across assessment sections", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "The uploaded master measures 156 BPM. Integrated loudness is -14.0 LUFS.",
      creativeIdentity: "The measured tempo is 120 BPM and integrated loudness is -11.3 LUFS.",
      strengths: ["The track measures 156 BPM."],
      risks: ["The loudness is -14.0 LUFS."],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 120,
      tempoConfidence: 0.94,
      loudnessLufs: -11.32,
      loudnessRangeLu: 7.4,
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("156 BPM");
    expect(serialized).not.toContain("-14.0 LUFS");
    expect(result.creativeIdentity).toContain("120 BPM");
    expect(result.creativeIdentity).toContain("-11.3 LUFS");
  });

  it("filters out-of-range canonical octave alternatives and ignores legacy tempo candidate arrays", () => {
    const lines = buildTempoDiagnosticLines({
      sonicDna: {
        bpm: null,
        tempoCandidateBpm: 39,
        tempoConfidence: 0.8,
        rhythmFeatures: {
          candidateScores: [{ bpm: 39, score: 0.9 }, { bpm: 40, score: 0.8 }, { bpm: 220, score: 0.7 }, { bpm: 221, score: 0.6 }],
          candidateBpms: [39, 40, 220, 221],
          alternateTempo: 240,
          independentEstimator: { bpm: 250, score: 0.5 },
          confidence: 0.8,
          beatGridStatus: "tentative",
          tempoVerdict: {
            confirmation_status: "CANDIDATE",
            primary_candidate_bpm: 100,
            prominence_score: 0.8,
            octave_alternatives: [39, 40, 220, 221],
          },
        },
      },
    } as any).join(" ");

    expect(lines).toContain("Tempo candidate: 100 BPM;");
    expect(lines).toContain("Alternative pulse interpretations: 40 / 220 BPM.");
    expect(lines).not.toContain("39 BPM");
    expect(lines).not.toContain("221 BPM");
    expect(lines).not.toMatch(/score|confidence|probability|detector/i);
    expect(lines).not.toContain("Alternate half/double-time candidate");
    expect(lines).not.toContain("Independent low-frequency envelope estimate");
  });

  it("does not mislabel a missing genre tempo range as a failed tempo-confidence gate", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      bpm: 96,
      tempoConfidence: 0.94,
      genreClassification: { primaryGenre: null, abstained: true },
    });
    expect(result.scorecard.tempoLaneFit.score).toBeNull();
    expect(result.scorecard.tempoLaneFit.rationale).toContain("voting-confirmed uploaded-master tempo is available");
    expect(result.scorecard.tempoLaneFit.rationale).not.toContain("did not pass the confidence gate");
  });

  it("does not promote a canonical key when window consensus or resolver diagnostics are weak or missing", () => {
    const base = {
      status: "CONFIRMED",
      tonic: "B",
      mode: "minor",
      validWindowCount: 16,
      bootstrapShare: 0.99,
      windowAgreement: 0.5,
      runnerUpMargin: 0.08,
      thresholds: { minWindows: 3, minBootstrapShare: 0.8, minWindowAgreement: 0.7, minRunnerUpMargin: 0.025 },
    };
    expect(isReliableKey({ key: "B", mode: "minor", tonalResolution: base })).toBe(false);
    expect(isReliableKey({ key: "B", mode: "minor", tonalResolution: { ...base, windowAgreement: 0.8 } })).toBe(true);
    expect(isReliableKey({ key: "B", mode: "minor", tonalResolution: { ...base, windowAgreement: 0.8, bootstrapShare: undefined } })).toBe(false);
  });

  it("enforces the approved key reportability floors while retaining lower provisional candidates", () => {
    expect(isReliableKey({ key: "C", mode: "major", keyConfidence: 0.8, keySegmentAgreement: 0.8 })).toBe(true);
    expect(isReliableKey({ key: "C", mode: "major", keyConfidence: 0.799, keySegmentAgreement: 0.95 })).toBe(false);
    expect(isReliableKey({ key: "C", mode: "major", keyConfidence: 0.95, keySegmentAgreement: 0.799 })).toBe(false);
    expect(isReliableKey({ key: "C", mode: "major", keyConfidence: 0.95, keySegmentAgreement: 0.95, harmonicFeatures: { status: "insufficient_evidence" } })).toBe(false);
    expect(isReliableKey({ key: null, mode: null, keyConfidence: 0.99, keySegmentAgreement: 1 })).toBe(false);
  });


  it("reconciles key-related assessment copy to the persisted provisional tonal candidates", () => {
    const assessment = {
      ...baseAssessment,
      productionArrangementGuidance: "The tonal centre is provisional; B-minor scores 1.179 and D-major 1.062 but both fall short of required consensus, so reinforce a single key with a pedal tone. Keep the vocal range neutral to accommodate B-minor or D-major tonalities.",
      releaseStrategy: {
        recommendation: "The provisional key is B-minor and should be finalized for metadata.",
        priorities: ["Finalize key metadata after checking the key candidates.", "Verify rights and delivery."],
      },
      scorecard: {
        ...baseAssessment.scorecard,
        tonalConsensus: { score: null, rationale: "Key detection yielded two candidates (B-minor and D-major) with low consensus." },
      },
      evidenceGaps: ["Key candidates B-minor and D-major remain provisional."],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      harmonicFeatures: {
        windowConsensus: { winner: "A:major", windowCount: 16, observedAgreement: 0.375 },
        independentEstimator: { key: "A", mode: "major", score: 0.69825 },
        tonalResolution: {
          status: "PROVISIONAL",
          tonic: "B",
          mode: "minor",
          candidates: [
            { tonic: "B", mode: "minor", score: 1.178903, bootstrapShare: 0.386719, windowAgreement: 0.3125 },
            { tonic: "E", mode: "minor", score: 1.178693, bootstrapShare: 0.375, windowAgreement: 0.125 },
          ],
          bootstrapShare: 0.386719,
          windowAgreement: 0.3125,
          runnerUpMargin: 0.000178,
          thresholds: { minBootstrapShare: 0.8, minWindowAgreement: 0.7, minRunnerUpMargin: 0.025 },
        },
      },
    });
    const serialized = JSON.stringify(result);
    expect(serialized).toContain("B minor");
    expect(serialized).toContain("E minor");
    expect(serialized).toContain("These readings are too close to assign one key.");
    expect(serialized).not.toContain("do not support assigning a single key");
    expect(serialized).not.toMatch(/legacy harmonic-window|pitch-frequency estimator|bootstrap|runner-up margin/i);
    expect(serialized).not.toContain("independent pitch-frequency estimator A major");
    expect(serialized).not.toContain("D major");
    expect(serialized).not.toContain("reinforce a single key");
  });

  it("removes taxonomy genre claims from free text when provider classification abstains", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      bpm: 120,
      tempoConfidence: 0.82,
      genreClassification: { primaryGenre: null, abstained: true },
    });
    const { promotionPlan: _proposedPlaylistResearch, ...freeformClaims } = result;
    expect(JSON.stringify(freeformClaims)).not.toMatch(/Afrobeats|Afro Soul/i);
    expect(result.aAndRPositioning.primaryLane).toBe("");
  });

  it("forces marketability to undetermined without verified source-attributed commercial metrics", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      genreClassification: { primaryGenre: "Afrobeats", confidence: 0.9, abstained: false },
    });
    expect(result.commercialRead.marketability).toBe("undetermined");
    expect(result.commercialRead.rationale).toContain("ISRC-linked catalogue evidence");
    expect(result.commercialRead.rationale).toContain("platform analytics for a defined reporting period");
  });

  it("reconciles present-but-conflicting album metadata instead of calling it missing", () => {
    const assessment = {
      ...baseAssessment,
      evidenceGaps: ["Album title is missing from the release metadata."],
      limitations: ["The album field is unavailable."],
      risks: ["The album is missing and identity context is incomplete."],
      scorecard: {
        ...baseAssessment.scorecard,
        metadataCompleteness: { score: 35, rationale: "Album title is missing from all available metadata sources." },
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, null, {
      album: "Hole-Hearted",
      reconciliation: { conflicts: [{ field: "album", values: ["Hole-Hearted - EP", "Hole-Hearted"] }] },
    });
    expect(result.scorecard.metadataCompleteness.score).toBeNull();
    expect(result.scorecard.metadataCompleteness.rationale).toContain("album conflict is documented");
    expect(result.evidenceGaps.join(" ")).toContain("Album metadata is present but conflicting");
    expect(JSON.stringify(result)).not.toMatch(/album (?:title )?(?:is )?(?:missing|unavailable)/i);
  });

  it("retains a model marketability verdict only when verified source-attributed metrics and a reporting period exist", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      genreClassification: { primaryGenre: "Afrobeats", confidence: 0.9, abstained: false },
    }, {
      commercialEvidence: {
        verified: true,
        source: "Spotify for Artists",
        reportingPeriod: "2026-10",
        streams: 1200,
      },
    });
    expect(result.commercialRead.marketability).toBe("high");
  });

  it("blocks loudness optimisation claims near -11 LUFS and brightness claims below 2 kHz", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "The master measures -11 LUFS and needs loudness optimisation. The 1.9 kHz spectral centroid makes the recording bright.",
      productionArrangementGuidance: "Increase loudness to reach a louder target and make the low-mid spectrum brighter.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      loudnessLufs: -11,
      spectralCentroidHz: 1900,
      channels: 2,
      genreClassification: { primaryGenre: "Pop", abstained: false, genres: [{ label: "Pop" }] },
    });
    expect(JSON.stringify(result)).not.toMatch(/loudness optimisation|increase loudness|1\.9 kHz.*bright|makes the recording bright|spectrum brighter/i);
  });

  it("flags a mono master as a delivery compatibility risk", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      provenance: "uploaded_audio_master",
      channels: 1,
      genreClassification: { primaryGenre: "Pop", abstained: false, genres: [{ label: "Pop" }] },
    });
    expect(result.risks.join(" ")).toMatch(/Mono master delivery risk/i);
  });

  it("restricts freeform A&R genre labels to taxonomy-backed labels", () => {
    const assessment = {
      ...baseAssessment,
      aAndRPositioning: { primaryLane: "Afro-pop Fusion", adjacentLanes: ["Afro Soul"], rationale: "A provisional lane." },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      genreClassification: { primaryGenre: "Pop", abstained: false, genres: [{ label: "Pop" }] },
    }, {
      genre: "Pop",
      fieldProvenance: { genre: "apple_music" },
      catalogSources: [{ platform: "apple_music", status: "recognized" }],
    });
    expect(result.aAndRPositioning.primaryLane).toBe("Pop");
    expect(result.aAndRPositioning.adjacentLanes).toEqual(["R&B", "Hip-Hop", "House"]);
  });

  it("nulls tempo-derived scores and removes unsupported tempo claims when confidence is zero", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      provenance: "uploaded_audio_master",
      bpm: 156,
      tempoConfidence: 0,
      rhythmFeatures: { status: "measured" },
      genreClassification: { primaryGenre: null, abstained: true },
    });
    expect(result.scorecard.tempoLaneFit.score).toBeNull();
    expect(result.scorecard.rhythmicConsistency.score).toBeNull();
    expect(result.risks).not.toContain("Tempo and groove consistency require review.");
    expect(JSON.stringify(result)).not.toMatch(/156\s*BPM|high-energy|fast tempo|tempo confirms/i);
    expect(result.aAndRPositioning.primaryLane).toBe("");
    expect(result.aAndRPositioning.adjacentLanes).toEqual([]);
  });

  it("normalizes stale tempo and key uncertainty prose to the persisted uploaded-master candidates", () => {
    const assessment = {
      ...baseAssessment,
      risks: [
        "Tempo and confidence metrics could not be fully determined, leaving rhythm-based curation parameters temporarily unverified.",
        "Tonal center remains provisional due to low window consensus, which may impact downstream harmonic compatibility mapping.",
        "The recording has a possible F# major tonal centre.",
      ],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      tempoCandidateBpm: 100,
      rhythmFeatures: { tempoVerdict: { confirmation_status: "CANDIDATE", primary_candidate_bpm: 100 } },
      harmonicFeatures: {
        tonalResolution: {
          status: "PROVISIONAL",
          tonic: "F#",
          mode: "major",
          candidates: [{ tonic: "F#", mode: "major" }, { tonic: "C#", mode: "major" }],
        },
      },
    });
    const risks = result.risks.join(" ");
    expect(risks).not.toMatch(/Tempo and confidence metrics could not be fully determined|Tonal center remains provisional due to low window consensus|possible F# major tonal centre/i);
    expect(risks).toContain("tempo candidate of 100 BPM");
    expect(risks).toContain("Competing key readings:");
  });

  it("rejects the production-style spectral-balance claim as an unsupported creative strength", () => {
    const sanitized = sanitizeAssessmentForEvidence({
      ...baseAssessment,
      strengths: [
        "ACOUSTIC PROFILE shows a well-balanced spectral distribution (mid-band energy 0.38, low-band 0.51) suitable for diverse playback environments.",
      ],
    }, {
      provenance: "uploaded_audio_master",
      rmsEnvelopeSpreadDb: 11,
    }, { catalogSources: [] });

    expect(sanitized.strengths).toEqual([]);
  });

  it("preserves tempo and lane claims when tempo confidence and provider genre evidence are adequate", () => {
    const result = sanitizeAssessmentForEvidence(baseAssessment, {
      provenance: "uploaded_audio_master",
      bpm: 120,
      tempoConfidence: 0.82,
      genreClassification: { primaryGenre: "Afrobeats", confidence: 0.9, abstained: false },
    });
    expect(result.scorecard.tempoLaneFit.score).toBe(100);
    expect(result.aAndRPositioning.primaryLane).toBe("Afrobeats");
  });

  it("does not assert instrumental or vocal absence when vocal analysis was not performed", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "This is an instrumental track with no vocals, although vocal analysis was not performed.",
      releaseStrategy: { recommendation: "Without vocal content, target instrumental playlists.", priorities: ["Pitch to instrumental playlists."] },
      promotionPlan: { pitchingAngles: ["Promote this vocal-free instrumental beat."], playlistCategories: ["Instrumental lo-fi playlists"] },
      evidenceGaps: ["Vocal analysis was not performed because no vocal-activity model is configured."],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      vocalFeatures: { status: "not_analyzed", reason: "No vocal analysis model is configured." },
    });
    expect(JSON.stringify(result)).not.toMatch(/instrumental|vocal-free|no vocals|without vocal content/i);
    expect(JSON.stringify(result)).toContain("Vocal analysis was not performed");
  });

  it("withholds track-specific release and partner recommendations when overall assessment confidence is zero", () => {
    const result = sanitizeAssessmentForEvidence({ ...baseAssessment, confidence: 0 }, {
      provenance: "uploaded_audio_master",
      bpm: 95,
      tempoConfidence: 0,
      vocalFeatures: { status: "not_analyzed" },
      genreClassification: { primaryGenre: null, abstained: true },
    });
    expect(result.releaseStrategy.recommendation).toBe("");
    expect(result.labelPartnerFit.partnerProfile).toBe("");
    expect(result.executionPlan.days30).toBe("");
    expect(result.productionArrangementGuidance).toBe("");
  });
  it("withholds creative positioning and inferred evidence when overall confidence is zero even if individual signals are reliable", () => {
    const assessment = {
      ...baseAssessment,
      confidence: 0,
      creativeIdentity: "A reliable tempo and provider genre establish a definitive Afrobeats identity.",
      strengths: ["The track has a strong Afrobeats identity and a clear audience lane."],
      evidenceLabels: [{ label: "INFERRED", claim: "This track is Afrobeats.", source: "groq_assessment" }],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 120,
      tempoConfidence: 0.95,
      rhythmFeatures: { status: "measured" },
      genreClassification: { primaryGenre: "Afrobeats", confidence: 0.9, abstained: false },
    });
    expect(result.creativeIdentity).toBe("");
    expect(result.strengths.join(" ")).not.toMatch(/Afrobeats|strong audience lane/i);
    expect(JSON.stringify(result.evidenceLabels)).not.toContain("This track is Afrobeats");
    expect(result.aAndRPositioning.primaryLane).toBe("");
  });

  it("does not use key confidence as a rationale for an unmeasured dynamic-range dimension", () => {
    const assessment = {
      ...baseAssessment,
      confidence: 0.75,
      scorecard: {
        ...baseAssessment.scorecard,
        dynamicRangeLoudness: {
          score: 74,
          rationale: "Key confidence is low in this partial fixture; this null score is intentional.",
        },
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      keyConfidence: 0.06,
      dynamicRangeDb: null,
      loudnessLufs: null,
      rmsLevelDbfs: null,
    });
    expect(result.scorecard.dynamicRangeLoudness.score).toBeNull();
    expect(result.scorecard.dynamicRangeLoudness.rationale).toContain("destination-specific integrated-loudness");
    expect(result.scorecard.dynamicRangeLoudness.rationale).not.toContain("Key confidence");
  });

  it("keeps RMS-envelope technical readiness unscored without destination-specific delivery targets", () => {
    const assessment = {
      ...baseAssessment,
      scorecard: {
        ...baseAssessment.scorecard,
        dynamicRangeLoudness: { score: 78, rationale: "A model-generated technical readiness score." },
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      dynamicRangeDb: 22.36,
      loudnessLufs: -15.1,
      loudnessRangeLu: 10.8,
      truePeakDbfs: -2.3,
      rmsLevelDbfs: -20.3,
    });
    expect(result.scorecard.dynamicRangeLoudness.score).toBeNull();
    expect(result.scorecard.dynamicRangeLoudness.rationale).toContain("destination-specific integrated-loudness");
    expect(result.scorecard.dynamicRangeLoudness.rationale).not.toContain("model-generated");
  });

  it("withholds every numeric score when overall assessment confidence is zero", () => {
    const assessment = {
      ...baseAssessment,
      confidence: 0,
      scorecard: {
        ...baseAssessment.scorecard,
        dynamicRangeLoudness: { score: 78, rationale: "Key confidence is low; this does not justify a dynamic-range score." },
        metadataCompleteness: { score: 65, rationale: "A populated test score that must be withheld when the overall assessment has zero confidence." },
        releaseReadiness: { score: 72, rationale: "A populated test score that must be withheld when the overall assessment has zero confidence." },
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 95,
      tempoConfidence: 0,
      vocalFeatures: { status: "not_analyzed" },
      genreClassification: { primaryGenre: null, abstained: true },
    });
    expect(Object.values(result.scorecard).every((dimension) => dimension.score === null)).toBe(true);
    expect(Object.values(result.scorecard).every((dimension) => /^Not scored:/i.test(dimension.rationale))).toBe(true);
    expect(result.scorecard.dynamicRangeLoudness.rationale).not.toContain("Key confidence");
    expect(result.scorecard.dynamicRangeLoudness.rationale).toContain("No destination-specific loudness or peak targets were supplied");
  });

  it("removes specific key and mode assertions from narrative when key confidence is below the reporting gate", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "The recording is in F-sharp major with a confident tonal center.",
      creativeIdentity: "F# major gives the track a resolved, uplifting harmonic identity.",
      strengths: ["The F-sharp major key creates a memorable harmonic color."],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      key: "F#",
      mode: "major",
      keyConfidence: 0.049,
      keySegmentAgreement: 0.5,
      harmonicFeatures: { status: "insufficient_evidence" },
    });
    expect(JSON.stringify(result)).not.toMatch(/F-sharp major|F# major|tonal center|harmonic identity/i);
  });

  it("withholds low-confidence tempo/key and unperformed-vocal claims from the evidence ledger", () => {
    const assessment = {
      ...baseAssessment,
      evidenceLabels: [
        { label: "OBSERVED", claim: "Tempo estimate: 95 BPM.", source: "uploaded_audio_master" },
        { label: "OBSERVED", claim: "Key and mode: F-sharp major.", source: "uploaded_audio_master" },
        { label: "OBSERVED", claim: "Vocal analysis confirms an instrumental recording.", source: "uploaded_audio_master" },
        { label: "OBSERVED", claim: "RMS loudness level: -11.32 dBFS.", source: "uploaded_audio_master" },
        { label: "OBSERVED", claim: "Measured dynamic range: 13.11 dB.", source: "uploaded_audio_master" },
      ],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 95,
      tempoConfidence: 0,
      key: "F#",
      mode: "major",
      keyConfidence: 0.049,
      keySegmentAgreement: 0.5,
      rmsLevelDbfs: -11.32,
      dynamicRangeDb: 13.11,
      vocalFeatures: { status: "not_analyzed" },
    });
    const claims = result.evidenceLabels.map((entry) => entry.claim).join(" ");
    expect(claims).not.toMatch(/tempo|BPM|key and mode|major|vocal|instrumental/i);
    expect(claims).toContain("RMS loudness level: -11.32 dBFS");
    expect(claims).toContain("Measured RMS-envelope spread (internal proxy; not mastering dynamic range): 13.11 dB");
  });


  it("withholds unsupported numeric claims for duration, sample rate, channels and acoustic descriptors", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "Duration is 180 seconds. Sample rate is 48000 Hz. The master has 2 channels. RMS energy is 0.42 and zero-crossing rate is 0.125.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master", durationSeconds: 179.5, sampleRate: 44100, channels: 1,
      rmsEnergy: 0.31, zeroCrossingRate: 0.09,
    });
    expect(result.executiveSummary).not.toMatch(/180 seconds|48000 Hz|2 channels|0.42|0.125/);
  });

  it("retains rounded numeric acoustic claims only when they match the uploaded-master measurement", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "Duration is 179.5 seconds. Sample rate is 44100 Hz. The master has 1 channel. RMS energy is 0.31 and zero-crossing rate is 0.09.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master", durationSeconds: 179.5, sampleRate: 44100, channels: 1,
      rmsEnergy: 0.31, zeroCrossingRate: 0.09,
    });
    expect(result.executiveSummary).toContain("179.5 seconds");
    expect(result.executiveSummary).toContain("44100 Hz");
    expect(result.executiveSummary).toContain("1 channel");
    expect(result.executiveSummary).toContain("0.31");
    expect(result.executiveSummary).toContain("0.09");
  });

  it("fills all six scorecard dimensions when a zero-confidence assessment is incomplete", () => {
    const assessment = {
      ...baseAssessment,
      confidence: 0,
      scorecard: {
        tempoLaneFit: { score: 88, rationale: "Unsupported populated fixture score." },
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 95,
      tempoConfidence: 0,
      vocalFeatures: { status: "not_analyzed" },
    });
    const required = [
      "tempoLaneFit",
      "rhythmicConsistency",
      "tonalConsensus",
      "dynamicRangeLoudness",
      "metadataCompleteness",
      "releaseReadiness",
    ];
    expect(Object.keys(result.scorecard).sort()).toEqual(required.sort());
    expect(Object.values(result.scorecard).every((dimension) => dimension.score === null)).toBe(true);
    expect(Object.values(result.scorecard).every((dimension) => /^Not scored:/i.test(dimension.rationale))).toBe(true);
    expect(result.strengths).toEqual([]);
  });

  it("keeps catalogue identity reconciliation out of creative strengths", () => {
    const assessment = {
      ...baseAssessment,
      strengths: [
        "Reconciled metadata from tidal and apple_music confirms title, artist, album, ISRC, and primary genre Pop with confidence 1, providing a solid identity foundation.",
        "The measured opening leaves clear space for the lead vocal and establishes an intimate first impression.",
      ],
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 92,
      tempoConfidence: 0.9,
      genreClassification: { primaryGenre: "Pop", abstained: false },
    }, {
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      releaseDate: "1982-11-30",
      isrc: "USSM19902992",
      reconciliation: { reconciledFields: ["artist", "title", "album", "isrc", "genre"] },
    });
    expect(result.strengths).toEqual([
      "The measured opening leaves clear space for the lead vocal and establishes an intimate first impression.",
    ]);
  });

  it("removes claims that release details are reconciled while Page 2 identity fields remain unconfirmed", () => {
    const assessment = {
      ...baseAssessment,
      verificationMethod: "This multi-source triangulation satisfies the requirement for RECONCILED release details and OBSERVED audio evidence, establishing the Pop lane.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      bpm: null,
      tempoConfidence: 0,
      genreClassification: { primaryGenre: "Pop", abstained: false },
    }, {
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      releaseDate: "1982-11-30",
      isrc: "USSM19902992",
      reconciliation: { reconciledFields: ["artist", "title"] },
    });
    expect(result.verificationMethod).not.toMatch(/RECONCILED release details/i);
    expect(result.verificationMethod).toContain("Release details remain subject to independent source review.");
  });

  it("removes unreviewed verse-chorus claims from comparison methodology", () => {
    const assessment = {
      ...baseAssessment,
      verificationMethod: "First, verify the recording identity. Second, examine the audio file for pop-typical structural markers (verse-chorus form, length ~4 min, stereo field, moderate loudness) which are present in OBSERVED data. This multi-source triangulation establishes the Pop lane with high confidence.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      vocalArrangementAnalysis: {
        arrangementAnalysis: {
          sections: [
            { role: "Unassigned", label: "Section 1", candidateRole: "Verse 1", roleStatus: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-1", startSeconds: 10, endSeconds: 40, status: "PROVISIONAL", confidence: 0.81 },
            { role: "Section 2", label: "Section 2", candidateRole: "Chorus 1", roleStatus: "HUMAN_REVIEWED", humanReviewSource: "USER_REVIEW", humanReviewAuditId: "review-2", startSeconds: 40, endSeconds: 70, status: "PROVISIONAL", confidence: 0.79 },
          ],
        },
      },
    }, {
      artist: "Michael Jackson",
      title: "Human Nature",
      genre: "Pop",
      reconciliation: { reconciledFields: ["artist", "title", "genre"] },
    });
    expect(result.verificationMethod).not.toMatch(/pop-typical structural markers|verse-chorus form/i);
    expect(result.verificationMethod).toMatch(/musical role labels remain unassigned pending human listening review/i);
    expect(result.verificationMethod).toMatch(/provisional Pop lane hypothesis/i);
    expect(result.verificationMethod).not.toMatch(/establishing the Pop lane with high confidence/i);
  });

  it("removes whole-recording and release-date claims when only artist, title and album are reconciled", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "The track Human Nature shows fully reconciled metadata across Tidal, Apple Music and ID3.",
      executionPlan: {
        days30: "Create a concise briefing that outlines the song’s provenance, confirmed release date (30 Nov 1982), and the fact that the track is RECONCILED from multiple independent sources.",
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {}, {
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      releaseDate: "1982-11-30",
      isrc: "USSM19902992",
      reconciliation: {
        reconciledFields: ["artist", "title", "album"],
        conflicts: [],
        releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }],
      },
    });
    expect(result.executiveSummary).not.toMatch(/fully reconciled metadata/i);
    expect(result.executionPlan.days30).not.toMatch(/confirmed release date|release date.*confirmed|track is RECONCILED/i);
    expect(result.executionPlan.days30).toContain("subject to independent source review");
  });

  it("does not claim a reconciled platform genre consensus when Page 2 has no genre source", () => {
    const assessment = {
      ...baseAssessment,
      verificationMethod: "First, confirm that both providers independently assign the primary genre Pop (RECONCILED evidence). Key uncertainty does not override the strong platform consensus.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {}, {
      artist: "Michael Jackson",
      title: "Human Nature",
      reconciliation: { reconciledFields: ["artist", "title"] },
    });
    expect(result.verificationMethod).toContain("Page 2 records genre as unavailable; provider genre tags have not been source-reconciled.");
    expect(result.verificationMethod).not.toMatch(/RECONCILED evidence|strong platform consensus/i);
  });

  it("does not imply stem separation is required to verify human vocals", () => {
    const assessment = {
      ...baseAssessment,
      executiveSummary: "Vocal presence cannot be verified without stem separation, introducing uncertainty for downstream processing.",
    };
    const result = sanitizeAssessmentForEvidence(assessment, {}, {});
    expect(result.executiveSummary).toMatch(/vocal-like activity|vocal-range activity/i);
    expect(result.executiveSummary).not.toMatch(/stem separation|isolated stems?/i);
  });

});
 
describe("deterministic evidence scorecard",()=>{
 it("scores source-backed metadata completeness and discounts conflicting identity fields",()=>{
  const result=sanitizeAssessmentForEvidence(baseAssessment,{
   provenance:"uploaded_audio_master",bpm:165,tempoConfidence:0.08,key:"C",mode:"major",keyConfidence:0.12,keySegmentAgreement:0.5,
   rhythmFeatures:{beatGridStatus:"tentative",beatTimesSeconds:Array.from({length:32},(_,index)=>index*0.36)},
   genreClassification:{primaryGenre:"Pop",abstained:false,genres:[{id:"pop",label:"Pop",confidence:0.9,sources:["apple_music"]}],adjacentLanes:["R&B","Hip-Hop","House"]},
  },{
   artist:"Artist",title:"Track",album:"Album",isrc:"USABC1234567",label:"Label",releaseDate:"2025-01-01",genre:"Pop",
   fieldProvenance:{artist:"tidal",title:"apple_music",album:"tidal",isrc:"musicbrainz",label:"tidal",releaseDate:"apple_music",genre:"apple_music"},
   reconciliation:{conflicts:[{field:"artist",values:["Artist","Artist & Orchestra"]},{field:"title",values:["Track","Track (Video)"]}]},
  });
  expect(result.scorecard.metadataCompleteness.score).toBe(75);
  expect(result.scorecard.tempoLaneFit.score).toBeNull();
  expect(result.scorecard.rhythmicConsistency.score).toBeNull();
  expect(result.scorecard.releaseReadiness.score).toBeNull();
  expect(result.scorecard.tempoLaneFit.rationale).not.toBe(result.scorecard.rhythmicConsistency.rationale);
 });
});


describe("independent tuning reliability", () => {
  it("accepts a measured tuning offset even when key confidence is unresolved", () => {
    expect(hasMultipleTuningWindows({ key: null, mode: null, keyConfidence: 0.12, keyTuningCents: 18, tuningEvidenceWindows: 3 })).toBe(true);
  });

  it("rejects tuning offsets without multiple supporting tonal windows", () => {
    expect(hasMultipleTuningWindows({ keyTuningCents: 18, tuningEvidenceWindows: 1 })).toBe(false);
    expect(hasMultipleTuningWindows({ keyTuningCents: null, tuningEvidenceWindows: 4 })).toBe(false);
    expect(hasMultipleTuningWindows({ keyTuningCents: 62, tuningEvidenceWindows: 4 })).toBe(false);
  });
});


describe("Circle of Fifths reportability contract", () => {
  const confirmedResolution = {
    status: "CONFIRMED", tonic: "C", mode: "major", reasonCodes: [],
    candidates: [{ tonic: "C", pitchClass: 0, mode: "major", score: 0.5, bootstrapShare: 0.9, windowAgreement: 0.75, margin: 0.08 }],
    bootstrapShare: 0.9, windowAgreement: 0.75, runnerUpMargin: 0.08,
    validWindowCount: 8, meanSalience: 0.6, method: "circle_of_fifths_audio_first_v1",
    thresholds: { minWindows: 3, minMeanSalience: 0.12, minBootstrapShare: 0.8, minWindowAgreement: 0.7, minRunnerUpMargin: 0.025 },
  } as const;

  it("honours a confirmed tonal resolution without reapplying the legacy 0.80 agreement gate", () => {
    expect(isReliableKey({
      key: "C", mode: "major", keyConfidence: 0.42, keySegmentAgreement: 0.75,
      tonalResolution: confirmedResolution,
    })).toBe(true);
  });

  it("does not let a confirmed status override a mismatched tonic or mode", () => {
    expect(isReliableKey({
      key: "D", mode: "major", keyConfidence: 0.99, keySegmentAgreement: 0.99,
      tonalResolution: confirmedResolution,
    })).toBe(false);
    expect(isReliableKey({
      key: "C", mode: "minor", keyConfidence: 0.99, keySegmentAgreement: 0.99,
      tonalResolution: confirmedResolution,
    })).toBe(false);
  });

  it("keeps provisional tonal resolutions out of the confirmed key field", () => {
    expect(isReliableKey({
      key: "C", mode: "major", keyConfidence: 0.99, keySegmentAgreement: 0.99,
      tonalResolution: { ...confirmedResolution, status: "PROVISIONAL" },
    })).toBe(false);
  });

  it("preserves legacy confirmed resolver records that predate diagnostic fields", () => {
    expect(isReliableKey({
      key: "E", mode: "minor", keyConfidence: 0.9, keySegmentAgreement: 0.9,
      tonalResolution: { status: "CONFIRMED", tonic: "E", mode: "minor", candidates: [{ tonic: "E", mode: "minor", score: 0.9 }] },
    })).toBe(true);
  });

  it("rejects weak recorded window agreement even when bootstrap share is high", () => {
    expect(isReliableKey({
      key: "A", mode: "major", keyConfidence: 0.99, keySegmentAgreement: 0.99,
      tonalResolution: {
        ...confirmedResolution, tonic: "A", candidates: [{ tonic: "A", mode: "major", score: 0.9 }],
        bootstrapShare: 0.99, windowAgreement: 0.5, runnerUpMargin: 0.08, validWindowCount: 16,
      },
    })).toBe(false);
  });

});


describe("executive report specificity guardrails", () => {
  it("removes generic campaign, partner and execution templates when artist-specific context is absent", () => {
    const result = sanitizeAssessmentForEvidence({ ...structuredClone(baseAssessment), referencesToVerify: ["Comparable reference A"] }, null, {
      genre: "Pop",
      fieldProvenance: { genre: "apple_music" },
      catalogSources: [{ platform: "apple_music", status: "recognized" }],
      externalResearch: { items: [{ sourceQuality: "secondary", use: "context_only", sourceUrl: "https://example.invalid" }] },
    }) as any;
    expect(result.promotionPlan).toMatchObject({
      preRelease: expect.stringContaining("No artist-approved pre-release brief"),
      releaseWindow: expect.stringContaining("Release date and edition details"),
      postRelease: expect.stringContaining("No artist-approved post-release campaign brief"),
      contentIdeas: [], pitchingAngles: [], playlistCategories: [],
      industryPractice: expect.stringContaining("No source record for a named label or partner"),
    });
    expect(result.executionPlan).toEqual({ days30: "", days60: "", days90: "" });
    expect(result.releaseStrategy.recommendation).toContain("Do not approve external campaign activity");
    expect(result.releaseStrategy.priorities).toEqual([]);
    expect(result.productionArrangementGuidance).toBe("");
    expect(result.industryPractice).toBe("");
    expect(result.labelPartnerFit).toMatchObject({
      partnerProfile: expect.stringContaining("not established from this recording alone"),
      criteriaToDemonstrate: [],
      diligenceBeforeContact: expect.stringContaining("Before contact, verify"),
      industryPractice: expect.stringContaining("No source record for a named label or partner"),
    });
    expect(result.referencesToVerify).toEqual([]);
    expect(result.laneHypothesis).toContain("Source-returned genre context");
    expect(result.laneHypothesis).toContain("not independently reconciled genre consensus");
  });

  it("does not let model-generated artist context authenticate its own campaign template", () => {
    const assessment = {
      ...structuredClone(baseAssessment),
      artistMarketContext: {
        positioningStatement: "An artist-led alternative soul project with a distinctive live performance identity.",
        audienceSegments: [{ label: "Independent soul listeners", status: "hypothesis" }],
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, null, {}) as any;
    expect(result.promotionPlan.contentIdeas).toEqual([]);
    expect(result.promotionPlan.pitchingAngles).toEqual([]);
    expect(result.promotionPlan.playlistCategories).toEqual([]);
    expect(result.promotionPlan.preRelease).toContain("No artist-approved pre-release brief");
    expect(result.promotionPlan.postRelease).toContain("No artist-approved post-release campaign brief");
    expect(result.executionPlan).toEqual({ days30: "", days60: "", days90: "" });
    expect(result.releaseStrategy.recommendation).toContain("Do not approve external campaign activity");
    expect(result.labelPartnerFit.partnerProfile).toContain("not established from this recording alone");
  });

  it("preserves campaign strategy when artist goals and audience context are actually supplied", () => {
    const assessment = {
      ...structuredClone(baseAssessment),
      executionPlan: { ...baseAssessment.executionPlan, days30: "Build the artist-specific campaign around the documented live-performance goal." },
      promotionPlan: { ...baseAssessment.promotionPlan, contentIdeas: ["Produce a visual asset that reflects the artist's approved live-performance identity."], playlistCategories: ["Artist-approved live soul set research"] },
    };
    const result = sanitizeAssessmentForEvidence(assessment, null, {
      artistMarketContext: {
        positioningStatement: "Artist-led alternative soul project built around live vocal performance and original repertoire.",
        audienceSegments: [{ label: "Existing independent soul listeners", status: "hypothesis" }],
        goals: ["Build a live audience in the artist's confirmed home market."],
      },
    }) as any;
    expect(result.promotionPlan.contentIdeas.length).toBeGreaterThan(0);
    expect(result.promotionPlan.playlistCategories).toContain("Artist-approved live soul set research");
    expect(result.executionPlan.days30).toContain("artist-specific campaign");
  });

  it("downgrades one-provider genre claims, removes unsupported mix-quality claims and deduplicates findings", () => {
    const repeated = "Genre classification is confirmed as Pop with confidence 1 by Apple Music, aligning with historical market positioning and facilitating genre-based playlist placement.";
    const result = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      strengths: [repeated, repeated, "Spectral flatness median (0.09) suggests a clean mix with limited harshness for diverse playback systems."],
      productionArrangementGuidance: "The spectral centroid suggests adding airy synth pads or brushed cymbals to enhance presence.",
    }, { spectralCentroidHz: 1200 }, {
      genre: "Pop",
      fieldProvenance: { genre: "apple_music" },
      catalogSources: [{ platform: "apple_music", status: "recognized" }],
    });
    expect(result.strengths).toEqual([]);
    expect(result.verificationMethod).toContain("One source (apple_music) lists Pop");
    expect(result.verificationMethod).not.toMatch(/confirmed genre consensus|audience fit|playlist placement/i);
    expect(result.productionArrangementGuidance).toBe("");
  });
});



describe("low-confidence executive publication gate", () => {
  it("withholds track-specific A&R findings and campaign plans below 50 percent provider confidence", () => {
    const result = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      confidence: 0.45,
    }, null, {
      artistMarketContext: {
        positioningStatement: "Artist-led alternative soul project built around live vocal performance and original repertoire.",
        audienceSegments: [{ label: "Existing independent soul listeners", status: "hypothesis" }],
        goals: ["Build a live audience in the artist's confirmed home market."],
      },
    }) as any;
    expect(result.executiveSummary).toBe("");
    expect(result.creativeIdentity).toBe("");
    expect(result.strengths).toEqual([]);
    expect(result.risks).toEqual([]);
    expect(result.releaseStrategy).toEqual({ recommendation: "", priorities: [] });
    expect(result.promotionPlan.contentIdeas).toEqual([]);
    expect(result.executionPlan).toEqual({ days30: "", days60: "", days90: "" });
    expect(result.productionArrangementGuidance).toBe("");
  });
});



describe("canonical uploaded-master evidence gate", () => {
  it("retains master-grounded A&R findings when the submission marker is present but Sonic DNA provenance is provider_metadata", () => {
    const result = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      confidence: 0.45,
      strengths: ["The recording sustains a distinctive melodic motif across its central passage."],
      risks: [],
      humanListeningChecklist: ["Review the transition into the final passage against the uploaded master."],
    }, {
      provenance: "provider_metadata",
      durationSeconds: 180,
      bpm: 100,
      tempoConfidence: 0.9,
    }, {
      masterAudio: { provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" },
    }) as any;

    expect(result.strengths).toContain("The recording sustains a distinctive melodic motif across its central passage.");
    expect(result.humanListeningChecklist).toContain("Review the transition into the final passage against the uploaded master.");
  });

  it("preserves field-grounded findings and diligence actions when overall A&R confidence is low", () => {
    const assessment = {
      ...baseAssessment,
      confidence: 0.42,
      executiveSummary: "The uploaded master has a measured 96 BPM pulse; confirm the recording version before external pitching.",
      strengths: ["The measured arrangement contains a recurring rhythmic figure that can anchor the A&R listening discussion."],
      releaseStrategy: {
        recommendation: "Confirm the recording version and identifiers against distributor records before approving catalogue metadata or external pitching.",
        priorities: ["Reconcile the album and release-version conflict against the distributor record."],
      },
      executionPlan: {
        days30: "Confirm the recording identity and rights clearance before external pitching.",
        days60: "Complete human listening review and document the approved master version.",
        days90: "Reconcile the release version and rights-clearance records before re-pitching.",
      },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      durationSeconds: 180,
      bpm: 96,
      tempoConfidence: 0.8,
    }, {
      masterAudio: { provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" },
      reconciliation: {
        reconciledFields: [],
        conflicts: [{ field: "album" }, { field: "releaseVersion" }],
      },
    });
    expect(result.executiveSummary).toContain("measured 96 BPM");
    expect(result.strengths).toContain(assessment.strengths[0]);
    expect(result.releaseStrategy.recommendation).toContain("recording version and identifiers");
    expect(result.releaseStrategy.priorities).toContain(assessment.releaseStrategy.priorities[0]);
    expect(result.executionPlan.days30).toContain("recording identity");
    expect(result.executionPlan.days60).toContain("human listening review");
    expect(result.executionPlan.days90).toContain("release version and rights-clearance records");
  });

});

describe("deterministic timeline fallback preservation", () => {
  it("retains all three evidence-based fallback phases when artist campaign context is absent", () => {
    const executionPlan = {
      days30: "Days 1–30 — Reconcile recording identity and rights evidence, complete human listening review, and deliver a dated evidence register with unresolved fields clearly marked.",
      days60: "Days 31–60 — Prepare an internal A&R pack, research curator and territory categories from attributable sources, and approve only rights-cleared assets before any external use.",
      days90: "Days 61–90 — Review attributable results where analytics exist, document missing telemetry without estimating demand, close rights actions, and record a go / hold next-cycle decision.",
    };
    const assessment = {
      ...structuredClone(baseAssessment),
      executionPlan,
      generationProvenance: { executionPlanSource: "deterministic_fallback" },
    };
    const result = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      durationSeconds: 180,
    }, {});

    expect(result.executionPlan).toEqual(executionPlan);
  });

  it("retains all deterministic phases when assessment confidence is low and no master is submitted", () => {
    const executionPlan = {
      days30: "Days 1–30 — Reconcile recording identity and rights evidence, complete human listening review, and deliver a dated evidence register with unresolved fields clearly marked.",
      days60: "Days 31–60 — Prepare an internal A&R pack, research curator and territory categories from attributable sources, and approve only rights-cleared assets before any external use.",
      days90: "Days 61–90 — Review attributable results where analytics exist, document missing telemetry without estimating demand, close rights actions, and record a go / hold next-cycle decision.",
    };
    const assessment = {
      ...structuredClone(baseAssessment),
      confidence: 0.42,
      executionPlan,
      generationProvenance: { executionPlanSource: "deterministic_fallback" },
    };
    const result = sanitizeAssessmentForEvidence(assessment, { provenance: "provider_metadata" }, {});
    expect(result.executionPlan).toEqual(executionPlan);
  });

  it("retains a complete, lifecycle-aligned model timeline as an evidence-gathering plan when A&R confidence is low", () => {
    const executionPlan = {
      days30: "Days 1–30 — Reconcile the existing catalogue entry against the submitted DSP link and document identity and rights gaps. Owner: A&R lead. Deliverables: source register. Evidence: provider records. Success measure: each gap has a next action. Deadline: Day 30. Dependencies: source access. Go / hold: hold external pitching until identity and rights are clear.",
      days60: "Days 31–60 — Prepare a post-release catalogue review and rights-cleared content test brief using artist-approved objectives. Owner: Campaign lead. Deliverables: approved test brief. Evidence: artist approval and dated research. Success measure: actions have owners and source records. Deadline: Day 60. Dependencies: rights clearance. Go / hold: activate only approved assets.",
      days90: "Days 61–90 — Review attributable engagement and documented partner responses; record missing analytics without estimating demand. Owner: A&R lead. Deliverables: outcome review. Evidence: authenticated analytics and outreach log. Success measure: every result is source-attributed. Deadline: Day 90. Dependencies: analytics access. Go / hold: scale only where evidence supports.",
    };
    const result = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      confidence: 0.42,
      executionPlan,
      generationProvenance: { executionPlanSource: "model" },
    }, { provenance: "provider_metadata" }, {
      releaseLifecycle: "POST_RELEASE",
      sourceCombination: "master_and_dsp",
    });
    expect(result.executionPlan).toEqual(executionPlan);
  });

  it("does not preserve malformed deterministic phases or model-authored timelines", () => {
    const valid = {
      days30: "Days 1–30 — Reconcile recording identity and rights evidence, complete human listening review, and deliver a dated evidence register with unresolved fields clearly marked.",
      days60: "Days 31–60 — Prepare an internal A&R pack, research curator and territory categories from attributable sources, and approve only rights-cleared assets before any external use.",
      days90: "Days 61–90 — Review attributable results where analytics exist, document missing telemetry without estimating demand, close rights actions, and record a go / hold next-cycle decision.",
    };
    const malformed = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      executionPlan: { ...valid, days90: "" },
      generationProvenance: { executionPlanSource: "deterministic_fallback" },
    }, { provenance: "uploaded_audio_master", durationSeconds: 180 }, {});
    expect(malformed.executionPlan.days90).toBe("");

    const modelAuthored = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      executionPlan: valid,
      generationProvenance: { executionPlanSource: "model" },
    }, { provenance: "uploaded_audio_master", durationSeconds: 180 }, {});
    expect(modelAuthored.executionPlan.days90).toBe("");
  });
});

describe("production evidence claim reconciliation", () => {
  it("does not treat one-provider identifiers, unresolved keys or spectral proxies as creative strengths", () => {
    const assessment = structuredClone(baseAssessment);
    assessment.executiveSummary = "Verified metadata (title, ISRC, release date) from multiple providers confirms the recording's authenticity and facilitates catalogue integration.";
    assessment.strengths = [
      "Verified metadata (title, ISRC, release date) from multiple providers confirms the recording's authenticity and facilitates catalogue integration.",
      "The acoustic profile shows a well-balanced spectral distribution supporting high-quality production values.",
      "Competing key readings: A minor, A major and B minor remain unresolved.",
    ];
    const sanitized = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      bpm: 93,
      tempoConfidence: 0.06,
      key: "A",
      mode: "minor",
      keyConfidence: 0.2,
      keySegmentAgreement: 0.25,
    }, {
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      releaseDate: "1982-11-29",
      isrc: "USSM19902992",
      fieldProvenance: { artist: "apple_music", title: "apple_music", album: "apple_music", releaseDate: "apple_music", isrc: "tidal" },
      reconciliation: {
        reconciledFields: ["artist", "title", "album"],
        conflicts: [{ field: "releaseDate" }],
      },
      isrcCoverage: { status: "ISRC_UNRESOLVED" },
    });

    expect(sanitized.executiveSummary).toContain("Artist, title and album fields match across the available records");
    expect(sanitized.executiveSummary).toContain("release date and identifiers remain subject to independent source review");
    expect(sanitized.strengths).toEqual([]);
  });

  it("keeps the Apple Music canonical release date in guarded narrative when another DSP date differs", () => {
    const sanitized = sanitizeAssessmentForEvidence({
      ...structuredClone(baseAssessment),
      executiveSummary: "Verified metadata confirms the recording release date.",
      verificationMethod: "Verified metadata confirms the recording release date. Release details remain subject to independent source review.",
    }, {
      provenance: "uploaded_audio_master",
      durationSeconds: 247.6,
    }, {
      artist: "Michael Jackson",
      title: "Human Nature",
      album: "Thriller",
      releaseDate: "1982-11-29",
      catalogSources: [
        { platform: "tidal", status: "recognized", catalogId: "1781812", releaseDate: "1982-11-30", canonicalUrl: "https://tidal.com/browse/track/1781812" },
        { platform: "apple_music", status: "recognized", catalogId: "269573405", releaseDate: "1982-11-29", canonicalUrl: "https://music.apple.com/us/song/human-nature/269573405" },
      ],
      metadataSourcesChecked: ["Apple Music", "TIDAL"],
      reconciliation: { reconciledFields: ["artist", "title", "album"], conflicts: [], releaseContextDifferences: [{ field: "releaseDate", values: ["1982-11-30", "1982-11-29"] }] },
    });
    expect(sanitized.executiveSummary).toContain("Apple Music lists the canonical release date as 1982-11-29");
    expect(sanitized.verificationMethod).toContain("Apple Music lists the canonical release date as 1982-11-29");
    expect(sanitized.verificationMethod).toContain("remaining release identifiers and edition details remain subject to independent source review");
    expect(sanitized.verificationMethod).not.toContain("Release details remain subject to independent source review.");
    expect(sanitized.executiveSummary).toContain("remaining release identifiers and edition details remain subject to independent source review");
    expect(sanitized.executiveSummary).not.toMatch(/release date remains subject to independent source review/i);
    expect(sanitized.executiveSummary).not.toMatch(/release details remain subject to independent source review/i);
  });

  it("rejects reconciled evidence labels that include a conflicting release-date field", () => {
    const assessment = {
      ...structuredClone(baseAssessment),
      evidenceLabels: [
        {
          label: "RECONCILED",
          claim: "Title, artist, album, and release date are reconciled between Tidal and Apple Music.",
          source: "metadata reconciliation report",
        },
        {
          label: "RECONCILED",
          claim: "Artist, title and album match across Tidal and Apple Music.",
          source: "metadata reconciliation report",
        },
      ],
    };
    const sanitized = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      durationSeconds: 245,
    }, {
      artist: "Example Artist",
      title: "Example Track",
      album: "Example Album",
      releaseDate: "2026-01-01",
      reconciliation: {
        reconciledFields: ["artist", "title", "album"],
        releaseContextDifferences: [{ field: "releaseDate", values: ["2026-01-01", "2026-01-02"] }],
      },
    });

    expect(sanitized.evidenceLabels).toHaveLength(1);
    expect(sanitized.evidenceLabels[0].claim).toMatch(/Artist, title and album match/i);
  });

  it("does not describe a single-provider genre tag as an inferred audio-model confidence", () => {
    const assessment = {
      ...structuredClone(baseAssessment),
      evidenceLabels: [{
        label: "INFERRED",
        claim: "Primary genre Pop with confidence 1 derived from Apple Music provider weight.",
        source: "genre classification model (disabled)",
      }],
    };
    const sanitized = sanitizeAssessmentForEvidence(assessment, {
      provenance: "uploaded_audio_master",
      durationSeconds: 245,
      genreClassification: {
        primaryGenre: "Pop",
        confidence: 1,
        abstained: false,
        genres: [{ label: "Pop", confidence: 1, sources: ["apple_music"] }],
        model: { status: "disabled", predictions: [] },
      },
    }, {
      genre: "Pop",
      fieldProvenance: { genre: "apple_music" },
      sources: [{ provider: "apple_music", status: "recognized", evidenceClass: "RECOGNIZED" }],
    });

    expect(sanitized.evidenceLabels).toEqual([]);
    expect(sanitized.laneHypothesis).not.toBe("");
  });
});

describe("creative SWOT evidence scope", () => {
  it("excludes catalogue release-date differences from creative weaknesses", () => {
    expect(isReportableSwotItem("Resolve release-edition metadata differences (releaseDate) before external claims.")).toBe(false);
    expect(isReportableSwotItem("A repeated chorus return creates a clear structural point for human listening review.")).toBe(true);
  });

  it("excludes technical measurement methodology from creative strengths", () => {
    expect(isReportableSwotItem("Acoustic feature profiling successfully measures spectral density and dynamic range parameters from the master recording.")).toBe(false);
  });

  it("does not turn historical release chronology into a creative strength", () => {
    expect(isReportableSwotItem("External research confirms this was the fifth single from its parent album, supporting cultural relevance.")).toBe(false);
  });
});

describe("SWOT evidence-gap separation", () => {
  it("moves unavailable measurements, commercial telemetry and secondary research out of creative risks", () => {
    const tempoRisk = "TEMPO could not be extracted (tempoConfidence 0.06), creating uncertainty for rhythm-based placements or remix projects.";
    const rightsRisk = "NO explicit rights or publishing split data beyond label Sony Music; missing performer/songwriter credits may impede clearance.";
    const commercialRisk = "LIMITED commercial telemetry (no sales, streaming counts) means marketability and revenue forecasts are undetermined.";
    const researchRisk = "EXTERNAL research is secondary and confidence-rated 0.62; lack of primary source verification introduces potential factual gaps.";
    const sanitized = sanitizeAssessmentForEvidence({
      ...baseAssessment,
      risks: [tempoRisk, rightsRisk, commercialRisk, researchRisk],
      evidenceGaps: [],
    }, {
      provenance: "uploaded_audio_master",
      bpm: null,
      tempoConfidence: 0.06,
      rhythmFeatures: { status: "insufficient_evidence" },
    }, { catalogSources: [] });

    expect(sanitized.risks).toEqual([rightsRisk]);
    expect(sanitized.evidenceGaps).toEqual([tempoRisk, commercialRisk, researchRisk]);
    expect(isReportableSwotItem(tempoRisk)).toBe(false);
    expect(isReportableSwotItem(commercialRisk)).toBe(false);
    expect(isReportableSwotItem(researchRisk)).toBe(false);
  });
});


  it("replaces withheld promotion and label-fit fields with useful evidence-gap guidance instead of blank sections", () => {
    const result = sanitizeAssessmentForEvidence({
      ...baseAssessment,
      promotionPlan: {
        preRelease: "",
        releaseWindow: "",
        postRelease: "",
        contentIdeas: [],
        pitchingAngles: [],
        playlistCategories: [],
        industryPractice: "",
      },
      labelPartnerFit: {
        partnerProfile: "",
        criteriaToDemonstrate: [],
        diligenceBeforeContact: "",
        industryPractice: "",
      },
    }, {
      bpm: null,
      tempoConfidence: 0,
      genreClassification: { primaryGenre: null, abstained: true, model: { status: "disabled" } },
    }, {});
    expect(result.promotionPlan.preRelease.trim().length).toBeGreaterThan(40);
    expect(result.promotionPlan.postRelease.trim().length).toBeGreaterThan(40);
    expect(result.labelPartnerFit.partnerProfile).toMatch(/not established|cannot be assessed/i);
    expect(result.labelPartnerFit.diligenceBeforeContact).toMatch(/before (?:contact|outreach)/i);
    expect(result.labelPartnerFit.criteriaToDemonstrate).toEqual([]);
    expect(result.promotionPlan.playlistCategories).toEqual([]);
  });
