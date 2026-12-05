# Automated arrangement reference generation

**Status:** Local, offline-first candidate-generation pipeline. Model predictions remain provisional until independently reviewed.

## Why this route

Reson8 already has a ten-record text-only arrangement prior corpus and an in-process energy/novelty/recurrence analyzer. This workflow adds an efficient way to turn outputs from independent local section detectors into a consistent, resumable candidate corpus without requiring the owner to hand-mark every song.

It deliberately separates three jobs:

1. **Inference:** local detector adapters analyse an authorised audio file and emit timestamped section predictions.
2. **Reconciliation:** Reson8 compares detector boundaries and labels, groups repeated section instances, and marks disagreement.
3. **Reference governance:** machine output stays `needs_review`; only separately reviewed/adjudicated records may enter strict evaluation.

Detector agreement is not human ground truth. Generated arrangement plans, provider metadata, artist identity and chart popularity are not acceptable substitutes for audio evidence.

## Current implementation

- `src/audio/arrangement-reference-pipeline.ts` validates detector output, canonicalizes common section-label variants, reconciles timestamp intervals, records supporting detector IDs/model versions, groups repeated labels, flags disagreements and creates hash-keyed checkpoints.
- `scripts/arrangement-reference-batch.mjs` checks the track manifest, explicit internal-evaluation rights, and the exact audio SHA-256 before producing a RAAJ v1 machine-candidate record.
- Checkpoints are written through a temporary file followed by an atomic rename. A completed track with the same audio hash and pipeline version is skipped on the next run.
- The existing production arrangement analyzer is not replaced or silently trained from these predictions.

## Detector adapters

Use two independently implemented local models where practical:

- Primary candidate: All-In-One music structure analysis.
- Independent comparison: MusicSectionDetection.

Run both against the exact same audio version. Keep model weights, Python environments, generated intermediate files and audio outside Git. Do not install either model in the Render service or add a paid API.

Each adapter must write JSON with this contract:

```json
{
  "detectorId": "all-in-one",
  "modelVersion": "exact-local-model-version-or-commit",
  "sections": [
    {
      "startSeconds": 0,
      "endSeconds": 14.2,
      "label": "intro",
      "confidence": 0.81,
      "repetitionGroup": null
    },
    {
      "startSeconds": 14.2,
      "endSeconds": 43.8,
      "label": "verse",
      "confidence": 0.76,
      "repetitionGroup": null
    }
  ]
}
```

A detector adapter must document how its native labels and timestamps are mapped into this contract. If a model does not expose calibrated confidence, omit `confidence`; Reson8 uses a neutral provisional value and does not call it a probability. Unknown native labels must be preserved in adapter logs and mapped to `Section` for review, not guessed into Verse or Chorus.

Combine both detector documents into an array in `predictions.json`. Do not run the same model twice under different detector IDs; detector independence matters.

## One-track command

After both local adapters have produced `predictions.json`, run:

```bash
npm run arrangement:reference:import -- \
  --manifest ./private-reference/manifests/TRACK_ID.json \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --predictions ./private-reference/predictions/TRACK_ID.json \
  --output ./private-reference/generated/TRACK_ID__v1.raaj.json \
  --checkpoint ./private-reference/checkpoints/TRACK_ID.json
```

The manifest must contain:
- `track_id` and `version_id`;
- `audio.sha256` and `audio.duration_seconds`;
- `rights.permission_status` set to an explicit authorised value (`authorized`, `permission_granted`, `licensed`, `owned` or `public_domain`);
- `rights.permitted_uses` containing `internal_evaluation`.

If the hash differs, the command stops. If rights are unknown or internal evaluation is not explicitly permitted, it stops. It does not upload or commit the audio.

## Batch and interruption policy

WorkBuddy should process one track at a time and persist each track's raw detector outputs, normalized RAAJ and checkpoint before moving to the next track. If power or connectivity is interrupted, restart the same command: completed tracks with matching hash and pipeline version are skipped. A changed audio hash or pipeline version forces reprocessing.

Do not set a fixed daily schedule. Run whenever power is available. Prefer lossless WAV/FLAC inputs where supported by the detector; all timestamps must be measured against the exact manifest audio version. Do not mix different edits/remasters under one `version_id`.

## Review and evaluation gates

- `CONSENSUS_CANDIDATE`: two or more independent detectors support every emitted semantic segment. This is still machine-provisional.
- `SINGLE_MODEL_PROVISIONAL`: only one detector supports a segment, or evidence is incomplete.
- `DISAGREEMENT_REVIEW`: detectors disagree on a segment label. Keep the conflict visible.
- Unknown labels and unsupported sections remain `Section` / `needs_review`.
- Instrument entrances/exits are not inferred from section labels. They require a separate layer-activity model or explicit review; never fabricate instrument identities.
- Keep the machine RAAJ records outside the strict human-reference evaluation set. They can be used for exploratory analysis and to prioritize later review.
- Evaluate against human-annotated datasets (for example, SALAMI where its license and permitted use allow it) using boundary precision/recall/F1 at ±2s and ±5s, median/p90 boundary error, section-label agreement, repeat matching, and genre/tradition slices.
- Promote a record into strict reference fixtures only after its provenance, rights, and human review state satisfy the annotation standard.

## Current limitations

The TypeScript reconciliation/import/checkpoint layer is implemented. The model-specific Python adapters, pinned model-weight acquisition, dataset-license review, and measured benchmark comparison are not yet wired into this repository. Do not claim automatic model inference or benchmark accuracy until those steps have been executed and recorded. No Render, worker, deployment, or environment changes are part of this workflow.
