# Music-business and A&R book ingestion register

Status date: 2026-12-08

## Why this register exists

The PDFs uploaded to the separate `docs/music-business-ar-knowledge-library` branch must be reviewed as source material before Reson8 claims that their content has been incorporated. A filename, file inventory or README is not evidence that a book's chapters have been read. The PDFs are not copied into runtime prompts or customer reports.

## Uploaded source inventory

| File | Current ingestion status |
|---|---|
| `All You Need To Know About The Music Business PDF.pdf` | Uploaded; text extraction and chapter review pending |
| `klembas-robert-ar-management.pdf` | Uploaded; text extraction and chapter review pending |
| `157656_FINAL_MASTER_THESIS_Katharina_Leichter.pdf` | Uploaded; title/abstract and relevance review pending |
| `6874afafc1960.pdf` | Uploaded; title/abstract and relevance review pending |
| `Data 1.pdf` | Uploaded; title/abstract and relevance review pending |
| `TBQ_the-basic-elements-of-music.pdf` | Uploaded; text extraction and music-craft relevance review pending |
| `music_theory_and_practice_textbook.pdf` | Uploaded; text extraction and music-craft relevance review pending |
| `tms.pdf` | Uploaded; title/abstract and relevance review pending |
| `ebook1-3.jpg` | Uploaded image; identify whether this is a cover, contents page or other reference before using |
| `README.md` | Reviewed as the owner's policy and handling brief; not a substitute for reading the books |

## Runtime coverage already implemented on the feature branch

### A&R assessment and artist development

The Groq assessment prompt now has a separate A&R development playbook for:
- repertoire selection, catalogue consistency and creative strengths;
- songwriting, lyric perspective, melodic identity and arrangement development;
- artistic identity across repertoire, story, visual world and live presentation;
- performance capability and audience connection where evidence exists;
- career-stage development versus immediate commercial readiness;
- team capability, master/composition rights, splits, samples and clearances;
- label, distributor, publisher, management and service-partner fit;
- prioritized development actions with owners, dependencies and review points.

The A&R context is routed into the narrative, release, label-fit and 30/60/90-day assessment groups. The evidence projection now carries supplied `artistDevelopmentContext`, goals, repertoire, creative priorities, career stage, team and rights context where relevant.

### Artist market strategy

The separate market-strategy playbook and deterministic strategy output cover:
- artist proposition and differentiation;
- observed audience versus audience hypotheses;
- territory research and local scene infrastructure;
- pre-release, release-window and post-release planning;
- official DSP pitching and no-guarantee rules;
- platform-native content and fan development;
- rights and partner diligence;
- baselines, KPI definitions, reporting windows and learning loops.

Market positioning, audience segments, territory priorities, demand and commercial viability must not be inferred from BPM, key, loudness, spectral features, vocal activity, arrangement or metadata reconciliation. Audio may inform creative direction and a clearly scoped channel-feasibility check only.

## Required book-review workflow before claiming full ingestion

1. Extract the text and page/chapter structure of every PDF; use OCR for scanned pages and inspect diagrams/tables where they carry meaning.
2. Record each source's full title, author/editor, edition, publisher, publication date, territory, source rights/licence and any restrictions.
3. Build a chapter-level index and map each relevant concept to either A&R development, music craft/recording, rights/business operations or artist market strategy.
4. Separate enduring principles from dated platform rules, legal guidance, market statistics and case studies. Recheck time-sensitive material against current primary sources.
5. Distill concepts into concise original summaries with page-level source references; do not copy chapters, tables or proprietary passages into prompts or customer reports.
6. Resolve conflicting recommendations and distinguish evidence-backed practice from opinion, anecdote or historical examples.
7. Add only reviewed concepts to the source-attributed knowledge pack and the correct runtime prompt/retrieval route.
8. Add regression tests proving A&R concepts reach A&R groups, market concepts reach market groups, and neither group receives unrelated signal/metadata evidence as a substitute.
9. Verify prompt budgets, full test suite, PDF page counts and all five acceptance passes before merge/deployment.

## Rights and repository handling

The repository is publicly visible. Do not merge or redistribute uploaded copyrighted book PDFs into the public main branch unless the uploader confirms that redistribution is authorized. Prefer a private, access-controlled reference store for source files and keep only rights-aware, original summaries and source metadata in the public code repository.

## Completion rule

**Book ingestion is not complete** until the PDFs have been text-reviewed, chapter-mapped, rights-screened, distilled into the appropriate knowledge areas, and covered by tests. The runtime playbooks currently in the feature branch are curated industry-practice context; they must not be described as extracted summaries of these uploaded books.
