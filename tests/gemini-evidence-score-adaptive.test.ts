import { describe, expect, it, vi } from "vitest";
import { GeminiClient } from "../src/providers/groq/client.js";

const words = (count: number): string => {
  const tokens = ["Verified", "source", "evidence", "supports", "this", "bounded", "assessment", "while", "all", "missing", "claims", "remain", "explicitly", "unconfirmed"];
  return Array.from({ length: count }, (_, index) => tokens[index % tokens.length]).join(" ");
};

const section = (group: string): Record<string, unknown> => {
  const rationale = words(32);
  switch (group) {
    case "narrative":
      return {
        assessmentVersion: "3.0",
        executiveSummary: words(50),
        creativeIdentity: words(40),
        strengths: [words(12), words(12), words(12)],
        risks: [words(12), words(12)],
      };
    case "positioning":
      return {
        aAndRPositioning: { primaryLane: "R&B", adjacentLanes: ["Alternative R&B"], rationale: words(45) },
        commercialRead: { marketability: "undetermined", rationale: words(45) },
      };
    case "release":
      return { releaseStrategy: { recommendation: words(45), priorities: [words(10), words(10), words(10)] } };
    case "evidence-score":
      return {
        evidenceGaps: [words(10)],
        confidence: 0.5,
        limitations: [words(10)],
        scorecard: Object.fromEntries([
          "tempoLaneFit", "rhythmicConsistency", "dynamicRangeLoudness", "metadataCompleteness", "releaseReadiness",
        ].map(key => [key, { score: null, rationale }])),
        humanListeningChecklist: [words(8), words(8), words(8), words(8), words(8)],
        evidenceLabels: [{ label: "INDUSTRY PRACTICE", claim: words(12), source: "industry_practice" }],
      };
    case "production":
      return { productionArrangementGuidance: words(50), industryPractice: words(30), listeningChecks: [words(8), words(8), words(8), words(8)] };
    case "comparables":
      return { laneHypothesis: words(25), referencesToVerify: [words(10), words(10), words(10)], verificationMethod: words(25) };
    case "promotion":
      return {
        promotionPlan: {
          preRelease: words(25), releaseWindow: words(25), postRelease: words(25),
          contentIdeas: [words(8), words(8), words(8), words(8)],
          pitchingAngles: [words(8), words(8), words(8)],
          playlistCategories: [words(4), words(4), words(4)],
          industryPractice: words(25),
        },
      };
    case "label-fit":
      return {
        labelPartnerFit: {
          partnerProfile: words(30),
          criteriaToDemonstrate: [words(8), words(8), words(8), words(8)],
          diligenceBeforeContact: words(25),
          industryPractice: words(25),
        },
      };
    default:
      return { executionPlan: { days30: words(25), days60: words(25), days90: words(25) } };
  }
};

const jsonResponse = (value: unknown): Response => new Response(JSON.stringify({
  choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
  usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
}), { status: 200 });

describe("Gemini evidence-score adaptive completion recovery", () => {
  it("increases bounded output headroom after threshold and malformed-JSON repairs", async () => {
    const scoreBudgets: number[] = [];
    let scoreCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        scoreCalls++;
        scoreBudgets.push(body.max_tokens);
        if (scoreCalls === 1) {
          const short = section("evidence-score") as any;
          short.scorecard.tempoLaneFit.rationale = words(23);
          return jsonResponse(short);
        }
        if (scoreCalls === 2) {
          return new Response(JSON.stringify({
            choices: [{ finish_reason: "stop", message: { content: '{"scorecard":' } }],
            usage: { prompt_tokens: 2500, completion_tokens: 500, total_tokens: 3000 },
          }), { status: 200 });
        }
      }
      return jsonResponse(section(payload.sectionGroup));
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Adaptive Evidence Score Fixture" }, sonicDna: null });

    expect(result.evidenceLabels).toHaveLength(1);
    expect(scoreBudgets).toHaveLength(3);
    expect(scoreBudgets[1]).toBeGreaterThan(scoreBudgets[0]);
    expect(scoreBudgets[2]).toBeGreaterThan(scoreBudgets[1]);

    for (const call of mock.mock.calls) {
      const body = JSON.parse(String(call[1]?.body));
      const estimate = Math.ceil(new TextEncoder().encode(JSON.stringify({
        messages: body.messages,
        response_format: body.response_format,
      })).length / 2) + 256;
      expect(estimate + body.max_tokens).toBeLessThanOrEqual(7000);
      expect(body.max_tokens).toBeGreaterThanOrEqual(256);
    }
  });
});


describe("Gemini evidence-score truncation ceiling", () => {
  it("stops after one bounded escalation instead of repeating the maximum allowance", async () => {
    const scoreBudgets: number[] = [];
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        scoreBudgets.push(body.max_tokens);
        return new Response(JSON.stringify({
          choices: [{ finish_reason: "length", message: { content: "" } }],
          usage: { prompt_tokens: 500, completion_tokens: body.max_tokens, total_tokens: 500 + body.max_tokens },
        }), { status: 200 });
      }
      return jsonResponse(section(payload.sectionGroup));
    });

    await expect(new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({ evidence: { artist: "Gemini truncation ceiling fixture" }, sonicDna: null }))
      .rejects.toThrow("AI_PROVIDER_COMPLETION_TRUNCATED");

    expect(scoreBudgets).toHaveLength(2);
    expect(scoreBudgets[1]).toBeGreaterThan(scoreBudgets[0]);
  });
});


describe("Gemini evidence-score short rationale completion", () => {
  it("completes near-minimum scorecard rationales with an evidence-bounded caveat instead of exhausting retries", async () => {
    let scoreCalls = 0;
    const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const payload = JSON.parse(body.messages[1].content);
      if (payload.sectionGroup === "evidence-score") {
        scoreCalls++;
        const value = section("evidence-score") as any;
        for (const key of ["tempoLaneFit", "rhythmicConsistency", "dynamicRangeLoudness", "metadataCompleteness", "releaseReadiness"]) {
          value.scorecard[key].rationale = words(19);
        }
        return jsonResponse(value);
      }
      return jsonResponse(section(payload.sectionGroup));
    });

    const result = await new GeminiClient("test-gemini-key", "test-model", mock as typeof fetch, async () => {})
      .assess({
        evidence: { artist: "Short Scorecard Rationale Fixture", title: "Evidence Fixture", isrc: "USAAA2600001", rightsStatus: "verified" },
        sonicDna: { provenance: "uploaded_audio_master", bpm: 92 },
      });

    expect(scoreCalls).toBe(1);
    for (const key of ["tempoLaneFit", "rhythmicConsistency", "metadataCompleteness", "releaseReadiness"]) {
      const rationale = result.scorecard[key as keyof typeof result.scorecard]?.rationale ?? "";
      expect(rationale.trim().split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(25);
      expect(rationale).toContain("missing measurements and commercial records are not inferred");
    }
    expect(result.scorecard.dynamicRangeLoudness.rationale.trim().split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(25);
  });
});
