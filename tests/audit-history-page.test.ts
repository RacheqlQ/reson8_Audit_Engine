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
    expect(historyPage).toContain('id="libraryScene"');
    expect(historyPage).toContain('id="auditDetail"');
    expect(historyPage).toContain('href="/"');
    expect(historyPage).toContain('href="/audit-history"');
    expect(historyPage).toContain('src="/audit-history.js');
    expect(historyScript).toContain('"reson8.audit-history.v1"');
    expect(historyScript).not.toContain("reportAccessToken");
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
});


describe("Audit History market observation import", () => {
  it("offers an accessible CSV/JSON import surface without persisting the private key or source file", async () => {
    const [history, script, server] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../src/server.ts", import.meta.url), "utf8"),
    ]);
    expect(history).toContain('<details class="detail-market-import">');
    expect(history).not.toContain('<details class="detail-market-import" open');
    expect(history).toContain('<summary id="marketImportHeading">');
    expect(history).toContain('id="marketTelemetryFile"');
    expect(history).toContain('id="marketTelemetryFormat"');
    expect(history).toContain('id="marketTelemetrySource"');
    expect(history).toContain('id="marketTelemetryContent"');
    expect(history).toContain('id="importMarketObservations"');
    expect(history).toContain('aria-live="polite"');
    expect(script).toContain('/market-observations');
    expect(script).toContain('x-reson8-report-token');
    expect(script).toContain('File loaded locally. Nothing is sent until you select Validate and update reports.');
    expect(script).not.toContain('localStorage.setItem("reson8.market-observations');
    expect(server).toContain('"/v1/audits/:jobId/market-observations"');
  });
});
