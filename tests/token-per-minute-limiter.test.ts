import { describe, expect, it } from "vitest";
import { providerResponseRejectedBeforeGeneration, SharedTokenPerMinuteLimiter } from "../src/providers/token-per-minute-limiter.js";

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

  it("releases a reservation when the provider rejects the request before processing it", async () => {
    const limiter = new SharedTokenPerMinuteLimiter(10);
    const reservation = await limiter.acquire(8, async () => {});
    limiter.release(reservation);
    await expect(limiter.acquire(8, async () => {})).resolves.toMatchObject({ tokens: 8 });
  });

  it("does not release a reservation twice or alter a reservation owned by another limiter", async () => {
    const first = new SharedTokenPerMinuteLimiter(10);
    const second = new SharedTokenPerMinuteLimiter(10);
    const reservation = await first.acquire(8, async () => {});
    second.release(reservation);
    first.release(reservation);
    first.release(reservation);
    await expect(first.acquire(8, async () => {})).resolves.toMatchObject({ tokens: 8 });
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

  it("calibrates later rolling-window reservations from observed provider usage without changing the hard request ceiling", async () => {
    const { ProviderTokenUsageCalibrator } = await import("../src/providers/token-per-minute-limiter.js");
    const calibration = new ProviderTokenUsageCalibrator();
    expect(calibration.estimateReservation(7_000, 800)).toBe(7_800);
    calibration.observe(7_000, 800, 3_500, 400);
    const nextReservation = calibration.estimateReservation(5_361, 700);
    expect(nextReservation).toBeLessThan(4_000);
    expect(nextReservation).toBeGreaterThan(3_000);

    let now = 1_000;
    const limiter = new SharedTokenPerMinuteLimiter(8_000, 60_000, () => now);
    const waits: number[] = [];
    const sleep = async (ms: number) => { waits.push(ms); now += ms; };
    const first = await limiter.acquire(7_800, sleep);
    limiter.settle(first, 3_900);
    await limiter.acquire(nextReservation, sleep);
    expect(waits).toEqual([]);

    // Reproduce the production evidence-score sequence: a conservative 8,000
    // token reservation settled to 3,773 actual tokens, followed by a retry.
    const observed = new ProviderTokenUsageCalibrator();
    observed.observe(6_739, 1_261, 3_051, 722);
    const retryReservation = observed.estimateReservation(6_974, 1_026);
    expect(3_773 + retryReservation).toBeLessThanOrEqual(8_000);
    let retryNow = 1_000;
    const retryLimiter = new SharedTokenPerMinuteLimiter(8_000, 60_000, () => retryNow);
    const retryWaits: number[] = [];
    const retrySleep = async (ms: number) => { retryWaits.push(ms); retryNow += ms; };
    const failedFormatAttempt = await retryLimiter.acquire(8_000, retrySleep);
    retryLimiter.settle(failedFormatAttempt, 3_773);
    await retryLimiter.acquire(retryReservation, retrySleep);
    expect(retryWaits).toEqual([]);
  });

  it("releases token reservations for provider 4xx rejections but retains uncertain timeout and server failures", () => {
    expect(providerResponseRejectedBeforeGeneration(400)).toBe(true);
    expect(providerResponseRejectedBeforeGeneration(401)).toBe(true);
    expect(providerResponseRejectedBeforeGeneration(413)).toBe(true);
    expect(providerResponseRejectedBeforeGeneration(429)).toBe(true);
    expect(providerResponseRejectedBeforeGeneration(408)).toBe(false);
    expect(providerResponseRejectedBeforeGeneration(500)).toBe(false);
    expect(providerResponseRejectedBeforeGeneration(503)).toBe(false);
  });
});
