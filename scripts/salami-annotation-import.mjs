#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  buildSalamiImportRecord,
  parseSalamiAnnotation,
  parseSalamiMetadataCsv,
} from "../dist/audio/salami-annotation-import.js";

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
for (const required of ["metadata-csv", "annotations-dir", "output-dir"]) {
  if (!args[required]) throw new Error("Missing required --" + required + " argument.");
}
const metadataPath = resolve(args["metadata-csv"]);
const annotationRoot = resolve(args["annotations-dir"]);
const outputRoot = resolve(args["output-dir"]);
if (!existsSync(metadataPath)) throw new Error("SALAMI metadata CSV not found.");
const metadataRows = parseSalamiMetadataCsv(readFileSync(metadataPath, "utf8"));
mkdirSync(outputRoot, { recursive: true });
const summary = { imported: 0, alreadyImported: 0, missingAnnotatorFiles: [], records: [] };

for (const metadata of metadataRows) {
  const directory = join(annotationRoot, metadata.songId);
  const firstPath = join(directory, "textfile1.txt");
  const secondPath = join(directory, "textfile2.txt");
  if (!existsSync(firstPath) || !existsSync(secondPath)) {
    summary.missingAnnotatorFiles.push({
      songId: metadata.songId,
      missing: [!existsSync(firstPath) ? "textfile1.txt" : null, !existsSync(secondPath) ? "textfile2.txt" : null].filter(Boolean),
    });
    continue;
  }
  const record = buildSalamiImportRecord({
    metadata,
    annotations: {
      textfile1: parseSalamiAnnotation(readFileSync(firstPath, "utf8"), metadata.durationSeconds),
      textfile2: parseSalamiAnnotation(readFileSync(secondPath, "utf8"), metadata.durationSeconds),
    },
  });
  const fingerprint = record.annotators.map(item => item.sourceSha256).join("-").slice(0, 20);
  const target = join(outputRoot, metadata.songId + "__" + fingerprint + ".salami-import.json");
  if (existsSync(target)) {
    summary.alreadyImported += 1;
    summary.records.push({ songId: metadata.songId, status: "already_imported", output: target });
    continue;
  }
  writeFileSync(target, JSON.stringify(record, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
  summary.imported += 1;
  summary.records.push({ songId: metadata.songId, status: "imported", output: target });
}

const reportPath = join(outputRoot, "import-summary.json");
writeFileSync(reportPath, JSON.stringify({
  schema: "reson8.salami-import-summary",
  schema_version: "1.0.0",
  ...summary,
}, null, 2) + "\n", "utf8");
process.stdout.write(JSON.stringify({
  imported: summary.imported,
  alreadyImported: summary.alreadyImported,
  missingAnnotatorFiles: summary.missingAnnotatorFiles.length,
  report: reportPath,
}) + "\n");
