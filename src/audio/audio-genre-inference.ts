import type { AcousticFeatureProfile } from "./acoustic-features.js";

export type AudioGenreFamily = "Electronic/Dance" | "Hip-Hop/R&B" | "Rock" | "Acoustic/Folk";
export interface AudioGenreCandidate {
  label: AudioGenreFamily;
  score: number;
  evidence: string[];
}
export interface AudioGenreInference {
  status: "PROVISIONAL" | "ABSTAINED" | "UNAVAILABLE";
  method: "transparent_acoustic_rule_ensemble_v1";
  primaryGenre: AudioGenreFamily | null;
  confidence: number;
  confidenceSemantics: "heuristic_compatibility_score_not_calibrated_probability";
  candidates: AudioGenreCandidate[];
  evidence: string[];
  limitations: string[];
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const inRange = (value: number, low: number, high: number) => value >= low && value <= high;
const score = (value: number) => Math.round(clamp01(value) * 100);

/**
 * Conservative broad-family inference from measured whole-master descriptors.
 * This is an interpretable heuristic ensemble, not a trained or calibrated
 * genre model. It deliberately abstains when the signal lacks discriminative
 * evidence; scores are compatibility scores, never probabilities.
 */
export function inferAudioGenreFamily(
  profile: AcousticFeatureProfile,
  bpm: number | null,
  tempoConfidence: number | null,
): AudioGenreInference {
  if (profile.status !== "measured" || profile.provenance.windowCount < 4) {
    return {
      status: "UNAVAILABLE", method: "transparent_acoustic_rule_ensemble_v1",
      primaryGenre: null, confidence: 0,
      confidenceSemantics: "heuristic_compatibility_score_not_calibrated_probability",
      candidates: [], evidence: [],
      limitations: ["Insufficient measured acoustic windows for audio-only genre inference."],
    };
  }
  const d = profile.descriptors;
  const centroid = d.spectralCentroidHz.median;
  const flatness = d.spectralFlatness.median;
  const flux = d.spectralFlux.p90;
  const zcr = d.zeroCrossingRate.median;
  const low = d.lowBandEnergyRatio.median;
  const mid = d.midBandEnergyRatio.median;
  const high = d.highBandEnergyRatio.median;
  const crest = d.crestFactorDb.median;
  const tempoReliable = bpm !== null && Number.isFinite(bpm) && (tempoConfidence ?? 0) >= 0.5;
  const tempo = tempoReliable ? bpm! : null;
  const tempoSupport = (low: number, high: number) => tempo === null ? 0.35 : inRange(tempo, low, high) ? 1 : 0.15;

  const candidates = ([
    {
      label: "Electronic/Dance",
      score: score(
        0.22 * tempoSupport(112, 150) +
        0.20 * clamp01(flux / 0.42) +
        0.18 * clamp01(low / 0.38) +
        0.16 * clamp01(centroid / 4200) +
        0.14 * clamp01(flatness / 0.22) +
        0.10 * clamp01(zcr / 0.16)
      ),
      evidence: [
        ...(tempo !== null && inRange(tempo, 112, 150) ? ["Reliable tempo falls in a common dance-oriented range"] : []),
        ...(flux >= 0.16 ? ["Elevated positive spectral flux"] : []),
        ...(low >= 0.18 ? ["Substantial low-band energy"] : []),
        ...(centroid >= 1400 ? ["Bright spectral centroid"] : []),
      ],
    },
    {
      label: "Hip-Hop/R&B",
      score: score(
        0.20 * tempoSupport(65, 115) +
        0.22 * clamp01(low / 0.42) +
        0.16 * clamp01(mid / 0.62) +
        0.14 * (1 - clamp01(Math.abs(centroid - 1900) / 5000)) +
        0.14 * (1 - clamp01(flatness / 0.35)) +
        0.14 * clamp01(flux / 0.34)
      ),
      evidence: [
        ...(tempo !== null && inRange(tempo, 65, 115) ? ["Reliable tempo falls in a common hip-hop/R&B range"] : []),
        ...(low >= 0.2 ? ["Strong low-frequency foundation"] : []),
        ...(mid >= 0.3 ? ["Substantial mid-band content"] : []),
        ...(flatness <= 0.18 ? ["Predominantly tonal or structured spectral content"] : []),
      ],
    },
    {
      label: "Rock",
      score: score(
        0.18 * tempoSupport(90, 165) +
        0.18 * clamp01(centroid / 5000) +
        0.18 * clamp01(zcr / 0.18) +
        0.16 * clamp01(crest / 15) +
        0.16 * clamp01(high / 0.42) +
        0.14 * clamp01(flux / 0.4)
      ),
      evidence: [
        ...(tempo !== null && inRange(tempo, 90, 165) ? ["Reliable tempo falls in a common rock range"] : []),
        ...(zcr >= 0.055 ? ["Elevated zero-crossing activity"] : []),
        ...(high >= 0.16 ? ["Substantial high-band energy"] : []),
        ...(crest >= 7 ? ["Transient-to-average level contrast"] : []),
      ],
    },
    {
      label: "Acoustic/Folk",
      score: score(
        0.16 * tempoSupport(70, 140) +
        0.18 * (1 - clamp01(low / 0.5)) +
        0.20 * (1 - clamp01(flatness / 0.25)) +
        0.16 * clamp01(crest / 16) +
        0.14 * (1 - clamp01(flux / 0.5)) +
        0.16 * (1 - clamp01(centroid / 5000))
      ),
      evidence: [
        ...(tempo !== null && inRange(tempo, 70, 140) ? ["Reliable tempo falls in a broad acoustic-song range"] : []),
        ...(flatness <= 0.12 ? ["Low spectral flatness suggests tonal content"] : []),
        ...(crest >= 7 ? ["Transient-to-average level contrast"] : []),
        ...(centroid <= 2500 ? ["Moderate spectral brightness"] : []),
      ],
    },
  ] satisfies AudioGenreCandidate[]).sort((a, b) => b.score - a.score);

  const first = candidates[0]!;
  const second = candidates[1]!;
  const margin = first.score - second.score;
  const sufficientEvidence = first.evidence.length >= 2;
  const accepted = first.score >= 62 && margin >= 10 && sufficientEvidence;
  const evidence = accepted ? first.evidence : [];
  return {
    status: accepted ? "PROVISIONAL" : "ABSTAINED",
    method: "transparent_acoustic_rule_ensemble_v1",
    primaryGenre: accepted ? first.label : null,
    confidence: accepted ? first.score : 0,
    confidenceSemantics: "heuristic_compatibility_score_not_calibrated_probability",
    candidates: candidates.slice(0, 4),
    evidence,
    limitations: [
      "Broad-family heuristic based on whole-master acoustic descriptors; not a learned or human-validated genre classifier.",
      "Compatibility scores are not calibrated probabilities and must not be interpreted as genre accuracy.",
      "Hybrid production, sparse mixes, remixes and genre-crossing arrangements may not fit one family.",
      ...(tempoReliable ? [] : ["Tempo evidence was not reliable and was excluded as a decisive cue."]),
      ...(!accepted ? ["The top candidate did not meet the minimum score, evidence-count and separation gates; no audio-only genre is assigned."] : []),
    ],
  };
}
