import path from "node:path";
import { decode as decodeAudio, LimitExceededError } from "audiobox";
import { MAX_DECODED_PCM_BYTES } from "../audio/decoder.js";

export const MAX_AUDIO_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_DURATION_SECONDS = 8 * 60;

const SUPPORTED_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/flac",
  "audio/x-flac",
  "audio/aiff",
  "audio/x-aiff",
  "audio/caf",
  "audio/x-caf",
  "audio/basic",
  "audio/au",
  "audio/x-au",
]);

/**
 * Decode just far enough to establish a trustworthy duration, entirely in
 * process. The same deterministic codec is used again by the measurement stage.
 */
export async function validateAudioDuration(bytes: Uint8Array, mimeType: string): Promise<void> {
  if (!SUPPORTED_MIME_TYPES.has(mimeType.toLowerCase())) {
    throw new Error("Unsupported audio type");
  }

  try {
    const decoded = await decodeAudio(bytes, {
      limits: {
        maxDecodedBytes: MAX_DECODED_PCM_BYTES,
        maxDurationSeconds: MAX_AUDIO_DURATION_SECONDS,
      },
    });
    if (decoded.frames <= 0) throw new Error("Audio stream contains no samples");
  } catch (error) {
    if (error instanceof Error && error.message === "Audio stream contains no samples") throw error;
    if (error instanceof LimitExceededError) {
      if (error.limit === "maxDurationSeconds") {
        throw new Error("Audio duration exceeds the 8-minute limit");
      }
      if (error.limit === "maxDecodedBytes") {
        throw new Error("Audio decoded size exceeds the in-process memory limit");
      }
    }
    throw new Error("Audio stream could not be decoded to validate its duration");
  }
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
    ? bytes.length >= 12 && (ascii(0, 4) === "RIFF" || ascii(0, 4) === "RF64" || ascii(0, 4) === "BW64") && ascii(8, 4) === "WAVE"
    : mime === "audio/flac" || mime === "audio/x-flac"
      ? bytes.length >= 4 && ascii(0, 4) === "fLaC"
      : mime === "audio/aiff" || mime === "audio/x-aiff"
        ? bytes.length >= 12 && ascii(0, 4) === "FORM" && (ascii(8, 4) === "AIFF" || ascii(8, 4) === "AIFC")
        : mime === "audio/caf" || mime === "audio/x-caf"
          ? bytes.length >= 4 && ascii(0, 4) === "caff"
          : mime === "audio/basic" || mime === "audio/au" || mime === "audio/x-au"
            ? bytes.length >= 4 && ascii(0, 4) === ".snd"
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
