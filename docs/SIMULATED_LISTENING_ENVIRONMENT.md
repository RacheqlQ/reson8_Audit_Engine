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
- Semantic section labels are **hypotheses** with per-label confidence. They are not
  verified against any human annotation and must not be described as the "true"
  arrangement.

## What this environment can and cannot claim

| Question | Answer |
|---|---|
| Are sections labelled with conventional names? | Yes, when structural fit supports it: `intro`, `verse`, `pre_chorus`, `chorus`, `bridge`, `instrumental`, `breakdown`, `interlude`, `outro`. |
| Are those labels verified? | No. They are rule-based hypotheses with confidence bands and rationales. |
| Is there a confidence number? | Yes: a boundary-salience percentile (0.30–0.85) and, per segment, evidence concurrence (fraction of independent sources agreeing on the boundary position). Neither is a probability of correctness. |
| Is there semantic consensus? | No. `semanticConsensusClaim: false` always. |
| Are there accuracy metrics? | No. Agreement between detectors is reported instead, explicitly labelled as agreement. |
| Are pop labels forced onto non-pop traditions? | No. When structural fit is low the labeler emits neutral labels (`opening` / `passage` / `closing`) and records a refusal reason. `--force-pop` exists but marks every label `forced: true` and `very_low` confidence. |

## Components

### `scripts/arrangement-models/simulated_listening_panel.py`

Runs three independent local descriptor strategies over 16-bit PCM WAV:

1. `sim-listener-energy` — RMS-level novelty.
2. `sim-listener-texture` — zero-crossing and crest-factor novelty.
3. `sim-listener-band-balance` — low/high band-energy balance novelty.

Each boundary carries a `confidence` equal to its **salience percentile within the
track** (`boundary_salience_percentile_not_probability`), so the value varies per
boundary instead of being a constant. Unknown sections keep `label: "Section"`; this
module never invents a semantic label.

### `scripts/arrangement-models/structural_analysis.py`

An independent structural detector (method family: self-similarity + checkerboard
novelty), standard library only:

- 4-band energy split via cascaded one-pole filters (no FFT dependency),
- self-similarity matrix over standardised frame features,
- novelty at three kernel widths (1 s, 2 s, 4 s) for boundary **stability**,
- greedy repetition clustering, then positional roles: `opening`, `closing`,
  `repeated_core`, `recurring`, `transitional`, `unique_passage`.

Boundary spacing is **section scale**, not phrase scale: the minimum gap is
`max(8 s, min(20 s, duration/16))`. A fixed 4 s floor produced 3–4 s "sections"
and labels such as 15 choruses in a three-minute piece. Adjacent segments that
clustering assigns to the same group are merged, because a boundary inside one
block of material is a phrase boundary, not a section boundary; this is what
turned a gusle recording into `opening – A – B – A – closing` instead of
`chorus – chorus – chorus`. `modelVersion` is `structural-ssm-v2`.

`--self-test` asserts that a synthetic A-B-A-C signal recovers boundaries at 8/16/24 s
and pairs the two A sections into one repetition group.

### `scripts/arrangement-models/form_labeler.py`

Maps structural evidence to conventional section labels using documented rules:

- `intro` / `outro`: positional, non-recurring, bounded share of duration.
- `chorus`: most salient recurring group (energy percentile + recurrence).
- `verse`: other recurring groups below the chorus salience.
- `pre_chorus`: short segment immediately preceding a chorus.
- `bridge`: non-recurring segment in the latter half.
- `instrumental`: repeat of a known group with clearly reduced mid-band energy.
- `breakdown`: sharp energy drop versus the preceding segment.
- `interlude`: remaining segments.

`intro` / `outro` also accept a **bookend group**: material heard only at the two
ends of the track is framing material even when it recurs, so an outro that
restates the intro is still labelled `outro`.

A **form-fit gate** decides whether pop vocabulary applies at all. It requires
recurring material to cover ≥ 50 % of the track, a dominant group ≥ 20 %, a
non-trivial proportion of recurring groups, **and** section-scale segments
(median ≥ 8 s, segment count ≤ duration/8). Otherwise the labeler refuses pop
labels and emits neutral labels, recording `refusalReason`. Neutral labels are
`opening` / `closing` plus `section_a`..`section_z`, assigned by first appearance
of the repetition group: A/B/C naming states which passages are the same
material without asserting a culture-specific function. `--self-test` covers a
pop fixture (expects intro/verse/chorus/verse/chorus/bridge/chorus/outro) and a
through-composed fixture (expects neutral labels, and `--force-pop` marked
`very_low`). `labelerVersion` is `form-labeler-v2`.

### `scripts/arrangement-models/simulated_listening_coordinator.py`

Combines up to five independent sources: three panel listeners, the structural
detector, and MSAF/Foote boundaries. Per segment it reports:

- `structuralRole`, `repetitionGroup`, `repetitionCount`, `boundaryStability`,
- `proposedSemanticLabel`, `labelConfidence`, `labelRationale`, `alternativeLabels`,
- `evidenceConcurrence` = fraction of sources placing a boundary within ±2 s,
  with `supportingSources` listed.

The union of all source boundaries is reduced to a section-scale grid before
segments are built: interior boundaries are accepted by support count subject to
the same `max(8 s, min(20 s, duration/16))` spacing, so phrase peaks from one
listener cannot inflate a three-minute piece into 54 "sections". The
`sectionGrid` block records the raw and kept boundary counts and the spacing
used. The packet sets `consensusClaim: false`, `semanticConsensusClaim: false`,
`humanGroundTruthClaim: false`, `humanReviewRequired: true`, and carries a
`formHypothesis` block including `popLabelsApplied` and `refusalReason`.
Review segments can subdivide one form section where other listeners heard a
boundary; the label is repeated in that case.

### `src/audio/structural-agreement.ts`

Compares two detectors' boundary placement at ±1/2/3/5 s and reports
precision/recall/F1 plus matched-boundary error (mean/median/p90). The shared 0 s and
end boundaries are excluded so trivial matches cannot inflate the score. The report's
`interpretation` field states that this is **agreement, not accuracy**.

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

python scripts/arrangement-models/structural_analysis.py \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --output ./private-reference/structural/TRACK_ID__structural.json

python scripts/arrangement-models/form_labeler.py \
  --structural ./private-reference/structural/TRACK_ID__structural.json \
  --output ./private-reference/forms/TRACK_ID__form.json
  # add --force-pop only if you accept forced, very_low-confidence labels

python scripts/arrangement-models/simulated_listening_coordinator.py \
  --predictions ./private-reference/predictions/TRACK_ID__simulated.json \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --structural ./private-reference/structural/TRACK_ID__structural.json \
  --form ./private-reference/forms/TRACK_ID__form.json \
  --msaf-boundaries ./private-reference/boundaries/TRACK_ID__msaf-foote.json \
  --output ./private-reference/reviews/TRACK_ID__simulated-review.json

node scripts/arrangement-reference-batch.mjs \
  --manifest ./private-reference/manifests/TRACK_ID.json \
  --audio ./private-reference/audio/TRACK_ID.wav \
  --predictions ./private-reference/predictions/TRACK_ID__simulated.json \
  --output ./private-reference/generated/TRACK_ID__simulated.raaj.json \
  --checkpoint ./private-reference/checkpoints/TRACK_ID__import.json
```

Self-checks (no audio needed):

```bash
python scripts/arrangement-models/structural_analysis.py --self-test
python scripts/arrangement-models/form_labeler.py --self-test
```

Detector agreement (not accuracy):

```bash
npm run arrangement:reference:agreement -- \
  --reference ./private-reference/boundaries/TRACK_ID__msaf-foote.json \
  --candidate ./private-reference/structural/TRACK_ID__structural.json \
  --output ./private-reference/agreement/TRACK_ID.json
```

On Windows, prefer direct `node scripts/...mjs` invocation: passing paths with spaces
through `npm run ... --` can be mangled by the shell.

Whole-library run and corpus index (local library paths are positional arguments):

```bash
bash scripts/arrangement-models/library_listening_cycle.sh \
  ../Reson8-Reference-Library . [TRACK_ID ...]

python scripts/arrangement-models/library_cycle_summary.py \
  --predictions-dir ../Reson8-Reference-Library/03_ANALYSIS/genre_predictions/simulated \
  --json-output ../Reson8-Reference-Library/03_ANALYSIS/genre_predictions/simulated/LIBRARY_CYCLE_SUMMARY.json \
  --markdown-output ../Reson8-Reference-Library/07_REPORTS/maintenance/2026-12-07_library_cycle_table.md
```

The batch script runs all seven recordings through structural analysis, form
labelling, the three-listener panel, MSAF boundaries and the coordinator. A
failure on one track is logged and does not stop the others. MSAF runs from the
private local venv; no weights, audio or credentials are committed.

Non-circular validation on synthetic signals (construction spec is the ground
truth; **not** human accuracy and not a substitute for the human benchmark):

```bash
python scripts/arrangement-models/synthetic_fixture_generator.py \
  --spec pop --output-dir ./private-reference/synthetic

python scripts/arrangement-models/validate_synthetic_ground_truth.py \
  --ground-truth ./private-reference/synthetic/synthetic-pop__ground-truth.json \
  --predictions ./private-reference/synthetic/synthetic-pop__simulated-review.json \
  --output ./private-reference/synthetic/synthetic-pop__validation.json
```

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
