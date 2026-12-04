import { readFileSync } from "node:fs";

export interface DecodedWav {
  samples: Float32Array;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  encoding: "pcm" | "float";
}

/** Decode interleaved RIFF/WAVE PCM or IEEE-float samples without spawning a process. */
export function decodeWav(buffer: Buffer, maxDecodedPcmBytes = 256 * 1024 * 1024): DecodedWav {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Invalid WAV: expected RIFF/WAVE header.");
  }
  let offset = 12, formatCode = 0, channels = 0, sampleRate = 0, bitsPerSample = 0;
  let dataOffset = -1, dataLength = 0;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const start = offset + 8, end = Math.min(buffer.length, start + chunkSize);
    if (chunkId === "fmt ") {
      if (chunkSize < 16 || end - start < 16) throw new Error("Invalid WAV: truncated fmt chunk.");
      formatCode = buffer.readUInt16LE(start);
      channels = buffer.readUInt16LE(start + 2);
      sampleRate = buffer.readUInt32LE(start + 4);
      bitsPerSample = buffer.readUInt16LE(start + 14);
      if (formatCode === 0xfffe && chunkSize >= 40 && end - start >= 40) formatCode = buffer.readUInt16LE(start + 24);
    } else if (chunkId === "data" && dataOffset < 0) {
      dataOffset = start; dataLength = end - start;
    }
    offset = start + chunkSize + (chunkSize % 2);
  }
  if (!channels || !sampleRate || dataOffset < 0) throw new Error("Invalid WAV: missing format or data chunk.");
  const encoding = formatCode === 1 ? "pcm" : formatCode === 3 ? "float" : null;
  if (!encoding) throw new Error("Unsupported WAV encoding: expected PCM or IEEE float.");
  if (![8, 16, 24, 32, 64].includes(bitsPerSample) || (encoding === "float" && bitsPerSample !== 32 && bitsPerSample !== 64)) {
    throw new Error("Unsupported WAV bit depth.");
  }
  const bytesPerSample = bitsPerSample / 8, frameBytes = channels * bytesPerSample;
  const frameCount = Math.floor(dataLength / frameBytes);
  if (!frameCount) throw new Error("Invalid WAV: no complete audio frames.");
  const decodedPcmBytes = frameCount * channels * Float32Array.BYTES_PER_ELEMENT;
  if (!Number.isSafeInteger(decodedPcmBytes) || decodedPcmBytes > maxDecodedPcmBytes) {
    throw new Error("Decoded audio exceeds the 256 MiB PCM limit");
  }
  const samples = new Float32Array(frameCount * channels);
  for (let index = 0; index < samples.length; index++) {
    const at = dataOffset + index * bytesPerSample;
    let value: number;
    if (encoding === "float" && bitsPerSample === 32) value = buffer.readFloatLE(at);
    else if (encoding === "float") value = buffer.readDoubleLE(at);
    else if (bitsPerSample === 8) value = (buffer.readUInt8(at) - 128) / 128;
    else if (bitsPerSample === 16) value = buffer.readInt16LE(at) / 32768;
    else if (bitsPerSample === 24) {
      let integer = buffer.readUIntLE(at, 3);
      if (integer & 0x800000) integer -= 0x1000000;
      value = integer / 8388608;
    } else if (bitsPerSample === 32) value = buffer.readInt32LE(at) / 2147483648;
    else throw new Error("Unsupported WAV bit depth.");
    samples[index] = Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
  }
  return { samples, sampleRate, channels, bitsPerSample, encoding };
}
export function readWavPcm(path: string): DecodedWav {
  return decodeWav(readFileSync(path));
}
