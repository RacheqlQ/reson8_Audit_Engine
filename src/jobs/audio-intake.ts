import path from "node:path";
import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

export const MAX_AUDIO_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_DURATION_SECONDS = 8 * 60;

const SUPPORTED_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/flac",
  "audio/x-flac",
  "audio/aac",
  "audio/ogg",
  "audio/mp4",
]);

function wavDurationSeconds(bytes: Uint8Array): number | null {
  if (bytes.length < 12) return null;
  const ascii = (start: number, length: number) =>
    Array.from(bytes.subarray(start, start + length), value => String.fromCharCode(value)).join("");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if ((ascii(0, 4) !== "RIFF" && ascii(0, 4) !== "RF64") || ascii(8, 4) !== "WAVE") return null;

  let byteRate = 0;
  let formatCode = 0;
  let dataBytes: number | null = null;
  let rf64DataBytes: number | null = null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = ascii(offset, 4);
    const declaredSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    const available = bytes.length - chunkStart;
    if (chunkId === "ds64" && declaredSize >= 28 && available >= 28) {
      const size = view.getBigUint64(chunkStart + 8, true);
      if (size <= BigInt(Number.MAX_SAFE_INTEGER)) rf64DataBytes = Number(size);
    } else if (chunkId === "fmt " && declaredSize >= 16 && available >= 16) {
      formatCode = view.getUint16(chunkStart, true);
      if (formatCode === 0xfffe && declaredSize >= 40 && available >= 40) {
        formatCode = view.getUint16(chunkStart + 24, true);
      }
      byteRate = view.getUint32(chunkStart + 8, true);
    } else if (chunkId === "data") {
      dataBytes = declaredSize === 0xffff_ffff ? rf64DataBytes : declaredSize;
      if (dataBytes === null || dataBytes > available) return null;
    }
    if (declaredSize > available || declaredSize === 0xffff_ffff) break;
    offset = chunkStart + declaredSize + (declaredSize % 2);
  }
  return (formatCode === 1 || formatCode === 3) && byteRate > 0 && dataBytes !== null
    ? dataBytes / byteRate
    : null;
}

export async function validateAudioDuration(
  bytes: Uint8Array,
  mimeType: string,
  ffmpegBinary: string | null = ffmpegPath as unknown as string | null,
): Promise<void> {
  if (mimeType.toLowerCase() === "audio/wav" || mimeType.toLowerCase() === "audio/x-wav") {
    const duration = wavDurationSeconds(bytes);
    if (duration !== null) {
      if (duration <= 0) throw new Error("Audio stream contains no samples");
      if (duration > MAX_AUDIO_DURATION_SECONDS) throw new Error("Audio duration exceeds the 8-minute limit");
      return;
    }
  }
  if (!ffmpegBinary) throw new Error("Audio duration validation is unavailable");

  const probeLimitSeconds = MAX_AUDIO_DURATION_SECONDS + 0.05;
  await new Promise<void>((resolve, reject) => {
    const ffmpeg = spawn(ffmpegBinary, [
      "-hide_banner", "-v", "error", "-nostats", "-threads", "1",
      "-progress", "pipe:2", "-i", "pipe:0",
      "-map", "0:a:0", "-t", String(probeLimitSeconds), "-f", "null", "-",
    ], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    };
    const timeout = setTimeout(() => {
      timedOut = true;
      ffmpeg.kill("SIGKILL");
    }, 120_000);

    ffmpeg.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-32_768);
    });
    ffmpeg.stdin.on("error", () => {
      // FFmpeg can close stdin after rejecting an invalid stream; the close
      // handler below reports the validation result without an unhandled EPIPE.
    });
    ffmpeg.on("error", (error: Error) => finish(error));
    ffmpeg.on("close", (code: number | null) => {
      if (timedOut) {
        finish(new Error("Audio duration validation timed out"));
        return;
      }
      if (code !== 0) {
        finish(new Error("Audio stream could not be decoded to validate its duration"));
        return;
      }

      const progressTimes = [...stderr.matchAll(/^out_time_us=(\d+)\s*$/gm)]
        .map((match) => Number(match[1]))
        .filter(Number.isFinite);
      const lastProgress = progressTimes.at(-1);
      if (lastProgress === undefined) {
        finish(new Error("Audio duration could not be determined"));
        return;
      }
      if (lastProgress > MAX_AUDIO_DURATION_SECONDS * 1_000_000) {
        finish(new Error("Audio duration exceeds the 8-minute limit"));
        return;
      }
      finish();
    });
    ffmpeg.stdin.end(bytes);
  });
}

export interface AudioUploadInput {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ValidatedAudioUpload {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export function validateAudioSignature(bytes: Uint8Array, mimeType: string): void {
  const ascii = (start: number, length: number) =>
    Array.from(bytes.subarray(start, start + length), value => String.fromCharCode(value)).join("");
  const mime = mimeType.toLowerCase();
  const frameSync = bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0;
  const matches = mime === "audio/wav" || mime === "audio/x-wav"
    ? bytes.length >= 12 && (ascii(0, 4) === "RIFF" || ascii(0, 4) === "RF64") && ascii(8, 4) === "WAVE"
    : mime === "audio/flac" || mime === "audio/x-flac"
      ? bytes.length >= 4 && ascii(0, 4) === "fLaC"
      : mime === "audio/ogg"
        ? bytes.length >= 4 && ascii(0, 4) === "OggS"
        : mime === "audio/mp4"
          ? bytes.length >= 8 && ascii(4, 4) === "ftyp"
          : mime === "audio/aac"
            ? frameSync && (bytes[1]! & 0xf0) === 0xf0
            : mime === "audio/mpeg" || mime === "audio/mp3"
              ? (bytes.length >= 10 && ascii(0, 3) === "ID3") || frameSync
              : false;
  if (!matches) throw new Error("Audio file signature does not match the declared audio type");
}

export function validateAudioUpload(input: AudioUploadInput): ValidatedAudioUpload {
  const filename = path.basename(input.filename.trim());

  if (!filename || filename === "." || filename === "..") {
    throw new Error("Audio filename is required");
  }

  if (!SUPPORTED_MIME_TYPES.has(input.mimeType.toLowerCase())) {
    throw new Error("Unsupported audio type");
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    throw new Error("Audio file is empty");
  }

  if (input.sizeBytes > MAX_AUDIO_FILE_BYTES) {
    throw new Error("Audio file exceeds the 50 MB limit");
  }

  return {
    filename,
    mimeType: input.mimeType.toLowerCase(),
    sizeBytes: input.sizeBytes,
  };
}
