import { PDFDocument } from "@cantoo/pdf-lib";
import { ensurePdfReport } from "../dist/reports/pdf-output.js";
import { generateAuditReportV2 } from "../dist/reports/v2/render.js";
import { fullAudioFixture, metadataOnlyFixture } from "./fixtures/sample-report-input.mjs";
import { humanNaturePage8ContractInput } from "./fixtures/human-nature-page8-contract.mjs";

const checks = [
  ["v1 sample audio", () => ensurePdfReport({ ...fullAudioFixture, generatedAt: "2026-12-24T00:00:00.000Z" }, "sample"), 6],
  ["v1 full audio", () => ensurePdfReport({ ...fullAudioFixture, generatedAt: "2026-12-24T00:00:00.000Z" }, "full"), 11],
  ["v1 sample metadata-only", () => ensurePdfReport({ ...metadataOnlyFixture, generatedAt: "2026-12-24T00:00:00.000Z" }, "sample"), 6],
  ["v1 full metadata-only", () => ensurePdfReport({ ...metadataOnlyFixture, generatedAt: "2026-12-24T00:00:00.000Z" }, "full"), 11],
  ["v2 sample Human Nature contract", () => generateAuditReportV2({ ...structuredClone(humanNaturePage8ContractInput), generatedAt: "2026-12-24T00:00:00.000Z" }, "sample"), 6],
  ["v2 full Human Nature contract", () => generateAuditReportV2({ ...structuredClone(humanNaturePage8ContractInput), generatedAt: "2026-12-24T00:00:00.000Z" }, "full"), 11],
  ["v2 sample audio", () => generateAuditReportV2({ ...fullAudioFixture, generatedAt: "2026-12-24T00:00:00.000Z" }, "sample"), 6],
  ["v2 full audio", () => generateAuditReportV2({ ...fullAudioFixture, generatedAt: "2026-12-24T00:00:00.000Z" }, "full"), 11],
];

for (const [label, render, expectedPages] of checks) {
  const bytes = await render();
  const pdf = await PDFDocument.load(bytes);
  const actualPages = pdf.getPageCount();
  if (actualPages !== expectedPages) {
    throw new Error(`${label}: expected exactly ${expectedPages} pages, received ${actualPages}`);
  }
  process.stdout.write(`PASS ${label}: ${actualPages} pages\n`);
}
process.stdout.write("PDF page-count gate passed using the generated PDF bytes and the existing PDF parser. Text extraction, geometry, overlap, and raster checks remain a separate Poppler-dependent gate.\n");
