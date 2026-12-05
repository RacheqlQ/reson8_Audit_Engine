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

- `src/audio/arrangement-reference-pipeline.ts` validates detector output, canonicalizes common section-label variants, reconciles timestamp intervals, records supporting detector IDs/model versions, flags disagreements and creates hash-keyed checkpoints. A repeat group is emitted only when at least two detectors explicitly agree on the same repeat-group ID for at least two section instances; equal labels alone never prove repetition.
- `scripts/arrangement-reference-batch.mjs` checks the track manifest, explicit internal-evaluation rights, and the exact audio SHA-256 before producing a RAAJ v1 machine-candidate record.
- Checkpoints are written through a temporary file followed by an atomic rename. A completed track with the same audio hash and pipeline version is skipped on the next run.
- The existing production arrangement analyzer is not replaced or silently trained from these predictions.

## Detector adapters

### All-In-One semantic section adapter

The repository now includes `scripts/arrangement-models/all_in_one_adapter.py`, which calls the documented `allin1_infer.analyze()` API and emits Reson8's detector-prediction JSON. It records the installed package version and selected Harmonix model. The upstream API exposes segment start/end/label but not calibrated per-segment confidence, so the adapter deliberately omits confidence rather than inventing it. All-In-One is trained around the Harmonix structure taxonomy; its labels are useful candidates, not a universal taxonomy for every global musical tradition.

Install in a dedicated local Python environment (not Render):

```bash
python -m pip install "all-in-one-infer @ git+https://github.com/openmirlab/all-in-one-infer.git"
python scripts/arrangement-models/all_in_one_adapter.py \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --output ./private-reference/predictions/TRACK_ID__all-in-one.json \
  --device auto
```

Use `--device cpu` when GPU memory or power stability is a concern, or `--device cuda:N` for a specific CUDA device. WAV and FLAC are accepted directly; MP3 and other non-WAV/FLAC formats require `ffmpeg` and `ffprobe` on PATH. The first run downloads model weights to the local model cache; retain that cache between batches. The model performs source separation internally, so it may be resource-intensive on a laptop. Process one track at a time and keep the computer connected to power when available. If power fails during inference, rerun that track; the hash-keyed importer checkpoint prevents completed outputs from being repeated.

### Independent MSAF boundary evidence

The repository also includes `scripts/arrangement-models/msaf_boundary_adapter.py`. It runs MSAF's Foote boundary algorithm with `labels_id=None` and exports only boundary timestamps:

```bash
python -m pip install msaf
python scripts/arrangement-models/msaf_boundary_adapter.py \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --output ./private-reference/boundaries/TRACK_ID__msaf-foote.json
```

MSAF output is boundary-only evidence. Its cluster/silence labels must not be mapped to Verse, Chorus, Bridge or other semantic labels. The MSAF artifact is intentionally separate from `predictions.json`; it is not a second semantic detector vote. Do not use MusicSectionDetection as a default commercial pipeline dependency until its model and embedding licenses are confirmed.

Keep model weights, Python environments, generated intermediate files and audio outside Git. Do not install either model in the Render service or add a paid API.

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

The All-In-One adapter writes a single-prediction document that can be passed directly to the batch importer. For multi-detector semantic experiments, combine independent prediction entries into the `predictions` array. Do not run the same model twice under different detector IDs; detector independence matters. MSAF boundary output remains a separate artifact and does not count as a semantic detector vote.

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

The TypeScript reconciliation/import/checkpoint layer and two local Python adapters are present. The adapters have not yet been executed against real audio in this workflow; model installation, model-weight acquisition, hardware/runtime suitability, dataset-license review, and measured benchmark comparison remain unverified. No accuracy claim is made. The MSAF boundary output is not yet automatically compared against All-In-One boundaries by a benchmark runner. No Render, worker, deployment, or environment changes are part of this workflow.
