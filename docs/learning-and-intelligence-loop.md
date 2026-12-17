# Reson8 learning and intelligence loop

## Runtime layers

Reson8 keeps three knowledge domains separate:

1. **Recording intelligence** is computed from the uploaded master by the in-process Sonic DNA and arrangement analyzers. It reports measured acoustic descriptors and provisional musical hypotheses. The curated arrangement corpus is a validation/reference resource; it must not transfer another recording's section labels or boundaries.
2. **Music-business and A&R practice** is retrieved from `knowledge/music-business-ar/industry-practice-v1.json` for the relevant assessment group. It is general practice, not evidence about the audited artist. Artist-market and A&R conclusions still require supplied artist, repertoire, rights, audience and dated market evidence.
3. **Human-feedback calibration** uses only explicitly opted-in listening-review decisions. It is a quality-calibration aid, not a new audio classifier and not neural-model retraining.

## Human-feedback calibration

The listening-review form contains an unchecked, optional contribution control. Without affirmative consent, a review remains attached to its own audit and is excluded from aggregate learning.

For opted-in reviews, the engine admits feedback only after both Sample and Full PDFs have rendered, uploaded and received report versions. A distinct append-only `human_listening_review_regenerated` event marks that success. The worker reads this event stream, keeps only the newest regenerated revision per audit, and ignores reviews whose report regeneration did not complete.

The calibration covers all workstation categories: vocal, key, tempo, section, transition, mix, instrumentation, rhythm, dynamics, stereo and other. Multiple markers within one category on the same recording are reduced to one conservative category outcome, so one song cannot manufacture the independent sample.

Category confidence becomes eligible only after at least 30 distinct regenerated audits. Agreement is summarized with a conservative 95% Wilson lower bound across those audit-level outcomes. Corrected-label patterns are surfaced only after the same short, generic label recurs across at least five distinct audits. Notes, audio, artist identity and timestamps are excluded from the learning prompt. The recurring label is only a hypothesis to verify against the current recording; it is never copied automatically or treated as track-specific fact.

The resulting category-level context is passed to every A&R assessment group to qualify confidence language and prioritize human review. It is not a probability for an individual recording and does not alter measured audio values.

If the aggregate query fails, the audit continues with the neutral insufficient-data context. Learning is advisory and must never block an audit.

## What this does not do

- It does not fine-tune Groq, Gemini or any neural model.
- It does not train on uploaded audio.
- It does not learn from reviews unless the contributor explicitly opts in.
- It does not turn user feedback into commercial performance, audience demand or territory evidence.
- It does not automatically promote corrected labels into the detector's training set.
- It does not update model weights or rewrite production detection rules online.
- It does not infer human vocals from signal activity; human listening remains the authority for that review.

The prompt contract version is incremented so cached assessment sections generated without this calibration context are not silently reused as if they had seen it.

## Knowledge-library ingestion status

The structured industry-practice pack is wired into positioning, release, comparable-artist, promotion, label-fit and timeline assessment groups. It includes source-attributed guidance for artist positioning, audience research, release campaigns, DSP pitching, platform-native content, artist development, rights and measurement.

The uploaded book collection is **not yet ingested**. The repository's book-ingestion manifest records the PDFs as awaiting text extraction, chapter review, rights screening and concept mapping. The separate `docs/music-business-ar-knowledge-library` branch currently exposes its README, but the source PDFs were not available at the paths listed in the manifest during this implementation. Do not claim their contents have been read or incorporated until the files are accessible and reviewed.

## Audio corpus and commercial-use rights

Do not bulk-import public music datasets merely because they are downloadable. MTG-Jamendo's code is Apache-2.0, but its metadata is CC BY-NC-SA 4.0 and the dataset documentation restricts use to non-commercial research/academic use unless separate commercial permission is obtained. It is therefore not an approved training corpus for Reson8's commercial product without written authorization. Preserve the existing curated reference fixtures and add only recordings/annotations whose per-track rights explicitly permit the intended use.

## Verification gates

- Unit tests prove consent defaults off, opt-in is required, repeated labels need five distinct audits, and no category becomes eligible below the 30-audit threshold.
- Store tests prove only successfully regenerated reviews enter the profile and repeated revisions of one audit are counted once.
- CI must pass the complete Vitest suite and TypeScript build.
- Before production use, inspect a real report after an opt-in review and confirm the calibration context is applied without changing Sonic DNA measurements.
- Continue to treat real-master listening validation, rights-cleared book ingestion, and any future model training as separate evidence-gated work.
