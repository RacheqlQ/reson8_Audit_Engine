import { describe, expect, it } from "vitest";
import { isReusableAssessmentSectionCheckpoint } from "../src/integrations/supabase-audit-store.js";

describe("cross-provider A&R section checkpoints", () => {
  it("reuses a valid Groq checkpoint when Gemini resumes the same prompt version", () => {
    expect(isReusableAssessmentSectionCheckpoint({
      group: "positioning",
      result: { aAndRPositioning: {} },
      promptVersion: "v3",
      provider: "groq",
      model: "openai/gpt-oss-120b",
    }, "positioning", "v3")).toBe(true);
  });

  it("does not reuse checkpoints from another prompt version or section", () => {
    const checkpoint = { group: "positioning", result: {}, promptVersion: "v2", provider: "groq", model: "old-model" };
    expect(isReusableAssessmentSectionCheckpoint(checkpoint, "positioning", "v3")).toBe(false);
    expect(isReusableAssessmentSectionCheckpoint({ ...checkpoint, promptVersion: "v3" }, "narrative", "v3")).toBe(false);
  });

  it("rejects incomplete checkpoint records", () => {
    expect(isReusableAssessmentSectionCheckpoint({ group: "positioning", promptVersion: "v3" }, "positioning", "v3")).toBe(false);
    expect(isReusableAssessmentSectionCheckpoint({ group: "positioning", result: null, promptVersion: "v3" }, "positioning", "v3")).toBe(false);
  });
});
