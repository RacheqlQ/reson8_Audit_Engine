# Metadata discovery proof of concept

This is an isolated adapter-level proof of concept. It does not change audit-job execution, report generation, public routes, database schemas, or the embedded worker.

## Last.fm adapter

- Uses the documented Last.fm Web Services API over HTTPS.
- Requires `LASTFM_API_KEY`; no credential is committed.
- Supports track and artist search.
- Returns identity fields, source URL, MusicBrainz ID when supplied, and the collector retrieval timestamp.
- Intentionally does not return listener totals, play counts, or derived audience metrics.
- Treats HTTP and provider API errors as failures, never as empty search results.

## Existing catalogue adapters

Reson8 already has provider adapters for MusicBrainz ISRC lookup, Apple Music catalogue lookup, TIDAL, and other DSP links. This POC does not duplicate those clients or route around provider access controls. Spotify remains on its documented API only; Chartmetric remains excluded until authorised API access is available.

## Internal endpoint

The proof of concept exposes an operator-only route:

- `GET /v1/internal/metadata/track/search?query=<track-or-title>`
- Send the existing `RESON8_OPERATOR_KEY` in the `x-reson8-operator-key` header.
- Requires `LASTFM_API_KEY` in the server environment; returns HTTP 503 when it is not configured.
- Returns at most ten Last.fm track candidates with title, artist, URL, MBID and retrieval time.
- Returns HTTP 401 without operator authorization and HTTP 400 for invalid queries.
- Responses are `private, no-store`; provider errors do not become empty matches.

## Verification

Run the focused test with:

```sh
npx vitest run tests/lastfm-client.test.ts
```

Run the TypeScript build with:

```sh
npm run build
```

No live provider call is made by the tests. Live validation requires a privately configured `LASTFM_API_KEY` in a non-production test environment. Do not paste the key into source control or chat.
