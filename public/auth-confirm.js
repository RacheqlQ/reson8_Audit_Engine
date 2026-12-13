/**
 * Supabase email-confirmation callback.
 * Handles all three link shapes Supabase can send:
 *   1. PKCE:        ?code=...
 *   2. token hash:  ?token_hash=...&type=email|signup|invite|recovery
 *   3. implicit:    #access_token=...&refresh_token=...
 * After a session is established it calls /v1/profile so a profiles row exists,
 * then redirects to the audit history page with a confirmed flag.
 */
const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Unable to load Supabase client"));
    document.head.appendChild(script);
  });
}

function parseHash() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return {
    accessToken: params.get("access_token"),
    refreshToken: params.get("refresh_token"),
    error: params.get("error_description") || params.get("error"),
  };
}

const state = document.getElementById("confirmState");
const title = document.getElementById("confirmTitle");
function setState(text, kind) { if (state) { state.textContent = text; state.dataset.kind = kind; } }

async function main() {
  let config;
  try {
    const res = await fetch("/auth/config");
    config = await res.json();
  } catch { config = { available: false }; }
  if (!config.available) { setState("Account sign-in is not configured on this deployment.", "error"); return; }

  await loadScript(SUPABASE_CDN);
  const supabase = window.supabase.createClient(config.supabaseUrl, config.anonKey, {
    auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
  });

  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const linkError = url.searchParams.get("error_description") || url.searchParams.get("error");
  const hash = parseHash();

  let session = null;
  let errorMessage = null;

  if (linkError || hash.error) {
    errorMessage = linkError || hash.error;
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    session = data?.session ?? null;
    errorMessage = error?.message ?? null;
  } else if (tokenHash) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type || "email" });
    session = data?.session ?? null;
    errorMessage = error?.message ?? null;
  } else if (hash.accessToken) {
    const { data, error } = await supabase.auth.setSession({ access_token: hash.accessToken, refresh_token: hash.refreshToken || "" });
    session = data?.session ?? null;
    errorMessage = error?.message ?? null;
  } else {
    const { data } = await supabase.auth.getSession();
    session = data?.session ?? null;
  }

  if (errorMessage || !session?.access_token) {
    if (title) title.textContent = "Confirmation could not be completed";
    setState(errorMessage || "No active session was returned by the confirmation link. Request a new confirmation email.", "error");
    return;
  }

  // Defensive profile creation; the DB trigger is the primary path.
  try {
    const res = await fetch("/v1/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) throw new Error("Profile creation was rejected");
  } catch (error) {
    if (title) title.textContent = "Signed in — profile sync pending";
    setState("Your email is confirmed and you are signed in. The profile row could not be created automatically; reopening the account panel will retry.", "error");
    setTimeout(() => { window.location.replace("/audit-history?confirmed=1"); }, 2500);
    return;
  }

  if (title) title.textContent = "Email confirmed";
  setState("Profile created. Redirecting to audit history…", "success");
  window.location.replace("/audit-history?confirmed=1");
}

main().catch((error) => {
  if (title) title.textContent = "Confirmation could not be completed";
  setState(error?.message || "Unexpected error during confirmation.", "error");
});
