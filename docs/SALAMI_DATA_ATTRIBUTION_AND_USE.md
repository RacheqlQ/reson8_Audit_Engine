# SALAMI annotation data: attribution and use

## Source and licence
The adapter targets parsed annotation files from SALAMI v2. For benchmark preparation, prefer the hierarchy-corrections version maintained at https://github.com/bmcfee/salami-data-public/tree/hierarchy-corrections; the `mirdata` loader identifies this corrected annotation set as its default. The importer accepts the extracted dataset directory and does not download or select a branch itself. SALAMI annotations are dedicated to the public domain under CC0 1.0. The project nevertheless requests citation of the paper describing its creation.

The annotation licence does not grant rights to the underlying recordings. SALAMI recordings originate from multiple sources; Reson8 must not assume a recording is redistributable or commercially reusable merely because its annotation is CC0.

## Requested citation
Jordan B. L. Smith, J. Ashley Burgoyne, Ichiro Fujinaga, David De Roure, and J. Stephen Downie. 2011. "Design and creation of a large-scale database of structural annotations." Proceedings of the International Society for Music Information Retrieval Conference (ISMIR), Miami, 555–560.

## Data handling
- Preserve SALAMI song ID, metadata, genre, annotator IDs and source paths.
- Preserve annotators separately; do not manufacture a consensus from disagreements.
- Preserve functions, uppercase (coarse structure) and lowercase (fine phrase) levels separately.
- Do not relabel uppercase/lowercase symbols as Verse or Chorus. Functional labels are the semantic source.
- Preserve `no_function` and `Silence` as source annotations, but exclude them from semantic section-role scoring; they are not Verse/Chorus/etc.
- Keep source labels and timestamps. Any role mapping must be a separate derived field.
- Exclude `Silence`, `no_function`, and terminal `End` markers from semantic function scoring. The importer retains `Silence` and `no_function` for provenance; it omits terminal `End` intervals.
- Import alone never makes a reference benchmark-eligible. Require lawful internal-evaluation audio rights, matching audio SHA-256 and explicit human-reference approval.
- Do not bundle SALAMI audio, third-party recordings or derived audio features without separate rights clearance.

## References
- Dataset: https://github.com/DDMAL/salami-data-public
- CC0 and citation request: https://ddmal.ca/research/salami/annotation/
- Metadata definitions: https://github.com/DDMAL/salami-data-public/blob/master/readme_metadata.md
