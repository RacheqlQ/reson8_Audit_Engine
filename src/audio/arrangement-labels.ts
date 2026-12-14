export interface ArrangementOccurrenceCounters {
  verse: number;
  chorus: number;
}

/** Rebuilds Verse/Chorus suffixes from chronological occurrence, never source numbering. */
export function canonicalArrangementOccurrenceLabel(
  rawLabel: string,
  counters: ArrangementOccurrenceCounters,
  chorusOccurrences = 1,
): string {
  const label = rawLabel.trim();
  if (/^verse(?:\s+\d+)?$/i.test(label)) return "Verse " + (++counters.verse);
  if (/^chorus(?:\s+\d+)?$/i.test(label)) {
    const occurrence = ++counters.chorus;
    return chorusOccurrences > 1 || /\s+\d+$/i.test(label) ? "Chorus " + occurrence : "Chorus";
  }
  if (/^final\s+chorus$/i.test(label)) return "Final Chorus";
  return label;
}

/**
 * Canonicalizes section labels before they are persisted or projected into a
 * report. A meaningful label wins over a stale displayLabel; a generic
 * Section N label may fall back to a role-bearing display label.
 */
export function renumberArrangementSectionLabels<T extends object>(
  sections: readonly T[],
): Array<T & { label: string; displayLabel: string }> {
  const counters: ArrangementOccurrenceCounters = { verse: 0, chorus: 0 };
  const items = sections as readonly Record<string, unknown>[];
  const chorusOccurrences = items.filter(item => {
    const label = typeof item.label === "string" ? item.label.trim() : "";
    const displayLabel = typeof item.displayLabel === "string" ? item.displayLabel.trim() : "";
    const generic = !label || /^section(?:\s+\d+)?$/i.test(label) || /^unknown(?:\s+\d+)?$/i.test(label);
    const source = generic ? (displayLabel || label) : label;
    return /^chorus(?:\s+\d+)?$/i.test(source) || /^final\s+chorus$/i.test(source);
  }).length;
  return sections.map(section => {
    const item = section as Record<string, unknown>;
    const label = typeof item.label === "string" ? item.label.trim() : "";
    const displayLabel = typeof item.displayLabel === "string" ? item.displayLabel.trim() : "";
    const generic = !label || /^section(?:\s+\d+)?$/i.test(label) || /^unknown(?:\s+\d+)?$/i.test(label);
    const source = generic ? (displayLabel || label) : label;
    const canonical = canonicalArrangementOccurrenceLabel(source, counters, chorusOccurrences);
    return { ...item, label: canonical, displayLabel: canonical } as T & { label: string; displayLabel: string };
  });
}
