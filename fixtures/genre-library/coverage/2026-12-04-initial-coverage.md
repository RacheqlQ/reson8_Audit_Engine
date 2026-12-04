# Reson8 Global Library — Initial Coverage Dashboard

**Date:** 2026-12-04
**Cycle:** `cycle-003-taxonomy-coverage`
**Source of truth:** `RacheqlQ/reson8_Audit_Engine@main` commit `60a3d1e0b877303dd064985bcc4a1fee747d4175`
**Local snapshot:** `09_STATE/configuration/upstream_snapshot_global_genres.csv` (13,844 bytes; SHA-256 `e8deef6f5285683d1813dbe01c7f77b3bc4a734d36448cfa18be41ead3e2171f`)
**Method:** CSV parsed with Python `csv.DictReader`; counts computed directly from the snapshot.

> **Status labels:** **VERIFIED** = computed from the cited snapshot.
> **DERIVED** = a reasoned mapping from `scope_region` strings to the 20 research regions.
> **UNVERIFIED / NEEDS REVIEW** = requires specialist or community evidence; no claim made.

---

## 1. Taxonomy profile (VERIFIED)

| Measure | Value |
|---|---:|
| Canonical concept records | **75** |
| Distinct `scope_region` strings | **37** |
| `genre` | 56 |
| `traditional_practice` | 15 |
| `performance_form` | 1 |
| `modal_system` | 1 |
| `performance_context` | 1 |
| `vocal_practice` | 1 |
| Status `active` | **3** |
| Status `candidate` | **72** |
| Evidence `label_presence_only` | **68** |
| Evidence `legacy_routing_vocabulary` | 4 |
| Evidence `needs_specialist_sources` | 3 |
| Records with `reviewed_by` populated | **0** |
| Source `src:musicbrainz-genres` | 71 |
| Source `src:reson8-legacy-taxonomy` | 4 |

**Interpretation (VERIFIED):** the vocabulary is a discovery foundation. 72 of 75 concepts
are candidates, 68 rest on label presence alone, and **no record has a human reviewer**.
Presence in MusicBrainz is discovery evidence only, not cultural authority.

---

## 2. Research-region coverage (DERIVED from `scope_region`)

| Research region | Concepts mapped | Assessment |
|---|---:|---|
| West Africa | 8+ | Present (incl. Nigeria, Senegal, explicit West Africa) |
| East Africa | 1 | Thin (Taarab only) |
| Central Africa | 2 | Thin (Soukous, Makossa/Cameroon) |
| Southern Africa | 2 | Thin (Amapiano, Kwaito) |
| North Africa | 1 | Thin (Raï) |
| Caribbean | 6 | Present |
| Central America | **0** | **Gap** |
| South America | 4 | Present (Brazil, Argentina/Uruguay) |
| North America | 10 | Present |
| Western Europe | 4+ | Present |
| Eastern Europe | **0** | **Gap** |
| Northern Europe | **0** | **Gap** |
| Southern Europe | 1 | Thin (Flamenco/Andalusia) |
| Middle East | 4 | Present |
| Central Asia | **0** | **Gap** (Tuva entry is a vocal practice, not a regional genre concept) |
| South Asia | 6 | Present |
| East Asia | 6 | Present |
| Southeast Asia | 2 | Thin (both are practice/context facets, not assignable genres) |
| Oceania | 3 | Thin; community review required for 2 |
| Indigenous & diasporic traditions | 3 placeholders | **NEEDS REVIEW**; explicitly not pan-Indigenous catch-alls |

These mappings are approximate: the upstream `scope_region` field mixes macro-regions,
countries, cities and cultural areas. Do not treat them as exact cultural boundaries.

---

## 3. Reference-recording coverage (VERIFIED)

| Measure | Value | Note |
|---|---:|---|
| Local audio files in `02_AUDIO_LIBRARY/` | **0** | No audio acquired |
| Local files in `00_INBOX/` | **0** | No uploads |
| Genres with a local reference recording | **0** | A taxonomy entry is not audio coverage |
| Genres with human-approved recordings | **0** | No approval state exists |
| Genres with validated arrangement annotations | **0** | None created |
| Upstream text-only arrangement priors | **10** | 97 sections; editorial priors, not audio |
| Upstream populated track manifests | **0** | Templates only |
| Upstream populated annotation rows | **0** | Templates only |

**A genre with one recording must not be described as comprehensively represented.**
No genre currently has even one rights-cleared local recording.

---

## 4. Priority research gaps

A queue of **24 candidate research targets**, derived strictly from the owner's own
master-instruction examples and cross-checked against the 75 canonical concepts, is stored at
`04_ANNOTATION/proposed/research_queue_2026-12-04.json`. All are `NEEDS_REVIEW`; none asserts
a cultural claim.

- **African:** Hiplife, Gqom, Bongo Flava, Coupé-Décalé, Ndombolo
- **Caribbean / Latin:** Dub, Ska, Dembow, Bossa Nova
- **Asian:** Bhangra, Bollywood styles, C-pop, J-rock, traditional Chinese music, Dangdut, Thai regional music
- **European:** Fado, Celtic music, Nordic folk, Balkan music
- **North American:** Soul, Funk, Disco, Experimental

**Regions with no concept at all:** Central America, Eastern Europe, Northern Europe, Central Asia.

---

## 5. Coverage principles applied

- Raw genre counts are **not** used as a completeness measure.
- English-language documentation volume is **not** treated as global representativeness.
- Aliases/translations are not counted as separate canonical genres.
- Unverified entries stay proposals; no entry was marked culturally verified.
- Taxonomy growth does not alter the four-family production heuristic.

---

## 6. Update after cycles 004–005 (2026-12-04)

- **VERIFIED:** Source-backed research completed for all 24 owner-listed candidate targets. Queue status `RESEARCHED_NEEDS_REVIEW`; results at `04_ANNOTATION/proposed/research_results_2026-12-04.json`. Four citations independently re-fetched. No candidate promoted.
- **VERIFIED:** Concept-type outcomes: 10 targets have strong evidence for a single bounded genre concept; 4 are facets/practices (dance form, production style, rhythmic form, open category); 6 are broad umbrellas; 5 need specialist/community sources.
- **VERIFIED:** Umbrella split queue created at `04_ANNOTATION/proposed/split_queue_2026-12-04.json` with 21 named, sourced research candidates across the six umbrella targets. All `NEEDS_REVIEW`, `promotion_ready=false`.
- **VERIFIED:** Upstream `main` advanced to `6b6d9152…` via PR #211 (Sonic DNA persistence diagnostics only). No taxonomy, manifest, annotation or audio-limit schema changed; no completed work repeated.
- **UNCHANGED (VERIFIED):** Canonical concepts remain 75; canonical genres with a local reference recording remain **0**; human-approved labels **0**; validated arrangement annotations **0**. Research findings are proposals, not coverage.
- **NEEDS REVIEW:** The four zero-coverage regions (Central America, Eastern Europe, Northern Europe, Central Asia) still have no queued named concepts and require source-backed discovery.

---

## 7. Update — cycle 008 (Central Asia audio gap closed)

- **VERIFIED:** Two rights-cleared Central Asian recordings acquired after direct Commons API licence verification: Tuvan Internationale vocal with kargyraa throat singing (CC0, native WAV, 92.736 s) and Tuvan National Anthem (Public domain, OGG quarantined, WAV derivative 203.755 s).
- **VERIFIED:** All seven local tracks now have real PCM measurements and manifests. All four previously zero-coverage regions now have at least one rights-cleared reference recording.
- **VERIFIED:** Genre labels remain `NEEDS_REVIEW` external metadata; no human listening confirmation was fabricated. Central Asian label references: UNESCO ICH 00210 (Khoomei).
- **UNCHANGED:** Canonical upstream concepts remain 75; no taxonomy promotion was performed. The 29 regional discoveries remain proposals.

**Next action:** human review of the seven tracks' labels and 120 provisional section rows; specialist review of the 29 regional concepts. No automatic execution.
