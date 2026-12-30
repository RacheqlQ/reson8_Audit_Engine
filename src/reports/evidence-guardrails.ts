import { adjacentGenresFor, findGenre, GENRE_TAXONOMY } from "../genre/taxonomy.js";
import { MIN_RELIABLE_KEY_CONFIDENCE, MIN_KEY_SEGMENT_AGREEMENT } from "../audio/key-estimation.js";
import { MIN_RELIABLE_TEMPO_CONFIDENCE } from "../audio/sonic-dna.js";
import { isReleaseDateIndependentlyReconciled } from "../strategy/release-lifecycle.js";
import { hasSubmittedMasterAudio } from "../audio/master-audio-evidence.js";
export { MIN_RELIABLE_KEY_CONFIDENCE, MIN_RELIABLE_TEMPO_CONFIDENCE };

const SWOT_OUT_OF_SCOPE = /(?:\bBPM\b|tempo reading|tempo.{0,50}(?:could not be extracted|not extracted|unavailable|uncertain)|musical key|key reading|tonal centre|LUFS|loudness|RMS|dBFS|true peak|sample rate|spectral|vocal-band|vocal-range activity|vocal feature detection|vocal presence|vocal-like activity|voice identity|singer count|stream(?:s|ing)? count|listener count|revenue|commercial metrics|commercial telemetry|secondary research|primary source verification|\bISRC\b|\bUPC\b|territory audience|audience data|marketability(?:\s+(?:score|cannot be scored))?|release[- ]edition metadata|release[- ]date differences|catalogue metadata|recording[- ]identity|\b(?:first|second|third|fourth|fifth|sixth|lead|final)\s+single\b)/i;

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
    // Re-check the resolver's recorded diagnostics at the report boundary.
    // Persisted records can carry a stale CONFIRMED label alongside weak
    // consensus; a high bootstrap share must not conceal low window agreement.
    const thresholds = resolution.thresholds && typeof resolution.thresholds === "object" && !Array.isArray(resolution.thresholds)
      ? resolution.thresholds as Record<string, unknown> : {};
    const minWindows = typeof thresholds.minWindows === "number" && Number.isFinite(thresholds.minWindows) ? thresholds.minWindows : 3;
    const minBootstrapShare = typeof thresholds.minBootstrapShare === "number" && Number.isFinite(thresholds.minBootstrapShare) ? thresholds.minBootstrapShare : 0.8;
    const minWindowAgreement = typeof thresholds.minWindowAgreement === "number" && Number.isFinite(thresholds.minWindowAgreement) ? thresholds.minWindowAgreement : 0.7;
    const minRunnerUpMargin = typeof thresholds.minRunnerUpMargin === "number" && Number.isFinite(thresholds.minRunnerUpMargin) ? thresholds.minRunnerUpMargin : 0.025;
    const diagnosticFields = ["validWindowCount", "bootstrapShare", "windowAgreement", "runnerUpMargin"];
    const hasRecordedDiagnostics = diagnosticFields.some(field => Object.prototype.hasOwnProperty.call(resolution, field))
      || Object.keys(thresholds).length > 0;
    // Older persisted report inputs predate resolver diagnostics. Preserve their
    // explicit CONFIRMED contract, but never use legacy compatibility fields to
    // override a resolver record that contains (or declares) diagnostic fields.
    const consensusConfirmed = !hasRecordedDiagnostics || (
      typeof resolution.validWindowCount === "number" && resolution.validWindowCount >= minWindows
      && typeof resolution.bootstrapShare === "number" && Number.isFinite(resolution.bootstrapShare) && resolution.bootstrapShare >= minBootstrapShare
      && typeof resolution.windowAgreement === "number" && Number.isFinite(resolution.windowAgreement) && resolution.windowAgreement >= minWindowAgreement
      && typeof resolution.runnerUpMargin === "number" && Number.isFinite(resolution.runnerUpMargin) && resolution.runnerUpMargin >= minRunnerUpMargin
    );
    return resolution.status === "CONFIRMED" && consensusConfirmed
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
   if (/spectral flatness/i.test(sentence) && /clean mix|limited harshness|mastering quality|diverse playback systems/i.test(sentence)) return [];
   if (/\b(?:add(?:ing)?|introduc(?:e|ing)|layer(?:ing)?|replac(?:e|ing)|remov(?:e|ing)|increas(?:e|ing)|enhanc(?:e|ing)|boost(?:ing)?|reinforc(?:e|ing))\b.{0,120}\b(?:synth(?:esizer)?s?|pads?|cymbals?|strings?|guitars?|bass(?:line)?s?|drums?|percussion|pianos?|keyboards?|pedal tone|new (?:verse|chorus|bridge|outro|final chorus))\b/i.test(sentence)
     && !/human[- ]reviewed|human listening review|multitrack|isolated stems|approved production notes/i.test(sentence)) return [];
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
      return Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([key, child]) => [key, key === "evidenceLabels" ? child : rewrite(child)]));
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
  const conflicts = [
    ...(Array.isArray(reconciliation.conflicts) ? reconciliation.conflicts : []),
    ...(Array.isArray(reconciliation.releaseContextDifferences) ? reconciliation.releaseContextDifferences : []),
  ].filter((item): item is Record<string, unknown> => !!item && typeof item === "object");
  const hasConflict = (field: string) => conflicts.some(item =>
    String(item.field ?? "").replace(/[^a-z]/gi, "").toLowerCase() === field.toLowerCase()
  );
  const required = ["album", "releaseDate", "isrc", "upc", "label"];
  const fullyReconciled = required.every(field => reconciled.includes(field)
      && typeof evidence?.[field] === "string" && (evidence[field] as string).trim().length > 0)
    && !required.some(hasConflict);
  const releaseDateReconciled = isReleaseDateIndependentlyReconciled(evidence);
  const dateRecords = [
    ...(Array.isArray(evidence?.metadataSources) ? evidence.metadataSources : []),
    ...(Array.isArray(evidence?.catalogSources) ? evidence.catalogSources : []),
  ].filter((item): item is Record<string, unknown> => !!item && typeof item === "object");
  const appleDateRecord = dateRecords.find(item =>
    String(item.platform ?? item.provider ?? item.source ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") === "applemusic"
  );
  const appleDateValue = appleDateRecord?.releaseDate ?? (appleDateRecord?.fields && typeof appleDateRecord.fields === "object"
    ? (appleDateRecord.fields as Record<string, unknown>).releaseDate : undefined);
  const appleDate = typeof appleDateValue === "string" ? appleDateValue.slice(0, 10) : "";
  const otherPlatformDates = dateRecords.flatMap(item => {
    const provider = String(item.platform ?? item.provider ?? item.source ?? "").trim();
    const rawDate = item.releaseDate ?? (item.fields && typeof item.fields === "object"
      ? (item.fields as Record<string, unknown>).releaseDate : undefined);
    const date = typeof rawDate === "string" ? rawDate.slice(0, 10) : "";
    return provider && !/^apple music$/i.test(provider.replace(/_/g, " ")) && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? [provider.replace(/_/g, " ") + ": " + date] : [];
  });
  const platformDateContext = releaseDateReconciled && appleDate
    ? " Apple Music lists the canonical release date as " + appleDate
      + (otherPlatformDates.length ? "; platform date context: " + otherPlatformDates.join("; ") + "." : ".")
    : "";
  const releaseIdentityDisclosure = releaseDateReconciled && appleDate
    ? "Apple Music lists the canonical release date as " + appleDate
      + "; remaining release identifiers and edition details remain subject to independent source review."
    : releaseDateReconciled
      ? "The release date is established from the available catalogue records; remaining release identifiers and edition details remain subject to independent source review."
      : "Release details remain subject to independent source review.";
  const recordingIdentityReconciled = ["artist", "title", "album"].every(field => reconciled.includes(field))
    && !["artist", "title", "album"].some(hasConflict);
  const identityDisclosure = recordingIdentityReconciled
    ? releaseDateReconciled && appleDate
      ? "Artist, title and album fields match across the available records."
        + platformDateContext.replace(/\.$/, "")
        + "; remaining release identifiers and edition details remain subject to independent source review."
      : "Artist, title and album fields match across the available records."
        + (platformDateContext || " release date and identifiers remain subject to independent source review.")
    : releaseDateReconciled && appleDate
      ? "The canonical release date is established from Apple Music (" + appleDate + "). Artist, title, album and identifiers retain their field-level review status."
      : releaseDateReconciled
        ? "The release date is established from the available catalogue records. Artist, title, album and identifiers retain their field-level review status."
        : "Release details remain subject to independent source review.";
  const rewrite = (item: unknown): unknown => {
    if (typeof item === "string") {
      let result = item;
      if (!fullyReconciled) {
        // A single-provider identifier or a partial artist/title match must not
        // be promoted into a blanket "verified metadata" statement. Preserve
        // only the field-level identity result and disclose unresolved release
        // dates/identifiers in the same sentence.
        result = result.replace(
          /[^.!?]*\b(?:verified|confirmed|cross[- ]checked|reconciled)\s+(?:metadata|(?:artist\s+)?title|ISRC|UPC|(?:historical\s+)?release date)\b[^.!?]*[.!?]?/gi,
          identityDisclosure,
        );

        result = result.replace(
          /[^.!?]*\b(?:fully|completely|all)\s+(?:reconciled|matched|confirmed)\s+(?:release\s+)?(?:metadata|catalog(?:ue)?\s+(?:identity|details?))[^.!?]*[.!?]?/gi,
          releaseIdentityDisclosure,
        );
        result = result.replace(
          /[^.!?]*\b(?:track|recording|release)\s+(?:is\s+)?(?:fully\s+)?reconciled\s+(?:from|across|by)\s+[^.!?]*[.!?]?/gi,
          identityDisclosure,
        );
        result = result.replace(
          /[^.!?]*\b(?:RECONCILED|reconciled)\s+(?:release|catalog(?:ue)?)\s+(?:details|identity|metadata)[^.!?]*[.!?]?/g,
          releaseIdentityDisclosure,
        );
      }
      if (releaseDateReconciled && appleDate) {
        result = result.replace(/[^.!?]*\brelease details remain subject to independent source (?:review|reconciliation)\b[^.!?]*[.!?]?/gi, "Remaining release identifiers and edition details remain subject to independent source review.");
      }
      if (!releaseDateReconciled) {
        result = result.replace(
          /[^.!?]*\b(?:confirmed|verified|established|reconciled)\s+(?:historical\s+)?release date\b[^.!?]*[.!?]?/gi,
          "Release date remains subject to independent source review.",
        );
        result = result.replace(
          /[^.!?]*\brelease date\s+(?:is\s+)?(?:confirmed|verified|established|reconciled)\b[^.!?]*[.!?]?/gi,
          "Release date remains subject to independent source review.",
        );
      }
      const genreValue = typeof evidence?.genre === "string" ? evidence.genre.trim()
        : Array.isArray(evidence?.genres) ? evidence.genres.filter((entry): entry is string => typeof entry === "string").join(" ").trim() : "";
      const genreReconciled = Boolean(genreValue) && reconciled.includes("genre") && !hasConflict("genre");
      if (!genreReconciled) {
        result = result
          .replace(/First,\s*confirm that both providers independently assign[^.!?]*primary genre[^.!?]*[.!?]?/gi, "")
          .replace(/[^.!?]*\bstrong platform consensus\b[^.!?]*[.!?]?/gi, "")
          // Genre-source disclosures belong in verificationMethod, never in creative strengths or risks.
          .replace(/[^.!?]*\bgenre\b[^.!?]*(?:Apple Music|ID3|Deezer|Spotify|Tidal)[^.!?]*[.!?]?/gi, "")
          .replace(/[^.!?]*(?:Apple Music|ID3|Deezer|Spotify|Tidal)[^.!?]*\bgenre\b[^.!?]*[.!?]?/gi, "");
      }
      return result;
    }
    if (Array.isArray(item)) return item.map(rewrite);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([key, child]) => [key, rewrite(child)]));
    }
    return item;
  };
  const sanitized = rewrite(value) as T;
  if (hasConflict("releaseDate") && Array.isArray((sanitized as Record<string, any>).evidenceLabels)) {
    (sanitized as Record<string, any>).evidenceLabels = (sanitized as Record<string, any>).evidenceLabels
      .filter((entry: unknown) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
        const claim = (entry as Record<string, unknown>).claim;
        return typeof claim !== "string" || !/\brelease date\b/i.test(claim);
      });
  }
  return sanitized;
}

function provisionalTonalResolution(
  sonicDna:Record<string,unknown>|null|undefined,
  reportResolution?:Record<string,unknown>|null,
):Record<string,unknown>|null{
  const harmonic=sonicDna?.harmonicFeatures&&typeof sonicDna.harmonicFeatures==="object"&&!Array.isArray(sonicDna.harmonicFeatures)
    ?sonicDna.harmonicFeatures as Record<string,unknown>:{};
  const explicit=reportResolution&&Object.keys(reportResolution).length?reportResolution:null;
  const candidate=explicit??sonicDna?.tonalResolution??harmonic.tonalResolution;
  return candidate&&typeof candidate==="object"&&!Array.isArray(candidate)
    ?candidate as Record<string,unknown>:null;
}
function operatorReviewedTonalSummary(resolution:Record<string,unknown>|null|undefined):string|null{
 const reviewValue=resolution?.humanReview;
 const review=reviewValue&&typeof reviewValue==="object"&&!Array.isArray(reviewValue)
  ?reviewValue as Record<string,unknown>:resolution??{};
 const tonic=typeof review.tonic==="string"?review.tonic.trim():"";
 const mode=review.mode==="major"||review.mode==="minor"?review.mode:"";
 if(review.source!=="operator_review"||!tonic||!mode)return null;
 return "Human-reviewed song key: "+tonic+" "+mode+". The signal-only estimator remains provisional; use the reviewed value as the approved tonal reference, not as machine confirmation.";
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

function hasTrackSpecificCampaignContext(evidence:Record<string,unknown>):boolean{
 const meaningful=(value:unknown):boolean=>{
  if(typeof value==="string")return value.trim().length>=12&&!/(?:not supplied|not provided|not available|unknown|undetermined|pending|no .{0,30} supplied|not yet supplied|hypothesis pending)/i.test(value.trim());
  if(Array.isArray(value))return value.some(meaningful);
  if(value&&typeof value==="object"&&!Array.isArray(value))return Object.entries(value as Record<string,unknown>)
   .some(([key,item])=>!/(?:status|source|confidence|provenance)/i.test(key)&&meaningful(item));
  return false;
 };
 const hasAny=(value:unknown,keys:string[])=>{
  const record=value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
  return keys.some(key=>meaningful(record[key]));
 };
 const developmentKeys=["artistGoals","goals","repertoire","creativePriorities","careerStage","teamContext","artistStory","biography","bio","positioningStatement","campaignBrief","currentCampaignBrief"];
 const marketKeys=["positioningStatement","audienceSegments","audienceStrategy","campaignBrief","currentCampaignBrief","creativePriorities","artistGoals","releaseGoals"];
 const profileKeys=["artistStory","biography","bio","careerStage","artistGoals","repertoire","creativePriorities","positioningStatement"];
 if(["campaignBrief","currentCampaignBrief","artistGoals","repertoire","creativePriorities","careerStage","teamContext","artistStory","positioningStatement"].some(key=>meaningful(evidence[key])))return true;
 if(hasAny(evidence.artistDevelopmentContext,developmentKeys)||hasAny(evidence.artistProfile,profileKeys))return true;
 if(hasAny(evidence.artistMarketContext,marketKeys)||hasAny(evidence.artistMarketPositioning,marketKeys))return true;
 const research=evidence.externalResearch&&typeof evidence.externalResearch==="object"?evidence.externalResearch as Record<string,unknown>:{};
 return (Array.isArray(research.items)?research.items:[]).some(item=>{
  if(!item||typeof item!=="object"||Array.isArray(item))return false;
  const row=item as Record<string,unknown>;
  return ["primary","authoritative"].includes(String(row.sourceQuality??"").toLowerCase())
   &&row.use!=="context_only"&&typeof row.sourceUrl==="string"&&Boolean(row.sourceUrl.trim());
 });
}

function isEvidenceBackedGapText(value:unknown):boolean{
 if(typeof value!=="string")return false;
 const topic=/(?:release date|release details|release[- ]version|recording[- ]version|track[- ]version|album[- ]version|metadata|identity|identifier|\bISRC\b|\bUPC\b|genre|rights|clearance|delivery|master approval|source record|provider record|DSP record|vocal analysis|human listening review|platform[- ]native (?:performance|audience) data|audience telemetry|commercial (?:performance|metrics)|streaming analytics|listener analytics)/i;
 const explicitGap=/(?:\b(?:missing|unavailable|not supplied|not provided|not available|not measured|not performed|not analysed|not analyzed|unverified|unconfirmed|unresolved|unreconciled|conflicting|conflict|pending|withheld|cannot be confirmed|could not be confirmed|not independently source-reconciled|not an independently reconciled|subject to independent source (?:review|reconciliation)|requires? (?:independent )?(?:review|confirmation|verification|reconciliation)|needs? (?:independent )?(?:review|confirmation|verification|reconciliation))\b|\bno .{0,80}(?:supplied|available|measured|provided|verified|confirmed)|\brequires? the actual master|\bupload the actual master|\bDSP metadata alone|\brequired next input)/i;
 const specificGapAction=/\b(?:verify|confirm|reconcile|complete|collect|obtain|document|upload)\b.{0,140}\b(?:master (?:audio|approval|identity)|recording identity|recording identifiers|release identity|release[- ]version|recording[- ]version|track[- ]version|album[- ]version|source record|human listening review|platform[- ]native (?:performance|audience) data|audience telemetry|commercial (?:performance|metrics)|streaming analytics|listener analytics|rights clearance|delivery confirmation|genre source|genre lane)\b/i;
 return topic.test(value)&&(explicitGap.test(value)||specificGapAction.test(value));
}
function retainEvidenceBackedGapCopy(value:unknown):string{
 if(typeof value!=="string")return "";
 return (value.match(/[^.!?]+[.!?]?/g)??[]).map(sentence=>sentence.trim())
  .filter(sentence=>isEvidenceBackedGapText(sentence)).join(" ");
}

function deduplicateAssessmentFindings(value:unknown):unknown{
 if(!Array.isArray(value))return value;
 const seen=new Set<string>();
 return value.filter(item=>{
  if(typeof item!=="string")return false;
  const normalized=item.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  if(!normalized||seen.has(normalized))return false;
  seen.add(normalized);return true;
 });
}

function validatedModelExecutionPlan(
  assessment: Record<string, any>,
  evidence?: Record<string, unknown> | null,
): Record<string, string> | null {
  const provenance = assessment.generationProvenance;
  if (!provenance || typeof provenance !== "object" || provenance.executionPlanSource !== "model") return null;
  const plan = assessment.executionPlan;
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) return null;
  const phases = [
    { key: "days30", prefix: /^Days 1[–-]30\s*[—:-]/i },
    { key: "days60", prefix: /^Days 31[–-]60\s*[—:-]/i },
    { key: "days90", prefix: /^Days 61[–-]90\s*[—:-]/i },
  ] as const;
  const normalized = new Set<string>();
  const result: Record<string, string> = {};
  const requiredGates = [
    /\bowner:\s*\S/i,
    /\bdeliverables?:\s*\S/i,
    /\bevidence:\s*\S/i,
    /\bsuccess measure:\s*\S/i,
    /\bdeadline:\s*\S/i,
    /\bdependencies:\s*\S/i,
    /\bgo\s*\/\s*hold:\s*\S/i,
  ];
  const postRelease = String(evidence?.releaseLifecycle ?? "").toUpperCase() === "POST_RELEASE";
  for (const phase of phases) {
    const value = plan[phase.key];
    if (typeof value !== "string" || value.trim().length < 24 || !phase.prefix.test(value.trim())
      || requiredGates.some(pattern => !pattern.test(value))
      || /\b(?:guaranteed streams|guaranteed placement|guaranteed audience|projected demand|will achieve commercial success)\b/i.test(value)) return null;
    if (postRelease) {
      const launchPhrases = [...value.matchAll(/\b(?:pre[- ]release readiness|pre[- ]release campaign|upcoming release|release[- ]window launch|release[- ]day rollout)\b/gi)];
      const hasActiveLaunchWork = launchPhrases.some(match => {
        const index = match.index ?? 0;
        const precedingClause = value.slice(0, index).split(/[;.!?]/).pop() ?? "";
        const following = value.slice(index + match[0].length, index + match[0].length + 48);
        return !(/\b(?:no|not|never|without|closed|already|past|passed)\b/i.test(precedingClause)
          || /^\s*(?:is\s+)?(?:not applicable|closed|not scheduled|not proposed|not required|not needed|already passed|has passed)\b/i.test(following));
      });
      if (hasActiveLaunchWork) return null;
    }
    const key = value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (normalized.has(key)) return null;
    normalized.add(key);
    result[phase.key] = value;
  }
  return result;
}

function validatedDeterministicFallbackPlan(assessment: Record<string, any>): Record<string, string> | null {
  const provenance = assessment.generationProvenance;
  if (!provenance || typeof provenance !== "object" || provenance.executionPlanSource !== "deterministic_fallback") return null;
  const plan = assessment.executionPlan;
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) return null;
  const phases = [
    { key: "days30", prefix: /^Days 1[–-]30\s*[—:-]/i, evidence: /identity|rights|listening|evidence register/i },
    { key: "days60", prefix: /^Days 31[–-]60\s*[—:-]/i, evidence: /A\s*&\s*R pack|curator|territory|rights-cleared/i },
    { key: "days90", prefix: /^Days 61[–-]90\s*[—:-]/i, evidence: /attributable results|analytics|telemetry|next-cycle|go\s*\/\s*hold/i },
  ] as const;
  const normalized = new Set<string>();
  const result: Record<string, string> = {};
  for (const phase of phases) {
    const value = plan[phase.key];
    if (typeof value !== "string" || value.trim().length < 24 || !phase.prefix.test(value.trim()) || !phase.evidence.test(value)
      || /\b(?:guaranteed streams|guaranteed placement|guaranteed audience|projected demand|will achieve commercial success)\b/i.test(value)) return null;
    const key = value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (normalized.has(key)) return null;
    normalized.add(key);
    result[phase.key] = value;
  }
  return result;
}

export function sanitizeAssessmentForEvidence<T extends Record<string, any>>(
  assessment: T,
  sonicDna: Record<string, unknown> | null | undefined,
  evidence?: Record<string,unknown> | null,
  reviewedTonalResolution?: Record<string,unknown> | null,
): T {
  // Snapshot only a TypeScript-generated fallback. The generic narrative sanitizer
  // can misread the final phase's explicit "do not estimate demand" disclaimer
  // as a positive commercial claim and remove an otherwise valid execution phase.
  const deterministicFallbackPlan = validatedDeterministicFallbackPlan(assessment);
  const modelExecutionPlan = validatedModelExecutionPlan(assessment, evidence);
  const validatedExecutionPlan = deterministicFallbackPlan ?? modelExecutionPlan;
  const reliableTempo = isReliableTempo(sonicDna as TempoEvidence);
  const classification = sonicDna?.genreClassification;
  const genre = classification && typeof classification === "object"
    ? classification as Record<string, unknown>
    : null;
  const sourceEvidence = evidence && typeof evidence === "object" ? evidence : {};
  const campaignContextAvailable=hasTrackSpecificCampaignContext(sourceEvidence);
  const lifecycleValue=String(sourceEvidence.releaseLifecycle??"").toUpperCase();
  const sourceCombination=String(sourceEvidence.sourceCombination??"").toLowerCase();
  const postReleaseContext=lifecycleValue==="POST_RELEASE"||sourceCombination==="master_and_dsp"||sourceCombination==="dsp_only"
    ||sourceEvidence.sourceType==="dsp_link"||sourceEvidence.sourceType==="combined";
  const fieldProvenance = sourceEvidence.fieldProvenance && typeof sourceEvidence.fieldProvenance === "object"
    ? sourceEvidence.fieldProvenance as Record<string, unknown> : {};
  const genreCandidates = Array.isArray(genre?.genres)
    ? genre.genres.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
    : [];
  const classificationGenre = typeof genre?.primaryGenre === "string" && genre.primaryGenre.trim()
    ? genre.primaryGenre.trim()
    : typeof genreCandidates[0]?.label === "string" ? String(genreCandidates[0].label).trim() : "";
  const classificationProviders = genreCandidates.flatMap(item => Array.isArray(item.sources)
    ? item.sources.filter((value): value is string => typeof value === "string") : []);
  const sourceGenre = typeof sourceEvidence.genre === "string" && sourceEvidence.genre.trim()
    ? sourceEvidence.genre.trim() : classificationGenre;
  const genreProvider = typeof fieldProvenance.genre === "string" && fieldProvenance.genre.trim()
    ? fieldProvenance.genre.trim().toLowerCase()
    : String(classificationProviders[0] ?? "").trim().toLowerCase();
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
  const hasUserSuppliedGenre = Boolean(sourceEvidence.genre && sourceGenre
    && /^(?:user|user_supplied|operator|intake|artist_supplied)$/i.test(String(fieldProvenance.genre ?? sourceEvidence.genreSource ?? "")));
  const artistContextText=JSON.stringify([sourceEvidence.artistProfile,sourceEvidence.artistDevelopmentContext,sourceEvidence.artistMarketContext,sourceEvidence.artistMarketPositioning]).toLowerCase();
  const hasArtistSuppliedGenre=GENRE_TAXONOMY.some(item=>item.label.length>=4&&artistContextText.includes(item.label.toLowerCase()));
  const genreModel = genre?.model && typeof genre.model === "object" ? genre.model as Record<string, unknown> : {};
  const hasAudioGenreClassification=Boolean(genre&&genreModel.status!=="disabled"
    &&typeof genre.primaryGenre==="string"&&genre.primaryGenre.trim()&&genre.abstained!==true
    &&typeof genre.confidence==="number"&&Number.isFinite(genre.confidence)&&genre.confidence>=0.38&&findGenre(genre.primaryGenre));
  const hasGenreEvidence = hasSourceReturnedGenre||hasUserSuppliedGenre||hasArtistSuppliedGenre||hasAudioGenreClassification;
  let result = stripUnsupportedClaims(assessment, !reliableTempo, !hasGenreEvidence, !hasVerifiedCommercialMetrics(evidence), !hasVocalAnalysis(sonicDna), !isReliableKey(sonicDna)) as T;
  const measuredLoudness = sonicDna?.loudnessLufs;
  const suppressLoudnessOptimisation = typeof measuredLoudness === "number" && Number.isFinite(measuredLoudness) && Math.abs(measuredLoudness + 11) <= 0.6;
  const measuredCentroid = sonicDna?.spectralCentroidHz;
  const suppressBrightTimbre = typeof measuredCentroid === "number" && Number.isFinite(measuredCentroid) && measuredCentroid <= 2_000;
  result = stripUnsupportedTechnicalClaims(result, suppressLoudnessOptimisation, suppressBrightTimbre, typeof sonicDna?.dynamicRangeDb === "number" ? sonicDna.dynamicRangeDb : undefined) as T;
  result = stripMismatchedMeasuredNumericClaims(result, sonicDna) as T;
  result = sanitizeUnreconciledIdentityClaims(result, evidence);
  const identityEvidence=sourceEvidence.reconciliation&&typeof sourceEvidence.reconciliation==="object"
    ?sourceEvidence.reconciliation as Record<string,unknown>:{};
  const reconciledFields=Array.isArray(identityEvidence.reconciledFields)?identityEvidence.reconciledFields:[];
  const requiredIdentityFields=["artist","title","album","releaseDate","isrc","upc","label"];
  const conflicts=[...(Array.isArray(identityEvidence.conflicts)?identityEvidence.conflicts:[]),...(Array.isArray(identityEvidence.releaseContextDifferences)?identityEvidence.releaseContextDifferences:[])];
  const hasIdentityConflict=(field:string)=>conflicts.some(item=>Boolean(item&&typeof item==="object"&&(item as Record<string,unknown>).field===field));
  const identityFullyReconciled=requiredIdentityFields.every(field=>reconciledFields.includes(field)&&typeof sourceEvidence[field]==="string"&&String(sourceEvidence[field]).trim())&&!requiredIdentityFields.some(hasIdentityConflict);
  const outerReleaseDateReconciled=isReleaseDateIndependentlyReconciled(sourceEvidence);
  const outerDateRecords=[
    ...(Array.isArray(sourceEvidence.metadataSources)?sourceEvidence.metadataSources:[]),
    ...(Array.isArray(sourceEvidence.catalogSources)?sourceEvidence.catalogSources:[]),
  ].filter((item):item is Record<string,unknown>=>Boolean(item&&typeof item==="object"));
  const outerAppleDateRecord=outerDateRecords.find(item=>
    String(item.platform??item.provider??item.source??"").toLowerCase().replace(/[^a-z0-9]/g,"")==="applemusic"
  );
  const outerAppleDateValue=outerAppleDateRecord?.releaseDate??(outerAppleDateRecord?.fields&&typeof outerAppleDateRecord.fields==="object"
    ?(outerAppleDateRecord.fields as Record<string,unknown>).releaseDate:undefined);
  const outerAppleDate=typeof outerAppleDateValue==="string"?outerAppleDateValue.slice(0,10):"";
  const releaseIdentityDisclosure=outerReleaseDateReconciled&&outerAppleDate
    ?"Apple Music lists the canonical release date as "+outerAppleDate+"; remaining release identifiers and edition details remain subject to independent source review."
    :outerReleaseDateReconciled
      ?"The release date is established from the available catalogue records; remaining release identifiers and edition details remain subject to independent source review."
      :"Release details remain subject to independent source review.";
  const genreValue=sourceGenre;
  const genreProviderValue=genreProvider;
  const recognizedGenreSource=Boolean(genreProviderValue&&sourceRows.some(row=>String(row.provider??row.platform??"").trim().toLowerCase()===genreProviderValue.toLowerCase()&&["recognized","matched","cross_checked"].includes(String(row.status??"").trim().toLowerCase())));
  const mutableAssessment=result as Record<string,any>;
  const arrangementRoot=sonicDna?.vocalArrangementAnalysis&&typeof sonicDna.vocalArrangementAnalysis==="object"
    ?sonicDna.vocalArrangementAnalysis as Record<string,unknown>:{};
  const arrangementAnalysis=arrangementRoot.arrangementAnalysis&&typeof arrangementRoot.arrangementAnalysis==="object"
    ?arrangementRoot.arrangementAnalysis as Record<string,unknown>:{};
  const arrangementSections=Array.isArray(arrangementAnalysis.sections)
    ?arrangementAnalysis.sections.filter((section):section is Record<string,unknown>=>Boolean(section&&typeof section==="object"&&!Array.isArray(section))):[];
  const hasHumanReviewedCompleteArrangement=arrangementSections.length>0&&arrangementSections.every(section=>{
    const status=String(section.roleStatus??section.status??"").toUpperCase();
    const reviewSource=String(section.humanReviewSource??"").toUpperCase();
    const reviewAuditId=String(section.humanReviewAuditId??"").trim();
    const confirmedRole=String(section.label??section.role??section.roleLabel??"").trim();
    const neutralRole=!confirmedRole||/^(?:unassigned|unknown|neutral|unclassified|section(?:\s+\d+)?)$/i.test(confirmedRole);
    const candidateStatus=String(section.candidateRoleStatus??"").toUpperCase();
    return status==="HUMAN_REVIEWED"&&!neutralRole&&candidateStatus!=="PROVISIONAL"&&candidateStatus!=="ABSTAINED"&&reviewSource==="USER_REVIEW"&&Boolean(reviewAuditId);
  });
  const hasUnreviewedPopFormLabels=!hasHumanReviewedCompleteArrangement
    &&typeof mutableAssessment.verificationMethod==="string"
    &&/pop-typical structural markers|verse[- ]chorus form/i.test(mutableAssessment.verificationMethod);
  if(hasUnreviewedPopFormLabels&&typeof mutableAssessment.verificationMethod==="string"){
    mutableAssessment.verificationMethod=mutableAssessment.verificationMethod
      .replace(/Second,\s*examine the audio file for pop-typical structural markers[^.]*\./gi,"Second, review the measured section-boundary map; musical role labels remain unassigned pending human listening review.")
      .replace(/\bverse[- ]chorus form\b/gi,"unclassified section structure")
      .replace(/This multi-source triangulation establishes the ([^.!?]+) lane with high confidence\./gi,"This supports only a provisional $1 lane hypothesis pending independent listening review.");
    if(!/musical role labels remain unassigned pending human listening review/i.test(mutableAssessment.verificationMethod)){
      mutableAssessment.verificationMethod+=" Musical role labels remain unassigned pending human listening review.";
    }
  }
  // Remove unsupported conflicting genre labels from model-generated prose when
  // a catalogue provider has returned a different recording genre.
  if (hasGenreEvidence && sourceGenre && Array.isArray(sonicDna?.genreContext)) {
    const conflictingTags = (sonicDna.genreContext as unknown[])
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0
        && value.trim().toLowerCase() !== sourceGenre.toLowerCase())
      .sort((left, right) => right.length - left.length);
    const replaceClaims = (value: unknown): unknown => {
      if (typeof value === "string") {
        return conflictingTags.reduce((current, tag) => {
          const escaped = tag.split("").map(char => "\\^$.*+?()[]{}|".includes(char) ? "\\" + char : char).join("");
          return current.replace(new RegExp("\b" + escaped + "\b", "gi"), sourceGenre + " (source-returned genre)");
        }, value);
      }
      if (Array.isArray(value)) return value.map(replaceClaims);
      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
          (value as Record<string, unknown>)[key] = replaceClaims(child);
        }
      }
      return value;
    };
    replaceClaims(mutableAssessment);
  }
  const artistProfileSupplied=[sourceEvidence.artistProfile,sourceEvidence.artistDevelopmentContext,sourceEvidence.artistMarketContext,sourceEvidence.artistMarketPositioning]
    .some(value=>value!==undefined&&value!==null&&((typeof value==="string"&&value.trim().length>0)||(typeof value==="object"&&Object.keys(value as Record<string,unknown>).length>0)));
  if(typeof mutableAssessment.creativeIdentity==="string"
    &&/\b(?:historically|historical|catalog(?:ue)? collaborations?|collaborat(?:ion|ions|ed)|artist legacy|career-defining|influential catalogue|in the tradition of|in the style of)\b/i.test(mutableAssessment.creativeIdentity)
    &&!artistProfileSupplied){
    // A recording audit cannot substantiate an artist-history or catalogue-collaboration claim.
    mutableAssessment.creativeIdentity="";
  }
  if(hasSourceReturnedGenre&&typeof mutableAssessment.verificationMethod!=="string")mutableAssessment.verificationMethod="";
  if(typeof mutableAssessment.verificationMethod==="string"){
    const disclosures:string[]=[];
    if(!identityFullyReconciled&&!/(?:Apple Music lists the canonical release date|remaining release identifiers and edition details remain subject to independent source review)/i.test(mutableAssessment.verificationMethod))disclosures.push(releaseIdentityDisclosure);
    if(!reconciledFields.includes("genre")&&!/(?:one source \(|genre (?:is not independently|tags have not been source-reconciled)|page 2 records genre as unavailable)/i.test(mutableAssessment.verificationMethod)){
      disclosures.push(genreValue&&recognizedGenreSource
        ?"One source ("+genreProviderValue+") lists "+genreValue+"; provider genre tags have not been independently source-reconciled."
        :genreValue
          ?"Genre is not independently source-reconciled; no audience, market-positioning or playlist-fit claim is established."
          :"Page 2 records genre as unavailable; provider genre tags have not been source-reconciled.");
    }
    if(disclosures.length)mutableAssessment.verificationMethod=[mutableAssessment.verificationMethod.trim(),...disclosures].filter(Boolean).join(" ");
  }
  if(!campaignContextAvailable){
    const promotion=mutableAssessment.promotionPlan&&typeof mutableAssessment.promotionPlan==="object"&&!Array.isArray(mutableAssessment.promotionPlan)
      ?mutableAssessment.promotionPlan as Record<string,unknown>:{};
    mutableAssessment.promotionPlan={
      ...promotion,
      preRelease:postReleaseContext
        ? "Pre-release work is not applicable because this recording is already released; no pre-release activity is recommended."
        : retainEvidenceBackedGapCopy(promotion.preRelease)
          || "No artist-approved pre-release brief or release details were supplied; confirm whether a future release is planned and document the objective before proposing pre-release activity.",
      releaseWindow:postReleaseContext
        ? "Retrospective audit only: review actual delivery history and dated release-window records; do not schedule a new original-release campaign."
        : retainEvidenceBackedGapCopy(promotion.releaseWindow)
          || "Release date and edition details remain unresolved or were not supplied; reconcile the source records before scheduling any release-window activity.",
      postRelease:postReleaseContext
        ? "No artist-approved post-release campaign brief or audience objective was supplied; obtain the current objective, approved assets and platform-native performance data before proposing a post-release content refresh or audience-development activity."
        : retainEvidenceBackedGapCopy(promotion.postRelease)
          || "No artist-approved post-release campaign brief or audience objective was supplied; obtain the objective, approved assets and platform-native performance data before recommending activation or scale.",
      contentIdeas:[],pitchingAngles:[],playlistCategories:[],
      industryPractice:retainEvidenceBackedGapCopy(promotion.industryPractice)
        || "No source record for a named label or partner was supplied; verify its current published criteria before making partner-specific claims.",
    };
    const execution=mutableAssessment.executionPlan&&typeof mutableAssessment.executionPlan==="object"&&!Array.isArray(mutableAssessment.executionPlan)
      ?mutableAssessment.executionPlan as Record<string,unknown>:{};
    const generationProvenance=mutableAssessment.generationProvenance&&typeof mutableAssessment.generationProvenance==="object"
      ?mutableAssessment.generationProvenance as Record<string,unknown>:{};
    const deterministicTimeline=generationProvenance.executionPlanSource==="deterministic_fallback";
    mutableAssessment.executionPlan=deterministicTimeline
      ?{days30:execution.days30,days60:execution.days60,days90:execution.days90}
      :{
        days30:retainEvidenceBackedGapCopy(execution.days30),
        days60:retainEvidenceBackedGapCopy(execution.days60),
        days90:retainEvidenceBackedGapCopy(execution.days90),
      };
    const release=mutableAssessment.releaseStrategy&&typeof mutableAssessment.releaseStrategy==="object"&&!Array.isArray(mutableAssessment.releaseStrategy)
      ?mutableAssessment.releaseStrategy as Record<string,unknown>:{};
    mutableAssessment.releaseStrategy={
      recommendation:retainEvidenceBackedGapCopy(release.recommendation)
        || "Do not approve external campaign activity until recording identity, release version, rights clearance and the artist-approved objective have been documented; keep each unresolved item visible as a decision gate.",
      priorities:Array.isArray(release.priorities)?release.priorities.filter(isEvidenceBackedGapText):[],
    };
    const labelFit=mutableAssessment.labelPartnerFit&&typeof mutableAssessment.labelPartnerFit==="object"&&!Array.isArray(mutableAssessment.labelPartnerFit)
      ?mutableAssessment.labelPartnerFit as Record<string,unknown>:{};
    mutableAssessment.labelPartnerFit={
      ...labelFit,
      partnerProfile:retainEvidenceBackedGapCopy(labelFit.partnerProfile)
        || "Label or partner fit is not established from this recording alone; compare the artist-approved profile, repertoire and objectives against a named partner's current catalogue before recommending contact.",
      criteriaToDemonstrate:Array.isArray(labelFit.criteriaToDemonstrate)?labelFit.criteriaToDemonstrate.filter(isEvidenceBackedGapText):[],
      diligenceBeforeContact:retainEvidenceBackedGapCopy(labelFit.diligenceBeforeContact)
        || "Before contact, verify the exact recording identity and release version, artist-approved objectives, master and composition rights, credits, and the named partner's current submission requirements.",
      industryPractice:retainEvidenceBackedGapCopy(labelFit.industryPractice)
        || "No source record for a named label or partner was supplied; verify its current published criteria before making partner-specific industry-practice claims.",
    };
    if (typeof mutableAssessment.industryPractice !== "string") mutableAssessment.industryPractice="";
    const retainedLaneHypothesis=retainEvidenceBackedGapCopy(mutableAssessment.laneHypothesis);
    mutableAssessment.laneHypothesis=retainedLaneHypothesis || (hasSourceReturnedGenre
      ? "Source-returned genre context: "+sourceGenre+" ("+genreProvider+"). This is a provisional catalogue cue, not independently reconciled genre consensus or proven regional scene fit."
      : "No independently supported creative lane is established; complete a human listening review and confirm artist-approved positioning before making a lane recommendation.");
    mutableAssessment.referencesToVerify=Array.isArray(mutableAssessment.referencesToVerify)?mutableAssessment.referencesToVerify.filter(isEvidenceBackedGapText):[];
  }
  if(Array.isArray(mutableAssessment.strengths))mutableAssessment.strengths=deduplicateAssessmentFindings(mutableAssessment.strengths);
  if(Array.isArray(mutableAssessment.risks))mutableAssessment.risks=deduplicateAssessmentFindings(mutableAssessment.risks);
  // Catalogue identity and provider reconciliation are metadata diligence,
  // not artistic or recording-performance strengths. Keep those facts in the
  // identity section; never let them inflate SWOT or Page 4 creative findings.
  const sanitizedAssessment = result as Record<string, any>;
  if (Array.isArray(sanitizedAssessment.strengths)) {
    sanitizedAssessment.strengths = sanitizedAssessment.strengths.filter((item: unknown) => {
      if (typeof item !== "string") return false;
      // Catalogue identity and provider-returned identifiers are operational
      // diligence, not creative strengths, even when one source returned them.
      if (/\b(?:metadata|catalog(?:ue)? record|ISRC|UPC|release date|provider|platform)\b/i.test(item)) return false;
      if (!isReliableKey(sonicDna as Record<string, unknown> | null) && /\b(?:key|tonal cent(?:re|er))\b/i.test(item)) return false;
      if (!reliableTempo && /\b(?:tempo|BPM|beats per minute)\b/i.test(item)) return false;
      if (/\b(?:spectral distribution|spectral balance|mid[- ]band energy|low[- ]band energy)\b/i.test(item)
          && /\b(?:high[- ]quality|well[- ]balanced|production quality|professional production|excellent production)\b/i.test(item)) return false;
      if (!reconciledFields.includes("genre") && /\bgenre\b/i.test(item)
          && /\b(?:unanimous|unanimously|all providers|multiple providers)\b/i.test(item)) return false;
      return true;
    });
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
  if (Array.isArray(mutable.risks)) {
    const evidenceLimitations = mutable.risks.filter((risk: unknown): risk is string =>
      typeof risk === "string" && (
        /\b(?:tempo|key|vocal)\b.{0,90}\b(?:could not be extracted|not extracted|unavailable|unresolved|not determined)\b/i.test(risk)
        || /\b(?:limited|no|missing|unavailable)\b.{0,70}\b(?:commercial|audience|streaming|sales|playlist|market)\s+(?:telemetry|data|metrics|counts)\b/i.test(risk)
        || /\b(?:secondary research|lack of primary source verification|not independently verified)\b/i.test(risk)
      ));
    if (evidenceLimitations.length) {
      mutable.risks = mutable.risks.filter((risk: unknown) => typeof risk === "string" && !evidenceLimitations.includes(risk));
      const existingGaps = Array.isArray(mutable.evidenceGaps)
        ? mutable.evidenceGaps.filter((gap: unknown): gap is string => typeof gap === "string" && gap.trim().length > 0) : [];
      mutable.evidenceGaps = [...new Set([...existingGaps, ...evidenceLimitations])];
    }
  }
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
  if (campaignContextAvailable && Array.isArray(originalPromotion?.playlistCategories)) {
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
  const reviewedKeyRecord=reviewedTonalResolution&&typeof reviewedTonalResolution==="object"&&!Array.isArray(reviewedTonalResolution)
    ?reviewedTonalResolution as Record<string,unknown>
    :sonicDna?.tonalResolution&&typeof sonicDna.tonalResolution==="object"&&!Array.isArray(sonicDna.tonalResolution)
      ?sonicDna.tonalResolution as Record<string,unknown>
      :sonicDna?.harmonicFeatures&&typeof sonicDna.harmonicFeatures==="object"&&!Array.isArray(sonicDna.harmonicFeatures)
        &&(sonicDna.harmonicFeatures as Record<string,unknown>).tonalResolution&&typeof (sonicDna.harmonicFeatures as Record<string,unknown>).tonalResolution==="object"
          ?(sonicDna.harmonicFeatures as Record<string,unknown>).tonalResolution as Record<string,unknown>:{};
  const humanKeyRecord=reviewedKeyRecord.humanReview&&typeof reviewedKeyRecord.humanReview==="object"&&!Array.isArray(reviewedKeyRecord.humanReview)
    ?reviewedKeyRecord.humanReview as Record<string,unknown>:reviewedKeyRecord;
  const reviewedTonic=typeof humanKeyRecord.tonic==="string"?humanKeyRecord.tonic.trim():"";
  const reviewedMode=humanKeyRecord.mode==="major"||humanKeyRecord.mode==="minor"?humanKeyRecord.mode:"";
  if(humanKeyRecord.source==="operator_review"&&reviewedTonic&&reviewedMode){
    const reviewLine="Operator-reviewed song key: "+reviewedTonic+" "+reviewedMode+". The signal-only estimate remains provisional; this is a human-approved reference, not a machine-confirmed key.";
    const checklist=Array.isArray(mutable.humanListeningChecklist)?mutable.humanListeningChecklist.filter((item:unknown)=>typeof item==="string") as string[]:[];
    if(!checklist.some(item=>/operator-reviewed song key/i.test(item)))checklist.push(reviewLine);
    mutable.humanListeningChecklist=checklist;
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
    const primaryGenre = hasGenreEvidence && genre && typeof genre.primaryGenre === "string" ? findGenre(genre.primaryGenre) : null;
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
  if (hasGenreEvidence && result.aAndRPositioning && genre && typeof genre.primaryGenre === "string" && genre.primaryGenre.trim() && genre.abstained !== true) {
    const primaryLane = findGenre(genre.primaryGenre)?.label ?? "Unconfirmed — no taxonomy-backed genre label";
    result.aAndRPositioning.primaryLane = primaryLane;
    result.aAndRPositioning.adjacentLanes = adjacentGenresFor(primaryLane);
  } else if (hasSourceReturnedGenre && result.aAndRPositioning) {
    const primaryLane = findGenre(sourceGenre)?.label ?? sourceGenre;
    result.aAndRPositioning.primaryLane = primaryLane;
    const suppliedAdjacent = Array.isArray(result.aAndRPositioning.adjacentLanes)
      ? result.aAndRPositioning.adjacentLanes.filter((value: unknown): value is string => typeof value === "string" && value.trim().length > 0)
      : [];
    result.aAndRPositioning.adjacentLanes = suppliedAdjacent.length ? suppliedAdjacent : adjacentGenresFor(primaryLane);
    result.aAndRPositioning.rationale = "Primary lane is a source-returned genre tag from " + genreProvider + "; it is not a confirmed audience position. Adjacent lanes are proposed creative, repertoire and listening-research hypotheses only, not evidence of audience demand or commercial performance.";
  }
  if (!reliableTempo && Array.isArray(mutable.risks)) {
    mutable.risks = mutable.risks.filter((risk: unknown) => typeof risk !== "string" || !/tempo and groove consistency require review|tempo confidence.*(?:low|below)|tempo estimate.*(?:unreliable|uncertain)/i.test(risk));
  }
  if (!isReliableKey(sonicDna as Record<string, unknown> | null | undefined) && Array.isArray(mutable.risks)) {
    mutable.risks = mutable.risks.filter((risk: unknown) => typeof risk !== "string" || !/key(?: and mode)? .*?(?:unverified|unknown|not determined|confidence)/i.test(risk));
  }
  if (!hasGenreEvidence && result.aAndRPositioning) {
    // Genre taxonomy controls lane labels, not the artist's broader A&R
    // proposition. Preserve a rationale grounded in supplied artist goals,
    // repertoire or positioning context; only clear unsupported genre labels.
    result.aAndRPositioning.primaryLane = "";
    result.aAndRPositioning.adjacentLanes = [];
    if (!campaignContextAvailable) result.aAndRPositioning.rationale = "";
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
  const lowConfidenceAandR = typeof assessment.confidence === "number"
    && Number.isFinite(assessment.confidence)
    && assessment.confidence > 0
    && assessment.confidence < 0.5;
  // Use the same canonical submission contract as report rendering. Intake may
  // persist the OBSERVED master marker on evidence.masterAudio while the derived
  // Sonic DNA record carries a different provenance label; that must not cause
  // valid master-backed findings to be discarded.
  const hasUploadedAudioMaster = hasSubmittedMasterAudio(sourceEvidence, sonicDna ?? null);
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
      const source = typeof record.source === "string" ? record.source : "";
      if (claim.trim().length < 8 || source.trim().length < 2) return false;
      if (!hasAudioGenreClassification && record.label === "INFERRED" && /\bgenre\b/i.test(claim)) return false;
      if (record.label === "RECONCILED") {
        const fieldPatterns: Array<[string, RegExp]> = [
          ["artist", /\bartist\b/i], ["title", /\btitle\b/i], ["album", /\balbum\b/i],
          ["releaseDate", /\brelease[ -]date\b/i], ["isrc", /\bisrc\b/i],
          ["upc", /\b(?:upc|ean)\b/i], ["label", /\blabel\b/i],
        ];
        const claimedFields = fieldPatterns.filter(([, pattern]) => pattern.test(claim)).map(([field]) => field);
        if (claimedFields.length
            ? claimedFields.some(field => !reconciledFields.includes(field) || hasIdentityConflict(field))
            : !identityFullyReconciled) return false;
      }
      if (!reliableTempo && /\b(?:tempo|bpm|beats per minute)\b/i.test(claim)) return false;
      if (!isReliableKey(sonicDna as Record<string, unknown> | null | undefined) && /\b(?:key|mode|major|minor|tonic)\b/i.test(claim)) return false;
      if (!hasVocalAnalysis(sonicDna) && /\b(?:vocal|instrumental|singing|singer|voice)\b/i.test(claim)) return false;
      if (zeroConfidence && record.label === "INFERRED") return false;
      return true;
    });
  }
  const originalEvidenceLabels = Array.isArray(assessment.evidenceLabels) ? assessment.evidenceLabels : [];
  const identityReconciliation = sourceEvidence.reconciliation && typeof sourceEvidence.reconciliation === "object"
    ? sourceEvidence.reconciliation as Record<string, unknown> : {};
  const supportedReconciledFields = Array.isArray(identityReconciliation.reconciledFields)
    ? identityReconciliation.reconciledFields.filter((field): field is string => typeof field === "string") : [];
  const identityConflictRecords = [
    ...(Array.isArray(identityReconciliation.conflicts) ? identityReconciliation.conflicts : []),
    ...(Array.isArray(identityReconciliation.releaseContextDifferences) ? identityReconciliation.releaseContextDifferences : []),
  ].filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)));
  const hasEvidenceFieldConflict = (field: string) => identityConflictRecords.some(item =>
    String(item.field ?? "").replace(/[^a-z]/gi, "").toLowerCase() === field.toLowerCase());
  const fieldPatterns: Array<[string, RegExp]> = [
    ["artist", /\bartist\b/i], ["title", /\btitle\b/i], ["album", /\balbum\b/i],
    ["releaseDate", /\brelease[ -]date\b/i], ["isrc", /\bisrc\b/i],
    ["upc", /\b(?:upc|ean)\b/i], ["label", /\blabel\b/i],
  ];
  const reconciledEvidenceLabels = originalEvidenceLabels.filter((entry: unknown) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const label = entry as Record<string, unknown>;
    if (label.label !== "RECONCILED" || typeof label.claim !== "string" || typeof label.source !== "string") return false;
    const claimedFields = fieldPatterns.filter(([, pattern]) => pattern.test(label.claim as string)).map(([field]) => field);
    return claimedFields.length > 0 && claimedFields.every(field =>
      supportedReconciledFields.includes(field) && !hasEvidenceFieldConflict(field));
  });
  if (reconciledEvidenceLabels.length) {
    const current = Array.isArray(mutable.evidenceLabels) ? mutable.evidenceLabels : [];
    const existingKeys = new Set(current.map((entry: unknown) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "";
      const item = entry as Record<string, unknown>;
      return String(item.claim ?? "") + "|" + String(item.source ?? "");
    }));
    mutable.evidenceLabels = [...current, ...reconciledEvidenceLabels.filter((entry: unknown) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
      const item = entry as Record<string, unknown>;
      return !existingKeys.has(String(item.claim ?? "") + "|" + String(item.source ?? ""));
    })];
  }
  if (!hasGenreEvidence && typeof mutable.laneHypothesis === "string") {
    mutable.laneHypothesis = "";
  }
  else if (hasSourceReturnedGenre && typeof mutable.laneHypothesis === "string" && !mutable.laneHypothesis.trim()) {
    mutable.laneHypothesis = "Source-returned genre cue: " + sourceGenre
      + ". This is a catalogue descriptor from one provider, not an audio-model confidence or cross-platform consensus.";
  }
  if (!hasVerifiedCommercialMetrics(evidence) && mutable.commercialRead) {
    mutable.commercialRead = {
      marketability: "undetermined",
      rationale: "ISRC-linked catalogue evidence supports recording identity, release context, label and platform availability where returned. It does not establish audience or campaign performance: streams, listeners, saves, sales, revenue, playlist conversion and campaign outcomes require platform analytics for a defined reporting period. Marketability remains undetermined until such source-attributed metrics are available.",
    };
  }
  if (zeroConfidence) {
    mutable.executiveSummary = "";
    mutable.creativeIdentity = "";
    mutable.strengths = [];
    mutable.risks = Array.isArray(mutable.risks) ? mutable.risks : [];
    if (Array.isArray(mutable.referencesToVerify)) mutable.referencesToVerify = [];
    if (Array.isArray(mutable.humanListeningChecklist)) mutable.humanListeningChecklist = [];
    const dimensionAbstentionRationale = (dimension: string): string => {
      switch (dimension) {
        case "tempoLaneFit":
          return "Not scored: the tempo cannot yet be confirmed, and no source-backed genre lane is available for a defensible tempo comparison.";
        case "rhythmicConsistency":
          return "Not scored: beat timing cannot yet be confirmed across the recording, so no numeric rhythm rating is issued.";
        case "dynamicRangeLoudness":
          return "Not scored: RMS-envelope spread and signal level describe the recording but do not establish mastering readiness. No destination-specific loudness or peak targets were supplied for this release.";
        case "metadataCompleteness":
          return "Not scored: identity fields and source conflicts are shown in the reconciliation section; the source records need review before a metadata-completeness rating can be issued.";
        case "releaseReadiness":
          return "Not scored: a release-readiness rating requires verified rights, delivery, release status and master approval.";
        default:
          return "Not scored: the available evidence cannot support a numeric rating for this dimension.";
      }
    };
    if (!mutable.scorecard || typeof mutable.scorecard !== "object" || Array.isArray(mutable.scorecard)) mutable.scorecard = {};
    for (const [dimension, value] of Object.entries(mutable.scorecard as Record<string, unknown>)) {
      const existing = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
      mutable.scorecard[dimension] = { ...existing, score: null, rationale: dimensionAbstentionRationale(dimension) };
    }
    for (const dimension of ["tempoLaneFit", "rhythmicConsistency", "dynamicRangeLoudness", "metadataCompleteness", "releaseReadiness"]) {
      const existing = mutable.scorecard[dimension] && typeof mutable.scorecard[dimension] === "object"
        ? mutable.scorecard[dimension] as Record<string, unknown> : {};
      mutable.scorecard[dimension] = { ...existing, score: null, rationale: dimensionAbstentionRationale(dimension) };
    }
    if (mutable.commercialRead) mutable.commercialRead = {
      marketability: "undetermined",
      rationale: "No source-attributed commercial performance evidence supports a marketability verdict.",
    };
    if (mutable.aAndRPositioning) {
      mutable.aAndRPositioning.primaryLane = "";
      mutable.aAndRPositioning.adjacentLanes = [];
      mutable.aAndRPositioning.rationale = "";
    }
    mutable.laneHypothesis = "";
    if (mutable.releaseStrategy) mutable.releaseStrategy = { recommendation: "", priorities: [] };
    if (mutable.promotionPlan) mutable.promotionPlan = {
      ...mutable.promotionPlan, preRelease: "", releaseWindow: "", postRelease: "",
      contentIdeas: [], pitchingAngles: [], playlistCategories: [], industryPractice: "",
    };
    if (mutable.labelPartnerFit) mutable.labelPartnerFit = {
      ...mutable.labelPartnerFit, partnerProfile: "", criteriaToDemonstrate: [],
      diligenceBeforeContact: "", industryPractice: "",
    };
    if (mutable.executionPlan) mutable.executionPlan = validatedExecutionPlan
      ? { ...validatedExecutionPlan }
      : { days30: "", days60: "", days90: "" };
    if (typeof mutable.productionArrangementGuidance === "string") mutable.productionArrangementGuidance = "";
    if (Array.isArray(mutable.listeningChecks)) mutable.listeningChecks = [];
  }
  // A low aggregate score is not a reason to discard master-backed findings.
  // Without an uploaded master, however, retain only explicit evidence-gap
  // actions; provider-authored creative and campaign claims are not publishable.
  if (lowConfidenceAandR && !hasUploadedAudioMaster) {
    mutable.executiveSummary = retainEvidenceBackedGapCopy(mutable.executiveSummary);
    mutable.creativeIdentity = retainEvidenceBackedGapCopy(mutable.creativeIdentity);
    mutable.strengths = [];
    mutable.risks = Array.isArray(mutable.risks) ? mutable.risks.filter(isEvidenceBackedGapText) : [];
    if (mutable.releaseStrategy) mutable.releaseStrategy = {
      recommendation: retainEvidenceBackedGapCopy(mutable.releaseStrategy.recommendation),
      priorities: Array.isArray(mutable.releaseStrategy.priorities) ? mutable.releaseStrategy.priorities.filter(isEvidenceBackedGapText) : [],
    };
    if (mutable.promotionPlan) mutable.promotionPlan = {
      ...mutable.promotionPlan,
      preRelease: postReleaseContext
        ? "Pre-release work is not applicable because this recording is already released; no pre-release activity is recommended."
        : retainEvidenceBackedGapCopy(mutable.promotionPlan.preRelease),
      releaseWindow: postReleaseContext
        ? "Retrospective audit only: review actual delivery history and dated release-window records; do not schedule a new original-release campaign."
        : retainEvidenceBackedGapCopy(mutable.promotionPlan.releaseWindow),
      postRelease: retainEvidenceBackedGapCopy(mutable.promotionPlan.postRelease)
        || (postReleaseContext
          ? "No artist-approved post-release campaign brief or audience objective was supplied; obtain the current objective, approved assets and platform-native performance data before proposing a post-release content refresh or audience-development activity."
          : ""),
      contentIdeas: [], pitchingAngles: [], playlistCategories: [],
      industryPractice: retainEvidenceBackedGapCopy(mutable.promotionPlan.industryPractice)
        || "No source record for a named label or partner was supplied; verify its current published criteria before making partner-specific claims.",
    };
    const executionGenerationProvenance = mutable.generationProvenance && typeof mutable.generationProvenance === "object"
      ? mutable.generationProvenance as Record<string, unknown> : {};
    const hasDeterministicTimeline = executionGenerationProvenance.executionPlanSource === "deterministic_fallback";
    // The deterministic timeline is already an evidence-gap plan, not an
    // unsupported model campaign. Preserve its three distinct phases even
    // when no uploaded master or campaign brief exists.
    if (mutable.executionPlan && !hasDeterministicTimeline && !modelExecutionPlan) mutable.executionPlan = {
      days30: retainEvidenceBackedGapCopy(mutable.executionPlan.days30),
      days60: retainEvidenceBackedGapCopy(mutable.executionPlan.days60),
      days90: retainEvidenceBackedGapCopy(mutable.executionPlan.days90),
    };
    if (mutable.labelPartnerFit) mutable.labelPartnerFit = {
      ...mutable.labelPartnerFit, partnerProfile: "", criteriaToDemonstrate: [],
      diligenceBeforeContact: "", industryPractice: "",
    };
    mutable.laneHypothesis = "";
    mutable.referencesToVerify = Array.isArray(mutable.referencesToVerify) ? mutable.referencesToVerify.filter(isEvidenceBackedGapText) : [];
    mutable.productionArrangementGuidance = "";
    if (Array.isArray(mutable.listeningChecks)) mutable.listeningChecks = mutable.listeningChecks.filter(isEvidenceBackedGapText);
    if (Array.isArray(mutable.humanListeningChecklist)) mutable.humanListeningChecklist = mutable.humanListeningChecklist.filter(isEvidenceBackedGapText);
  }
  const tonalResolution=provisionalTonalResolution(sonicDna,reviewedTonalResolution);
  // A valid operator review outranks every signal-only candidate regardless of the
  // resolver's status label. Apply it to the complete assessment before any page
  // renderer consumes that prose, while keeping machine confidence provisional.
  const operatorReviewedSummary=operatorReviewedTonalSummary(reviewedTonalResolution)
    ??operatorReviewedTonalSummary(sonicDna?.tonalResolution as Record<string,unknown>|undefined)
    ??operatorReviewedTonalSummary((sonicDna?.harmonicFeatures as Record<string,unknown>|undefined)?.tonalResolution as Record<string,unknown>|undefined);
  if(operatorReviewedSummary){
    result=reconcileProvisionalTonalCopy(result,operatorReviewedSummary) as T;
  }else if(tonalResolution?.status==="PROVISIONAL"){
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
  const reviewedKey=reviewedTonalResolution?.humanReview;
  if(reviewedKey&&typeof reviewedKey==="object"&&!Array.isArray(reviewedKey)
    &&(reviewedKey as Record<string,unknown>).source==="operator_review"){
    const keyConflict=/(?:competing key readings|key (?:is|remains|could not|cannot|was) (?:unresolved|undetermined|provisional|uncertain)|tonal cent(?:re|er) remains provisional)/i;
    const reviewed=result as Record<string,unknown>;
    if(Array.isArray(reviewed.risks))reviewed.risks=reviewed.risks.filter(item=>typeof item!=="string"||!keyConflict.test(item));
    if(typeof reviewed.productionArrangementGuidance==="string"&&keyConflict.test(reviewed.productionArrangementGuidance))reviewed.productionArrangementGuidance="";
    if(typeof reviewed.industryPractice==="string"&&keyConflict.test(reviewed.industryPractice))reviewed.industryPractice="";
    if(Array.isArray(reviewed.listeningChecks))reviewed.listeningChecks=reviewed.listeningChecks.filter(item=>typeof item!=="string"||!keyConflict.test(item));
  }
  if (validatedExecutionPlan) {
    // Preserve only three distinct phases with all seven execution gates.
    // Provider output has already passed local schema, word-count and lifecycle checks;
    // this operational plan remains useful even when creative A&R confidence is low.
    (result as Record<string, any>).executionPlan = { ...validatedExecutionPlan };
  }
  return result;
}
