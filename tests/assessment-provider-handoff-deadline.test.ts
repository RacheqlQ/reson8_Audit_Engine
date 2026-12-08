import { describe, expect, it } from "vitest";
import { GEMINI_ASSESSMENT_TIMEOUT_MS } from "../src/providers/groq/client.js";
import { AI_ASSESSMENT_STAGE_TIMEOUT_MS } from "../src/jobs/process-audit-job.js";

describe("Gemini assessment handoff deadline", () => {
  it("allows Gemini to finish remaining sections without extending the 15-minute stage envelope", () => {
    expect(GEMINI_ASSESSMENT_TIMEOUT_MS).toBe(8 * 60_000);
    expect(GEMINI_ASSESSMENT_TIMEOUT_MS).toBeGreaterThan(3 * 60_000);
    expect(GEMINI_ASSESSMENT_TIMEOUT_MS).toBeLessThanOrEqual(AI_ASSESSMENT_STAGE_TIMEOUT_MS);
    expect(AI_ASSESSMENT_STAGE_TIMEOUT_MS).toBe(15 * 60_000);
  });
});
