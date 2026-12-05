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

    expect(historyPage).toContain('id="auditHistoryList"');
    expect(historyPage).toContain('href="/"');
    expect(historyPage).toContain('href="/audit-history"');
    expect(historyPage).toContain('src="/audit-history.js');
    expect(historyScript).toContain('"reson8.audit-history.v1"');
    expect(historyScript).not.toContain("reportAccessToken");
    expect(server).toContain('app.get("/audit-history"');
  });
});
