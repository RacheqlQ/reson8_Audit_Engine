import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseAuditStore } from "../src/integrations/supabase-audit-store.js";
import { ensurePdfReport } from "../src/reports/pdf-output.js";

vi.mock("../src/reports/pdf-output.js", () => ({
  ensurePdfReport: vi.fn(async () => new TextEncoder().encode("%PDF-1.4\nmock report bytes")),
}));

const originalUrl = process.env.SUPABASE_URL;
const originalKey = process.env.SUPABASE_SECRET_KEY;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  if (originalUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = originalKey;
});

describe("persisted human listening review report regeneration", () => {
  it("stores a separate review event and creates new Sample and Full report versions from the reviewed input", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const reportInput = {
      auditId: "job-review",
      generatedAt: "2026-12-09T12:00:00.000Z",
      executionMode: "master",
      evidence: { sourceCombination: "master_audio" },
      sonicDna: { durationSeconds: 60 },
      assessment: { executiveSummary: "Original assessment remains preserved." },
      marketPlacement: {},
    };
    const events: Array<Record<string, unknown>> = [{
      event_type: "report_generated",
      status: "completed",
      created_at: "2026-12-09T12:01:00.000Z",
      payload: { tier: "full", reportInput },
    }];
    const reports: Array<Record<string, unknown>> = [];
    const uploaded: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify([{
          status: "completed", source_audio_path: "job-review/master.wav", duration_seconds: 60,
        }]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        if (method === "POST") {
          const inserted = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
          events.push({
            ...inserted,
            created_at: "2026-12-09T12:02:00.000Z",
          });
          return new Response(null, { status: 201 });
        }
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_reports")) {
        if (method === "POST") {
          reports.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          return new Response(null, { status: 201 });
        }
        const tier = url.searchParams.get("tier")?.replace(/^eq\./, "");
        const latest = reports.filter(row => row.tier === tier).sort((a, b) => Number(b.version) - Number(a.version)).slice(0, 1);
        return new Response(JSON.stringify(latest), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.includes("/storage/v1/object/audit-reports") && method === "POST") {
        uploaded.push(url.pathname);
        return new Response(JSON.stringify({ Key: url.pathname }), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createSupabaseAuditStore().saveListeningReview("job-review", {
      overallNotes: "The hook vocal is audible.",
      decisions: [{ timeSeconds: 12.5, category: "vocal", decision: "correct", correctedLabel: "lead vocal" }],
    });

    expect(result).toEqual({ revision: 1, sampleVersion: 1, fullVersion: 1 });
    expect(events.some(event => event.event_type === "human_listening_review")).toBe(true);
    expect(reports.map(row => row.tier).sort()).toEqual(["full", "sample"]);
    expect(uploaded).toHaveLength(2);
    const generated = vi.mocked(ensurePdfReport).mock.calls;
    expect(generated).toHaveLength(2);
    for (const [input] of generated) {
      expect((input as any).evidence.humanListeningReview).toMatchObject({
        reviewer: "human_listener",
        overallNotes: "The hook vocal is audible.",
        decisions: [{ correctedLabel: "lead vocal", category: "vocal" }],
        revision: 1,
      });
    }
    expect((events.filter(event => event.event_type === "report_generated" && (event.payload as any)?.tier === "full").at(-1)?.payload as any)?.reportInput.evidence.humanListeningReview.revision).toBe(1);
  });
});


describe("persisted market observation report regeneration", () => {
  it("attaches imported observations to the stored report input and creates new Sample and Full versions", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const reportInput = {
      auditId: "job-market",
      generatedAt: "2026-12-12T12:00:00.000Z",
      executionMode: "master",
      evidence: { sourceCombination: "master_audio" },
      sonicDna: { durationSeconds: 60 },
      assessment: { executiveSummary: "Original assessment remains preserved." },
      marketPlacement: {},
    };
    const events: Array<Record<string, unknown>> = [{
      event_type: "report_generated",
      status: "completed",
      created_at: "2026-12-12T12:01:00.000Z",
      payload: { tier: "full", reportInput },
    }];
    const reports: Array<Record<string, unknown>> = [];
    const uploaded: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify([{ status: "completed" }]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        if (method === "POST") {
          events.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          return new Response(null, { status: 201 });
        }
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_reports")) {
        if (method === "POST") {
          reports.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          return new Response(null, { status: 201 });
        }
        const tier = url.searchParams.get("tier")?.replace(/^eq\./, "");
        const latest = reports.filter(row => row.tier === tier).sort((a, b) => Number(b.version) - Number(a.version)).slice(0, 1);
        return new Response(JSON.stringify(latest), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.includes("/storage/v1/object/audit-reports") && method === "POST") {
        uploaded.push(url.pathname);
        return new Response(JSON.stringify({ Key: url.pathname }), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);
    const observations = [{
      pocketId: "ng-afrobeats-street-pop-v1",
      territory: "Nigeria",
      city: "Lagos",
      metric: "listeners" as const,
      value: 100,
      periodStart: "2026-11-01T00:00:00.000Z",
      periodEnd: "2026-11-07T00:00:00.000Z",
      source: "artist_owned_dsp_export",
      observedAt: "2026-11-08T00:00:00.000Z",
      sampleSize: 250,
    }];

    const result = await createSupabaseAuditStore().saveMarketObservations("job-market", observations, {
      format: "csv",
      sourceLabel: "artist-owned export",
    });

    expect(result).toEqual({ observationCount: 1, sampleVersion: 1, fullVersion: 1 });
    expect(reports.map(row => row.tier).sort()).toEqual(["full", "sample"]);
    expect(uploaded).toHaveLength(2);
    expect(vi.mocked(ensurePdfReport)).toHaveBeenCalledTimes(2);
    for (const [input] of vi.mocked(ensurePdfReport).mock.calls) {
      expect((input as any).marketObservations).toEqual(observations);
    }
    expect(events.some(event => event.event_type === "market_observations_imported")).toBe(true);
    const fullEvent = events.filter(event => event.event_type === "report_generated" && (event.payload as any)?.tier === "full").at(-1);
    expect((fullEvent?.payload as any)?.reportInput.marketObservations).toEqual(observations);
  });
});


describe("market observation report regeneration rollback", () => {
  it("removes the already-uploaded Sample report when Full report upload fails", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const reportInput = {
      auditId: "job-market-rollback",
      generatedAt: "2026-12-12T12:00:00.000Z",
      executionMode: "master",
      evidence: { sourceCombination: "master_audio" },
      sonicDna: { durationSeconds: 60 },
      assessment: { executiveSummary: "Original assessment remains preserved." },
      marketPlacement: {},
    };
    const events: Array<Record<string, unknown>> = [{
      event_type: "report_generated",
      status: "completed",
      created_at: "2026-12-12T12:01:00.000Z",
      payload: { tier: "full", reportInput },
    }];
    const reports: Array<Record<string, unknown>> = [];
    const deletedReportQueries: string[] = [];
    const removedStorageBodies: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify([{ status: "completed" }]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        if (method === "GET") return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
        if (method === "POST") {
          events.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          return new Response(null, { status: 201 });
        }
        if (method === "DELETE") return new Response(null, { status: 204 });
      }
      if (url.pathname.endsWith("/rest/v1/audit_reports")) {
        if (method === "GET") return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
        if (method === "POST") {
          reports.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          return new Response(null, { status: 201 });
        }
        if (method === "DELETE") {
          deletedReportQueries.push(url.search);
          return new Response(null, { status: 204 });
        }
      }
      if (url.pathname.includes("/storage/v1/object/audit-reports") && method === "POST") {
        if (url.pathname.endsWith("/full.pdf")) {
          return new Response(JSON.stringify({ message: "simulated Full upload failure" }), { status: 500, headers: { "content-type": "application/json" } });
        }
        return new Response(JSON.stringify({ Key: url.pathname }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.includes("/storage/v1/object/audit-reports") && method === "DELETE") {
        removedStorageBodies.push(String(init?.body ?? ""));
        return new Response(null, { status: 200 });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);
    const observations = [{
      pocketId: "ng-afrobeats-street-pop-v1",
      territory: "Nigeria",
      city: "Lagos",
      metric: "listeners" as const,
      value: 100,
      periodStart: "2026-11-01T00:00:00.000Z",
      periodEnd: "2026-11-07T00:00:00.000Z",
      source: "artist_owned_dsp_export",
      observedAt: "2026-11-08T00:00:00.000Z",
      sampleSize: 250,
    }];

    await expect(createSupabaseAuditStore().saveMarketObservations("job-market-rollback", observations, {
      format: "csv",
      sourceLabel: "artist-owned export",
    })).rejects.toThrow("Unable to upload regenerated full report");

    expect(reports).toHaveLength(1);
    expect(deletedReportQueries).toHaveLength(1);
    expect(removedStorageBodies).toHaveLength(1);
    expect(events.filter(event => event.event_type === "report_generated")).toHaveLength(1);
    expect(events.some(event => event.event_type === "market_observations_imported")).toBe(false);
  });
});
