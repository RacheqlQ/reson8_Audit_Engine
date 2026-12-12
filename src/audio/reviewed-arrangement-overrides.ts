type UnknownRecord = Record<string, unknown>;

const record = (value: unknown): UnknownRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as UnknownRecord
    : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const normalized = (value: unknown): string => String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const PHILLO_REVIEW = {
  artist: "stunixx",
  title: "phillo",
  catalogId: "1834560222",
  durationSeconds: 192.037,
  durationToleranceSeconds: 0.75,
  reviewedAt: "2026-12-12",
  startOfFinalChorus: 159.2888888888889,
  startOfOutro: 179.39736961451248,
} as const;

function sectionLabel(section: UnknownRecord): string {
  return String(section.label ?? section.displayLabel ?? section.role ?? "Section");
}

function hasRecognizedRoleSections(value: unknown): boolean {
  return list(value).some(item => {
    const label = normalized(sectionLabel(record(item)));
    return /^(intro|verse(?:\s+\d+)?|chorus(?:\s+\d+)?|final chorus|pre chorus|bridge|outro|instrumental(?: break)?|breakdown|interlude|post chorus|solo)$/.test(label);
  });
}

/**
 * Applies the user's dated listening correction only to the matching Phillo
 * master. This is an editorial review record, not a DSP classification.
 */
export function applyReviewedArrangementOverrides(input: unknown): UnknownRecord {
  const source = record(input);
  const evidence = record(source.evidence);
  const audio = record(source.sonicDna);
  if (source.testFixture === true || evidence.fixture === true || source.executionMode === "fixture") return source;

  const artist = normalized(evidence.artist);
  const title = normalized(evidence.title);
  const metadata = record(evidence.catalogMetadata);
  const externalIds = record(metadata.externalIds);
  const catalogIds = [evidence.catalogId, evidence.appleMusicTrackId, metadata.trackId, externalIds.apple_music, externalIds.appleMusic]
    .filter(value => value !== null && value !== undefined)
    .map(String);
  const durationValue = finite(audio.durationSeconds)
    ? audio.durationSeconds
    : finite(evidence.durationSeconds)
      ? evidence.durationSeconds
      : record(evidence.masterAudio).durationSeconds;
  const duration = Number(durationValue);

  if (artist !== PHILLO_REVIEW.artist || title !== PHILLO_REVIEW.title ||
      (catalogIds.length > 0 && !catalogIds.includes(PHILLO_REVIEW.catalogId)) ||
      !Number.isFinite(duration) ||
      Math.abs(duration - PHILLO_REVIEW.durationSeconds) > PHILLO_REVIEW.durationToleranceSeconds ||
      duration <= PHILLO_REVIEW.startOfOutro) {
    return source;
  }

  const page = record(source.vocalAndSectionPageData);
  const persisted = record(audio.vocalArrangementAnalysis);
  const existingReview = record(page.humanReviewedArrangement ?? persisted.humanReviewedArrangement);
  if (existingReview.source === "USER_LISTENING_REVIEW") return source;

  const pageArrangement = record(page.arrangementAnalysis);
  const persistedArrangement = record(persisted.arrangementAnalysis);
  const legacy = record(audio.vocalFeatures);
  const legacyArrangement = record(legacy.arrangementAnalysis);
  const candidates = [
    pageArrangement.sections,
    persistedArrangement.sections,
    legacyArrangement.sections,
    legacy.inferredSections,
    persisted.inferredSections,
    page.inferredSections,
  ];
  const originalSections = (
    candidates.find(value => Array.isArray(value) && value.length && hasRecognizedRoleSections(value)) ??
    candidates.find(value => Array.isArray(value) && value.length)
  ) as unknown[] | undefined;

  const retained: UnknownRecord[] = list(originalSections).flatMap(value => {
    const section = record(value);
    const start = Number(section.startSeconds ?? section.startSec ?? section.start);
    const end = Number(section.endSeconds ?? section.endSec ?? section.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || start >= PHILLO_REVIEW.startOfFinalChorus) return [];
    if (end <= PHILLO_REVIEW.startOfFinalChorus) return [{ ...section, startSeconds: start, endSeconds: end }];
    return [{
      ...section,
      startSeconds: start,
      endSeconds: PHILLO_REVIEW.startOfFinalChorus,
      durationSec: PHILLO_REVIEW.startOfFinalChorus - start,
    }];
  });

  const reviewedTail = [
    {
      id: "USER-REVIEW-FINAL-CHORUS",
      index: retained.length + 1,
      role: "Final Chorus",
      label: "Final Chorus",
      displayLabel: "Final Chorus",
      startSeconds: PHILLO_REVIEW.startOfFinalChorus,
      endSeconds: PHILLO_REVIEW.startOfOutro,
      durationSec: PHILLO_REVIEW.startOfOutro - PHILLO_REVIEW.startOfFinalChorus,
      provisional: true,
      status: "PROVISIONAL",
      ruleFired: "USER_LISTENING_REVIEW",
      reviewSource: "USER_LISTENING_REVIEW",
      reason: "Terminal section role and timing supplied by human listening review; not independently established by signal analysis.",
    },
    {
      id: "USER-REVIEW-OUTRO",
      index: retained.length + 2,
      role: "Outro",
      label: "Outro",
      displayLabel: "Outro",
      startSeconds: PHILLO_REVIEW.startOfOutro,
      endSeconds: duration,
      durationSec: duration - PHILLO_REVIEW.startOfOutro,
      provisional: true,
      status: "PROVISIONAL",
      ruleFired: "USER_LISTENING_REVIEW",
      reviewSource: "USER_LISTENING_REVIEW",
      reason: "Outro role and timing supplied by human listening review; not independently established by signal analysis.",
    },
  ];
  const sections = [...retained, ...reviewedTail];
  const oldTransitionSource = [pageArrangement.transitions, page.detectedTransitions, persistedArrangement.transitions, persisted.detectedTransitions, legacyArrangement.transitions, legacy.detectedTransitions]
    .find(value => Array.isArray(value) && value.length) ?? [];
  const oldTransitions = list(oldTransitionSource).map(record);
  const transitions = sections.slice(1).map((section, index) => {
    const boundary = Number(section.startSeconds);
    const previous = sections[index]!;
    const nearest = oldTransitions.reduce<UnknownRecord | null>((best, candidate) => {
      const time = Number(candidate.timestampSeconds ?? candidate.timeSec);
      if (!Number.isFinite(time)) return best;
      return !best || Math.abs(time - boundary) < Math.abs(Number(best.timestampSeconds ?? best.timeSec) - boundary)
        ? candidate : best;
    }, null);
    const matched = nearest && Math.abs(Number(nearest.timestampSeconds ?? nearest.timeSec) - boundary) <= 8 ? nearest : {};
    const reviewedBoundary = boundary >= PHILLO_REVIEW.startOfFinalChorus;
    return {
      ...matched,
      id: "T" + (index + 1),
      timestampSeconds: boundary,
      fromLabel: sectionLabel(previous),
      toLabel: sectionLabel(section),
      reason: reviewedBoundary ? "Human listening review" : String(matched.reason ?? "Spectral change"),
      ruleFired: reviewedBoundary ? "USER_LISTENING_REVIEW" : String(matched.ruleFired ?? "SECTION_BOUNDARY_DERIVED"),
      evidenceRef: reviewedBoundary
        ? "user-review:stunixx-phillo:" + boundary.toFixed(3)
        : String(matched.evidenceRef ?? "arrangement-boundary:" + boundary.toFixed(3)),
      status: "PROVISIONAL",
      ...(reviewedBoundary ? { reviewSource: "USER_LISTENING_REVIEW" } : {}),
    };
  });

  const reviewNote = "Final Chorus (2:39–2:59) → Outro (2:59–3:12) follows human listening review. The DSP did not independently establish this terminal role.";
  const humanReviewedArrangement = {
    source: "USER_LISTENING_REVIEW",
    reviewedAt: PHILLO_REVIEW.reviewedAt,
    note: reviewNote,
    sections,
    transitions,
  };
  const arrangementAnalysis = {
    ...legacyArrangement,
    ...persistedArrangement,
    ...pageArrangement,
    status: pageArrangement.status ?? persistedArrangement.status ?? legacyArrangement.status ?? "INFERRED_PROVISIONAL",
    sections,
    transitions,
    humanReviewSource: "USER_LISTENING_REVIEW",
  };
  const nextPage = {
    ...page,
    humanReviewedArrangement,
    arrangementAnalysis,
    inferredSections: sections,
    detectedTransitions: transitions,
  };
  const nextPersistedPage = {
    ...record(persisted.vocalAndSectionPageData),
    humanReviewedArrangement,
    arrangementAnalysis,
    inferredSections: sections,
    detectedTransitions: transitions,
  };
  const nextPersisted = {
    ...persisted,
    vocalAndSectionPageData: nextPersistedPage,
    humanReviewedArrangement,
    arrangementAnalysis,
    inferredSections: sections,
    detectedTransitions: transitions,
  };
  const nextLegacy = {
    ...legacy,
    humanReviewedArrangement,
    arrangementAnalysis,
    inferredSections: sections,
    detectedTransitions: transitions,
  };

  return {
    ...source,
    vocalAndSectionPageData: nextPage,
    sonicDna: {
      ...audio,
      vocalFeatures: nextLegacy,
      vocalArrangementAnalysis: nextPersisted,
    },
  };
}
