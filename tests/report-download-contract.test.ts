import { afterEach, describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";
const ACCESS_TOKEN = "a".repeat(64);
const OPERATOR_KEY = "operator-secret-value-with-more-than-32-bytes";
const originalKey = process.env.RESON8_OPERATOR_KEY;
const originalPaymentsEnabled = process.env.PAYMENTS_ENABLED;
afterEach(() => {
  if (originalKey === undefined) delete process.env.RESON8_OPERATOR_KEY; else process.env.RESON8_OPERATOR_KEY = originalKey;
  if (originalPaymentsEnabled === undefined) delete process.env.PAYMENTS_ENABLED; else process.env.PAYMENTS_ENABLED = originalPaymentsEnabled;
});
const store = () => ({
  createJobDependencies: () => { throw new Error("not used"); },
  getAuditStatus: async () => ({ jobId: "job-1", status: "completed" as const, currentStepIndex: 5, full: { available: true, version: 1 } }),
  verifyAuditAccessToken: async (jobId: string, token: string) => jobId === "job-1" && token === ACCESS_TOKEN,
  getAuditReport: async () => ({ bytes: new TextEncoder().encode("%PDF-1.4\\n% valid test fixture"), contentType: "application/pdf", filename: "report.pdf" }),
});
describe("report download contract", () => {
  it("serves the report download browser module as JavaScript", async () => {
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/report-download.js" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/javascript");
    expect(response.headers["content-type"]).toContain("charset=utf-8");
    expect(response.body).toContain("export async function readPdfResponse");
    expect(response.body).toContain("export function triggerPdfDownload");
    await app.close();
  });
  it.each([
    ["/audit-polling.js", "export function createAuditPoller"],
    ["/wave-mesh.js", "function renderFrame(time)"],
  ])("serves the %s browser dependency as JavaScript", async (path, exportedSymbol) => {
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: path });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/javascript");
    expect(response.headers["content-type"]).toContain("charset=utf-8");
    expect(response.body).toContain(exportedSymbol);
    await app.close();
  });
  it("serves the Mastersource Venus–Earth 8:13 design while preserving the existing upload intake", async () => {
    const app = buildServer(store() as any);
    const page = await app.inject({ method: "GET", url: "/" });
    const animation = await app.inject({ method: "GET", url: "/wave-mesh.js" });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('id="dropzone"');
    expect(page.body).toContain('id="audioFile"');
    expect(page.body).toContain('id="wave-canvas"');
    expect(page.body).toContain('/app.js?');
    expect(page.body).toContain('/wave-mesh.js?');
    expect(animation.statusCode).toBe(200);
    expect(animation.body).toContain("const PHI = (1 + Math.sqrt(5)) / 2");
    expect(animation.body).toContain("const TOTAL_ORBITS = 5.0");
    expect(animation.body).toContain("prefers-reduced-motion");
    expect(animation.body).toContain("fileInput.click()");
    expect(animation.body).toContain("function handleFile(file)");
    expect(animation.body).toContain("filePanel.classList.contains");
    await app.close();
  });
  it("keeps technical fingerprinting and planetary status copy off the sign-in page", async () => {
    const app = buildServer(store() as any);
    const login = await app.inject({ method: "GET", url: "/login" });
    expect(login.statusCode).toBe(200);
    expect(login.body).not.toContain("ENCRYPTED TLS SESSION");
    expect(login.body).not.toContain("SHA-256 MASTER FINGERPRINTING READY");
    expect(login.body).not.toContain("13:8");
    expect(login.body).not.toContain("VENUS–EARTH HARMONIC LOCK");
    expect(login.body).not.toContain("SONIC DNA WAVE");
    expect(login.body).not.toContain("ACTIVE</strong>");
    expect(login.body).not.toContain("RETURN TO PUBLIC INTAKE");
    expect(login.body).not.toContain("class=\"observatory-hud\"");
    await app.close();
  });
  it("uses the exact intake 3D wave-mesh animation on the sign-in observatory", async () => {
    const app = buildServer(store() as any);
    const intake = await app.inject({ method: "GET", url: "/" });
    const login = await app.inject({ method: "GET", url: "/login" });
    const animation = await app.inject({ method: "GET", url: "/wave-mesh.js" });
    expect(intake.body).toContain('id="wave-canvas"');
    expect(login.statusCode).toBe(200);
    expect(login.body).toContain('id="wave-canvas"');
    expect(login.body).toContain('/wave-mesh.js?');
    expect(login.body).not.toContain('id="soundCore"');
    expect(login.body).not.toContain('id="cosmicLoginCanvas"');
    expect(animation.body).toContain("getBoundingClientRect()");
    expect(animation.body).toContain("const TOTAL_ORBITS = 5.0");
    expect(animation.body).toContain("function renderFrame(time)");
    await app.close();
  });
  it("keeps the shared sign-in animation responsive and lifecycle-safe on desktop and mobile browsers", async () => {
    const app = buildServer(store() as any);
    const login = await app.inject({ method: "GET", url: "/login" });
    const animation = await app.inject({ method: "GET", url: "/wave-mesh.js" });
    expect(login.body).toContain('name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"');
    expect(login.body).toContain('@media (max-width: 900px)');
    expect(login.body).toContain('@media (max-width: 600px)');
    expect(login.body).toContain('@media (max-width: 380px)');
    expect(login.body).toContain('#wave-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}');
    expect(animation.body).toContain('window.visualViewport.addEventListener');
    expect(animation.body).toContain('new ResizeObserver(handleResize)');
    expect(animation.body).toContain("window.devicePixelRatio || 1");
    expect(animation.body).toContain("mobileViewport ? 1.5 : 2");
    expect(animation.body).toContain("document.addEventListener('visibilitychange'");
    expect(animation.body).toContain('new IntersectionObserver');
    expect(animation.body).toContain("motionPreference.addEventListener('change'");
    await app.close();
  });
  it("does not reveal report existence without a matching capability token", async () => {
    process.env.RESON8_OPERATOR_KEY = OPERATOR_KEY;
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/sample" });
    expect(response.statusCode).toBe(404);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.json()).toMatchObject({ error: "REPORT_NOT_FOUND" });
    await app.close();
  });
  it("allows the submitting audit's sample token without operator credentials", async () => {
    delete process.env.RESON8_OPERATOR_KEY;
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/sample", headers: { "x-reson8-report-token": ACCESS_TOKEN } });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    expect(response.body.startsWith("%PDF-")).toBe(true);
    await app.close();
  });
  it("rejects an invalid job-scoped sample token", async () => {
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/sample", headers: { "x-reson8-report-token": "0".repeat(64) } });
    expect(response.statusCode).toBe(404);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.json()).toMatchObject({ error: "REPORT_NOT_FOUND" });
    await app.close();
  });
  it("allows the matching job capability to unlock the full report while payment enforcement is disabled", async () => {
    delete process.env.RESON8_OPERATOR_KEY;
    process.env.PAYMENTS_ENABLED = "false";
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/full", headers: { "x-reson8-report-token": ACCESS_TOKEN } });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    await app.close();
  });
  it("requires verified payment when payment enforcement is enabled and no operator key is supplied", async () => {
    delete process.env.RESON8_OPERATOR_KEY;
    process.env.PAYMENTS_ENABLED = "true";
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/full", headers: { "x-reson8-report-token": ACCESS_TOKEN } });
    expect(response.statusCode).toBe(402);
    expect(response.json()).toMatchObject({ error: "PAYMENT_REQUIRED" });
    await app.close();
  });
  it("allows the job capability to retrieve the full report while payments are disabled", async () => {
    process.env.RESON8_OPERATOR_KEY = OPERATOR_KEY;
    process.env.PAYMENTS_ENABLED = "false";
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/full", headers: { "x-reson8-operator-key": OPERATOR_KEY, "x-reson8-report-token": ACCESS_TOKEN } });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    expect(response.body.startsWith("%PDF-")).toBe(true);
    await app.close();
  });
  it("requires the job token even for an operator sample download", async () => {
    process.env.RESON8_OPERATOR_KEY = OPERATOR_KEY;
    const app = buildServer(store() as any);
    const response = await app.inject({ method: "GET", url: "/v1/audits/job-1/reports/sample", headers: { "x-reson8-operator-key": OPERATOR_KEY } });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});
