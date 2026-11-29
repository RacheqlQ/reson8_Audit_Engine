import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";

function validWavFixture(): Uint8Array {
  const buffer = new Uint8Array(46);
  const view = new DataView(buffer.buffer);
  const write = (text: string, offset: number) => {
    for (let index = 0; index < text.length; index++) buffer[offset + index] = text.charCodeAt(index);
  };
  write("RIFF", 0); view.setUint32(4, 38, true); write("WAVE", 8);
  write("fmt ", 12); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, 44100, true); view.setUint32(28, 88200, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write("data", 36); view.setUint32(40, 2, true); view.setInt16(44, 0, true);
  return buffer;
}

describe("combined audit intake route", () => {
  it("stores the master and DSP URL on one combined job", async () => {
    let created: any;
    const app = buildServer({
      createJobDependencies: () => ({
        createJob: async (input: any) => { created = input; return "combined-job"; },
        createCatalogJob: async () => { throw new Error("a second DSP-only job must not be created"); },
        uploadMaster: async () => {},
        setSourcePath: async () => {},
        deleteMaster: async () => {},
      }),
      getAuditStatus: async () => ({ jobId: "combined-job", status: "queued" as const, currentStepIndex: 0, full: { available: false } }),
      getAuditReport: async () => { throw new Error("not used"); },
    } as any);

    const response = await app.inject({
      method: "POST",
      url: "/v1/audits",
      headers: {
        "content-type": "audio/wav",
        "x-audio-filename": "master.wav",
        "x-catalog-url": "https://open.spotify.com/track/abc",
      },
      payload: Buffer.from(validWavFixture()),
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ jobId: "combined-job", sourceType: "combined" });
    expect(created).toMatchObject({
      sourceType: "combined",
      catalogUrl: "https://open.spotify.com/track/abc",
    });
    await app.close();
  });
});
