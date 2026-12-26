import { describe, expect, it, vi } from "vitest";
import { GeminiClient, GroqClient } from "../src/providers/groq/client.js";

const long = (text: string, minimum = 65): string => {
  const words = text.split(/\s+/);
  return Array.from({ length: minimum }, (_, index) => words[index % words.length]).join(" ");
};

function section(group: string): Record<string, unknown> {
  const rationale = long("The supplied evidence supports this limited assessment while important source limitations remain and require verification before any external decision.");
  switch (group) {
    case "narrative":
      return {
        assessmentVersion: "3.0",
        executiveSummary: long("This assessment separates supplied track evidence from interpretation and general industry practice. No unsupported audience or commercial claims are made."),
        creativeIdentity: long("This creative identity description is a provisional interpretation of the supplied evidence and requires full listening review before external use."),
        strengths: [long("The source record provides a traceable identity field for this assessment."), long("The supplied evidence supports a limited and clearly bounded analysis."), long("The assessment records the outstanding verification requirements.")],
        risks: [long("No verified audience telemetry is present to establish demand or conversion."), long("Rights and release readiness require independent source verification.")],
      };
    case "positioning":
      return { aAndRPositioning: { primaryLane: "R&B", adjacentLanes: ["Alternative R&B"], rationale }, commercialRead: { marketability: "undetermined", rationale } };
    case "release":
      return { releaseStrategy: { recommendation: rationale, priorities: [long("Verify master and release identity fields against authoritative source records."), long("Complete a human listening review and document time-coded observations."), long("Collect platform-native performance data before making commercial claims.")] } };
    case "evidence-score":
      return {
        evidenceGaps: [long("No verified audience telemetry or conversion evidence was supplied.")],
        confidence: 0.5,
        limitations: [long("The assessment is limited to the evidence fields supplied for this request.")],
        scorecard: Object.fromEntries(["tempoLaneFit", "rhythmicConsistency", "dynamicRangeLoudness", "metadataCompleteness", "releaseReadiness"].map(key => [key, { score: null, rationale }])),
        humanListeningChecklist: [long("Does the opening create a clear reason to continue listening?", 8), long("Can the hook be recalled after one play and which phrase carries it?", 8), long("Does the vocal delivery communicate a distinctive point of view?", 8), long("What feels genuinely original against verified references and which details should be checked?", 8), long("Does the arrangement create development and payoff without excess repetition?", 8)],
        evidenceLabels: [{ label: "OBSERVED", claim: long("Measured acoustic values are supplied by the uploaded master and retain their measurement provenance."), source: "uploaded_audio_master" }],
      };
    case "production":
      return { productionArrangementGuidance: rationale, industryPractice: rationale, listeningChecks: [long("Check the opening and section transitions against the complete approved master."), long("Review vocal and instrumental balance across dense and sparse sections."), long("Check low-end translation and the ending on multiple playback systems."), long("Record any production observation with a time-coded reference.")] };
    case "comparables":
      return { laneHypothesis: rationale, referencesToVerify: [long("Search verified releases for similar arrangement and vocal treatment."), long("Compare tempo feel and sound palette using full recordings."), long("Verify release identity and context before naming a reference.")], verificationMethod: rationale };
    case "promotion":
      return { promotionPlan: { preRelease: rationale, releaseWindow: rationale, postRelease: rationale, contentIdeas: [long("Create an approved performance excerpt."), long("Prepare a verified artist-story clip."), long("Develop a rights-cleared production breakdown."), long("Test an approved visual motif.")], pitchingAngles: [long("Lead with the verified musical feature that distinguishes the approved recording."), long("Connect the artist story to a specific and source-checked release reason."), long("Frame the track for a relevant lane category without implying acceptance.")], playlistCategories: [long("Lane-specific R&B discovery", 4), long("Alternative R&B programming", 4), long("Mood-led independent discovery", 4)], industryPractice: rationale } };
    case "label-fit":
      return { labelPartnerFit: { partnerProfile: rationale, criteriaToDemonstrate: [long("Demonstrate a clear artist proposition with approved recordings."), long("Provide complete rights and credits information."), long("Show a consistent creative direction."), long("Document a credible release plan and responsibilities.")], diligenceBeforeContact: rationale, industryPractice: rationale } };
    case "timeline":
      return { executionPlan: {
        days30: "Days 1–30 — Reconcile source identity and rights. Owner: A&R role. Deliverables: dated source register and rights checklist. Evidence: provider records and clearance documents. Success measure: all fields attributed. Deadline: Day 30. Dependencies: source access. Go / hold: hold pitching until cleared.",
        days60: "Days 31–60 — Prepare internal A&R materials and research categories. Owner: A&R role. Deliverables: pitch pack and research register. Evidence: approved master, credits and dated sources. Success measure: every asset and claim approved. Deadline: Day 60. Dependencies: rights clearance and artist brief. Go / hold: activate only after approval.",
        days90: "Days 61–90 — Review attributable activity and close actions. Owner: campaign lead role. Deliverables: performance review and next-cycle decision. Evidence: dated analytics and outreach records. Success measure: all outcomes trace to sources. Deadline: Day 90. Dependencies: authorised analytics. Go / hold: decide next cycle from evidence.",
      } };
    default:
      return { executionPlan: { days30: rationale, days60: rationale, days90: rationale } };
  }
}

const groups = ["narrative", "positioning", "release", "evidence-score", "production", "comparables", "promotion", "label-fit", "timeline"];

describe("Groq release prompt budget regression", () => {
  it("fits a production-sized uploaded-master Sonic DNA payload under the shared cap without losing measured descriptor values", async () => {
    const descriptorEntries = Object.fromEntries(Array.from({ length: 12 }, (_, index) => ["descriptor" + index, {
      median: index + 0.125,
      p10: index - 0.25,
      p90: index + 0.875,
      unit: "measured_unit_" + index,
      method: "windowed_fft_descriptor_" + index,
    }]));
    const predictions = {
      mood: { status: "provisional", labels: ["warm", "reflective"], scores: { bright: 40, dark: 60, driving: 55, calm: 45, tense: 30, warm: 72 }, method: "audio_feature_heuristics_v1", probability: null },
      energy: { status: "provisional", label: "moderate", score: 62, method: "audio_feature_heuristics_v1", probability: null },
    };
    const sonicDna = {
      provenance: "uploaded_audio_master",
      evidenceClass: "OBSERVED",
      analysisVersion: "fixture-v1",
      sourceProviders: ["first_party_audio_analysis"],
      confidence: 0.91,
      bpm: 96,
      tempoConfidence: 0.92,
      key: "A minor",
      mode: "minor",
      moodTags: ["warm", "reflective"],
      genreTags: ["R&B"],
      limitations: ["Predicted classifications remain provisional and are not evidence of audience demand."],
      acousticFeatureProfile: {
        status: "analyzed",
        provenance: { featureVersion: "fixture-v1", algorithm: "first_party", windowCount: 128, aggregation: "median_p10_p90" },
        descriptors: descriptorEntries,
        windowSummaries: Array.from({ length: 128 }, (_, index) => ({ startSeconds: index, endSeconds: index + 1, rmsDbfs: -20 + index / 100, spectralCentroidHz: 1800 + index, spectralFlatness: 0.2 })),
        predictions,
        abstentionReasons: [],
      },
      rhythmFeatures: {
        status: "measured", method: "windowed", bpm: 96, confidence: 0.92,
        beatTimesSeconds: Array.from({ length: 128 }, (_, index) => index * 0.625),
        onsetEnvelope: Array.from({ length: 128 }, (_, index) => index / 128),
      },
      harmonicFeatures: {
        status: "measured", key: "A minor", confidence: 0.88,
        segmentChroma: Array.from({ length: 128 }, () => Array.from({ length: 12 }, (_, index) => index / 12)),
      },
      vocalArrangementAnalysis: {
        status: "signal_derived", method: "windowed",
        segments: Array.from({ length: 128 }, (_, index) => ({ startSeconds: index, endSeconds: index + 1, role: "unknown", confidence: 0.5, commentary: "verbose arrangement detail ".repeat(8) })),
        sections: Array.from({ length: 128 }, (_, index) => ({ label: "section_" + index, startSeconds: index, endSeconds: index + 1, provisional: true })),
      },
    };
    const requests: Array<{ group: string; body: Record<string, any>; payload: Record<string, any> }> = [];
    let rejectedPositioningOnce = false;
    let rejectedLabelFitOnce = false;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      requests.push({ group: payload.sectionGroup, body, payload });
      if (payload.sectionGroup === "positioning" && !rejectedPositioningOnce) {
        rejectedPositioningOnce = true;
        return new Response(JSON.stringify({
          error: { code: "json_validate_failed", message: "The supplied response did not satisfy the structured-output contract." },
        }), { status: 400 });
      }
      if (payload.sectionGroup === "label-fit" && !rejectedLabelFitOnce) {
        rejectedLabelFitOnce = true;
        const incomplete = section("label-fit");
        const labelPartnerFit = incomplete.labelPartnerFit as Record<string, unknown>;
        labelPartnerFit.partnerProfile = "Too short";
        labelPartnerFit.diligenceBeforeContact = "Too short";
        labelPartnerFit.industryPractice = "Too short";
        return new Response(JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify(incomplete) } }],
          usage: { prompt_tokens: 3253, completion_tokens: 353, total_tokens: 3606 },
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(section(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
      }), { status: 200 });
    });

    const result = await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: {
        auditType: "MASTER-BASED AUDIT",
        artist: "Budget Fixture",
        title: "Long Evidence Track",
        artistGoals: ["Build a sustainable independent career"],
        artistDevelopmentContext: {
          careerStage: "emerging independent artist",
          repertoire: ["Three released singles", "One unreleased collaboration"],
          creativePriorities: ["Songwriting development", "Live performance development"],
          teamContext: ["Independent manager"],
          rightsContext: ["Master ownership supplied; publishing splits pending"],
        },
        artistMarketContext: { positioningStatement: "Independent artist with a distinct local scene identity.", audienceSegments: [{ label: "Existing engaged listeners", status: "observed" }] }
      }, sonicDna });

    expect(result.assessmentVersion).toBe("3.0");
    expect(requests.map(request => request.group).sort()).toEqual([...groups, "positioning", "label-fit"].sort());
    const release = requests.find(request => request.group === "release");
    expect(release).toBeDefined();
    const promotion = requests.find(request => request.group === "promotion");
    expect(promotion).toBeDefined();
    expect(promotion?.body.messages[0].content).toContain("Keep promotion fields distinct");
    expect(promotion?.body.messages[0].content).not.toContain("A&R DEVELOPMENT PLAYBOOK");
    expect(new TextEncoder().encode(promotion?.body.messages[0].content ?? "").length).toBeLessThan(7000);
    for (const request of requests) {
      const serialized = new TextEncoder().encode(JSON.stringify({
        messages: request.body.messages,
        response_format: request.body.response_format,
      })).length;
      const enforcedInput = Math.ceil(serialized / 2) + 256;
      expect(enforcedInput + request.body.max_completion_tokens).toBeLessThanOrEqual(8000);
      if (request.group === "production" || request.group === "evidence-score" || (request.group === "positioning" && request.payload.outputSchema)) {
        expect(request.body.response_format.type).toBe("json_object");
        expect(request.payload).toHaveProperty("outputSchema");
      } else {
        expect(request.body.response_format.type).toBe("json_schema");
      }
    }
    // Release strategy is a market/business section, not an audio-analysis section.
    // Uploaded-master measurements remain available to report and production/evidence-score
    // groups, but are not serialized into the release-strategy prompt.
    expect(release?.payload.sonicDna).toBeNull();
    expect(release?.payload.evidence).toHaveProperty("artistDevelopmentContext");
    expect(release?.payload.evidence.artistDevelopmentContext).toMatchObject({
      careerStage: "emerging independent artist",
      creativePriorities: ["Songwriting development", "Live performance development"],
    });
    expect(release?.payload.evidence.artistMarketContext.positioningStatement)
      .toContain("Independent artist with a distinct local scene");
    expect(release?.payload.evidence).not.toHaveProperty("rawProviderPayload");
    const positioningAttempts = requests.filter(request => request.group === "positioning");
    expect(positioningAttempts).toHaveLength(2);
    expect(positioningAttempts[0].body.response_format.type).toBe("json_schema");
    expect(positioningAttempts[1].body.response_format.type).toBe("json_object");
    const positioning = positioningAttempts[1];
    expect(positioning?.payload.sonicDna).toBeNull();
    expect(positioning?.payload.evidence).not.toHaveProperty("reconciliation");
    expect(positioning?.payload.evidence).not.toHaveProperty("fieldProvenance");
    expect(positioning?.payload.evidence.artistMarketContext.positioningStatement).toContain("Independent artist with a distinct local scene");
    expect(positioning?.payload.evidence.artistMarketContext.audienceSegments).toMatchObject([
      { label: "Existing engaged listeners", status: "observed" },
    ]);
    expect(positioning?.body.max_completion_tokens).toBeGreaterThanOrEqual(256);
    const narrative = requests.find(request => request.group === "narrative");
    const developmentRelease = requests.find(request => request.group === "release");
    const labelFit = requests.find(request => request.group === "label-fit");
    const labelFitAttempts = requests.filter(request => request.group === "label-fit");
    expect(labelFit).toBeDefined();
    expect(labelFitAttempts).toHaveLength(2);
    for (const attempt of labelFitAttempts) {
      expect(new TextEncoder().encode(attempt.body.messages[0].content ?? "").length).toBeLessThan(6000);
      expect(attempt.body.max_completion_tokens).toBeGreaterThanOrEqual(900);
    }
    for (const request of [narrative, labelFit]) {
      expect(request).toBeDefined();
      expect(request?.body.messages[0].content).toMatch(/A\s*&\s*R DEVELOPMENT PLAYBOOK/i);
      expect(request?.body.messages[0].content).toMatch(/songwriting|repertoire/i);
      expect(request?.payload.evidence).toHaveProperty("artistDevelopmentContext");
      expect(request?.payload.evidence.artistDevelopmentContext).toMatchObject({
        careerStage: "emerging independent artist",
        creativePriorities: ["Songwriting development", "Live performance development"],
      });
    }
    expect(developmentRelease?.body.messages[0].content).toMatch(/RELEASE DEVELOPMENT/i);
    expect(developmentRelease?.body.messages[0].content).toMatch(/pre-release|release-window|post-release/i);
    expect(developmentRelease?.body.messages[1].content).not.toMatch(/A\s*&\s*R DEVELOPMENT PLAYBOOK/i);
    expect(labelFit?.body.messages[0].content).toMatch(/neighbouring rights|mechanical and performance royalties/i);
    expect(labelFit?.body.messages[0].content).toMatch(/recoupment|royalty base|rights reversion/i);
    const positioningRequest = requests.find(request => request.group === "positioning");
    expect(positioningRequest?.body.messages[0].content).toMatch(/MARKET STRATEGY PLAYBOOK/i);
    expect(positioningRequest?.payload.evidence).toHaveProperty("artistMarketContext");
    expect(positioningRequest?.payload.evidence).not.toHaveProperty("artistDevelopmentContext");

    const evidenceScore = requests.find(request => request.group === "evidence-score");
    expect(evidenceScore?.payload.sonicDna).toHaveProperty("rhythmFeatures");
    expect(evidenceScore?.payload.sonicDna).toHaveProperty("harmonicFeatures");
    // The score prompt keeps compact rhythm/harmonic evidence and scalar
    // measurements; full acoustic distributions and vocal timelines stay in
    // canonical Sonic DNA and are not serialized a second time.
    expect(evidenceScore?.payload.sonicDna).not.toHaveProperty("vocalArrangementAnalysis");
    expect(evidenceScore?.payload.sonicDna).not.toHaveProperty("acousticFeatureProfile");
    // Market-positioning prompts intentionally exclude Sonic DNA; measured
    // descriptor distributions remain intact in the canonical input object.
    expect(sonicDna.acousticFeatureProfile.descriptors).toMatchObject(descriptorEntries);
    expect(sonicDna.acousticFeatureProfile.predictions).toMatchObject({
      mood: { status: "provisional", labels: ["warm", "reflective"] },
      energy: { status: "provisional", label: "moderate", score: 62 },
    });
    expect(sonicDna.vocalArrangementAnalysis.segments).toHaveLength(128);
  });
});


describe("provider recovery regressions from production job 75cdf2a2", () => {
  it("starts the Groq production section in locally validated JSON-object mode", async () => {
    const productionRequests: Array<Record<string, any>> = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "production") productionRequests.push({ body, payload });
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(section(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 2200, completion_tokens: 300, total_tokens: 2500 },
      }), { status: 200 });
    });
    await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Fixture", title: "Production recovery" }, sonicDna: null });
    expect(productionRequests.length).toBeGreaterThan(0);
    expect(productionRequests[0].body.response_format).toEqual({ type: "json_object" });
    expect(productionRequests[0].payload).toHaveProperty("outputSchema");
  });

  it("uses Gemini-reported prompt usage to recover completion headroom after evidence-score truncation", async () => {
    const evidenceScoreBudgets: number[] = [];
    const budgetLogs: string[] = [];
    const infoSpy = vi.spyOn(console, "info").mockImplementation((...args) => { budgetLogs.push(String(args[0])); });
    let evidenceScoreCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        evidenceScoreBudgets.push(body.max_tokens);
        evidenceScoreCalls++;
        if (evidenceScoreCalls === 1) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "length", message: { content: "" } }],
            usage: { prompt_tokens: 500, completion_tokens: 441, total_tokens: 941 },
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(section(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 500, completion_tokens: 300, total_tokens: 800 },
      }), { status: 200 });
    });
    try {
      await new GeminiClient("test-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence: { artist: "Fixture", title: "Gemini usage calibration" }, sonicDna: null });
    } finally {
      infoSpy.mockRestore();
    }
    expect(evidenceScoreBudgets.length).toBeGreaterThanOrEqual(2);
    // Shared 8,000-token preflight may cap the 1,600-token section ceiling
    // to the exact remaining headroom. Require a real increase after truncation,
    // not an impossible fixed allowance that can exceed the total-token budget.
    expect(evidenceScoreBudgets[1]).toBeGreaterThan(evidenceScoreBudgets[0]);
    expect(evidenceScoreBudgets[1]).toBeLessThanOrEqual(1600);
    const evidenceBudgets = budgetLogs
      .map(line => { try { return JSON.parse(line); } catch { return null; } })
      .filter(item => item?.event === "request_budget" && item?.provider === "gemini" && item?.group === "evidence-score");
    expect(evidenceBudgets.length).toBeGreaterThanOrEqual(2);
    expect(evidenceBudgets[1].estimatedInputTokens).toBeLessThan(evidenceBudgets[0].estimatedInputTokens);
    expect(evidenceBudgets[1].enforcedInputTokens + evidenceBudgets[1].maxCompletionTokens).toBeLessThanOrEqual(8000);
  });
  it("uses measured prompt usage and preserves the full evidence-score completion allowance after truncation", async () => {
    const evidenceBudgets: Array<Record<string, any>> = [];
    const budgetLogs: string[] = [];
    const infoSpy = vi.spyOn(console, "info").mockImplementation((...args) => { budgetLogs.push(String(args[0])); });
    let evidenceScoreCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        evidenceBudgets.push(body);
        evidenceScoreCalls++;
        if (evidenceScoreCalls === 1) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "length", message: { content: "" } }],
            usage: { prompt_tokens: 500, completion_tokens: body.max_completion_tokens, total_tokens: 500 + body.max_completion_tokens },
          }), { status: 200 });
        }
      }
      return new Response(JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(section(payload.sectionGroup)) } }],
        usage: { prompt_tokens: 500, completion_tokens: 300, total_tokens: 800 },
      }), { status: 200 });
    });
    try {
      await new GroqClient("test-key", "test-model", mock as typeof fetch, async () => {})
        .assess({ evidence: { artist: "Fixture", title: "Measured prompt recovery" }, sonicDna: null });
    } finally {
      infoSpy.mockRestore();
    }
    expect(evidenceBudgets.length).toBeGreaterThanOrEqual(2);
    expect(evidenceBudgets[1].max_completion_tokens).toBeGreaterThan(evidenceBudgets[0].max_completion_tokens);
    expect(evidenceBudgets[1].max_completion_tokens).toBeGreaterThanOrEqual(1500);
    const requests = budgetLogs
      .map(line => { try { return JSON.parse(line); } catch { return null; } })
      .filter(item => item?.event === "request_budget" && item?.provider === "groq" && item?.group === "evidence-score");
    expect(requests.length).toBeGreaterThanOrEqual(2);
    expect(requests[1].inputBudgetSource).toBe("provider_usage");
    expect(requests[1].enforcedInputTokens).toBeLessThan(requests[0].enforcedInputTokens);
    expect(requests[1].enforcedInputTokens).toBeGreaterThanOrEqual(500);
    expect(requests[1].enforcedInputTokens + requests[1].maxCompletionTokens).toBeLessThanOrEqual(8000);
  });

});
