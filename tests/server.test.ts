import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";
const ACCESS_TOKEN = "a".repeat(64);
const originalFetch = globalThis.fetch;
const store = {
  verifyAuditAccessToken: async (jobId: string, token: string) => jobId === "job-1" && token === ACCESS_TOKEN,
  createJobDependencies: () => { throw new Error("not used"); },
  getAuditStatus: async () => ({ jobId: "job-1", status: "completed" as const, currentStepIndex: 4, full: { available: true, version: 1 } }),
  getAuditReport: async () => ({ bytes: new Uint8Array([37, 80, 68, 70]), contentType: "application/pdf", filename: "report.pdf" }),
};
describe("anonymous capability API surface", () => {
  it("serves the newest account-owned audit records with private no-store caching", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      id: "11111111-1111-4111-8111-111111111111",
      email: "artist@example.com",
    }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const listAccountAudits = vi.fn(async (ownerId: string) => [{
      jobId: "latest-audit",
      status: "processing",
      sourceType: "master",
      filename: "latest-master.wav",
      submittedAt: "2026-12-18T21:00:00.000Z",
      completedAt: null,
      sample: { available: false },
      full: { available: false },
      displayName: "Latest Track",
      artistName: "Artist",
    }]);
    const app = buildServer({ ...store, listAccountAudits } as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/account/audits",
        headers: { authorization: "Bearer valid-account-session" },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("private, no-store");
      expect(response.json().audits).toMatchObject([{ jobId: "latest-audit", status: "processing" }]);
      expect(listAccountAudits).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    } finally {
      await app.close();
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
    }
  });


  it("exposes only the public Supabase key, never the service credential", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    vi.stubEnv("SUPABASE_SECRET_KEY", "server-only-secret");
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); }, getAuditStatus: store.getAuditStatus, getAuditReport: store.getAuditReport, verifyAuditAccessToken: store.verifyAuditAccessToken } as any);
    const response = await app.inject({ method: "GET", url: "/v1/auth/config" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ url: "https://example.supabase.co", publishableKey: "sb_publishable_public-example" });
    expect(response.body).not.toContain("server-only-secret");
    await app.close();
    vi.unstubAllEnvs();
  });
  it("requires the matching job capability before returning audit status", async () => {
    const app = buildServer(store as any);
    const denied = await app.inject({ method: "GET", url: "/v1/audits/job-1" });
    const accepted = await app.inject({ method: "GET", url: "/v1/audits/job-1", headers: { "x-reson8-report-token": ACCESS_TOKEN } });
    expect(denied.statusCode).toBe(404);
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ jobId: "job-1", status: "completed", currentStepIndex: 4 });
    expect(accepted.json()).not.toHaveProperty("reportAccessToken");
    expect(accepted.json()).not.toHaveProperty("report_access_token_hash");
    expect(JSON.stringify(accepted.json())).not.toContain(ACCESS_TOKEN);
    await app.close();
  });
  it("does not disclose whether a different job exists to a token holder", async () => {
    const app = buildServer(store as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/other-job", headers: { "x-reson8-report-token": ACCESS_TOKEN } });
    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it("allows an authenticated audit owner to open a report without a private job key", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      id: "11111111-1111-4111-8111-111111111111",
      email: "artist@example.com",
    }), { status: 200 })) as typeof fetch;
    const getAuditReport = vi.fn(async (_jobId: string, _tier: "sample" | "full", ownerId?: string) => {
      if (ownerId !== "11111111-1111-4111-8111-111111111111") throw new Error("Audit job not found");
      return { bytes: new Uint8Array([37, 80, 68, 70, 45]), contentType: "application/pdf", filename: "report.pdf" };
    });
    const app = buildServer({ ...store, getAuditReport } as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/audits/job-1/reports/sample",
        headers: { authorization: "Bearer valid-account-session" },
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
      expect(getAuditReport).toHaveBeenCalledWith("job-1", "sample", "11111111-1111-4111-8111-111111111111");
    } finally {
      await app.close();
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
    }
  });

  it("keeps account ownership enforced when a report falls back to its stored payload", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      id: "11111111-1111-4111-8111-111111111111",
      email: "artist@example.com",
    }), { status: 200 })) as typeof fetch;
    const getAuditReportPayload = vi.fn(async (_jobId: string, _tier: "sample" | "full", ownerId?: string) => {
      if (ownerId !== "11111111-1111-4111-8111-111111111111") throw new Error("Audit job not found");
      return new Uint8Array([37, 80, 68, 70, 45]);
    });
    const app = buildServer({
      ...store,
      getAuditReport: async () => { throw new Error("Stored PDF wrapper unavailable"); },
      getAuditReportPayload,
    } as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/audits/job-1/reports/sample",
        headers: { authorization: "Bearer valid-account-session" },
      });
      expect(response.statusCode).toBe(200);
      expect(getAuditReportPayload).toHaveBeenCalledWith("job-1", "sample", "11111111-1111-4111-8111-111111111111");
    } finally {
      await app.close();
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
    }
  });

  it("returns the exact same 404 response for each private report denial reason", async () => {
    const reasons = ["audit_not_found", "token_missing", "token_malformed", "token_hash_mismatch", "report_not_available", "storage_object_missing"];
    const app = buildServer({
      ...store,
      verifyAuditAccessToken: async () => false,
      diagnoseAuditReportAccess: async (_jobId: string, _tier: "sample" | "full", token?: string) => ({
        reason: token ? "token_hash_mismatch" : "token_missing",
        normalized: token ? { suppliedLength: token.length, whitespaceRemoved: 0, nonHexRemoved: 0 } : null,
      }),
    } as any);
    const bodies = [];
    for (const reason of reasons) {
      const response = await app.inject({
        method: "GET",
        url: "/v1/audits/job-1/reports/full",
        ...(reason === "token_missing" ? {} : { headers: { "x-reson8-report-token": reason === "token_malformed" ? "not-a-key" : "b".repeat(64) } }),
      });
      expect(response.statusCode).toBe(404);
      bodies.push(response.body);
    }
    expect(new Set(bodies).size).toBe(1);
    await app.close();
  });

  it("streams the uploaded master only to the matching audit capability and supports byte ranges", async () => {
    const app = buildServer({
      ...store,
      getMasterAudio: async () => ({ bytes: new Uint8Array([1, 2, 3, 4]), mimeType: "audio/wav", filename: "master.wav" }),
    } as any);
    const denied = await app.inject({ method: "GET", url: "/v1/audits/job-1/master" });
    const accepted = await app.inject({ method: "GET", url: "/v1/audits/job-1/master", headers: { "x-reson8-report-token": ACCESS_TOKEN, range: "bytes=1-2" } });
    expect(denied.statusCode).toBe(404);
    expect(accepted.statusCode).toBe(206);
    expect(accepted.headers["content-range"]).toBe("bytes 1-2/4");
    expect([...accepted.rawPayload]).toEqual([2, 3]);
    await app.close();
  });

  it("streams an uploaded master to its authenticated account owner without requiring the private job key", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      id: "11111111-1111-4111-8111-111111111111",
      email: "artist@example.com",
    }), { status: 200 })) as typeof fetch;
    const getMasterAudio = vi.fn(async (_jobId: string, ownerId?: string) => {
      if (ownerId !== "11111111-1111-4111-8111-111111111111") return null;
      return { bytes: new Uint8Array([1, 2, 3]), mimeType: "audio/wav", filename: "master.wav" };
    });
    const app = buildServer({ ...store, getMasterAudio } as any);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/audits/job-1/master",
        headers: { authorization: "Bearer valid-account-session", range: "bytes=1-2" },
      });
      expect(response.statusCode).toBe(206);
      expect(response.headers["content-range"]).toBe("bytes 1-2/3");
      expect([...response.rawPayload]).toEqual([2, 3]);
      expect(getMasterAudio).toHaveBeenCalledWith("job-1", "11111111-1111-4111-8111-111111111111");
    } finally {
      await app.close();
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
    }
  });

  it("saves timestamped listening review only with the matching audit capability", async () => {
    let saved: unknown = null;
    const app = buildServer({
      ...store,
      saveListeningReview: async (_jobId: string, review: unknown) => {
        saved = review;
        return { revision: 1, sampleVersion: 2, fullVersion: 2 };
      },
    } as any);
    const body = { decisions: [{ timeSeconds: 12.5, category: "vocal", decision: "confirm" }] };
    const denied = await app.inject({ method: "POST", url: "/v1/audits/job-1/listening-review", payload: body });
    const accepted = await app.inject({
      method: "POST", url: "/v1/audits/job-1/listening-review",
      headers: { "x-reson8-report-token": ACCESS_TOKEN }, payload: body,
    });
    expect(denied.statusCode).toBe(404);
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ status: "saved", revision: 1, sampleVersion: 2, fullVersion: 2 });
    expect(saved).toEqual(body);
    await app.close();
  });

  it("distinguishes a valid audit key with a report that is not generated yet from an invalid key", async () => {
    const app = buildServer({
      ...store,
      getAuditReport: async () => { throw new Error("Report not found"); },
    } as any);
    try {
      const notReady = await app.inject({
        method: "GET",
        url: "/v1/audits/job-1/reports/sample",
        headers: { "x-reson8-report-token": ACCESS_TOKEN },
      });
      const denied = await app.inject({
        method: "GET",
        url: "/v1/audits/job-1/reports/sample",
        headers: { "x-reson8-report-token": "b".repeat(64) },
      });
      expect(notReady.statusCode).toBe(409);
      expect(notReady.json()).toMatchObject({ error: "REPORT_NOT_READY" });
      expect(denied.statusCode).toBe(404);
      expect(denied.json()).toMatchObject({ error: "REPORT_NOT_FOUND" });
    } finally {
      await app.close();
    }
  });
});

describe("operator-only Chartmetric routes", () => {
  it("requires operator authorisation and keeps the paid provider disabled by default", async () => {
    const operatorKey = "operator-key-".padEnd(48, "x");
    vi.stubEnv("RESON8_OPERATOR_KEY", operatorKey);
    const app = buildServer(store as any);
    try {
      const unauthorised = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/search?artist=Example",
      });
      expect(unauthorised.statusCode).toBe(401);
      expect(unauthorised.json()).toMatchObject({ error: "OPERATOR_AUTH_REQUIRED" });

      const search = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/search?artist=Example",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(search.statusCode).toBe(503);
      expect(search.json()).toMatchObject({ error: "CHARTMETRIC_DISABLED" });

      const profile = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(profile.statusCode).toBe(503);
      expect(profile.json()).toMatchObject({ error: "CHARTMETRIC_DISABLED" });

      const invalid = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/1",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(invalid.statusCode).toBe(400);

      const fanMetrics = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/fan-metrics?source=__unsupported_source_probe__",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(fanMetrics.statusCode).toBe(400);
      expect(fanMetrics.json()).toMatchObject({ error: "CHARTMETRIC_SOURCE_INVALID" });

      const territory = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/territory",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(territory.statusCode).toBe(503);
      expect(territory.json()).toMatchObject({ error: "CHARTMETRIC_DISABLED" });

      const playlists = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/playlists?platform=spotify&status=current",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(playlists.statusCode).toBe(503);
      expect(playlists.json()).toMatchObject({ error: "CHARTMETRIC_DISABLED" });

      const research = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/research/tracks",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(research.statusCode).toBe(503);
      expect(research.json()).toMatchObject({ error: "CHARTMETRIC_DISABLED" });

      const chartResearch = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/research/charts-spotify-top-weekly?since=2026-01-01&until=2026-01-31&limit=201",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(chartResearch.statusCode).toBe(400);
      expect(chartResearch.json()).toMatchObject({ error: "CHARTMETRIC_LIMIT_INVALID" });

      const allowedChartResearch = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/research/charts-spotify-top-weekly?since=2026-01-01&until=2026-01-31&limit=20",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(allowedChartResearch.statusCode).toBe(503);
      expect(allowedChartResearch.json()).toMatchObject({ error: "CHARTMETRIC_DISABLED" });

      const invalidResearch = await app.inject({
        method: "GET", url: "/v1/internal/metadata/chartmetric/artist/123/research/__unsupported_resource_probe__",
        headers: { "x-reson8-operator-key": operatorKey },
      });
      expect(invalidResearch.statusCode).toBe(400);
      expect(invalidResearch.json()).toMatchObject({ error: "CHARTMETRIC_RESOURCE_INVALID" });
    } finally {
      await app.close();
      vi.unstubAllEnvs();
    }
  });
});
