#!/usr/bin/env node
/**
 * Compare two detectors' boundary placement. Emits agreement only — never
 * accuracy. Accepts structural-analysis JSON, MSAF adapter JSON, or a
 * predictions document, and normalises them to a boundary list.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { compareDetectorBoundaries } from "../dist/audio/structural-agreement.js";

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      args[key] = true;
      continue;
    }
    args[key] = value;
    index += 1;
  }
  return args;
}

function normalise(document, fallbackId) {
  const detectorId = document.detectorId || document.detector || fallbackId;
  const modelVersion = document.modelVersion || document.detector_version || undefined;
  let times = [];
  let durationSeconds;
  if (Array.isArray(document.boundary_times_seconds)) {
    times = document.boundary_times_seconds.map(Number);
    durationSeconds = document.duration_seconds;
  } else if (Array.isArray(document.segments)) {
    times = document.segments.flatMap((segment) => [Number(segment.startSeconds), Number(segment.endSeconds)]);
    durationSeconds = document.audio?.duration_seconds;
  } else if (Array.isArray(document.predictions)) {
    const first = document.predictions[0];
    detectorId = first?.detectorId || detectorId;
    modelVersion = first?.modelVersion || modelVersion;
    times = document.predictions.flatMap((prediction) =>
      prediction.sections.flatMap((section) => [Number(section.startSeconds), Number(section.endSeconds)]),
    );
    durationSeconds = document.audio?.duration_seconds;
  } else {
    throw new Error("Unrecognised document: no boundary_times_seconds, segments or predictions");
  }
  const unique = Array.from(new Set(times.filter((value) => Number.isFinite(value))));
  return { detectorId, modelVersion, durationSeconds, boundaryTimesSeconds: unique };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.reference || !args.candidate || !args.output) {
    console.error("usage: node scripts/structural-agreement.mjs --reference a.json --candidate b.json --output report.json");
    process.exitCode = 2;
    return;
  }
  const referenceDocument = JSON.parse(await readFile(resolve(args.reference), "utf8"));
  const candidateDocument = JSON.parse(await readFile(resolve(args.candidate), "utf8"));
  const reference = normalise(referenceDocument, "reference");
  const candidate = normalise(candidateDocument, "candidate");
  const report = {
    ...compareDetectorBoundaries(reference, candidate),
    generatedAt: new Date().toISOString(),
    inputs: { reference: resolve(args.reference), candidate: resolve(args.candidate) },
  };
  const output = resolve(args.output);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + "\n", "utf8");
  const at2 = report.tolerances.find((row) => row.toleranceSeconds === 2);
  console.log(
    JSON.stringify({
      status: "completed",
      reference: reference.detectorId,
      candidate: candidate.detectorId,
      f1At2s: at2 ? at2.f1 : null,
      medianErrorSeconds: report.boundaryErrorSeconds.median,
      output,
      note: "agreement, not accuracy",
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
