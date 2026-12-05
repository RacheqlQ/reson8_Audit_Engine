#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  createArrangementCheckpoint,
  isArrangementCheckpointReusable,
  readArrangementCheckpoint,
  reconcileArrangementPredictions,
  writeArrangementCheckpoint,
} from "../dist/audio/arrangement-reference-pipeline.js";

function argsOf(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index++) {
    const key = argv[index];
    if (!key.startsWith("--") || !argv[index + 1] || argv[index + 1].startsWith("--")) {
      throw new Error(`Expected --name value; invalid argument: ${key}`);
    }
    args[key.slice(2)] = argv[++index];
  }
  return args;
}

function atomicJson(path, value) {
  const target = resolve(path);
  mkdirSync(dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\\n`, "utf8");
  renameSync(temporary, target);
}

function requireRights(manifest) {
  const rights = manifest?.rights;
  const allowedStatuses = new Set(["authorized", "permission_granted", "licensed", "owned", "public_domain"]);
  if (!rights || !allowedStatuses.has(rights.permission_status) ||
      !Array.isArray(rights.permitted_uses) || !rights.permitted_uses.includes("internal_evaluation")) {
    throw new Error("Rights gate blocked analysis: manifest must explicitly authorize internal_evaluation.");
  }
}

const args = argsOf(process.argv.slice(2));
for (const required of ["manifest", "audio", "predictions", "output", "checkpoint"]) {
  if (!args[required]) throw new Error(`Missing required --${required} argument.`);
}
const pipelineVersion = args["pipeline-version"] ?? "arrangement-reference-v1";
const manifestPath = resolve(args.manifest);
const audioPath = resolve(args.audio);
const predictionsPath = resolve(args.predictions);
const outputPath = resolve(args.output);
const checkpointPath = resolve(args.checkpoint);
for (const path of [manifestPath, audioPath, predictionsPath]) {
  if (!existsSync(path)) throw new Error(`Input file not found: ${path}`);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
requireRights(manifest);
const trackId = manifest.track_id;
const versionId = manifest.version_id;
const durationSeconds = manifest.audio?.duration_seconds;
const expectedHash = manifest.audio?.sha256?.toLowerCase();
if (!trackId || !versionId || !Number.isFinite(durationSeconds) || durationSeconds <= 0 ||
    !/^[a-f0-9]{64}$/.test(expectedHash ?? "")) {
  throw new Error("Manifest must include track_id, version_id, positive audio.duration_seconds and a SHA-256 digest.");
}

const audioBytes = readFileSync(audioPath);
const actualHash = createHash("sha256").update(audioBytes).digest("hex");
if (actualHash !== expectedHash) throw new Error("Audio SHA-256 does not match the selected track manifest.");

const previous = readArrangementCheckpoint(checkpointPath);
if (isArrangementCheckpointReusable(previous, { audioSha256: actualHash, pipelineVersion }) && existsSync(outputPath)) {
  process.stdout.write(JSON.stringify({ status: "SKIPPED_ALREADY_COMPLETE", trackId, outputPath }) + "\\n");
  process.exit(0);
}

const predictionDocument = JSON.parse(readFileSync(predictionsPath, "utf8"));
const predictions = Array.isArray(predictionDocument) ? predictionDocument : predictionDocument.predictions;
const result = reconcileArrangementPredictions(durationSeconds, predictions);
const now = new Date().toISOString();
const raaj = {
  schema: "reson8.arrangement-annotation",
  schema_version: "1.0.0",
  track_id: trackId,
  version_id: versionId,
  audio: {
    sha256: actualHash,
    duration_seconds: durationSeconds,
    sample_rate_hz: manifest.audio.sample_rate_hz ?? null,
    channels: manifest.audio.channels ?? null,
    private_audio_ref: null,
  },
  source: {
    tool: "Reson8 local arrangement detector ensemble",
    tool_version: pipelineVersion,
    export_id: `${trackId}-${versionId}-${actualHash.slice(0, 12)}`,
    exported_at: now,
    raw_export_path: null,
    source_uri: null,
    annotation_method: "machine_ensemble",
  },
  annotators: [],
  sections: result.sections.map((section, index) => ({
    annotation_id: `auto-sec-${String(index + 1).padStart(3, "0")}`,
    sequence_index: index + 1,
    label: section.label,
    label_raw: section.label,
    start_seconds: section.startSeconds,
    end_seconds: section.endSeconds,
    repeat_group: section.repetitionGroup,
    repeat_index: section.repetitionGroup
      ? result.sections.filter(item => item.repetitionGroup === section.repetitionGroup).findIndex(item => item.id === section.id) + 1
      : null,
    role: "unclassified",
    energy_1_to_5: null,
    vocal_status: "unknown",
    confidence_0_to_1: section.confidence,
    annotator_id: null,
    review_status: section.reviewStatus === "machine_provisional" ? "needs_review" : "disputed",
    notes: section.reviewReasons.length ? section.reviewReasons.join("; ") : null,
    detector_support: section.supportingDetectors,
  })),
  transitions: [],
  layers: [],
  review: {
    status: "unreviewed",
    independent_annotator_count: 0,
    adjudicator_id: null,
    known_disagreements: result.sections.filter(section => section.reviewReasons.length).map(section => ({
      annotation_id: section.id,
      reasons: section.reviewReasons,
    })),
    notes: ["Machine-generated candidate only. Detector consensus is not human ground truth."],
  },
  rights: {
    permission_status: manifest.rights.permission_status,
    permitted_uses: manifest.rights.permitted_uses,
    public_redistribution_allowed: manifest.rights.public_redistribution_allowed === true,
    evidence_reference: manifest.rights.evidence_or_agreement_reference ?? manifest.rights.attribution ?? null,
  },
  machine_analysis: {
    status: result.status,
    detector_ids: result.provenance.detectorIds,
    model_versions: result.provenance.modelVersions,
    boundary_tolerance_seconds: result.provenance.boundaryToleranceSeconds,
    review_status: "machine_provisional",
    note: result.provenance.note,
  },
};
atomicJson(outputPath, raaj);
const checkpoint = createArrangementCheckpoint({
  trackId,
  audioSha256: actualHash,
  durationSeconds,
  pipelineVersion,
  status: "completed",
  completedStages: ["rights_verified", "audio_hash_verified", "detector_outputs_reconciled", "raaj_written"],
});
writeArrangementCheckpoint(checkpointPath, checkpoint);
process.stdout.write(JSON.stringify({
  status: "COMPLETED",
  trackId,
  reconciliation: result.status,
  sections: result.sections.length,
  outputPath,
  checkpointPath,
  humanReviewRequired: true,
}) + "\\n");
