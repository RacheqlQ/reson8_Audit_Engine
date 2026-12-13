import { ensureAccountProfile, getAccountAccessToken, persistAccountSession } from "./account-auth.js?v=20261213-4";

const message = document.getElementById("authCallbackMessage");
const resetForm = document.getElementById("passwordResetForm");
const title = document.getElementById("authCallbackTitle");
const newPassword = document.getElementById("newAccountPassword");
const confirmPassword = document.getElementById("confirmAccountPassword");
function show(value) { if (message) message.textContent = value; }

function showPasswordReset(config) {
  if (title) title.textContent = "Choose a new password";
  if (resetForm) resetForm.hidden = false;
  show("Your account is verified. Choose a new password to restore access.");
  resetForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = newPassword?.value || "";
    const confirmation = confirmPassword?.value || "";
    if (password.length < 8) { show("Use a password with at least 8 characters."); return; }
    if (password !== confirmation) { show("The passwords do not match. Please try again."); return; }
    const submit = resetForm.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    show("Updating your password…");
    try {
      const token = await getAccountAccessToken();
      if (!token) throw new Error("Your recovery session has expired. Request a new password-reset email.");
      const response = await fetch(config.url.replace(/\/$/, "") + "/auth/v1/user", {
        method: "PUT",
        headers: {
          apikey: config.publishableKey,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.msg || payload.message || "Unable to update your password.");
      await ensureAccountProfile(payload.user_metadata?.full_name || payload.user_metadata?.name || "");
      show("Password updated. Opening your audit library…");
      window.location.replace("/audit-history");
    } catch (error) {
      show(error instanceof Error ? error.message : "Unable to update your password.");
    } finally {
      if (submit) submit.disabled = false;
    }
  }, { once: true });
}

async function completeConfirmation() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(window.location.search);
  const error = hash.get("error_description") || query.get("error_description") || hash.get("error") || query.get("error");
  if (error) throw new Error(error);

  const recoveryFlow = hash.get("type") === "recovery" || query.get("flow") === "recovery";
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  let confirmedUser = null;

  const configResponse = await fetch("/v1/auth/config", { cache: "no-store" });
  const config = await configResponse.json().catch(() => ({}));
  if (!configResponse.ok || !config.url || !config.publishableKey) {
    throw new Error(config.message || "Account sign-in is temporarily unavailable.");
  }

  if (accessToken && refreshToken) {
    const userResponse = await fetch(config.url.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: config.publishableKey, Authorization: "Bearer " + accessToken },
      cache: "no-store",
    });
    const user = await userResponse.json().catch(() => ({}));
    if (!userResponse.ok || !user.id) {
      throw new Error("The account link could not be verified. Request a new link and use the newest message.");
    }
    confirmedUser = user;
    persistAccountSession({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: Number(hash.get("expires_in") || 3600),
      token_type: hash.get("token_type") || "bearer",
      user,
    });
  } else if (!recoveryFlow || !(await getAccountAccessToken())) {
    throw new Error("This account link is invalid or has expired. Request a new link and use the newest message.");
  }

  // Remove one-time credentials from the visible URL while retaining the recovery view on refresh.
  window.history.replaceState({}, document.title, recoveryFlow ? "/auth/callback?flow=recovery" : "/auth/callback");
  if (recoveryFlow) {
    showPasswordReset(config);
    return;
  }

  await ensureAccountProfile(confirmedUser?.user_metadata?.full_name || confirmedUser?.user_metadata?.name || "");
  if (title) title.textContent = "Email confirmed";
  show("Email confirmed. Opening your audit library…");
  window.location.replace("/audit-history");
}

completeConfirmation().catch((error) => {
  show(error instanceof Error ? error.message : "Unable to complete account confirmation.");
});
