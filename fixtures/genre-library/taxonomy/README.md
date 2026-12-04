# Reson8 Global Genre Taxonomy

## Purpose and scope

This is an open-ended, versioned vocabulary for describing music across contemporary, historical, regional, diasporic, Indigenous, sacred, popular, experimental and hybrid practices. It is a maintained knowledge base, not a claim that every genre worldwide has already been catalogued. Genre boundaries are socially and historically situated; labels may be contested, overlapping or meaningful only within a particular community.

The taxonomy is deliberately separate from Reson8's audio-only inference families. The four values in `genre-taxonomy.csv` (Electronic/Dance, Hip-Hop/R&B, Rock, Acoustic/Folk) are legacy broad routing families used by the current heuristic. They are not the global taxonomy, not an exhaustive classification, and not a constraint on future labels.

## Files

- `global-genres.csv`: canonical concepts and their scope, lifecycle and evidence status.
- `genre-relationships.csv`: typed, directed relationships; multiple parents are permitted.
- `genre-aliases.csv`: spelling variants, transliterations, endonyms, exonyms and translations.
- `regional-traditions.csv`: geographically/culturally situated traditions and their preferred terminology.
- `taxonomy-sources.csv`: source register, source type, permitted use and verification status.
- `language-names.csv`: language/script metadata for names and aliases.
- `proposed-genres.csv`: review queue; proposals are not active concepts.
- `taxonomy-changelog.csv`: auditable changes to concepts, relationships and aliases.

## Concept model

Do not force every musical descriptor into a single genre tree. Use distinct concept types:

- `genre`: a recognized musical style/category with a meaningful convention set.
- `subgenre`: a more specific style within one or more parent genres.
- `regional_style`: a style whose identity is materially tied to a place, scene or community.
- `traditional_practice`: a practice/tradition that may not map cleanly to commercial genre categories.
- `historical_movement`: a time- and scene-bounded movement.
- `hybrid_style`: a named synthesis; preserve its component relationships.
- `rhythmic_form`, `dance_form`, `vocal_practice`, `modal_system`, `performance_form`, `performance_context`, `production_style`, `instrumentation`, `mood`, and `function`: facets, not automatically genres.

A concept may have multiple parents. Relationships must be typed (for example `subgenre_of`, `influenced_by`, `fusion_of`, `regional_expression_of`, `related_to`). Never infer ancestry from a shared word or broad sound alone. Avoid circular `subgenre_of` relationships.

## Status and evidence

- `candidate`: discovered but not sufficiently reviewed.
- `under_review`: source and boundaries are being assessed.
- `active`: reviewed and approved for use in the controlled vocabulary.
- `deprecated`: retained for history/redirects; do not assign to new annotations.
- `disputed`: meaningful disagreement is documented; preserve competing perspectives.
- `proposed`: not yet part of the canonical vocabulary.

The starter records are intentionally marked `candidate` or `under_review`. Presence in an external catalogue is evidence that a term is used, not proof of a universally accepted definition, cultural authority or hierarchical parent. A MusicBrainz entry is a discovery signal only; the MusicBrainz genre system is community-tag based and explicitly acknowledges subjectivity. See the source register.

Every active concept should have:
1. a stable Reson8 ID and preferred label;
2. concept type and geographic/cultural scope where relevant;
3. concise boundary note written in Reson8's own words;
4. at least one traceable source supporting the label's use, and preferably a specialist/community source for its definition;
5. aliases with language/script metadata where applicable;
6. typed relationships supported by evidence;
7. reviewer, review date and change-log entry.

Do not copy long definitions or bulk datasets from third parties. Record short factual labels, source URLs/identifiers, access date, licence/terms and attribution requirements. Do not ingest a dataset until its licence and redistribution terms have been checked. If terms do not permit redistribution, store a source pointer and independently authored notes only.

## Cultural and editorial safeguards

- Prefer community self-names/endonyms when known; retain common exonyms as aliases with context.
- Do not collapse distinct traditions into a generic "world music" bucket.
- Do not label a tradition as a genre solely because an external catalogue does.
- Preserve disputed terminology and alternative scholarly/community positions.
- Avoid treating nation-state borders as exact proxies for musical cultures.
- Distinguish sacred, ceremonial, work, social-dance and entertainment functions where sources support it; do not infer function from sound alone.
- Use language/script metadata; never discard diacritics or original scripts to simplify matching.
- Never use ethnicity, nationality, artist identity or geography as a substitute for listening evidence.
- Keep commercial metadata/provider tags distinct from human listening labels.

## Annotation and model separation

The taxonomy is a vocabulary and does not train or update the audio classifier. Track annotations must retain source type, annotator, confidence, evidence note and review status. Multiple labels are allowed. Audio-only predictions remain provisional machine outputs. Provider/DSP labels remain external metadata. Do not convert either into human-confirmed truth.

The current four-family heuristic must remain unchanged by taxonomy-only updates. Any later classifier expansion requires a separately reviewed implementation, rights-cleared evaluation corpus, per-family precision/recall and abstention tests, regression fixtures, and explicit approval.

## Coverage reporting

Report coverage by region, language, tradition, concept type, evidence quality, rights-cleared audio availability, annotation state and number of independent recordings. A taxonomy entry alone is not audio-reference coverage. One recording is not representative coverage of an entire tradition. Show gaps and uncertainty rather than a single misleading completeness percentage.

## Contribution workflow

1. Discover a term from a credible source or an annotation gap.
2. Add it to `proposed-genres.csv` with provenance and why it is needed.
3. Check aliases, existing concepts, boundaries and relationships.
4. Obtain specialist/community review for culturally situated or disputed concepts.
5. Promote only after evidence and review; update all relevant files and changelog.
6. Validate IDs, CSV structure, relationship endpoints, cycles, duplicate aliases and source records.
7. Submit changes through a draft pull request. Do not merge or deploy automatically.

## Starter scope

The initial entries are discovery seeds across multiple musical geographies and traditions, not a finished global index. Labels whose exact boundaries, regional scope or accepted naming need specialist review remain candidates. Expand by source-backed discovery, not by guessing.
