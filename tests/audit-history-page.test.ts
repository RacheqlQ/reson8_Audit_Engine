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

  it("serves the connected-record library as a standalone history page", async () => {
    const [historyPage, historyScript, server, records] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../src/server.ts", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-records.js", import.meta.url), "utf8"),
    ]);

    expect(historyPage).toContain("<title>Connected Audit Records");
    expect(historyPage).toContain('id="audit-library-stage"');
    expect(historyPage).toContain('id="libraryBooks"');
    expect(historyPage).toContain('id="auditReportOverlay"');
    expect(historyPage).toContain('href="/"');
    expect(historyPage).toContain('src="/audit-history.js');
    expect(historyScript).toContain('"reson8.audit-history.v1"');
    expect(historyScript).not.toContain("reportAccessToken");
    expect(records).toContain("a9ad2ecc-02ea-40db-90cc-e943535c956e");
    expect(server).toContain('app.get("/audit-history"');
    expect(server).toContain('servePublicFile("audit-history.html")');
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
    expect(history).toContain('aria-label="Policies"');
    expect(historyScript).toContain('"reson8.audit-history.v1"');
    expect(policies[2]).toContain("operator verification");
    expect(policies[3]).toContain("A fixed deletion deadline has not yet been established");
  });
});
