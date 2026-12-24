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

/**
 * Keeps signal-derived musical-role hypotheses separate from the canonical
 * section-boundary labels shown in client reports. A role is displayed only
 * when a matching user listening review has been persisted with audit
 * provenance; otherwise the interval remains "Section N" and the hypothesis
 * is retained separately for review.
 */
export function separateUnreviewedArrangementRoles<T extends object>(
  sections: readonly T[],
  auditId?: string,
): Array<T & { label: string; displayLabel: string; role: string; roleStatus: "HUMAN_REVIEWED" | "UNASSIGNED"; candidateRole?: string }> {
  const items = sections as readonly Record<string, unknown>[];
  const isNeutral = (value: unknown) => {
    const label = typeof value === "string" ? value.trim() : "";
    return !label || /^(?:section(?:\\s+\\d+)?|unknown(?:\\s+\\d+)?|unclassified)$/i.test(label);
  };

  // Canonicalize the role hypotheses independently from the boundary labels.
  // This preserves chronological Verse/Chorus occurrence numbering even when
  // the public section label is deliberately neutral (Section 1, Section 2...).
  const roleCandidates = items.map((item, index) => {
    const candidate = [item.candidateRole, item.role, item.displayLabel, item.label]
      .find(value => !isNeutral(value));
    const role = typeof candidate === "string" ? candidate.trim() : "";
    return {
      ...item,
      label: role || "Section " + (index + 1),
      displayLabel: role || "Section " + (index + 1),
    };
  });
  const numberedRoles = renumberArrangementSectionLabels(roleCandidates);

  const separated = items.map((item, index) => {
    const status = String(item.status ?? "").toUpperCase();
    const reviewSource = String(item.humanReviewSource ?? "").toUpperCase();
    const reviewAuditId = typeof item.humanReviewAuditId === "string" ? item.humanReviewAuditId.trim() : "";
    const humanReviewed = status === "HUMAN_REVIEWED"
      && reviewSource === "USER_REVIEW"
      && !!reviewAuditId
      && (!auditId || reviewAuditId === auditId);
    const numberedCandidate = String(numberedRoles[index]?.label ?? "").trim();
    const candidateRole = isNeutral(numberedCandidate) ? undefined : numberedCandidate;
    if (humanReviewed) {
      const reviewedLabel = [
        typeof item.label === "string" ? item.label.trim() : "",
        typeof item.displayLabel === "string" ? item.displayLabel.trim() : "",
        typeof item.role === "string" ? item.role.trim() : "",
        candidateRole ?? "",
      ].find(value => !isNeutral(value)) ?? "Section " + (index + 1);
      return {
        ...item,
        label: reviewedLabel,
        displayLabel: reviewedLabel,
        role: reviewedLabel,
        roleStatus: "HUMAN_REVIEWED" as const,
        ...(candidateRole ? { candidateRole: reviewedLabel } : {}),
      };
    }
    const suppliedNeutral = [item.label, item.displayLabel].find(value => isNeutral(value) && /^section\\s+\\d+$/i.test(String(value ?? "").trim()));
    const neutralLabel = typeof suppliedNeutral === "string" ? suppliedNeutral.trim() : "Section " + (index + 1);
    return {
      ...item,
      label: neutralLabel,
      displayLabel: neutralLabel,
      role: "Unclassified",
      roleStatus: "UNASSIGNED" as const,
      ...(candidateRole ? { candidateRole } : {}),
    };
  });
  return separated as Array<T & {
    label: string;
    displayLabel: string;
    role: string;
    roleStatus: "HUMAN_REVIEWED" | "UNASSIGNED";
    candidateRole?: string;
  }>;
}
