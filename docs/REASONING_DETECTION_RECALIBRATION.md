# Reasoning and detection recalibration contract

## Purpose

Every A&R assessment must follow one ordered evidence path:

1. Detect.
2. Reconcile.
3. Interpret.
4. Decide.
5. Report.

The model prompt applies this contract to every assessment group. The prompt version is part of assessment provenance and cache identity so previously generated groups are not silently reused under the new reasoning policy.

## Detection boundary

The in-process TypeScript DSP/MIR pipeline remains the authority for measured audio observations. It supplies measurements, candidate values, analysis windows, methods, confidence diagnostics, provenance and abstention reasons. The language model must not reconstruct or override these measurements.

- Tempo and key remain governed by their deterministic resolver and existing evidence gates.
- Arrangement boundaries and musical roles remain separate claims. Boundaries may be retained when supported even if role classification abstains. Unverified roles remain neutral or provisional.
- Mixed-master vocal-band, F0, formant, modulation and periodicity features remain signal proxies. They do not establish human vocal presence, singer identity, lyrics, language, singing/rap, lead/backing or delivery quality.
- Detector confidence is a diagnostic score, not a calibrated probability or accuracy estimate.
- Curated arrangement references and public structure corpora remain validation resources only. They must not transfer labels or boundaries into a different recording.

## Reconciliation boundary

The assessment model must compare claims field by field and preserve the evidence class and source:

- uploaded-master measurement;
- named provider recognition;
- independent source reconciliation;
- user-supplied information;
- human review;
- editorial inference;
- general industry practice.

Recording identity and release identity are separate. A matched artist/title does not prove the uploaded master, edition, release date or rights status. Conflicts remain visible. Missing evidence is unknown, not a negative finding.

Human review overrides only the explicitly corrected finding and its dependent conclusions. Preserve the machine observation, correction, reviewer provenance and report-version lineage.

## Interpretation and decision boundary

A creative or commercial interpretation must identify supporting evidence, counter-evidence, uncertainty and its specific implication. Audio measurements do not establish audience demand, territory fit, marketability or campaign outcomes. Industry practice is context, not artist-specific evidence.

Recommendations should identify the finding, evidence, rationale, priority, expected benefit, dependency and decision gate using existing report fields. Confidence and priority are separate dimensions.

## Report acceptance

All report sections consume the same reconciled assessment. Identity, lifecycle, creative conclusions, SWOT, comparables, commercial recommendations and execution actions must agree. The Full report remains exactly 11 pages and the Sample report exactly 6 pages.

A report must not pass solely because a PDF was rendered. Analytical evidence, reconciliation, report consistency, persistence and PDF presentation remain separate acceptance gates.

## Detector recalibration policy

Do not change numeric detector thresholds merely to improve one report or one artist fixture. First evaluate against rights-cleared recordings with independent human annotations, multiple musical structures and per-genre/per-condition reporting. Include instrumental false positives, vocal false negatives, boundary precision/recall at documented tolerances, role-label agreement and abstention quality. Do not claim production accuracy until the relevant reference coverage and independent review are sufficient.

The existing deterministic DSP/MIR pipeline, embedded worker, persistence model, provider integrations and report page allocations are preserved. This contract does not fine-tune provider model weights or perform online detector training.
