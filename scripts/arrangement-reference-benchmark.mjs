#!/usr/bin/env node
import { readFileSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { benchmarkArrangementReferences } from "../dist/audio/arrangement-reference-benchmark.js";

function argsOf(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--") || !argv[index + 1] || argv[index + 1].startsWith("--")) {
      throw new Error(`Expected --name value; invalid argument: ${key}`);
    }
    args[key.slice(2)] = argv[++index];
  }
  return args;
}

const args = argsOf(process.argv.slice(2));
for (const required of ["predictions", "references", "output"]) {
  if (!args[required]) throw new Error(`Missing required --${required} argument.`);
}
const predictions = JSON.parse(readFileSync(resolve(args.predictions), "utf8"));
const references = JSON.parse(readFileSync(resolve(args.references), "utf8"));
const result = benchmarkArrangementReferences(predictions, references);
const target = resolve(args.output);
mkdirSync(dirname(target), { recursive: true });
const temporary = `${target}.${process.pid}.tmp`;
writeFileSync(temporary, `${JSON.stringify({
  schema: "reson8.arrangement-benchmark-result",
  schema_version: "1.0.0",
  generatedAt: new Date().toISOString(),
  predictionsPath: args.predictions,
  referencesPath: args.references,
  result,
}, null, 2)}\n`, "utf8");
renameSync(temporary, target);
process.stdout.write(JSON.stringify({ status: result.status, outputPath: target }) + "\n");
