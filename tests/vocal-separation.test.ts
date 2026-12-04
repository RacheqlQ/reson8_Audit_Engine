import { describe, expect, it } from "vitest";
import { separateVocalsFromPcm } from "../src/audio/vocal-separation.js";

describe("legacy vocal separation compatibility", () => {
  it("never downloads or loads a neural model and returns explicit unavailable provenance", async () => {
    const result = await separateVocalsFromPcm(new Float32Array(8000), 8000, 1);
    expect(result.status).toBe("unavailable");
    expect(result.voicePresence).toBe("uncertain");
    expect(result.reason).toMatch(/Neural stem separation is disabled/i);
    expect(result.pitch.medianHz).toBeNull();
  });

  it("honours cancellation without starting a worker or model load", async () => {
    const controller = new AbortController();
    controller.abort(new Error("cancelled"));
    await expect(separateVocalsFromPcm(new Float32Array(8), 8000, 1, controller.signal))
      .rejects.toThrow("cancelled");
  });
});
