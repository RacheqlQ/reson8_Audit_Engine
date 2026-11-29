export type VocalPhrase = { startSeconds: number; endSeconds: number };
export type MacroSection = { label: string; startSeconds: number; endSeconds: number };
export type MacroTransition = { id: string; timestampSeconds: number; fromLabel: string; toLabel: string; reason: string };

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Join brief detector gaps into phrases; retain at most eight useful, time-ordered phrases. */
export function coalesceVocalPhrases(
  source: VocalPhrase[],
  mergeGapSeconds = 1.5,
  maxPhrases = 8,
): VocalPhrase[] {
  const sorted = source
    .filter(item => finite(item.startSeconds) && finite(item.endSeconds) && item.startSeconds >= 0 && item.endSeconds > item.startSeconds)
    .map(item => ({ startSeconds: item.startSeconds, endSeconds: item.endSeconds }))
    .sort((a, b) => a.startSeconds - b.startSeconds || a.endSeconds - b.endSeconds);
  const merged: VocalPhrase[] = [];
  for (const item of sorted) {
    const previous = merged[merged.length - 1];
    if (previous && item.startSeconds - previous.endSeconds <= Math.max(0, mergeGapSeconds)) {
      previous.endSeconds = Math.max(previous.endSeconds, item.endSeconds);
    } else {
      merged.push({ ...item });
    }
  }
  if (merged.length <= maxPhrases) return merged;
  // Keep the longest phrases, then restore chronological order for readable timestamps.
  return merged
    .map((item, index) => ({ item, index, duration: item.endSeconds - item.startSeconds }))
    .sort((a, b) => b.duration - a.duration || a.index - b.index)
    .slice(0, Math.max(1, maxPhrases))
    .sort((a, b) => a.item.startSeconds - b.item.startSeconds)
    .map(entry => entry.item);
}

function canonicalLabel(label: string): string {
  const normalized = label.trim().replace(/\s+/g, " ");
  if (/^(?:final\s+)?chorus$/i.test(normalized)) return /^final/i.test(normalized) ? "Final Chorus" : "Chorus";
  if (/^intro\s*\/\s*outro$/i.test(normalized)) return "Intro";
  if (/^instrumental\s*\/\s*loop$/i.test(normalized)) return "Instrumental";
  return normalized.replace(/\bintro\b/gi, "Intro").replace(/\boutro\b/gi, "Outro");
}

/** Collapse detector chatter into non-overlapping macro blocks without extending beyond the master. */
export function consolidateMacroSections(
  source: MacroSection[],
  durationSeconds: number,
  minimumSectionSeconds = 8,
  maxSections = 9,
): MacroSection[] {
  if (!finite(durationSeconds) || durationSeconds <= 0) return [];
  const sorted = source
    .filter(item => finite(item.startSeconds) && finite(item.endSeconds) && item.endSeconds > item.startSeconds)
    .map(item => ({
      label: canonicalLabel(item.label || "Section"),
      startSeconds: Math.max(0, Math.min(durationSeconds, item.startSeconds)),
      endSeconds: Math.max(0, Math.min(durationSeconds, item.endSeconds)),
    }))
    .filter(item => item.endSeconds > item.startSeconds)
    .sort((a, b) => a.startSeconds - b.startSeconds);
  if (!sorted.length) return [{ label: "Arrangement", startSeconds: 0, endSeconds: durationSeconds }];

  const contiguous: MacroSection[] = [];
  for (const item of sorted) {
    const previous = contiguous[contiguous.length - 1];
    const start = previous ? Math.max(previous.endSeconds, item.startSeconds) : item.startSeconds;
    if (item.endSeconds <= start) continue;
    const next = { ...item, startSeconds: start };
    if (previous && previous.label === next.label && next.startSeconds - previous.endSeconds <= 0.25) {
      previous.endSeconds = next.endSeconds;
    } else contiguous.push(next);
  }
  contiguous[0]!.startSeconds = 0;
  for (let i = 0; i < contiguous.length - 1; i++) contiguous[i]!.endSeconds = contiguous[i + 1]!.startSeconds;
  contiguous[contiguous.length - 1]!.endSeconds = durationSeconds;

  // Absorb very short labels into the longer neighbour; preserve the complete timeline.
  for (let i = 0; i < contiguous.length && contiguous.length > 1;) {
    const item = contiguous[i]!;
    if (item.endSeconds - item.startSeconds >= minimumSectionSeconds) { i++; continue; }
    const previous = contiguous[i - 1], next = contiguous[i + 1];
    if (!previous) {
      next!.startSeconds = item.startSeconds;
      contiguous.shift();
    } else if (!next) {
      previous.endSeconds = item.endSeconds;
      contiguous.pop();
    } else if (previous.endSeconds - previous.startSeconds >= next.endSeconds - next.startSeconds) {
      previous.endSeconds = item.endSeconds;
      contiguous.splice(i, 1);
    } else {
      next.startSeconds = item.startSeconds;
      contiguous.splice(i, 1);
    }
  }

  // Collapse repeated labels after absorbing short detector fragments.
  for (let i = 1; i < contiguous.length;) {
    if (contiguous[i - 1]!.label === contiguous[i]!.label) {
      contiguous[i - 1]!.endSeconds = contiguous[i]!.endSeconds;
      contiguous.splice(i, 1);
    } else i++;
  }

  // Enforce a compact 5–9 block ceiling by repeatedly merging the shortest block.
  while (contiguous.length > maxSections) {
    let index = 0;
    for (let i = 1; i < contiguous.length; i++) {
      if (contiguous[i]!.endSeconds - contiguous[i]!.startSeconds < contiguous[index]!.endSeconds - contiguous[index]!.startSeconds) index = i;
    }
    if (index === 0) {
      contiguous[1]!.startSeconds = contiguous[0]!.startSeconds;
      contiguous.shift();
    } else {
      contiguous[index - 1]!.endSeconds = contiguous[index]!.endSeconds;
      contiguous.splice(index, 1);
    }
  }
  return contiguous.map((item, index) => ({ ...item, startSeconds: index ? contiguous[index - 1]!.endSeconds : 0 }))
    .map((item, index, all) => ({ ...item, endSeconds: index === all.length - 1 ? durationSeconds : all[index + 1]!.startSeconds }));
}

export function rebuildMacroTransitions(
  sections: MacroSection[],
  original: MacroTransition[],
  maxTransitions = 8,
): MacroTransition[] {
  return sections.slice(1, maxTransitions + 1).map((section, index) => {
    const match = original
      .filter(item => finite(item.timestampSeconds))
      .sort((a, b) => Math.abs(a.timestampSeconds - section.startSeconds) - Math.abs(b.timestampSeconds - section.startSeconds))[0];
    return {
      id: "T" + (index + 1),
      timestampSeconds: section.startSeconds,
      fromLabel: sections[index]!.label,
      toLabel: section.label,
      reason: match && Math.abs(match.timestampSeconds - section.startSeconds) <= 8 ? match.reason : "Structural change",
    };
  });
}
