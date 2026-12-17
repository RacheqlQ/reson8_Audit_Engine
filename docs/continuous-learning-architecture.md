# Reson8 Continuous Learning Architecture

## Status

Design foundation only. This document does not change audit behaviour, database schemas, production configuration, or deployment.

## Objective

Make Reson8 improve through evidence-backed retrospective validation. The system must learn from independently validated corrections and outcomes, not treat its own generated reports as ground truth.

## Core lifecycle

1. **Capture** — record a versioned snapshot of each eligible inference: subject/job reference, inference type, value, evidence references, confidence, provenance, algorithm/model version, and creation time.
2. **Revalidate** — rerun deterministic checks or compare against newly available independent evidence. Revalidation must be reproducible and must not mutate the original audit.
3. **Resolve** — classify each result as supported, contradicted, inconclusive, or superseded. Preserve the evidence and rationale for the classification.
4. **Evaluate** — measure error rates, calibration, coverage, and regressions by inference type and relevant recording conditions.
5. **Experiment** — test a proposed rule/model change against a fixed historical evaluation set and a holdout set.
6. **Promote** — make a candidate eligible for production only after acceptance gates pass and an explicit release decision is recorded.

## Trust and evidence rules

- A prior Reson8 inference is never independent validation of itself.
- LLM output, generated report prose, and derived labels cannot serve as ground truth without independent corroboration.
- Human corrections must retain reviewer provenance and the corrected scope.
- External records must retain source, retrieval time, and applicable usage/retention constraints.
- Missing evidence produces an inconclusive result, not a negative label.
- Do not infer streams, audience size, revenue, playlist placement, or campaign outcomes from audio.
- Distinguish prediction accuracy from commercial outcomes; do not attribute outcomes to a recommendation without causal evidence.
- Historical reports remain immutable. A later revalidation creates a new versioned assessment linked to the original.

## Learning boundaries

Learning is component-specific, not a single self-modifying model:

- Audio measurements and detection: deterministic regression checks and, where suitable labelled data exists, supervised evaluation/calibration.
- Genre and arrangement: labelled evaluation sets, class-specific metrics, and abstention monitoring.
- A&R and strategy: expert review and structured recommendation usefulness feedback; do not train from unverified LLM agreement.
- Confidence: calibration against resolved independent labels, reported with sample size and uncertainty.
- Listening-review feedback: only explicitly opted-in reviews that have successfully regenerated both Sample and Full reports enter the calibration stream. The newest eligible revision per audit is used once, and category outcomes are reduced to one conservative vote per audit so repeated markers on one song cannot inflate the independent sample.
- The listening calibration covers all workstation categories (vocal, key, tempo, section, transition, mix, instrumentation, rhythm, dynamics, stereo, and other). Corrections and rejections lower category-level agreement. A corrected label is surfaced as a recurring pattern only after it appears across at least five distinct audits; it remains a hypothesis to verify against the current audio, never an automatic label transfer. Sparse feedback remains advisory and cannot change measured audio values.

No online weight updates or automatic prompt/rule changes are permitted in the first release.

## Initial implementation phases

### Phase 1 — Inference contract and offline evaluator

- Define a typed, versioned inference record and validation outcome contract.
- Add pure functions for comparing an inference with an independent outcome.
- Add metrics for accuracy, precision/recall where labels permit, calibration, coverage, and abstention.
- Build fixtures that prove self-generated outputs cannot be counted as independent labels.
- Keep the evaluator offline and opt-in; do not alter the live audit path.
- Gate feedback on a distinct post-regeneration event so a review whose Sample or Full PDF failed to render/upload is never used by a later audit.

### Phase 2 — Persistence adapter

- Inspect existing storage structures and retention/security policy before selecting a persistence mechanism.
- Prefer existing supported storage if it can preserve provenance, immutability, access controls, and retention requirements.
- If it cannot, propose a narrowly scoped migration separately for approval. Do not silently add tables or change existing schemas.

### Phase 3 — Retrospective validation jobs

- Run bounded, idempotent revalidation batches.
- Record evaluator version and evidence snapshot.
- Make no production decisions from incomplete or failed batches.

### Phase 4 — Candidate experiments and promotion

- Compare candidate changes against fixed baseline and holdout datasets.
- Require no critical regressions, adequate sample size, and documented approval.
- Keep rollback and version lineage.

## Non-goals for the first release

- No autonomous production self-modification.
- No retraining on synthetic labels generated by Reson8 itself.
- No changes to existing audit conclusions or PDFs.
- No new paid services, external workers, dependencies, or workflow changes.
- No database migration until current schema suitability is assessed and migration scope is explicitly approved.

## Required acceptance properties

1. Replaying the same inference and evidence snapshot yields the same deterministic evaluation result.
2. Missing or conflicting evidence is classified as inconclusive or disputed, never silently resolved.
3. Every outcome is traceable to its source and evaluator version.
4. A generated report cannot validate the inference that generated it.
5. Historical records are append-only; corrections create linked superseding records.
6. Evaluation reports sample size, coverage, uncertainty, and per-category performance.
7. Candidate changes cannot affect live audits before explicit promotion.
