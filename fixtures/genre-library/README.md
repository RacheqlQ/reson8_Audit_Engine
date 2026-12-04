# Reson8 Track & Genre Reference Library

This is the metadata and annotation home for an evolving, curated reference library. Add one manifest per recording and CSV annotations as described below. The library is designed to grow incrementally.

## Important storage rule

**Do not commit commercial recordings, private masters, or other audio binaries to this public Git repository.** Keep audio in private storage that you control (for example, the private Supabase `audit-audio` bucket) or submit it through the normal Reson8 master-audio intake. Store only a private object key or your own secure locator in the manifest; never add credentials, signed URLs, or access tokens.

The `tracks/incoming/` directory is a landing/instructions folder, not a public audio upload destination. GitHub's normal file upload is not a private audio vault.

## Folder layout

- `tracks/incoming/` — intake checklist and track naming guidance
- `manifests/track-manifest.template.json` — copy once per track and fill in metadata
- `annotations/genre-labels.template.csv` — one row per genre label / annotator / judgement
- `annotations/section-annotations.template.csv` — one row per section or transition
- `taxonomy/genre-taxonomy.csv` — legacy broad-family routing vocabulary only
- `taxonomy/global-genres.csv` and companion files — open-ended global catalogue, relationships, aliases, regional traditions, language metadata, sources and review queue

Keep each track's `track_id` stable across its manifest and annotation rows. Use a new `version_id` when you replace the audio master or materially change the reference edit; do not silently overwrite an older version.

## What to upload when ready

### 1. Audio file

Preferred reference master:
- WAV, PCM, 44.1 kHz or 48 kHz, 16-bit or 24-bit, stereo
- Full track from first audible sample to final tail; no added silence or fades for convenience
- One complete mix/master, not stems or a playlist
- Keep a lossless original where possible

The current uploaded-master decoder also supports MP3, FLAC, AIFF/AIFF-C, CAF and AU. For consistent reference evaluation, use WAV where possible. The current intake limit is 8:00 exactly; files longer than 8:00 are rejected. AAC/M4A/MP4, OGG/Vorbis and Opus are not currently supported by this decoder.

### 2. Track manifest

Copy `manifests/track-manifest.template.json` and provide:
- stable track and version IDs
- title, artist, release year/date if known
- exact audio filename, codec/container, sample rate, bit depth, channels, duration
- SHA-256 checksum of the exact file
- genre label(s), source of each label, and whether each is human-confirmed or provisional
- rights/permission status and source/attribution
- reference source and any notes about edits, remasters, live versions, or uncertainty

If a field is unknown, leave it `null` or `unknown`; do not guess.

### 3. Genre labels

Use `annotations/genre-labels.template.csv`. Add one row per label. Include the annotator/source, confidence, and whether the label is confirmed, disputed, or provisional. Prefer a primary genre plus optional secondary/subgenre labels. Multiple annotators should have separate rows, not overwrite one another.

### 4. Arrangement / section annotations

Use `annotations/section-annotations.template.csv`. Add one row per contiguous section or transition. Record start and end in seconds (decimal values are allowed), section name, repetition/index, energy from 1–5, vocal/instrumental status, and confidence. Boundaries should refer to the exact audio version identified by `version_id`.

Suggested section vocabulary: Intro, Verse, Pre-Chorus, Chorus, Post-Chorus, Bridge, Breakdown, Build, Drop, Instrumental, Solo, Outro, Interlude, Break. Add a note if the song uses a different or ambiguous form.

## Upload workflow (phone-friendly)

1. Keep the audio file private; upload it to your private storage or run it through Reson8's normal master intake.
2. Copy the manifest template in GitHub and rename it to `manifests/<track_id>.json`.
3. Add genre-label rows and section-annotation rows to the corresponding CSV files (or create a per-track CSV when you want to preserve independent submissions).
4. Add a short listening note: what makes the genre label defensible, what changes between sections, and any uncertain boundaries.
5. Submit the track ID and the private audio through the normal audit/reference intake when you are ready for analysis. A manifest alone does not cause audio analysis or model training.

## Data quality rules

- Never infer genre from artist identity, chart position, marketing copy, or file tags alone.
- Treat DSP/provider genres as external metadata, not as ground-truth audio labels.
- Keep human-confirmed labels distinct from machine predictions.
- Keep disagreement and uncertainty; do not collapse them into a single false certainty.
- Record boundaries against the actual audio version, in seconds, and retain the source of each annotation.
- Do not describe heuristic compatibility scores as probabilities.
- This folder is a curated data collection workflow. It does **not** yet make the current heuristic a trained or validated genre classifier.

## Current audio-only inference scope

The current implementation makes cautious broad-family hypotheses from measured acoustic descriptors and can abstain. The available broad routing families are Electronic/Dance, Hip-Hop/R&B, Rock, and Acoustic/Folk. They are not the global genre taxonomy and are not a learned or culturally comprehensive classifier. The open-ended vocabulary in `taxonomy/global-genres.csv` is maintained separately. New uploads should expand the annotated evaluation set first; do not assume that adding a file automatically trains or updates the inference logic.
