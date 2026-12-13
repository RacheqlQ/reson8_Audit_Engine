# Supabase email confirmation — required dashboard settings

The code side is implemented (`/auth/config`, `/auth/confirm`, `/v1/profile`,
the collapsible account panel, and a profile-on-signup migration). Three
settings live in the Supabase dashboard and must be set by the project owner;
they cannot be changed from this repository.

## Why the confirmation link failed before
A sign-up confirmation link only works when its destination is (a) generated
as the app's `/auth/confirm` URL and (b) allow-listed in Supabase. Without both,
Supabase redirects to a default/localhost URL or shows an invalid-link page,
and no `public.profiles` row is created.

## 1. Apply the migration
Run `supabase/migrations/20261213120000_profile_on_signup.sql` in the SQL
editor (or `supabase db push`). It creates a trigger on `auth.users` that
inserts a `public.profiles` row for every new user and backfills existing
users. This is what makes profile creation reliable even if a browser callback
is missed.

## 2. Auth → URL Configuration
- **Site URL** = the deployed app origin, e.g. `https://reson8-audit-engine.onrender.com`
  (must be exact; no trailing path).
- **Redirect URLs** — add all of these:
  - `<origin>/auth/confirm`
  - `<origin>/auth/confirm?*`
  - `<origin>/audit-history`
- For local testing add `http://localhost:10000/auth/confirm` and
  `http://localhost:10000/auth/confirm?*`.

The origin is whatever host serves this app. If the host changes, update these.

## 3. Auth → Email Templates → Confirm signup
Keep Supabase's template, but make sure the confirmation link points to the
redirect URL, e.g.:

```
<a href="{{ .RedirectToURL }}">Confirm your email</a>
```

The browser passes `emailRedirectTo = <origin>/auth/confirm` when signing up,
so `{{ .RedirectToURL }}` resolves to that URL. Anchoring the link here routes
the click to our callback page, which exchanges the code / verifies the token,
creates the profile and redirects to `/audit-history?confirmed=1`.

## 4. Deploy env vars
In Render (and locally in `.env`), set:
- `SUPABASE_URL` — project URL (already set)
- `SUPABASE_SECRET_KEY` — service-role key (already set, never exposed)
- `SUPABASE_ANON_KEY` — the project's anon/publishable key (new; safe for browser)

The browser never receives the secret key. `/auth/config` returns only the URL
and anon key.

## Verify end to end
1. Open the app, expand the collapsed **Account** panel, choose **Create profile**.
2. Submit an email/password → "Check your email" message appears.
3. Open the confirmation email and click the link → `/auth/confirm` shows
   "Email confirmed" and redirects to audit history.
4. In Supabase → Table Editor → `profiles`, a row with that user's id exists.
5. Reopen the Account panel on the app → it shows the signed-in email.

If the link still fails, open the browser console on `/auth/confirm`: the page
reports the exact Supabase error (invalid token hash, code exchange failure,
or redirect not allowed). A "redirect not allowed" error means step 2 was not
saved correctly.
