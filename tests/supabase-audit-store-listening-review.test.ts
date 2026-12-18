import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseAuditStore } from "../src/integrations/supabase-audit-store.js";
import { ensurePdfReport } from "../src/reports/pdf-output.js";

vi.mock("../src/reports/pdf-output.js", () => ({
  ensurePdfReport: vi.fn(async () => new TextEncoder().encode("%PDF-1.4\\nmock report bytes")),
  REPORT_RENDERER_VERSION: "reson8-report-v2-2026-12-18.1",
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
  it("loads only explicitly opted-in decisions into an aggregate calibration profile", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const events = [
      ...Array.from({ length: 30 }, (_, index) => ({
        audit_job_id: "job-" + index,
        payload: { review: { contributeToEngineLearning: true, decisions: [{ category: "vocal", decision: "confirm" }] } },
      })),
      { audit_job_id: "job-0", payload: { review: { contributeToEngineLearning: true, decisions: [{ category: "vocal", decision: "reject" }] } } },
      { audit_job_id: "job-no-consent", payload: { review: { contributeToEngineLearning: false, decisions: [{ category: "vocal", decision: "correct" }] } } },
      { audit_job_id: "job-missing-consent", payload: { review: { decisions: [{ category: "vocal", decision: "reject" }] } } },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        expect(url.searchParams.get("event_type")).toBe("eq.human_listening_review_regenerated");
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);
    const profile = await createSupabaseAuditStore().loadListeningCalibrationProfile();
    expect(profile.consentedReviewCount).toBe(30);
    expect(profile.categories.vocal).toMatchObject({ observations: 30, independentAudits: 30, confirmations: 30, corrections: 0, rejections: 0, eligible: true });
    expect(JSON.stringify(profile)).not.toMatch(/job|artist|note|timestamp|label/i);
  });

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
    const learningEventIndex = events.findIndex(event => event.event_type === "human_listening_review_regenerated");
    expect(learningEventIndex).toBeGreaterThan(-1);
    expect(events.slice(learningEventIndex + 1).some(event => event.event_type === "report_generated")).toBe(false);
    expect((events[learningEventIndex].payload as any)).toMatchObject({
      revision: 1, sampleVersion: 1, fullVersion: 1,
      review: { contributeToEngineLearning: false },
    });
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
