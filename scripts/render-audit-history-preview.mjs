import { createServer } from "node:http";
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
  const status = index === 2 ? "processing" : index === 9 ? "failed" : index === 10 ? "queued" : "completed";
  const historyEvents = [
    { at: date.toISOString(), status: "queued", stage: "Secure intake", progressPercent: 0 },
    { at: new Date(date.getTime() + 90_000).toISOString(), status: "processing", stage: "Sonic measurement", progressPercent: 38 },
    ...(status === "queued" ? [] : [{
      at: new Date(date.getTime() + 180_000).toISOString(),
      status,
      stage: status === "completed" ? "Audit finalization" : status === "failed" ? "A&R assessment" : "Reconciliation",
      progressPercent: status === "completed" ? 100 : status === "failed" ? 62 : 48,
    }]),
  ];
  return {
    jobId: "preview-audit-" + String(index + 1).padStart(2, "0"),
    displayName: [
      "Phillo", "Night Drive", "No Pressure", "Essence", "After Hours", "Blue Room",
      "Palmwine", "New Season", "Hold On", "Sunrise", "Deep Water", "Homecoming"
    ][index],
    artistName: ["Stunixx", "Ayo Vale", "Mira K", "Tems", "Jae North", "Nia Sol"][index % 6],
    submittedAt: date.toISOString(),
    status,
    historyEvents,
    sourceType: index % 3 === 0 ? "audio" : "dsp_link"
  };
});
const seed = `<script>localStorage.setItem("reson8.audit-history.v1", ${JSON.stringify(JSON.stringify(sampleEntries))});</script>`;
const originalHtml = await readFile(path.join(publicDir, "audit-history.html"), "utf8");
const loginHtml = await readFile(path.join(publicDir, "login.html"), "utf8");
if (!originalHtml.includes('<script src="/audit-history.js')) {
  throw new Error("Audit History page no longer exposes its expected script entrypoint.");
}
const previewHtml = originalHtml.replace('<script src="/audit-history.js', seed + '\n<script src="/audit-history.js');
const selectedPreviewHtml = previewHtml.replace("</body>", '<script>window.addEventListener("load",()=>{document.querySelector(".library-volume")?.click();document.querySelector("#libraryScene")?.style.setProperty("display","none","important");window.scrollTo({top:0,behavior:"auto"});});</script>\n</body>');
const selectedUrlPath = "/audit-history-preview-selected.html";
const loginSignupPath = "/login-preview-create-account.html";
const loginSignupHtml = loginHtml.replace("</body>", '<script>window.addEventListener("load",()=>document.querySelector(\'[data-account-mode="signup"]\')?.click());</script>\n</body>');

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml"
};
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url || "/", "http://localhost").pathname;
    if (pathname === "/audit-history-preview.html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(previewHtml);
      return;
    }
    if (pathname === loginSignupPath) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(loginSignupHtml);
      return;
    }
    if (pathname === selectedUrlPath) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(selectedPreviewHtml);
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

async function capture(name, width, height, selected = false, pagePath = null) {
  const output = path.join(outputDir, name + ".png");
  const targetUrl = selected
    ? "http://127.0.0.1:" + address.port + selectedUrlPath
    : pagePath
      ? "http://127.0.0.1:" + address.port + pagePath
      : url;
  await new Promise((resolve, reject) => {
    const child = spawn(browser, [
      "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
      "--hide-scrollbars", "--force-device-scale-factor=1",
      "--window-size=" + width + "," + height,
      "--virtual-time-budget=2500",
      "--screenshot=" + output,
      targetUrl
    ], { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error("Headless browser exited with code " + code)));
  });
  console.log("Captured " + name + " at " + width + "x" + height + ": " + output);
}
try {
  await capture("desktop-1280", 1280, 1250);
  await capture("desktop-login-1440", 1440, 1000, false, "/login.html");
  await capture("tablet-768", 768, 1024);
  await capture("mobile-360", 360, 844);
  await capture("desktop-selected-1280", 1280, 1600, true);
  await capture("mobile-selected-360", 360, 844, true);
  await capture("mobile-login-320", 320, 640, false, "/login.html");
  await capture("mobile-login-360", 360, 800, false, "/login.html");
  await capture("mobile-login-390", 390, 844, false, "/login.html");
  await capture("mobile-signup-390", 390, 844, false, loginSignupPath);
  await capture("mobile-login-430", 430, 932, false, "/login.html");
  await capture("tablet-login-768", 768, 1024, false, "/login.html");
} finally {
  await new Promise((resolve) => server.close(resolve));
}
