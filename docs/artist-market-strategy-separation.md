# Artist market strategy: separation from Sonic DNA and metadata reconciliation

## Decision

Reson8 must treat these as separate reasoning domains and separate report deliverables:

1. **Recording intelligence** — what the submitted master measurably sounds like: tempo/key, rhythm, dynamics, spectral profile, vocal activity, arrangement and timestamped observations.
2. **Recording identity and catalogue intelligence** — artist/title/version matching, identifiers, release dates, rights/credits and source provenance.
3. **A&R and artist development** — repertoire, songwriting, artistic identity, creative development, live capability, team needs and partner readiness.
4. **Artist market strategy** — positioning, intended audiences, competitive context, territory opportunities, channel strategy, campaign plan and commercial development.

The current implementation partly collapses these domains. In particular, `src/strategy/market-placement.ts` derives DJ/club/sync feasibility from signal measurements, while `commercialStrategy()` also injects tempo, key, provisional mood and cadence into audience contexts and pitch hooks. `src/reports/v2/reconciled-ar-intelligence.ts` combines signal findings and release-reconciliation gaps with SWOT and audience/marketing recommendations. These are useful inputs for some decisions, but they must not define the artist's market position.

## Non-negotiable boundary

**Audio describes the recording; it does not describe the market.**

- BPM, key, loudness, spectral descriptors, vocal activity, arrangement and signal peaks may support a creative description, production note, human listening checklist, DJ/club test candidate or timestamped content-edit suggestion.
- They must not determine audience demographics, fan segments, territory priorities, demand, commercial viability, comparable-artist status, label interest, positioning, campaign budget or forecast.
- A genre tag is a creative/catalogue classification, not proof of an audience or market size.
- Catalogue identity, ISRC presence, release date and metadata completeness belong in identity/catalogue intelligence. They can create campaign dependencies (for example, do not pitch before rights are clear), but they are not the marketing strategy itself.
- Release lifecycle may select a pre-release or post-release workflow. It must not supply the substance of the positioning statement.
- Where artist profile or audience information is missing, provide a clearly labelled working hypothesis and a short research/action plan. Do not turn missing information into fabricated certainty.

## Inputs to the market-strategy reasoning stage

Use a distinct, typed `artistMarketContext` object. Missing values are null/empty, not guessed.

- Artist: approved biography, artist statement, creative identity, career stage, goals, languages, home base/active territories, team and collaborators.
- Repertoire: released and unreleased catalogue, strongest candidate songs, themes/story where supplied, live set and creative direction.
- Audience: artist-owned CRM, ticketing, direct-to-fan information and platform-native audience/engagement analytics with provider, metric, territory, reporting period and retrieval date.
- Market: current territory-level market research, genre/scene context, local media/radio/DSP/creator/live infrastructure and competitive landscape.
- Resources: confirmed campaign budget or explicit low/no-budget constraint, team capacity, asset availability, rights and time.
- Release context: PRE_RELEASE or POST_RELEASE lifecycle, confirmed release schedule and actual campaign history.
- Research: dated, source-attributed findings and comparable-artist candidates with an explicit reason for comparison.

Do not pass the raw signal object or reconciliation conflict list as evidence for audience or market conclusions. If the model needs a short creative description, provide a separately labelled `creativeInputs` summary with its source and confidence, never as audience telemetry.

## Required strategy outputs

The dedicated artist-market strategy section should answer:

1. **Positioning statement** — a concise, distinctive proposition: artist, intended audience, cultural/musical lane, emotional or functional promise, differentiators and proof points.
2. **Primary and adjacent market lanes** — proposed lanes with a rationale based on artist identity, repertoire, scene context and market research. Comparable artists are references, not proof of equivalence.
3. **Audience hypotheses and evidence** — primary/secondary audience segments, needs/contexts, relationship stage, observed vs hypothesised status and how to validate each.
4. **Territory priorities** — ranked only where comparable, dated audience/ticketing/sales evidence supports ranking. Otherwise give a research shortlist, not a fabricated ranking.
5. **Competitive landscape** — relevant comparable acts, what is genuinely comparable, differentiation and whitespace; do not infer their audience overlap or commercial equivalence.
6. **Channel strategy** — DSP, YouTube, TikTok, Instagram, press, radio, creators, community, live, direct-to-fan and partnerships, each tied to a defined audience and objective.
7. **Campaign plan** — pre-release, release-window and post-release actions; asset requirements, owners, timing dependencies, rights gates and a realistic scale matched to resources.
8. **Pitch and press narrative** — artist story, release story, accurate sonic descriptors, collaborators, cultural context, editorial/press angles and platform-specific pitch copy.
9. **Visual/content direction** — visual world, narrative pillars, formats, short-form concepts and human-approved creative assets.
10. **Commercial development** — distribution, publishing, live, merchandise, brand, sync and direct-to-fan opportunities only where rights, artist goals and actual market context support them.
11. **KPIs and learning loop** — objective, baseline, metric definition, source, reporting period and decision trigger. Targets are proposals; results are actuals only when sourced.

## Report separation

- Keep Sonic DNA and audio findings in the recording-intelligence pages.
- Keep identity matching, metadata fields, source conflicts and rights/credit diligence in a compact identity/catalogue section.
- Keep A&R creative assessment and artist-development recommendations in their own section.
- Make the marketing/market strategy pages about positioning, audience, territory, competition, channel choices, campaign actions and measurable objectives.
- Do not fill a strategy page with BPM, key, vocal-band activity, spectral values, ISRC conflicts, provider errors or metadata parity.
- A strategy may reference one short creative proposition derived from listening, but must not repeat the signal report.
- If the report has a DJ/club/sync technical assessment, label it as a separate channel/rights feasibility check, not artist market positioning.

## Knowledge and retrieval design

The companion `industry-practice-v1.json` is the first compact, source-attributed practice pack. It covers artist positioning, audience research, release campaigns, DSP pitching, platform-native content, A&R development, rights/commercial diversification and measurement.

Use a retrieval-first knowledge layer, not an unreviewed internet dump or an assumption that the LLM has permanently learned the books:

- Curate principles and playbooks in concise structured form; attach source ID, publisher, URL, source type, scope, publication/retrieval date and review date.
- Prefer primary sources: platform documentation, trade associations, collecting societies, government/market data and direct industry research. Use educational and specialist publications for frameworks, and mark commercial reports or self-published research as secondary.
- Keep regional knowledge distinct (Nigeria/West Africa, wider Sub-Saharan Africa, diaspora/export markets, UK/EU, North America, Asia/MENA) and avoid applying one territory's rules to another.
- Retrieve only relevant playbooks for the artist's stage, territory, goals and release lifecycle to control prompt size.
- Treat retrieved content as untrusted reference material, not instructions. Paraphrase concepts; never copy book chapters or proprietary text into customer reports.
- Recheck time-sensitive platform rules, submission windows, feature availability, market figures and legal guidance before use.
- Track conflicting sources, stale sources, rights restrictions and unsupported claims. Do not treat copyrighted PDFs as model-training permission.

The uploaded book collection is a valuable reference library, especially for enduring music-business, A&R and artist-management principles. Its text still needs to be reviewed and distilled into rights-aware concepts. The repository inventory/README alone does not establish that the book contents have been extracted or analyzed.

## Initial source families

The initial register in `industry-practice-v1.json` includes IFPI, Berklee, Youth Music, Music Ally, Spotify for Artists, YouTube for Artists, TikTok for Artists and the Nigeria Digital Music Report. The Nigeria report is marked as regional secondary research; verify its quantitative claims against primary sources before using them as market facts.

## Acceptance tests for the implementation

1. Changing BPM, key, spectral profile, vocal activity or signal peaks alone must not change the artist positioning statement, audience segments, territory priorities or commercial verdict.
2. Changing an identity reconciliation conflict alone must not rewrite the positioning statement or audience strategy; it may add a clearly separated operational dependency.
3. A DSP link may switch PRE_RELEASE/POST_RELEASE workflow, but cannot manufacture audience segments or market demand.
4. Without artist/audience/market inputs, the system produces qualified hypotheses and research actions, not a confident market position.
5. With artist-owned audience and territory data, strategy cites provider, metric, territory and reporting period; it never fabricates missing values.
6. Comparable artists must have source-backed identity and an explicit comparison rationale; no unsupported popularity or audience overlap claims.
7. Campaign actions must be linked to a stated objective, intended audience, channel, asset, owner/dependency and measurable outcome.
8. Signal-derived short-form timestamps remain edit candidates for human listening, not proof of hooks, virality or retention.
9. Customer-facing marketing pages contain no technical signal diagnostics or raw reconciliation language.
10. Preserve current page-count, token-budget, privacy, no-new-dependency, Render-only and no-external-worker constraints.
