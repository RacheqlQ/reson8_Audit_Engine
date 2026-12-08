#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  buildHarmonixImportRecord,
  parseHarmonixMetadataCsv,
  parseHarmonixSegments,
} from "../dist/audio/harmonix-annotation-import.js";

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--") || !argv[index + 1] || argv[index + 1].startsWith("--")) {
      throw new Error("Expected --name value; invalid argument: " + key);
    }
    args[key.slice(2)] = argv[++index];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
for (const required of ["metadata-csv", "segments-dir", "output-dir"]) {
  if (!args[required]) throw new Error("Missing required --" + required + " argument.");
}
const metadataPath = resolve(args["metadata-csv"]);
const segmentsRoot = resolve(args["segments-dir"]);
const outputRoot = resolve(args["output-dir"]);
if (!existsSync(metadataPath)) throw new Error("Harmonix metadata CSV not found.");
const rows = parseHarmonixMetadataCsv(readFileSync(metadataPath, "utf8"));
mkdirSync(outputRoot, { recursive: true });
const summary = { imported: 0, alreadyImported: 0, missingSegmentFiles: [], records: [] };

for (const metadata of rows) {
  const sourcePath = join(segmentsRoot, metadata.file + ".txt");
  if (!existsSync(sourcePath)) {
    summary.missingSegmentFiles.push(metadata.file);
    continue;
  }
  const parsed = parseHarmonixSegments(readFileSync(sourcePath, "utf8"), metadata.durationSeconds);
  const record = buildHarmonixImportRecord({ metadata, parsed });
  const fingerprint = createHash("sha256").update(JSON.stringify({
    metadata,
    segmentFileSha256: record.segmentFileSha256,
  })).digest("hex").slice(0, 24);
  const target = join(outputRoot, metadata.file + "__" + fingerprint + ".harmonix-import.json");
  if (existsSync(target)) {
    summary.alreadyImported += 1;
    summary.records.push({ file: metadata.file, status: "already_imported", output: target });
    continue;
  }
  writeFileSync(target, JSON.stringify(record, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
  summary.imported += 1;
  summary.records.push({ file: metadata.file, status: "imported", output: target });
}

const reportPath = join(outputRoot, "import-summary.json");
writeFileSync(reportPath, JSON.stringify({
  schema: "reson8.harmonix-import-summary",
  schema_version: "1.0.0",
  ...summary,
}, null, 2) + "\n", "utf8");
process.stdout.write(JSON.stringify({
  imported: summary.imported,
  alreadyImported: summary.alreadyImported,
  missingSegmentFiles: summary.missingSegmentFiles.length,
  report: reportPath,
}) + "\n");
