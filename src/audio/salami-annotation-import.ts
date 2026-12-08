export type SalamiLayer = "functions" | "uppercase" | "lowercase";

export interface SalamiSegment {
  startSeconds: number;
  endSeconds: number;
  label: string;
  layer: SalamiLayer;
}
export interface SalamiAnnotatorAnnotation {
  songId: string;
  annotatorId: string;
  annotatorFile: string;
  segments: Record<SalamiLayer, SalamiSegment[]>;
}
export interface SalamiTrackMetadata {
  songId: string; title: string; artist: string; durationSeconds: number;
  broadGenre?: string; genre?: string;
}
export interface SalamiTrackAnnotations {
  source: "SALAMI"; sourceVersion: "2.0"; license: "CC0-1.0";
  attributionRequested: true; metadata: SalamiTrackMetadata;
  annotators: SalamiAnnotatorAnnotation[];
  benchmarkEligible: false; eligibilityReason: string;
}

export function parseSalamiLayer(text: string, durationSeconds: number, layer: SalamiLayer): SalamiSegment[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error("SALAMI durationSeconds must be positive.");
  const points: Array<{ time: number; label: string; line: number }> = [];
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line) continue;
    const columns = line.split(/\t+/, 2);
    if (columns.length !== 2) throw new Error("Invalid SALAMI " + layer + " row at line " + (index + 1) + ".");
    const time = Number(columns[0]);
    const label = columns[1]!.trim();
    if (!Number.isFinite(time) || time < 0 || time > durationSeconds) throw new Error("Invalid SALAMI timestamp at line " + (index + 1) + ".");
    if (!label) throw new Error("Missing SALAMI label at line " + (index + 1) + ".");
    points.push({ time, label, line: index + 1 });
  }
  points.sort((a, b) => a.time - b.time || a.line - b.line);
  const unique: typeof points = [];
  for (const point of points) {
    if (unique.at(-1)?.time === point.time) unique[unique.length - 1] = point;
    else unique.push(point);
  }
  const segments: SalamiSegment[] = [];
  for (let i = 0; i < unique.length; i += 1) {
    const point = unique[i]!;
    const endSeconds = Math.min(unique[i + 1]?.time ?? durationSeconds, durationSeconds);
    if (point.label.toLowerCase() === "end" || endSeconds <= point.time) continue;
    segments.push({ startSeconds: point.time, endSeconds, label: point.label, layer });
  }
  return segments;
}

export function importSalamiTrack(input: {
  metadata: SalamiTrackMetadata;
  annotators: Array<{ annotatorId: string; annotatorFile: string; functions: string; uppercase: string; lowercase: string }>;
}): SalamiTrackAnnotations {
  const m = input.metadata;
  if (!m.songId.trim() || !m.title.trim() || !m.artist.trim()) throw new Error("SALAMI metadata requires songId, title and artist.");
  if (!Number.isFinite(m.durationSeconds) || m.durationSeconds <= 0) throw new Error("SALAMI metadata requires a positive duration.");
  if (!input.annotators.length) throw new Error("At least one SALAMI annotator file is required.");
  const withoutSilence = (items: SalamiSegment[]) => items.filter(s => s.label.toLowerCase() !== "silence" && s.label.trim() !== "");
  return {
    source: "SALAMI", sourceVersion: "2.0", license: "CC0-1.0", attributionRequested: true,
    metadata: m,
    annotators: input.annotators.map(a => ({
      songId: m.songId, annotatorId: a.annotatorId, annotatorFile: a.annotatorFile,
      segments: {
        functions: withoutSilence(parseSalamiLayer(a.functions, m.durationSeconds, "functions")),
        uppercase: withoutSilence(parseSalamiLayer(a.uppercase, m.durationSeconds, "uppercase")),
        lowercase: withoutSilence(parseSalamiLayer(a.lowercase, m.durationSeconds, "lowercase")),
      },
    })),
    benchmarkEligible: false,
    eligibilityReason: "Imported annotations remain source references. Human approval, lawful internal-evaluation audio rights and matching audio SHA-256 are required before benchmark use.",
  };
}
