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


  it("keeps intake, audit history and standalone sign-in fully usable on mobile browsers", async () => {
    const [intakeCss, historyPage, loginPage, intakePage] = await Promise.all([
      readFile(new URL("../public/styles.css", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/login.html", import.meta.url), "utf8"),
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
    ]);

    expect(intakeCss).toContain("Mobile parity: retain the desktop intake hierarchy");
    expect(intakeCss).toContain("@media (max-width: 620px)");
    expect(intakeCss).toContain(".listening-review-form input");
    expect(intakeCss).toContain(".access-key-display code");
    expect(intakePage).toContain('id="submitAudit"');
    expect(intakePage).toContain('id="evidenceChain"');
    expect(intakePage).toContain('id="saveListeningReview"');

    expect(historyPage).toContain("Mobile parity: preserve the complete desktop history experience");
    expect(historyPage).toContain('id="libraryBooks"');
    expect(historyPage).toContain('id="auditReportOverlay"');
    expect(historyPage).toContain('id="auditReportFrame"');
    expect(historyPage).toContain("prefers-reduced-motion");

    expect(loginPage).toContain("Small-screen sign-in parity");
    for (const id of ["accountForm", "accountForgotPassword", "accountResend", "accountSignedIn", "claimAuditForm"]) {
      expect(loginPage).toContain(`id="${id}"`);
    }
    expect(loginPage).toContain("@media(max-width:600px)");
    expect(loginPage).toContain("min-height:46px");
  });

});
