# Data and licence policy

**Status:** registry-driven operational authorization; no per-provider enable flags.
**Last reviewed:** 2026-11-18
**Scope:** Reson8 Audit Engine and its embedded worker.
**Legal note:** This is an engineering control, not legal advice or a representation that a vendor has granted rights. Product-owner operational authorization does not waive provider terms, API contracts, model licences, territory limits, attribution, retention or deletion requirements.

## Operating rules

1. Use submitter-supplied audio and metadata only for the requested audit, subject to the submitter's authority to provide them. Do not train models on submitted masters.
2. Prefer first-party analysis implemented in this repository. Record the algorithm/model, version, inputs, confidence tier and limitations for every audio-derived claim.
3. `src/providers/provider-policy.ts` separates operational enablement from commercial status. A source may be operationally enabled for evaluation while its commercial status remains `unverified`; such use must be limited to the documented evaluation purpose and must not be represented as commercially licensed. `denied` sources remain blocked. No `PROVIDER_ENABLED_<NAME>` variables are read or required.
4. Provider credentials are checked by each implemented integration. Missing credentials/configuration must be reported as `not_configured`. A source blocked by an operational policy decision must be reported as unavailable with that reason, not as a missing credential; an operationally enabled evaluation-only source must retain its unverified commercial status in report provenance. Provider authorization does not waive source-specific licences, vendor contracts, API terms, rate limits, attribution, caching, retention or deletion obligations.
5. Never silently substitute fabricated or stale values. Reports identify data sources and methods, distinguish submitter-supplied/unverified information from provider observations and measured analysis, and include retrieval timestamps where applicable.
6. Do not retain third-party audio or provider payloads beyond the documented operational need. Diagnostic events contain derived features only: a normalized onset envelope capped at 128 values, beat markers capped at 512, heuristic four-beat downbeat candidates capped at 128, and up to 12 normalized 12-bin chroma segments. Never store PCM samples, audio bytes, access tokens or reconstructable audio in diagnostics.
7. Payment controls are separate from data-provider controls. `PAYMENTS_ENABLED=false` remains unchanged and payments must remain disabled.

## Operational authorization register

| Source / component | Intended use | Registry status | Runtime / use condition |
|---|---|---|---|
| Submitter-supplied audio and metadata | Requested audio analysis and catalogue context | allowed | Submitted job only; submitter must have authority; no model training on masters |
| Reson8 first-party DSP algorithms | Onset, tempo candidates, chroma/key estimates, signal diagnostics | allowed | Internal implementation; disclose method and confidence; do not claim a model/measurement that was not run |
| Groq | LLM assessment processing | allowed | Requires `GROQ_API` or `GROQ_API_KEY`; follow current API data-use, retention and deletion terms |
| Gemini | LLM assessment fallback | allowed | Requires `GEMINI_API_KEY`; follow Google AI terms and data handling |
| Ollama Cloud | LLM assessment fallback | allowed | Requires `OLLAMA_API_KEY`; use hosted cloud API only from the embedded worker |
| AudD | Recording identification / metadata | allowed | Requires `AUDD_API` or `AUDD_API_TOKEN`; follow audio-processing, retention and deletion terms |
| Spotify | Catalogue cross-reference and only those public catalogue/search fields permitted by the current developer tier and policy | allowed for permitted catalogue use | Requires Spotify client credentials and current tier eligibility. Do not consume removed follower/popularity fields, scrape private endpoints, or derive listenership/benchmarking metrics from Spotify Content. `SPOTIFY_PLAYLIST_MARKET` defaults to `NG` and can be overridden only where the endpoint and current terms permit. Preserve attribution, refresh/deletion obligations and provider links. Re-verify the current Spotify policy and contract before any commercial analytics use. |
| Apple Music / iTunes lookup | Catalogue cross-reference and playlist-catalog search | allowed | Track lookup uses the public catalogue. Playlist search requires optional `APPLE_MUSIC_DEVELOPER_TOKEN`; `APPLE_MUSIC_STOREFRONT` defaults to `ng`. Inspect only returned playlist track metadata for genre and exact ISRC presence; follow Apple attribution, caching and deletion requirements. |
| YouTube Music oEmbed | Submitter-linked music metadata | allowed | Use only supported oEmbed metadata; comply with YouTube terms and attribution |
| TIDAL | Catalogue metadata cross-reference | allowed | Requires TIDAL client credentials; comply with current API terms and data handling |
| Audiomack official Data API | Catalogue metadata cross-reference | allowed | Requires OAuth client credentials; use only the official signed Data API; no scraping or playback metrics |
| Deezer | Public track metadata cross-reference | allowed | Use the implemented track endpoint only within current Deezer API terms, rate limits and applicable restrictions |
| Mixcloud | Public cloudcast metadata and uploader profile metrics | allowed | Uses documented public read-only API; cloudcast play/listener/favourite counters and uploader followers/listens are labelled Mixcloud-only indicators, not DSP stream totals or unique artist audience. |
| Additional DSP catalogues (SoundCloud, Amazon Music, Boomplay, Anghami, Pandora, Qobuz, Napster, JOOX, NetEase Cloud Music, QQ Music, Kugou, Kuwo, Gaana, JioSaavn, Wynk, VK Music, Yandex Music, Bandcamp, Shazam) | Submitted link recognition and platform identification | allowed for link parsing only | Recognised URLs are retained as partial evidence until a documented API, public metadata endpoint or authorised account connection is implemented. No private endpoint scraping or invented catalogue fields. |
| Chartmetric | Optional cross-platform artist profile, score/rank and platform statistics | unverified — adapter implemented, operationally disabled | Requires separate Chartmetric API access and refresh token; two requests may be consumed for search plus profile. Enable only after explicit plan/cost approval and contract-specific controls. No paid API calls are made by default. |
| MusicBrainz | ISRC-to-recording/release identity lookup for evaluation and internal report inspection | unverified — operationally enabled for evaluation only | Live lookup is enabled for evaluation so results can be inspected and reconciled. Commercial distribution remains prohibited until the applicable commercial plan or written permission is confirmed. Use a meaningful User-Agent with optional `MUSICBRAINZ_CONTACT` (email or contact URL; defaults to the service contact URL) and maximum 1 request/second. `MUSICBRAINZ_API_KEY` and `MUSICBRAINZ_ID` are not required for public read-only lookup and do not grant commercial rights. |
| ListenBrainz | Aggregate artist listening context from the ListenBrainz community | allowed | Uses documented artist statistics endpoint; discard named top-listener identities and retain only aggregate listen count plus returned sample size. Not DSP streams, unique audience, market share or representative territory demand. |
| YouTube Data API | Explicitly supplied channel metadata and public channel statistics | allowed | Requires `YOUTUBE_DATA_API_KEY`; subscriber count, channel views and video count remain YouTube metrics, not music streams or listener geography. Hidden subscriber counts remain null. Follow API Services Terms, Developer Policies, attribution and refresh/deletion rules. |
| Last.fm | Community artist/track listeners, play counts and tags | allowed | Uses `LASTFM_API_KEY` when configured; label every count as a Last.fm community indicator, never DSP streams, monthly listeners, unique audience or engagement rate. Comply with API terms, attribution, caching and deletion. |
| Beat This! | Optional tempo/beat inference | allowed | Use an identified artifact only where its licence, conversion provenance, training-data rights and Render runtime compatibility permit deployment; record commit and SHA-256 |
| FMAK / Free Music Archive datasets | Model training/evaluation data | allowed | Use only individually identified assets whose licence permits the intended use; retain asset-level provenance and attribution |
| GiantSteps datasets | Model training/evaluation data | allowed | Use only individually identified assets whose licence permits the intended use; retain asset-level provenance and attribution |
| Essentia | Audio analysis library/models | allowed | Use only versions/model artifacts whose applicable licence permits this product and deployment; preserve notices and obligations |
| madmom / DBN | Beat tracking | allowed | Use only versions/model artifacts whose applicable licence permits this product and deployment; preserve notices and obligations |
| Chartmetric | Paid market intelligence | unverified — adapter implemented, operationally disabled | Chartmetric artist search/profile, per-source fan metrics, premium Spotify listener geography and premium current/past playlist endpoints are implemented behind operator-only routes and a provider policy gate. Requires a separate API plan/refresh token; no request is made by default and no credits are purchased or activated. Geography estimates are excluded by default; if requested, individual estimate flags remain intact. |\n| Soundcharts / Luminate | Paid market intelligence | unverified — operationally disabled | Future adapters require an executed commercial agreement, explicit approved credentials and contract-specific attribution, storage and deletion controls. |

## Integration availability

Registry operational enablement removes policy-based blocking for the specifically authorized purpose. Commercial status is tracked independently: `unverified` sources may be used only where an explicit evaluation-only operational authorization exists, and must not be used for commercial distribution until rights are verified. `denied` sources remain blocked. Registry status does not create a client, install a dependency, or prove that a third-party service is configured.

**Implemented and callable in this Node service when credentials/configuration and policy permit:** Groq, Gemini, Ollama Cloud, AudD, Spotify catalogue and permitted public playlist search (removed artist follower/popularity fields are not consumed), Apple/iTunes lookup and optional Apple Music playlist search, YouTube Music oEmbed, TIDAL, Audiomack official Data API, Deezer public track metadata, documented Wikimedia artist/release summaries, Last.fm community artist/track metrics, ListenBrainz aggregate artist listening statistics, YouTube Data API channel statistics, Mixcloud public cloudcast/uploader metadata and the optional Chartmetric artist-search/profile adapter (disabled by default). MusicBrainz ISRC-to-recording and contributor-relationship code is operationally enabled for evaluation and internal report inspection while its commercial-use status remains `unverified`. Results must be attributed and must not be used for commercial report distribution until the applicable commercial plan or written permission is confirmed. MusicBrainz states that free web-service access is for non-commercial use and directs commercial users to its commercial plans or contact process. Public read-only lookup does not require an API key; neither `MUSICBRAINZ_API_KEY` nor `MUSICBRAINZ_ID` proves commercial entitlement. The client sends a meaningful User-Agent using `MUSICBRAINZ_CONTACT` when supplied, otherwise the service contact URL, and retains the one-request-per-second throttle.

**Not yet wired as callable integrations/models in this service:** Soundcharts, Luminate, Beat This!, Essentia, madmom, FMAK and GiantSteps. These remain optional future integrations; no API/model call can occur until a real integration or compatible model runtime is implemented. Chartmetric has callable operator-only routes but remains policy-disabled by default. Do not report them as measured or provider-observed until such an integration has actually run. Model and dataset licences and vendor agreements remain conditions of actual use.

## Runtime policy implementation

The executable register is `src/providers/provider-policy.ts`. The DSP catalogue dispatcher and embedded worker consult it before third-party calls. There are no `PROVIDER_ENABLED_<NAME>` variables or per-provider true/false opt-ins. Credentials are checked by each integration; missing credentials are reported as `not_configured`.

Audio diagnostics are persisted in the existing fenced `sonic_dna` audit event payload; no database migration is required. `scripts/diagnostics-to-fixture.mjs` converts one exported event payload from stdin into a bounded Vitest fixture and deliberately selects only diagnostic fields. The downbeat grid is explicitly a four-beat diagnostic hypothesis, not a meter or downbeat detection claim.

## Research-derived evidence controls

- Licensed vendor data and artist-authorised account data are the only sources eligible to support commercial performance scoring. Public catalogue, community-listening, channel-view and experimental reverse-engineered signals are contextual evidence only.
- An unofficial extractor is never promoted to production solely because it returns a response. Capture authorisation, provider terms, commercial redistribution rights, schema validation, secret scanning and independent tests are required.
- A vendor aggregate (for example, Chartmetric) must retain vendor attribution and must not be relabelled as first-party DSP analytics.
- Values with different units, scopes or reporting windows are not summed or compared. Conflicting values are retained for human review rather than silently overwritten.
- A one-time observation is not a trend. Momentum requires dated, comparable snapshots; missing periods are not interpolated as observed values.
- Public contributor relationships are source-listed credits, not proof of contractual ownership, publishing splits or rights clearance.

## Evidence labels in reports

- **MEASURED:** derived by a documented first-party algorithm from the submitted audio.
- **PROVIDER-OBSERVED:** returned by an implemented provider integration, with source and retrieval time.
- **SUBMITTER-SUPPLIED — UNVERIFIED:** supplied by the user and not independently checked.
- **INFERRED:** a transparent hypothesis derived from cited evidence; never present as a fact.
- **UNAVAILABLE:** not retrieved. Include the actual reason; do not replace it with a mock value.

Tempo and key must additionally carry method and confidence tier: **Detected**, **Tentative (verify)**, or **Not determined**. A value below Tentative must not drive narrative, score, recommendations or market claims.

## Review checklist

- [ ] Current terms and commercial rights reviewed for the exact product use and territory.
- [ ] Retention, caching, attribution, refresh and deletion requirements recorded.
- [ ] Data use in reports and in any LLM prompt explicitly permitted.
- [ ] Registry status matches product-owner operational authorization and the source's actual licence/contract restrictions.
- [ ] Tests verify authorized implemented sources are called when configured, without per-provider enable flags.
- [ ] Report displays source, retrieval date, limitations and evidence label.
- [ ] Legal review completed where required.
