# Simulated Listening Environment

**Status:** machine-provisional candidate generation; not human listening and not ground truth.

## Purpose

The owner cannot always listen to every recording. This environment automates the
collection workflow by replacing the *listening bottleneck* with deterministic local
PCM analysis and explicit coordination. It does not replace human approval.

## Non-negotiable disclosure

- No human listening is performed by this environment.
- No output may be labelled `human_approved`, `human_manual`, `ground_truth` or
  consensus ground truth.
- Simulated multi-listener agreement is still a machine candidate.
- `SINGLE_MODEL_PROVISIONAL` / simulated multi-listener provisional status remains
  until a real human-approved reference exists.
- Accuracy metrics are blocked unless a human-approved, rights-cleared, hash-matched
  reference corpus is supplied.

## Components

### `scripts/arrangement-models/simulated_listening_panel.py`

Runs three independent local descriptor strategies over 16-bit PCM WAV:

1. `sim-listener-energy` — RMS-level novelty.
2. `sim-listener-texture` — zero-crossing and crest-factor novelty.
3. `sim-listener-band-balance` — low/high band-energy balance novelty.

Outputs a versioned prediction document with audio SHA-256, duration, native labels,
`label: "Section"` for every unknown section, heuristic salience explicitly marked
`heuristic_salience_not_probability`, no semantic Verse/Chorus inference, and a
checkpoint keyed by audio hash and panel version.

### `scripts/arrangement-models/simulated_listening_coordinator.py`

Clusters candidate boundaries within a 2-second tolerance, records which simulated
listeners support each interval, keeps every native label, and optionally records
MSAF/Foote boundary proximity. MSAF output remains boundary-only evidence and is never
a semantic vote. The review packet sets `consensusClaim: false` and
`humanReviewRequired: true`.

### `src/audio/arrangement-reference-benchmark.ts`

Computes boundary precision/recall/F1 at ±2 s and ±5 s, boundary error, label agreement
and repeated-section match only when the supplied reference corpus is explicitly
`human_approved`, attributed, rights-cleared for internal evaluation and hash-matched.
Machine-only references are rejected before any metric is calculated.

## Commands

After installing dependencies (`npm ci`):

```bash
python scripts/arrangement-models/simulated_listening_panel.py \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --output ./private-reference/predictions/TRACK_ID__simulated.json \
  --checkpoint ./private-reference/checkpoints/TRACK_ID__simulated.json

python scripts/arrangement-models/simulated_listening_coordinator.py \
  --predictions ./private-reference/predictions/TRACK_ID__simulated.json \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --msaf-boundaries ./private-reference/boundaries/TRACK_ID__msaf-foote.json \
  --output ./private-reference/reviews/TRACK_ID__simulated-review.json

node scripts/arrangement-reference-batch.mjs \
  --manifest ./private-reference/manifests/TRACK_ID.json \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --predictions ./private-reference/predictions/TRACK_ID__simulated.json \
  --output ./private-reference/generated/TRACK_ID__simulated.raaj.json \
  --checkpoint ./private-reference/checkpoints/TRACK_ID__import.json
```

On Windows, prefer direct `node scripts/...mjs` invocation: passing paths with spaces
through `npm run ... --` can be mangled by the shell.

Benchmarking requires a human-approved corpus:

```bash
npm run arrangement:reference:benchmark -- \
  --predictions ./private-reference/predictions/TRACK_ID__simulated.json \
  --references ./private-reference/references/TRACK_ID__human-approved.json \
  --output ./private-reference/benchmarks/TRACK_ID.json
```

## Library state

Simulated listener outputs belong in `04_ANNOTATION/proposed/` or equivalent
machine-provisional storage. They must never be copied to `04_ANNOTATION/human_approved/`
or `05_VALIDATED/` without a named human reviewer.
