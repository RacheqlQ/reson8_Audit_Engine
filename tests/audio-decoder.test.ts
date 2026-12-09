import { describe, expect, it } from "vitest";
import { Audio as AudioBox, encode as encodeAudio } from "audiobox";
import { createAudioDecoder, MAX_DECODED_PCM_BYTES, parseEbur128Summary, parseFloatPcmWav, validateDecodedPcmSize } from "../src/audio/decoder.js";
import { measureEbuR128 } from "../src/audio/loudness.js";

describe("audio decoder", () => {
  it("accepts the exact 192 MiB decoded PCM boundary", () => {
    expect(() => validateDecodedPcmSize(MAX_DECODED_PCM_BYTES)).not.toThrow();
  });

  it("rejects decoded PCM above 192 MiB and invalid byte counts", () => {
    expect(() => validateDecodedPcmSize(MAX_DECODED_PCM_BYTES + 4)).toThrow("Decoded audio exceeds the 192 MiB PCM limit");
    expect(() => validateDecodedPcmSize(-1)).toThrow("Decoded audio exceeds the 192 MiB PCM limit");
    expect(() => validateDecodedPcmSize(Number.POSITIVE_INFINITY)).toThrow("Decoded audio exceeds the 192 MiB PCM limit");
  });
  it("decodes audio into mono 44.1kHz float PCM and reports duration", async () => {
    const decoder = createAudioDecoder(async () => {
      return new Float32Array([0, 0.5, -0.5, 0]);
    });

    const result = await decoder.decode(new Uint8Array([1, 2, 3]));

    expect(result.sampleRate).toBe(44100);
    expect(result.channels).toBe(1);
    expect(result.samples).toEqual(new Float32Array([0, 0.5, -0.5, 0]));
  });

  it("preserves decoded source sample rate and channel count from float WAV headers", () => {
    const buffer = Buffer.alloc(60);
    buffer.write("RIFF", 0); buffer.writeUInt32LE(52, 4); buffer.write("WAVE", 8);
    buffer.write("fmt ", 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(3, 20);
    buffer.writeUInt16LE(2, 22); buffer.writeUInt32LE(48000, 24); buffer.writeUInt32LE(384000, 28);
    buffer.writeUInt16LE(8, 32); buffer.writeUInt16LE(32, 34);
    buffer.write("data", 36); buffer.writeUInt32LE(16, 40);
    [0.25, -0.25, 0.5, -0.5].forEach((value, index) => buffer.writeFloatLE(value, 44 + index * 4));
    const decoded = parseFloatPcmWav(buffer);
    expect(decoded.sampleRate).toBe(48000);
    expect(decoded.channels).toBe(2);
    expect([...decoded.samples]).toEqual([0.25, -0.25, 0.5, -0.5]);
    expect(decoded.samples.buffer).toBe(buffer.buffer);
  });

  it("decodes an uploaded PCM WAV in-process without invoking FFmpeg", async () => {
    const sampleRate = 48000, channels = 2, frames = sampleRate * 2;
    const dataBytes = frames * channels * 2;
    const wav = Buffer.alloc(44 + dataBytes);
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + dataBytes, 4); wav.write("WAVE", 8);
    wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(channels, 22); wav.writeUInt32LE(sampleRate, 24);
    wav.writeUInt32LE(sampleRate * channels * 2, 28); wav.writeUInt16LE(channels * 2, 32);
    wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(dataBytes, 40);
    for (let frame = 0; frame < frames; frame++) {
      const sample = Math.round(Math.sin(2 * Math.PI * 440 * frame / sampleRate) * 0.2 * 32767);
      wav.writeInt16LE(sample, 44 + frame * 4);
      wav.writeInt16LE(Math.round(sample * 0.8), 46 + frame * 4);
    }
    const decoded = await createAudioDecoder().decode(wav);
    expect(decoded.sampleRate).toBe(sampleRate);
    expect(decoded.channels).toBe(channels);
    expect(decoded.samples.length).toBe(frames * channels);
    expect(decoded.loudnessLufs).not.toBeNull();
    expect(decoded.loudnessLufs!).toBeGreaterThan(-30);
    expect(decoded.loudnessLufs!).toBeLessThan(-5);
    expect(decoded.loudnessRangeLu).toBeNull();
    expect(decoded.truePeakDbfs).toBeNull();
  });

  it("rejects unknown input with a typed format-detection error", async () => {
    await expect(createAudioDecoder().decode(new Uint8Array([1, 2, 3])))
      .rejects.toThrow("Could not identify this audio format from its contents");
  });

  const sourceAudio = () => {
    const sampleRate = 44100;
    const left = Float32Array.from({ length: sampleRate * 2 }, (_, i) =>
      0.2 * Math.sin(2 * Math.PI * 440 * i / sampleRate) +
      0.05 * Math.sin(2 * Math.PI * 880 * i / sampleRate));
    const right = Float32Array.from({ length: sampleRate * 2 }, (_, i) =>
      0.18 * Math.sin(2 * Math.PI * 330 * i / sampleRate));
    return new AudioBox([left, right], sampleRate);
  };

  it("decodes MP3 CBR stereo in-process into the shared interleaved PCM shape", async () => {
    const source = sourceAudio();
    const bytes = await encodeAudio(source, "mp3", { bitrate: 192 });
    const decoded = await createAudioDecoder().decode(bytes);
    expect(decoded.sampleRate).toBe(44100);
    expect(decoded.channels).toBe(2);
    expect(decoded.samples.length).toBe(source.frames * 2);
    expect(decoded.samples.some((sample) => Math.abs(sample) > 0.01)).toBe(true);
  });

  it("decodes lossless FLAC stereo without changing PCM sample values", async () => {
    const source = sourceAudio();
    const bytes = await encodeAudio(source, "flac", { bitDepth: 24 });
    const decoded = await createAudioDecoder().decode(bytes);
    expect(decoded.sampleRate).toBe(source.sampleRate);
    expect(decoded.channels).toBe(source.channels);
    expect(decoded.samples.length).toBe(source.frames * source.channels);
    const expected = source.toInterleaved();
    let maxError = 0;
    for (let i = 0; i < expected.length; i++) {
      maxError = Math.max(maxError, Math.abs(decoded.samples[i]! - expected[i]!));
    }
    expect(maxError).toBeLessThan(0.000001);
  });

  it("decodes AIFF, CAF and AU containers through the same in-process adapter", async () => {
    const source = sourceAudio();
    const fixtures = [
      { name: "AIFF", bytes: await encodeAudio(source, "aiff") },
      { name: "CAF", bytes: await encodeAudio(source, "caf") },
      { name: "AU", bytes: await encodeAudio(source, "au") },
    ];
    for (const fixture of fixtures) {
      const decoded = await createAudioDecoder().decode(fixture.bytes);
      expect(decoded.sampleRate, fixture.name).toBe(source.sampleRate);
      expect(decoded.channels, fixture.name).toBe(source.channels);
      expect(decoded.samples.length, fixture.name).toBe(source.frames * source.channels);
    }
  });

  it("rejects OGG/Opus and M4A/AAC explicitly instead of invoking a fallback process", async () => {
    const ogg = new Uint8Array(16);
    ogg.set([0x4f, 0x67, 0x67, 0x53]);
    const m4a = new Uint8Array(16);
    m4a.set([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70]);
    await expect(createAudioDecoder().decode(ogg)).rejects.toThrow(/Ogg/);
    await expect(createAudioDecoder().decode(m4a)).rejects.toThrow(/MP4\/M4A/);
  });

  it("measures integrated loudness from stereo PCM using EBU R128 gating", () => {
    const sampleRate = 48000, frames = sampleRate * 4;
    const samples = new Float32Array(frames * 2);
    for (let frame = 0; frame < frames; frame++) {
      const sample = 0.2 * Math.sin(2 * Math.PI * 440 * frame / sampleRate);
      samples[frame * 2] = sample;
      samples[frame * 2 + 1] = sample;
    }
    const measured = measureEbuR128(samples, sampleRate, 2);
    expect(measured.integratedLufs).not.toBeNull();
    expect(measured.integratedLufs!).toBeGreaterThan(-20);
    expect(measured.integratedLufs!).toBeLessThan(-10);
    expect(measured.loudnessRangeLu).not.toBeNull();
    expect(measured.loudnessRangeLu!).toBeLessThan(1);
  });

  it("abstains on silence and unknown multichannel layouts instead of fabricating LUFS", () => {
    expect(measureEbuR128(new Float32Array(48000), 48000, 1)).toEqual({
      integratedLufs: null, loudnessRangeLu: null,
    });
    expect(measureEbuR128(new Float32Array(48000 * 6), 48000, 6)).toEqual({
      integratedLufs: null, loudnessRangeLu: null,
    });
  });

  it("extracts EBU R128 integrated loudness, loudness range and true peak", () => {
    const summary = parseEbur128Summary([
      "frame I: -70.0 LUFS", "frame I: -15.4 LUFS", "Integrated loudness:", "I: -12.3 LUFS", "Threshold: -22.4 LUFS", "",
      "Loudness range:", "LRA: 4.2 LU", "", "True peak:", "Peak: -1.1 dBFS",
    ].join("\n"));
    expect(summary).toEqual({ loudnessLufs: -12.3, loudnessRangeLu: 4.2, truePeakDbfs: -1.1 });
  });

});
