import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";
import { readFile } from "node:fs/promises";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

describe("email account library API", () => {
  it("publishes only the browser-safe Supabase project configuration", async () => {
    vi.stubEnv("SUPABASE_URL", "https://gznwamoxuxzaayjaxvlo.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); }, getAuditStatus: async () => ({}) } as any);
    const response = await app.inject({ method: "GET", url: "/v1/auth/config" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      url: "https://gznwamoxuxzaayjaxvlo.supabase.co",
      publishableKey: "sb_publishable_public-example",
    });
    expect(JSON.stringify(response.json())).not.toContain("secret");
    await app.close();
    vi.unstubAllEnvs();
  });

  it("returns only the authenticated user's owned audits", async () => {
    vi.stubEnv("SUPABASE_URL", "https://gznwamoxuxzaayjaxvlo.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", email: "artist@example.com" }), { status: 200 })) as typeof fetch;
    const app = buildServer({
      createJobDependencies: () => { throw new Error("not used"); },
      getAuditStatus: async () => ({}),
      listAccountAudits: async (ownerId: string) => ownerId === "11111111-1111-4111-8111-111111111111" ? [{ jobId: "audit-1", status: "completed" }] : [],
    } as any);
    const denied = await app.inject({ method: "GET", url: "/v1/account/audits" });
    const accepted = await app.inject({ method: "GET", url: "/v1/account/audits", headers: { authorization: "Bearer valid-access-token" } });
    expect(denied.statusCode).toBe(401);
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toEqual({ audits: [{ jobId: "audit-1", status: "completed" }] });
    await app.close();
    vi.unstubAllEnvs();
  });

  it("serves the cosmic scene and a working confirmation callback", async () => {
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); }, getAuditStatus: async () => ({}) } as any);
    const scene = await app.inject({ method: "GET", url: "/brain-scene.js" });
    const callback = await app.inject({ method: "GET", url: "/auth/callback" });
    const callbackScript = await app.inject({ method: "GET", url: "/auth-callback.js" });
    expect(scene.statusCode).toBe(200);
    expect(scene.headers["content-type"]).toContain("javascript");
    expect(callback.statusCode).toBe(200);
    expect(callbackScript.statusCode).toBe(200);
    await app.close();
  });

  it("directs confirmation email links to the app callback and explains restricted SMTP delivery", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    const callback = await readFile(new URL("../public/auth-callback.js", import.meta.url), "utf8");
    expect(auth).toContain("redirect_to");
    expect(auth).toContain("/auth/callback");
    expect(auth).toContain("email_address_not_authorized");
    expect(callback).toContain("persistAccountSession");
    expect(callback).toContain("/auth/v1/user");
  });

  it("rejects invalid Supabase sessions without querying account data", async () => {
    vi.stubEnv("SUPABASE_URL", "https://gznwamoxuxzaayjaxvlo.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    globalThis.fetch = vi.fn(async () => new Response("{}", { status: 401 })) as typeof fetch;
    const listAccountAudits = vi.fn(async () => []);
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); }, getAuditStatus: async () => ({}), listAccountAudits } as any);
    const response = await app.inject({ method: "GET", url: "/v1/account/audits", headers: { authorization: "Bearer expired-token" } });
    expect(response.statusCode).toBe(401);
    expect(listAccountAudits).not.toHaveBeenCalled();
    await app.close();
    vi.unstubAllEnvs();
  });
});
