import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

describe("orbital audit history", () => {
  it("provides an accessible record scene and private report overlay", async () => {
    const html = await readFile(new URL("../public/audit-history.html", import.meta.url), "utf8");
    expect(html).toContain('id="audit-library-stage"');
    expect(html).toContain('id="brainOrbit"');
    expect(html).toContain('id="orbitalStage"');
    expect(html).toContain('id="libraryBooks"');
    expect(html).toContain('id="auditReportOverlay"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('id="auditReportClose"');
    expect(html).toContain('id="historyOverflow"');
    expect(html).toContain("Select an actual audit record to view its status.");
    expect(html).not.toContain("-9.4 LUFS");
    expect(html).not.toContain("93 BPM · Gm");
    expect(html).toContain('aria-label="Policies"');
  });

  it("renders keyboard-operable cards and honors reduced motion", async () => {
    const [script, html] = await Promise.all([
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
    ]);
    expect(script).toContain('btn.type = "button"');
    expect(script).toContain('row.type = "button"');
    expect(script).toContain('aria-expanded');
    expect(script).toContain("btn.dataset.bookId = record.id");
    expect(script).toContain("row.dataset.bookId = record.id");
    expect(script).toContain('e.key === "ArrowLeft"');
    expect(script).toContain('e.key === "ArrowRight"');
    expect(script).toContain('window.matchMedia?.("(prefers-reduced-motion: reduce)")');
    expect(html).toContain("@media (prefers-reduced-motion: reduce)");
    expect(html).toContain(":focus-visible");
  });

  it("connects intake events to a metadata-only browser-local history store", async () => {
    const [app, history] = await Promise.all([
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(app).toContain('new CustomEvent("reson8:audit-submitted"');
    expect(app).toContain('new CustomEvent("reson8:audit-status"');
    expect(history).toContain('document.addEventListener("reson8:audit-submitted"');
    expect(history).toContain('document.addEventListener("reson8:audit-status"');
    expect(history).toContain('const STORAGE_KEY = "reson8.audit-history.v1"');
    expect(history).toContain("localStorage.setItem(STORAGE_KEY");
    expect(history).toContain("const AUDIT_RECORDS = [];");
    expect(app).not.toContain("localStorage");
    expect(app).not.toContain("sessionStorage");
    expect(history).not.toContain("reportAccessToken");
    expect(history).not.toMatch(/localStorage\.(?:setItem|getItem)[^;]*(?:token|privateKey|reportKey)/i);
  });

  it("does not fabricate report measurements in the history overlay", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(script).toContain("No fabricated metric values");
    expect(script).toContain('els.metricLufs.textContent = "In report"');
    expect(script).toContain('els.metricPeak.textContent = "In report"');
    expect(script).toContain('els.metricTempo.textContent = "In report"');
    expect(script).toContain("No reliable result is asserted");
  });

  it("serves the animated cosmic scene through the production API", async () => {
    const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
    expect(server).toContain('app.get("/brain-scene.js"');
    expect(server).toContain('servePublicFile("brain-scene.js")');
  });

  it("opens the issued PDF in the report viewer instead of a status-only placeholder", async () => {
    const [html, script] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(html).toContain('id="auditReportFrame"');
    expect(html).toContain('id="reportAccessKey"');
    expect(script).toContain("reports/");
    expect(script).toContain("URL.createObjectURL");
    expect(script).toContain("x-reson8-report-token");
  });

  it("lets a signed-in user claim a legacy browser audit with its private key", async () => {
    const [html, script] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(html).toContain('id="claimAuditButton"');
    expect(script).toContain('fetch("/v1/account/claim"');
    expect(script).toContain("JSON.stringify({ jobId: record.id, accessKey })");
    expect(script).toContain("const refreshed = findRecord(record.id)");
    expect(script).toContain("await syncAccountHistory({ throwOnError: true })");
  });

  it("uses the owner-scoped report route for signed-in records", async () => {
    const script = await readFile(new URL("../public/audit-history.js", import.meta.url), "utf8");
    expect(script).toContain('"/v1/account/audits/" + encodeURIComponent(record.id) + "/reports/" + tier');
    expect(script).toContain('"/v1/audits/" + encodeURIComponent(record.id) + "/reports/" + tier');
  });

  it("loads the account-owned history and auth controls on the history page", async () => {
    const [html, script] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(html).not.toContain('id="historyUnlockForm"');
    expect(html).toContain('id="claimAuditButton"');
    expect(script).toContain('from "./account-auth.js');
    expect(script).toContain("/v1/account/audits");
  });

  it("keeps the atomic core clear and shows a readable mobile card with adjacent records", async () => {
    const [html, script] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
    ]);
    expect(script).toContain("const isMobile = stageWidth <= 820;");
    expect(script).toContain("book.hidden = !(isActive || isPrevious || isNext);");
    expect(script).toContain("const sideOffset = stageWidth * 0.25;");
    expect(script).toContain("const mobileIndex = mod(Math.round(-targetAngle / step), count);");
    expect(html).toContain(".orbital-stage,");
    expect(script).toContain('els.stage?.classList.toggle("is-mobile-orbit", isMobile);');
    expect(html).toContain(".orbital-stage,\n      .orbital-stage.is-mobile-orbit { width: 100%; height: 560px; min-height: 560px; overflow: hidden; touch-action: pan-y;");
    expect(html).toContain(".library-atmosphere { top: 12%;");
    expect(html).toContain("#coreCanvas { width: 180px;");
    expect(html).toContain(".library-volume { width: min(290px, calc(100vw - 44px));");
  });

  it("uses a central brain scene and keeps older audit records reachable", async () => {
    const [html, script, scene] = await Promise.all([
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../public/brain-scene.js", import.meta.url), "utf8"),
    ]);
    expect(html).toContain('id="brainOrbit"');
    expect(html).toContain('id="coreCanvas"');
    expect(html).toContain('src="/brain-scene.js');
    expect(html).toContain("central Reson8 3D Intelligence Core");
    expect(script).toContain('className = "library-volume"');
    expect(script).toContain("volume-spine");
    expect(script).toContain("historyOverflow");
    expect(script).toContain("ORBIT_COUNT");
    expect(script).toContain("visible.slice(ORBIT_COUNT)");
    expect(script).toContain("escapeHtml");
    expect(script).not.toContain("reportAccessToken");
    expect(html).toContain('id="cosmicCanvas"');
    expect(scene).toContain("Deep field twinkling stars");
    expect(scene).toContain("Falling asteroids & comets");
    expect(scene.length).toBeGreaterThan(1000);
  });
});
