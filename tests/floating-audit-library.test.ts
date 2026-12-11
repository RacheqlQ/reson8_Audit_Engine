import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

describe("floating audit library", () => {
  it("provides an accessible interactive library scene, detail drawer, and private report controls", async () => {
    const html = await readFile(new URL("../public/audit-history.html", import.meta.url), "utf8");
    expect(html).toContain('id="libraryScene"');
    expect(html).toContain('id="libraryBooks"');
    expect(html).toContain('id="auditDetail"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('id="auditPrivateKey"');
    expect(html).toContain('id="loadSampleReport"');
    expect(html).toContain('id="loadFullReport"');
    expect(html).toContain('id="detailReportViewer"');
  });

  it("renders keyboard-operable books and supports reduced motion", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    const css = await readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8");
    expect(script).toContain('button.type = "button"');
    expect(script).toContain('aria-expanded');
    expect(script).toContain('data-book-id');
    expect(script).toContain('loadAuditReport("sample")');
    expect(script).toContain('"x-reson8-report-token": token');
    expect(script).toContain('cache: "no-store"');
    expect(script).toContain("URL.revokeObjectURL");
    expect(css).toContain(".library-book");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("persists intake metadata for the library and updates status without saving credentials", async () => {
    const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
    expect(app).toContain('const key="reson8.audit-history.v1"');
    expect(app).toContain("persistAuditHistory(historyEntry)");
    expect(app).toContain("persistAuditHistory(historyStatus)");
    expect(app).toContain(".slice(0,40)");
    const persistence = app.slice(app.indexOf("function persistAuditHistory"), app.indexOf("function applyAuditPayload"));
    expect(persistence).not.toMatch(/reportAccessToken|x-reson8-report-token/);
  });

  it("never persists report access keys in the library page", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(script).not.toMatch(/reportAccessToken|localStorage\.setItem\\([^)]*(?:privateKey|token)/i);
  });
});
