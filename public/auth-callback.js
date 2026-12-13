import { ensureAccountProfile, persistAccountSession } from "./account-auth.js?v=20261213-3";

const message = document.getElementById("authCallbackMessage");
function show(value) { if (message) message.textContent = value; }

async function completeConfirmation() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(window.location.search);
  const error = hash.get("error_description") || query.get("error_description") || hash.get("error") || query.get("error");
  if (error) throw new Error(decodeURIComponent(error.replace(/\+/g, " ")));

  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (!accessToken || !refreshToken) {
    throw new Error("The confirmation link did not return a sign-in session. Request a new confirmation email, then use the link from the newest message.");
  }

  const configResponse = await fetch("/v1/auth/config", { cache: "no-store" });
  const config = await configResponse.json().catch(() => ({}));
  if (!configResponse.ok || !config.url || !config.publishableKey) {
    throw new Error(config.message || "Account sign-in is temporarily unavailable.");
  }

  const userResponse = await fetch(config.url.replace(/\/$/, "") + "/auth/v1/user", {
    headers: { apikey: config.publishableKey, Authorization: "Bearer " + accessToken },
    cache: "no-store",
  });
  const user = await userResponse.json().catch(() => ({}));
  if (!userResponse.ok || !user.id) {
    throw new Error("Email confirmation could not be verified. Request a new confirmation email and try again.");
  }

  persistAccountSession({
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: Number(hash.get("expires_in") || 3600),
    token_type: hash.get("token_type") || "bearer",
    user,
  });

  await ensureAccountProfile(user.user_metadata?.full_name || user.user_metadata?.name || "");

  // Remove the one-time credentials from the visible URL before navigating away.
  window.history.replaceState({}, document.title, "/auth/callback");
  show("Email confirmed. Opening your audit library…");
  window.location.replace("/audit-history");
}

completeConfirmation().catch((error) => {
  show(error instanceof Error ? error.message : "Unable to complete account confirmation.");
});
