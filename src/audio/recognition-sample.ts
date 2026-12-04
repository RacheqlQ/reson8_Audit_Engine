import { decode as decodeAudio, encode as encodeAudio } from "audiobox";
import { MAX_DECODED_PCM_BYTES } from "./decoder.js";

export async function createRecognitionSample(
  master: Uint8Array,
  _mimeType: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const decoded = await decodeAudio(master, {
    limits: {
      maxDecodedBytes: MAX_DECODED_PCM_BYTES,
      maxDurationSeconds: 8 * 60,
    },
    signal,
  });
  if (decoded.frames <= 0) throw new Error("Audio stream contains no samples");

  const sample = decoded
    .cut({ to: Math.min(30, decoded.duration) })
    .toMono()
    .resample(16_000);
  const wav = await encodeAudio(sample, "wav", { bitDepth: 16, signal });
  signal?.throwIfAborted();
  return wav;
}
