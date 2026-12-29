# Reverse API engineering status

**Purpose:** identify legitimate integration surfaces for artist intelligence without treating undocumented browser traffic as an authorised production API.

## Current evidence

- The Reverse API Engineer reference repository is `kalil0321/reverse-api-engineer`, currently documented at version 0.20.0.
- Its public examples and generated clients cover unrelated services (including Apple Jobs, Ashby and Uber); no Spotify, SoundCloud, TIDAL, Deezer or other music-service capture/client was found in the inspected examples.
- No `recording.har`, HAR fixture, or generated music-platform client was found in the Reson8 repository during this inspection.
- No private music-platform endpoint is claimed as reverse-engineered by this PR. Existing service integrations are based on documented public APIs or current repository code.
- The RAE credential-leak issue #191 was closed by merged upstream PR #224. That fix moved captured credentials into a local `.env` and added a post-generation secret scan that fails generation with `secret_in_output` if a generated file leaks credential literals. Use a reviewed current RAE release (the inspected repository documents 0.20.0), not an older build; still review generated clients and keep run directories/HARs outside source control.
- RAE's current skill requires a real browser session to capture network traffic. Its own Chrome mode can use an operator's logged-in browser, while headless/Playwright capture is unauthenticated unless explicitly provisioned. A Chrome-mode run may not retain a HAR for later re-engineering. A generated client is accepted only after its report contains real sample records, warnings are reviewed, pagination is exercised, and a fresh response is reproduced.
- A browser capture attempt from the current implementation environment was blocked before any provider request was sent; no HAR or generated music-service client was produced. This is an environment limitation, not evidence that provider endpoints are unavailable. No endpoint is marked reverse-engineered on that basis.

## What the reference tool establishes

The reference implementation records HTTP request/response exchanges in HAR 1.2 form, including method, URL, headers, query/body data, response status and response content. Its current manual capture mode can also record WebSocket frames and server-sent events. Its isolated-analysis mode deliberately removes credential values, groups repeated calls by method/route/status, and models request and response field shapes; it explicitly omits WebSocket exchanges in that isolated view.

For a future permitted capture, the integration review must identify:

1. The exact public origin, method and route, including any version prefix.
2. Required query parameters and request-body schema.
3. Response schema, nullable fields, identifiers and source timestamps.
4. Pagination mechanism (next URL, cursor, offset, page token or date window), total-count semantics and termination conditions.
5. Authentication type, credential lifetime, refresh flow, rate limits and retry headers.
6. Whether the endpoint is permitted for the intended commercial product, caching, display, retention and redistribution.
7. A replay test that obtains a fresh, non-hardcoded response and a later schema-drift check.

Captured HARs and generated clients can contain live cookies, bearer tokens, CSRF values and other secrets. They must never be committed or pasted into issues/chat. Any future capture must be sanitised, reviewed and kept outside production source control; generated clients are untrusted until reviewed and tested.

## Platform findings and implementation decisions

| Platform | Verified integration surface | Current Reson8 decision |
|---|---|---|
| Spotify | Official Web API catalogue/search surfaces remain available subject to the current developer tier and endpoint rules. The supplied 2026 research reports removal of artist followers and artist/track popularity fields; it also identifies policy restrictions on scraping and derived listenership metrics. | Treat those removed fields as unavailable; never restore them from stale payloads. Do not use unofficial Spotify extraction for production A&R scoring, benchmarking or derived listenership. Re-check current tier, policy and counsel before any new commercial use. |
| Mixcloud | Official read API documents public cloudcast/user resources, search, and offset/next-page navigation. Read access does not require authentication. | Added public cloudcast detail and bounded search adapters. The operator-only search route follows only same-origin Mixcloud pagination links and labels results as discovery leads, not confirmed tracklist appearances or placements. It records show-level plays/listeners/favourites separately from uploader-profile followers/listens. Uploader profile values enter artist-level evidence only on exact artist-name match. Mixcloud's API does not expose audio streams; the integration is metadata/discovery only. |
| SoundCloud | Official API uses OAuth 2.1. Public resource access requires a registered application and client credentials; SoundCloud currently requires an Artist Pro subscription to register API applications. | Kept in scope, but no SoundCloud API calls or adapter activation are made under the current no-paid-subscription constraint. Revisit only if the account already has valid authorised app credentials and the owner approves the applicable terms. |
| Amazon Music | The official developer programme and Web API documentation currently describe a closed beta. | Keep link recognition; no unsupported catalogue or audience calls. |
| Bandcamp | The official API provides Account, Sales Report and Merch Orders APIs for linked band/label accounts and merchandise partners. Access requires contacting Bandcamp for app approval and OAuth. Sales reports can support account-authorised revenue evidence, but this is not a general public catalogue or streaming-analytics API. | Keep link recognition; support owner-authorised sales-report access or supplied exports when credentials and permission exist. Keep sales/revenue separate from streaming and audience metrics; do not impersonate a label account or scrape private pages. |
| Apple Music for Artists, Spotify for Artists, TIDAL Artist Home, Deezer for Creators and distributor dashboards | First-party performance and audience reporting is account-authorised, and public catalogue endpoints are not substitutes for those dashboards. | Preserve as a required integration area through future authorised exports or official account connections. No public catalogue field is relabelled as private analytics. |
| Chartmetric | Separate commercial API access and refresh-token credentials are required. | Existing adapter remains disabled by policy until the owner explicitly approves a paid plan and its contractual controls. |
| Soundcharts / Luminate | Commercial vendor access and contract-specific permissions are required. | Retained as optional licensed-provider targets; no invented endpoints or inactive credentials. |


## Research findings applied to the RAE task

The 2026-12-29 research identifies open-source catalogue, credits, chart and community-enrichment tools, but does not establish a compliant open-source substitute for licensed cross-platform audience intelligence. Reverse API Engineer is a capture/client-development tool, not a hosted DSP data provider.

Operational rules for this task:

- Official/documented and artist-authorised sources are the production evidence lanes. Community and public-channel indicators remain separate contextual evidence.
- Experimental reverse-engineered clients are not production evidence and cannot overwrite an official, licensed or artist-authorised value.
- No Spotify scraper, private web-player endpoint, session-token workflow, or fingerprint-impersonation technique is used to bypass provider restrictions or obtain commercial listenership metrics.
- Chartmetric remains disabled unless an authorised plan, contractual data-use rights and explicit owner approval are present. The existence of a client or operator route is not permission to make paid calls.
- Open-source licence obligations must be reviewed before adding dependencies; GPL/AGPL components are not introduced merely because they appear in the research.
- Daily/longitudinal trend analysis must use dated snapshots from permitted sources. A current observation is not a trend, and a single audit snapshot must not be described as historical momentum.

The supplied research's reading of Spotify's policy and December 2026 tier changes is a product-risk input, not legal advice. Verify the live policy and contract scope before enabling any Spotify-derived analytics in a commercial workflow.

## Per-platform reverse-engineering register

The following register deliberately distinguishes an existing public integration from an RAE capture. **None of the providers below is marked as privately reverse-engineered by this work.** A public adapter may be production-usable for its documented scope without being an RAE-generated client.

| Provider | Public/documented path already in Reson8 | RAE capture target still required | Private analytics status |
|---|---|---|---|
| Spotify | Public artist/catalogue profile integration | Web player catalogue/search and any additional public metadata calls not covered by the official API | Spotify for Artists data requires authorised artist access; no stream-count endpoint claimed |
| Apple Music | Public catalogue integration | Music web catalogue/search and storefront-specific catalogue calls not covered by the official API | Apple Music for Artists data requires authorised artist access |
| TIDAL | Existing catalogue adapter | Public web catalogue/search, artist/album/track metadata and pagination | TIDAL Artist Home analytics require authorised access |
| Deezer | Existing catalogue adapter | Public web catalogue/search and regional catalogue variations | Deezer for Creators analytics require authorised access |
| Audiomack | Existing catalogue adapter | Public web catalogue/search and public artist/track pages | Artist dashboard analytics require authorised access |
| YouTube Music | Existing catalogue integration | Public web search, artist/channel resolution and catalogue navigation | YouTube Studio analytics require channel-owner authorisation |
| SoundCloud | Link recognition; OAuth application access is subscription/approval constrained | Public web catalogue/search only if permitted by current terms and without account-control circumvention | SoundCloud for Artists analytics require authorised account access |
| Amazon Music | Link recognition; official developer API scope is limited/closed | Public web catalogue/search only if permitted | Artist analytics require authorised programme access |
| Boomplay | Link recognition | Public catalogue/search, artist profile and pagination | Artist dashboard metrics require authorised access |
| Anghami | Link recognition | Public catalogue/search and artist profile | Artist analytics require authorised access |
| Pandora | Link recognition | Public catalogue/search and artist profile | AMP analytics require authorised access |
| Qobuz | Link recognition | Public catalogue/search and artist/album/track resources | Artist analytics/partner data require authorised access |
| Napster | Link recognition | Public catalogue/search and artist/album/track resources | Any non-public analytics require authorised access |
| JOOX | Link recognition | Public catalogue/search and regional artist/track pages | Artist analytics require authorised access |
| NetEase Cloud Music | Link recognition | Public catalogue/search and artist/track metadata | Creator analytics require authorised access |
| QQ Music | Link recognition | Public catalogue/search and artist/track metadata | Creator analytics require authorised access |
| Kugou | Link recognition | Public catalogue/search and artist/track metadata | Creator analytics require authorised access |
| Kuwo | Link recognition | Public catalogue/search and artist/track metadata | Creator analytics require authorised access |
| Gaana | Link recognition | Public catalogue/search and artist/track metadata | Creator analytics require authorised access |
| JioSaavn | Link recognition | Public catalogue/search and artist/track metadata | Creator analytics require authorised access |
| Wynk | Link recognition | Public catalogue/search and artist/track metadata; verify current service availability before implementing | No analytics endpoint claimed |
| Mixcloud | Documented public API adapter and bounded discovery search | Additional public web routes only where API coverage is insufficient | Uploader profile counters are public profile data, not private artist analytics |
| VK Music | Link recognition | Public catalogue/search only where publicly accessible and permitted | Account analytics require authorised access |
| Yandex Music | Link recognition | Public catalogue/search and artist/track metadata | Artist analytics require authorised access |
| Bandcamp | Link recognition; official account-authorised sales report path documented | Public artist/album/track metadata only where terms permit | Sales reports require linked account/app approval; not a general stream-count source |
| Shazam | Link recognition | Public chart/track/artist pages and public metadata | No private audience analytics claimed |
| Chartmetric | Existing REST client and operator-only research routes | No RAE capture is a substitute for Chartmetric's commercial API entitlement; capture only authorised web traffic if the owner has account access and terms permit | API access, plan scope and credits remain disabled pending explicit approval |
| Last.fm | Documented public API adapter | Additional public web routes only if required and permitted | Community listening counters only; not first-party DSP analytics |
| ListenBrainz | Documented public API adapter | No capture needed for current documented public endpoints | Opt-in community listening data only; not total market audience |

### Capture execution and acceptance protocol

RAE's current upstream skill describes three practical capture choices:

- **Auto / Playwright:** best for repeatable public browsing. It saves a HAR for later client-engineering iterations; it does not inherit the operator's logged-in browser session.
- **Manual capture:** the operator navigates the site and records the traffic. Use this for authorised account pages where a human must log in or complete normal multi-factor verification.
- **Chrome MCP:** uses the operator's existing Chrome session. It may not save a HAR, so the traffic must be engineered during that run rather than assuming a later HAR replay is possible.

The exact mode and capabilities must be checked against the installed RAE version; do not assume the moving upstream README and the installed package expose identical flags. Current upstream instructions use list/show to inspect earlier runs, run to execute a generated client, and engineer to refine clients from retained HAR captures. Read the generated README and report sample/warnings before running a client. A successful status code alone is not acceptance evidence.

For each provider/task, create a separate capture run with a narrowly scoped objective (for example, public artist profile and pagination rather than all metadata). Record the run ID, capture mode, RAE version, source origin, observed routes, sample field names, pagination behaviour, response timestamps and limitations in this register. Never combine unrelated DSP captures into one generated client.

A client can be promoted into Reson8 only after all of these gates pass:

1. Capture was made by the account owner or an operator explicitly authorised for that account and activity.
2. Every route is mapped to a permitted public or account-authorised function; no login, subscription, paywall, CAPTCHA, anti-bot, rate-limit or other access control is bypassed.
3. HAR/client output is checked for cookies, bearer tokens, CSRF values, personal data and other secrets; none is committed, logged or copied into Reson8 source.
4. Generated code is reviewed as untrusted code. Authentication values are injected at runtime from approved secret storage, never hardcoded in source.
5. A fresh request returns a representative real response; field types, nullable values, identifiers, pagination and rate-limit behaviour are tested.
6. Data-use rights for commercial display, retention, caching and redistribution are confirmed separately from technical accessibility.
7. Adapter tests cover valid responses, empty results, malformed responses, expired credentials, 401/403/429, timeouts and schema drift.
8. Report evidence preserves provider, endpoint/resource, retrieval time, account/public scope, metric definition and any estimate flag.

**No capture has yet been performed for the listed music providers in this task.** The register is a work plan, not a claim that the endpoints have been discovered. Private artist metrics remain pending authorised account access or an approved export. No credentials, HARs, browser profiles or raw account data belong in the Reson8 repository.

## Scope remains open

The integration programme continues to cover identity resolution, catalogue cross-links, contributor/rights credits, DSP performance, community listening, video/social signals, audience and territory, playlist and placement leads, market trends, artist readiness/projection, sonic fit and report provenance.

A missing credential, private account connection, paid contract or browser capture is recorded as an activation dependency—not treated as a reason to remove that domain from the integration plan. An unavailable source must remain unavailable in reports until an attributable response or authorised export is received.
