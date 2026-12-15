import { randomBytes } from "node:crypto";
import { sha256 } from "./content-hash.js";
import { validateAudioSignature, validateAudioUpload } from "./audio-intake.js";
import { classifyAuditSources } from "./audit-source.js";
import { normalizeDspTrackLinks } from "../providers/dsp/intake.js";

export class DuplicateAuditJobError extends Error {
  constructor() {
    super("This exact audio master has already been submitted to your account. Open Audit History to continue with the existing audit.");
    this.name = "DuplicateAuditJobError";
  }
}

export interface CreateAuditJobInput {
  ownerId: string | null;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  catalogUrl?: string | null;
  catalogUrls?: readonly string[];
}

export interface CreateAuditJobRecord {
  jobId: string;
  reusedExisting: boolean;
  status: "queued" | "processing" | "completed";
  sourceAudioPath?: string | null;
}

export interface CreateAuditJobDependencies {
  ensureProfile?: (ownerId: string) => Promise<void>;
  createJob: (input: { ownerId: string | null; filename: string; mimeType: string; sizeBytes: number; sha256: string; sourceType: "master" | "combined"; catalogUrl: string | null; catalogUrls?: string[]; reportAccessTokenHash: string; }) => Promise<string | CreateAuditJobRecord>;
  createCatalogJob: (input: { ownerId: string | null; catalogUrl: string; catalogUrls?: string[]; sha256: string; reportAccessTokenHash: string }) => Promise<string>;
  uploadMaster: (path: string, bytes: Uint8Array, mimeType: string) => Promise<void>;
  setSourcePath: (jobId: string, path: string) => Promise<void>;
  deleteMaster: (path: string) => Promise<void>;
  deleteJob?: (jobId: string) => Promise<void>;
}

export async function createAuditJob(
  input: CreateAuditJobInput,
  deps: CreateAuditJobDependencies,
) {
  const validated = validateAudioUpload({
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.bytes.byteLength,
  });
  validateAudioSignature(input.bytes, validated.mimeType);
  const digest = await sha256(input.bytes);
  const submittedLinks = input.catalogUrls?.length
    ? normalizeDspTrackLinks(input.catalogUrls).map((link) => link.canonicalUrl)
    : input.catalogUrl?.trim()
      ? normalizeDspTrackLinks([input.catalogUrl]).map((link) => link.canonicalUrl)
      : [];
  const catalogUrl = submittedLinks[0] ?? null;
  const classifiedSource = classifyAuditSources({ hasMaster: true, catalogUrl });
  if (classifiedSource === "dsp_link") throw new Error("A master upload must include a master source");
  const sourceType: "master" | "combined" = classifiedSource;
  const reportAccessToken = randomBytes(32).toString("hex");
  const reportAccessTokenHash = await sha256(new TextEncoder().encode(reportAccessToken));

  const created = await deps.createJob({
    ownerId: input.ownerId,
    filename: validated.filename,
    mimeType: validated.mimeType,
    sizeBytes: validated.sizeBytes,
    sha256: digest,
    sourceType,
    catalogUrl,
    ...(submittedLinks.length ? { catalogUrls: submittedLinks } : {}),
    reportAccessTokenHash,
  });
  const jobId = typeof created === "string" ? created : created.jobId;
  const reusedExisting = typeof created !== "string" && created.reusedExisting;
  const status = typeof created === "string" ? "queued" : created.status;

  const sourceAudioPath = typeof created !== "string" && created.sourceAudioPath
    ? created.sourceAudioPath
    : `${input.ownerId ?? "anonymous"}/${jobId}/${validated.filename}`;

  try {
    await deps.uploadMaster(sourceAudioPath, input.bytes, validated.mimeType);
    await deps.setSourcePath(jobId, sourceAudioPath);
  } catch (error) {
    if (!reusedExisting) {
      try {
        await deps.deleteMaster(sourceAudioPath);
      } catch {
        // Preserve the original pipeline error; cleanup failure is operational telemetry.
      }
      try {
        await deps.deleteJob?.(jobId);
      } catch {
        // Preserve the original pipeline error; cleanup failure is operational telemetry.
      }
    }
    throw error;
  }

  return { jobId, sourceAudioPath, sha256: digest, sourceType, reportAccessToken, status, reusedExisting };
}
