import { createHash } from "node:crypto";
export interface SalamiMetadataRow {
  songId: string;
  title: string;
  artist: string;
  genre: string;
  durationSeconds: number | null;
  annotator1Id: string | null;
  annotator2Id: string | null;
}

export interface SalamiAnnotationEvent {
  timestampSeconds: number;
  rawPayload: string;
  hierarchyCodes: string[];
  upperLayerCodes: string[];
  lowerLayerCodes: string[];
  semanticLabels: string[];
  detailTokens: string[];
}

export interface SalamiParsedAnnotation {
  sourceSha256: string;
  events: SalamiAnnotationEvent[];
}

export interface SalamiImportRecord {
  schema: "reson8.salami-annotation-import";
  schema_version: "1.0.0";
  source: {
    dataset: "SALAMI";
    repository: "https://github.com/DDMAL/salami-data-public";
    annotationLicense: "CC0-1.0";
    attribution: string;
    citationRequested: true;
    importedAt: string | null;
  };
  metadata: SalamiMetadataRow;
  annotators: Array<{
    annotatorIndex: 1 | 2;
    annotatorId: string | null;
    sourceFile: string;
    sourceSha256: string;
    events: SalamiAnnotationEvent[];
  }>;
  additionalAnnotationLayers: Array<{
    sourceFile: "textfile3.txt";
    sourceSha256: string;
    events: SalamiAnnotationEvent[];
    annotatorIdentity: "unknown";
  }>;
  audio: {
    included: false;
    rightsStatus: "separate_and_unverified";
    durationSeconds: number | null;
    exactRecordingMatched: false;
  };
  review: {
    status: "unreviewed";
    independentAnnotatorCount: number | null;
    disagreementsPreserved: true;
  };
  evaluation: {
    eligibleForStrictBenchmark: false;
    reason: string;
  };
}

const SEMANTIC_LABELS = new Set([
  "intro", "verse", "pre-chorus", "pre chorus", "chorus", "hook",
  "post-chorus", "post chorus", "bridge", "interlude", "outro",
  "instrumental", "solo", "breakdown", "build", "drop", "coda",
  "refrain", "silence", "end",
]);

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]!;
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error("Malformed SALAMI metadata CSV: unterminated quoted field.");
  values.push(value);
  return values;
}

export function parseSalamiMetadataCsv(csv: string): SalamiMetadataRow[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]!).map(value => value.trim());
  const index = (name: string) => headers.indexOf(name);
  for (const required of ["SONG_ID", "SONG_TITLE", "ARTIST", "GENRE", "SONG_DURATION"]) {
    if (index(required) < 0) throw new Error("SALAMI metadata missing required column: " + required);
  }
  return lines.slice(1).map((line, rowIndex) => {
    const cells = splitCsvLine(line);
    const songId = cells[index("SONG_ID")]?.trim() ?? "";
    const title = cells[index("SONG_TITLE")]?.trim() ?? "";
    const artist = cells[index("ARTIST")]?.trim() ?? "";
    const genre = cells[index("GENRE")]?.trim() ?? "";
    const durationRaw = cells[index("SONG_DURATION")]?.trim() ?? "";
    const durationSeconds = durationRaw ? Number(durationRaw) : null;
    if (!/^\d+$/.test(songId) || (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0))) {
      throw new Error("Invalid SALAMI metadata row " + (rowIndex + 2) + ".");
    }
    const annotator1Column = index("ANNOTATOR1");
    const annotator2Column = index("ANNOTATOR2");
    return {
      songId, title, artist, genre, durationSeconds,
      annotator1Id: annotator1Column >= 0 ? cells[annotator1Column]?.trim() || null : null,
      annotator2Id: annotator2Column >= 0 ? cells[annotator2Column]?.trim() || null : null,
    };
  });
}

export function parseSalamiAnnotation(text: string, durationSeconds: number | null): SalamiParsedAnnotation {
  if (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) {
    throw new Error("SALAMI duration must be positive and finite when supplied.");
  }
  const events: SalamiAnnotationEvent[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]!;
    if (!line.trim()) continue;
    const separator = line.indexOf("\t");
    if (separator < 1) throw new Error("Invalid SALAMI event at line " + (lineIndex + 1) + ": expected timestamp and tab-separated payload.");
    const timestampRaw = line.slice(0, separator).trim();
    const timestampSeconds = Number(timestampRaw);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(timestampRaw) || !Number.isFinite(timestampSeconds)) {
      throw new Error("Invalid SALAMI timestamp at line " + (lineIndex + 1) + ".");
    }
    if (timestampSeconds < 0) throw new Error("Negative SALAMI timestamp at line " + (lineIndex + 1) + ".");
    if (durationSeconds !== null && timestampSeconds > durationSeconds + 2) {
      throw new Error("SALAMI timestamp exceeds metadata duration at line " + (lineIndex + 1) + ".");
    }
    const rawPayload = line.slice(separator + 1).trim();
    const tokens = rawPayload.split(",").map(token => token.trim()).filter(Boolean);
    const upperLayerCodes = tokens.filter(token => /^[A-Z]$/.test(token));
    const lowerLayerCodes = tokens.filter(token => /^[a-z](?:['′])?$/.test(token));
    const hierarchyCodes = [...upperLayerCodes, ...lowerLayerCodes];
    const semanticLabels = tokens.map(token => token.toLowerCase()).filter(token => SEMANTIC_LABELS.has(token));
    const detailTokens = tokens.filter(token => !hierarchyCodes.includes(token) && !SEMANTIC_LABELS.has(token.toLowerCase()));
    events.push({ timestampSeconds, rawPayload, hierarchyCodes, upperLayerCodes, lowerLayerCodes, semanticLabels, detailTokens });
  }
  for (let index = 1; index < events.length; index += 1) {
    if (events[index]!.timestampSeconds < events[index - 1]!.timestampSeconds) {
      throw new Error("SALAMI events are not chronologically ordered at event " + (index + 1) + ".");
    }
  }
  return { sourceSha256: createHash("sha256").update(text, "utf8").digest("hex"), events };
}

export function buildSalamiImportRecord(input: {
  metadata: SalamiMetadataRow;
  annotations: { textfile1: SalamiParsedAnnotation; textfile2?: SalamiParsedAnnotation; textfile3?: SalamiParsedAnnotation };
  importedAt?: string | null;
}): SalamiImportRecord {
  for (const [name, annotation] of Object.entries(input.annotations)) {
    if (!annotation) continue;
    const last = annotation.events.at(-1)?.timestampSeconds ?? 0;
    if (input.metadata.durationSeconds !== null && last > input.metadata.durationSeconds + 2) {
      throw new Error("SALAMI annotation exceeds metadata duration: " + name);
    }
  }
  const knownAnnotatorIds = [input.metadata.annotator1Id, input.metadata.annotator2Id].filter((id): id is string => !!id);
  const independentAnnotatorCount = input.annotations.textfile2
    ? (knownAnnotatorIds.length === 2 ? new Set(knownAnnotatorIds).size : null)
    : (input.metadata.annotator1Id ? 1 : null);
  return {
    schema: "reson8.salami-annotation-import",
    schema_version: "1.0.0",
    source: {
      dataset: "SALAMI",
      repository: "https://github.com/DDMAL/salami-data-public",
      annotationLicense: "CC0-1.0",
      attribution: "SALAMI dataset; cite Smith et al. (2011), Design and creation of a large-scale database of structural annotations, ISMIR, pp. 555–560.",
      citationRequested: true,
      importedAt: input.importedAt ?? null,
    },
    metadata: input.metadata,
    annotators: [
      { annotatorIndex: 1, annotatorId: input.metadata.annotator1Id, sourceFile: "textfile1.txt", sourceSha256: input.annotations.textfile1.sourceSha256, events: input.annotations.textfile1.events },
      ...(input.annotations.textfile2 ? [{ annotatorIndex: 2 as const, annotatorId: input.metadata.annotator2Id, sourceFile: "textfile2.txt", sourceSha256: input.annotations.textfile2.sourceSha256, events: input.annotations.textfile2.events }] : []),
    ],
    additionalAnnotationLayers: input.annotations.textfile3 ? [{
      sourceFile: "textfile3.txt",
      sourceSha256: input.annotations.textfile3.sourceSha256,
      events: input.annotations.textfile3.events,
      annotatorIdentity: "unknown",
    }] : [],
    audio: {
      included: false,
      rightsStatus: "separate_and_unverified",
      durationSeconds: input.metadata.durationSeconds,
      exactRecordingMatched: false,
    },
    review: {
      status: "unreviewed",
      independentAnnotatorCount,
      disagreementsPreserved: true,
    },
    evaluation: {
      eligibleForStrictBenchmark: false,
      reason: "SALAMI annotations are retained independently; exact audio/version matching, rights review and human adjudication are required before strict detector scoring.",
    },
  };
}
