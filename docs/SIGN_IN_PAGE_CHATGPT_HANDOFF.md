# Sign-in and profile integration handoff

## Goal

Connect the production intake and Audit History dashboard to the existing Reson8 Supabase Auth and database project. Keep the existing Render API as the application backend. Do not create another Supabase project, add a separate worker, expose privileged credentials, or change report rendering.

## Production targets

- Supabase project: `Reson8 Audit Engine Project`
- Supabase project reference: `gznwamoxuxzaayjaxvlo`
- Supabase project URL: `https://gznwamoxuxzaayjaxvlo.supabase.co`
- Render service: `reson8_Audit_Engine`
- Render service ID: `srv-db0qfrou01pc73bh54jg`
- Render URL: `https://reson8-audit-engine.onrender.com`
- Render deploy branch: `main`

The Render service already has the environment-variable names `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY`. Their values must remain in Render and must never be copied into browser code, documentation, logs, or chat. The browser receives only the Supabase URL and publishable key from `GET /v1/auth/config`.

## Database findings

- The project is active and healthy.
- `public.profiles` exists and has RLS enabled.
- Profile rows are keyed by `id`, referencing `auth.users(id)`.
- Authenticated users have SELECT, INSERT, UPDATE, and DELETE grants on `public.profiles`.
- Owner-only RLS policies exist for all four operations and bind `id` to `auth.uid()`.
- The connected database inspection confirmed the grants and RLS policies, but did not expose the project's Data API enablement / exposed-schema dashboard setting. Before live profile testing, confirm the Data API is enabled and `public` is an exposed schema; this is separate from table grants and RLS.
- `public.audit_jobs.owner_id` references `public.profiles(id)`.
- No profile-creation trigger exists. The application creates/updates the signed-in user's profile through the authenticated profile endpoint; this avoids a privileged browser write.
- No database migration is required for the current profile contract.

## Application flow

1. Intake loads `/account-auth.js` and requests `/v1/auth/config`.
2. Sign-up calls Supabase Auth with email, password, optional display name metadata, and a redirect to `/auth/callback`.
3. When email confirmation is enabled, the callback validates the returned session against Supabase Auth, stores the session in browser-local storage, and creates/updates the matching profile through `POST /v1/account/profile`.
4. Sign-in uses Supabase password authentication and refreshes expiring sessions.
5. The dashboard loads `GET /v1/account/audits` using the bearer session. Server-side ownership is verified against Supabase Auth.
6. Account-owned Sample/Full report access is authorized by the verified owner. Browser-only anonymous audits continue to require their private audit key.
7. Sign-out revokes the Supabase session and clears the local session.

The profile endpoint uses the user's own bearer token and the publishable key, so database RLS remains authoritative. The secret key is not used in browser requests.

## Existing-account password recovery

- Repeated sign-up attempts are not a password reset. Supabase may recognize an existing account and return without sending another confirmation message.
- The intake and Audit History sign-in panels now expose **Forgot password?** when Sign in mode is selected.
- Recovery requests use Supabase Auth's `/recover` endpoint and direct the link to `https://reson8-audit-engine.onrender.com/auth/callback?flow=recovery`.
- The callback validates the recovery session, lets the user set a new password through the authenticated Auth user endpoint, then creates/updates the profile and opens Audit History.
- Confirmation and recovery redirects are pinned to the production Render origin rather than inheriting a local preview origin.
- The account-owned history uses the owner-scoped report endpoint. Any fallback payload read also verifies the same owner before reading audit events.

## Supabase Dashboard configuration still required

Configure these settings in Supabase Authentication:

- **URL Configuration / Site URL:** `https://reson8-audit-engine.onrender.com`
- **Allowed Redirect URL:** `https://reson8-audit-engine.onrender.com/auth/callback`
- Ensure email sign-ups are enabled if public account creation is intended.
- Configure a custom SMTP provider for public Gmail delivery. Supabase's default hosted SMTP is restricted and is not suitable for general public Gmail confirmation delivery. Do not paste SMTP credentials into source control or ChatGPT; enter them only in the Supabase Dashboard.
- Keep email confirmation enabled so accounts are verified before first sign-in.
- Consider enabling leaked-password protection in Auth security settings; the current Supabase security advisor reports this protection is disabled.

The connected Supabase tools available for this task do not expose Auth URL/SMTP settings for direct management. These settings therefore require an authorized Dashboard change.

## Current implementation branch

- Branch: `fix/audit-history-visual-report-auth`
- Pull request: [#274](https://github.com/RacheqlQ/reson8_Audit_Engine/pull/274)
- Scope: Audit History scene assets, account-owned history, protected PDF access, email-confirmation callback, profile upsert, and regression tests.
- This branch is not yet deployed to Render. Render deploys `main` automatically.
- The latest PR head includes the owner-scoped report fix, profile fallback ownership check, and password recovery flow.
- CI is pending on the latest head; the acceptance workflow has started pass 1/5 and the remaining passes are queued. Do not merge until all CI and acceptance checks complete successfully.

## Required acceptance checks before production sign-off

- `GET /v1/auth/config` returns the expected existing Supabase URL and publishable key only.
- `/auth/callback` and `/auth-callback.js` return successfully.
- A new user can sign up with a display name and a public Gmail address after custom SMTP is configured.
- The newest confirmation email opens the Render callback and establishes a valid session.
- A profile row is created with the same UUID as the Auth user and the requested display name.
- The user can sign out, sign in again, and refresh the dashboard without losing the session.
- The dashboard returns only that user's audit records.
- The owner can open their issued Sample/Full PDFs; a different account cannot.
- Anonymous audit access still requires the private audit key.
- Run the full CI suite and production smoke tests. Do not merge while CI is pending or failing.

## Boundaries

- No Page 8/report-renderer changes.
- No report contents may expose dependencies, backend secrets, or internal infrastructure details.
- No new dependencies, database migrations, or workflow edits unless a verified blocker makes one necessary.
- Do not deploy a separate worker or change the Render service target.


## Verified production findings — 2026-12-13

- Comparing the deployed `main` branch with this repair branch confirmed that production does not currently serve `/auth/callback`, `/v1/account/profile`, or `/brain-scene.js`. The page and client code reference these endpoints/assets, so the missing routes explain the failed confirmation callback, incomplete profile setup, and missing animated star/comet/core scene.
- The repair branch adds those routes and the callback page. It also refreshes the browser cache versions for the intake, history, account-auth, callback, and stylesheet assets.
- The existing Supabase project remains the correct target. Render has the expected Supabase environment-variable names configured. No secrets were read or copied.
- Live schema inspection confirmed `profiles.id` matches the Auth user UUID contract and the owner-only RLS policies permit the authenticated profile upsert. The table exists; the separate Data API exposed-schema dashboard setting remains unverified.
- Aggregate Auth inspection found two existing email-confirmed Auth users and no currently unconfirmed users. Recent Auth audit events include repeated-signup attempts and one confirmation request; one confirmation-send event was logged. This supports trying Sign in / Forgot password for an existing account instead of repeatedly creating the same address.
- The live audit database contains 232 jobs: 9 owned and 223 unowned. Among jobs with stored reports, 89 unowned jobs have a private-key hash and are eligible for key-based claiming; 27 unowned report jobs have no private-key hash and must not be assigned to an account without independent proof. The claim UI does not persist private keys.
- Latest CI run 6126 passed the unit suite, build, detector evaluation, responsive Audit History previews, and sample/v2 PDF inspections. The separate five-pass acceptance run was cancelled before completing; a new branch update is being used to obtain a fresh five-pass run. Do not merge until all five passes succeed.
- No production database mutation, migration, new dependency, worker, Render service change, or workflow edit was made.

## Remaining dashboard actions before live Gmail sign-up

The connected Supabase tools do not expose Auth URL/SMTP or Data API dashboard settings. An authorized project owner must verify:

1. Site URL: `https://reson8-audit-engine.onrender.com`.
2. Allowed Redirect URL: `https://reson8-audit-engine.onrender.com/auth/callback`.
3. Data API is enabled and `public` is an exposed schema.
4. Email sign-ups and email confirmations are enabled.
5. A custom SMTP provider is configured for public Gmail delivery. Supabase's default sender is restricted to organization team addresses and has a low project-wide sending limit; custom SMTP is supported on the Free Plan. Keep SMTP credentials in the Supabase Dashboard only.
