# SALAMI annotation data: attribution and use

## Source and licence
The adapter targets parsed annotation files from SALAMI v2. For benchmark preparation, prefer the hierarchy-corrections version maintained at https://github.com/bmcfee/salami-data-public/tree/hierarchy-corrections; the `mirdata` loader identifies this corrected annotation set as its default. The importer accepts the extracted dataset directory and does not download or select a branch itself. SALAMI annotations are dedicated to the public domain under CC0 1.0. The project nevertheless requests citation of the paper describing its creation.

The annotation licence does not grant rights to the underlying recordings. SALAMI recordings originate from multiple sources; Reson8 must not assume a recording is redistributable or commercially reusable merely because its annotation is CC0.

## Reson8 internal-library integration contract

The importer writes normalized JSONL by default to `fixtures/genre-library/annotations/salami-v2/import.jsonl`. This is the internal arrangement-knowledge library's SALAMI source area; the output contains annotation metadata and timestamp layers, not audio.

The three downstream responsibilities are intentionally separate:

1. **Library / evidence store:** preserve source song ID, annotator identity, raw function/coarse/fine layers, licence and attribution, and eligibility status. Do not collapse annotator disagreements into a synthetic consensus.
2. **Detection layer:** SALAMI may be used to build offline evaluation cohorts, measure boundary/role performance, and calibrate conservative heuristics after lawful audio matching and approval. The production detector must not copy a SALAMI role onto a different recording. Existing curated reference-arrangement priors remain a distinct source; detector output exposes the SALAMI policy as `VALIDATION_ONLY` and marks it as not applied to section roles.
3. **Report layer:** when detector provenance is present, the report explains that SALAMI human annotations inform structural validation/calibration, not the section labels assigned to the uploaded master. Reported boundaries and labels remain derived from that master’s measured signal evidence and remain provisional.

An imported record remains `benchmarkEligible: false` until its exact recording has lawful internal-evaluation rights, a matching SHA-256, and explicit human-reference approval. The presence of an annotation file alone must never activate it as a detector prior or benchmark truth.

## Requested citation
Jordan B. L. Smith, J. Ashley Burgoyne, Ichiro Fujinaga, David De Roure, and J. Stephen Downie. 2011. "Design and creation of a large-scale database of structural annotations." Proceedings of the International Society for Music Information Retrieval Conference (ISMIR), Miami, 555–560.

## Data handling
- Preserve SALAMI song ID, metadata, genre, annotator IDs and source paths.
- Preserve annotators separately; do not manufacture a consensus from disagreements.
- Preserve functions, uppercase (coarse structure) and lowercase (fine phrase) levels separately.
- Do not relabel uppercase/lowercase symbols as Verse or Chorus. Functional labels are the semantic source.
- Preserve `no_function` and `Silence` as source annotations, but exclude them from semantic section-role scoring; they are not Verse/Chorus/etc. The importer retains both for provenance and omits terminal `End` intervals.
- Keep source labels and timestamps. Any role mapping must be a separate derived field.
- Import alone never makes a reference benchmark-eligible. Require lawful internal-evaluation audio rights, matching audio SHA-256 and explicit human-reference approval.
- Do not bundle SALAMI audio, third-party recordings or derived audio features without separate rights clearance.

## References
- Dataset: https://github.com/DDMAL/salami-data-public
- CC0 and citation request: https://ddmal.ca/research/salami/annotation/
- Metadata definitions: https://github.com/DDMAL/salami-data-public/blob/master/readme_metadata.md
