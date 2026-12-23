import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";
import { mergeDuplicateSourceContext } from "../src/integrations/supabase-audit-store.js";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";

function stubAccountSession() {
  vi.stubEnv("SUPABASE_URL", "https://reson8-test.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: OWNER_ID }), {
    status: 200, headers: { "content-type": "application/json" },
  })));
  return { authorization: "Bearer valid-session" };
}

function validWavFixture(): Buffer {
  const buffer = Buffer.alloc(46);
  buffer.write("RIFF", 0); buffer.writeUInt32LE(38, 4); buffer.write("WAVE", 8);
  buffer.write("fmt ", 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22); buffer.writeUInt32LE(44100, 24); buffer.writeUInt32LE(88200, 28);
  buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36); buffer.writeUInt32LE(2, 40); buffer.writeInt16LE(0, 44);
  return buffer;
}

function deps() {
  return {
    ensureProfile: async () => {},
    createJob: async () => "job-123",
    createCatalogJob: async () => "catalog-job-123",
    uploadMaster: async () => {},
    setSourcePath: async () => {},
    deleteMaster: async () => {},
    deleteJob: async () => {},
  };
}

describe("GET /", () => {
  it("serves the data-ingestion UI without authentication", async () => {
    const app = buildServer({
      authenticate: async () => OWNER_ID,
      resolvePublicOwnerId: async () => OWNER_ID,
      createJobDependencies: () => { throw new Error("must not be called"); },
    } as any);

    const response = await app.inject({ method: "GET", url: "/" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toContain("Bring the record into focus.");
    expect(response.body).toContain('id="intakeSignInLink" href="/login"');

    await app.close();
  });
});

describe("GET /audit-history", () => {
  it("serves a fresh history document so browsers cannot retain stale audit-library state", async () => {
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); } } as any);
    const response = await app.inject({ method: "GET", url: "/audit-history" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toContain("Audit History");
    await app.close();
  });
});

describe("GET /dsp-url.js", () => {
  it("serves the browser DSP detector module required by app.js", async () => {
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); } } as any);
    const response = await app.inject({ method: "GET", url: "/dsp-url.js?v=20261116-2" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("javascript");
    expect(response.body).toContain("detectTrackPlatform");
    await app.close();
  });
});

describe("GET /health", () => {
  it("returns a healthy Audit Engine status without requiring authentication", async () => {
    const app = buildServer({
      authenticate: async () => OWNER_ID,
      resolvePublicOwnerId: async () => OWNER_ID,
      createJobDependencies: () => { throw new Error("must not be called"); },
    } as any);

    const response = await app.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: "ok",
      service: "reson8-audit-engine",
      providerReadiness: [
        { provider: "groq", model: expect.any(String), enabled: expect.any(Boolean), configured: expect.any(Boolean), usable: expect.any(Boolean) },
        { provider: "gemini", model: expect.any(String), enabled: expect.any(Boolean), configured: expect.any(Boolean), usable: expect.any(Boolean) },
        { provider: "ollama", model: expect.any(String), enabled: expect.any(Boolean), configured: expect.any(Boolean), usable: expect.any(Boolean) },
      ],
    });

    await app.close();
  });
});

describe("GET /ready", () => {
  it("reports database dependency failure without changing the liveness response", async () => {
    const app = buildServer({
      checkDatabaseReadiness: async () => { throw new Error("database unavailable"); },
      createJobDependencies: () => deps(),
    } as any);
    const health = await app.inject({ method: "GET", url: "/health" });
    const ready = await app.inject({ method: "GET", url: "/ready" });
    expect(health.statusCode).toBe(200);
    expect(ready.statusCode).toBe(503);
    expect(ready.json()).toMatchObject({
      status: "not_ready",
      checks: { database: "unavailable" },
    });
    await app.close();
  });

  it("keeps liveness healthy while reporting missing assessment providers as not ready", async () => {
    for (const key of ["GROQ_API_KEY", "GROQ_API", "GEMINI_API_KEY", "OLLAMA_API_KEY"]) vi.stubEnv(key, "");
    const app = buildServer({
      checkDatabaseReadiness: async () => {},
      createJobDependencies: () => deps(),
    } as any);
    const health = await app.inject({ method: "GET", url: "/health" });
    const ready = await app.inject({ method: "GET", url: "/ready" });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ status: "ok" });
    expect(ready.statusCode).toBe(503);
    expect(ready.json()).toMatchObject({
      status: "not_ready",
      checks: { database: "ready", assessmentProvider: "unavailable" },
    });
    await app.close();
    vi.unstubAllEnvs();
  });
});

function wavWithDuration(seconds: number): Buffer {
  const sampleRate = 8000;
  const frames = sampleRate * seconds;
  const dataBytes = frames * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + dataBytes, 4); wav.write("WAVE", 8);
  wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(dataBytes, 40);
  return wav;
}

describe("GET /v1/audits/:jobId", () => {
  it("allows an authenticated owner to read back the latest audit and report versions after review save", async () => {
    const accountHeaders = stubAccountSession();
    const calls: Array<{ jobId: string; ownerId?: string }> = [];
    const app = buildServer({
      getAuditStatus: async (jobId: string, ownerId?: string) => {
        calls.push({ jobId, ownerId });
        if (ownerId !== OWNER_ID) throw new Error("Audit job not found");
        return {
          jobId, status: "completed", currentStepIndex: 5,
          sample: { available: true, version: 2 }, full: { available: true, version: 2 },
          listeningReview: {
            revision: 1, submittedAt: "2026-12-23T10:00:00.000Z",
            overallNotes: "The hook begins earlier than the automated label suggests.",
            decisions: [{ timeSeconds: 42, category: "section", decision: "correct", correctedLabel: "Chorus" }],
            contributeToEngineLearning: false,
          },
        };
      },
      createJobDependencies: () => deps(),
    } as any);
    const response = await app.inject({
      method: "GET", url: "/v1/audits/job-123", headers: accountHeaders,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      jobId: "job-123", sample: { available: true, version: 2 }, full: { available: true, version: 2 },
      listeningReview: { revision: 1, overallNotes: "The hook begins earlier than the automated label suggests.", contributeToEngineLearning: false },
    });
    expect(calls).toEqual([{ jobId: "job-123", ownerId: OWNER_ID }]);
    await app.close();
  });

  it("does not expose audit status to an account that does not own the job", async () => {
    const accountHeaders = stubAccountSession();
    const app = buildServer({
      getAuditStatus: async () => { throw new Error("Audit job not found"); },
      createJobDependencies: () => deps(),
    } as any);
    const response = await app.inject({
      method: "GET", url: "/v1/audits/job-123", headers: accountHeaders,
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "AUDIT_NOT_FOUND" });
    await app.close();
  });
});

describe("POST /v1/audits", () => {
  it("rejects a valid master without a bearer session instead of creating a cross-device invisible job", async () => {
    let createCalls = 0;
    const app = buildServer({
      createJobDependencies: () => ({ ...deps(), createJob: async () => { createCalls++; return "job-123"; } }),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: validWavFixture(),
      headers: { "content-type": "audio/wav", "x-audio-filename": "master.wav" },
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: "ACCOUNT_SESSION_REQUIRED" });
    expect(createCalls).toBe(0);
    await app.close();
  });

  it("creates a fresh queued audit for every repeated master submission", async () => {
    const accountHeaders = stubAccountSession();
    let sequence = 0;
    const uploadedPaths: string[] = [];
    const app = buildServer({
      createJobDependencies: () => ({
        ...deps(),
        createJob: async () => "fresh-job-" + (++sequence),
        uploadMaster: async (path: string) => { uploadedPaths.push(path); },
      }),
    } as any);
    const submit = () => app.inject({
      method: "POST", url: "/v1/audits", payload: validWavFixture(),
      headers: { "content-type": "audio/wav", "x-audio-filename": "master.wav", ...accountHeaders },
    });
    const first = await submit();
    const second = await submit();
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(first.json()).toMatchObject({
      jobId: "fresh-job-1", status: "queued", reusedExisting: false, sourceType: "master",
      reportAccessToken: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(second.json()).toMatchObject({
      jobId: "fresh-job-2", status: "queued", reusedExisting: false, sourceType: "master",
      reportAccessToken: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(first.json().reportAccessToken).not.toBe(second.json().reportAccessToken);
    expect(uploadedPaths).toEqual([
      OWNER_ID + "/fresh-job-1/master.wav",
      OWNER_ID + "/fresh-job-2/master.wav",
    ]);
    await app.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects an empty WAV container before creating a job", async () => {
    let createCalls = 0;
    const app = buildServer({
      createJobDependencies: () => ({ ...deps(), createJob: async () => { createCalls++; return "job-123"; } }),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: wavWithDuration(0),
      headers: { "content-type": "audio/wav", "x-audio-filename": "empty.wav" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: "INVALID_AUDIO_UPLOAD" });
    expect(createCalls).toBe(0);
    await app.close();
  });

  it("rejects an uploaded master longer than eight minutes before creating a job", async () => {
    let createCalls = 0;
    const app = buildServer({
      createJobDependencies: () => ({ ...deps(), createJob: async () => { createCalls++; return "job-123"; } }),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: wavWithDuration(8 * 60 + 1),
      headers: { "content-type": "audio/wav", "x-audio-filename": "too-long.wav" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: "INVALID_AUDIO_UPLOAD" });
    expect(response.json().message).toContain("8-minute");
    expect(createCalls).toBe(0);
    await app.close();
  });

  it("rejects a three-byte payload falsely labelled as WAV before creating a job", async () => {
    let createCalls = 0;
    const app = buildServer({
      createJobDependencies: () => ({ ...deps(), createJob: async () => { createCalls++; return "job-123"; } }),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: Buffer.from([1, 2, 3]),
      headers: { "content-type": "audio/wav", "x-audio-filename": "fake.wav" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: "INVALID_AUDIO_UPLOAD" });
    expect(createCalls).toBe(0);
    await app.close();
  });

  it("returns a server error when persistence fails after catalog URL validation", async () => {
    const headers = stubAccountSession();
    const app = buildServer({
      createJobDependencies: () => ({ ...deps(), createCatalogJob: async () => { throw new Error("database unavailable"); } }),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/catalog",
      headers,
      payload: { url: "https://open.spotify.com/track/3AcgT1ZcF0e9YknCUD269u" },
    });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({ error: "AUDIT_JOB_CREATION_FAILED" });
    await app.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("keeps invalid DSP URLs as client validation errors", async () => {
    const headers = stubAccountSession();
    const app = buildServer({ createJobDependencies: () => deps() } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/catalog",
      headers,
      payload: { url: "https://example.com/not-a-track" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: "INVALID_CATALOG_URL" });
    await app.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects a catalog submission without a bearer session instead of creating an unowned job", async () => {
    let createCalls = 0;
    const response = await buildServer({
      createJobDependencies: () => ({ ...deps(), createCatalogJob: async () => { createCalls++; return "catalog-job-123"; } }),
    } as any).inject({
      method: "POST",
      url: "/v1/audits/catalog",
      payload: { url: "https://open.spotify.com/track/3AcgT1ZcF0e9YknCUD269u" },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: "ACCOUNT_SESSION_REQUIRED" });
    expect(createCalls).toBe(0);
  });
});


describe("duplicate master source context", () => {
  it("merges newly supplied DSP links into an existing master without dropping prior links", () => {
    const result = mergeDuplicateSourceContext({
      sourceType: "master",
      catalogUrl: null,
      catalogMetadata: {},
      requestedLinks: ["https://open.spotify.com/track/new-track"],
    });
    expect(result).toMatchObject({
      sourceType: "combined",
      catalogUrl: "https://open.spotify.com/track/new-track",
      catalogMetadata: { submittedLinks: ["https://open.spotify.com/track/new-track"] },
      changed: true,
    });
  });

  it("treats DSP link order as irrelevant and deduplicates additions", () => {
    const result = mergeDuplicateSourceContext({
      sourceType: "combined",
      catalogUrl: "https://open.spotify.com/track/a",
      catalogMetadata: { submittedLinks: ["https://open.spotify.com/track/a", "https://open.spotify.com/track/b"] },
      requestedLinks: ["https://open.spotify.com/track/b", "https://open.spotify.com/track/a"],
    });
    expect(result.changed).toBe(false);
    expect(result.catalogMetadata.submittedLinks).toEqual([
      "https://open.spotify.com/track/a",
      "https://open.spotify.com/track/b",
    ]);
  });

  it("preserves previously attached DSP links when a master is resubmitted without links", () => {
    const result = mergeDuplicateSourceContext({
      sourceType: "combined",
      catalogUrl: "https://open.spotify.com/track/a",
      catalogMetadata: { submittedLinks: ["https://open.spotify.com/track/a"] },
      requestedLinks: [],
    });
    expect(result.sourceType).toBe("combined");
    expect(result.catalogMetadata.submittedLinks).toEqual(["https://open.spotify.com/track/a"]);
    expect(result.changed).toBe(false);
  });
});
