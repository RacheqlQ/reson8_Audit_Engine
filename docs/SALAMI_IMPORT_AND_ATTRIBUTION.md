# SALAMI annotation import and attribution

## Purpose and boundaries

Reson8 can import the public SALAMI annotation files as a **research/reference corpus**. The importer preserves the timestamped event stream, raw event payloads, uppercase and lowercase hierarchy codes, recognized functional labels, and independent annotator submissions.

This is not a production detector, model-training pipeline, or approved benchmark corpus. Imported records remain \`unreviewed\`; \`eligibleForStrictBenchmark\` is always \`false\` until exact recording/version matching, rights review, and human review/adjudication are completed.

## Source and licence

- Dataset: https://github.com/DDMAL/salami-data-public
- Metadata and raw annotation format: repository README and \`metadata/metadata.csv\`
- Annotation licence: CC0 / public-domain dedication, as stated by the dataset maintainers
- Attribution request: Jordan B. L. Smith, J. Ashley Burgoyne, Ichiro Fujinaga, David De Roure, and J. Stephen Downie (2011), “Design and creation of a large-scale database of structural annotations,” *Proceedings of the International Society for Music Information Retrieval Conference*, Miami, pp. 555–560.
- Maintainer guidance: https://ddmal.ca/research/salami/annotation/

The annotation licence does **not** grant rights to the corresponding recordings. Reson8 does not download, copy, bundle, or redistribute SALAMI audio. The audio rights and exact master/version match must be cleared independently before a track can be evaluated.

## Import command

After obtaining the public annotation repository separately, run:

\`\`\`sh
npm run arrangement:salami:import -- \\
  --metadata-csv /path/to/salami-data-public/metadata/metadata.csv \\
  --annotations-dir /path/to/salami-data-public/annotations \\
  --output-dir /path/to/salami-import
\`\`\`

The importer is offline: it does not fetch audio or call a paid API. It supports \`textfile1.txt\`, optional \`textfile2.txt\`, and optional \`textfile3.txt\` under each numeric song-ID directory. The third file is retained as an additional annotation layer with unknown annotator identity; it is not automatically counted as a third independent annotator.

Output is one JSON record per source submission set plus an import summary. The raw event payload and SHA-256 of each annotation file are preserved. Output filenames include a source fingerprint; existing records are not overwritten on re-import.

## Interpretation safeguards

- The SALAMI files are timestamped event streams, not simply clean \`Verse\`/\`Chorus\` interval lists.
- Uppercase and lowercase hierarchy codes are kept in separate fields. Raw payloads are retained so no information is lost when a label cannot be classified.
- Recognized semantic labels are extracted only when explicitly present. The importer does not infer an interval end from the next event, assign missing section names, or manufacture a consensus between annotators.
- Dataset duration metadata is rounded; timestamps up to two seconds beyond the metadata duration are retained rather than clipped. This is not proof of exact audio alignment.
- Missing artist/title/genre metadata is retained as empty text rather than guessed.
- Missing duration metadata is retained as `null`; the importer does not invent a duration or reject the entire dataset row. Such a record still requires an independently matched audio duration before benchmark use.
- SALAMI's genre metadata is a cohort descriptor, not a verified DSP genre for the Reson8 user's uploaded master.

## Promotion into the strict benchmark

A SALAMI record may only be converted to the existing \`reson8.human-arrangement-reference-corpus\` after:
1. The exact recording/version is independently identified and its audio SHA-256 is recorded.
2. Rights for the audio permit internal evaluation.
3. Original annotator submissions remain available and disagreements are documented.
4. A reviewer approves the reference set; any adjudication is recorded without deleting original annotations.
5. Parent/child hierarchy levels are selected explicitly for separate scoring.

No SALAMI audio, audio embeddings, model weights, or commercial telemetry are introduced by this importer.
