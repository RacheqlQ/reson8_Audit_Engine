import { adjacentGenresFor, findGenre, GENRE_TAXONOMY } from "../genre/taxonomy.js";
import { MIN_RELIABLE_KEY_CONFIDENCE, MIN_KEY_SEGMENT_AGREEMENT } from "../audio/key-estimation.js";
import { MIN_RELIABLE_TEMPO_CONFIDENCE } from "../audio/sonic-dna.js";
export { MIN_RELIABLE_KEY_CONFIDENCE, MIN_RELIABLE_TEMPO_CONFIDENCE };

const SWOT_OUT_OF_SCOPE = /(?:\bBPM\b|tempo reading|musical key|key reading|tonal centre|LUFS|loudness|RMS|dBFS|true peak|sample rate|spectral|vocal-band|vocal-range activity|vocal feature detection|vocal presence|vocal-like activity|voice identity|singer count|stream(?:s|ing)? count|listener count|revenue|commercial metrics|\bISRC\b|\bUPC\b|territory audience|audience data|marketability(?:\s+(?:score|cannot be scored))?)/i;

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
      const commercialTerms = /\b(?:streams?|monthly listeners?|listeners?|saves?|sales?|revenue|playlist adds?|conversions?|completion rate|marketability|commercial performance|commercial potential|commercial success|commercially (?:promising|viable|strong|successful|attractive|competitive)|demand|traction|market fit)\b/i;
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