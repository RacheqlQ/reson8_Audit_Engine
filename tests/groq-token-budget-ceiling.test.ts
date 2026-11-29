import { describe, expect, it } from "vitest";
import { GROQ_TPM_HARD_CAP, resolveGroqTokenBudget, SharedTokenPerMinuteLimiter } from "../src/providers/token-per-minute-limiter.js";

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

describe("SharedTokenPerMinuteLimiter usage reconciliation", () => {
  it("releases unused reservation capacity when the provider reports actual usage", async () => {
    let now = 0;
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
      now += ms;
    };
    const limiter = new SharedTokenPerMinuteLimiter(7000, 60_000, () => now);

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
    const limiter = new SharedTokenPerMinuteLimiter(7000, 60_000, () => now);

    const reservation = await limiter.acquire(3000, sleep);
    limiter.settle(reservation, 5000);
    await limiter.acquire(3000, sleep);

    expect(waits).toEqual([60_000]);
  });
});
