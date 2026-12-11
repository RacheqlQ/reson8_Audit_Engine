# Permanent audit library and retrospective learning

## Product behavior

The Audit History page is a persistent, account-linked library. The approved visual direction is a dark, spatial gallery with a central neural motif and floating report volumes. Selecting a volume opens its audit details, report versions, review history, and revalidation timeline. The gallery is a navigation surface; it is not a second copy of report files.

## Existing records remain canonical

- `audit_jobs` remains the canonical audit identity and processing record.
- `audit_reports` remains the canonical report-version and storage reference.
- `audit_events`, `audit_assessments`, and the existing measurement tables remain the historical evidence trail.
- The new `audit_learning_reviews` table stores append-only human corrections, their rationale, and evidence references.
- The new `audit_revalidations` table stores versioned evaluator outcomes. Trusted server-side processing writes these outcomes; account clients can only read their own.

Learning records intentionally do not copy PDFs, storage paths, access tokens, or complete report payloads.

## Ownership and access

Every new learning record is tied to both an authenticated user and an audit job. Row-level security checks both identities. Authenticated users may read their own records and insert their own review notes, but cannot update or delete them. Revalidation outcomes are read-only to authenticated users and are written by trusted server-side processing.

The migration uses restrictive foreign keys so that account or audit deletion cannot silently erase the learning trail. No existing anonymous audit is automatically assigned to an account.

## Historical anonymous audits

A browser-local history entry is not proof of ownership. An anonymous audit can only be claimed after the server verifies its existing report-access capability (or another equally strong ownership proof). The claim operation must atomically attach the audit to the authenticated profile, must not allow an already-owned audit to be reassigned, and must return the same non-disclosing response for unknown or invalid identifiers.

Until that claim flow is implemented and tested, anonymous records remain unclaimed and continue to use their existing capability-based access.

## Learning integrity

A correction is a human review signal, not automatic ground truth. Revalidation must preserve the original inference and report version, record an evaluator version, and distinguish supported, contradicted, partially supported, and inconclusive outcomes. Reson8-generated output must never validate itself as independent evidence. Accuracy metrics must exclude inconclusive outcomes and expose coverage alongside accuracy.

## Rollout gates

1. Apply the schema migration to an isolated database and test RLS with two distinct users plus anonymous access.
2. Implement passwordless email authentication and server-side session verification; never expose the service/secret key.
3. Attach authenticated new audits to `profiles.id`; retain the current anonymous submission path until account linking is proven.
4. Implement private history listing and protected report opening through existing server authorization.
5. Implement the verified legacy-claim flow.
6. Build the floating-library interface and review/revalidation timeline.
7. Run all unit tests, build, five acceptance passes, account-isolation tests, and report PDF inspection before merge or deployment.

No production migration or deployment is part of this branch until the rollout gates pass.
