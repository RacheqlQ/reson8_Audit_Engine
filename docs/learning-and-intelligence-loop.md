# Reson8 learning and intelligence loop

## Runtime layers

Reson8 keeps three knowledge domains separate:

1. **Recording intelligence** is computed from the uploaded master by the in-process Sonic DNA and arrangement analyzers. It reports measured acoustic descriptors and provisional musical hypotheses. The curated arrangement corpus is a validation/reference resource; it must not transfer another recording's section labels or boundaries.
2. **Music-business and A&R practice** is retrieved from `knowledge/music-business-ar/industry-practice-v1.json` for the relevant assessment group. It is general practice, not evidence about the audited artist. Artist-market and A&R conclusions still require supplied artist, repertoire, rights, audience and dated market evidence.
3. **Human-feedback calibration** uses only explicitly opted-in listening-review decisions. It is a quality-calibration aid, not a new audio classifier and not neural-model retraining.

## Human-feedback calibration

The listening-review form contains an unchecked, optional contribution control. Without affirmative consent, a review remains attached to its own audit and is excluded from aggregate learning.

For opted-in reviews, the engine reads the existing `audit_events` review stream and projects only:
- review category (vocal, key, tempo, section, transition, mix or other);
- decision (confirm, correct or reject).

The aggregate deliberately discards job IDs, artist identity, timestamps, corrected labels, automated labels, notes and audio. It is stored nowhere as a second copy; the existing audit event remains the source record.

A category is eligible only after at least 30 human-reviewed decisions. Agreement is summarized with a conservative 95% Wilson lower bound, using confirmations as agreement and corrections/rejections as disagreement. The resulting category-level context is passed to every A&R assessment group to qualify confidence language and prioritize human review. It is not a probability for an individual recording, does not alter measured audio values, and cannot transfer labels between tracks.

If the aggregate query fails, the audit continues with the neutral insufficient-data context. Learning is advisory and must never block an audit.

## What this does not do

- It does not fine-tune Groq, Gemini or any neural model.
- It does not train on uploaded audio.
- It does not learn from reviews unless the contributor explicitly opts in.
- It does not turn user feedback into commercial performance, audience demand or territory evidence.
- It does not automatically promote corrected labels into the detector's training set.
- It does not infer human vocals from signal activity; human listening remains the authority for that review.

The prompt contract version is incremented so cached assessment sections generated without this calibration context are not silently reused as if they had seen it.

## Knowledge-library ingestion status

The structured industry-practice pack is wired into positioning, release, comparable-artist, promotion, label-fit and timeline assessment groups. It includes source-attributed guidance for artist positioning, audience research, release campaigns, DSP pitching, platform-native content, artist development, rights and measurement.

The uploaded book collection is **not yet ingested**. The repository's book-ingestion manifest records the PDFs as awaiting text extraction, chapter review, rights screening and concept mapping. The separate `docs/music-business-ar-knowledge-library` branch currently exposes its README, but the source PDFs were not available at the paths listed in the manifest during this implementation. Do not claim their contents have been read or incorporated until the files are accessible and reviewed.

## Audio corpus and commercial-use rights

Do not bulk-import public music datasets merely because they are downloadable. MTG-Jamendo's code is Apache-2.0, but its metadata is CC BY-NC-SA 4.0 and the dataset documentation restricts use to non-commercial research/academic use unless separate commercial permission is obtained. It is therefore not an approved training corpus for Reson8's commercial product without written authorization. Preserve the existing curated reference fixtures and add only recordings/annotations whose per-track rights explicitly permit the intended use.

## Verification gates

- Unit tests prove consent defaults off, opt-in is required, only category/decision counts survive projection, and no category becomes eligible below the minimum sample.
- Store tests prove the profile is assembled from consented review events.
- CI must pass the complete Vitest suite and TypeScript build.
- Before production use, inspect a real report after an opt-in review and confirm the calibration context is applied without changing Sonic DNA measurements.
- Continue to treat real-master listening validation, rights-cleared book ingestion, and any future model training as separate evidence-gated work.
