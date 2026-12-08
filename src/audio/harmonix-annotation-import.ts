import { createHash } from "node:crypto";

export interface HarmonixMetadataRow {
  file: string;
  title: string;
  artist: string;
  release: string;
  durationSeconds: number | null;
  bpm: number | null;
  genre: string;
  musicBrainzId: string | null;
  acoustidId: string | null;
}

export interface HarmonixBoundary {
  timestampSeconds: number;
  labelRaw: string;
}

export interface HarmonixSegment {
  labelRaw: string;
  role: string | null;
  startSeconds: number;
  endSeconds: number | null;
  occurrenceIndex: number;
}

export interface HarmonixParsedSegments {
  sourceSha256: string;
  boundaries: HarmonixBoundary[];
  segments: HarmonixSegment[];
}

export interface HarmonixImportRecord {
  schema: "reson8.harmonix-annotation-import";
  schema_version: "1.0.0";
  source: {
    dataset: "The Harmonix Set";
    repository: "https://github.com/urinieto/harmonixset";
    annotationLicense: "MIT";
    citation: string;
    importedAt: null;
  };
  metadata: HarmonixMetadataRow;
  segmentFileSha256: string;
  boundaries: HarmonixBoundary[];
  segments: HarmonixSegment[];
  audio: {
    included: false;
    rightsStatus: "separate_and_unverified";
    exactRecordingMatched: false;
    spectrogramsIncluded: false;
  };
  review: { status: "unreviewed"; independentAnnotationCount: 1 };
  evaluation: { eligibleForStrictBenchmark: false; reason: string };
}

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
  if (quoted) throw new Error("Malformed Harmonix metadata CSV: unterminated quoted field.");
  values.push(value);
  return values;
}

export function parseHarmonixMetadataCsv(csv: string): HarmonixMetadataRow[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]!).map(value => value.trim());
  const index = (name: string) => headers.indexOf(name);
  for (const required of ["File", "Title", "Artist", "Release", "Duration", "BPM", "Genre", "MusicBrainz Id", "Acoustid Id"]) {
    if (index(required) < 0) throw new Error("Harmonix metadata missing required column: " + required);
  }
  return lines.slice(1).map((line, rowIndex) => {
    const cells = splitCsvLine(line);
    const value = (name: string) => cells[index(name)]?.trim() ?? "";
    const durationRaw = value("Duration");
    const bpmRaw = value("BPM");
    const durationSeconds = durationRaw ? Number(durationRaw) : null;
    const bpm = bpmRaw ? Number(bpmRaw) : null;
    const file = value("File");
    if (!/^\d{4}_[a-z0-9]+$/i.test(file) ||
        (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) ||
        (bpm !== null && (!Number.isFinite(bpm) || bpm <= 0))) {
      throw new Error("Invalid Harmonix metadata row " + (rowIndex + 2) + ".");
    }
    return {
      file,
      title: value("Title"),
      artist: value("Artist"),
      release: value("Release"),
      durationSeconds,
      bpm,
      genre: value("Genre"),
      musicBrainzId: value("MusicBrainz Id") || null,
      acoustidId: value("Acoustid Id") || null,
    };
  });
}

const ROLE_LABELS = new Set([
  "intro", "verse", "pre-chorus", "pre chorus", "chorus", "post-chorus",
  "post chorus", "bridge", "interlude", "outro", "instrumental", "solo",
  "breakdown", "build", "drop", "hook", "refrain", "break",
]);

export function parseHarmonixSegments(text: string, durationSeconds: number | null): HarmonixParsedSegments {
  if (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) {
    throw new Error("Harmonix duration must be positive and finite when supplied.");
  }
  const boundaries: HarmonixBoundary[] = [];
  for (const [index, line] of text.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const match = line.trim().match(/^((?:\d+(?:\.\d*)?|\.\d+))\s+(.+)$/);
    if (!match) throw new Error("Invalid Harmonix boundary timestamp or label at line " + (index + 1) + ".");
    const timestampSeconds = Number(match[1]);
    const labelRaw = match[2]!.trim();
    if (!Number.isFinite(timestampSeconds) || timestampSeconds < 0 || !labelRaw) {
      throw new Error("Invalid Harmonix boundary at line " + (index + 1) + ".");
    }
    if (durationSeconds !== null && timestampSeconds > durationSeconds + 2) {
      throw new Error("Harmonix boundary exceeds metadata duration at line " + (index + 1) + ".");
    }
    if (boundaries.length && timestampSeconds < boundaries[boundaries.length - 1]!.timestampSeconds) {
      throw new Error("Harmonix boundaries are not chronologically ordered at line " + (index + 1) + ".");
    }
    boundaries.push({ timestampSeconds, labelRaw });
  }
  if (!boundaries.length) throw new Error("Harmonix segment annotation is empty.");
  const occurrences = new Map<string, number>();
  const segments = boundaries.flatMap((boundary, index) => {
    if (boundary.labelRaw.toLowerCase() === "end") return [];
    const normalized = boundary.labelRaw.trim().toLowerCase();
    const role = ROLE_LABELS.has(normalized) ? normalized.replace("pre chorus", "pre-chorus").replace("post chorus", "post-chorus") : null;
    const occurrenceIndex = (occurrences.get(role ?? normalized) ?? 0) + 1;
    occurrences.set(role ?? normalized, occurrenceIndex);
    const nextBoundary = boundaries[index + 1];
    return [{
      labelRaw: boundary.labelRaw,
      role,
      startSeconds: boundary.timestampSeconds,
      endSeconds: nextBoundary?.timestampSeconds ?? durationSeconds,
      occurrenceIndex,
    }];
  });
  return {
    sourceSha256: createHash("sha256").update(text, "utf8").digest("hex"),
    boundaries,
    segments,
  };
}

export function buildHarmonixImportRecord(input: {
  metadata: HarmonixMetadataRow;
  parsed: HarmonixParsedSegments;
}): HarmonixImportRecord {
  if (input.parsed.segments.some(segment =>
    segment.endSeconds !== null && segment.endSeconds <= segment.startSeconds)) {
    throw new Error("Harmonix segment interval must have positive duration.");
  }
  return {
    schema: "reson8.harmonix-annotation-import",
    schema_version: "1.0.0",
    source: {
      dataset: "The Harmonix Set",
      repository: "https://github.com/urinieto/harmonixset",
      annotationLicense: "MIT",
      citation: "Nieto, O., McCallum, M., Davies, M. E. P., Robertson, A., Stark, A., and Egozy, E. (2019). The Harmonix Set: Beats, Downbeats, and Functional Segment Annotations of Western Popular Music. Proceedings of the 20th ISMIR Conference.",
      importedAt: null,
    },
    metadata: input.metadata,
    segmentFileSha256: input.parsed.sourceSha256,
    boundaries: input.parsed.boundaries,
    segments: input.parsed.segments,
    audio: {
      included: false,
      rightsStatus: "separate_and_unverified",
      exactRecordingMatched: false,
      spectrogramsIncluded: false,
    },
    review: { status: "unreviewed", independentAnnotationCount: 1 },
    evaluation: {
      eligibleForStrictBenchmark: false,
      reason: "Exact recording/version matching, separate audio-rights clearance and human review are required before strict benchmark scoring.",
    },
  };
}
