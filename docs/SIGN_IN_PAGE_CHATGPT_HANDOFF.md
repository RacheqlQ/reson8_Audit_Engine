# Handoff — Reson8 Sign-In Page (owner-supplied design)

## Purpose

This PR hands over the owner's **exact, supplied sign-in screen design** for ChatGPT to
integrate into the Reson8 Audit Engine. Nothing has been redesigned or reimagined —
the source of truth is the verbatim reference file:

- `docs/reson8_sign_in_reference.html` — the pristine, byte-for-byte copy of the
  owner-supplied `reson8_sign_in.html`. Treat this as the source of truth. Do not
  restyle, re-colour, or "improve" it without the owner's explicit approval.

## Where this branch came from

- Base for this handoff PR: `fix/report-arrangement-section-labelling` (the branch
  that already carries the Connected Audit Records redesign + Supabase auth work).
- The reference design belongs on top of that branch because the sign-in screen
  must integrate with the Supabase auth flow that already exists there.
- The PR for this handoff targets `fix/report-arrangement-section-labelling`.
  Nothing here is merged to `main`. Do not merge to `main` without owner approval.

## What the supplied design contains (do not redesign)

Owner-supplied single-file page (`docs/reson8_sign_in_reference.html`), 2085 lines,
self-contained (Tailwind CDN + inline `<style>` + inline `<script>`). Key elements,
all of which must be preserved exactly:

- Full-screen cosmic background canvas (`#cosmicLoginCanvas`): twinkling stars,
  newborn star flares, drifting asteroids.
- Top bar: `R8` badge + "Reson8 / A&R Intelligence Workstation" lockup and a
  "Neural Engine v4.2 · Online" status chip.
- Split stage (`main.login-main`): left hero column and right glass auth card.
- Left "Cosmic Observatory" column:
  - kicker "AUDIO FORENSICS & CLEARANCE", title "Precision Sonic DNA & Clearance
    Intelligence.", supporting copy, and a 340px `.observatory-card` containing
    `#observatoryCanvas` with a HUD reading `13:8 VENUS–EARTH HARMONIC LOCK` and
    `SONIC DNA WAVE · ACTIVE`.
  - The observatory canvas is the high-fidelity Venus–Earth 8:13 wave animation:
    a 68x34 3D wave mesh, starlight mesh cells, background comets/meteors,
    concentric Earth/Venus orbit rings, up to 240 Earth–Venus chord lines, a
    morphing figure-8 path, and glowing Earth/Venus planets. It is hover-reactive
    (speed + wave boost) and respects `prefers-reduced-motion`. This is the same
    visual language as `public/brain-scene.js` / the intake wave mesh — keep it.
- Right glass auth card (`.auth-card`):
  - `Sign In` / `Request Access` tabs.
  - Work Email + Passphrase fields with show/hide toggle.
  - "Trust this workstation" checkbox and "Forgot passphrase?" link.
  - Primary CTA "Enter Reson8 Workstation" (gradient lime).
  - Security note footer + `.auth-feedback` live status region.
- Footer: TLS 1.3 / SHA-256 fingerprinting copy.
- Responsive: single-column stack at `max-width: 980px`.

## Existing infrastructure to integrate with (already on this branch)

Do **not** duplicate or break these. Reuse them.

- Supabase auth is wired into the plain-HTML app via `public/auth-ui.js` +
  `public/auth-ui.css`. It is a collapsible panel, collapsed by default, mounted
  into any element with `id="authMount"` (currently on `index.html` and
  `audit-history.html`).
- `public/auth-ui.js` loads `@supabase/supabase-js` from CDN, reads config from
  `GET /auth/config`, and implements sign-in, sign-up with
  `emailRedirectTo = <origin>/auth/confirm`, session display, and sign-out.
- Confirmation callback: `public/auth-confirm.html` + `public/auth-confirm.js`
  served at `/auth/confirm`; handles `?code=`, `?token_hash=&type=`, and implicit
  `#access_token=…` sessions, then redirects to `/audit-history?confirmed=1`.
- Server routes in `src/server.ts` already serve: `/auth-ui.js`, `/auth-ui.css`,
  `/auth-confirm`, `/auth-confirm.js`, `/auth/config`, `/v1/profile`, plus public
  pages. Add new static routes there for any new files you introduce.
- `GET /auth/config` returns `{ available, supabaseUrl, anonKey }`; when keys are
  missing the UI must show a clear message rather than failing silently — match
  the pattern in `public/auth-ui.js` (it disables submit and tells the operator to
  set `SUPABASE_ANON_KEY`).
- Migration `supabase/migrations/20261213120000_profile_on_signup.sql` creates a
  `public.profiles` row on signup; `/v1/profile` upserts it.
- Dashboard-only settings the owner must apply manually are documented in
  `docs/SUPABASE_AUTH_SETUP.md` (Site URL, redirect URLs, email template). These
  cannot be changed from this repository — do not attempt to.

## Task for ChatGPT

Integrate the supplied sign-in design as a real, working page. Preserve the exact
visual design; the work is wiring, modularisation, and robustness — not redesign.

1. **Add the page.** Create `public/sign-in.html` using
   `docs/reson8_sign_in_reference.html` as the exact source. Keep every visual
   detail (layout, colours, gradients, copy, canvas animations, HUD text) identical.
2. **Modularise the canvases the same way the brain scene was extracted.** Reuse or
   mirror `public/brain-scene.js` where sensible; otherwise extract the two IIFEs
   (full-screen cosmic background + observatory 3D Venus–Earth wave) verbatim into a
   new shared JS file so the page markup stays clean. Keep the animation code
   byte-for-byte equivalent in behaviour.
3. **Wire the form to real Supabase auth.** Replace the demo `setTimeout`
   "Clearance Granted" behaviour in the reference:
   - Sign In tab -> `supabase.auth.signInWithPassword({ email, password })`, using
     the same config/`emailRedirectTo`/client pattern as `public/auth-ui.js`.
   - Request Access tab -> `supabase.auth.signUp(...)` with
     `options.emailRedirectTo = <origin>/auth/confirm`, then show the
     "check your email" message.
   - Forgot passphrase -> Supabase password recovery (`resetPasswordForEmail`)
     with the same redirect, if supported.
   - On success, redirect to `/audit-history` (or the app root). On error, show the
     message in `#authFeedback`.
   - If `/auth/config` reports unavailable, keep the form visible but show a clear
     message (as `auth-ui.js` does) and disable submit.
4. **Add server routes** in `src/server.ts` for `sign-in.html` and any new JS/CSS
   files (follow the existing `servePublicFile` pattern).
5. **Link it.** Add a "Sign in" entry point from `index.html` and
   `audit-history.html` to `/sign-in` without disturbing the existing collapsible
   account panel (do not remove `#authMount`).
6. **Accessibility & responsiveness.** Verify the tab `role`/`aria-selected`
   toggling, the Show/Hide passphrase toggle, keyboard focus, `prefers-reduced-motion`
   handling already present, and the `<=980px` single-column layout.
7. **Verify.** Run `npm run build` and the targeted tests; open `/sign-in` in a
   browser at desktop and mobile widths and confirm both canvases animate, tabs
   switch, and the messaging is clear with and without Supabase keys.

## Constraints

- Keep changes on a branch; do **not** merge to `main` without owner approval.
- Preserve the exact supplied design. No visual redesign.
- No fabricated metrics, IDs, timestamps, or claims. Evidence-first language.
- Supabase dashboard settings are the owner's manual responsibility.
- Reference file `docs/reson8_sign_in_reference.html` is the pristine source of
  truth — do not edit it; edit the copy under `public/`.

## Deliverables expected from ChatGPT

- `public/sign-in.html` (exact design, real auth)
- any extracted canvas/auth JS + CSS files
- new static routes in `src/server.ts`
- links from index + audit-history
- build/test output and a short note of what was verified
