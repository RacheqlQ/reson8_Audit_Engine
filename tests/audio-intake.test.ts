import { describe, expect, it } from "vitest";
import { validateAudioDuration, validateAudioSignature, validateAudioUpload } from "../src/jobs/audio-intake.js";
import { Audio as AudioBox, encode as encodeAudio } from "audiobox";

describe("validateAudioUpload", () => {
  it("accepts an audio file whose decoded duration is exactly eight minutes", async () => {
    const sampleRate = 8000;
    const frames = sampleRate * 8 * 60;
    const dataBytes = frames * 2;
    const wav = Buffer.alloc(44 + dataBytes);
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + dataBytes, 4); wav.write("WAVE", 8);
    wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write("data", 36); wav.writeUInt32LE(dataBytes, 40);
    await expect(validateAudioDuration(wav, "audio/wav")).resolves.toBeUndefined();
  });

  it("rejects a valid WAV whose decoded duration exceeds eight minutes", async () => {
    const sampleRate = 8000;
    const frames = sampleRate * (8 * 60 + 1);
    const dataBytes = frames * 2;
    const wav = Buffer.alloc(44 + dataBytes);
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + dataBytes, 4); wav.write("WAVE", 8);
    wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write("data", 36); wav.writeUInt32LE(dataBytes, 40);
    await expect(validateAudioDuration(wav, "audio/wav"))
      .rejects.toThrow("Audio duration exceeds the 8-minute limit");
  });

  it("validates MP3 duration through the in-process decoder", async () => {
    const sampleRate = 44100;
    const samples = Float32Array.from({ length: sampleRate * 2 }, (_, i) =>
      0.2 * Math.sin(2 * Math.PI * 440 * i / sampleRate));
    const mp3 = await encodeAudio(new AudioBox([samples], sampleRate), "mp3", { bitrate: 128 });
    await expect(validateAudioDuration(mp3, "audio/mpeg")).resolves.toBeUndefined();
  });

  it("accepts AIFF, CAF and AU signatures and MIME types supported by the in-process decoder", () => {
    const cases = [
      { filename: "master.aiff", mime: "audio/aiff", header: "FORM", form: "AIFF" },
      { filename: "master.caf", mime: "audio/caf", header: "caff", form: "" },
      { filename: "master.au", mime: "audio/basic", header: ".snd", form: "" },
    ];
    for (const item of cases) {
      const bytes = new Uint8Array(16);
      for (let i = 0; i < item.header.length; i++) bytes[i] = item.header.charCodeAt(i);
      if (item.form) for (let i = 0; i < item.form.length; i++) bytes[8 + i] = item.form.charCodeAt(i);
      expect(validateAudioUpload({ filename: item.filename, mimeType: item.mime, sizeBytes: bytes.length })).toBeTruthy();
      expect(() => validateAudioSignature(bytes, item.mime)).not.toThrow();
    }
  });

  it("rejects AAC, OGG and M4A until permissive in-process codecs are available", () => {
    for (const mimeType of ["audio/aac", "audio/ogg", "audio/mp4"]) {
      expect(() => validateAudioUpload({ filename: "track.bin", mimeType, sizeBytes: 100 }))
        .toThrow("Unsupported audio type");
    }
  });

  it("accepts supported audio with a valid size and filename", () => {
    expect(
      validateAudioUpload({
        filename: "My Song.wav",
        mimeType: "audio/wav",
        sizeBytes: 4_000_000,
      }),
    ).toEqual({
      filename: "My Song.wav",
      mimeType: "audio/wav",
      sizeBytes: 4_000_000,
    });
  });

  it("accepts FLAC and MP3 uploads", () => {
    expect(validateAudioUpload({ filename: "master.flac", mimeType: "audio/flac", sizeBytes: 1 })).toBeTruthy();
    expect(validateAudioUpload({ filename: "master.mp3", mimeType: "audio/mpeg", sizeBytes: 1 })).toBeTruthy();
  });

  it("rejects unsupported MIME types", () => {
    expect(() =>
      validateAudioUpload({ filename: "track.exe", mimeType: "application/octet-stream", sizeBytes: 100 }),
    ).toThrow("Unsupported audio type");
  });

  it("rejects empty and oversized files", () => {
    expect(() => validateAudioUpload({ filename: "track.wav", mimeType: "audio/wav", sizeBytes: 0 })).toThrow(
      "Audio file is empty",
    );
    expect(() =>
      validateAudioUpload({ filename: "track.wav", mimeType: "audio/wav", sizeBytes: 50 * 1024 * 1024 + 1 }),
    ).toThrow("Audio file exceeds the 50 MB limit");
  });

  it("rejects path traversal and preserves only the basename", () => {
    expect(validateAudioUpload({ filename: "../../secret/track.wav", mimeType: "audio/wav", sizeBytes: 100 }).filename).toBe(
      "track.wav",
    );
  });

  it("rejects missing filenames", () => {
    expect(() => validateAudioUpload({ filename: "", mimeType: "audio/wav", sizeBytes: 100 })).toThrow(
      "Audio filename is required",
    );
  });
});
