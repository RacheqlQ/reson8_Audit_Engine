import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

describe("floating audit library", () => {
  it("provides an accessible interactive library scene and detail drawer", async () => {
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

  it("renders each local audit as a keyboard-operable book and supports reduced motion", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    const css = await readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8");
    expect(script).toContain('button.type = "button"');
    expect(script).toContain('aria-expanded');
    expect(script).toContain('data-book-id');
    expect(script).toContain('loadAuditReport("sample")');
    expect(script).toContain('"x-reson8-report-token": token');
    expect(script).toContain("URL.revokeObjectURL");
    expect(css).toContain(".library-book");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("never persists report access tokens in browser history", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(script).not.toMatch(/reportAccessToken|x-reson8-report-token|localStorage\.setItem\([^)]*token/i);
  });
});
