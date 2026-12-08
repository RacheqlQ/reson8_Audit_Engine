# Harmonix segment annotation import

## Purpose

This importer brings the text-based functional segment annotations and their matching metadata into a separate Reson8 research corpus. It does not import audio, mel-spectrograms, notebooks, model weights, or generated features.

The Harmonix Set README describes 912 Western popular-music tracks with one flat functional-segment annotation per track. Each segment file contains a timestamp and the label that begins at that boundary. The next boundary defines the previous segment's end. The importer preserves every source boundary and derives interval ends using that documented convention.

## Source, licence and attribution

- Repository: https://github.com/urinieto/harmonixset
- Repository-level licence: MIT (the annotation files are distributed in this repository; the repository does not provide a separate annotation-only licence statement)
- Commercial-use handling: retain the MIT notice and attribution. Keep the corpus in a separate research fixture area until the scope of the repository-level licence has been reviewed for the exact annotation files being used.
- Citation: Oriol Nieto, Matthew McCallum, Matthew E. P. Davies, Andrew Robertson, Adam Stark, and Eran Egozy (2019), “The Harmonix Set: Beats, Downbeats, and Functional Segment Annotations of Western Popular Music,” Proceedings of the 20th International Society for Music Information Retrieval Conference.

The repository's large mel-spectrogram package is separate and requires agreement to its own licence. It is not used by this importer. Audio recording rights are also separate; no audio is bundled or redistributed.

## Import command

\`\`\`sh
npm run arrangement:harmonix:import -- \\
  --metadata-csv /path/to/harmonixset/dataset/metadata.csv \\
  --segments-dir /path/to/harmonixset/dataset/segments \\
  --output-dir /path/to/harmonix-import
\`\`\`

The importer runs offline and uses only the metadata CSV and dataset/segments/*.txt. It preserves raw labels, boundary timestamps, the source segment-file SHA-256, and metadata values as supplied. Repeated consecutive labels remain separate occurrences. Unknown labels are preserved and are not guessed into a known role.

The source end marker is retained as a boundary event, not emitted as a musical section. Segment intervals are derived from the next boundary timestamp; if the file has no final boundary and metadata duration is available, that duration closes the final interval. Missing duration remains null.

## Evaluation safeguards

Each imported record remains unreviewed and is ineligible for strict detector scoring until the exact recording/version is matched, audio rights are cleared, and a reviewer approves the annotation mapping. MusicBrainz and AcoustID values from the source metadata are retained as supplied identifiers, not treated as verified matches to an uploaded master.

Harmonix is a Western-pop-focused reference cohort. It must be reported separately from SALAMI and other genre/tradition cohorts; it must not be allowed to dominate an overall score or imply validation on African, regional, classical, jazz, or other forms not represented by this set.
