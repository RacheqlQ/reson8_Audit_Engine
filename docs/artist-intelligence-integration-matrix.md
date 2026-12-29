# Artist intelligence integration coverage

This matrix keeps all requested intelligence domains in scope. A provider being listed here does not mean its data is currently available; the runtime status must be based on a successful, attributable response and the source's permissions.

| Domain | Integration/source | Evidence returned | Boundary / activation |
|---|---|---|---|
| Recording and artist identity | Spotify, Apple/iTunes, TIDAL, Deezer, Audiomack, YouTube Music, SoundCloud, Amazon Music, Boomplay, Anghami, Pandora, Qobuz, Napster, JOOX, NetEase Cloud Music, QQ Music, Kugou, Kuwo, Gaana, JioSaavn, Wynk, Mixcloud, VK Music, Yandex Music, Bandcamp, Shazam, MusicBrainz, Last.fm, Chartmetric | Track/artist candidates, IDs, catalogue metadata, cross-source links | Conservative matching; ambiguous identities remain unresolved. MusicBrainz commercial use remains gated pending permission. |
| Contributor and rights credits | MusicBrainz recording/work relationships; future authorised label/distributor metadata feeds | Explicit contributor names and roles, source IDs and URLs | No inferred producer, writer, performer, publisher, label or ownership credit. MusicBrainz-derived client-report distribution remains gated. |
| DSP performance | Artist-authorised Spotify for Artists, Apple Music for Artists, TIDAL Artist Home, Deezer for Creators, Audiomack, SoundCloud, Amazon Music, Boomplay, Anghami and other platform analytics; Chartmetric cross-platform aggregates; distributor exports | Platform-specific streams, listeners, saves, follows, playlist adds and periods when the owner-supplied export/API includes them | No public catalogue endpoint is treated as a private analytics feed. No DSP totals are inferred from popularity, views or community plays. |
| Community listening | Last.fm; ListenBrainz | Community listeners/play counts/tags and aggregate ListenBrainz listen counts | Each is a community-platform signal, not DSP streams, total reach, unique listeners or market share. ListenBrainz top-listener identities are discarded. |
| Video and social performance | YouTube Data API; future authorised social platform analytics | Public channel subscribers, total channel views and video count, resolved from a submitted YouTube video URL; direct channel lookup is also available to operators | Channel identity is accepted only when the resolved channel title matches the reconciled artist (including the standard “- Topic” suffix). Channel country is not audience geography. Video views are not music streams. |
| Audience and territory | Artist-authorised analytics exports/APIs; optional Chartmetric API; Soundcharts or Luminate feeds if separately licensed | Reporting-period-specific listener geography, engagement, demographics or platform metrics actually supplied | Never infer audience geography from artist location, language, genre, playlist results or public channel country. Paid vendor adapters remain dormant without a contract and explicit credentials. |
| Playlist and placement | Existing Spotify/Apple public catalogue discovery; future official curator/submission APIs and artist-authorised campaign exports | Catalogue presence, sourced leads, submission route/status and confirmed placements when source records support them | Relevance is not acceptance, placement, reach or streams. Do not scrape private endpoints or invent curator contacts. |
| Market and trend intelligence | ListenBrainz sitewide statistics; public industry research; authorised territory analytics; contracted vendors where available | Time-bounded platform-sample trends, sourced market context and observed territory metrics | ListenBrainz is a self-selected community sample, not representative market measurement. Industry context is not artist performance. |
| Artist projection and readiness | Reson8 evidence model over observed, independent and fresh metrics | Coverage/freshness-based readiness signals, uncertainty and evidence gaps | Sparse evidence returns insufficient evidence. Predictions and synthesis never become observations; no guaranteed commercial forecast. |
| Sonic and catalogue fit | Reson8 DSP/audio analysis, provider genre/mood tags, authorised model/dataset integrations | Measured audio features, provisional model predictions, catalogue fit and placement relevance | Sonic similarity is not audience demand. Beat This!, Essentia, madmom and datasets remain subject to model/runtime and licence review. |
| Reporting and audit trail | Existing audit evidence envelope and fixed report page allocation | Source, URL, retrieval time, metric definition, evidence type, confidence, limitations | Preserve the six-page Sample and eleven-page Full report allocations; do not add pages or expose credentials/provider internals. |

## Implemented in this PR

- Expanded DSP link recognition to Spotify, Apple Music, YouTube Music, Deezer, TIDAL, Audiomack, SoundCloud, Amazon Music, Boomplay, Anghami, Pandora, Qobuz, Napster, JOOX, NetEase Cloud Music, QQ Music, Kugou, Kuwo, Gaana, JioSaavn, Wynk, Mixcloud, VK Music, Yandex Music, Bandcamp and Shazam. For newly recognised platforms without a permitted adapter, the audit retains the submitted link as partial evidence and clearly marks catalogue lookup as pending; it does not fabricate metadata.
- Chartmetric REST adapter for artist search, exact-identity profile retrieval, cross-platform score/rank and raw platform statistics. Operator-only routes are available; runtime use is disabled by default because API access is separately subscribed and can consume paid credits.

- Last.fm documented track/artist search and community metrics.
- MusicBrainz recording relationship credits for operator review, with commercial distribution gated.
- ListenBrainz documented artist-listen aggregate endpoint. The response's named top-listener records are discarded; only aggregate listen count and returned sample size are retained.
- YouTube Data API channel metrics resolved from the submitted YouTube Music video URL, with strict channel-title matching to the reconciled artist; operator channel-ID lookup remains available. Subscriber count, total channel views and video count remain YouTube channel metrics, not DSP or listener metrics.
- Provenance model, conservative readiness score and sourced playlist lead ranking.
- Operator-only routes for the above metadata lookups.

## Remaining activation gates, not excluded domains

- Artist-owned platform analytics and distributor exports need an authorised account connection or user-supplied export with reporting period and metric definitions.
- Chartmetric API access requires a separate authorised plan/refresh token; the adapter is implemented but policy-disabled by default, and no plan or credits are purchased or activated. Soundcharts and Luminate remain optional licensed-provider integration targets.
- Playlist curator contact, submission eligibility and confirmed placement require a public official source or an authorised campaign record.
- Additional social platforms require their documented API access and explicit account authorisation.
- Reverse API Engineer is a development-time reference for permitted captures and generated-client review. It does not justify scraping private endpoints, bypassing authentication, or replacing an official API that already covers the task.
