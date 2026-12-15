import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";

const OWNER_ID = "11111111-1111-1111-1111-111111111111";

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
    expect(response.body).toContain("Bring the record into focus.");
    expect(response.body).toContain('id="intakeSignInLink" href="/login"');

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

describe("POST /v1/audits", () => {
  it("accepts a valid public WAV master without a bearer session", async () => {
    const app = buildServer({
      authenticate: async () => { throw new Error("must not authenticate public requests"); },
      resolvePublicOwnerId: async () => OWNER_ID,
      createJobDependencies: () => deps(),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: validWavFixture(),
      headers: { "content-type": "audio/wav", "x-audio-filename": "master.wav" },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ jobId: "job-123", status: "queued", accountOwned: false });
    await app.close();
  });

  it("attaches authenticated master and DSP submissions to the same account owner", async () => {
    const originalFetch = globalThis.fetch;
    vi.stubEnv("SUPABASE_URL", "https://gznwamoxuxzaayjaxvlo.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    let masterOwnerId: string | null | undefined;
    let catalogOwnerId: string | null | undefined;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/auth/v1/user")) {
        return new Response(JSON.stringify({ id: OWNER_ID, email: "artist@example.com" }), { status: 200 });
      }
      throw new Error("Unexpected request: " + String(input));
    }) as typeof fetch;
    const app = buildServer({
      createJobDependencies: () => ({
        ...deps(),
        createJob: async (input: { ownerId?: string | null }) => { masterOwnerId = input.ownerId; return "job-123"; },
        createCatalogJob: async (input: { ownerId?: string | null }) => { catalogOwnerId = input.ownerId; return "catalog-job-123"; },
      }),
    } as any);
    try {
      const headers = { authorization: "Bearer valid-account-session" };
      const master = await app.inject({
        method: "POST",
        url: "/v1/audits",
        payload: validWavFixture(),
        headers: { ...headers, "content-type": "audio/wav", "x-audio-filename": "master.wav" },
      });
      const catalog = await app.inject({
        method: "POST",
        url: "/v1/audits/catalog",
        headers,
        payload: { url: "https://open.spotify.com/track/3AcgT1ZcF0e9YknCUD269u" },
      });
      expect(master.statusCode).toBe(201);
      expect(master.json()).toMatchObject({ accountOwned: true });
      expect(catalog.statusCode).toBe(201);
      expect(catalog.json()).toMatchObject({ accountOwned: true });
      expect(masterOwnerId).toBe(OWNER_ID);
      expect(catalogOwnerId).toBe(OWNER_ID);
    } finally {
      await app.close();
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
    }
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
    const app = buildServer({
      createJobDependencies: () => ({ ...deps(), createCatalogJob: async () => { throw new Error("database unavailable"); } }),
    } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/catalog",
      payload: { url: "https://open.spotify.com/track/3AcgT1ZcF0e9YknCUD269u" },
    });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({ error: "AUDIT_JOB_CREATION_FAILED" });
    await app.close();
  });

  it("keeps invalid DSP URLs as client validation errors", async () => {
    const app = buildServer({ createJobDependencies: () => deps() } as any);
    const response = await app.inject({
      method: "POST",
      url: "/v1/audits/catalog",
      payload: { url: "https://example.com/not-a-track" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: "INVALID_CATALOG_URL" });
    await app.close();
  });

  it("accepts a public catalog submission without a bearer session", async () => {
    const response = await buildServer({
      authenticate: async () => { throw new Error("must not authenticate public requests"); },
      resolvePublicOwnerId: async () => OWNER_ID,
      createJobDependencies: () => deps(),
    } as any).inject({
      method: "POST",
      url: "/v1/audits/catalog",
      payload: { url: "https://open.spotify.com/track/3AcgT1ZcF0e9YknCUD269u" },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      jobId: "catalog-job-123",
      status: "queued",
      sourceType: "dsp_link",
      accountOwned: false,
    });
  });
});
