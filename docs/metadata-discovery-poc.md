# Artist intelligence and evidence discovery

This feature extends Reson8's existing catalogue and audit pipeline without adding a worker, database migration, paid provider, dependency, or production deployment.

## What is implemented

### Track identity and credits
- Last.fm documented Web Services API track search provides candidate title, artist, URL and MusicBrainz recording ID.
- MusicBrainz documented recording relationships can return contributor names and relationship roles for an explicitly supplied recording MBID.
- Contributor credits are deduplicated by contributor, role and source record. No credit is inferred from an artist name or a recording match.
- The operator-only credit endpoint is `GET /v1/internal/metadata/track/credits?recordingId=<MBID>`.
- MusicBrainz is currently marked commercial-use-unverified in the provider policy. Credits are therefore withheld from client reports until the relevant commercial-use permission is confirmed. Operator-only lookup remains available for internal review.

### Community listening and audience evidence
- The Last.fm documented `artist.getInfo` and `track.getInfo` methods return Last.fm listeners and play counts, tags, source URL and retrieval time.
- These are labelled Last.fm community listening indicators. They are not Spotify, Apple Music, TIDAL, Deezer or total DSP stream counts, and are not monthly listeners, saves, shares, comments, verified engagement rates or audience geography.
- The operator-only artist endpoint is `GET /v1/internal/metadata/artist/intelligence?artist=<name>`.
- Runtime configuration: `LASTFM_API_KEY`. No key is committed. Without it, Last.fm enrichment is unavailable and the audit continues without failing.

### Streaming counts
- The implementation does not scrape private endpoints, bypass authentication, or infer stream totals from popularity scores, Last.fm plays, playlist matches or views.
- Confirmed DSP stream totals are represented as unavailable unless a permitted source explicitly supplies them. Spotify Web API popularity is not treated as a stream count.
- Artist-authorized platform analytics or an appropriately licensed data-provider feed is still required for verified DSP streams, saves, monthly listeners, audience geography and engagement rates.

### Artist projection
- `src/intelligence/artist-intelligence.ts` provides a provenance-validated evidence model, contributor-role normalization, a freshness/coverage projection and a playlist/placement relevance ranker.
- Projection requires multiple observed metrics and independent sources. Predictions and strategic synthesis cannot be marked as observed. Sparse evidence returns `insufficient_evidence` rather than a score.
- A readiness signal is not a stream, revenue, audience-growth or commercial-outcome forecast.

### Placement intelligence
- Existing Spotify/Apple Music public catalogue playlist discovery remains the source of candidate leads.
- Candidate ranking uses provider-returned genre and mood alignment only. A relevance score is not curator interest, acceptance, editorial placement, playlist membership or guaranteed reach.
- The report distinguishes catalogue presence, research leads and confirmed placement. Submission routes and curator status are not invented.

### Report integration
- The worker adds Last.fm community evidence and conservative artist projection context to the existing report evidence envelope.
- Existing report page allocation is preserved; no new PDF pages are added.
- The market strategy page displays sourced credits only when policy permits, Last.fm community indicators with their meaning, placement relevance leads and explicit gaps for DSP streams, verified engagement and geography.

## Operator endpoints

All endpoints require the existing `x-reson8-operator-key` header and `RESON8_OPERATOR_KEY` server configuration. Responses are private and non-cacheable.

- `GET /v1/internal/metadata/track/search?query=<track-or-title>`
- `GET /v1/internal/metadata/track/credits?recordingId=<MusicBrainz-recording-MBID>`
- `GET /v1/internal/metadata/artist/intelligence?artist=<artist-name>`

No provider key or operator key should be placed in source control, a report, or chat.

## Evidence contract

Every collected evidence item retains a source, source URL where available, retrieval timestamp, evidence kind, confidence and observed/predicted distinction. Public records, community indicators, direct measurements, model predictions and strategic synthesis remain separate categories.

## Verification

- `npm run build`
- `npx vitest run tests/lastfm-client.test.ts tests/lastfm-metrics.test.ts tests/musicbrainz-credits.test.ts tests/artist-intelligence.test.ts tests/artist-intelligence-route.test.ts tests/metadata-discovery-route.test.ts`

The Cloudflare Workers Build trigger currently runs `npm ci && npm run build`; test execution is documented separately and must be confirmed before merge. The build's configured `npx wrangler preview` stage is separate from TypeScript compilation.

## Remaining external-data requirements

The system cannot produce private artist-dashboard analytics from a public API. To add verified DSP streams, monthly listeners, saves, playlist adds, geography or platform engagement, Reson8 needs an artist-authorized analytics export/API or a commercial data-provider agreement, with source permissions, metric definitions, reporting periods and retention rules confirmed first. No such paid integration is enabled here.
