import { describe, expect, it } from "vitest";
import { GROQ_TPM_HARD_CAP, resolveGroqTokenBudget } from "../src/providers/token-per-minute-limiter.js";

describe("Groq assessment token ceiling", () => {
  it("defaults the per-request safety ceiling to the agreed 7000 tokens", () => {
    expect(GROQ_TPM_HARD_CAP).toBe(7000);
    expect(resolveGroqTokenBudget(undefined)).toBe(7000);
  });

  it("does not allow an environment override to raise the ceiling above 7000", () => {
    expect(resolveGroqTokenBudget("7000")).toBe(7000);
    expect(resolveGroqTokenBudget("12000")).toBe(7000);
  });

  it("continues to allow a deliberately lower operator budget", () => {
    expect(resolveGroqTokenBudget("5800")).toBe(5800);
  });
});
