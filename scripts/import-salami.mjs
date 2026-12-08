import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { importSalamiTrack } from "../dist/audio/salami-annotation-import.js";

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const headers = (rows.shift() ?? []).map(h => h.trim().toLowerCase());
  return rows.filter(r => r.some(v => v.trim())).map(r =>
    Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])),
  );
}

async function readOptional(file) {
  try { return await readFile(file, "utf8"); }
  catch (error) { if (error?.code === "ENOENT") return null; throw error; }
}

async function main() {
  const root = path.resolve(process.argv[2] ?? "");
  const output = path.resolve(process.argv[3] ?? "artifacts/salami-import.jsonl");
  if (!process.argv[2]) throw new Error("Usage: node scripts/import-salami.mjs <salami-data-public-root> [output.jsonl]");
  const rows = parseCsv(await readFile(path.join(root, "metadata", "metadata.csv"), "utf8"));
  const records = [];
  for (const row of rows) {
    const songId = row.song_id?.trim();
    if (!songId) continue;
    const annotationDir = path.join(root, "annotations", songId, "parsed");
    const annotators = [];
    for (const number of [1, 2]) {
      const prefix = "textfile" + number;
      const [functions, uppercase, lowercase] = await Promise.all([
        readOptional(path.join(annotationDir, prefix + "_functions.txt")),
        readOptional(path.join(annotationDir, prefix + "_uppercase.txt")),
        readOptional(path.join(annotationDir, prefix + "_lowercase.txt")),
      ]);
      if (functions === null || uppercase === null || lowercase === null) continue;
      annotators.push({
        annotatorId: row["annotator" + number] || String(number),
        annotatorFile: "annotations/" + songId + "/parsed/" + prefix,
        functions, uppercase, lowercase,
      });
    }
    if (!annotators.length) continue;
    const durationSeconds = Number(row.song_duration);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) continue;
    records.push(importSalamiTrack({
      metadata: {
        songId, title: row.song_title || "Unknown title",
        artist: row.artist || "Unknown artist", durationSeconds,
        broadGenre: row.class || undefined, genre: row.genre || undefined,
      },
      annotators,
    }));
  }
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, records.map(record => JSON.stringify(record)).join("\n") + (records.length ? "\n" : ""), "utf8");
  process.stdout.write("Imported " + records.length + " SALAMI tracks to " + output + ". Audio matching and benchmark approval remain separate steps.\n");
}
main().catch(error => { process.stderr.write(String(error?.stack ?? error) + "\n"); process.exitCode = 1; });
