import { afterEach, describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/server.js";
import { readFile } from "node:fs/promises";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

describe("email account library API", () => {
  it("implements the supplied Reson8 workstation sign-in design without demo authentication", async () => {
    const [login, auth] = await Promise.all([
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
    ]);
    for (const className of ["login-shell", "login-topbar", "login-main", "hero-col", "observatory-card", "auth-card", "auth-tabs"]) {
      expect(login).toContain(`class="${className}"`);
    }
    expect(login).not.toContain('class="login-footer"');
    for (const id of ["accountAccess", "accountForm", "accountDisplayName", "accountEmail", "accountPassword", "accountSubmit", "accountForgotPassword", "accountResend", "accountSignedIn", "accountSignOut", "claimAuditForm"]) {
      expect(login).toContain(`id="${id}"`);
    }
    expect(login).toContain('data-account-mode="signin" aria-pressed="true"');
    expect(login).toContain('data-account-mode="signup" aria-pressed="false"');
    expect(login).toContain('name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"');
    expect(login).toContain("@media (max-width: 600px)");
    expect(login).toContain("env(safe-area-inset-bottom)");
    expect(login).toContain("overflow-x:clip");
    expect(login).toContain("#accountForm input,.claim-audit-form input{font-size: 16px}");
    expect(login).toContain('/account-auth.js?v=20261214-5');
    expect(login).not.toContain("Clearance Granted");
    expect(login).not.toContain("Request Workstation Access");
    expect(login).not.toContain("cdn.tailwindcss.com");
    expect(auth).toContain('authRequest("token?grant_type=password"');
    expect(auth).toContain('authRequest("logout",{},token)');
    const signOut = auth.slice(auth.indexOf("export async function signOutAccount"), auth.indexOf("export function initIntakeAccountControls"));
    expect(signOut.indexOf("writeSession(null)")).toBeLessThan(signOut.indexOf('authRequest("logout",{},token)'));
    expect(auth).toContain('fetch("/v1/account/profile"');
    expect(auth).toContain('fetch("/v1/account/claim"');
    expect(auth).toContain('window.location.assign("/")');
  });

  it("uses one cache version for the account session module across all account entry points", async () => {
    const [login, history, intake, callback] = await Promise.all([
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/auth-callback.js", import.meta.url), "utf8"),
    ]);
    for (const page of [login, history, intake, callback]) {
      expect(page).toContain("account-auth.js?v=20261214-5");
      expect(page).not.toContain("account-auth.js?v=20261214-2");
    }
  });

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

  it("creates the signed-in user's profile through their own Supabase session", async () => {
    vi.stubEnv("SUPABASE_URL", "https://gznwamoxuxzaayjaxvlo.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_public-example");
    const userId = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) {
        return new Response(JSON.stringify({ id: userId, email: "artist@example.com" }), { status: 200 });
      }
      if (url.includes("/rest/v1/profiles?on_conflict=id")) {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer valid-account-session");
        expect(new Headers(init?.headers).get("apikey")).toBe("sb_publishable_public-example");
        expect(JSON.parse(String(init?.body))).toMatchObject({ id: userId, display_name: "Artist One" });
        expect(new Headers(init?.headers).get("prefer")).toContain("resolution=merge-duplicates");
        return new Response(JSON.stringify([{ id: userId, display_name: "Artist One" }]), { status: 201 });
      }
      throw new Error("Unexpected request: " + url);
    });
    globalThis.fetch = fetchMock as typeof fetch;
    const app = buildServer({ createJobDependencies: () => { throw new Error("not used"); }, getAuditStatus: async () => ({}) } as any);
    try {
      const response = await app.inject({
        method: "POST",
        url: "/v1/account/profile",
        headers: { authorization: "Bearer valid-account-session" },
        payload: { displayName: "Artist One" },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ profile: { id: userId, display_name: "Artist One" } });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      await app.close();
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
    }
  });

  it("checks account ownership before returning a fallback report payload", async () => {
    const store = await readFile(new URL("../src/integrations/supabase-audit-store.ts", import.meta.url), "utf8");
    expect(store).toContain("async getAuditReportPayload(jobId, _tier, ownerId)");
    expect(store).toContain('.select("id,owner_id")');
    expect(store).toContain("job.owner_id !== ownerId");
    expect(store).toContain("return readAuditReportPayload(jobId, ownerId)");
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
    const [auth, callback, intake, login] = await Promise.all([
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
      readFile(new URL("../public/auth-callback.js", import.meta.url), "utf8"),
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
    ]);
    expect(intake).not.toContain('id="accountDisplayName"');
    expect(intake).toContain('id="intakeSignInLink" href="/login"');
    expect(intake).not.toContain('class="auth-box"');
    expect(auth).toContain("data:name?{full_name:name}:{}");
    expect(auth).toContain("ensureAccountProfile");
    expect(auth).toContain("redirect_to");
    expect(auth).toContain("/auth/callback");
    expect(auth).toContain("email_address_not_authorized");
    expect(callback).toContain("persistAccountSession");
    expect(callback).toContain("/auth/v1/user");
    expect(callback).toContain('hash.get("type") === "recovery"');
    expect(callback).toContain('method: "PUT"');
    expect(auth).toContain('authRequest("recover?redirect_to="');
    expect(auth).toContain("invalid_credentials");
    expect(login).toContain('id="accountForgotPassword"');
    expect(callback).toContain('getElementById("passwordResetForm")');
    expect(callback).not.toContain('}, { once: true });');
    expect(auth).toContain("https://reson8-audit-engine.onrender.com");

  });

  it("serves a standalone login page and keeps the full account form off public intake", async () => {
    const [auth, intake, login, history] = await Promise.all([
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
    ]);
    expect(auth).toContain('let mode="signin"');
    expect(auth).toContain('setMode("signin")');
    expect(intake).not.toContain('id="accountAccess"');
    expect(intake).not.toContain('id="accountForm"');
    expect(intake).toContain('id="intakeSignInLink" href="/login"');
    expect(intake).toContain("Bring the record into focus.");
    expect(login).toContain('id="accountAccess"');
    expect(login).toContain('data-account-mode="signin" aria-pressed="true"');
    expect(login).toContain('data-account-mode="signup" aria-pressed="false"');
    expect(auth).toContain('displayName.hidden=mode!=="signup"');
    expect(auth).toContain('window.location.assign("/")');
    expect(history).not.toContain('id="historyUnlockForm"');
    expect(history).not.toContain('id="historyUnlockPassword"');
    expect(history).not.toContain("PRIVATE REPORT ACCESS");
    expect(history).not.toContain("Sign in on the standalone login page first.");
    expect(history).toContain('id="claimAuditButton"');
  });

  it("keeps one fresh account-auth module across intake, history, and confirmation callback", async () => {
    const [intake, app, historyPage, history, callback] = await Promise.all([
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../public/auth-callback.js", import.meta.url), "utf8"),
    ]);
    const moduleVersion = (source: string) => source.match(/account-auth\.js\?v=([^"]+)/)?.[1];
    const sharedVersion = moduleVersion(app);
    expect(sharedVersion).toBeTruthy();
    expect(moduleVersion(history)).toBe(sharedVersion);
    expect(moduleVersion(callback)).toBe(sharedVersion);
    const historyVersion = historyPage.match(/audit-history\.js\?v=([^"]+)/)?.[1];
    expect(historyVersion).toBeTruthy();
    expect(intake).not.toContain("audit-history.js");
  });

  it("honors the login-first page mode and wires the signed-in legacy audit claim form", async () => {
    const [auth, intake, login] = await Promise.all([
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
    ]);
    expect(auth).toContain('let mode="signin"');
    expect(auth).toContain('root.querySelector("#claimAuditForm")');
    expect(auth).toContain('fetch("/v1/account/claim"');
    expect(auth).toContain("Audit added to your account.");
    expect(login).toContain('id="claimAuditForm"');
    expect(login).toContain('data-account-mode="signin" aria-pressed="true"');
  });

  it("offers confirmation resend after a successful signup that requires email verification", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    expect(auth).toContain('mode==="signup"&&payload.user&&(payload.user.identities?.length??1)>0');
    expect(auth).toContain("pendingConfirmationEmail=address");
    expect(auth).toContain("Account created. Check your inbox for the confirmation link.");
    expect(auth).toContain("if(resend)resend.hidden=false");
  });

  it("honors hidden state for signed-in and conditional account controls on Audit History", async () => {
    const history = await readFile(new URL("../public/audit-history.html", import.meta.url), "utf8");
    expect(history).toContain(".history-account [hidden] { display: none !important; }");
    expect(history).not.toContain('id="historyUnlockForm"');
    expect(history).not.toContain('id="historyUnlockPassword"');
    expect(history).not.toContain('id="accountForm"');
  });

  it("keeps the Audit History account form readable at tablet widths", async () => {
    const history = await readFile(new URL("../public/audit-history.html", import.meta.url), "utf8");
    expect(history).toContain("@media (max-width: 820px)");
    expect(history).toContain(".history-account .account-form { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);");
    expect(history).toContain(".history-account .account-form button { grid-column: 1 / -1; grid-row: 3;");
  });

  it("offers password recovery from standalone login and audit-history sign-in panels", async () => {
    const [login, history] = await Promise.all([
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
    ]);
    expect(login).toContain('id="accountForgotPassword"');
    expect(history).not.toContain('id="historyUnlockPassword"');
  });

  it("keeps account sessions across visits but enforces a 24-hour absolute lifetime", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    expect(auth).toContain("SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000");
    expect(auth).toContain("session_started_at");
    expect(auth).toContain("Date.now()-Number(session.session_started_at)");
    expect(auth).toContain("writeSession(null)");
    expect(auth).toContain("session_started_at:startedAt");
  });

  it("synchronizes session expiry and manual sign-out across open tabs", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    expect(auth).toContain('window.addEventListener("storage"');
    expect(auth).toContain('event.key!==SESSION_KEY');
    expect(auth).toContain('window.dispatchEvent(new CustomEvent("reson8:sessionexpired"))');
    expect(auth).toContain('document.addEventListener("visibilitychange"');
  });

  it("does not re-create the account profile every time Audit History opens", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    const refreshView = auth.match(/async function refreshView\(\)\{([\s\S]*?)\n modeButtons/);
    expect(refreshView).not.toBeNull();
    expect(refreshView?.[1]).not.toContain("ensureAccountProfile");
    expect(auth).toContain("await ensureAccountProfile(name)");
  });

  it("does not silently accept anonymous audits that cannot sync across devices", async () => {
    const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
    const submitStart = app.indexOf("async function submitAudit()");
    const submitEnd = app.indexOf("\\nfunction renderAccessToken", submitStart);
    const submitFlow = app.slice(submitStart, submitEnd);
    expect(submitFlow).toContain("const accountToken=await getAccountAccessToken();");
    expect(submitFlow).toContain("if(!accountToken)throw new Error(");
    expect(submitFlow).toContain("cross-device Audit History");
    expect(submitFlow).not.toContain("...(accountToken?{Authorization:");
  });
  it("avoids account-history requests on intake and performs one history load from the signed-in state", async () => {
    const history = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(history).toContain("if (!els.books) return false;");
    expect(history).toContain('window.addEventListener("reson8:accountchange", () => {');
    expect(history).toContain("void syncAccountHistory();");
    expect(history).toContain("void syncAccountHistory();\nif (reduceMotion) layoutOrbit();");
    expect(history).toMatch(/renderCards\(\); rebuildDots\(\);\s*void syncAccountHistory\(\);/);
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
