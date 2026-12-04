import { unavailableVocalAnalysis, type VocalAnalysisResult } from "./vocal-analysis.js";

/**
 * Legacy compatibility entry point.
 *
 * Neural stem separation is deliberately disabled: the production arrangement
 * pipeline uses deterministic mixed-master signal features and never downloads
 * or loads a neural model. Callers receive an explicit unavailable result;
 * no isolated vocal stem or confirmed-human-vocal claim is produced.
 */
export async function separateVocalsFromPcm(
  samples: Float32Array,
  sampleRate: number,
  channels: number,
  signal?: AbortSignal,
  _overrides?: unknown,
): Promise<VocalAnalysisResult> {
  signal?.throwIfAborted();
  void samples;
  void sampleRate;
  void channels;
  return unavailableVocalAnalysis(
    "Neural stem separation is disabled by the deterministic in-process arrangement architecture; use mixed-master provisional vocal-band analysis."
  );
}
