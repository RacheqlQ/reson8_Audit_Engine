# Cross-genre vocal and arrangement validation

## Purpose and current evidence boundary

This suite checks deterministic signal-analysis behavior across several vocal-like signal archetypes. It is a regression suite, **not** proof that the detector recognizes human voices or correctly labels musical sections in arbitrary commercial recordings. The production method remains a mixed-master signal proxy without source separation or a calibrated human-voice classifier.

Synthetic fixtures are useful for repeatability but cannot stand in for real performances, production styles, codecs, room acoustics, or human annotation.

## Automated synthetic regression coverage

| Archetype | Fixture | Expected behavior |
|---|---|---|
| Lower-register lead | Harmonic, syllabically modulated 110 Hz surrogate | Detect vocal-like activity; do not identify a singer |
| Mid-register lead | 220 Hz harmonic surrogate | Detect timestamped activity |
| Higher-register lead | 390 Hz harmonic surrogate | Detect timestamped activity |
| Rhythmic speech-like phrasing | 165 Hz surrogate with faster amplitude modulation | Detect only if signal evidence crosses existing thresholds |
| Dense production | Mid-register surrogate mixed with four strong tonal backing components | Retain activity when accompaniment masks the lead |
| Stable instrumental bed | Static harmonic stack | No vocal-like interval |
| Bowed-string-like vibrato | Sustained periodic/vibrato-like signal | Preserve explicit ambiguity; never claim confirmed human vocals |

The generated speech-like case is only a modulation stress test. It is not a validated rap, spoken-word, or language-recognition test.

## Provisional secondary-source reference (Human Nature)

`scripts/fixtures/human-nature-reference-arrangement.mjs` records the published
song form of Michael Jackson's "Human Nature" as a **provisional, secondary-source
reference**: Intro, Verse 1, Verse 2, Chorus 1, Verse 3, Chorus 2, Interlude,
Verse 5, Chorus 3, Outro. It comes from a published chord transcription
(chordog.com/tabs/31633, retrieved 2026-12-03) with album duration and production
facts cross-checked against Wikipedia.

This reference is **not** a human annotation of a submitted master:

- It has **no boundary timestamps** — the sources publish no timings, so no
  boundary precision/recall can be scored against it.
- It has **one reviewer**, not the independent consensus the acceptance gates
  require. The source labels the post-interlude verse "Verse 5" with no
  "Verse 4"; that inconsistency is preserved, not silently corrected.
- It must **never** be injected into production report labels. A published
  chord chart is not evidence measured from the uploaded recording; doing so
  would be exactly the hard-coded label the acceptance criteria forbid.

`tests/human-nature-reference-arrangement.test.ts` checks the fixture's
integrity and provenance, and verifies that the real `assignSectionLabels()`
function can recover verse/chorus/intro/outro families from measured-style
window evidence shaped like the documented structure. That is an engine
capability regression, **not** proof of accuracy on the commercial recording.

To reach the release gate below, add rights-cleared audio plus independent
human section annotations with timings for this track and at least one other
musical structure.

## Real-recording acceptance set (manual, rights-cleared masters)

Populate this set with user-supplied or otherwise rights-cleared audio. Do not commit commercial recordings or stems to the repository without permission. Use at least two independently reviewed tracks per row before making genre-wide claims.

| Group | Include | Human annotations required |
|---|---|---|
| Pop / R&B | Lead vocal, backing vocals, instrumental intro/outro | Vocal spans; intro, verse, pre-chorus, chorus, bridge, outro |
| Hip-hop / rap | Rhythmic speech, ad-libs, sparse and dense beats | Speech/vocal spans; hook and verse boundaries |
| Rock / metal | Distorted guitars, sustained vocals, shouted vocals | Vocal spans; riff/section changes |
| Electronic / dance | Processed vocals, chopped samples, instrumental drops | Vocal spans; build, drop, breakdown, outro |
| Acoustic / folk | Breath, plucked strings, exposed voice | Vocal spans; verse/chorus boundaries |
| Jazz / soul / gospel | Improvisation, melisma, group harmonies | Lead and group vocal spans; repeated sections |
| Live recordings | Crowd, room reverb, stage bleed | Vocal spans separate from crowd noise; section boundaries |
| Instrumental controls | Strings, brass, synth leads, guitar bends, choir-like pads | Confirmed absence/presence of human voice; instrument-only spans |

For every track record: opaque fixture ID, duration, sample rate, channel count, genre supplied by reviewer, reference vocal intervals, reference section boundaries and labels, reviewer count, disagreements, and whether the audio is live or studio. Keep artist/title metadata out of automated scoring where possible to reduce expectation bias.

## Scoring gates

1. **Vocal activity:** report interval precision, recall, and F1 against reviewer-consensus spans. Count a detection as overlapping a reference span only under a documented tolerance; publish the tolerance with results.
2. **False positives:** score instrumental controls separately. Do not hide instrumental false positives inside an aggregate score.
3. **Section boundaries:** report boundary precision/recall at ±2 s and ±5 s, plus label agreement. Treat uncertain or disputed labels as unknown, not as engine errors or successes.
4. **Abstention:** measure how often the engine returns low/undetermined evidence on ambiguous or low-quality inputs. Do not reward confident guesses.
5. **Stratification:** publish results per group and for the full set. A strong aggregate score must not conceal a weak genre or recording condition.
6. **Release gate:** do not claim cross-genre production accuracy until the real-recording set has adequate coverage, independent annotations, and reviewed false-positive/false-negative examples.

## Reporting language

Until a calibrated voice classifier or separated vocal stem is available, use “vocal-like signal activity” or “vocal-band activity.” Do not call this confirmed human vocal presence, singer identity, lyric detection, or a validated probability. Section names and boundaries remain provisional unless independently verified.
