import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseAuditStore } from "../src/integrations/supabase-audit-store.js";
import { ensurePdfReport } from "../src/reports/pdf-output.js";
import { compactStoredReportReplayInput } from "../src/reports/report-input-from-storage.js";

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
          return new Response(JSON.stringify({ id: "event-" + events.length }), { status: 201, headers: { "content-type": "application/json" } });
        }
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_reports")) {
        if (method === "POST") {
          const inserted = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> | Record<string, unknown>[];
          reports.push(...(Array.isArray(inserted) ? inserted : [inserted]));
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
    expect(events.filter(event => event.event_type === "report_generated").slice(1).every(event =>
      (event.payload as any)?.rendererVersion === "reson8-report-v2-2026-12-18.1"
    )).toBe(true);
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
  it("rehydrates compact immutable report snapshots before saving a listening review", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const arrangement = {
      analysisVersion: "arrangement-v3",
      status: "INFERRED_PROVISIONAL",
      arrangementAnalysis: { status: "INFERRED_PROVISIONAL", sections: [{ label: "Section 1", startSeconds: 0, endSeconds: 60, status: "ABSTAINED" }], transitions: [] },
      vocalIntervals: [],
      vocalSummary: { voicePresence: "undetermined", coverageRatio: 0.2 },
      energyOverTime: [{ timeSeconds: 0, value: 0.4 }, { timeSeconds: 60, value: 0.6 }],
      energyOverTimeMethod: "MEASURED_MASTER_ENERGY",
      windowDiagnostics: [{ index: 1, rawScore: 0.2 }],
    };
    const harmonicFeatures = { tonalResolution: { status: "UNCONFIRMED", candidates: [] } };
    const vocalFeatures = { analysisMode: "MIXED_MASTER_ONLY", vocalConfidenceStatus: "PROVISIONAL" };
    const rhythmFeatures = { tempo: null, tempoStatus: "UNCONFIRMED" };
    const sonicDna = {
      durationSeconds: 60, analysisVersion: "sonic-v4", decoderVersion: "decoder-v2",
      provenance: "uploaded_audio_master", evidenceClass: "OBSERVED",
      harmonicFeatures, vocalFeatures, rhythmFeatures, vocalArrangementAnalysis: arrangement,
      loudnessRangeLu: null, truePeakDbfs: null, genreClassification: null, genreContext: [],
    };
    const reportInput = {
      auditId: "job-compact-review", generatedAt: "2026-12-20T14:12:27.000Z", executionMode: "master",
      evidence: { sourceType: "master_audio", artist: "Snapshot Artist", title: "Snapshot Track", metadataSources: [] },
      sonicDna, assessment: { executiveSummary: "Immutable assessment from original report." },
      realMasterContract: null, marketPlacement: { version: "snapshot-market-plan" }, marketObservations: [],
      tonalResolution: harmonicFeatures.tonalResolution, vocalAndSectionPageData: arrangement,
    } as any;
    const snapshot = compactStoredReportReplayInput(reportInput);
    const storedDna = {
      analysis_version: "sonic-v4",
      raw_features: { durationSeconds: 60, analysisVersion: "sonic-v4", decoderVersion: "decoder-v2", vocalArrangementAnalysis: arrangement, loudnessRangeLu: null, truePeakDbfs: null, genreClassification: null },
      harmonic_features: harmonicFeatures, vocal_features: vocalFeatures, rhythm_features: rhythmFeatures,
    };
    const job = { id: "job-compact-review", status: "completed", source_audio_path: "job-compact-review/master.wav", duration_seconds: 60, source_type: "master_audio", completed_at: "2026-12-20T14:12:27.000Z" };
    const events: Array<Record<string, unknown>> = [{
      event_type: "report_generated", status: "completed", created_at: reportInput.generatedAt,
      payload: { tier: "full", reportInput: snapshot },
    }];
    const reports: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify([job]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/sonic_dna")) {
        return new Response(JSON.stringify([storedDna]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        if (method === "POST") {
          const inserted = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
          events.push({ ...inserted, created_at: "2026-12-20T15:00:00.000Z" });
          return new Response(JSON.stringify({ id: "event-" + events.length }), { status: 201, headers: { "content-type": "application/json" } });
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
        return new Response(JSON.stringify({ Key: url.pathname }), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createSupabaseAuditStore().saveListeningReview("job-compact-review", {
      overallNotes: "The reviewed section is intentionally abstained.",
      decisions: [{ timeSeconds: 12, category: "vocal", decision: "confirm" }],
    });

    expect(result).toEqual({ revision: 1, sampleVersion: 1, fullVersion: 1 });
    const generated = vi.mocked(ensurePdfReport).mock.calls;
    expect(generated).toHaveLength(2);
    expect(generated[0][0]).toMatchObject({
      auditId: "job-compact-review",
      sonicDna: { durationSeconds: 60, analysisVersion: "sonic-v4" },
      assessment: { executiveSummary: "Immutable assessment from original report." },
      evidence: { humanListeningReview: { overallNotes: "The reviewed section is intentionally abstained." } },
    });
    expect(generated[0][0]).not.toHaveProperty("schemaVersion");
    expect(events.some(event => event.event_type === "human_listening_review_regenerated")).toBe(true);
  });

  it("does not persist an annotation when either report tier cannot be regenerated", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const reportInput = {
      auditId: "job-review-failure",
      generatedAt: "2026-12-09T12:00:00.000Z",
      executionMode: "master",
      evidence: { sourceCombination: "master_audio" },
      sonicDna: { durationSeconds: 60 },
      assessment: { executiveSummary: "Original assessment." },
      marketPlacement: {},
    };
    const events = [{
      event_type: "report_generated", status: "completed", created_at: "2026-12-09T12:01:00.000Z",
      payload: { tier: "full", reportInput },
    }];
    const writes: Array<{ method: string; path: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const method = init?.method ?? "GET";
      writes.push({ method, path: url.pathname });
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify([{ status: "completed", source_audio_path: "job-review-failure/master.wav", duration_seconds: 60 }]), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events") && method === "GET") {
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(ensurePdfReport).mockRejectedValueOnce(new Error("sample report render failed"));

    await expect(createSupabaseAuditStore().saveListeningReview("job-review-failure", {
      overallNotes: "The vocal is clear.",
      decisions: [{ timeSeconds: 12.5, category: "vocal", decision: "confirm" }],
    })).rejects.toThrow("sample report render failed");
    expect(writes.some(write => write.method === "POST" && write.path.endsWith("/rest/v1/audit_events"))).toBe(false);
    expect(events.some(event => event.event_type === "human_listening_review")).toBe(false);
  });

  it("regenerates an existing report with the active renderer and persists a new version on first access", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const reportInput = {
      auditId: "job-refresh", generatedAt: "2026-12-09T12:00:00.000Z", executionMode: "master",
      evidence: { sourceCombination: "master_audio" }, sonicDna: { durationSeconds: 60 },
      assessment: { executiveSummary: "Stored pre-refresh assessment." }, marketPlacement: {},
    };
    const events: Array<Record<string, unknown>> = [{
      event_type: "report_generated", status: "completed", created_at: "2026-12-09T12:01:00.000Z",
      payload: { tier: "full", reportInput },
    }];
    const reports: Array<Record<string, unknown>> = [{
      audit_job_id: "job-refresh", tier: "full", version: 1, access_status: "available",
      storage_path: "job-refresh/old/full.pdf", content_type: "application/pdf",
    }];
    const uploaded: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify({ id: "job-refresh", owner_id: null }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        if (method === "POST") {
          const inserted = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> | Record<string, unknown>[];
          events.push(...(Array.isArray(inserted) ? inserted : [inserted]));
          return new Response(null, { status: 201 });
        }
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_reports")) {
        if (method === "POST") {
          reports.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
          return new Response(null, { status: 201 });
        }
        if (url.searchParams.get("select") === "version") {
          const latest = [...reports].sort((a, b) => Number(b.version) - Number(a.version))[0];
          return new Response(JSON.stringify(latest ? { version: latest.version } : null), { status: 200, headers: { "content-type": "application/json" } });
        }
        return new Response(JSON.stringify(reports), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.includes("/storage/v1/object/audit-reports") && method === "POST") {
        uploaded.push(url.pathname);
        return new Response(JSON.stringify({ Key: url.pathname }), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + method + " " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);

    const report = await createSupabaseAuditStore().getAuditReport("job-refresh", "full");

    expect(report.filename).toBe("reson8-audit-job-refresh-full-v2.pdf");
    expect(report.bytes[0]).toBe(0x25);
    expect(reports.some(row => row.version === 2 && row.tier === "full")).toBe(true);
    expect(uploaded).toHaveLength(1);
    const refreshedEvent = events.find(event => (event.payload as any)?.rendererVersion === "reson8-report-v2-2026-12-18.1");
    expect(refreshedEvent?.payload).toMatchObject({ tier: "full", rendererVersion: "reson8-report-v2-2026-12-18.1" });
    expect(vi.mocked(ensurePdfReport)).toHaveBeenCalledWith(reportInput, "full");
  });

  it("does not overlay human reviews that predate the immutable report snapshot", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const events = [
      {
        event_type: "human_key_review", status: "reviewed", created_at: "2026-12-14T09:00:00.000Z",
        payload: { tonic: "D", mode: "major", source: "operator_review" },
      },
      {
        event_type: "human_listening_review", status: "saved", created_at: "2026-12-14T09:30:00.000Z",
        payload: { revision: 1, review: { overallNotes: "An earlier review must not rewrite this report." } },
      },
      {
        event_type: "report_generated", status: "completed", created_at: "2026-12-15T10:00:00.000Z",
        payload: {
          tier: "full",
          reportInput: {
            auditId: "job-immutable-review",
            generatedAt: "2026-12-15T09:59:00.000Z",
            evidence: { sourceCombination: "master_audio" },
            sonicDna: { durationSeconds: 248, tonalResolution: { tonic: "E", mode: "minor", status: "PROVISIONAL" } },
            tonalResolution: { tonic: "E", mode: "minor", status: "PROVISIONAL" },
          },
        },
      },
    ];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + url.pathname);
    }));

    const payload = await createSupabaseAuditStore().getAuditReportPayload("job-immutable-review", "full") as any;

    expect(payload.tonalResolution).toMatchObject({ tonic: "E", mode: "minor", status: "PROVISIONAL" });
    expect(payload.sonicDna.tonalResolution).toMatchObject({ tonic: "E", mode: "minor", status: "PROVISIONAL" });
    expect(payload.evidence).not.toHaveProperty("humanListeningReview");
  });

  it("replays the latest operator-reviewed key and listening notes into a stored report input", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const events = [
      {
        event_type: "report_generated", status: "completed", created_at: "2026-12-15T10:00:00.000Z",
        payload: {
          tier: "full",
          reportInput: {
            auditId: "job-key-review",
            evidence: { sourceCombination: "master_audio" },
            sonicDna: { durationSeconds: 248, tonalResolution: { tonic: "E", mode: "minor", status: "PROVISIONAL" } },
            tonalResolution: { tonic: "E", mode: "minor", status: "PROVISIONAL" },
          },
        },
      },
      {
        event_type: "human_key_review", status: "reviewed", created_at: "2026-12-16T22:34:57.000Z",
        payload: { tonic: "D", mode: "major", source: "operator_review", reviewedAt: "2026-12-16T23:00:00+01:00" },
      },
      {
        event_type: "human_listening_review", status: "saved", created_at: "2026-12-17T10:00:00.000Z",
        payload: { revision: 2, submittedAt: "2026-12-17T10:00:00.000Z", review: { overallNotes: "Preserve the reviewed vocal entry.", decisions: [] } },
      },
    ];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        return new Response(JSON.stringify(events), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + url.pathname);
    }));

    const payload = await createSupabaseAuditStore().getAuditReportPayload("job-key-review", "full") as any;

    expect(payload.tonalResolution).toMatchObject({
      tonic: "D", mode: "major", status: "CONFIRMED",
      humanReview: { source: "operator_review", tonic: "D", mode: "major" },
    });
    expect(payload.sonicDna.tonalResolution).toMatchObject({ tonic: "D", mode: "major", status: "CONFIRMED" });
    expect(payload.sonicDna.harmonicFeatures.tonalResolution).toMatchObject({ tonic: "D", mode: "major", status: "CONFIRMED" });
    expect(payload.evidence.humanListeningReview).toMatchObject({
      overallNotes: "Preserve the reviewed vocal entry.", revision: 2,
    });
  });

});


describe("account audit history activity ordering", () => {
  it("moves a retried older audit ahead of newer records using its latest event timestamp", async () => {
    process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/rest/v1/audit_jobs")) {
        return new Response(JSON.stringify([
          {
            id: "newer-job",
            status: "completed",
            source_type: "master",
            original_filename: "newer.wav",
            created_at: "2026-12-19T04:38:00.000Z",
            completed_at: "2026-12-19T04:47:00.000Z",
            catalog_metadata: {},
          },
          {
            id: "retried-old-job",
            status: "failed",
            source_type: "combined",
            original_filename: "reused.wav",
            created_at: "2026-12-13T18:18:00.000Z",
            completed_at: "2026-12-22T12:54:07.000Z",
            catalog_metadata: {},
          },
        ]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_events")) {
        return new Response(JSON.stringify([
          { audit_job_id: "retried-old-job", created_at: "2026-12-22T12:52:27.000Z" },
          { audit_job_id: "newer-job", created_at: "2026-12-19T04:47:00.000Z" },
        ]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.pathname.endsWith("/rest/v1/audit_reports")) {
        return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error("Unexpected Supabase request: " + url.pathname);
    });
    vi.stubGlobal("fetch", fetchMock);

    const audits = await createSupabaseAuditStore().listAccountAudits("owner-1");

    expect(audits[0]).toMatchObject({
      jobId: "retried-old-job",
      submittedAt: "2026-12-13T18:18:00.000Z",
      lastActivityAt: "2026-12-22T12:54:07.000Z",
    });
    expect(audits[1].jobId).toBe("newer-job");
  });
});
