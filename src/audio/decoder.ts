import { decode as decodeAudio } from "audiobox";
import { measureEbuR128 } from "./loudness.js";

export interface DecodedAudio {
  samples: Float32Array;
  sampleRate: number;
  channels: number;
  loudnessLufs?: number | null;
  loudnessRangeLu?: number | null;
  truePeakDbfs?: number | null;
}

export interface AudioDecoder {
  decode(bytes: Uint8Array, signal?: AbortSignal): Promise<DecodedAudio>;
}

export const AUDIO_DECODER_VERSION = "audiobox-1.1.0+ebu-r128-v1";
export const MAX_DECODED_PCM_BYTES = 192 * 1024 * 1024;

export function validateDecodedPcmSize(pcmBytes: number): void {
  if (!Number.isSafeInteger(pcmBytes) || pcmBytes < 0 || pcmBytes > MAX_DECODED_PCM_BYTES) {
    throw new Error("Decoded audio exceeds the 192 MiB PCM limit");
  }
}

type FloatDecoder = (bytes: Uint8Array, signal?: AbortSignal) => Promise<Float32Array>;

export function createAudioDecoder(floatDecoder?: FloatDecoder): AudioDecoder {
  if (floatDecoder) {
    return {
      async decode(bytes, signal) {
        signal?.throwIfAborted();
        const samples = await floatDecoder(bytes, signal);
        signal?.throwIfAborted();
        const loudness = measureEbuR128(samples, 44100, 1);
        return { samples, sampleRate: 44100, channels: 1, loudnessLufs: loudness.integratedLufs, loudnessRangeLu: loudness.loudnessRangeLu, truePeakDbfs: null };
      },
    };
  }

  return {
    async decode(bytes, signal) {
      signal?.throwIfAborted();
      const decoded = await decodeAudio(bytes, {
        limits: { maxDecodedBytes: MAX_DECODED_PCM_BYTES, maxDurationSeconds: 8 * 60 },
        signal,
      });
      const samples = decoded.toInterleaved();
      validateDecodedPcmSize(samples.byteLength);
      signal?.throwIfAborted();
      const loudness = measureEbuR128(samples, decoded.sampleRate, decoded.channels);
      signal?.throwIfAborted();
      return {
        samples,
        sampleRate: decoded.sampleRate,
        channels: decoded.channels,
        loudnessLufs: loudness.integratedLufs,
        loudnessRangeLu: loudness.loudnessRangeLu,
        truePeakDbfs: null,
      };
    },
  };
}

/** Decode interleaved float32 WAV without forcing mono or resampling. */
export function parseFloatPcmWav(buffer: Buffer): Pick<DecodedAudio, "samples" | "sampleRate" | "channels"> {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Expected a valid RIFF/WAVE stream");
  }
  let offset = 12;
  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataLength = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString("ascii", offset, offset + 4);
    const declaredSize = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const available = Math.max(0, buffer.length - start);
    const size = Math.min(declaredSize === 0xffffffff ? available : declaredSize, available);
    if (id === "fmt " && size >= 16) {
      format = buffer.readUInt16LE(start);
      channels = buffer.readUInt16LE(start + 2);
      sampleRate = buffer.readUInt32LE(start + 4);
      bitsPerSample = buffer.readUInt16LE(start + 14);
      if (format === 0xfffe && size >= 40) format = buffer.readUInt16LE(start + 24);
    } else if (id === "data") {
      dataOffset = start;
      dataLength = size;
      break;
    }
    offset = start + size + (size % 2);
  }
  if (format !== 3 || bitsPerSample !== 32 || channels < 1 || sampleRate < 1 || dataOffset < 0) {
    throw new Error("Unsupported WAV format; expected interleaved 32-bit float PCM");
  }
  const alignedLength = dataLength - (dataLength % 4);
  const sampleCount = alignedLength / 4;
  // WAV data is little-endian float32. A typed view shares the
  // single decoded WAV allocation and avoids another audio-sized PCM copy.
  const absoluteDataOffset = buffer.byteOffset + dataOffset;
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  let samples: Float32Array;
  if (buffer.buffer instanceof ArrayBuffer && littleEndian && absoluteDataOffset % 4 === 0) {
    samples = new Float32Array(buffer.buffer, absoluteDataOffset, sampleCount);
  } else {
    samples = new Float32Array(sampleCount);
    for (let index = 0; index < sampleCount; index++) samples[index] = buffer.readFloatLE(dataOffset + index * 4);
  }
  if (samples.length % channels !== 0) throw new Error("Decoded PCM frame is incomplete");
  return { samples, sampleRate, channels };
}

export function parseEbur128Summary(stderr: string): Pick<DecodedAudio, "loudnessLufs" | "loudnessRangeLu" | "truePeakDbfs"> {
  const finite = (value: string | undefined): number | null => {
    if (!value || !/^-?\d+(?:\.\d+)?$/.test(value)) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const integratedMatches = [...stderr.matchAll(/\bI:\s*(-?\d+(?:\.\d+)?)\s*LUFS/gi)];
  const rangeMatches = [...stderr.matchAll(/\bLRA:\s*(-?\d+(?:\.\d+)?)\s*LU\b/gi)];
  // Frame logs begin at -70 LUFS; the final EBU R128 summary is the last match.
  const integrated = finite(integratedMatches.at(-1)?.[1]);
  const range = finite(rangeMatches.at(-1)?.[1]);
  const truePeakSection = stderr.match(/True peak:[\s\S]*?(?=\n\s*\n|$)/i)?.[0] ?? "";
  const peaks = [...truePeakSection.matchAll(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/gi)]
    .map((match) => Number(match[1])).filter(Number.isFinite);
  return {
    loudnessLufs: integrated,
    loudnessRangeLu: range,
    truePeakDbfs: peaks.length ? Math.max(...peaks) : null,
  };
}

