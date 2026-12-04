import { describe, expect, it } from "vitest";
import { Audio as AudioBox, decode as decodeAudio, encode as encodeAudio } from "audiobox";
import { createRecognitionSample } from "../src/audio/recognition-sample.js";

describe("createRecognitionSample", () => {
  it("creates a 30-second mono 16 kHz WAV entirely in-process", async () => {
    const sampleRate = 44100;
    const source = Float32Array.from({ length: sampleRate * 35 }, (_, i) =>
      0.2 * Math.sin(2 * Math.PI * 440 * i / sampleRate));
    const master = await encodeAudio(new AudioBox([source, source], sampleRate), "wav", { bitDepth: 16 });
    const sample = await createRecognitionSample(master, "audio/wav");
    const decoded = await decodeAudio(sample);

    expect(sample[0]).toBe(0x52);
    expect(sample[1]).toBe(0x49);
    expect(decoded.sampleRate).toBe(16000);
    expect(decoded.channels).toBe(1);
    expect(decoded.duration).toBeCloseTo(30, 3);
  });

  it("honors an already-aborted audit signal without starting decode work", async () => {
    const controller = new AbortController();
    const reason = new Error("AUDIT_SHUTDOWN_DRAIN_TIMEOUT");
    controller.abort(reason);

    await expect(createRecognitionSample(new Uint8Array([1, 2, 3]), "audio/wav", controller.signal))
      .rejects.toBe(reason);
  });
});
