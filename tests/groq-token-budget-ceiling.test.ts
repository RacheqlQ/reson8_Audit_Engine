import { describe, expect, it } from "vitest";
import { GROQ_TPM_HARD_CAP, resolveGroqTokenBudget, GEMINI_TPM_HARD_CAP, resolveGeminiTokenBudget, SharedTokenPerMinuteLimiter } from "../src/providers/token-per-minute-limiter.js";

describe("Groq assessment token ceiling", () => {
  it("defaults the Groq TPM and per-request ceiling to the agreed 8000 tokens", () => {
    expect(GROQ_TPM_HARD_CAP).toBe(8000);
    expect(resolveGroqTokenBudget(undefined)).toBe(8000);
  });

  it("does not allow an environment override to raise the ceiling above 8000", () => {
    expect(resolveGroqTokenBudget("8000")).toBe(8000);
    expect(resolveGroqTokenBudget("12000")).toBe(8000);
  });

  it("continues to allow a deliberately lower operator budget", () => {
    expect(resolveGroqTokenBudget("5800")).toBe(5800);
  });
});

describe("Gemini assessment token ceiling", () => {
  it("defaults Gemini to an independent 8000-token rolling TPM budget", () => {
    expect(GEMINI_TPM_HARD_CAP).toBe(8000);
    expect(resolveGeminiTokenBudget(undefined)).toBe(8000);
    expect(resolveGeminiTokenBudget("12000")).toBe(8000);
    expect(resolveGeminiTokenBudget("5200")).toBe(5200);
  });

  it("keeps Gemini and Groq rolling reservations independent", async () => {
    const groq = new SharedTokenPerMinuteLimiter(8000);
    const gemini = new SharedTokenPerMinuteLimiter(8000);
    const noWait = async () => {};
    await expect(groq.acquire(8000, noWait)).resolves.toMatchObject({ tokens: 8000 });
    await expect(gemini.acquire(8000, noWait)).resolves.toMatchObject({ tokens: 8000 });
  });
});

describe("SharedTokenPerMinuteLimiter usage reconciliation", () => {
  it("releases unused reservation capacity when the provider reports actual usage", async () => {
    let now = 0;
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
      now += ms;
    };
    const limiter = new SharedTokenPerMinuteLimiter(8000, 60_000, () => now);

    const reservation = await limiter.acquire(6000, sleep);
    limiter.settle(reservation, 3000);
    await limiter.acquire(4000, sleep);

    expect(waits).toEqual([]);
  });

  it("never reduces a reservation below provider-reported actual usage", async () => {
    let now = 0;
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
      now += ms;
    };
    const limiter = new SharedTokenPerMinuteLimiter(8000, 60_000, () => now);

    const reservation = await limiter.acquire(3000, sleep);
    limiter.settle(reservation, 6000);
    await limiter.acquire(3000, sleep);

    expect(waits).toEqual([60_000]);
  });
});
