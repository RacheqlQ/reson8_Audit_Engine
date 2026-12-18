import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";

const ACCESS_TOKEN = "a".repeat(64);
const JOB_ID = "12345678-1234-4234-8234-123456789abc";
const originalFetch = globalThis.fetch;

function createStore(overrides: Record<string, unknown> = {}) {
  return {
    createJobDependencies: () => { throw new Error("not used"); },
    verifyAuditAccessToken: async (jobId: string, token: string) => jobId === JOB_ID && token === ACCESS_TOKEN,
    getAuditStatus: async () => ({
      jobId: JOB_ID,
      status: "completed" as const,
      currentStepIndex: 6,
      trackTitle: "Private demo track",
      artistName: "Demo artist",
      full: { available: true, version: 2 },
      sample: { available: true, version: 2 },
    }),
    getAuditReportPayload: async () => ({
      title: "Private demo track",
      artist: "Demo artist",
      executiveSummary: "A report-backed summary.",
      sections: [{ heading: "Arrangement", finding: "A clearly evidenced arrangement observation." }],
      accessToken: ACCESS_TOKEN,
      ownerEmail: "private@example.com",
    }),
    ...overrides,
  };
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.unstubAllEnvs();
});

describe("Reson8 Chief of Staff handoff", () => {
  it("fails closed when the Business Centre service token is not configured", async () => {
    vi.stubEnv("BLACKBEARD_ABC_AUTOMATION_TOKEN", "");
    const app = buildServer(createStore() as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/" + JOB_ID + "/entrust-to-chief-of-staff",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ error: "CHIEF_OF_STAFF_HANDOFF_NOT_CONFIGURED" });
    await app.close();
  });

  it("requires valid audit access and a completed full report before creating a mandate", async () => {
    vi.stubEnv("BLACKBEARD_ABC_AUTOMATION_TOKEN", "service-token");
    const app = buildServer(createStore({
      verifyAuditAccessToken: async () => false,
    }) as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/" + JOB_ID + "/entrust-to-chief-of-staff",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
    });
    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it("hands a sanitized report context to the Business Centre without forwarding the audit key", async () => {
    vi.stubEnv("BLACKBEARD_ABC_AUTOMATION_TOKEN", "service-token");
    vi.stubEnv("BLACKBEARD_ABC_URL", "https://agentic-business-centre.onrender.com");
    let sentBody: Record<string, unknown> | null = null;
    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer service-token");
      sentBody = JSON.parse(String(init?.body || "{}"));
      return new Response(JSON.stringify({ ok: true, mandateId: 42, status: "active" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;
    const app = buildServer(createStore() as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/" + JOB_ID + "/entrust-to-chief-of-staff",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ status: "entrusted", mandateId: 42 });
    expect(sentBody).toMatchObject({ jobId: JOB_ID, trackTitle: "Private demo track", artistName: "Demo artist", auditStatus: "completed" });
    expect(JSON.stringify(sentBody)).not.toContain(ACCESS_TOKEN);
    expect(JSON.stringify(sentBody)).not.toContain("private@example.com");
    await app.close();
  });

  it("does not send an incomplete report to the Business Centre", async () => {
    vi.stubEnv("BLACKBEARD_ABC_AUTOMATION_TOKEN", "service-token");
    const app = buildServer(createStore({
      getAuditStatus: async () => ({
        jobId: JOB_ID, status: "processing" as const, currentStepIndex: 2,
        full: { available: false }, sample: { available: false },
      }),
    }) as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/" + JOB_ID + "/entrust-to-chief-of-staff",
      headers: { "x-reson8-report-token": ACCESS_TOKEN },
    });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: "AUDIT_NOT_READY_FOR_HANDOFF" });
    await app.close();
  });
});
