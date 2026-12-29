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
| Spotify | Official artist endpoint exposes follower totals, genres and a 0–100 platform popularity indicator. It does not expose raw artist stream totals or monthly-listener totals through that response. | Existing catalogue integration now retains followers and popularity as Spotify-specific public profile indicators, not streams or engagement rates. |
| Mixcloud | Official read API documents public cloudcast/user resources, search, and offset/next-page navigation. Read access does not require authentication. | Added public cloudcast detail and bounded search adapters. The operator-only search route follows only same-origin Mixcloud pagination links and labels results as discovery leads, not confirmed tracklist appearances or placements. It records show-level plays/listeners/favourites separately from uploader-profile followers/listens. Uploader profile values enter artist-level evidence only on exact artist-name match. Mixcloud's API does not expose audio streams; the integration is metadata/discovery only. |
| SoundCloud | Official API uses OAuth 2.1. Public resource access requires a registered application and client credentials; SoundCloud currently requires an Artist Pro subscription to register API applications. | Kept in scope, but no SoundCloud API calls or adapter activation are made under the current no-paid-subscription constraint. Revisit only if the account already has valid authorised app credentials and the owner approves the applicable terms. |
| Amazon Music | The official developer programme and Web API documentation currently describe a closed beta. | Keep link recognition; no unsupported catalogue or audience calls. |
| Bandcamp | The official API provides Account, Sales Report and Merch Orders APIs for linked band/label accounts and merchandise partners. Access requires contacting Bandcamp for app approval and OAuth. Sales reports can support account-authorised revenue evidence, but this is not a general public catalogue or streaming-analytics API. | Keep link recognition; support owner-authorised sales-report access or supplied exports when credentials and permission exist. Keep sales/revenue separate from streaming and audience metrics; do not impersonate a label account or scrape private pages. |
| Apple Music for Artists, Spotify for Artists, TIDAL Artist Home, Deezer for Creators and distributor dashboards | First-party performance and audience reporting is account-authorised, and public catalogue endpoints are not substitutes for those dashboards. | Preserve as a required integration area through future authorised exports or official account connections. No public catalogue field is relabelled as private analytics. |
| Chartmetric | Separate commercial API access and refresh-token credentials are required. | Existing adapter remains disabled by policy until the owner explicitly approves a paid plan and its contractual controls. |
| Soundcharts / Luminate | Commercial vendor access and contract-specific permissions are required. | Retained as optional licensed-provider targets; no invented endpoints or inactive credentials. |

## Scope remains open

The integration programme continues to cover identity resolution, catalogue cross-links, contributor/rights credits, DSP performance, community listening, video/social signals, audience and territory, playlist and placement leads, market trends, artist readiness/projection, sonic fit and report provenance.

A missing credential, private account connection, paid contract or browser capture is recorded as an activation dependency—not treated as a reason to remove that domain from the integration plan. An unavailable source must remain unavailable in reports until an attributable response or authorised export is received.
