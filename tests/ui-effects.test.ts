import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  dropdownKeyAction,
  magneticOffset,
  pointerEffectsAllowed,
  shouldStartReveal,
} from "../public/ui-effects.js";

describe("UI effect logic", () => {
  it("bounds magnetic offsets and returns to zero outside the active radius", () => {
    const rect = { left: 0, top: 0, width: 40, height: 20 };
    expect(magneticOffset(20, 10, rect)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(40, 10, rect)).toEqual({ x: 5, y: 0 });
    expect(magneticOffset(100, 10, rect)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(75, 30, rect)).toEqual({ x: 8, y: 5 });
  });

  it("gates pointer effects on fine hover and reduced motion", () => {
    expect(pointerEffectsAllowed({ hover: true, pointer: "fine", reducedMotion: false })).toBe(true);
    expect(pointerEffectsAllowed({ hover: true, pointer: "coarse", reducedMotion: false })).toBe(false);
    expect(pointerEffectsAllowed({ hover: false, pointer: "fine", reducedMotion: false })).toBe(false);
    expect(pointerEffectsAllowed({ hover: true, pointer: "fine", reducedMotion: true })).toBe(false);
  });

  it("leaves reveal content visible above the fold or with reduced motion", () => {
    expect(shouldStartReveal({ isBelowFold: true, reducedMotion: false })).toBe(true);
    expect(shouldStartReveal({ isBelowFold: false, reducedMotion: false })).toBe(false);
    expect(shouldStartReveal({ isBelowFold: true, reducedMotion: true })).toBe(false);
  });

  it("maps dropdown arrow, Home, End, Escape and Tab keys without changing tab order", () => {
    expect(dropdownKeyAction("ArrowDown", 0, 3)).toEqual({ type: "focus", index: 1 });
    expect(dropdownKeyAction("ArrowUp", 0, 3)).toEqual({ type: "focus", index: 2 });
    expect(dropdownKeyAction("Home", 2, 3)).toEqual({ type: "focus", index: 0 });
    expect(dropdownKeyAction("End", 0, 3)).toEqual({ type: "focus", index: 2 });
    expect(dropdownKeyAction("Escape", 1, 3)).toEqual({ type: "close-focus-trigger" });
    expect(dropdownKeyAction("Tab", 1, 3)).toEqual({ type: "close" });
    expect(dropdownKeyAction("ArrowDown", -1, 0)).toBeNull();
  });
});

describe("UI effect delivery", () => {
  it("keeps focus, reduced-motion, history, and private-key rules in the page source", async () => {
    const [html, historyPage, css, effects, appScript, history, server] = await Promise.all([
      readFile(new URL("../public/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.html", import.meta.url), "utf8"),
      readFile(new URL("../public/ui-effects.css", import.meta.url), "utf8"),
      readFile(new URL("../public/ui-effects.js", import.meta.url), "utf8"),
      readFile(new URL("../public/app.js", import.meta.url), "utf8"),
      readFile(new URL("../public/audit-history.js", import.meta.url), "utf8"),
      readFile(new URL("../src/server.ts", import.meta.url), "utf8"),
    ]);

    expect(html).toContain('href="/audit-history"');
    expect(html).not.toContain('id="auditHistoryList"');
    expect(historyPage).toContain('id="libraryBooks"');
    expect(historyPage).toContain('id="auditHistoryEmpty"');
    expect(historyPage).toContain('id="historyOverflow"');
    expect(historyPage).toMatch(/aria-expanded="false" aria-controls="historyFilterMenu"/);
    expect(historyPage).toContain('role="menu"');
    expect(css).toContain(":focus-visible");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("scroll-behavior: auto !important");
    expect(css).toContain(".js [data-reveal].reveal-pending");
    expect(effects).toContain('root.classList.add("js")');
    expect(effects).toContain('new win.IntersectionObserver');
    expect(appScript).toContain('"reson8:audit-submitted"');
    expect(appScript).toContain('"reson8:audit-status"');
    expect(appScript.indexOf("const submittedAt=new Date().toISOString()")).toBeLessThan(appScript.indexOf("currentAuditPayload={jobId:payload.jobId,status:\"queued\""));
    expect(history).toContain('document.addEventListener("reson8:audit-submitted"');
    expect(history).toContain('document.addEventListener("reson8:audit-status"');
    expect(appScript).not.toContain("localStorage");
    expect(appScript).not.toContain("sessionStorage");
    expect(history).toContain('const STORAGE_KEY = "reson8.audit-history.v1"');
    expect(history).toContain("localStorage.setItem(STORAGE_KEY");
    expect(history).toContain("persistAuditHistoryEntry({");
    expect(history).toContain("record.status = nextStatus");
    expect(history).not.toContain("reportAccessToken");
    expect(history).toContain("localStorage.setItem(STORAGE_KEY");
    expect(server).toContain('app.get("/ui-effects.css"');
    expect(server).toContain('app.get("/ui-effects.js"');
    expect(server).toContain('app.get("/audit-history.js"');
    expect(server).toContain('app.get("/audit-history"');
  });
});
