import path from "node:path";

export const MAX_AUDIO_FILE_BYTES = 50 * 1024 * 1024;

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
