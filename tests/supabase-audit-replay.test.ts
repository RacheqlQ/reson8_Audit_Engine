import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseAuditStore } from "../src/integrations/supabase-audit-store.js";

const originalUrl = process.env.SUPABASE_URL;
const originalKey = process.env.SUPABASE_SECRET_KEY;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = originalKey;
});

function replayStore(job: Record<string, unknown>, storageResponse: Response) {
  process.env.SUPABASE_URL = "https://reson8-test.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "test-service-role-key";
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const requestUrl = String(input);
    if (requestUrl.includes("/rest/v1/audit_jobs?")) {
      return new Response(JSON.stringify(job), {
        status: 200,
        headers: { "content-type": "application/json", "content-range": "0-0/1" },
      });
    }
    if (requestUrl.includes("/storage/v1/object/authenticated/audit-audio/")) {
      return storageResponse;
    }
    throw new Error("Unexpected replay request: " + requestUrl);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { store: createSupabaseAuditStore(), fetchMock };
}

function completedMaster(overrides: Record<string, unknown> = {}) {
  return {
    id: "original-audit",
    owner_id: null,
    status: "completed",
    source_type: "master",
    source_audio_path: "original-audit/master.mp3",
    mime_type: "audio/mpeg",
    original_filename: "master.mp3",
    sha256: digest("expected master"),
    catalog_url: null,
    catalog_metadata: { submittedLinks: ["https://music.example/track"] },
    ...overrides,
  };
}

describe("operator audit replay storage safeguards", () => {
  it("rejects a non-replayable job before attempting to download its audio", async () => {
    const { store, fetchMock } = replayStore(
      completedMaster({ status: "processing" }),
      new Response(Buffer.from("expected master"), { status: 200 }),
    );

    await expect(store.replayAuditJob("original-audit"))
      .rejects.toThrow("Audit replay is not allowed for this job");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects DSP-link-only jobs as non-replayable master audits", async () => {
    const { store, fetchMock } = replayStore(
      completedMaster({ source_type: "dsp_link", source_audio_path: null, mime_type: null, original_filename: null, sha256: null }),
      new Response(Buffer.from("expected master"), { status: 200 }),
    );

    await expect(store.replayAuditJob("original-audit"))
      .rejects.toThrow("Stored audio master is unavailable");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a stored master whose downloaded bytes fail the recorded SHA-256 check", async () => {
    const { store } = replayStore(
      completedMaster(),
      new Response(Buffer.from("tampered master"), { status: 200 }),
    );

    await expect(store.replayAuditJob("original-audit"))
      .rejects.toThrow("Stored audio checksum mismatch");
  });

  it("rejects replay when the private source-audio object is missing", async () => {
    const { store } = replayStore(
      completedMaster(),
      new Response(JSON.stringify({ message: "Object not found" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      }),
    );

    await expect(store.replayAuditJob("original-audit"))
      .rejects.toThrow("Stored audio master is unavailable");
  });
});
