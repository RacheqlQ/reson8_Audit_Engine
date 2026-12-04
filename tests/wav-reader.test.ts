import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodeWav, readWavPcm } from "../src/audio/wav-reader.js";

function wav16(samples: number[], sampleRate = 16_000, channels = 1): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((sample, index) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sample * 32767))), index * 2));
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(channels, 2); fmt.writeUInt32LE(sampleRate, 4);
  fmt.writeUInt32LE(sampleRate * channels * 2, 8); fmt.writeUInt16LE(channels * 2, 12); fmt.writeUInt16LE(16, 14);
  const header = Buffer.alloc(12); header.write("RIFF", 0); header.writeUInt32LE(36 + data.length, 4); header.write("WAVE", 8);
  const chunk = Buffer.alloc(8); chunk.write("fmt ", 0); chunk.writeUInt32LE(fmt.length, 4);
  const dataHeader = Buffer.alloc(8); dataHeader.write("data", 0); dataHeader.writeUInt32LE(data.length, 4);
  return Buffer.concat([header, chunk, fmt, dataHeader, data]);
}

describe("in-process WAV decoder", () => {
  it("decodes interleaved PCM16 without an external process", () => {
    const decoded = decodeWav(wav16([0, .5, -.5, .99], 48_000, 2));
    expect(decoded.sampleRate).toBe(48_000);
    expect(decoded.channels).toBe(2);
    expect(decoded.bitsPerSample).toBe(16);
    expect(decoded.samples.length).toBe(4);
    expect(decoded.samples[1]).toBeCloseTo(.5, 3);
    expect(decoded.samples[2]).toBeCloseTo(-.5, 3);
  });

  it("checks decoded PCM memory against the fixed budget before allocating samples", () => {
    expect(() => decodeWav(wav16([0, .5, -.5, .99]), 4))
      .toThrow("Decoded audio exceeds the 256 MiB PCM limit");
  });

  it("reads an ignored local reference WAV by path", () => {
    const directory = mkdtempSync(join(tmpdir(), "reson8-wav-"));
    try {
      const path = join(directory, "reference.wav");
      writeFileSync(path, wav16([.25, -.25]));
      const decoded = readWavPcm(path);
      expect(decoded.samples.length).toBe(2);
      expect(decoded.samples[0]).toBeCloseTo(.25, 3);
    } finally { rmSync(directory, { recursive: true, force: true }); }
  });

  it("rejects invalid headers and unsupported encodings explicitly", () => {
    expect(() => decodeWav(Buffer.from("not a wave"))).toThrow(/Invalid WAV/i);
    const unsupported = wav16([0]);
    unsupported.writeUInt16LE(6, 20);
    expect(() => decodeWav(unsupported)).toThrow(/Unsupported WAV encoding/i);
  });
});
