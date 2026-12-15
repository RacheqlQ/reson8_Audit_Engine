import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { createAuditJob } from "../src/jobs/create-audit-job.js";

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



describe("createAuditJob", () => {
  it("creates an anonymous queued job under the anonymous storage namespace", async () => {
    const calls: string[] = [];
    const result = await createAuditJob(
      {
        ownerId: null,
        filename: "My Song.wav",
        mimeType: "audio/wav",
        bytes: validWavFixture(),
      },
      {
        ensureProfile: async () => {
          calls.push("profile");
        },
        createJob: async (input) => {
          calls.push("job");
          expect(input.ownerId).toBeNull();
          expect(input.sourceType).toBe("master");
          expect(input.catalogUrl).toBeNull();
          expect(input.reportAccessTokenHash).toMatch(/^[a-f0-9]{64}$/);
          expect(input.sha256).toBe(createHash("sha256").update(validWavFixture()).digest("hex"));
          return "job-123";
        },
        createCatalogJob: async () => "catalog-job",
        uploadMaster: async (path) => {
          calls.push("upload");
          expect(path).toBe("anonymous/job-123/My Song.wav");
        },
        setSourcePath: async (jobId, path) => {
          calls.push("path");
          expect(jobId).toBe("job-123");
          expect(path).toBe("anonymous/job-123/My Song.wav");
        },
        deleteMaster: async () => {
          calls.push("delete");
        },
      },
    );

    expect(result).toEqual({
      jobId: "job-123",
      sourceAudioPath: "anonymous/job-123/My Song.wav",
      sha256: expect.any(String),
      sourceType: "master",
      reportAccessToken: expect.any(String),
      status: "queued",
      reusedExisting: false,
    });
    expect(calls).toEqual(["job", "upload", "path"]);
  });

  it("cleans up the database job and uploaded master when storage upload fails", async () => {
    const calls: string[] = [];
    await expect(
      createAuditJob(
        {
          ownerId: null,
          filename: "master.wav",
          mimeType: "audio/wav",
          bytes: validWavFixture(),
        },
        {
          ensureProfile: async () => calls.push("profile"),
          createJob: async () => {
            calls.push("job");
            return "job-123";
          },
          createCatalogJob: async () => "catalog-job",
          uploadMaster: async () => {
            calls.push("upload");
            throw new Error("storage unavailable");
          },
          setSourcePath: async () => calls.push("path"),
          deleteMaster: async () => calls.push("delete-master"),
          deleteJob: async () => calls.push("delete-job"),
        },
      ),
    ).rejects.toThrow("storage unavailable");

    expect(calls).toEqual(["job", "upload", "delete-master", "delete-job"]);
  });

  it("cleans up the uploaded master when finalizing the job fails", async () => {
    const calls: string[] = [];

    await expect(
      createAuditJob(
        {
          ownerId: null,
          filename: "master.wav",
          mimeType: "audio/wav",
          bytes: validWavFixture(),
        },
        {
          ensureProfile: async () => calls.push("profile"),
          createJob: async () => "job-123",
          createCatalogJob: async () => "catalog-job",
          uploadMaster: async () => calls.push("upload"),
          setSourcePath: async () => {
            calls.push("path");
            throw new Error("database unavailable");
          },
          deleteMaster: async () => calls.push("delete-master"),
          deleteJob: async () => calls.push("delete-job"),
        },
      ),
    ).rejects.toThrow("database unavailable");

    expect(calls).toEqual(["upload", "path", "delete-master", "delete-job"]);
  });
  it("normalizes and stores multiple DSP links on one combined master job", async () => {
    let created: any;
    await createAuditJob({
      ownerId: null,
      filename: "combined.wav",
      mimeType: "audio/wav",
      bytes: validWavFixture(),
      catalogUrls: [
        "https://open.spotify.com/track/abc?si=tracking",
        "https://www.deezer.com/track/123?utm_source=campaign",
      ],
    }, {
      createJob: async (input) => { created = input; return "combined-multi-job"; },
      createCatalogJob: async () => { throw new Error("must not create a second job"); },
      uploadMaster: async () => {},
      setSourcePath: async () => {},
      deleteMaster: async () => {},
    });

    expect(created).toMatchObject({
      sourceType: "combined",
      catalogUrl: "https://open.spotify.com/track/abc",
      catalogUrls: ["https://open.spotify.com/track/abc", "https://www.deezer.com/track/123"],
    });
  });

  it("creates one combined job when both master audio and a DSP link are supplied", async () => {
    let created: any;
    const result = await createAuditJob({
      ownerId: null,
      filename: "combined.wav",
      mimeType: "audio/wav",
      bytes: validWavFixture(),
      catalogUrl: "https://open.spotify.com/track/abc",
    }, {
      createJob: async (input) => { created = input; return "combined-job"; },
      createCatalogJob: async () => { throw new Error("must not create a second job"); },
      uploadMaster: async () => {},
      setSourcePath: async () => {},
      deleteMaster: async () => {},
    });

    expect(created).toMatchObject({
      sourceType: "combined",
      catalogUrl: "https://open.spotify.com/track/abc",
      reportAccessTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(result).toMatchObject({ jobId: "combined-job", sourceType: "combined", reportAccessToken: expect.any(String) });
  });


  it("does not delete a reused audit or its existing master when a repeated upload fails", async () => {
    const calls: string[] = [];
    let failure: unknown;
    try {
      await createAuditJob({
        ownerId: "11111111-1111-1111-1111-111111111111",
        filename: "master.wav",
        mimeType: "audio/wav",
        bytes: validWavFixture(),
      }, {
        createJob: async () => ({ jobId: "existing-job", reusedExisting: true, status: "queued" }),
        createCatalogJob: async () => "catalog-job",
        uploadMaster: async () => { calls.push("upload"); throw new Error("temporary storage failure"); },
        setSourcePath: async () => {},
        deleteMaster: async () => { calls.push("delete-master"); },
        deleteJob: async () => { calls.push("delete-job"); },
      });
    } catch (error) { failure = error; }

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe("temporary storage failure");
    expect(calls).toEqual(["upload"]);
  });

  it("returns the existing audit identity and state when the same master is resubmitted", async () => {
    const result = await createAuditJob({
      ownerId: "11111111-1111-1111-1111-111111111111",
      filename: "master.wav",
      mimeType: "audio/wav",
      bytes: validWavFixture(),
    }, {
      createJob: async () => ({ jobId: "existing-job", reusedExisting: true, status: "processing" }),
      createCatalogJob: async () => "catalog-job",
      uploadMaster: async () => {},
      setSourcePath: async () => {},
      refreshAccessToken: async (jobId, tokenHash) => {
        expect(jobId).toBe("existing-job");
        expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
      },
      deleteMaster: async () => {},
    });

    expect(result).toMatchObject({
      jobId: "existing-job",
      status: "processing",
      reusedExisting: true,
      sourceType: "master",
    });
  });

});
