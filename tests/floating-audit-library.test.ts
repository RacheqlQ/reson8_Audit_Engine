import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

describe("floating audit library", () => {
  it("provides an accessible library scene, detail drawer, and private report controls", async () => {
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

  it("connects intake events to the shared metadata-only history store", async () => {
    const [html, app, history] = await Promise.all([
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(html).toContain('src="/audit-history.js');
    expect(app).toContain('new CustomEvent("reson8:audit-submitted"');
    expect(app).toContain('new CustomEvent("reson8:audit-status"');
    expect(history).toContain('document.addEventListener("reson8:audit-submitted"');
    expect(history).toContain('document.addEventListener("reson8:audit-status"');
    expect(history).toContain("localStorage.setItem(STORAGE_KEY");
    expect(app).not.toContain("localStorage");
    expect(app).not.toContain("persistAuditHistory");
    expect(history).not.toContain("reportAccessToken");
  });
});
