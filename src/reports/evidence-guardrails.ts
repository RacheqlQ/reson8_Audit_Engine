import { adjacentGenresFor, findGenre, GENRE_TAXONOMY } from "../genre/taxonomy.js";
import { MIN_RELIABLE_KEY_CONFIDENCE, MIN_KEY_SEGMENT_AGREEMENT } from "../audio/key-estimation.js";
import { MIN_RELIABLE_TEMPO_CONFIDENCE } from "../audio/sonic-dna.js";
export { MIN_RELIABLE_KEY_CONFIDENCE, MIN_RELIABLE_TEMPO_CONFIDENCE };

const SWOT_OUT_OF_SCOPE = /(?:\bBPM\b|tempo reading|musical key|key reading|tonal centre|LUFS|loudness|RMS|dBFS|true peak|sample rate|spectral|vocal-band|vocal-range activity|vocal feature detection|vocal presence|vocal-like activity|voice identity|singer count|stream(?:s|ing)? count|listener count|revenue|commercial metrics|commercial telemetry|commercial performance|market performance|catalog(?:ue)? popularity|popularity score|historical interest|signal measurements|mix balance|production quality|mastering readiness|metadata|recording identity|artist identity|track title|album attribution|label attribution|rights holder|ownership record|provider match|source agreement|catalog(?:ue)? identity|release date|\bISRC\b|\bUPC\b|territory audience|audience data|marketability(?:\s+(?:score|cannot be scored))?)/i;

/** True only for creative A&R observations suitable for the SWOT page. */
export function isReportableSwotItem(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0 && !SWOT_OUT_OF_SCOPE.test(value);
}

type TempoEvidence = {
  bpm?: unknown;
  tempoConfidence?: unknown;
  rhythmFeatures?: unknown;
  abstentionReason?: unknown;
} | null | undefined;

/**
 * A BPM candidate is reportable only when its confidence is explicit,
 * finite, within the supported analysis range, and not marked as abstained.
 * The threshold is a conservative product gate, not a calibrated accuracy claim.
 */
export function isReliableTempo(value: TempoEvidence): boolean {
  if (!value || typeof value !== "object") return false;
  const rhythm = value.rhythmFeatures;
  const rhythmRecord = rhythm && typeof rhythm === "object" ? rhythm as Record<string, unknown> : null;
  if (rhythmRecord?.status === "insufficient_evidence") return false;
  const tempoVerdict = rhythmRecord?.tempoVerdict && typeof rhythmRecord.tempoVerdict === "object" && !Array.isArray(rhythmRecord.tempoVerdict)
    ? rhythmRecord.tempoVerdict as Record<string, unknown> : null;
  const verdictConfirmed = tempoVerdict?.confirmation_status === "CONFIRMED";
  const verdictBpm = verdictConfirmed && typeof tempoVerdict?.primary_candidate_bpm === "number" && Number.isFinite(tempoVerdict.primary_candidate_bpm)
    ? tempoVerdict.primary_candidate_bpm : null;
  const bpm = verdictBpm ?? (typeof value.bpm === "number" && Number.isFinite(value.bpm) ? value.bpm : null);
  const verdictConfidence = verdictConfirmed && typeof tempoVerdict?.prominence_score === "number" && Number.isFinite(tempoVerdict.prominence_score)
    ? tempoVerdict.prominence_score : null;
  const confidence = verdictConfidence ?? (typeof value.tempoConfidence === "number" && Number.isFinite(value.tempoConfidence)
    ? value.tempoConfidence : null);
  if (bpm === null || bpm < 40 || bpm > 220) return false;
  if (confidence === null || confidence < MIN_RELIABLE_TEMPO_CONFIDENCE || confidence > 1) return false;
  if (typeof value.abstentionReason === "string" && value.abstentionReason.trim()) return false;
  if (tempoVerdict && tempoVerdict.confirmation_status !== "CONFIRMED") return false;
  if (typeof rhythmRecord?.abstentionReason === "string" && rhythmRecord.abstentionReason.trim()) return false;
  return true;
}

export function hasMultipleTuningWindows(value: Record<string, unknown> | null | undefined): boolean {
  if (!value) return false;
  const harmonic = value.harmonicFeatures && typeof value.harmonicFeatures === "object"
    ? value.harmonicFeatures as Record<string, unknown> : {};
  const tuning = value.keyTuningCents ?? harmonic.keyTuningCents;
  const windows = value.tuningEvidenceWindows ?? harmonic.tuningEvidenceWindows;
  return typeof tuning === "number" && Number.isFinite(tuning) && tuning >= -50 && tuning <= 50
    && typeof windows === "number" && Number.isInteger(windows) && windows >= 2;
}

export const MIN_REPORTABLE_KEY_CANDIDATE_CONFIDENCE = 0.1;

export function hasReportableKeyCandidates(value: Record<string, unknown> | null | undefined): boolean {
  if (!value) return false;
  const harmonic = value.harmonicFeatures && typeof value.harmonicFeatures === "object"
    ? value.harmonicFeatures as Record<string, unknown> : null;
  const resolutionValue = value.tonalResolution ?? harmonic?.tonalResolution;
  const resolution = resolutionValue && typeof resolutionValue === "object"
    ? resolutionValue as Record<string, unknown> : null;
  if (resolution && (resolution.status === "CONFIRMED" || resolution.status === "PROVISIONAL")) {
    const canonicalCandidates = Array.isArray(resolution.candidates) ? resolution.candidates : [];
    const hasCanonicalCandidates = canonicalCandidates.some(candidate => {
      if (!candidate || typeof candidate !== "object") return false;
      const item = candidate as Record<string, unknown>;
      return typeof item.tonic === "string" && (item.mode === "major" || item.mode === "minor")
        && typeof item.score === "number" && Number.isFinite(item.score);
    });
    // The canonical resolver owns the answer when it supplies candidates.
    // Older persisted jobs can contain an explicit resolution state but no
    // candidate array; retain their independently scored legacy candidates.
    if (hasCanonicalCandidates) return true;
  }
  // Legacy harmonic candidates can still be shown as provisional when no
  // canonical resolver result exists. Their own finite score is the evidence;
  // do not require a separate keyConfidence field that older records lack.
  return Array.isArray(harmonic?.topCandidates) && harmonic.topCandidates.some(candidate => {
    if (!candidate || typeof candidate !== "object") return false;
    const item = candidate as Record<string, unknown>;
    return typeof item.key === "string" && item.key.trim().length > 0
      && (item.mode === "major" || item.mode === "minor")
      && typeof item.score === "number" && Number.isFinite(item.score)
      && item.score >= MIN_REPORTABLE_KEY_CANDIDATE_CONFIDENCE;
  });
}

export function isReliableKey(value: Record<string, unknown> | null | undefined): boolean {
  if (!value) return false;
  const harmonic = value.harmonicFeatures && typeof value.harmonicFeatures === "object"
    ? value.harmonicFeatures as Record<string, unknown> : null;
  const resolutionValue = value.tonalResolution ?? harmonic?.tonalResolution;
  const resolution = resolutionValue && typeof resolutionValue === "object"
    ? resolutionValue as Record<string, unknown> : null;
  const key = value.key;
  const mode = value.mode;
  if (harmonic && typeof harmonic === "object" && (harmonic as Record<string, unknown>).status === "insufficient_evidence") return false;
  if (resolution) {
    // The explicit resolver owns the tonal confidence gate. Do not re-apply
    // legacy 0.80 confidence/agreement floors to a result already confirmed
    // by its bootstrap, window-consensus and runner-up-margin thresholds.
    return resolution.status === "CONFIRMED"
      && typeof key === "string" && key.trim() === resolution.tonic
      && (mode === "major" || mode === "minor") && mode === resolution.mode;
  }
  const confidence = value.keyConfidence;
  const agreement = value.keySegmentAgreement;
  return typeof key === "string" && key.trim().length > 0
    && (mode === "major" || mode === "minor")
    && typeof confidence === "number" && Number.isFinite(confidence)
    && confidence >= MIN_RELIABLE_KEY_CONFIDENCE && confidence <= 1
    && typeof agreement === "number" && Number.isFinite(agreement)
    && agreement >= MIN_KEY_SEGMENT_AGREEMENT && agreement <= 1;
}

function stripUnsupportedClaims(value: unknown, suppressTempo: boolean, suppressGenre: boolean, suppressCommercial: boolean, suppressVocal: boolean, suppressKey: boolean): unknown {
  if (typeof value === "string") {
    const sentences = value.split(/(?<=[.!?])\s+(?=[A-Z])/);
    const kept = sentences.filter((sentence) => {
      const hasTempoNumber = /\b(?:\d{2,3}\s*bpm|beats per minute)\b/i.test(sentence);
      const cautionaryTempoContext = /\b(?:not|no|without|insufficient|unreliable|unverified|uncertain|abstain(?:ed)?|cannot|could not|unable|withheld|not reported|requires? review)\b/i.test(sentence);
      const hasTempoClaim = hasTempoNumber || /\bhigh[- ]energy\b/i.test(sentence)
        || (/\btempo\b/i.test(sentence) && !cautionaryTempoContext);
      const lower = sentence.toLocaleLowerCase();
      const hasGenreClaim = suppressGenre && GENRE_TAXONOMY.some((genre) =>
        genre.label.length >= 4 && lower.includes(genre.label.toLocaleLowerCase()),
      );
      const contradictsProviderGenre = !suppressGenre
        && /\bgenre\b/i.test(sentence)
        && /\b(?:unverified|unknown|undetermined|not established|not confirmed)\b/i.test(sentence);
      const commercialTerms = /\b(?:streams?|monthly listeners?|listeners?|saves?|sales?|revenue|playlist adds?|conversions?|completion rate|marketability|commercial performance|commercial potential|commercial success|commercial telemetry|catalog(?:ue)? popularity|popularity score|historical interest|market performance|commercially (?:promising|viable|strong|successful|attractive|competitive)|demand|traction|market fit)\b/i;
      const cautionaryCommercialContext = /\b(?:cannot|can't|could not|unable|withheld|requires? review)\b/i.test(sentence)
        || /\bno\s+(?:(?:verified|source-attributed|reliable|supporting|sufficient)\s+)*(?:streams?|monthly listeners?|listeners?|saves?|sales?|revenue|playlist adds?|conversions?|commercial (?:performance|potential|success|metrics?)|market demand|traction|market fit|evidence)\b/i.test(sentence)
        || /\bwithout\s+(?:(?:verified|source-attributed|reliable|sufficient)\s+)*(?:commercial (?:performance|metrics?|potential|success)|audience|streams?|monthly listeners?|listeners?|saves?|sales?|revenue|playlist adds?|conversions?|evidence)\b/i.test(sentence)
        || /\b(?:streams?|monthly listeners?|listeners?|saves?|sales?|revenue|playlist adds?|conversions?|commercial (?:performance|potential|success|metrics?)|market demand|traction|market fit|marketability)\s+(?:is|are|remains?|was|were)\s+(?:not|unavailable|unverified|unknown|undetermined|withheld|unsubstantiated)\b/i.test(sentence)
        || /\bnot\s+(?:available|verified|supported|supplied|reported|provided|established|confirmed|measured|substantiated)\b/i.test(sentence)
        || /\binsufficient\s+(?:evidence|data|metrics?|support|reporting)\b/i.test(sentence);
      const actionableMonitoringInstruction = /\b(?:verify|measure|monitor|track|investigate)\s+(?:the\s+)?(?:streams?|monthly listeners?|listeners?|saves?|sales?|revenue|playlist adds?|conversions?|completion rate|market demand|commercial performance|marketability)\b/i.test(sentence);
      const hasCommercialClaim = suppressCommercial && commercialTerms.test(sentence) && !cautionaryCommercialContext && !actionableMonitoringInstruction;
      const vocalClaim = /\b(?:instrumental(?:[- ]only)?|vocal[- ]free|no vocals|without vocals?|without vocal content|no vocal content|vocals? (?:are )?(?:absent|not present|not detected))\b/i;
      const hasUnsupportedVocalClaim = suppressVocal && vocalClaim.test(sentence);
      const keyClaim = /\b[A-G](?:#|b|♯|♭)\s*(?:major|minor)\b|\b[A-G]-(?:sharp|flat)\s*(?:major|minor)\b/i.test(sentence)
        || /\b(?:key|mode|tonic)\s*(?:is|of|:|at|centered on)\s+[A-G]\s*(?:major|minor)\b/i.test(sentence)
        || /\bin\s+[A-G]\s*(?:major|minor)\b/.test(sentence);
      const hasUnsupportedKeyClaim = suppressKey && keyClaim;
      return !(suppressTempo && hasTempoClaim) && !hasGenreClaim && !contradictsProviderGenre && !hasCommercialClaim && !hasUnsupportedVocalClaim && !hasUnsupportedKeyClaim;
    });
    return kept.join(" ").trim();
  }
  if (Array.isArray(value)) return value.map((item) => stripUnsupportedClaims(item, suppressTempo, suppressGenre, suppressCommercial, suppressVocal, suppressKey));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => [key, stripUnsupportedClaims(item, suppressTempo, suppressGenre, suppressCommercial, suppressVocal, suppressKey)]));
  }
  return value;
}

const TEMPO_UNAVAILABLE_RATIONALE = "Not scored: the uploaded-master tempo estimate could not be confirmed, so a numeric tempo-to-lane comparison would not be sufficiently supported for this release.";
const RHYTHM_UNAVAILABLE_RATIONALE = "Not scored: a provisional beat guide is available, but its timing has not been confirmed by listening across the recording, so rhythmic consistency cannot yet be assessed reliably for this release.";

const GENRE_UNCONFIRMED_RATIONALE =
  "No definitive provider-backed primary genre is available because the supplied genre classification abstained or lacks a supported primary genre. Keep lane positioning unconfirmed until named source evidence supports a cautious hypothesis; adjacent lanes should remain unassigned pending corroboration from provider records and human listening.";

const ALBUM_CONFLICT_RATIONALE =
 "Album metadata is present but conflicting across supplied sources. Preserve the source-specific values and reconcile them before treating the album field as complete; do not describe the field as missing.";

function stripUnsupportedTechnicalClaims(
 value: unknown,
 suppressLoudnessOptimisation: boolean,
 suppressBrightTimbre: boolean,
 rmsEnvelopeSpreadDb?: number,
): unknown {
 if (typeof value === "string") {
  const sentences = value.split(/(?<=[.!?])\s+(?=[A-Z])/);
  const kept = sentences.flatMap((sentence) => {
   if (suppressLoudnessOptimisation && /\b(?:LUFS|loudness)\b/i.test(sentence)
     && /\b(?:optimis\w*|increas\w*|rais\w*|louder|target level|push the level)\b/i.test(sentence)) return [];
   if (suppressBrightTimbre && /\bbright(?:ness)?\b/i.test(sentence)) return [];
   // The stored dynamicRangeDb field is an RMS-envelope proxy, not EBU LRA or mastering dynamic range.
   if (/\bdynamic range\b/i.test(sentence) && /\b\d+(?:\.\d+)?\s*dB\b/i.test(sentence)) {
    if (/\b(?:healthy|excellent|great|good|wide|strong|impressive)\b/i.test(sentence)) return [];
    const measured = sentence.match(/\b(\d+(?:\.\d+)?)\s*dB\b/i);
    if (typeof rmsEnvelopeSpreadDb === "number" && measured
      && Math.abs(Number(measured[1]) - rmsEnvelopeSpreadDb) < 0.011) {
     return [sentence.replace(/\bdynamic range\b/ig, "RMS-envelope spread (internal proxy; not mastering dynamic range)")];
    }
    return [];
   }
   return [sentence];
  });
  return kept.join(" ").trim();
 }
 if (Array.isArray(value)) return value.map((item) => stripUnsupportedTechnicalClaims(item, suppressLoudnessOptimisation, suppressBrightTimbre, rmsEnvelopeSpreadDb));
 if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>)
  .map(([key, item]) => [key, stripUnsupportedTechnicalClaims(item, suppressLoudnessOptimisation, suppressBrightTimbre, rmsEnvelopeSpreadDb)]));
 return value;
}

function hasAlbumConflict(evidence:Record<string,unknown>|null|undefined):boolean {
 if(!evidence)return false;
 const reconciliation=evidence.reconciliation;
 if(!reconciliation||typeof reconciliation!=="object"||Array.isArray(reconciliation))return false;
 const conflicts=(reconciliation as Record<string,unknown>).conflicts;
 return Array.isArray(conflicts)&&conflicts.some((entry)=>Boolean(entry&&typeof entry==="object"&&(entry as Record<string,unknown>).field==="album"));
}

function sanitizeAlbumConflictClaims(value:unknown):unknown {
 if(typeof value==="string"){
  const sentences=value.split(/(?<=[.!?])\s+(?=[A-Z])/);
  const kept=sentences.filter(sentence=>!(/\balbum\b/i.test(sentence)&&/\b(?:missing|unavailable|not supplied|not provided|absent|not present)\b/i.test(sentence)));
  return kept.join(" ").trim();
 }
 if(Array.isArray(value))return value.map(sanitizeAlbumConflictClaims);
 if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value as Record<string,unknown>).map(([key,item])=>[key,sanitizeAlbumConflictClaims(item)]));
 return value;
}

export function hasVerifiedCommercialMetrics(evidence:Record<string,unknown>|null|undefined):boolean {
 if(!evidence)return false;
 const candidates=[evidence.commercialEvidence,evidence.commercialPerformance,evidence.commercialMetrics];
 const metricKeys=["streams","monthlyListeners","listeners","saves","sales","revenue","playlistAdds","conversions","completionRate"];
 return candidates.some((candidate)=>{
  if(!candidate||typeof candidate!=="object"||Array.isArray(candidate))return false;
  const record=candidate as Record<string,unknown>;
  if(record.verified!==true||typeof record.source!=="string"||!record.source.trim())return false;
  if(typeof record.reportingPeriod!=="string"||!record.reportingPeriod.trim())return false;
  const metrics=(record.metrics&&typeof record.metrics==="object"&&!Array.isArray(record.metrics))
   ?record.metrics as Record<string,unknown>:record;
  return metricKeys.some(key=>typeof metrics[key]==="number"&&Number.isFinite(metrics[key])&&(metrics[key] as number)>=0);
 });
}

function hasVocalAnalysis(value: Record<string, unknown> | null | undefined): boolean {
  if (!value) return false;
  const features = value.vocalFeatures;
  if (!features || typeof features !== "object" || Array.isArray(features)) return false;
  const status = (features as Record<string, unknown>).status;
  return status === "analyzed" || status === "measured" || status === "completed";
}

const METADATA_FIELD_WEIGHTS: Readonly<Record<string, number>> = Object.freeze({
  artist: 15, title: 15, isrc: 20, album: 10, releaseDate: 10, label: 10, upc: 10, genre: 10,
});

export function deriveMetadataCompleteness(evidence?: Record<string, unknown> | null): { score: number; rationale: string } | null {
  if (!evidence) return null;
  const provenance = evidence.fieldProvenance && typeof evidence.fieldProvenance === "object"
    ? evidence.fieldProvenance as Record<string, unknown> : {};
  const conflicts = evidence.reconciliation && typeof evidence.reconciliation === "object"
    ? (evidence.reconciliation as Record<string, unknown>).conflicts : [];
  const conflicted = new Set(Array.isArray(conflicts) ? conflicts.flatMap((item) =>
    item && typeof item === "object" && typeof (item as Record<string, unknown>).field === "string"
      ? [(item as Record<string, unknown>).field as string] : []) : []);
  const reconciledFields = evidence.reconciliation && typeof evidence.reconciliation === "object"
    && Array.isArray((evidence.reconciliation as Record<string, unknown>).reconciledFields)
    ? new Set((evidence.reconciliation as Record<string, unknown>).reconciledFields as string[]) : new Set<string>();
  let available = 0;
  let score = 0;
  for (const [field, weight] of Object.entries(METADATA_FIELD_WEIGHTS)) {
    const raw = field === "genre" ? (evidence.genre ?? evidence.genres) : evidence[field];
    const present = typeof raw === "string" ? raw.trim().length > 0 : Array.isArray(raw) ? raw.length > 0 : false;
    if (!present) continue;
    available++;
    const sourceAttributed = (typeof provenance[field] === "string" && Boolean((provenance[field] as string).trim()))
      || (Array.isArray(provenance[field]) && (provenance[field] as unknown[]).length > 0)
      || reconciledFields.has(field);
    score += weight * (sourceAttributed ? 1 : 0.5) * (conflicted.has(field) ? 0.5 : 1);
  }
  if (available < 2) return null;
  return {
    score: Math.round(score),
    rationale: "Deterministic completeness score across eight core release fields. Source-attributed values receive full credit; conflicting fields receive half credit, and absent fields receive no credit for this release.",
  };
}

function numericValueMatchesMeasurement(claimed: number, measured: unknown, tolerance: number): boolean {
  return typeof measured === "number" && Number.isFinite(measured) && Math.abs(claimed - measured) <= tolerance;
}

/**
 * Cross-section guard for explicit measured-unit claims in assessment prose.
 * Only supported, directly measured Sonic DNA values can substantiate these
 * numeric assertions; unsupported or mismatched sentences are withheld.
 */
function stripMismatchedMeasuredNumericClaims(value: unknown, sonicDna: Record<string, unknown> | null | undefined): unknown {
  if (typeof value === "string") {
    const sentences = value.split(/(?<=[.!?])\s+(?=[A-Z])/);
    const kept = sentences.filter((sentence) => {
      const matches = (pattern: RegExp, expected: unknown, tolerance: number): boolean | null => {
        const match = sentence.match(pattern);
        if (!match) return null;
        return numericValueMatchesMeasurement(Number(match[1]), expected, tolerance);
      };
      const bpm = matches(/(?<![\w.])(-?\d+(?:\.\d+)?)\s*BPM\b/i, sonicDna?.bpm, 0.51);
      if (bpm === false) return false;
      const lufs = matches(/(?<![\w.])(-?\d+(?:\.\d+)?)\s*LUFS\b/i, sonicDna?.loudnessLufs, 0.051);
      if (lufs === false) return false;
      const loudnessRange = matches(/\b(?:loudness range|LRA)\s*(?:of|:|is)?\s*(-?\d+(?:\.\d+)?)\s*LU\b/i, sonicDna?.loudnessRangeLu, 0.051);
      if (loudnessRange === false) return false;
      const truePeakClaim = /\btrue peak\b/i.test(sentence);
      const rmsClaim = /\bRMS\b|\brms level\b/i.test(sentence);
      const dbfs = sentence.match(/(?<![\w.])(-?\d+(?:\.\d+)?)\s*dBFS\b/i);
      if (dbfs) {
        const candidates = truePeakClaim
          ? [sonicDna?.truePeakDbfs]
          : rmsClaim
            ? [sonicDna?.rmsLevelDbfs]
            : [sonicDna?.truePeakDbfs, sonicDna?.rmsLevelDbfs];
        if (!candidates.some((candidate) => numericValueMatchesMeasurement(Number(dbfs[1]), candidate, 0.051))) return false;
      }
      const hz = sentence.match(/(?<![\w.])(-?\d+(?:\.\d+)?)\s*Hz\b/i);
      if (hz) {
        const lower = sentence.toLowerCase();
        const candidates = lower.includes("sample rate")
          ? [sonicDna?.sampleRate]
          : lower.includes("centroid")
            ? [sonicDna?.spectralCentroidHz]
            : lower.includes("bandwidth")
              ? [sonicDna?.spectralBandwidthHz]
              : lower.includes("rolloff")
                ? [sonicDna?.spectralRolloffHz]
                : [sonicDna?.spectralCentroidHz, sonicDna?.spectralBandwidthHz, sonicDna?.spectralRolloffHz];
        if (!candidates.some((candidate) => numericValueMatchesMeasurement(Number(hz[1]), candidate, 0.51))) return false;
      }
      const duration = matches(/\b(?:duration|runtime)\s*(?:of|:|is)?\s*(-?\d+(?:\.\d+)?)\s*(?:s|sec|seconds)\b/i, sonicDna?.durationSeconds, 0.051);
      if (duration === false) return false;
      const channels = matches(/(?<![\w.])(\d+)\s+channels?\b/i, sonicDna?.channels, 0);
      if (channels === false) return false;
      const rmsEnergy = matches(/\bRMS energy\s*(?:of|:|is)?\s*(-?\d+(?:\.\d+)?)/i, sonicDna?.rmsEnergy, 0.00051);
      if (rmsEnergy === false) return false;
      const zeroCrossing = matches(/\bzero[- ]crossing rate\s*(?:of|:|is)?\s*(-?\d+(?:\.\d+)?)/i, sonicDna?.zeroCrossingRate, 0.00051);
      if (zeroCrossing === false) return false;
      const envelopeSpread = matches(/\bRMS[- ]envelope spread\s*(?:of|:|is)?\s*(-?\d+(?:\.\d+)?)\s*dB\b/i, sonicDna?.dynamicRangeDb, 0.051);
      if (envelopeSpread === false) return false;
      return true;
    });
    return kept.join(" ").trim();
  }
  if (Array.isArray(value)) return value.map((item) => stripMismatchedMeasuredNumericClaims(item, sonicDna));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => [key, stripMismatchedMeasuredNumericClaims(item, sonicDna)]));
  }
  return value;
}

function sanitizeStemVerificationClaims<T extends Record<string, any>>(value: T, humanVocalReviewConfirmed=false): T {
  const replacement=humanVocalReviewConfirmed
    ?"Human-vocal presence is confirmed by report-owner listening review; the identified song artist is treated as the performer; singer count, lyrics and exact register are not assessed."
    :"Vocal-range activity is a full-mix audio estimate; confirm human-vocal presence by listening.";
  const rewrite = (item: unknown): unknown => {
    if (typeof item === "string") {
      return item.replace(
        /[^.!?]*\b(?:cannot|can't|unable|requires?|needs?|without|lack(?:s|ing)?|no)\b[^.!?]*\b(?:stem separation|isolated stems?|stem analysis)\b[^.!?]*[.!?]?/gi,
        replacement,
      );
    }
    if (Array.isArray(item)) return item.map(rewrite);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([key, child]) => [key, rewrite(child)]));
    }
    return item;
  };
  return rewrite(value) as T;
}

function sanitizeUnreconciledIdentityClaims<T extends Record<string, any>>(
  value: T,
  evidence?: Record<string, unknown> | null,
): T {
  const reconciliation = evidence?.reconciliation && typeof evidence.reconciliation === "object"
    ? evidence.reconciliation as Record<string, unknown> : {};
  const reconciled = Array.isArray(reconciliation.reconciledFields)
    ? reconciliation.reconciledFields.filter((field): field is string => typeof field === "string") : [];
  const conflicts = Array.isArray(reconciliation.conflicts)
    ? reconciliation.conflicts.filter((item): item is Record<string, unknown> => !!item && typeof item === "object") : [];
  const required = ["album", "releaseDate", "isrc", "upc", "label"];
  const fullyReconciled = required.every(field => reconciled.includes(field)
      && typeof evidence?.[field] === "string" && (evidence[field] as string).trim().length > 0)
    && !conflicts.some(item => required.includes(String(item.field ?? "")));
  const genreValue = typeof evidence?.genre === "string" ? evidence.genre.trim()
    : Array.isArray(evidence?.genres) ? evidence.genres.filter((item): item is string => typeof item === "string").join(" ").trim() : "";
  const genreReconciled = Boolean(genreValue) && reconciled.includes("genre")
    && !conflicts.some(item => String(item.field ?? "") === "genre");
  const rewrite = (item: unknown): unknown => {
    if (typeof item === "string") {
      let result = fullyReconciled ? item : item.replace(
        /[^.!?]*\b(?:RECONCILED|reconciled)\s+(?:release|catalog(?:ue)?)\s+(?:details|identity|metadata)[^.!?]*[.!?]?/g,
        "Release details remain subject to independent source reconciliation.",
      );
      if (!genreReconciled) {
        result = result
          .replace(/First,\s*confirm that both providers independently assign[^.!?]*primary genre[^.!?]*[.!?]?/gi,
            "Page 2 records genre as unavailable; provider genre tags have not been source-reconciled.")
          .replace(/[^.!?]*\bstrong platform consensus\b[^.!?]*[.!?]?/gi,
            "No platform genre consensus is established while Page 2 records genre as unavailable.");
      }
      return result;
    }
    if (Array.isArray(item)) return item.map(rewrite);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([key, child]) => [key, rewrite(child)]));
    }
    return item;
  };
  return rewrite(value) as T;
}

function sanitizeUnsupportedIdentityConflictClaims<T extends Record<string, any>>(
  value: T,
  evidence?: Record<string, unknown> | null,
): T {
  const reconciliation = evidence?.reconciliation && typeof evidence.reconciliation === "object"
    ? evidence.reconciliation as Record<string, unknown> : {};
  const conflictRecords = [
    ...(Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : []),
    ...(Array.isArray(reconciliation.releaseContextDifferences) ? reconciliation.releaseContextDifferences : []),
  ].filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)));
  const supportedFields = new Set(conflictRecords.map((item) => String(item.field ?? "")).filter(Boolean));
  const conflictedValues = conflictRecords
    .filter((item) => ["title", "artist", "album", "releaseDate", "isrc", "upc", "label"].includes(String(item.field ?? "")))
    .flatMap((item) => Array.isArray(item.values) ? item.values : [])
    .filter((value): value is string => typeof value === "string" && value.trim().length >= 3)
    .map((value) => value.trim().toLowerCase());
  const fieldPatterns: Array<[string, RegExp]> = [
    ["title", /\b(?:track )?title\b/i],
    ["artist", /\bartist\b/i],
    ["album", /\balbum\b/i],
    ["releaseDate", /\brelease[- ]date\b|\bdate of release\b/i],
    ["isrc", /\bISRC\b/i],
    ["upc", /\bUPC\b/i],
    ["label", /\blabel\b/i],
    ["genre", /\bgenre\b/i],
  ];
  const conflictLanguage = /\b(?:conflict(?:s|ing)?|contradict(?:ory|s)?|discrepanc(?:y|ies)|inconsistent|unresolved|differ(?:s|ent|ing)|do not match|does not match)\b/i;
  const rewrite = (item: unknown): unknown => {
    if (typeof item === "string") {
      const sentences = item.split(/(?<=[.!?])\s+(?=[A-Z])/).filter((sentence) => {
        const normalized = sentence.toLowerCase();
        if (conflictedValues.some((candidate) => normalized.includes(candidate))) return false;
        if (!conflictLanguage.test(sentence)) return true;
        const mentionedFields = fieldPatterns.filter(([, pattern]) => pattern.test(sentence)).map(([field]) => field);
        return mentionedFields.length === 0 || mentionedFields.every((field) => supportedFields.has(field));
      });
      return sentences.length ? sentences.join(" ").trim()
        : "The recording identity remains unresolved across source records; use the reconciliation findings to confirm the correct title and release edition before external pitching or campaign execution.";
    }
    if (Array.isArray(item)) return item.map(rewrite);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([key, child]) => [key, rewrite(child)]));
    }
    return item;
  };
  return rewrite(value) as T;
}

function sanitizeMeasurementQualityNarrative<T extends Record<string, any>>(value: T): T {
  const measurementQuality = /\b(?:RMS|dBFS|LUFS|crest factor|spectral centroid|spectral flatness|spectral rolloff|low[- ]band energy|mid[- ]band energy|high[- ]band energy|energy ratio)\b/i;
  const evaluativeClaim = /\b(?:suggests?|indicates?|reflects?|demonstrates?|proves?|confirms?|shows?|ensures?|helps?)\b.{0,120}\b(?:professional|well[- ]balanced|balanced mix|balanced mid[- ]range presence|bright tonal balance|mastering|mastered|solid bass|clear tonal structure|without excessive noise|reducing harshness|harshness|controlled high[- ]frequency|upbeat production|mix quality|production quality|mask(?:ing)?)\b/i;
  const interventionClaim = /\b(?:boost|cut|compress(?:ion)?|limiter|limit(?:ing)?|side[- ]chain|equaliz(?:e|ing)|EQ|raise|increase|reduce|lower|re-quantiz|hard[- ]lock)\b/i;
  const neutral = "Signal measurements are descriptive characteristics; they do not establish mix balance, production quality or mastering readiness.";
  const productionNeutral = "Use full-mix listening and a confirmed technical fault to decide whether any production change is needed. RMS, LUFS, spectral centroid, spectral rolloff and band-energy ratios are descriptive measurements; by themselves they do not establish masking, harshness, bass balance, stereo quality, headroom or mastering readiness. Confirm any processing against the approved release specification.";
  const industryNeutral = "General industry practice is to base production changes on full-mix listening, an identified technical fault and a destination-specific release specification. RMS, LUFS and spectral descriptors alone do not establish masking, harshness, headroom or mastering readiness; any processing decision should be checked against the approved delivery requirements.";
  const cleanText = (input: string, fallback = neutral, minimumLength = 0): string => {
    const sentences = input.split(/(?<=[.!?])\s+(?=[A-Z])/);
    const kept = sentences.filter((sentence) => {
      if (!measurementQuality.test(sentence)) return true;
      if (evaluativeClaim.test(sentence) || interventionClaim.test(sentence)) return false;
      if (/\bLUFS\b/i.test(sentence) && /\b(?:target|aim|limiter|mastering|raise|increase|push)\b/i.test(sentence)) return false;
      return true;
    });
    const cleaned = kept.join(" ").trim();
    if (!cleaned) return fallback;
    return minimumLength > 0 && cleaned.length < minimumLength ? fallback + " " + cleaned : cleaned;
  };
  const result = { ...value };
  if (typeof result.executiveSummary === "string") result.executiveSummary = cleanText(result.executiveSummary, neutral, 120);
  if (typeof result.creativeIdentity === "string") result.creativeIdentity = cleanText(result.creativeIdentity, neutral, 100);
  if (typeof result.productionArrangementGuidance === "string") {
    result.productionArrangementGuidance = cleanText(result.productionArrangementGuidance, productionNeutral, 240);
  }
  if (typeof result.industryPractice === "string") result.industryPractice = cleanText(result.industryPractice, industryNeutral, 160);
  for (const key of ["promotionPlan", "labelPartnerFit"]) {
    const nested = result[key] && typeof result[key] === "object" ? { ...result[key] } : null;
    if (nested && typeof nested.industryPractice === "string") {
      nested.industryPractice = cleanText(nested.industryPractice, industryNeutral, 160);
      result[key] = nested;
    }
  }
  for (const key of ["strengths", "risks", "listeningChecks"]) {
    if (Array.isArray(result[key])) result[key] = result[key].map((item: unknown) => typeof item === "string" ? cleanText(item) : item);
  }
  return result as T;
}

function provisionalTonalResolution(sonicDna:Record<string,unknown>|null|undefined):Record<string,unknown>|null{
  if(!sonicDna)return null;
  const harmonic=sonicDna.harmonicFeatures&&typeof sonicDna.harmonicFeatures==="object"&&!Array.isArray(sonicDna.harmonicFeatures)
    ?sonicDna.harmonicFeatures as Record<string,unknown>:{};
  const candidate=sonicDna.tonalResolution??harmonic.tonalResolution;
  return candidate&&typeof candidate==="object"&&!Array.isArray(candidate)
    ?candidate as Record<string,unknown>:null;
}
function provisionalTonalSummary(resolution:Record<string,unknown>):string{
 const candidates=Array.isArray(resolution.candidates)?resolution.candidates:[];
 const labels=candidates.map(value=>{
  if(!value||typeof value!=="object"||Array.isArray(value))return "";
  const item=value as Record<string,unknown>,tonic=typeof item.tonic==="string"?item.tonic:typeof item.key==="string"?item.key:"",mode=typeof item.mode==="string"?item.mode:"";
  return [tonic,mode].filter(Boolean).join(" ");
 }).filter(Boolean).slice(0,3);
 if(!labels.length&&typeof resolution.tonic==="string"&&typeof resolution.mode==="string")labels.push(resolution.tonic+" "+resolution.mode);
 return "Competing key readings: "+(labels.join("; ")||"no stable reading")+
  ". These readings are too close to assign one key. Listen for melodic resolution and bass-root movement before setting key metadata or changing the arrangement.";
}

function reconcileProvisionalTonalCopy<T>(value:T,statement:string):T{
  const keyRelated=/(?:\b[A-G](?:#|b)?[\s\u2011-]+(?:major|minor)\b|\bkey\b|\btonal\b|\btonality\b)/i;
  if(typeof value==="string"){
    const sentences=value.split(/(?<=[.!?])\s+/);
    if(!sentences.some(sentence=>keyRelated.test(sentence)))return value;
    return [statement,...sentences.filter(sentence=>!keyRelated.test(sentence))].filter(Boolean).join(" ") as T;
  }
  if(Array.isArray(value))return value.map(item=>reconcileProvisionalTonalCopy(item,statement)) as T;
  if(value&&typeof value==="object"){
    const result:Record<string,unknown>={};
    for(const [key,item] of Object.entries(value as Record<string,unknown>))result[key]=reconcileProvisionalTonalCopy(item,statement);
    return result as T;
  }
  return value;
}


function hasAuthoritativeArtistDevelopmentContext(evidence: Record<string, unknown> | null | undefined): boolean {
  if (!evidence) return false;
  const context = evidence.artistDevelopmentContext;
  if (context && typeof context === "object" && !Array.isArray(context) && Object.keys(context as Record<string, unknown>).length > 0) return true;
  if (typeof context === "string" && context.trim()) return true;
  const suppliedFields = ["artistGoals", "repertoire", "creativePriorities", "careerStage", "teamContext", "artistStory", "artistBio"];
  if (suppliedFields.some((key) => {
    const value = evidence[key];
    return Array.isArray(value) ? value.length > 0
      : typeof value === "string" ? value.trim().length > 0
        : Boolean(value && typeof value === "object" && Object.keys(value as Record<string, unknown>).length > 0);
  })) return true;
  const external = evidence.externalResearch && typeof evidence.externalResearch === "object"
    ? evidence.externalResearch as Record<string, unknown> : {};
  const externalResult = external.result && typeof external.result === "object"
    ? external.result as Record<string, unknown> : {};
  const items = [
    ...(Array.isArray(external.items) ? external.items : []),
    ...(Array.isArray(external.sources) ? external.sources : []),
    ...(Array.isArray(externalResult.items) ? externalResult.items : []),
  ];
  const artistName = String(evidence.artist ?? (evidence.identity && typeof evidence.identity === "object"
    ? (evidence.identity as Record<string, unknown>).artist ?? "" : "")).trim().toLowerCase();
  return items.some((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    const quality = String(item.sourceQuality ?? item.quality ?? "").toLowerCase();
    const url = String(item.sourceUrl ?? item.url ?? "").trim();
    const sourceText = [item.title, item.summary, item.description].map(value => String(value ?? "")).join(" ").toLowerCase();
    return Boolean(url && ["primary", "official", "authoritative"].includes(quality)
      && artistName && sourceText.includes(artistName));
  });
}

function applyContextBoundAandRFallback<T extends Record<string, any>>(
  assessment: T,
  evidence: Record<string, unknown> | null | undefined,
): T {
  const reconciliation = evidence?.reconciliation && typeof evidence.reconciliation === "object"
    ? evidence.reconciliation as Record<string, unknown> : {};
  const conflicts = Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : [];
  const releaseDifferences = Array.isArray(reconciliation.releaseContextDifferences) ? reconciliation.releaseContextDifferences : [];
  const identityConflictFields = conflicts
    .filter((item) => item && typeof item === "object" && ["title", "artist", "isrc"].includes(String((item as Record<string, unknown>).field)))
    .map((item) => String((item as Record<string, unknown>).field));
  const releaseContextDifferenceFields = releaseDifferences
    .filter((item) => item && typeof item === "object" && ["releaseDate", "album"].includes(String((item as Record<string, unknown>).field)))
    .map((item) => String((item as Record<string, unknown>).field));
  const hasMaterialIdentityConflict = identityConflictFields.length > 0 || releaseContextDifferenceFields.length > 0;
  if (hasAuthoritativeArtistDevelopmentContext(evidence) && !hasMaterialIdentityConflict) return assessment;
  const contextDependentText = JSON.stringify({
    executiveSummary: assessment.executiveSummary,
    creativeIdentity: assessment.creativeIdentity,
    releaseStrategy: assessment.releaseStrategy,
    laneHypothesis: assessment.laneHypothesis,
    referencesToVerify: assessment.referencesToVerify,
    verificationMethod: assessment.verificationMethod,
    promotionPlan: assessment.promotionPlan,
    labelPartnerFit: assessment.labelPartnerFit,
    executionPlan: assessment.executionPlan,
  }) ?? "";
  const unsupportedArtistHistory = /\b(?:legacy|posthumous|estate|anniversary|reissue|archival|archive|catalog(?:ue)?\s+(?:reactivation|activation|monetization)|heritage|iconic|cultural\s+(?:capital|impact)|historic(?:al)?\s+(?:performance|influence|catalog|milestone|chart)|chart history|certification|publishing history|global(?:ly)? recognized|worldwide fanbase|established\s+(?:legacy|global|international)|career milestone|classic(?:al)?\s+(?:pop|r&b|hip-hop|ballad)|signature\s+(?:style|sound|delivery)|retro slow jam)\b/i;
  if (!hasMaterialIdentityConflict && !unsupportedArtistHistory.test(contextDependentText)) return assessment;
  const narrativeHistoryClaim = unsupportedArtistHistory.test(JSON.stringify({
    executiveSummary: assessment.executiveSummary,
    creativeIdentity: assessment.creativeIdentity,
  }) ?? "");
  const result = { ...assessment } as Record<string, any>;
  const sourceGenre = typeof evidence?.genre === "string" ? evidence.genre.trim() : "";
  const primaryLane = sourceGenre && !/^unconfirmed/i.test(sourceGenre)
    ? sourceGenre
    : typeof result.aAndRPositioning?.primaryLane === "string" && !/^unconfirmed/i.test(result.aAndRPositioning.primaryLane)
      ? result.aAndRPositioning.primaryLane : "";
  const releaseContext = String(evidence?.releaseContext ?? "").toUpperCase();
  const releaseDateDetermined = evidence?.releaseDateStatus === "DETERMINED"
    && (releaseContext === "PRE_RELEASE" || releaseContext === "POST_RELEASE");
  const identityUnresolved = hasMaterialIdentityConflict || !releaseDateDetermined;

  if (identityConflictFields.length) {
    const fields = identityConflictFields.map((field) => field === "title" ? "recording title" : field === "artist" ? "artist attribution" : "ISRC identity").join(", ");
    result.executiveSummary = "The submitted recording has unresolved source differences in its " + fields + ". Resolve these fields against authoritative records before treating the audio as a specific catalogue release or building external A&R pitches. Direct audio measurements remain available for technical review, but they do not resolve catalogue identity.";
    result.creativeIdentity = "A recording-specific creative identity is held pending resolution of the disputed " + fields + ". Use the uploaded master for descriptive listening review, then finalize the artist proposition only after the correct recording identity and release edition are confirmed.";
  } else if (narrativeHistoryClaim) {
    result.executiveSummary = "This assessment separates direct audio observations from artist biography, career context and commercial performance. No artist-development brief or artist-specific primary source was supplied, so positioning and campaign claims remain provisional until those facts are confirmed.";
    result.creativeIdentity = primaryLane
      ? "The source-returned " + primaryLane + " tag is a preliminary catalogue descriptor. A distinctive artist identity and creative proposition require a full human listening review and artist-supplied biography, repertoire and goals; no historical influence or signature style is inferred."
      : "The available audio supports descriptive listening review, but artist biography, career context and a distinctive creative proposition require artist-supplied information and human review.";
  }
  result.releaseStrategy = {
    ...(result.releaseStrategy ?? {}),
    recommendation: "Build the release plan only after the recording identity and release lifecycle are established from authoritative records. This audit does not include a supplied artist-development brief, verified rights clearance, delivery approval, audience baseline or campaign resources. Resolve outstanding identity and release-date differences first; then use the artist's stated goals, approved repertoire and cleared assets to shape a specific platform pitch, press kit and rollout.",
    priorities: [
      "Resolve any title, artist, ISRC or release-edition differences against authoritative source records before external pitching.",
      "Confirm master and composition rights, contributor credits, delivery specifications, release status and asset approvals with the responsible parties.",
      "Supply the artist's goals, repertoire, target territories, team capacity and approved biography before finalizing a release-specific rollout.",
    ],
  };

  result.laneHypothesis = primaryLane
    ? "A source-returned " + primaryLane + " tag provides a preliminary catalogue descriptor, not an artist market position. No comparable-artist set, audience segment or territory opportunity can be supported without supplied artist goals, repertoire, career-stage information and dated market evidence."
    : "No provider-backed primary genre or artist-development context is available. Hold the lane hypothesis and comparable-artist selection as research tasks until an artist profile, repertoire, goals and target-territory brief are supplied.";
  result.referencesToVerify = [
    "Review the supplied artist biography, goals, repertoire and creative priorities before choosing comparable acts; these inputs are not present in this audit.",
    "Shortlist active peers only after matching career stage, repertoire, target territory and current release activity using primary or official sources.",
    "Compare documented release activity, official partner rosters and source-attributed audience metrics for the same reporting period; do not infer audience overlap from genre tags.",
  ];
  result.verificationMethod = "Once the artist profile and intended territory are supplied, define comparable-selection criteria around repertoire, creative direction, career stage and current release activity. Use dated primary sources for peer releases and official partner information, and platform-native analytics for audience comparisons. Record the source, territory, reporting period and method for each metric; do not use artist fame, biography or genre tags as a substitute for comparable evidence.";

  const lifecycle = !releaseDateDetermined || identityUnresolved ? "UNDETERMINED" : releaseContext;
  const preRelease = lifecycle === "PRE_RELEASE"
    ? "Before the confirmed release date, assemble the artist-approved biography, release proposition, rights-cleared artwork and short-form assets. Verify metadata, credits, delivery requirements and editorial-pitch eligibility through current official platform tools; assign an owner and deadline to each open item."
    : lifecycle === "POST_RELEASE"
      ? "The confirmed release window has passed, so do not frame this recording as an upcoming new release. Use this stage to confirm approved assets, update eligible platform information and define a post-release discovery objective from the artist's supplied goals; no historical milestone or catalogue-reactivation campaign is assumed."
      : "Release timing is not established. Do not schedule a pre-release campaign or submit an upcoming-release pitch until recording identity, release edition, date, rights and delivery status are confirmed. Use this stage to resolve those items and assemble the artist-approved story and cleared asset requirements.";
  const releaseWindow = lifecycle === "PRE_RELEASE"
    ? "For the confirmed release window, prepare an artist-approved editorial pitch using source-verified identity, genre, release date and a concise story supplied by the artist. Check current platform eligibility and lead times before submission; no playlist acceptance, placement or audience response is implied."
    : lifecycle === "POST_RELEASE"
      ? "The original release window has passed. Do not present this as a new-release pitch; use official platform tools only for eligible metadata updates, approved versions or other objectives confirmed by the artist and rights holders."
      : "Do not represent the recording as a new release or eligible for an upcoming editorial window until its release date, edition, rights and delivery status are confirmed. Prepare the pitch framework only; hold submission until the source record supports it.";
  const postRelease = "After the release lifecycle is confirmed, build a follow-through plan around approved artist-owned content and source-attributed platform analytics. Track discovery, engagement and conversion only when official dashboards provide the metric, reporting period and method; otherwise record the measurement as unavailable and do not invent targets or outcomes.";
  const promotion = result.promotionPlan && typeof result.promotionPlan === "object" ? result.promotionPlan : {};
  result.promotionPlan = {
    ...promotion,
    preRelease,
    releaseWindow,
    postRelease,
    contentIdeas: [
      "Prepare an artist-approved biography and press-kit profile from supplied credits, goals and repertoire.",
      "Develop a rights-cleared visual identity, artwork treatment and short-form asset package for the confirmed release.",
      "Create a human-reviewed performance or production excerpt with contributor permissions and usage rights confirmed.",
      "Prepare a behind-the-song or creative-process feature using artist-supplied facts and approved interview material.",
    ],
    pitchingAngles: [
      "Lead with the source-confirmed recording identity and provider-returned genre; state unresolved fields plainly.",
      "Describe the artist's creative proposition using supplied biography, repertoire and goals rather than assumed history.",
      "Explain the release objective and target territory only when supported by the artist brief and current research.",
    ],
    playlistCategories: primaryLane ? [
      primaryLane + " discovery and emerging artist playlists",
      primaryLane + " and adjacent lane discovery selections",
      "Independent " + primaryLane + " new release programming",
    ] : [
      "Independent artist discovery playlists",
      "Genre-led new music selections",
      "Emerging artist editorial discovery",
    ],
    industryPractice: typeof promotion.industryPractice === "string" && promotion.industryPractice.length >= 120
      ? promotion.industryPractice
      : "General industry practice: align platform pitches with the confirmed release lifecycle, source-verified metadata, rights-cleared assets and an artist-approved story. Submit only through current official platform tools and track responses from source-attributed dashboards; no placement is implied.",
  };

  const labelFit = result.labelPartnerFit && typeof result.labelPartnerFit === "object" ? result.labelPartnerFit : {};
  result.labelPartnerFit = {
    ...labelFit,
    partnerProfile: "Assess independent distribution, label services, publishing administration, sync licensing and management as separate partner categories. The right fit depends on supplied career goals, catalogue depth, team capacity, rights control, territory needs and resources; this audit does not establish partner interest or recommend signing.",
    criteriaToDemonstrate: [
      "A clear artist proposition supported by an approved biography, repertoire and creative priorities.",
      "Documented master and composition rights, contributor credits, splits and clearance status.",
      "A coherent creative direction demonstrated across approved recordings and authorized visual or live assets.",
      "A realistic release plan with accountable owners, resources, target territory and delivery requirements.",
    ],
    diligenceBeforeContact: "Before contact, verify the partner's current roster, submission route, service scope, rights requested, term, territory, exclusivity, recoupment and reporting terms from official materials. Confirm master and composition ownership separately, check contributor agreements and clearances, and obtain qualified legal review where terms affect rights. No partner interest is implied.",
    industryPractice: "General industry practice: compare partner categories by rights scope, term, territory, distribution capability, reporting transparency, recoupment, creative control and service fit. Verify all terms from official materials and assess them against the artist's stated objectives; this guidance does not imply interest from any label, distributor, publisher or manager.",
  };

  result.executionPlan = {
    ...(result.executionPlan ?? {}),
    days30: "Confirm recording identity and release context; assemble the artist brief with biography, goals, repertoire, creative priorities, team and target territory. Verify rights, credits and delivery, prepare an approved press-kit outline, and assign an owner and evidence source to each open item.",
    days60: "Develop artist positioning from the supplied story and repertoire; create a visual direction, artwork, press assets and short-form concepts with permissions. Build platform-specific pitch narratives and proposed playlist archetypes, then define a measurement plan with source, reporting period, baseline and responsible owner.",
    days90: "Execute only the approved rollout for the confirmed release lifecycle. Submit pitches through current official tools, distribute cleared assets and document responses; review verified platform analytics for the stated period, record unavailable measures honestly and agree the next development actions with the artist and team.",
  };
  return result as T;
}

export function sanitizeAssessmentForEvidence<T extends Record<string, any>>(
  assessment: T,
  sonicDna: Record<string, unknown> | null | undefined,
  evidence?: Record<string,unknown> | null,
): T {
  const reliableTempo = isReliableTempo(sonicDna as TempoEvidence);
  const classification = sonicDna?.genreClassification;
  const genre = classification && typeof classification === "object"
    ? classification as Record<string, unknown>
    : null;
  const sourceEvidence = evidence && typeof evidence === "object" ? evidence : {};
  const sourceGenre = typeof sourceEvidence.genre === "string" ? sourceEvidence.genre.trim() : "";
  const fieldProvenance = sourceEvidence.fieldProvenance && typeof sourceEvidence.fieldProvenance === "object"
    ? sourceEvidence.fieldProvenance as Record<string, unknown> : {};
  const genreProvider = typeof fieldProvenance.genre === "string" ? fieldProvenance.genre.trim().toLowerCase() : "";
  const sourceRows = [
    ...(Array.isArray(sourceEvidence.sources) ? sourceEvidence.sources : []),
    ...(Array.isArray(sourceEvidence.catalogSources) ? sourceEvidence.catalogSources : []),
  ].filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object" && !Array.isArray(row)));
  const hasSourceReturnedGenre = Boolean(sourceGenre && genreProvider && sourceRows.some(row => {
    const provider = String(row.provider ?? row.platform ?? "").trim().toLowerCase();
    const evidenceClass = String(row.evidenceClass ?? "").trim().toUpperCase();
    const status = String(row.status ?? "").trim().toLowerCase();
    return provider === genreProvider && (evidenceClass === "RECOGNIZED" || status === "recognized" || status === "matched" || status === "cross_checked");
  }));
  const hasProviderGenre = Boolean(
    (genre && typeof genre.primaryGenre === "string" && genre.primaryGenre.trim() && genre.abstained !== true)
      || hasSourceReturnedGenre,
  );
  let result = stripUnsupportedClaims(assessment, !reliableTempo, !hasProviderGenre, !hasVerifiedCommercialMetrics(evidence), !hasVocalAnalysis(sonicDna), !isReliableKey(sonicDna)) as T;
  const measuredLoudness = sonicDna?.loudnessLufs;
  const suppressLoudnessOptimisation = typeof measuredLoudness === "number" && Number.isFinite(measuredLoudness) && Math.abs(measuredLoudness + 11) <= 0.6;
  const measuredCentroid = sonicDna?.spectralCentroidHz;
  const suppressBrightTimbre = typeof measuredCentroid === "number" && Number.isFinite(measuredCentroid) && measuredCentroid <= 2_000;
  result = stripUnsupportedTechnicalClaims(result, suppressLoudnessOptimisation, suppressBrightTimbre, typeof sonicDna?.dynamicRangeDb === "number" ? sonicDna.dynamicRangeDb : undefined) as T;
  result = stripMismatchedMeasuredNumericClaims(result, sonicDna) as T;
  result = sanitizeUnsupportedIdentityConflictClaims(result, evidence);
  result = sanitizeMeasurementQualityNarrative(result);
  result = sanitizeUnreconciledIdentityClaims(result, evidence);
  // Catalogue identity and provider reconciliation are metadata diligence,
  // not artistic or recording-performance strengths. Keep those facts in the
  // identity section; never let them inflate SWOT or Page 4 creative findings.
  const sanitizedAssessment = result as Record<string, any>;
  if (Array.isArray(sanitizedAssessment.strengths)) {
    sanitizedAssessment.strengths = sanitizedAssessment.strengths.filter((item: unknown) =>
      typeof item === "string" &&
      !/\b(?:reconciled|cross-checked|matched|confirmed)\b.{0,100}\b(?:metadata|catalog(?:ue)?|artist identity|recording identity|ISRC|UPC|release date|provider|platform)\b|\b(?:metadata|catalog(?:ue)?|artist identity|recording identity|ISRC|UPC|release date|provider|platform)\b.{0,100}\b(?:reconciled|cross-checked|matched|confirmed)\b/i.test(item)
    );
  }
  const humanReview=result.humanVocalReview&&typeof result.humanVocalReview==="object"&&!Array.isArray(result.humanVocalReview)
    ?result.humanVocalReview as Record<string,unknown>:{};
  const humanVocalReviewConfirmed=humanReview.status==="CONFIRMED"&&humanReview.scope==="human_vocal_presence"&&humanReview.source==="USER_REVIEW";
  result = sanitizeStemVerificationClaims(result,humanVocalReviewConfirmed);

  if (hasAlbumConflict(evidence)) {
    result = sanitizeAlbumConflictClaims(result) as T;
    if (Array.isArray(result.evidenceGaps) && !result.evidenceGaps.some((gap:unknown)=>typeof gap==="string"&&/album metadata is present but conflicting/i.test(gap))) {
      result.evidenceGaps.push(ALBUM_CONFLICT_RATIONALE);
    }

  }

  const mutable = result as Record<string, any>;
  // Listening checklist entries are human review prompts, not asserted findings.
  // Preserve the supplied prompts even when their wording mentions listeners,
  // replay or lane concepts that the claim sanitizer correctly suppresses elsewhere.
  if (Array.isArray(assessment.humanListeningChecklist)) {
    mutable.humanListeningChecklist = assessment.humanListeningChecklist
      .filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0);
  }
  // Playlist category names are explicitly proposed research targets, not provider-backed
  // genre claims. Preserve their source labels while keeping the surrounding freeform
  // genre assertions subject to the normal evidence sanitizer.
  const originalPromotion = assessment.promotionPlan && typeof assessment.promotionPlan === "object" && !Array.isArray(assessment.promotionPlan)
    ? assessment.promotionPlan as Record<string, unknown> : null;
  if (Array.isArray(originalPromotion?.playlistCategories)) {
    const promotion = mutable.promotionPlan && typeof mutable.promotionPlan === "object" && !Array.isArray(mutable.promotionPlan)
      ? mutable.promotionPlan as Record<string, unknown> : {};
    promotion.playlistCategories = originalPromotion.playlistCategories
      .filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
      .map((item: string) => stripUnsupportedClaims(
        item.trim(), !reliableTempo, false, !hasVerifiedCommercialMetrics(evidence),
        !hasVocalAnalysis(sonicDna), !isReliableKey(sonicDna),
      ))
      .filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0);
    mutable.promotionPlan = promotion;
  }
  const scorecardDefaults = {
    tempoLaneFit: { score: null, rationale: TEMPO_UNAVAILABLE_RATIONALE },
    rhythmicConsistency: { score: null, rationale: RHYTHM_UNAVAILABLE_RATIONALE },
    tonalConsensus: { score: null, rationale: "Not scored: a confirmed tonal resolver result and its consensus diagnostics are not available; no provisional-key penalty is applied." },
    dynamicRangeLoudness: { score: null, rationale: "Not scored: RMS-envelope spread and RMS dBFS are descriptive signal measurements, not mastering-readiness criteria. No destination-specific integrated-loudness, loudness-range or true-peak targets were supplied for this release." },
    metadataCompleteness: { score: null, rationale: "Not scored: fewer than two source-attributed core release fields are available to support a reproducible completeness assessment; populate and reconcile identity metadata first for this release." },
    releaseReadiness: { score: null, rationale: "Not scored: source-verified rights clearance, delivery confirmation, release status and master approval are not all present for this specific release; no readiness score is inferred." },
  };
  mutable.scorecard = { ...scorecardDefaults, ...(mutable.scorecard ?? {}) };
  if (result.scorecard) {
    const tempoDimension = result.scorecard.tempoLaneFit;
    const rhythmDimension = result.scorecard.rhythmicConsistency;
    const primaryGenre = hasProviderGenre && genre && typeof genre.primaryGenre === "string" ? findGenre(genre.primaryGenre) : null;
    const bpm = typeof sonicDna?.bpm === "number" && Number.isFinite(sonicDna.bpm) ? sonicDna.bpm : null;
    if (!reliableTempo || bpm === null) {
      if (tempoDimension) result.scorecard.tempoLaneFit = { score: null, rationale: TEMPO_UNAVAILABLE_RATIONALE };
    } else if (!primaryGenre?.tempoHints) {
      if (tempoDimension) result.scorecard.tempoLaneFit = { score: null, rationale: "Not scored: the voting-confirmed uploaded-master tempo is available, but no source-backed primary genre with a reference tempo range is available for a defensible tempo-to-lane comparison." };
    } else {
      const [low, high] = primaryGenre.tempoHints;
      const distance = bpm < low ? low - bpm : bpm > high ? bpm - high : 0;
      const score = Math.round(Math.max(0, 1 - distance / Math.max(12, high - low)) * 100);
      if (tempoDimension) result.scorecard.tempoLaneFit = {
        score,
        rationale: "Tempo-band fit compares the voting-confirmed uploaded-master BPM against the " + primaryGenre.label + " reference range of " + low + "–" + high + " BPM; this is a positioning heuristic, not a market-performance or audience-response score.",
      };
    }
    const harmonic = sonicDna?.harmonicFeatures && typeof sonicDna.harmonicFeatures === "object"
      ? sonicDna.harmonicFeatures as Record<string, unknown> : {};
    const tonalResolution = harmonic.tonalResolution && typeof harmonic.tonalResolution === "object"
      ? harmonic.tonalResolution as Record<string, unknown>
      : sonicDna?.tonalResolution && typeof sonicDna.tonalResolution === "object"
        ? sonicDna.tonalResolution as Record<string, unknown> : {};
    const tonalDimension = result.scorecard.tonalConsensus ?? scorecardDefaults.tonalConsensus;
    if (isReliableKey(sonicDna)) {
      const bootstrapShare = tonalResolution.bootstrapShare;
      const windowAgreement = tonalResolution.windowAgreement;
      const runnerUpMargin = tonalResolution.runnerUpMargin;
      const thresholds = tonalResolution.thresholds && typeof tonalResolution.thresholds === "object"
        ? tonalResolution.thresholds as Record<string, unknown> : {};
      const requiredMargin = typeof thresholds.minRunnerUpMargin === "number" && thresholds.minRunnerUpMargin > 0
        ? thresholds.minRunnerUpMargin : 0.025;
      if (typeof bootstrapShare === "number" && Number.isFinite(bootstrapShare)
        && typeof windowAgreement === "number" && Number.isFinite(windowAgreement)
        && typeof runnerUpMargin === "number" && Number.isFinite(runnerUpMargin)) {
        const marginScore = Math.max(0, Math.min(1, runnerUpMargin / requiredMargin));
        const score = Math.round(100 * (0.4 * Math.max(0, Math.min(1, bootstrapShare))
          + 0.4 * Math.max(0, Math.min(1, windowAgreement)) + 0.2 * marginScore));
        result.scorecard.tonalConsensus = {
          score,
          rationale: "CONFIRMED tonal centre " + String(tonalResolution.tonic ?? sonicDna?.key) + " " + String(tonalResolution.mode ?? sonicDna?.mode)
            + "; score reflects resolver bootstrap share, window agreement and runner-up margin only, not artistic quality or harmonic sophistication.",
        };
      } else {
        result.scorecard.tonalConsensus = {
          score: null,
          rationale: "The tonal resolver CONFIRMED the reported key, so no unresolved-key penalty is applied; numeric consensus diagnostics were incomplete and no substitute score is inferred.",
        };
      }
    } else {
      result.scorecard.tonalConsensus = {
        score: null,
        rationale: "Not scored: the tonal resolver did not confirm a single key; provisional alternatives remain visible as unresolved evidence rather than a negative musical-quality score.",
      };
    }
    const rhythm = sonicDna?.rhythmFeatures && typeof sonicDna.rhythmFeatures === "object"
      ? sonicDna.rhythmFeatures as Record<string, unknown> : {};
    const beatTimes = Array.isArray(rhythm.beatTimesSeconds)
      ? rhythm.beatTimesSeconds.filter((value): value is number => typeof value === "number" && Number.isFinite(value)) : [];
    const tempoVerdict = rhythm.tempoVerdict && typeof rhythm.tempoVerdict === "object" ? rhythm.tempoVerdict as Record<string, unknown> : {};
    const votingConfirmed = tempoVerdict.confirmation_status === "CONFIRMED";
    const stableGrid = rhythm.beatGridStatus === "measured" || rhythm.beatGridStatus === "stable" || (votingConfirmed && rhythm.beatGridStatus === "tentative");
    if (!reliableTempo || !stableGrid || beatTimes.length < 8) {
      if (rhythmDimension) result.scorecard.rhythmicConsistency = { score: null, rationale: RHYTHM_UNAVAILABLE_RATIONALE };
    } else {
      const intervals = beatTimes.slice(1).map((value, index) => value - beatTimes[index]).filter((value) => value > 0);
      const mean = intervals.reduce((sum, value) => sum + value, 0) / Math.max(1, intervals.length);
      const variance = intervals.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) / Math.max(1, intervals.length);
      const coefficientOfVariation = mean > 0 ? Math.sqrt(variance) / mean : 1;
      const score = Math.round(Math.max(0, Math.min(1, 1 - coefficientOfVariation / 0.2)) * 100);
      if (rhythmDimension) result.scorecard.rhythmicConsistency = {
        score,
        rationale: (votingConfirmed ? "Voting-confirmed tempo anchors " : "Beat-grid tempo anchors ") + intervals.length + " beat intervals; coefficient of variation describes measured timing consistency, not groove quality, emotional feel or listener response.",
      };
    }
    const metadata = deriveMetadataCompleteness(evidence);
    result.scorecard.metadataCompleteness = metadata ?? {
      score: null,
      rationale: hasAlbumConflict(evidence) ? "Not scored: fewer than two source-attributed identity fields are available for a stable completeness estimate; the album conflict is documented in the reconciliation section and remains unresolved." : "Not scored: fewer than two source-attributed core release fields are available to support a reproducible completeness assessment; populate and reconcile identity metadata first for this release.",
    };
    const readinessVerified = evidence?.rightsClearanceVerified === true
      && evidence?.deliveryConfirmed === true
      && evidence?.releaseStatusVerified === true
      && evidence?.masterApprovalVerified === true;
    if (result.scorecard.releaseReadiness && !readinessVerified) {
      result.scorecard.releaseReadiness = {
        score: null,
        rationale: "Not scored: source-verified rights clearance, delivery confirmation, release status and master approval are not all present.",
      };
    }
  }
  if (hasProviderGenre && result.aAndRPositioning && genre && typeof genre.primaryGenre === "string" && genre.primaryGenre.trim() && genre.abstained !== true) {
    const primaryLane = findGenre(genre.primaryGenre)?.label ?? "Unconfirmed — no taxonomy-backed genre label";
    const candidates = Array.isArray(genre.genres) ? genre.genres : [];
    const primaryCandidate = candidates.find((value) =>
      value && typeof value === "object" && !Array.isArray(value)
        && String((value as Record<string, unknown>).label ?? "") === genre.primaryGenre,
    ) as Record<string, unknown> | undefined;
    const providerNames = Array.isArray(primaryCandidate?.sources)
      ? primaryCandidate.sources.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : genreProvider ? [genreProvider] : [];
    result.aAndRPositioning.primaryLane = primaryLane;
    result.aAndRPositioning.adjacentLanes = providerNames.length ? adjacentGenresFor(primaryLane) : [];
    result.aAndRPositioning.rationale = providerNames.length >= 2
      ? "The primary catalogue lane is RECONCILED across two or more independent provider tags (" + providerNames.join(", ") + "). This supports a source-backed catalogue descriptor, not an artist market position or proof of audience demand. Adjacent lanes are taxonomy-based research hypotheses for repertoire and listening comparisons only; they do not establish listener segments, demand or commercial potential."
      : providerNames.length === 1
        ? "The primary catalogue lane is RECOGNIZED from a single provider (" + providerNames[0] + "). That source tag is a preliminary catalogue descriptor, not independent consensus, an audio-only genre finding or a confirmed audience position. Adjacent lanes are taxonomy-based research hypotheses for repertoire and listening comparisons only; they do not establish listener segments, demand or commercial potential."
        : "The primary genre label is present in the classification payload, but no provider attribution is available to support it. Treat it as an unconfirmed catalogue hypothesis, not an established lane or audience position. Resolve its source before using it in A&R positioning or platform pitches.";
  } else if (hasSourceReturnedGenre && result.aAndRPositioning) {
    const primaryLane = findGenre(sourceGenre)?.label ?? sourceGenre;
    result.aAndRPositioning.primaryLane = primaryLane;
    const suppliedAdjacent = Array.isArray(result.aAndRPositioning.adjacentLanes)
      ? result.aAndRPositioning.adjacentLanes.filter((value: unknown): value is string => typeof value === "string" && value.trim().length > 0)
      : [];
    result.aAndRPositioning.adjacentLanes = suppliedAdjacent.length ? suppliedAdjacent : adjacentGenresFor(primaryLane);
    result.aAndRPositioning.rationale = "The primary catalogue lane is RECOGNIZED from a single provider (" + genreProvider + "). This is a source-returned genre tag, not independent consensus, an audio-only genre finding or a confirmed audience position. Adjacent lanes are proposed creative and repertoire research hypotheses only, not evidence of listener segments, audience demand or commercial performance.";
  }
  if (!reliableTempo && Array.isArray(mutable.risks)) {
    mutable.risks = mutable.risks.filter((risk: unknown) => typeof risk !== "string" || !/tempo and groove consistency require review|tempo confidence.*(?:low|below)|tempo estimate.*(?:unreliable|uncertain)/i.test(risk));
  }
  if (!isReliableKey(sonicDna as Record<string, unknown> | null | undefined) && Array.isArray(mutable.risks)) {
    mutable.risks = mutable.risks.filter((risk: unknown) => typeof risk !== "string" || !/key(?: and mode)? .*?(?:unverified|unknown|not determined|confidence)/i.test(risk));
  }
  if (!hasProviderGenre && result.aAndRPositioning) {
    result.aAndRPositioning.primaryLane = "Unconfirmed — insufficient provider-backed genre evidence";
    result.aAndRPositioning.adjacentLanes = [];
    result.aAndRPositioning.rationale = GENRE_UNCONFIRMED_RATIONALE;
  }
  const dynamicRangeDimension = mutable.scorecard?.dynamicRangeLoudness;
  if (dynamicRangeDimension && typeof dynamicRangeDimension === "object") {
    dynamicRangeDimension.score = null;
    dynamicRangeDimension.rationale = "Not scored: RMS-envelope spread and RMS dBFS are descriptive signal measurements, not mastering-readiness criteria. No destination-specific integrated-loudness, loudness-range or true-peak targets were supplied for this release.";
  }
  if (sonicDna?.channels === 1 && Array.isArray(mutable.risks)
    && !mutable.risks.some((risk: unknown) => typeof risk === "string" && /mono master delivery risk/i.test(risk))) {
    mutable.risks.push("Mono master delivery risk: confirm the destination distributor and DSP delivery requirements accept a single-channel master before release.");
  }
  const zeroConfidence = typeof assessment.confidence === "number"
    && Number.isFinite(assessment.confidence)
    && assessment.confidence <= 0;
  const hasUploadedAudioMaster = sonicDna?.provenance === "uploaded_audio_master";
  if (!hasUploadedAudioMaster && Array.isArray(mutable.strengths)) {
    mutable.strengths = mutable.strengths.filter((strength: unknown) =>
      typeof strength !== "string" || !/\b(?:bpm|tempo|key|mode|loudness|lufs|rms|dynamic range|spectral|vocal|frequency|master-derived|audio measurement)\b/i.test(strength));
  }
  if (Array.isArray(mutable.evidenceLabels)) {
    mutable.evidenceLabels = mutable.evidenceLabels.filter((entry: unknown) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
      const record = entry as Record<string, unknown>;
      if (!hasUploadedAudioMaster && record.label === "OBSERVED") return false;
      if (record.source === "synthetic_audio_fixture") return false;
      const claim = typeof record.claim === "string" ? record.claim : "";
      if (!reliableTempo && /\b(?:tempo|bpm|beats per minute)\b/i.test(claim)) return false;
      if (!isReliableKey(sonicDna as Record<string, unknown> | null | undefined) && /\b(?:key|mode|major|minor|tonic)\b/i.test(claim)) return false;
      if (!hasVocalAnalysis(sonicDna) && /\b(?:vocal|instrumental|singing|singer|voice)\b/i.test(claim)) return false;
      if (zeroConfidence && record.label === "INFERRED") return false;
      return true;
    });
  }
  if (!hasProviderGenre && typeof mutable.laneHypothesis === "string") {
    mutable.laneHypothesis = GENRE_UNCONFIRMED_RATIONALE;
  }
  if (!hasVerifiedCommercialMetrics(evidence) && mutable.commercialRead) {
    mutable.commercialRead = {
      marketability: "undetermined",
      rationale: "ISRC-linked catalogue evidence supports recording identity, release context, label and platform availability where returned. It does not establish audience or campaign performance: streams, listeners, saves, sales, revenue, playlist conversion and campaign outcomes require platform analytics for a defined reporting period. Marketability remains undetermined until such source-attributed metrics are available.",
    };
  }
  if (zeroConfidence) {
    if (typeof mutable.executiveSummary === "string") {
      mutable.executiveSummary = "The supplied evidence is insufficient; track-specific conclusions are withheld pending source reconciliation and human review.";
    }
    if (typeof mutable.creativeIdentity === "string") {
      mutable.creativeIdentity = "Creative identity is unconfirmed because the supplied evidence is insufficient. Do not assign a genre, mood, vocal identity or audience position until source reconciliation and a human listening review are complete.";
    }
    mutable.strengths = [];
    if (Array.isArray(mutable.risks)) {
      mutable.risks = [...mutable.risks, "The supplied evidence is insufficient; track-specific creative strengths, positioning and commercial conclusions are withheld."];
    }
    if (Array.isArray(mutable.referencesToVerify)) {
      mutable.referencesToVerify = ["No comparable recording is selected. After identity and musical lane are verified, choose references and document the exact musical dimension being compared."];
    }
    const dimensionAbstentionRationale = (dimension: string): string => {
      switch (dimension) {
        case "tempoLaneFit":
          return "Not scored: the tempo cannot yet be confirmed, and no source-backed genre lane is available for a defensible tempo comparison."
        case "rhythmicConsistency":
          return "Not scored: beat timing cannot yet be confirmed across the recording, so no numeric rhythm rating is issued."
        case "dynamicRangeLoudness":
          return "Not scored: RMS-envelope spread and signal level describe the recording but do not establish mastering readiness. No destination-specific loudness or peak targets were supplied for this release."
        case "metadataCompleteness":
          return "Not scored: identity fields and source conflicts are shown in the reconciliation section; the source records need review before a metadata-completeness rating can be issued."
        case "releaseReadiness":
          return "Not scored: a release-readiness rating requires verified rights, delivery, release status and master approval."
        default:
          return "Not scored: the available evidence cannot support a numeric rating for this dimension; complete the listed evidence and human-review steps before assigning a score.";
      }
    };
    if (!mutable.scorecard || typeof mutable.scorecard !== "object" || Array.isArray(mutable.scorecard)) {
      mutable.scorecard = {};
    }
    for (const [dimension, value] of Object.entries(mutable.scorecard as Record<string, unknown>)) {
      const existing = value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
      mutable.scorecard[dimension] = {
        ...existing,
        score: null,
        rationale: dimensionAbstentionRationale(dimension),
      };
    }
    for (const dimension of ["tempoLaneFit", "rhythmicConsistency", "dynamicRangeLoudness", "metadataCompleteness", "releaseReadiness"]) {
      const existing = mutable.scorecard[dimension] && typeof mutable.scorecard[dimension] === "object"
        ? mutable.scorecard[dimension] as Record<string, unknown>
        : {};
      mutable.scorecard[dimension] = {
        ...existing,
        score: null,
        rationale: dimensionAbstentionRationale(dimension),
      };
    }
    if (mutable.commercialRead) {
      mutable.commercialRead = {
        marketability: "undetermined",
        rationale: hasVerifiedCommercialMetrics(evidence)
          ? "Verified commercial metrics are present, but the available evidence does not support a track-specific commercial verdict."
          : "ISRC-linked catalogue evidence may support recording identity and release context, but no source-attributed DSP performance data was supplied. No source-attributed reporting was supplied for streams, listeners, saves, sales, revenue, playlist conversion or campaign outcomes; no commercial verdict can be issued.",
      };
    }
    if (mutable.aAndRPositioning) {
      mutable.aAndRPositioning.primaryLane = "Unconfirmed — supporting evidence is incomplete";
      mutable.aAndRPositioning.adjacentLanes = [];
      mutable.aAndRPositioning.rationale = "No track-specific genre or lane verdict is issued because supporting evidence is incomplete. Complete source reconciliation and a human listening review before assigning positioning.";
    }
    if (typeof mutable.laneHypothesis === "string") {
      mutable.laneHypothesis = "No comparable-lane hypothesis is issued because supporting evidence is incomplete. Verify identity and complete a human listening review before selecting references.";
    }
    if (mutable.releaseStrategy) {
      mutable.releaseStrategy.recommendation = "No track-specific release recommendation is issued because supporting evidence is incomplete. Verify the recording identity, complete a human listening review, and obtain source-attributed release and audience evidence before selecting a release lane or campaign.";
      mutable.releaseStrategy.priorities = [
        "Verify artist, title, release version and ISRC against an authoritative DSP or distributor source.",
        "Complete a human listening review covering hook recall, arrangement, vocal presence, mix translation and creative differentiation.",
        "Confirm rights ownership, release status, master approval and distributor delivery with the rights holder.",
        "Collect source-attributed audience and campaign baselines with a defined reporting period before recommending spend."
      ];
    }
    if (mutable.promotionPlan) {
      mutable.promotionPlan.preRelease = "No track-specific pre-release campaign is recommended until identity, genre, vocal status and release readiness have been verified.";
      mutable.promotionPlan.releaseWindow = "No release window is recommended from the current evidence. Confirm the release date, distributor lead time, rights clearance and campaign capacity first.";
      mutable.promotionPlan.postRelease = "No track-specific post-release sequence is recommended until the release is live and source-attributed performance data can establish a baseline.";
      mutable.promotionPlan.pitchingAngles = ["No track-specific pitching angle is approved until a human listening review and verified identity record are available."];
      mutable.promotionPlan.playlistCategories = ["Use only DSP playlist candidates returned from verified genre and adjacent-lane searches."];
      mutable.promotionPlan.contentIdeas = ["Prepare a visual asset only after the artist confirms the creative identity and intended audience."];
    }
    if (mutable.labelPartnerFit) {
      mutable.labelPartnerFit.partnerProfile = "No label or partner fit can be established from the current evidence. Verify the artist, release identity, genre and vocal profile before shortlisting any company or curator.";
      mutable.labelPartnerFit.criteriaToDemonstrate = [
        "A verified artist and release identity supported by an authoritative source.",
        "A human-reviewed genre and vocal profile supported by the submitted master.",
        "Documented rights ownership, release status and approved distribution materials.",
        "Source-attributed audience and campaign performance with a defined reporting period."
      ];
      mutable.labelPartnerFit.diligenceBeforeContact = "Do not contact a label or curator on the basis of this assessment. First reconcile identity metadata, complete the listening review, confirm rights and delivery, and research current submission requirements from each target's official source.";
    }
    if (mutable.executionPlan) {
      mutable.executionPlan.days30 = "Verify artist, title and release identity against authoritative DSP and distributor records. Complete a human listening review covering hook recall, arrangement, vocal presence, production choices and lane clarity. Confirm rights ownership, master approval and delivery status before making release recommendations.";
      mutable.executionPlan.days60 = "Repeat the audio assessment, document its method and limitations, and reconcile metadata across independent providers. Build a shortlist of labels and curators only after the musical lane and submission eligibility are supported by evidence.";
      mutable.executionPlan.days90 = "Create a release and promotion plan from verified release dates, confirmed partner requirements and source-attributed audience baselines. Record outreach, responses and campaign outcomes; do not assume placements, demand or commercial conversion.";
    }
    if (typeof mutable.productionArrangementGuidance === "string") {
      mutable.productionArrangementGuidance = "No track-specific production changes are recommended because supporting evidence is incomplete. A qualified listener or mix engineer should review the full recording, identify audible arrangement or mix issues, and document time-coded observations before proposing edits. Measured signal values alone do not establish musical quality or justify changing the arrangement or loudness.";
    }
  }
  // Provider-level validation runs before this evidence sanitizer. Re-apply the
  // positioning contract after every deterministic rewrite so genre, numeric-
  // claim, and zero-confidence fallbacks cannot silently shorten either field.
  const wordCount = (value: unknown): number => typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean).length : 0;
  if (mutable.aAndRPositioning && wordCount(mutable.aAndRPositioning.rationale) < 40) {
    mutable.aAndRPositioning.rationale = hasSourceReturnedGenre
      ? "The primary lane remains a source-returned genre cue; it is not a confirmed audience position and does not establish listener alignment or demand. Keep the primary lane and adjacent lanes provisional: adjacent lanes are creative, repertoire and listening-research hypotheses only, not evidence of audience demand or commercial performance. Reconcile recording identity, named provider records and human listening before making a definitive track-specific positioning decision."
      : "The available evidence does not justify a definitive track-specific lane verdict. Keep the primary lane and adjacent lanes provisional, and make no stronger positioning claim until identity, genre sources and the uploaded recording have been reconciled and reviewed by a human listener against explicit audible evidence.";
  }
  if (mutable.commercialRead && wordCount(mutable.commercialRead.rationale) < 40) {
    mutable.commercialRead.rationale = hasVerifiedCommercialMetrics(evidence)
      ? "The available source-attributed commercial measurements should be interpreted only within their stated source, reporting period and method. They do not by themselves establish broader listener demand, revenue, playlist conversion or campaign effectiveness; no marketability claim should extend beyond the verified observations without independent corroboration."
      : "No verified commercial-performance source was included in this assessment. The supplied metadata and Sonic DNA do not establish listener demand, streams, sales, revenue, playlist conversion, demographic reach or campaign outcomes. Marketability remains undetermined until source-attributed audience or campaign measurements with a defined reporting period and method are provided.";
  }
  const tonalResolution=provisionalTonalResolution(sonicDna);
  if(tonalResolution?.status==="PROVISIONAL"){
    result=reconcileProvisionalTonalCopy(result,provisionalTonalSummary(tonalResolution)) as T;
  }
  // Legacy provider prose can survive numeric-claim filtering even when the
  // canonical report has a candidate value. Normalize these exact stale
  // contradictions across every assessment field before any report section
  // consumes the assessment object.
  const rhythmFeatures=sonicDna?.rhythmFeatures&&typeof sonicDna.rhythmFeatures==="object"
    ?sonicDna.rhythmFeatures as Record<string,unknown>:{};
  const tempoVerdict=rhythmFeatures.tempoVerdict&&typeof rhythmFeatures.tempoVerdict==="object"
    ?rhythmFeatures.tempoVerdict as Record<string,unknown>:{};
  const tempoCandidate=typeof tempoVerdict.primary_candidate_bpm==="number"&&Number.isFinite(tempoVerdict.primary_candidate_bpm)
    ?tempoVerdict.primary_candidate_bpm
    :typeof sonicDna?.tempoCandidateBpm==="number"&&Number.isFinite(sonicDna.tempoCandidateBpm)
      ?sonicDna.tempoCandidateBpm:null;
  const tempoReplacement=tempoCandidate!==null
    ?"The uploaded master yields a tempo candidate of "+tempoCandidate+" BPM; confirm the pulse and half-time/double-time interpretation by listening before using it for release metadata."
    :"Tempo remains unconfirmed from the uploaded master; confirm the pulse by listening before using it for release metadata.";
  const keyReplacement=tonalResolution?.status==="PROVISIONAL"
    ?provisionalTonalSummary(tonalResolution)
    :"The tonal centre remains unresolved; confirm the key by listening before using it for release metadata.";
  const normalizeLegacyTempoKeyCopy=(value:unknown):unknown=>{
    if(typeof value==="string")return value
      .replace(/Tempo and confidence metrics could not be fully determined[^.!?]*[.!?]?/gi,tempoReplacement)
      .replace(/Tempo could not be determined definitively[^.!?]*[.!?]?/gi,tempoReplacement)
      .replace(/Tonal center remains provisional due to low window consensus[^.!?]*[.!?]?/gi,keyReplacement)
      .replace(/\bpossible\s+([A-G](?:#|b)?\s+(?:major|minor))\s+tonal cent(?:er|re)(?:\s*\(\d+% window agreement\))?/gi,keyReplacement);
    if(Array.isArray(value))return value.map(normalizeLegacyTempoKeyCopy);
    if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value as Record<string,unknown>)
      .map(([key,item])=>[key,normalizeLegacyTempoKeyCopy(item)]));
    return value;
  };
  result=normalizeLegacyTempoKeyCopy(result) as T;
  result = applyContextBoundAandRFallback(result, evidence);
  return result;
}
