import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";

const ACCESS_TOKEN = "a".repeat(64);

function makeStore() {
  const saveMarketObservations = vi.fn(async (_jobId: string, observations: unknown[], metadata: unknown) => ({
    observationCount: observations.length,
    sampleVersion: 2,
    fullVersion: 2,
  }));
  return {
    saveMarketObservations,
    createJobDependencies: () => ({}),
    getAuditStatus: async () => ({}),
    verifyAuditAccessToken: async (_jobId: string, token: string) => token === ACCESS_TOKEN,
  };
}

describe("POST /v1/audits/:jobId/market-observations", () => {
  it("requires the audit-scoped private key before accepting market data", async () => {
    const store = makeStore();
    const app = buildServer(store as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/job-1/market-observations",
      payload: { format: "csv", sourceLabel: "artist export", content: "pocket_id,territory,metric,value,period_start,period_end,source,observed_at" },
    });
    expect(response.statusCode).toBe(404);
    expect(store.saveMarketObservations).not.toHaveBeenCalled();
    await app.close();
  });

  it("parses valid CSV and persists only validated observations", async () => {
    const store = makeStore();
    const app = buildServer(store as any);
    const content = [
      "pocket_id,territory,city,metric,value,period_start,period_end,source,observed_at,sample_size",
      "ng-afrobeats-street-pop-v1,Nigeria,Lagos,listeners,100,2026-11-01T00:00:00.000Z,2026-11-07T00:00:00.000Z,artist_dsp_export,2026-11-08T00:00:00.000Z,250",
    ].join("\n");
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/job-1/market-observations",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
      payload: { format: "csv", sourceLabel: "artist-owned DSP export", content },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "saved", observationCount: 1, sampleVersion: 2, fullVersion: 2 });
    expect(store.saveMarketObservations).toHaveBeenCalledWith(
      "job-1",
      [expect.objectContaining({ pocketId: "ng-afrobeats-street-pop-v1", territory: "Nigeria", value: 100 })],
      { format: "csv", sourceLabel: "artist-owned DSP export" },
    );
    await app.close();
  });

  it("rejects malformed rows instead of silently importing a partial dataset", async () => {
    const store = makeStore();
    const app = buildServer(store as any);
    const content = [
      "pocket_id,territory,metric,value,period_start,period_end,source,observed_at",
      "ng-afrobeats-street-pop-v1,Nigeria,listeners,100,2026-11-01,2026-11-07,artist_export,2026-11-08",
      "ng-afrobeats-street-pop-v1,Nigeria,listeners,-5,2026-11-08,2026-11-14,artist_export,2026-11-15",
    ].join("\n");
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/job-1/market-observations",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
      payload: { format: "csv", sourceLabel: "artist export", content },
    });
    expect(response.statusCode).toBe(400);
    expect(store.saveMarketObservations).not.toHaveBeenCalled();
    await app.close();
  });

  it("rejects payloads above the import size limit", async () => {
    const store = makeStore();
    const app = buildServer(store as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/job-1/market-observations",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
      payload: { format: "json", sourceLabel: "oversized", content: "x".repeat(1_000_001) },
    });
    expect(response.statusCode).toBe(413);
    expect(store.saveMarketObservations).not.toHaveBeenCalled();
    await app.close();
  });
});
