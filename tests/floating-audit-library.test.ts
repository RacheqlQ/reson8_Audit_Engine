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
    const css = await readFile(new URL("../public/audit-history-orbit.css", import.meta.url), "utf8");
    expect(script).toContain('button.type = "button"');
    expect(script).toContain('aria-expanded');
    expect(script).toContain('data-book-id');
    expect(script).toContain('loadAuditReport("sample")');
    expect(script).toContain('"x-reson8-report-token": token');
    expect(script).toContain('cache: "no-store"');
    expect(script).toContain("URL.revokeObjectURL");
    expect(css).toContain(".library-volume");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(css).toContain("Keep the opened record fully legible throughout its entrance");
    expect(css).toContain(".audit-detail .detail-meta-item strong { color:#f7f4e9;");
    expect(css).not.toContain("from { opacity:0; transform:translateY(14px)");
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

  it("shows a browser-observed activity timeline inside the opened audit record", async () => {
    const [html, app, history, intake] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
    ]);
    expect(html).toContain('id="detailTimeline"');
    expect(html).toContain('id="detailTimelineNote"');
    expect(html).toContain("ACTIVITY HISTORY");
    expect(app).toContain("historyAt");
    expect(app).toContain("historyStage");
    expect(app).toContain("progressPercent");
    expect(history).toContain("MAX_HISTORY_EVENTS");
    expect(history).toContain("latestEvent.status === nextStatus && latestEvent.stage === stage");
    expect(history).toContain("historyEvents");
    expect(history).toContain("renderHistoryTimeline");
    expect(history).toContain('detail.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })');
    expect(history).toContain("historyEvents");
    const preview = await readFile(new URL("../scripts/render-audit-history-preview.mjs", import.meta.url), "utf8");
    expect(preview).toContain("historyEvents");
    expect(preview).toContain("audit-history-preview-selected.html");
    expect(preview).toContain("desktop-selected-1280");
    expect(preview).toContain('document.querySelector("#libraryScene")?.style.setProperty("display","none","important");window.scrollTo({top:0,behavior:"auto"})');
    expect(html).toContain("observed in this browser");
    expect(html).toContain("Older entries may show only submission and current status");
    expect(html).toContain("audit-history.js?v=20261213-library-history-3");
    expect(intake).toContain("app.js?v=20261213-library-history-2");
  });
});


describe("brain-centred audit history", () => {
  it("places historical books in an accessible composition around the central Reson8 brain", async () => {
    const html = await readFile(new URL("../public/audit-history.html", import.meta.url), "utf8");
    expect(html).toContain('id="brainOrbit"');
    expect(html).toContain('aria-label="Floating glass books arranged around the central Reson8 brain"');
    expect(html).toContain('id="historyOverflow"');
    expect(html).toContain('aria-label="Additional audit history"');
    expect(html).toContain("Audit History");
    expect(html.toLowerCase()).toContain("floating glass books");
    expect(html).toContain("audit-history-orbit.css?v=20261213-library-4");
    expect(html).toContain("library-books");
    expect(html).toContain("central Reson8 brain");
  });

  it("renders recent records as selectable library books and keeps older records reachable", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(script).toContain('className = "library-volume"');
    expect(script).toContain("volume-spine");
    expect(script).not.toContain("--node-x");
    expect(script).toContain("historyOverflow");
    expect(script).toContain("MAX_ORBIT_NODES");
    expect(script).toContain("detailEvent.trackTitle");
    expect(script).toContain("detailEvent.artistName");
    expect(script).toContain("history-node-list-progress");
    expect(script).not.toContain("reportAccessToken");
    expect(script).not.toMatch(/localStorage\\.(?:setItem|getItem)[^;]*(?:token|privateKey|reportKey)/i);
  });

  it("provides responsive book layouts, reduced-motion support and keyboard focus", async () => {
    const css = await readFile(new URL("../public/audit-history-orbit.css", import.meta.url), "utf8");
    expect(css).toContain(".brain-network");
    expect(css).toMatch(/\.library-atmosphere\s*\{[^}]*height:auto/);
    expect(css).toContain(".library-stage-heading{display:flex;align-items:stretch;flex-direction:column;gap:10px}");
    expect(css).toContain(".history-filter,.history-filter-trigger{width:100%}");
    expect(css).toContain(".library-volume");
    expect(css).toContain("grid-template-areas");
    expect(css).toContain(".volume-spine");
    expect(css).toContain(".history-node-list");
    expect(css).toContain("@media(max-width:600px)");
    expect(css).toContain("@media(max-width:360px)");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(css).toContain(":focus-visible");
  });
});
