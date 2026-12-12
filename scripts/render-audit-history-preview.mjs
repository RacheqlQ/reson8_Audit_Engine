import { createServer } from "node:http";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const outputDir = path.join(root, "artifacts", "audit-history");
await mkdir(outputDir, { recursive: true });

const browser = process.env.CHROME_BIN ||
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync) ||
  "google-chrome";
const sampleEntries = Array.from({ length: 12 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 11, 12 - index * 3, 12));
  return {
    jobId: "preview-audit-" + String(index + 1).padStart(2, "0"),
    displayName: [
      "Phillo", "Night Drive", "No Pressure", "Essence", "After Hours", "Blue Room",
      "Palmwine", "New Season", "Hold On", "Sunrise", "Deep Water", "Homecoming"
    ][index],
    artistName: ["Stunixx", "Ayo Vale", "Mira K", "Tems", "Jae North", "Nia Sol"][index % 6],
    submittedAt: date.toISOString(),
    status: index === 2 ? "processing" : index === 9 ? "failed" : index === 10 ? "queued" : "completed",
    sourceType: index % 3 === 0 ? "audio" : "dsp_link"
  };
});
const seed = `<script>localStorage.setItem("reson8.audit-history.v1", ${JSON.stringify(JSON.stringify(sampleEntries))});</script>`;
const originalHtml = await readFile(path.join(publicDir, "audit-history.html"), "utf8");
if (!originalHtml.includes('<script src="/audit-history.js')) {
  throw new Error("Audit History page no longer exposes its expected script entrypoint.");
}
const previewHtml = originalHtml.replace('<script src="/audit-history.js', seed + '\n<script src="/audit-history.js');

const previewToken = "a".repeat(64);
const previewPdf = await PDFDocument.create();
const previewPage = previewPdf.addPage([595.28, 841.89]);
const previewFont = await previewPdf.embedFont(StandardFonts.Helvetica);
previewPage.drawText("Reson8 Audit History browser verification fixture", { x: 48, y: 780, size: 12, font: previewFont });
const previewPdfBytes = await previewPdf.save();
const reportRetrievals = [];

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml"
};
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url || "/", "http://localhost").pathname;
    const reportMatch = pathname.match(/^\/v1\/audits\/(preview-audit-01)\/reports\/(sample|full)$/);
    if (reportMatch && request.method === "GET") {
      const suppliedToken = request.headers["x-reson8-report-token"];
      if (suppliedToken !== previewToken) {
        response.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ message: "Audit report not found." }));
        return;
      }
      reportRetrievals.push({ jobId: reportMatch[1], tier: reportMatch[2], token: suppliedToken });
      response.writeHead(200, { "content-type": "application/pdf", "cache-control": "no-store" });
      response.end(Buffer.from(previewPdfBytes));
      return;
    }
    if (pathname === "/audit-history-preview.html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(previewHtml);
      return;
    }
    const relative = pathname.replace(/^\/+/, "");
    const filePath = path.resolve(publicDir, relative);
    if (!filePath.startsWith(publicDir + path.sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(filePath);
    response.writeHead(200, { "content-type": mime[path.extname(filePath)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
if (!address || typeof address === "string") throw new Error("Preview server did not bind a TCP port.");
const url = "http://127.0.0.1:" + address.port + "/audit-history-preview.html";

async function capture(name, width, height) {
  const output = path.join(outputDir, name + ".png");
  await new Promise((resolve, reject) => {
    const child = spawn(browser, [
      "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
      "--hide-scrollbars", "--force-device-scale-factor=1",
      "--window-size=" + width + "," + height,
      "--virtual-time-budget=2500",
      "--screenshot=" + output,
      url
    ], { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error("Headless browser exited with code " + code)));
  });
  console.log("Captured " + name + " at " + width + "x" + height + ": " + output);
}
async function runBrowserInteractionChecks() {
  if (typeof WebSocket !== "function") throw new Error("Node WebSocket support is required for the browser interaction checks.");
  const profileDir = path.join(outputDir, "chrome-profile");
  const child = spawn(browser, [
    "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
    "--remote-debugging-port=0", "--remote-allow-origins=*", "--user-data-dir=" + profileDir,
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  let wsUrl = "";
  try {
    wsUrl = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Timed out waiting for Chrome DevTools.")), 15000);
      child.stderr.on("data", chunk => {
        stderr += String(chunk);
        const match = stderr.match(/DevTools listening on (ws:\\/\\/[^\\s]+)/);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      });
      child.once("error", error => { clearTimeout(timeout); reject(error); });
      child.once("exit", code => { clearTimeout(timeout); reject(new Error("Chrome exited before DevTools was ready: " + code)); });
    });
    const socket = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    let nextId = 1;
    const pending = new Map();
    socket.addEventListener("message", event => {
      const message = JSON.parse(String(event.data));
      if (!message.id) return;
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result ?? {});
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    const target = await send("Target.createTarget", { url: "about:blank" });
    const attached = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
    const sessionId = attached.sessionId;
    await send("Page.enable", {}, sessionId);
    await send("Runtime.enable", {}, sessionId);
    await send("Page.navigate", { url }, sessionId);
    const evaluate = async expression => {
      const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
      if (response.exceptionDetails) throw new Error(response.exceptionDetails.text || "Browser evaluation failed.");
      return response.result?.value;
    };
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      ready = await evaluate("document.readyState === 'complete' && !!document.querySelectorAll('.history-node')[0]");
      if (ready) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!ready) throw new Error("Audit History did not finish loading in headless Chrome.");

    await evaluate("document.querySelectorAll('.history-node')[0].click()");
    await new Promise(resolve => setTimeout(resolve, 100));
    const initial = await evaluate("({collapsed:!document.querySelector('.detail-market-import').open, focusable:document.querySelector('.detail-market-import > summary').tabIndex >= 0, visible:!document.querySelector('#auditDetail').hidden})");
    if (!initial.collapsed || !initial.focusable || !initial.visible) throw new Error("Market telemetry disclosure must be collapsed by default, visible and keyboard focusable.");

    await evaluate("document.querySelector('.detail-market-import > summary').focus()");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }, sessionId);
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }, sessionId);
    const enterOpened = await evaluate("document.querySelector('.detail-market-import').open");
    if (!enterOpened) throw new Error("Enter did not expand the native telemetry disclosure.");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 }, sessionId);
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 }, sessionId);
    const spaceClosed = await evaluate("!document.querySelector('.detail-market-import').open");
    if (!spaceClosed) throw new Error("Space did not collapse the native telemetry disclosure.");

    await evaluate("document.querySelector('#auditPrivateKey').value = " + JSON.stringify(previewToken));
    await evaluate("document.querySelector('#loadSampleReport').click()");
    let reportLoaded = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      reportLoaded = await evaluate("document.querySelector('#detailReportMessage').textContent.includes('Sample report loaded')");
      if (reportLoaded) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!reportLoaded) throw new Error("Audit History did not retrieve the private-key-protected Sample PDF.");
    if (reportRetrievals.length !== 1 || reportRetrievals[0].token !== previewToken) {
      throw new Error("Private-key report retrieval did not send the audit key only with the report request.");
    }
    const storageCheck = await evaluate("JSON.stringify(localStorage).includes(" + JSON.stringify(previewToken) + ")");
    if (storageCheck) throw new Error("Audit History persisted the private report key in browser storage.");

    for (const width of [360, 768, 1280]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: width === 360 ? 1000 : 900, deviceScaleFactor: 1, mobile: width === 360 }, sessionId);
      const layout = await evaluate("(()=>{const s=document.querySelector('.detail-market-import > summary').getBoundingClientRect();const d=document.querySelector('#auditDetail').getBoundingClientRect();return {viewport:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,summaryLeft:s.left,summaryRight:s.right,detailLeft:d.left,detailRight:d.right};})()");
      if (layout.document > width + 1 || layout.body > width + 1 || layout.summaryLeft < -1 || layout.summaryRight > width + 1 || layout.detailLeft < -1 || layout.detailRight > width + 1) {
        throw new Error("Audit History horizontal overflow or clipped disclosure at " + width + "px: " + JSON.stringify(layout));
      }
      const disclosureTextLayout = await evaluate("(()=>{const summary=document.querySelector('.detail-market-import > summary');const range=document.createRange();range.selectNodeContents(summary.firstChild);const textRects=[...range.getClientRects()];const hint=summary.querySelector('.market-import-toggle-hint').getBoundingClientRect();const overlap=textRects.some(r=>r.left<hint.right&&r.right>hint.left&&r.top<hint.bottom&&r.bottom>hint.top);return {overlap,textRects:textRects.map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom})),hint:{left:hint.left,right:hint.right,top:hint.top,bottom:hint.bottom}};})()");
      if (disclosureTextLayout.overlap) {
        throw new Error("Telemetry disclosure title and optional hint overlap at " + width + "px: " + JSON.stringify(disclosureTextLayout));
      }
      const screenshot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
      await writeFile(path.join(outputDir, "audit-history-detail-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
    }

    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }, sessionId);
    const reducedMotion = await evaluate("({matches:matchMedia('(prefers-reduced-motion: reduce)').matches,animation:getComputedStyle(document.querySelector('.library-brain')).animationName,transition:getComputedStyle(document.querySelector('.history-node')).transitionDuration})");
    if (!reducedMotion.matches || reducedMotion.animation !== "none" || reducedMotion.transition !== "0s") {
      throw new Error("Reduced-motion preferences are not fully respected: " + JSON.stringify(reducedMotion));
    }
    await evaluate("document.querySelector('#closeAuditDetail').click()");
    const closed = await evaluate("document.querySelector('#auditPrivateKey').value === '' && document.querySelector('#auditDetail').hidden");
    if (!closed) throw new Error("Closing an audit must clear the private key and hide the detail panel.");
    console.log("Audit History browser checks passed: disclosure keyboard support, private-key PDF retrieval, no key persistence, 360/768/1280 px layout and reduced motion.");
    socket.close();
  } finally {
    child.kill("SIGTERM");
  }
}
try {
  await capture("desktop-1280", 1280, 1250);
  await capture("tablet-768", 768, 1250);
  await capture("mobile-360", 360, 1600);
  await runBrowserInteractionChecks();
} finally {
  await new Promise((resolve) => server.close(resolve));
}
