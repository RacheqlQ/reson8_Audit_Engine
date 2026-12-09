export interface EbuR128Measurement {
  integratedLufs: number | null;
  loudnessRangeLu: number | null;
}

interface BiquadCoefficients {
  b0: number; b1: number; b2: number; a1: number; a2: number;
}
interface BiquadState { x1: number; x2: number; y1: number; y2: number; }
interface FilterPair { shelf: BiquadCoefficients; rlb: BiquadCoefficients; }

const FILTER_48K: FilterPair = {
  shelf: { b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585 },
  rlb: { b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621 },
};
const FILTER_44K1: FilterPair = {
  shelf: { b0: 1.5308412300503478, b1: -2.650979995154729, b2: 1.1690790799215869, a1: -1.6636551132560204, a2: 0.7125954280732254 },
  rlb: { b0: 1, b1: -2, b2: 1, a1: -1.9891696736297957, a2: 0.9891990357870394 },
};

function rebaseBiquad(filter: BiquadCoefficients, fromRate: number, toRate: number): BiquadCoefficients {
  const sourceK = 2 * fromRate;
  const numerator = [
    filter.b0 - filter.b1 + filter.b2,
    2 * sourceK * (filter.b0 - filter.b2),
    sourceK * sourceK * (filter.b0 + filter.b1 + filter.b2),
  ];
  const denominator = [
    1 - filter.a1 + filter.a2,
    2 * sourceK * (1 - filter.a2),
    sourceK * sourceK * (1 + filter.a1 + filter.a2),
  ];
  const targetK = 2 * toRate;
  const b0 = numerator[0]! * targetK * targetK + numerator[1]! * targetK + numerator[2]!;
  const b1 = -2 * numerator[0]! * targetK * targetK + 2 * numerator[2]!;
  const b2 = numerator[0]! * targetK * targetK - numerator[1]! * targetK + numerator[2]!;
  const a0 = denominator[0]! * targetK * targetK + denominator[1]! * targetK + denominator[2]!;
  const a1 = -2 * denominator[0]! * targetK * targetK + 2 * denominator[2]!;
  const a2 = denominator[0]! * targetK * targetK - denominator[1]! * targetK + denominator[2]!;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

function filtersFor(sampleRate: number): FilterPair | null {
  if (!Number.isFinite(sampleRate) || sampleRate < 32000 || sampleRate > 192000) return null;
  if (sampleRate === 48000) return FILTER_48K;
  if (sampleRate === 44100) return FILTER_44K1;
  return {
    shelf: rebaseBiquad(FILTER_48K.shelf, 48000, sampleRate),
    rlb: rebaseBiquad(FILTER_48K.rlb, 48000, sampleRate),
  };
}

function runBiquad(value: number, coefficients: BiquadCoefficients, state: BiquadState): number {
  const output = coefficients.b0 * value + coefficients.b1 * state.x1 + coefficients.b2 * state.x2
    - coefficients.a1 * state.y1 - coefficients.a2 * state.y2;
  state.x2 = state.x1; state.x1 = value;
  state.y2 = state.y1; state.y1 = Number.isFinite(output) ? output : 0;
  return state.y1;
}

function lufsFromEnergy(energy: number): number {
  return energy > 0 && Number.isFinite(energy) ? -0.691 + 10 * Math.log10(energy) : Number.NEGATIVE_INFINITY;
}

function percentile(values: number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position), upper = Math.ceil(position);
  return lower === upper ? sorted[lower]! : sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
}

function gatedMean(blocks: number[], absoluteGate: number, relativeOffset: number): { energy: number; loudness: number } | null {
  const absolute = blocks.filter(energy => lufsFromEnergy(energy) >= absoluteGate);
  if (!absolute.length) return null;
  const preliminary = absolute.reduce((sum, value) => sum + value, 0) / absolute.length;
  const relativeGate = lufsFromEnergy(preliminary) + relativeOffset;
  const gated = absolute.filter(energy => lufsFromEnergy(energy) >= relativeGate);
  if (!gated.length) return null;
  const energy = gated.reduce((sum, value) => sum + value, 0) / gated.length;
  return { energy, loudness: lufsFromEnergy(energy) };
}

/**
 * Integrated EBU R128 / ITU-R BS.1770 loudness from decoded interleaved PCM.
 * Uses K-weighting, 400 ms blocks with 75% overlap, and absolute/relative
 * gating. LRA uses 3 s short-term blocks and the EBU relative gate.
 *
 * Channel layouts above stereo are deliberately withheld because the decoder
 * does not currently provide a channel-layout map (especially LFE position).
 */
export function measureEbuR128(samples: Float32Array, sampleRate: number, channels: number): EbuR128Measurement {
  const unavailable = { integratedLufs: null, loudnessRangeLu: null };
  const filters = filtersFor(sampleRate);
  if (!filters || (channels !== 1 && channels !== 2) || !samples.length || samples.length % channels !== 0) return unavailable;

  const frameCount = samples.length / channels;
  const chunkFrames = Math.max(1, Math.round(sampleRate / 10));
  const chunkCount = Math.floor(frameCount / chunkFrames);
  if (chunkCount < 4) return unavailable;

  const channelWeights = channels === 1 ? [1] : [1, 1];
  const chunkEnergy = Array.from({ length: channels }, () => new Float64Array(chunkCount));
  const shelfStates = Array.from({ length: channels }, () => ({ x1: 0, x2: 0, y1: 0, y2: 0 }));
  const rlbStates = Array.from({ length: channels }, () => ({ x1: 0, x2: 0, y1: 0, y2: 0 }));
  const running = new Float64Array(channels);

  for (let frame = 0; frame < chunkCount * chunkFrames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const raw = samples[frame * channels + channel]!;
      const input = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
      const shelf = runBiquad(input, filters.shelf, shelfStates[channel]!);
      const weighted = runBiquad(shelf, filters.rlb, rlbStates[channel]!);
      running[channel] += weighted * weighted;
    }
    if ((frame + 1) % chunkFrames === 0) {
      const chunkIndex = Math.floor(frame / chunkFrames);
      for (let channel = 0; channel < channels; channel++) {
        chunkEnergy[channel]![chunkIndex] = running[channel]!;
        running[channel] = 0;
      }
    }
  }

  const blockEnergy = (startChunk: number, chunkLength: number): number => {
    let sum = 0;
    for (let channel = 0; channel < channels; channel++) {
      let channelSum = 0;
      for (let offset = 0; offset < chunkLength; offset++) channelSum += chunkEnergy[channel]![startChunk + offset]!;
      sum += channelWeights[channel]! * channelSum / (chunkFrames * chunkLength);
    }
    return sum;
  };

  const integratedBlocks: number[] = [];
  for (let start = 0; start + 4 <= chunkCount; start++) integratedBlocks.push(blockEnergy(start, 4));
  const integrated = gatedMean(integratedBlocks, -70, -10);
  if (!integrated || !Number.isFinite(integrated.loudness)) return unavailable;

  const shortTermBlocks: number[] = [];
  for (let start = 0; start + 30 <= chunkCount; start += 10) shortTermBlocks.push(blockEnergy(start, 30));
  const absoluteShortTerm = shortTermBlocks.filter(energy => lufsFromEnergy(energy) >= -70);
  const relativeLraGate = integrated.loudness - 20;
  const gatedShortTerm = absoluteShortTerm.map(lufsFromEnergy).filter(value => value >= relativeLraGate);
  const p10 = percentile(gatedShortTerm, 0.10);
  const p95 = percentile(gatedShortTerm, 0.95);

  return {
    integratedLufs: Number(integrated.loudness.toFixed(2)),
    loudnessRangeLu: p10 !== null && p95 !== null && gatedShortTerm.length >= 2
      ? Number(Math.max(0, p95 - p10).toFixed(2))
      : null,
  };
}
