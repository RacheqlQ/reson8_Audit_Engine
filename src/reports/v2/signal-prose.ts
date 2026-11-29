export type TimedInterval = { startSeconds: number; endSeconds: number };
export type TimedSection = { label: string; startSeconds: number; endSeconds: number; [key: string]: unknown };

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function coalesceVocalIntervals(
  source: unknown,
  durationSeconds: number,
  mergeGapSeconds = 1.5,
  maxPhrases = 8,
): TimedInterval[] {
  if (!Array.isArray(source) || !finite(durationSeconds) || durationSeconds <= 0) return [];
  const intervals = source.map((item) => item as Record<string, unknown>)
    .filter((item) => item && finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
    .map((item) => ({
      startSeconds: Math.max(0, Math.min(durationSeconds, item.startSeconds as number)),
      endSeconds: Math.max(0, Math.min(durationSeconds, item.endSeconds as number)),
    }))
    .filter((item) => item.endSeconds > item.startSeconds)
    .sort((a, b) => a.startSeconds - b.startSeconds || a.endSeconds - b.endSeconds);
  const merged: TimedInterval[] = [];
  for (const interval of intervals) {
    const previous = merged.at(-1);
    if (previous && interval.startSeconds - previous.endSeconds <= Math.max(0, mergeGapSeconds)) {
      previous.endSeconds = Math.max(previous.endSeconds, interval.endSeconds);
    } else merged.push({ ...interval });
  }
  const limit = Math.max(1, Math.floor(maxPhrases));
  while (merged.length > limit) {
    let closest = 0;
    let gap = Infinity;
    for (let i = 0; i < merged.length - 1; i++) {
      const nextGap = merged[i + 1]!.startSeconds - merged[i]!.endSeconds;
      if (nextGap < gap) { gap = nextGap; closest = i; }
    }
    merged[closest]!.endSeconds = merged[closest + 1]!.endSeconds;
    merged.splice(closest + 1, 1);
  }
  return merged;
}

const labelPriority = (label: string): number => {
  const value = label.toLowerCase();
  if (/final chorus|final hook/.test(value)) return 8;
  if (/chorus|hook/.test(value)) return 7;
  if (/bridge|breakdown/.test(value)) return 6;
  if (/pre-chorus|pre-hook/.test(value)) return 5;
  if (/verse/.test(value)) return 4;
  if (/intro/.test(value)) return 3;
  if (/outro/.test(value)) return 2;
  if (/instrumental|solo|loop/.test(value)) return 1;
  return 0;
};

export function normalizeArrangementSections(
  source: unknown,
  durationSeconds: number,
  minSectionSeconds = 10,
  maxSections = 9,
): TimedSection[] {
  if (!Array.isArray(source) || !finite(durationSeconds) || durationSeconds <= 0) return [];
  const sorted = source.map((item) => item as Record<string, unknown>)
    .filter((item) => item && finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
    .map((item) => ({
      ...item,
      label: typeof item.label === "string" && item.label.trim() ? item.label.trim() : "Arrangement",
      startSeconds: Math.max(0, Math.min(durationSeconds, item.startSeconds as number)),
      endSeconds: Math.max(0, Math.min(durationSeconds, item.endSeconds as number)),
    }))
    .filter((item) => item.endSeconds > item.startSeconds)
    .sort((a, b) => a.startSeconds - b.startSeconds);
  const contiguous: TimedSection[] = [];
  for (const item of sorted) {
    const previous = contiguous.at(-1);
    if (previous && item.startSeconds < previous.endSeconds) item.startSeconds = previous.endSeconds;
    if (item.endSeconds <= item.startSeconds) continue;
    if (previous && previous.label.toLowerCase() === item.label.toLowerCase()) {
      previous.endSeconds = item.endSeconds;
    } else contiguous.push({ ...item });
  }
  for (let i = 0; i < contiguous.length && contiguous.length > 1;) {
    const item = contiguous[i]!;
    if (item.endSeconds - item.startSeconds >= minSectionSeconds) { i++; continue; }
    if (i > 0) {
      const previous = contiguous[i - 1]!;
      if (labelPriority(item.label) > labelPriority(previous.label)) previous.label = item.label;
      previous.endSeconds = item.endSeconds;
      contiguous.splice(i, 1);
    } else {
      const next = contiguous[i + 1]!;
      if (labelPriority(item.label) > labelPriority(next.label)) next.label = item.label;
      next.startSeconds = item.startSeconds;
      contiguous.splice(i, 1);
    }
  }
  const limit = Math.max(1, Math.floor(maxSections));
  while (contiguous.length > limit) {
    let selected = 0;
    let shortest = Infinity;
    for (let i = 0; i < contiguous.length - 1; i++) {
      const length = contiguous[i]!.endSeconds - contiguous[i]!.startSeconds;
      if (length < shortest) { shortest = length; selected = i; }
    }
    const left = contiguous[selected]!;
    const right = contiguous[selected + 1]!;
    if (labelPriority(right.label) > labelPriority(left.label)) left.label = right.label;
    left.endSeconds = right.endSeconds;
    contiguous.splice(selected + 1, 1);
  }
  if (contiguous.length) {
    contiguous[0]!.startSeconds = 0;
    contiguous[contiguous.length - 1]!.endSeconds = durationSeconds;
  }
  return contiguous.map((item, index) => ({ ...item, index: index + 1 }));
}

export function formatSignalTime(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}

export function completeSentence(value: string, maxLength = 180): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  const firstSentence = clean.match(/^.{1,}[.!?](?=\s|$)/)?.[0];
  if (firstSentence && firstSentence.length <= maxLength) return firstSentence;
  const candidate = clean.slice(0, Math.max(1, maxLength - 1));
  const boundary = candidate.lastIndexOf(" ");
  const excerpt = (boundary > Math.floor(maxLength * 0.55) ? candidate.slice(0, boundary) : candidate).trim();
  return excerpt.replace(/[,:;\s-]+$/, "") + ".";
}

export type SignalContext = { tempo: string | null; key: string | null; agreement: string | null };

export function measuredSignalContext(audio: Record<string, unknown>, tonal: Record<string, unknown>): SignalContext {
  const rhythm = (audio.rhythmFeatures && typeof audio.rhythmFeatures === "object" ? audio.rhythmFeatures : {}) as Record<string, unknown>;
  const verdict = (rhythm.tempoVerdict && typeof rhythm.tempoVerdict === "object" ? rhythm.tempoVerdict : {}) as Record<string, unknown>;
  const rawTempo = [audio.tempoCandidateBpm, verdict.primary_candidate_bpm, audio.bpm, rhythm.bpm]
    .find((value) => finite(value) && value >= 40 && value <= 220);
  const tempo = finite(rawTempo) ? rawTempo.toFixed(1) + " BPM candidate tempo" : null;
  const status = typeof tonal.status === "string" ? tonal.status : "";
  const tonic = typeof tonal.tonic === "string" ? tonal.tonic : "";
  const mode = typeof tonal.mode === "string" ? tonal.mode : "";
  const key = status === "PROVISIONAL" && tonic && mode ? "provisional " + tonic + " " + mode + " tonal center" : null;
  const agreementValue = [tonal.windowAgreement, audio.keySegmentAgreement, (audio.harmonicFeatures as Record<string, unknown> | undefined)?.segmentAgreement]
    .find((value) => finite(value) && value >= 0 && value <= 1);
  const agreement = finite(agreementValue) ? Math.round(agreementValue * 100) + "% window agreement" : null;
  return { tempo, key, agreement };
}

export function normalizeSignalConsistencyText(value: string, context: SignalContext): string {
  let result = value;
  const measured = [context.tempo, context.key ? context.key + (context.agreement ? " (" + context.agreement + ")" : "") : null]
    .filter((item): item is string => Boolean(item)).join(" and ");
  if (measured) {
    result = result
      .replace(/Tempo and (?:reliability|rhythm)(?: metrics| readings)? could not be (?:fully )?determined[^.;]*/gi, measured)
      .replace(/tempo (?:and reliability )?metrics? (?:are|were|remain) unavailable/gi, measured)
      .replace(/tempo unconfirmed/gi, context.tempo ?? "tempo not measured")
      .replace(/tonal cent(?:er|re) unconfirmed/gi, context.key ? context.key + (context.agreement ? " (" + context.agreement + ")" : "") : "tonal center not measured")
      .replace(/without confirmed tempo markers/gi, context.tempo ?? "without measured tempo")
      .replace(/unstable possible tempos/gi, context.tempo ?? "the measured tempo candidate");
  }
  return result.replace(/Intra\/Outro/gi, "Intro/Outro").replace(/\ba a solid\b/gi, "a solid");
}
