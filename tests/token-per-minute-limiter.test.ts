import { describe, expect, it } from "vitest";
import { PromptTokenUsageEstimator, SharedTokenPerMinuteLimiter, shouldReleaseRejectedRequestReservation } from "../src/providers/token-per-minute-limiter.js";

describe("SharedTokenPerMinuteLimiter", () => {
  it("serializes reservations across callers within one rolling minute", async () => {
    let now = 1_000;
    const limiter = new SharedTokenPerMinuteLimiter(10, 60_000, () => now);
    const waits: number[] = [];
    const sleep = async (ms: number) => { waits.push(ms); now += ms; };
    await limiter.acquire(6, sleep);
    await limiter.acquire(6, sleep);
    expect(waits).toEqual([60_000]);
  });

  it("releases reservations for provider responses rejected before token generation", async () => {
    let now = 1_000;
    const limiter = new SharedTokenPerMinuteLimiter(10, 60_000, () => now);
    const waits: number[] = [];
    const sleep = async (ms: number) => { waits.push(ms); now += ms; };
    const failedRequest = await limiter.acquire(8, sleep);
    limiter.release(failedRequest);
    await limiter.acquire(8, sleep);
    expect(waits).toEqual([]);
  });

  it("classifies pre-generation provider rejections for reservation release without releasing uncertain server failures", () => {
    expect(shouldReleaseRejectedRequestReservation(400)).toBe(true);
    expect(shouldReleaseRejectedRequestReservation(429)).toBe(true);
    expect(shouldReleaseRejectedRequestReservation(503)).toBe(true);
    expect(shouldReleaseRejectedRequestReservation(500)).toBe(false);
  });

  it("calibrates later section prompts from prior provider usage with a safety margin", () => {
    const estimator = new PromptTokenUsageEstimator();
    expect(estimator.estimate(12_000, 6_000)).toBe(6_000);
    estimator.observe(12_000, 3_000);
    expect(estimator.estimate(12_000, 6_000)).toBe(3_728);
    expect(estimator.estimate(6_000, 4_000)).toBe(1_928);
  });

  it("uses the highest recent observed token density and bounds its sample history", () => {
    const estimator = new PromptTokenUsageEstimator();
    estimator.observe(10_000, 2_000);
    estimator.observe(10_000, 3_000);
    expect(estimator.estimate(10_000, 5_000)).toBe(3_878);
    for (let i = 0; i < 6; i++) estimator.observe(10_000, 1_000);
    expect(estimator.estimate(10_000, 5_000)).toBe(1_328);
  });

  it("rejects a single request larger than the configured shared budget", async () => {
    const limiter = new SharedTokenPerMinuteLimiter(5);
    await expect(limiter.acquire(6, async () => {})).rejects.toThrow("TOKEN_BUDGET_EXCEEDED");
  });

  it("allows an 8,000-token app budget but never lets environment configuration exceed it", async () => {
    const { resolveGroqTokenBudget } = await import("../src/providers/token-per-minute-limiter.js");
    expect(resolveGroqTokenBudget("12000")).toBe(8000);
    expect(resolveGroqTokenBudget("6000")).toBe(6000);
    expect(resolveGroqTokenBudget("8000")).toBe(8000);
    expect(resolveGroqTokenBudget("4500")).toBe(4500);
    expect(resolveGroqTokenBudget("not-a-number")).toBe(8000);
  });
});
