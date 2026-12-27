const INTERNAL_LINE = /^(?:tempo method:|key method:|energy method:|assessment model provenance:|narrative field provenance:|worked example:|technical descriptors:|primary detector candidates:|alternate half\/double-time candidate:|independent low-frequency envelope estimate:|primary detector raw confidence|primary key raw confidence|primary tonal candidates:|segment agreement:|tuning offset:|independent goertzel estimate:|independent estimator disagreement:|relative major\/minor ambiguity detected|window stability:|beat grid:|tempo abstention:|key abstention \/ limitation:)/i;

function candidateNames(value: string): string[] {
  return value
    .replace(/\([^)]*\)/g, "")
    .split(/[,;]|\s+\/\s+/)
    .map(item => item.trim())
    .filter(item => /^[A-G](?:#|b)?\s+(?:major|minor)$/i.test(item));
}

export function sanitizePublicReportLine(value: string): string {
  const line = value.trim();
  // A wrapped PDF label may be sanitized separately from its value. Preserve
  // this explicit executive-cover label instead of trimming its terminal colon.
  if (/^Release readiness:$/i.test(line)) return line;
  // Playlist availability is deliberately expressed as a short, normalized
  // reader-facing status. Preserve this strict allow-list before the generic
  // internal-language filter so provider outcomes cannot disappear on Page 9.
  if (/^No named playlist shortlist: (?:Spotify was not connected; no lookup attempted; Apple Music: limited metadata access|Apple Music: limited metadata access; Spotify was not connected; no lookup attempted)\.$/i.test(line)) return line;
  if (/^(?:INVALIDATED|FAILED|FAILURE|ERROR|REJECTED|ABORTED|TIMEOUT)\b/i.test(line) || /^\[[A-Z][A-Z0-9_:-]{2,}\]$/.test(line)) return "";
  if (/^(?:vocal analysis:\s*not performed\b|vocal presence\/absence is unknown\b|no vocal conclusion is available\b|learned audio model:\s*disabled\b|detection model status:\s*disabled\b)/i.test(line)) return "";
  // Translate internal catalogue-matching shorthand before the generic confidence
  // guard so the source-backed genre cue is retained without exposing model scores.
  if (/\b(?:reconciled|matched) metadata\b/i.test(line)) {
    const genre = line.match(/\b(?:primary )?genre\s+["“']?([A-Za-z][A-Za-z &/-]{1,35}?)["”']?(?=\s+(?:with confidence|and |yet |but )|[,.;]|$)/i)?.[1]?.trim();
    return genre
      ? `Catalogue sources return ${genre} as a genre tag; use it as a starting point for repertoire research.`
      : "Catalogue sources provide identification and release metadata for catalogue research.";
  }
  // Raw backend/provider diagnostics, exception names, invalidation codes, stack traces and internal field labels belong in operational logs only.
  if (/\b(?:Error|TypeError|RangeError|ReferenceError|SyntaxError):|\bat\s+[\w.$]+\s*\(|\b(?:stackFingerprint|stackFrames|errorName|errorCode|failureClass|failureKind|providerErrorCode|validationField|validationRule|retryable|completionTokenBudget|estimatedInputTokens)\b|\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*(?:_ERROR|_FAILED|_FAILURE|_INVALID(?:ATED)?|_VIOLATION|_UNAVAILABLE|_TRUNCATED|_ABORTED|_TIMEOUT|_EXCEPTION|_REJECTED|_CANCELLED|_CANCELED|_NOT_FOUND|_MISSING|_UNSUPPORTED|_CORRUPT|_CONFLICT|_DUPLICATE|_STALE|_EXPIRED|_LOCKED|_OVERFLOW|_LIMIT_EXCEEDED|_RETRY_EXHAUSTED|_EXCEEDED|_BLOCKED|_DENIED|_BREACHED|_RATE_LIMITED|_RATE_LIMIT)\b|\b(?:malformed_output|threshold_violation|completion_truncated|capacity_or_503|provider_unavailable|invalid_request_error|json_validate_failed|database unavailable)\b/i.test(line)) return "";
  if (!line || INTERNAL_LINE.test(line) || /\bconfidence.{0,30}\d/i.test(line) || /\bconfidence score\b/i.test(line)) return "";

  if (/^playlist discovery not run:/i.test(line)) return "No playlist shortlist is available: a searchable recording identifier or completed provider response was not available in this audit; no playlist target is asserted.";
  if (/^required environment variables?:/i.test(line)) return "";
  // Never expose credentials, private access material, internal database details,
  // or implementation/dependency diagnostics in reader-facing report copy.
  if (/\b(?:GROQ|GEMINI|SUPABASE|DATABASE|RENDER|AWS|NODE|REDIS|POSTGRES|PORT|APP|SERVICE|AUDIT|QUEUE|WORKER|DB)_[A-Z0-9_]+\b|\bsk-[A-Za-z0-9_-]{16,}\b|\bgsk_[A-Za-z0-9_-]{16,}\b|\bAIza[0-9A-Za-z_-]{30,}\b|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{20,}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/i.test(line)) return "";
  if (/\b[A-Z0-9]+_(?:API_KEY|ACCESS_TOKEN|REFRESH_TOKEN|SECRET|PASSWORD)\b/i.test(line)) return "";
  if (/\b(?:api[_ -]?keys?|access[_ -]?tokens?|refresh[_ -]?tokens?|bearer\s+[a-z0-9._~+/-]+|passwords?|client[_ -]?secrets?|private[_ -]?keys?|connection strings?|authorization headers?|service[_ -]?role|process\.env|\.env(?:\b|$)|database schema|database host|database table|row.level security|storage bucket|internal endpoint)\b/i.test(line)) return "";
  if (/^\s*(?:Sonic DNA analysis version|audio decoder version|decoder version|database host|database schema|database table|internal endpoint|service URL|package(?:\.json)?|installed packages?|dependency diagnostics?)\s*:/i.test(line) || /\bpackage(?:\.json)?\s+dependencies\b/i.test(line) || /\b(?:supabase|groq|gemini(?:[- ]\w+)?|ffmpeg|audiobox|fastify|postgres(?:ql)?|redis|vitest|typescript|npm|node\.js|pdf-lib|pdfkit|zod|p-limit|undici|dotenv|tsx|esbuild|vite|rollup|tsup|pg|openai\/gpt[-\w./]+|node_modules|package-lock\.json)\b/i.test(line) && /\b(?:provider|model|dependency|package|version|endpoint|server|database|query|stack|configured|environment|runtime|request|response)\b/i.test(line)) return "";
  if (/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|[^\s/]+\.(?:internal|onrender\.com|render\.com|supabase\.co))(?:[/:?#\s]|$)/i.test(line)) return "";
  if (/\b(?:postgres(?:ql)?:\/\/|redis:\/\/|mysql:\/\/|mongodb(?:\+srv)?:\/\/|Bearer\s+[A-Za-z0-9._~+/-]{12,})/i.test(line)) return "";
  if (/^.*provider unavailable:/i.test(line)) return "A music-platform search could not be completed.";
  if (/wikipedia\.org|\bwikipedia\b/i.test(line)) return "";
  const providerHttpStatus = line.match(/\bHTTP\s+(\d{3})\b/i)?.[1];
  if (providerHttpStatus) {
    const attemptedProvider = line.match(/\b(MusicBrainz|Spotify|Apple Music|TIDAL|Deezer)(?:\s+(?:track|ISRC))?\s+lookup was attempted\b/i)?.[0];
    return attemptedProvider
      ? attemptedProvider + " but the request failed (HTTP " + providerHttpStatus + ")."
      : "A music-platform search could not be completed."; 
  }
  if (/credentials? (?:are|is) not configured|platform connection needs attention|connection needs authorization|authorization required/i.test(line)) return "A music-platform search could not be completed.";
  // Provider exceptions can contain endpoint URLs, account diagnostics and raw
  // response bodies. Keep the public report useful without exposing internals.
  if (/\b(?:API returned HTTP \d{3}|HTTP \d{3} (?:Forbidden|Unauthorized)|(?:Spotify|TIDAL|Apple Music|Deezer) message:|provider response body:|request failed with HTTP \d{3})\b/i.test(line) ||
      /\b(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND)\b/i.test(line)) {
    return "A music-platform search could not be completed.";
  }

  const keyFinding = line.match(/^Not yet measured:\s*(.+?)\s*\(provisional harmonic candidate; alternatives:\s*(.*?);\s*no single key asserted\)\.?$/i);
  if (keyFinding) {
    const candidates = candidateNames([keyFinding[1]!, keyFinding[2]!].join(", ")).slice(0, 4);
    return candidates.length
      ? "Song key pending. Candidate tonal centres: " + candidates.join(", ") + "."
      : "Song key pending. The recording did not provide a consistent tonal centre.";
  }

  if (/^(?:not yet measured:|not measured:).*?(?:key|tonal|harmonic)/i.test(line)) {
    return "Song key not confirmed. The recording did not provide a consistent tonal centre.";
  }

  // Translate internal confidence/provenance labels into direct reader language.
  let result = line
    .replace(/^NOT GENERATED\s*[—-]\s*/i, "Not established from the supplied evidence: ")
    .replace(/\bundefined\b/gi, "not supplied")
    .replace(/\bnull\b/gi, "not supplied")
    .replace(/Vocal-band activity proxy:\s*([\d.]+)% of analy[sz]ed windows; inferred from [^.]+/gi, "Vocal-like activity spans $1% of the arrangement.")
    .replace(/F0 median\s*([\d.]+)\s*Hz\s*is a periodicity candidate, not a validated singer pitch/gi, "Median register estimate: $1 Hz; confirm vocal identity by listening.")
    .replace(/^No matched recording identifier is present in the supplied records\.?$/i, "No recording identifier is present in the supplied records.")
    .replace(/The section label is provisional and should be reviewed\.?/gi, "The section label is a listening guide and requires review.")
    .replace(/The tonal centre:\s*Provisional:\s*([^,.;]+), which may impact downstream tonal compatibility mapping\.?/gi, "The tonal centre is a candidate ($1); treat downstream tonal-compatibility matching as tentative.")
    .replace(/INFERRED\s*-\s*PROVISIONAL(?:\s+LABELS)?/gi, "Listening guide")
    .replace(/\bMIXED-MASTER ONLY\b/gi, "Full-mix audio estimate")
    .replace(/\bINSUFFICIENT EVIDENCE\b/gi, "PROPOSED REVIEW")
    .replace(/\bnot established by the supplied evidence\b/gi, "not supported by the supplied evidence")
    .replace(/Market evidence:\s*Insufficient[^.]*\.?/gi, "Market proposition: PROPOSED; no historical commercial performance is asserted.")
    .replace(/\b(?:high|medium|low)[-\s]+confidence\b/gi, "")
    .replace(/\bconfidence[- ]qualified\b/gi, "")
    .replace(/\buploaded-master(?: tempo| harmonic| energy)? evidence\b/gi, "Measured from the uploaded recording")
    .replace(/\b(?:fft[_ -]?harmonic[_ -]?chroma[_ -]?ensemble|goertzel[_ -]?pitch[_ -]?frequency[_ -]?bank|high[_ -]?frequency[_ -]?transient[_ -]?autocorrelation)\b/gi, "")
    .replace(/\bDSPs?\b/gi, "music platform")
    .replace(/\bprovider(?:-recognized)?\b/gi, "platform")
    .replace(/\bhuman-vocal identity remains (?:unconfirmed|pending)\b/gi, "Performer attribution follows the identified song artist; singer count was not assessed")
    .replace(/\bvocal identity is unconfirmed\b/gi, "Performer attribution follows the identified song artist; singer count was not assessed.")
    .replace(/\bsource-attributed\b/gi, "source-backed")
    .replace(/\bprovenance\b/gi, "source")
    .replace(/\bgenre candidate\b/gi, "Genre direction")
    .replace(/\s*\[working direction\s*[·|—-]\s*platform source not supplied\]/gi, "")
    .replace(/ROLE UNASSIGNED\s*·\s*hypothesis:/gi, "Section · candidate role (unconfirmed):")
    .replace(/ROLE UNASSIGNED\s*·\s*working direction:/gi, "Section · candidate role (unconfirmed):")
    .replace(/\bN\/D\b/gi, "Not available")
    .replace(/\bhypothesis\b/gi, "working direction")
    .replace(/\bnot cleared\b/gi, "pending rights checks")
    .replace(/\bharmonic\b/gi, "tonal")
    .replace(/\bThe section label is provisional and should be reviewed\.?/gi, "The section label is inferred and requires review.")
    .replace(/\bThe recording has\s+(\d+(?:\.\d+)?)\s*BPMs?\.?/gi, "The recording has a tempo of $1 BPM.")
    .replace(/\btonal center\b/gi, "tonal centre")
    .replace(/\bBPMs\b/gi, "BPM")
    .replace(/\bThe tonal centre:\s*Provisional:\s*([^,.;]+), which may impact downstream tonal compatibility mapping\.?/gi, "The tonal centre is provisional ($1); downstream tonal-compatibility matching should be treated as tentative.")
    .replace(/\bMeasured tempo signal:\s*(\d+(?:\.\d+)?)\s*BPM\s*CANDIDATE\.?/gi, "Tempo estimate: $1 BPM (candidate).")
    .replace(/\bLow-band energy ratio measurements demonstrate a solid foundational weight with a median of\s*([0-9.]+)\s*across the analyzed duration\.?/gi, "The measured low-band energy ratio has a median of $1 across the analysed duration.")
    .replace(/\bRelease identity and delivery diligence remains open for:\s*isrc,\s*upc,\s*label,\s*album\.?/gi, "Release identity and delivery checks remain open for the ISRC, UPC, label and album metadata.")
    .replace(/\banalyzed\b/gi, "analysed")
    .replace(/\bsegments?\b/gi, "sections")
    .replace(/\btechnical measurements\b/gi, "audio review")
    .replace(/\bintegrated loudness\b/gi, "Integrated loudness")
    .replace(/\btrue peak\b/gi, "True peak")
    .replace(/\bRMS signal level\b/gi, "RMS signal level")
    .replace(/\bpeak level level\b/gi, "True peak")
    .replace(/\bprimary genre classification of ([A-Za-z0-9 -]+?)\s+with\s+0?\.\d{1,3}\b/gi, "Primary genre classification of $1")
    .replace(/source from ([^.;]+) and ID3 sources/gi, "Sources: $1 and embedded ID3 tags")
    .replace(/No definitive platform-backed primary genre is available because the supplied genre classification abstained or lacks a supported primary genre\.?/gi, "RECOMMENDED lane-search direction: use the audio descriptors to identify a concise comparable-recording shortlist; platform genre attribution remains to be reviewed.")
    .replace(/keep lane positioning unconfirmed/gi, "Treat the lane as a proposed search direction")
    .replace(/NOT CLEARED/gi, "PENDING RIGHTS CHECKS")
    .replace(/not cleared/gi, "pending rights checks")
    .replace(/Rights clearance has not been verified\.?/gi, "Rights clearance remains pending.")
    .replace(/No verified commercial metrics were supplied\.?/gi, "Commercial performance data was not supplied.")
    .replace(/\bunverified\b/gi, "pending")
    .replace(/\bverified\b/gi, "source-backed")
    .replace(/\bcross-checked\b/gi, "matched")
    .replace(/\bverification\b/gi, "review")
    .replace(/\bverify\b/gi, match => /^[A-Z]/.test(match) ? "Check" : "check")
    .replace(/\breconcile\b/gi, "review")
    .replace(/\bunconfirmed\b/gi, "pending")
    .replace(/candidate role \(pending\)/gi, "candidate role (unconfirmed)")
    .replace(/\breconciled\b/gi, "matched")
    // Translate the compound "source-reconciliation" as one term before the
    // generic rule, otherwise it becomes the garbled "source-source review".
    .replace(/\bsource-reconciliation\b/gi, "source review")
    .replace(/\breconciliation\b/gi, "source review")
    .replace(/(?<!not )\bDETERMINED\b/gi, "established")
    .replace(/\bNOT CALCULATED\b/gi, "Not calculated")
    .replace(/\bPROVISIONAL\b/gi, "candidate")
    .replace(/\bconfidence\b/gi, "")
    .replace(/\buploaded-master\b/gi, "uploaded recording")
    .replace(/\s*•\s*/g, " - ").replace(/\s*·\s*/g, " · ")
    .replace(/\b(source|review|identity|release|the|a|an)\s+\1\b/gi, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^(?:Not yet measured|Not measured):/i, "Not available:")
    .replace(/\s*·\s*(?:·\s*)+/g, " · ")
    .replace(/^\s*[·,;:]+\s*|^\s*-\s+|\s*[·,;:]+\s*$|\s+-\s*$/g, "")
    .trim();

  if (!result || /^[·,;:-]+$/.test(result)) return "";
  return result;
}

export function sanitizePublicReportLines(lines: string[]): string[] {
  const sanitized = lines.map(sanitizePublicReportLine).filter(Boolean);
  const hasExplicitIsrcAbsence = sanitized.some(line => /no (?:matched )?(?:recording identifier|cross-checked ISRC|ISRC) is present|ISRC is unavailable|no ISRC was supplied/i.test(line));
  const hasUnconfirmedKey = sanitized.some(line => /song key (?:not confirmed|pending)|tonal centre (?:not confirmed|pending)|no consistent tonal centre/i.test(line));
  const hasConfirmedKey = sanitized.some(line => /confirmed song key|song key confirmed|tonal centre is confirmed/i.test(line));
  const hasNoMasterAudio = sanitized.some(line => /no uploaded master audio (?:was )?supplied|master audio (?:was )?not supplied/i.test(line));
  const hasUnconfirmedReleaseDate = sanitized.some(line => /release date (?:remains )?unconfirmed|release date (?:is )?not source-reconciled|release date pending/i.test(line));
  const hasUnavailableGenre = sanitized.some(line => /genre (?:is )?unavailable|no platform genre consensus is (?:asserted|claimed)/i.test(line));
  const hasUnassessedSingerCount = sanitized.some(line => /singer count (?:was )?not assessed/i.test(line));
  const hasConfirmedVocalPresence = sanitized.some(line => /human vocals detected|human[- ]vocal presence (?:is )?confirmed|human vocals (?:are )?confirmed/i.test(line));
  return sanitized.filter(line => {
    if (hasExplicitIsrcAbsence && /(?:matched recording identifier|cross-checked ISRC) is present and (?:source-backed|verified)|ISRC (?:is )?confirmed/i.test(line)) return false;
    if (hasNoMasterAudio && /confirmed song key|song key confirmed|tonal centre is confirmed/i.test(line)) return false;
    if (!hasNoMasterAudio && hasConfirmedKey && /song key (?:not confirmed|pending)|tonal centre (?:not confirmed|pending)|no consistent tonal centre/i.test(line)) return false;
    if (!hasNoMasterAudio && hasUnconfirmedKey && !hasConfirmedKey && /confirmed song key|song key confirmed|tonal centre is confirmed/i.test(line)) return false;
    if (hasNoMasterAudio && /\b(?:LUFS|dBFS|dBTP|true peak|integrated loudness|RMS|spectral centroid|measured tempo|\d+\s*BPM)\b/i.test(line)) return false;
    if (hasNoMasterAudio && /vocal-like activity spans|vocal-band activity coverage is|section boundary was detected|arrangement analysis identified/i.test(line)) return false;
    if (hasUnconfirmedReleaseDate && /release date (?:is )?determined|confirmed release date|verified release date/i.test(line)) return false;
    if (hasUnavailableGenre && /platform genre consensus (?:is )?(?:confirmed|verified)|genre consensus across platforms/i.test(line)) return false;
    if (hasConfirmedVocalPresence && /human vocals are not confirmed|human-vocal presence is not confirmed|vocal presence is undetermined/i.test(line)) return false;
    if (hasUnassessedSingerCount && /(?:verified|confirmed|named) singer/i.test(line)) return false;
    return true;
  });
}


/** Sanitize prose at sentence granularity so one diagnostic fragment cannot erase an entire report paragraph. */
export function sanitizePublicReportText(value: string): string {
  return value.split(/\r?\n/).map(paragraph => {
    // Protect decimal points (tempo, percentages, frequencies and measurements)
    // before sentence splitting so values such as 41.4% remain intact.
    const protectedParagraph = paragraph.replace(/(\d)\.(?=\d)/g, "$1\uE000").replace(/\bLast\.fm\b/gi, match => match.replace(".", "\uE000"));
    const sentences = protectedParagraph.match(/[^.!?]+[.!?]+(?:["')\]]*)|[^.!?]+$/g) ?? [protectedParagraph];
    return sanitizePublicReportLines(sentences.map(sentence => sentence.replace(/\uE000/g, ".").trim())).join(" ");
  }).filter(Boolean).join("\n");
}
