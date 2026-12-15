import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("separate audit history page", () => {
  it("keeps intake focused on submission and links to the dedicated history page", async () => {
    const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");

    expect(html).toContain('href="/audit-history"');
    expect(html).not.toContain('id="history"');
    expect(html).not.toContain('id="auditHistoryList"');
    expect(html).not.toContain('href="#history"');
    expect(html).toContain('id="sidebarToggle"');
    expect(html).not.toContain("audit-history.js");
  });

  it("serves a standalone history page with the same browser-local log", async () => {
    const [historyPage, historyScript, server] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../src/server.ts", import.meta.url), "utf8"),
    ]);

    expect(historyPage).toContain('id="libraryBooks"');
    expect(historyPage).toContain('id="audit-library-stage"');
    expect(historyPage).toContain('id="auditReportOverlay"');
    expect(historyPage).toContain('href="/"');
    expect(historyPage).toContain('src="/audit-history.js');
    expect(historyScript).toContain('"reson8.audit-history.v1"');
    expect(historyScript).not.toContain("reportAccessToken");
    expect(historyScript).toContain("const AUDIT_RECORDS = [];");
    expect(server).toContain('app.get("/audit-history"');
  });

  it("publishes individually addressable policy pages linked from both primary pages", async () => {
    const [intake, history, historyScript, server, ...policies] = await Promise.all([
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../src/server.ts", import.meta.url), "utf8"),
      ...["privacy", "terms", "security", "data-retention", "cookies", "acceptable-use"].map((slug) =>
        readFile(new URL(`../public/${slug}.html`, import.meta.url), "utf8")),
    ]);

    for (const slug of ["privacy", "terms", "security", "data-retention", "cookies", "acceptable-use"]) {
      expect(intake).toContain(`href="/${slug}"`);
      expect(history).toContain(`href="/${slug}"`);
      expect(server).toContain(`"${slug}"`);
    }
    for (const policy of policies) {
      expect(policy).toContain('aria-label="Policies"');
      expect(policy).toContain("policy-disclaimer");
    }
    expect(historyScript).toContain('"reson8.audit-history.v1"');
    expect(policies[2]).toContain("operator verification");
    expect(policies[3]).toContain("A fixed deletion deadline has not yet been established");
  });
  it("keeps the Audit History heading directly below the compact mobile navigation", async () => {
    const effects = await readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8");
    expect(effects).toContain(".library-page .app-shell {\n    grid-template-rows: max-content auto;\n    align-content: start;\n    min-height: 0;\n  }");
    expect(effects).toContain(".library-page .rail {\n    height: auto;\n    min-height: 0;\n  }");
  });
  it("uses the current collapsible Reson8 navigation and visible brand mark on every policy page", async () => {
    const slugs = ["privacy", "terms", "security", "data-retention", "cookies", "acceptable-use"];
    const pages = await Promise.all(slugs.map((slug) =>
      readFile(new URL(`../public/${slug}.html`, import.meta.url), "utf8"),
    ));
    const effects = await readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8");

    for (const page of pages) {
      expect(page).toContain('<aside class="rail" data-sticky-nav>');
      expect(page).toContain('id="sidebarToggle"');
      expect(page).toContain('id="primaryNav"');
      expect(page).toContain('class="brand-mark" data-tilt');
      expect(page).toContain('src="/ui-effects.js?v=20261213-policy-1"');
      expect(page).toContain('class="main policy-page"');
      expect(page).toContain('class="nav-item"');
    }
    expect(effects).toContain(".policy-shell .brand .brand-mark { display: grid;");
    expect(effects).toContain("@media (max-width: 900px)");
    expect(effects).toContain(".policy-shell .rail.is-collapsed .nav { display: none; }");
  });


  it("keeps the supplied Audit History and standalone sign-in designs usable on mobile browsers", async () => {
    const [historyPage, historyScript, loginPage, previewScript] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
      readFile(new URL("../scripts/render-audit-history-preview.mjs", import.meta.url), "utf8"),
    ]);

    expect(historyPage).toContain('id="libraryBooks"');
    expect(historyPage).toContain('id="coreCanvas"');
    expect(historyPage).not.toContain('id="historyUnlockForm"');
    expect(historyPage).toContain('id="historyFilterButton"');
    expect(historyPage).toContain('href="/" title="Back to intake"');
    expect(historyPage).toContain("@media (max-width: 820px)");
    expect(historyPage).toContain('grid-template-areas: "intake filter"');
    expect(historyPage).toContain("env(safe-area-inset-bottom)");
    expect(historyPage).toContain('name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"');
    expect(historyPage).toContain("padding: calc(20px + env(safe-area-inset-top))");
    expect(historyPage).toContain("max(16px,env(safe-area-inset-left))");
    expect(historyPage).toContain("touch-action: pan-y");
    expect(historyPage).toContain("100dvh");
    expect(historyScript).toContain("const isMobile = stageWidth <= 820;");
    expect(historyScript).toContain("const sideOffset = stageWidth * 0.25;");
    expect(historyScript).toContain("const y = 160;");
    expect(historyScript).toContain('window.addEventListener("pointercancel"');
    expect(historyScript).toContain('els.stage?.classList.toggle("is-mobile-orbit", isMobile);');

    for (const id of ["accountForm", "accountForgotPassword", "accountResend", "accountSignedIn", "claimAuditForm"]) {
      expect(loginPage).toContain(`id="${id}"`);
    }
    expect(loginPage).toContain("@media (max-width: 600px)");
    expect(loginPage).toContain("env(safe-area-inset-bottom)");
    expect(loginPage).toContain("font-size: 16px");
    expect(loginPage).toContain("min-height: 48px");
    expect(previewScript).toContain('await capture("mobile-login-320", 320, 640, false, "/login.html");');
    expect(previewScript).toContain('await capture("mobile-login-390", 390, 844, false, "/login.html");');
    expect(previewScript).toContain('await capture("desktop-login-1440", 1440, 1000, false, "/login.html");');
    expect(previewScript).toContain('await capture("mobile-signup-390", 390, 844, false, loginSignupPath);');
    expect(previewScript).toContain('if (pathname === loginSignupPath)');
    expect(previewScript).toContain('const loginSignupHtml = loginHtml.replace("</body>"');
  });
 
  it("provides a signed-in intake sign-out control and returns login to intake", async () => {
    const [intake, app, auth] = await Promise.all([
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
    ]);
    expect(intake).toContain('id="intakeAccountControls"');
    expect(intake).toContain('id="intakeSignInLink"');
    expect(intake).toContain('id="intakeSignOut"');
    expect(app).toContain("initIntakeAccountControls");
    expect(auth).toContain('window.location.assign("/")');
  });

  it("does not report History unlocked until account history sync succeeds and exposes every record", async () => {
    const [history, store] = await Promise.all([
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../src/integrations/supabase-audit-store.ts", import.meta.url), "utf8"),
    ]);
    expect(history).toContain("syncAccountHistory({ throwOnError: true })");
    expect(history).toContain("visible.slice(ORBIT_COUNT)");
    expect(store).toContain(".range(offset, offset + ACCOUNT_AUDIT_PAGE_SIZE - 1)");
    expect(store).not.toContain(".eq(\"owner_id\", ownerId).order(\"created_at\", { ascending: false }).limit(100)");
  });

  it("keeps anonymous private-key audits available while clearly identifying their local-only history", async () => {
    const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
    const submit = app.slice(app.indexOf("async function submitAudit"));
    expect(submit).toContain("if(!accountToken&&reportAccessToken)");
    expect(submit).toContain("This audit is not linked to your account");
    expect(submit).toContain("private key");
    expect(submit).not.toContain("throw new Error(\\"Sign in to your Reson8 account before starting an audit");
  });

  it("refreshes account history when the page regains focus and while it remains open", async () => {
    const history = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(history).toContain('window.addEventListener("focus"');
    expect(history).toContain('document.addEventListener("visibilitychange"');
    expect(history).toContain("setInterval");
  });

  it("starts a fresh authenticated session after password reauthentication", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    const reauthentication = auth.slice(
      auth.indexOf("export async function reauthenticateAccount"),
      auth.indexOf("export async function accountFetch"),
    );
    expect(reauthentication).toContain("writeSession(payload);");
    expect(reauthentication).not.toContain("preserveStart: true");
  });

  it("lets Supabase refresh-token policy govern session lifetime and keeps device sign-out local", async () => {
    const auth = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    expect(auth).not.toContain("SESSION_MAX_AGE_MS");
    expect(auth).not.toContain("session_started_at)+SESSION_MAX_AGE_MS");
    expect(auth).toContain('authRequest("logout?scope=local"');
  });

  it("keeps remembered-account recovery available without requiring a second password prompt in Audit History", async () => {
    const [auth, history] = await Promise.all([
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(auth).toContain('const ACCOUNT_EMAIL_KEY = "reson8.account.email.v1"');
    expect(auth).toContain("rememberedAccountEmail()");
    expect(auth).toContain("session?.user?.email||session?.email||rememberedAccountEmail()");
    expect(auth).toContain('localStorage.setItem(ACCOUNT_EMAIL_KEY');
    expect(auth).toContain("export async function reauthenticateAccount");
    expect(history).not.toContain("reauthenticateAccount");
    expect(history).not.toContain("historyUnlockForm");
  });

  it("uses the signed-in session first and claims an older local audit only once before report retrieval", async () => {
    const history = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    const account = await readFile(new URL("../public/account-auth.js", import.meta.url), "utf8");
    const openStart = history.indexOf("async function openIssuedReport");
    const openEnd = history.indexOf("\nfunction closeReport", openStart);
    const openFlow = history.slice(openStart, openEnd);
    expect(openFlow).toContain("await getAccountAccessToken()");
    expect(openFlow).toContain("Authorization");
    expect(openFlow).toContain("await claimAuditForAccount");
    expect(openFlow).not.toContain("!reportsUnlocked");
    expect(history).not.toContain("HISTORY_UNLOCK_KEY");
    expect(history).toContain("REPORT_NOT_READY");
    expect(account).toContain("export async function accountFetch");
  });
});


describe("account-owned Audit History report retrieval", () => {
  it("checks the signed-in account report route before asking for a legacy private key", async () => {
    const history = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    const start = history.indexOf("async function openIssuedReport");
    const end = history.indexOf("\nfunction closeReport", start);
    const flow = history.slice(start, end);
    expect(flow).toContain('fetch(accountReportPath, { method: "GET", headers, cache: "no-store" })');
    expect(flow).not.toContain('fetch(record.accountOwned ? accountReportPath : reportPath');
    expect(flow.indexOf("accountReportPath")).toBeLessThan(flow.indexOf("normalizeReportAccessKey"));
  });
});
