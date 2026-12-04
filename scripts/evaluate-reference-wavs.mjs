import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { readWavPcm } from "../dist/audio/wav-reader.js";
import { analyzeVocalArrangement } from "../dist/audio/vocal-arrangement-analysis.js";

const directory = resolve(process.cwd(), "fixtures/reference-wavs");
if (!existsSync(directory)) {
  process.stdout.write("No local reference WAV directory found; no commercial audio is required for CI.\n");
  process.exit(0);
}
const files = readdirSync(directory).filter(name => /\.wav$/i.test(name)).sort();
if (!files.length) {
  process.stdout.write("No local reference WAV files found; add locally licensed WAVs to fixtures/reference-wavs/.\n");
  process.exit(0);
}
for (const name of files) {
  const decoded = readWavPcm(resolve(directory, name));
  const result = analyzeVocalArrangement(decoded.samples, decoded.sampleRate, decoded.channels, null, 0, false);
  process.stdout.write(JSON.stringify({
    file: name, durationSeconds: Number((decoded.samples.length / decoded.channels / decoded.sampleRate).toFixed(2)),
    sampleRate: decoded.sampleRate, channels: decoded.channels, encoding: decoded.encoding,
    arrangementStatus: result.arrangementAnalysis?.status ?? "UNAVAILABLE",
    provenanceLabel: result.arrangementAnalysis?.provenanceLabel ?? "INFERRED - PROVISIONAL LABELS",
    dynamicRangeDb: result.arrangementAnalysis?.dynamicRangeDb ?? null,
    sections: (result.arrangementAnalysis?.sections ?? []).map(section => ({
      id: section.id, role: section.role, label: section.displayLabel,
      startSeconds: section.startSeconds, endSeconds: section.endSeconds,
      relativeEnergy: section.relativeEnergy, energySlope: section.energySlope,
      recurrenceCluster: section.recurrenceCluster, vocalLikeCoverage: section.vocalLikeCoverage,
      status: section.status, confidence: section.confidence
    })),
    transitions: (result.arrangementAnalysis?.transitions ?? []).map(transition => ({
      id: transition.id, timestampSeconds: transition.timestampSeconds,
      fromLabel: transition.fromLabel, toLabel: transition.toLabel,
      energyDeltaDb: transition.energyDeltaDb, noveltyScore: transition.noveltyScore
    })),
    vocalSummary: result.arrangementAnalysis?.vocalSummary,
    vocalProvenance: result.arrangementAnalysis?.vocalSummary.provenanceNote
  }, null, 2) + "\n");
}
