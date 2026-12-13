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
    expect(html).toContain('src="/audit-history.js');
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
    expect(historyPage).toContain('src="/audit-history.js?v=20261213-2');
    expect(historyPage).toContain('src="/brain-scene.js?v=20261213-2');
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
  it("loads the orbital scene and authenticated report library with usable PDF actions", async () => {
    const [html, script] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(html).toContain('src="/brain-scene.js');
    expect(html).toContain('id="openSampleReport"');
    expect(html).toContain('id="openFullReport"');
    expect(script).toContain('from "./account-auth.js');
    expect(script).toContain('"/v1/account/audits"');
    expect(script).toContain('tier === "sample" ? "/reports/sample" : "/reports/full"');
    expect(script).toContain("window.open");
    expect(script).toContain('book.tabIndex = isActive ? 0 : -1');
    expect(html).toContain('.library-volume:not(.is-active)');
    expect(html).toContain('.library-stage-heading { flex-direction: column;');
  });

  it("uses the production confirmation callback and supports resend and password recovery", async () => {
    const [auth, server] = await Promise.all([
      readFile(new URL("../public/account-auth.js", import.meta.url), "utf8"),
      readFile(new URL("../src/server.ts", import.meta.url), "utf8"),
    ]);
    const callback = await readFile(new URL("../public/auth-callback.html", import.meta.url), "utf8");
    expect(auth).toContain("redirect_to=");
    expect(auth).toContain("https://reson8-audit-engine.onrender.com");
    expect(auth).toContain('redirectToCallback("resend")');
    expect(auth).toContain('redirectToCallback("recover")');
    expect(auth).toContain("auth-callback");
    const intake = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
    expect(intake).toContain('id="accountResend"');
    expect(intake).toContain('id="accountRecovery"');
    expect(intake).toContain('/styles.css?v=20261213-2');
    expect(auth).toContain('accountFetch("/v1/account/claim"');
    expect(auth).toContain('redirectToCallback("resend")');
    expect(auth).toContain('redirectToCallback("recover")');
    expect(callback).toContain("/account-auth.js");
    expect(server).toContain('app.get("/auth/callback"');
  });

  it("keeps the Audit History heading directly below the compact mobile navigation", async () => {
    const effects = await readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8");
    expect(effects).toContain(".library-page .app-shell {\n    grid-template-rows: max-content auto;\n    align-content: start;\n    min-height: 0;\n  }");
    expect(effects).toContain(".library-page .rail {\n    height: auto;\n    min-height: 0;\n  }");
  });
});
