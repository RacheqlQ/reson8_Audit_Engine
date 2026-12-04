import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";
import { decodeWav } from "./wav-reader.js";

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

export const MAX_DECODED_PCM_BYTES = 256 * 1024 * 1024;
const MAX_WAV_CONTAINER_OVERHEAD_BYTES = 64 * 1024;

export function validateDecodedPcmSize(pcmBytes: number): void {
  if (!Number.isSafeInteger(pcmBytes) || pcmBytes < 0 || pcmBytes > MAX_DECODED_PCM_BYTES) {
    throw new Error("Decoded audio exceeds the 256 MiB PCM limit");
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
        return { samples, sampleRate: 44100, channels: 1, loudnessLufs: null, loudnessRangeLu: null, truePeakDbfs: null };
      },
    };
  }

  const binary = ffmpegPath as unknown as string | null;
  return {
    async decode(bytes, signal) {
      signal?.throwIfAborted();
      // Uploaded PCM/IEEE-float WAVs are decoded in-process. The arrangement
      // and section-energy path therefore needs no child process or model for
      // the most common lossless master format.
      if (bytes.byteLength >= 12) {
        const header = Buffer.from(bytes.buffer as ArrayBuffer, bytes.byteOffset, Math.min(12, bytes.byteLength));
        if (header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WAVE") {
          const wavBuffer = Buffer.from(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
          const decoded = decodeWav(wavBuffer, MAX_DECODED_PCM_BYTES);
          validateDecodedPcmSize(decoded.samples.byteLength);
          signal?.throwIfAborted();
          return { samples: decoded.samples, sampleRate: decoded.sampleRate, channels: decoded.channels,
            loudnessLufs: null, loudnessRangeLu: null, truePeakDbfs: null };
        }
      }
      if (!binary) throw new Error("FFmpeg binary is unavailable for non-WAV audio");
      return decodeWithFfmpeg(bytes, binary, signal);
    },
  };
}

/** Decode FFmpeg's float WAV without forcing mono or resampling: the header is the source of truth. */
export function parseFloatPcmWav(buffer: Buffer): Pick<DecodedAudio, "samples" | "sampleRate" | "channels"> {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("FFmpeg did not return a valid RIFF/WAVE stream");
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
    throw new Error("Unsupported FFmpeg WAV format; expected interleaved 32-bit float PCM");
  }
  const alignedLength = dataLength - (dataLength % 4);
  const sampleCount = alignedLength / 4;
  // FFmpeg's WAV data is little-endian float32. A typed view shares the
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

async function decodeWithFfmpeg(bytes: Uint8Array, binary: string, signal?: AbortSignal): Promise<DecodedAudio> {
  signal?.throwIfAborted();
  // Write decoded PCM to the service's ephemeral filesystem instead of retaining
  // every stdout chunk and then allocating a second full-size Buffer.concat copy.
  // The parsed Float32Array is a view over the single read buffer, as before.
  const tempDir = await mkdtemp(path.join(tmpdir(), "reson8-audio-"));
  const outputPath = path.join(tempDir, "decoded.wav");
  try {
    let stderr = "";
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn(binary, [
        "-hide_banner", "-nostats", "-loglevel", "info", "-i", "pipe:0", "-vn",
        "-af", "ebur128=peak=true", "-c:a", "pcm_f32le", "-f", "wav", "-y", outputPath,
      ], { stdio: ["pipe", "ignore", "pipe"], signal });
      let settled = false;
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      ffmpeg.stderr.on("data", (chunk: Buffer) => {
        // FFmpeg frame logs can be verbose; only the final diagnostic tail is needed.
        stderr = (stderr + chunk.toString()).slice(-32_768);
      });
      ffmpeg.on("error", fail);
      ffmpeg.on("close", (code: number | null) => {
        if (settled) return;
        if (code !== 0) {
          fail(new Error(`Audio decode failed: ${stderr.trim() || `ffmpeg exited ${code}`}`));
          return;
        }
        settled = true;
        resolve();
      });
      ffmpeg.stdin.end(bytes);
    });

    signal?.throwIfAborted();
    // Bound the file before readFile can allocate a correspondingly large Buffer.
    // The allowance covers WAV headers/chunks; the exact PCM payload is checked below.
    const output = await stat(outputPath);
    if (output.size > MAX_DECODED_PCM_BYTES + MAX_WAV_CONTAINER_OVERHEAD_BYTES) {
      throw new Error("Decoded audio exceeds the 256 MiB PCM limit");
    }
    const decodedBuffer = await readFile(outputPath);
    const decoded = parseFloatPcmWav(decodedBuffer);
    validateDecodedPcmSize(decoded.samples.byteLength);
    return { ...decoded, ...parseEbur128Summary(stderr) };
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
