# TrackNotes First Reference Collection Runbook

**Purpose:** Collect the first real, human-annotated arrangement reference for Reson8.  
**Tool:** [TrackNotes](https://smartdsp.pro/track-notes/)  
**Related standard:** [ARRANGEMENT_REFERENCE_ANNOTATION_STANDARD.md](./ARRANGEMENT_REFERENCE_ANNOTATION_STANDARD.md)

This is a collection runbook, not a claim that the TrackNotes native export has already been integrated. Keep the raw export intact and provide one real export sample before implementing a native adapter.

## 1. Prepare one reference recording

Choose one track whose exact audio file/version is available to the annotator and whose use for internal annotation/evaluation is authorized.

Before opening TrackNotes, record:
- stable Reson8 track ID (opaque; do not use title/artist as the ID);
- version ID (for example `v1`);
- exact filename and format;
- duration in seconds;
- sample rate and channel count, if known;
- SHA-256 of the exact audio file;
- permission status and allowed internal uses;
- genre/tradition labels with status `needs_review` unless already human-approved.

Do not upload private, unreleased or commercially restricted audio to any third-party service unless its terms and the rights holder permit that use. If the tool's processing/storage behavior is unclear, use only a recording cleared for that service or choose an offline annotation tool.

## 2. Annotate the actual recording

Open TrackNotes and load the exact recording version. Do not use a generated arrangement plan as evidence.

Create annotations using the portable prefixes in the standard:
- `SECTION:<local section name>`
- `TRANSITION:<kind>`
- `LAYER:<audible role>:<state>`
- `TEXTURE:<kind>`
- `UNCERTAIN:<reason>`

Prioritize accurate section boundaries first. Then annotate repeated instances and arrangement-layer entrances/exits. Use the musical terminology that best describes the recording; do not force Verse/Chorus labels where they do not fit.

For every section:
- set start and end timestamps in seconds;
- distinguish repeated occurrences (e.g. Chorus 1 and Chorus 2);
- record energy only when it can be judged consistently;
- record vocal status only when audible;
- add a note when the label or boundary is uncertain.

For layer activity, annotate audible roles rather than claiming isolated stems. If unsure whether a sound is a guitar, synth or processed vocal, describe its role and mark the instrument identity as a hypothesis.

## 3. Save and export

After finishing the track:
1. Save the editable TrackNotes project if the tool offers a project-save option.
2. Export the annotations in the most complete machine-readable format available (prefer JSON).
3. Keep the original export unchanged.
4. Name the local files using the stable IDs, for example:
   - `<track_id>__<version_id>__tracknotes-project.<tool-extension>`
   - `<track_id>__<version_id>__tracknotes-export.json`
5. Keep the audio file separate in authorized local/private storage.

If the tool offers multiple export formats, retain the JSON and optionally a CSV copy. Do not manually reshape the export before sending it for adapter mapping.

## 4. Upload the sample for integration

Provide Reson8 maintainers with:
- the unmodified TrackNotes JSON export;
- the track manifest metadata (no private audio URL, access token or storage key);
- the audio SHA-256 and duration;
- a short note identifying any uncertain section labels or boundaries.

Do not upload the audio binary to GitHub. If the export contains private audio URLs, signed links, personal data or tokens, redact those values in a copy and retain the original privately. Clearly mark that the submitted file is a redacted copy.

The sample will be inspected to discover the actual export shape and version. Only then should a version-specific TrackNotes-to-RAAJ adapter be written.

## 5. Acceptance checklist for the first reference

- [ ] Exact audio version identified by SHA-256.
- [ ] Rights/permission status recorded.
- [ ] Every audible section is represented or an intentional gap is explained.
- [ ] Repeated sections are separate instances.
- [ ] Nonstandard/local section names are preserved.
- [ ] Transitions are not mislabeled as full sections.
- [ ] Instrument entrances/exits are described as audible roles, not assumed stems.
- [ ] Uncertain labels and boundaries are explicitly marked.
- [ ] Editable project and raw JSON export are saved locally.
- [ ] Raw export is unchanged and available for adapter development.

## 6. What happens after the sample arrives

The implementation sequence is:
1. inspect the real export and record its format/version;
2. add a version-specific parser with explicit field mappings;
3. validate timestamps and annotation IDs;
4. reconcile track/version identity, duration and audio hash with the manifest;
5. normalize to RAAJ v1 and generate the existing section CSV compatibility rows;
6. add fixtures for valid and malformed exports and test idempotency;
7. prove imported references remain isolated from production prediction/report labels;
8. run focused tests, TypeScript build and full repository suite before considering merge.

No production report behavior, Render configuration, environment variables, workers or paid services are changed by the collection process.
