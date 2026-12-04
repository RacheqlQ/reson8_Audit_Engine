# Arrangement Reference Annotation & Import Standard

**Status:** Proposed workflow specification; not yet an implemented importer  
**Applies to:** `fixtures/genre-library/`  
**Initial annotation tool:** TrackNotes (browser export)  
**Canonical interchange:** Reson8 Arrangement Annotation JSON (RAAJ) v1

## 1. Purpose

This standard turns timestamped annotations made against an actual recording into reproducible Reson8 arrangement references. It is designed to improve section-boundary and section-label evaluation without forcing every song into a Western pop form.

This document defines the collection convention and the import contract. It does **not** claim that TrackNotes has a native Reson8 export format, that a parser has been implemented, or that imported annotations automatically train or change production detection.

## 2. Non-negotiable evidence rules

1. Annotate the exact recording/version identified by the manifest and its SHA-256 hash.
2. Keep human reference annotations, secondary-source descriptions, machine predictions, and adjudicated consensus distinct.
3. Never convert a generated arrangement plan or an AI-suggested section map into ground truth.
4. Preserve disagreements and uncertain boundaries. Do not manufacture precision.
5. A reference may be used to score or evaluate a detector; it must not dictate labels for a different recording.
6. Keep commercial/private audio out of Git. Store audio in authorized private/local storage; commit only permitted metadata, annotations, hashes and provenance.
7. All new genre/taxonomy proposals remain `needs_review` until a human reviewer approves them. This arrangement workflow does not approve taxonomy entries.

## 3. Folder and file convention

Keep the existing canonical taxonomy files and current manifest/annotation templates unchanged. Add arrangement-specific records alongside them:

```text
fixtures/genre-library/
  manifests/
    <track_id>.json
  annotations/
    arrangement-references/
      <track_id>__<version_id>.raaj.json
      raw-exports/
        <track_id>__<version_id>__<tool>__<export-id>.json
      reviews/
        <track_id>__<version_id>__review.json
    section-annotations.csv
    arrangement-layers.csv
  validation/
    arrangement-reference-evaluation.json
```

- `raw-exports/` is immutable evidence of what the annotation tool exported. Do not hand-edit it after import.
- `.raaj.json` is the normalized interchange record.
- `reviews/` stores independent review and adjudication, not a replacement for original annotator submissions.
- `section-annotations.csv` remains the existing section-level compatibility output.
- `arrangement-layers.csv` stores instrument/production activity intervals. It is a proposed companion file; do not append columns to the existing CSV without a separate migration.
- Use opaque stable IDs. Avoid using artist/title as IDs.

## 4. TrackNotes annotation convention

Create one TrackNotes project per exact audio version. Use the recording from first intended audible sample to final intended tail. Do not trim or add silence merely to make timestamps line up.

### 4.1 Label groups

Use separate annotation groups/layers where the tool supports them:

| Group | Label convention | Examples |
|---|---|---|
| Song form | `SECTION:<label>` | `SECTION:Verse`, `SECTION:Hook`, `SECTION:Chorus`, `SECTION:Ostinato` |
| Transition | `TRANSITION:<kind>` | `TRANSITION:Build`, `TRANSITION:Break`, `TRANSITION:Fill`, `TRANSITION:Cut` |
| Drums/percussion | `LAYER:<role>:<state>` | `LAYER:Drums:Enter`, `LAYER:Percussion:Dropout` |
| Bass | `LAYER:<role>:<state>` | `LAYER:Bass:Enter`, `LAYER:Bass:PatternChange` |
| Harmony | `LAYER:<role>:<state>` | `LAYER:Chords:Enter`, `LAYER:Pad:Exit` |
| Melody/lead | `LAYER:<role>:<state>` | `LAYER:LeadGuitar:SoloStart`, `LAYER:LeadSynth:Exit` |
| Voice | `LAYER:<role>:<state>` | `LAYER:LeadVoice:Enter`, `LAYER:BackingVoice:Exit` |
| Texture | `TEXTURE:<kind>` | `TEXTURE:Sparse`, `TEXTURE:Dense`, `TEXTURE:CallAndResponse` |
| Uncertainty | `UNCERTAIN:<reason>` | `UNCERTAIN:MaskedBoundary`, `UNCERTAIN:AmbiguousForm` |

If TrackNotes only supports one flat label list, retain the prefixes exactly. If it supports separate tracks/layers, create the groups above. The prefixes are the portable convention; do not depend on a particular UI color or layer order.

### 4.2 Section boundary rules

- Mark each section as an interval with a start and end time in seconds.
- Use half-open intervals: `[start_seconds, end_seconds)`. A boundary shared by adjacent sections belongs to the start of the next section, not both.
- Use the earliest audible musical evidence for the start and the first sample belonging to the next section for the end.
- Keep repeated occurrences separate: `Verse 1`, `Verse 2`; `Chorus 1`, `Chorus 2`. Also set a shared `repeat_group` such as `chorus`.
- Use `Hook` when that is the culturally/structurally appropriate term; do not automatically rename it `Chorus`.
- Do not require Intro, Verse, Chorus, Bridge or Outro. Use the most defensible local term, including region- or tradition-specific names. If no stable name is defensible, use `Unclassified` and explain why.
- Instrumental passages are not automatically an Intro, Bridge or Outro. Label their structural function only when supported by the listening evidence.
- Mark a transition as a point event or short interval separate from the adjacent section intervals. Do not create a fake section just to represent a fill or transition.
- If the boundary is genuinely uncertain, mark the uncertainty and provide a plausible range or reviewer note; do not invent a precise timestamp.

### 4.3 Layer activity rules

Annotate audible arrangement roles, not assumed source stems. A mixed recording may not allow exact instrument identification; use a broader role such as `low_end`, `percussion`, `harmonic_bed`, `lead_melody`, `lead_voice`, or `backing_voice` when needed.

For each layer interval, record:
- role and optional instrument hypothesis;
- state: `enter`, `exit`, `continues`, `pattern_change`, `density_increase`, `density_decrease`, `foreground`, or `background`;
- start/end seconds;
- confidence and evidence note.

Do not claim stem-level certainty from a full-mix annotation. Use `instrument_hypothesis` and mark it provisional if the source is ambiguous.

## 5. Canonical RAAJ v1 JSON

The importer must normalize tool exports into this shape. This is the stable Reson8 contract; raw TrackNotes JSON is retained separately because the tool's native field names and export versions may change.

```json
{
  "schema": "reson8.arrangement-annotation",
  "schema_version": "1.0.0",
  "track_id": "stable-track-id",
  "version_id": "v1",
  "audio": {
    "sha256": "64-character-lowercase-hex",
    "duration_seconds": 214.38,
    "sample_rate_hz": 48000,
    "channels": 2,
    "private_audio_ref": null
  },
  "source": {
    "tool": "TrackNotes",
    "tool_version": null,
    "export_id": "source-export-id",
    "exported_at": "2026-12-04T12:00:00Z",
    "raw_export_path": "raw-exports/stable-track-id__v1__tracknotes__source-export-id.json",
    "source_uri": "https://smartdsp.pro/track-notes/",
    "annotation_method": "human_manual"
  },
  "annotators": [
    {
      "annotator_id": "reviewer-01",
      "role": "primary_annotator",
      "completed_at": "2026-12-04T12:00:00Z"
    }
  ],
  "sections": [
    {
      "annotation_id": "sec-001",
      "sequence_index": 1,
      "label": "Intro",
      "label_raw": "SECTION:Intro",
      "start_seconds": 0.0,
      "end_seconds": 12.5,
      "repeat_group": null,
      "repeat_index": null,
      "role": "opening",
      "energy_1_to_5": 2,
      "vocal_status": "instrumental",
      "confidence_0_to_1": 0.9,
      "annotator_id": "reviewer-01",
      "review_status": "needs_review",
      "notes": null
    }
  ],
  "transitions": [
    {
      "annotation_id": "tr-001",
      "kind": "build",
      "start_seconds": 11.8,
      "end_seconds": 12.5,
      "from_section_id": "sec-001",
      "to_section_id": "sec-002",
      "confidence_0_to_1": 0.8,
      "annotator_id": "reviewer-01",
      "review_status": "needs_review",
      "notes": null
    }
  ],
  "layers": [
    {
      "annotation_id": "layer-001",
      "role": "drums",
      "instrument_hypothesis": "acoustic_drum_kit",
      "state": "enter",
      "start_seconds": 12.5,
      "end_seconds": 12.5,
      "confidence_0_to_1": 0.85,
      "annotator_id": "reviewer-01",
      "review_status": "needs_review",
      "evidence_note": "Full-mix audible entrance; instrument identification is a hypothesis."
    }
  ],
  "review": {
    "status": "unreviewed",
    "independent_annotator_count": 1,
    "adjudicator_id": null,
    "known_disagreements": [],
    "notes": []
  },
  "rights": {
    "permission_status": "unknown",
    "permitted_uses": ["internal_evaluation"],
    "public_redistribution_allowed": false,
    "evidence_reference": null
  }
}
```

The example is illustrative, not an annotation of a real recording. Replace all IDs, hashes, timestamps and evidence with values from the actual project. Never copy the example's confidence values as defaults.

### 5.1 Enumerations

- `vocal_status`: `lead_vocal`, `backing_vocal`, `group_vocal`, `instrumental`, `mixed`, `unknown`.
- `role` for sections: `opening`, `verse`, `hook`, `chorus`, `pre_hook`, `post_hook`, `bridge`, `interlude`, `breakdown`, `build`, `drop`, `solo`, `instrumental`, `closing`, `unclassified`, or a documented local extension.
- `review_status`: `needs_review`, `accepted`, `rejected`, `disputed`.
- top-level review `status`: `unreviewed`, `in_review`, `adjudicated`, `rejected`.
- Confidence is an annotator's stated certainty, not a calibrated probability.

Unknown values must be `null` or `unknown`; do not guess.

## 6. CSV compatibility mapping

For each normalized section, emit one row to the existing `section-annotations.csv` columns, in this order:

`track_id,version_id,sequence_index,section_name,start_seconds,end_seconds,energy_1_to_5,vocal_status,section_role,repeat_group,confidence_0_to_1,annotator_or_source,annotation_note`

Mapping:
- `section_name` ← RAAJ `sections[].label`
- `section_role` ← RAAJ `sections[].role`
- `repeat_group` ← RAAJ `sections[].repeat_group`
- `annotator_or_source` ← `annotator_id` plus tool/source provenance where needed
- `annotation_note` ← notes, uncertainty and source annotation ID; never discard uncertainty.
- `sequence_index` is chronological order, not a guessed bar number.

Layer annotations go to a separate `arrangement-layers.csv` with columns:

`track_id,version_id,annotation_id,sequence_index,layer_role,instrument_hypothesis,state,start_seconds,end_seconds,confidence_0_to_1,annotator_id,review_status,evidence_note`

Transition annotations remain in RAAJ JSON until a dedicated transition CSV is introduced. Do not force transitions into section rows.

## 7. Importer behavior and validation contract

An eventual importer must be deterministic, idempotent and non-destructive.

### 7.1 Import sequence

1. Accept a raw TrackNotes JSON export and the matching track manifest.
2. Save the raw export unchanged under `raw-exports/`; calculate and record its SHA-256.
3. Require an explicit mapping profile for the observed TrackNotes export version. Do not guess native property names or silently accept an unknown format.
4. Normalize annotations into RAAJ v1.
5. Verify `track_id`, `version_id`, audio SHA-256 and duration against the manifest. If any mismatch exists, reject import with a specific error; do not retarget annotations to a different master.
6. Validate all timestamps, interval ordering, labels, IDs, confidence values and required provenance.
7. Emit compatibility CSV rows and an import validation report.
8. Keep every annotator submission. Never overwrite an earlier annotation set; create a new export/import revision.
9. Mark imported human annotations `needs_review` until review requirements are met.
10. Only accepted/adjudicated reference sets may enter the strict evaluation fixture set.

### 7.2 Required validation

- JSON parses and schema/version are recognized.
- IDs are non-empty and stable; annotation IDs are unique within the record.
- Audio hash is 64 lowercase hexadecimal characters and matches the manifest.
- Duration is positive and agrees with the manifest within the documented decoder tolerance.
- Every timestamp is finite and within `[0, duration_seconds]`.
- Every interval has `start_seconds < end_seconds`; point transitions may use equal start/end only if represented explicitly as point events.
- Sections are chronologically ordered. Overlaps are flagged for review, not silently clipped.
- Gaps are allowed and reported; they may represent silence, an intentionally unlabelled passage or an annotation omission.
- Adjacent repeated sections remain separate records.
- Confidence values are in `[0,1]`; energy values are integers 1–5 or null.
- Unknown labels are preserved as local extensions and flagged for review, not rewritten to the nearest common label.
- At least one annotator and source-tool provenance record exist.
- Rights status permits the intended evaluation use. Unknown or disallowed rights block audio ingestion/use, not metadata-only review.
- Duplicate import of the same raw-export hash is idempotent and must not duplicate rows.

### 7.3 Suggested error codes

`IMPORT_INVALID_JSON`, `IMPORT_UNSUPPORTED_EXPORT_VERSION`, `IMPORT_MAPPING_REQUIRED`, `IMPORT_TRACK_VERSION_MISMATCH`, `IMPORT_AUDIO_HASH_MISMATCH`, `IMPORT_DURATION_MISMATCH`, `IMPORT_TIMESTAMP_OUT_OF_RANGE`, `IMPORT_INVALID_INTERVAL`, `IMPORT_DUPLICATE_ANNOTATION_ID`, `IMPORT_RIGHTS_NOT_CLEARED`, `IMPORT_DUPLICATE_EXPORT`.

## 8. Review and ground-truth policy

- Minimum target for a high-confidence reference: two independent human annotators, with disagreements retained.
- An adjudicator resolves material differences and records the decision; never erase the original submissions.
- A single-annotator reference may be retained as provisional research data, but must not be described as consensus ground truth.
- Keep disputed/uncertain boundaries out of strict boundary scoring or score them as an explicit uncertainty range.
- Review section labels and boundaries separately. A reviewer may agree on a boundary while disagreeing on whether the section is a Hook, Chorus, Verse or another local form.
- Record reviewer instructions and the timestamp tolerance used for evaluation.

## 9. Evaluation contract

For every accepted reference set, compare Reson8 output against the human reference using:
- boundary precision, recall and F1 at ±2 s and ±5 s;
- median and 90th-percentile absolute boundary error;
- section-label agreement (exact label and broader role reported separately);
- missed, duplicated and merged section counts;
- repeated-section instance matching;
- transition detection and arrangement-layer entrance/exit timing;
- per-genre/per-tradition and per-recording-condition results;
- abstention and uncertainty handling.

Do not report only one aggregate score. Do not allow a strong score on pop references to hide failures on other forms. A report's predicted sections must remain distinguishable from reference sections and must never be overwritten by a reference map.

## 10. Offline-first collection

Because collection may be interrupted, save/export a TrackNotes project after each completed track and retain a local copy of both the project and raw export. Do not depend on a fixed upload schedule or uninterrupted power. When connectivity returns, upload metadata and permitted annotations; resume from the last exported project. Use unique export IDs so re-uploads are safely idempotent.

## 11. Implementation boundary

This standard is documentation only. Before enabling production import, implement and test:
- a versioned TrackNotes export mapping profile based on a real sample export;
- RAAJ schema validation;
- manifest/hash/duration reconciliation;
- deterministic CSV generation;
- idempotent import and duplicate detection;
- fixtures for malformed, ambiguous, repeated, overlapping and culturally nonstandard song structures;
- regression tests proving reference annotations cannot leak into production report labels.

No Render service, environment variable, worker, paid API, or deployment configuration change is part of this specification.
