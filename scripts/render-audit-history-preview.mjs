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
try {
  await capture("desktop-1280", 1280, 1250);
  await capture("tablet-768", 768, 1250);
  await capture("mobile-360", 360, 1250);
} finally {
  await new Promise((resolve) => server.close(resolve));
}
