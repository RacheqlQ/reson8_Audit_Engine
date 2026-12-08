import { createHash } from "node:crypto";\n#!/usr/bin/env node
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
const summary = { imported: 0, alreadyImported: 0, missingAllAnnotations: [], records: [] };

for (const metadata of metadataRows) {
  const directory = join(annotationRoot, metadata.songId);
  const files = [1, 2, 3].map(index => join(directory, "textfile" + index + ".txt"));
  if (!existsSync(files[0])) {
    summary.missingAllAnnotations.push(metadata.songId);
    continue;
  }
  const annotations = {
    textfile1: parseSalamiAnnotation(readFileSync(files[0], "utf8"), metadata.durationSeconds),
  };
  if (existsSync(files[1])) annotations.textfile2 = parseSalamiAnnotation(readFileSync(files[1], "utf8"), metadata.durationSeconds);
  if (existsSync(files[2])) annotations.textfile3 = parseSalamiAnnotation(readFileSync(files[2], "utf8"), metadata.durationSeconds);
  const record = buildSalamiImportRecord({ metadata, annotations });
  const hashes = [
    ...record.annotators.map(item => item.sourceSha256),
    ...record.additionalAnnotationLayers.map(item => item.sourceSha256),
  ];
  const fingerprint = createHash("sha256").update(JSON.stringify({ metadata, hashes })).digest("hex").slice(0, 24);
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
  missingAllAnnotations: summary.missingAllAnnotations.length,
  report: reportPath,
}) + "\n");
