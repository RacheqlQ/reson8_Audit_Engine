import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

describe("brain-centred audit history", () => {
  it("places the glowing Reson8 brain at the centre of a connected audit orbit", async () => {
    const html = await readFile(new URL("../public/audit-history.html", import.meta.url), "utf8");
    expect(html).toContain('id="libraryScene"');
    expect(html).toContain('id="brainCore"');
    expect(html).toContain('id="auditOrbit"');
    expect(html).toContain('id="libraryBooks"');
    expect(html.match(/id="libraryBooks"/g)).toHaveLength(1);
    expect(html).toContain('id="orbitPrevious"');
    expect(html).toContain('id="orbitNext"');
    expect(html).toContain('id="auditDetail"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('id="auditPrivateKey"');
    expect(html).toContain('id="loadSampleReport"');
    expect(html).toContain('id="loadFullReport"');
    expect(html).toContain('id="detailReportViewer"');
    expect(html).not.toContain("floating book");
    expect(html).not.toContain("VOLUME DETAILS");
  });

  it("renders keyboard-operable audit nodes and preserves private report retrieval", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    const css = await readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8");
    expect(script).toContain('button.type = "button"');
    expect(script).toContain('data-audit-node');
    expect(script).toContain('aria-expanded');
    expect(script).toContain('loadAuditReport("sample")');
    expect(script).toContain('"x-reson8-report-token": token');
    expect(script).toContain('cache: "no-store"');
    expect(script).toContain("URL.revokeObjectURL");
    expect(script).toContain("ORBIT_PAGE_SIZE");
    expect(script).toContain('button.classList.add("audit-node-recent")');
    expect(css).toContain(".audit-node-recent");
    expect(script).toContain("entry.trackTitle");
    expect(script).toContain("artistName: String");
    expect(script).toContain("orbitPrevious");
    expect(script).toContain("orbitNext");
    expect(css).toContain(".audit-node");
    expect(css).toContain(".library-brain");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@media (max-width:520px)");
    const reducedMotion = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reducedMotion).not.toContain("transform: none !important");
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
    expect(app).toContain("trackTitle:payload.trackTitle||payload.title||identity.title");
    expect(app).toContain("artistName:payload.artistName||payload.artist||identity.artist");
    expect(history).toContain('document.addEventListener("reson8:audit-submitted"');
    expect(history).toContain('document.addEventListener("reson8:audit-status"');
    expect(history).toContain("localStorage.setItem(STORAGE_KEY");
    expect(app).not.toContain("localStorage");
    expect(app).not.toContain("persistAuditHistory");
    expect(history).not.toContain("reportAccessToken");
  });
});
