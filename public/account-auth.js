const SESSION_KEY = "reson8.account.session.v1";
const AUTH_APP_ORIGIN = "https://reson8-audit-engine.onrender.com";
let projectConfigPromise;
let refreshPromise;

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
  catch { return null; }
}

function writeSession(session) {
  try {
    if (session?.access_token && session?.refresh_token) {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        ...session,
        expires_at: Date.now() + Number(session.expires_in || 3600) * 1000,
      }));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch { /* The current page can still complete an in-memory flow. */ }
}

function safeNextPath(value, fallback = "/") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return fallback;
  try {
    const target = new URL(value, window.location.origin);
    if (target.origin !== window.location.origin) return fallback;
    return target.pathname + target.search + target.hash;
  } catch { return fallback; }
}

function returnPath() {
  const requested = new URLSearchParams(window.location.search).get("returnTo");
  return safeNextPath(requested, "/");
}

function authCallbackUrl() {
  const url = new URL("/auth/callback", AUTH_APP_ORIGIN);
  url.searchParams.set("next", returnPath());
  return url.toString();
}

function redirectToCallback(path) {
  return path + "?redirect_to=" + encodeURIComponent(authCallbackUrl());
}

async function projectConfig() {
  if (!projectConfigPromise) {
    projectConfigPromise = fetch("/v1/auth/config", { cache: "no-store" }).then(async response => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Account access is not configured.");
      return payload;
    });
  }
  return projectConfigPromise;
}

async function authRequest(path, body, token, method = "POST") {
  const config = await projectConfig();
  const headers = { "Content-Type": "application/json", apikey: config.publishableKey };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(config.url.replace(/\/$/, "") + "/auth/v1/" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.msg || payload.message || payload.error_description || payload.error || "Account request failed.");
  }
  return payload;
}

export async function getAccountAccessToken() {
  const session = readSession();
  if (!session?.access_token) return null;
  if (Number(session.expires_at || 0) > Date.now() + 60000) return session.access_token;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const refreshed = await authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
        writeSession(refreshed);
        return refreshed.access_token || null;
      } catch {
        writeSession(null);
        return null;
      }
    })();
  }
  try { return await refreshPromise; }
  finally { refreshPromise = null; }
}

export async function accountFetch(url, options = {}) {
  const token = await getAccountAccessToken();
  if (!token) throw new Error("Sign in to open your saved audit reports.");
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", "Bearer " + token);
  return fetch(url, { ...options, headers, cache: options.cache || "no-store" });
}

function announce(session) {
  window.dispatchEvent(new CustomEvent("reson8:accountchange", {
    detail: { signedIn: Boolean(session?.access_token), email: session?.user?.email || session?.email || "" },
  }));
}

function showAccountMessage(message) {
  const node = document.querySelector("#accountMessage");
  if (node) node.textContent = message;
}

export function initAccountAccess() {
  const root = document.querySelector("#accountAccess");
  if (!root) return;
  const form = root.querySelector("#accountForm");
  const email = root.querySelector("#accountEmail");
  const password = root.querySelector("#accountPassword");
  const submit = root.querySelector("#accountSubmit");
  const message = root.querySelector("#accountMessage");
  const signedOut = root.querySelector("#accountSignedOut");
  const signedIn = root.querySelector("#accountSignedIn");
  const identity = root.querySelector("#accountIdentity");
  const signOut = root.querySelector("#accountSignOut");
  const resend = root.querySelector("#accountResend");
  const recovery = root.querySelector("#accountRecovery");
  const claimForm = root.querySelector("#claimAuditForm");
  const claimId = root.querySelector("#claimAuditId");
  const claimKey = root.querySelector("#claimAuditKey");
  const claimMessage = root.querySelector("#claimAuditMessage");
  const modeButtons = [...root.querySelectorAll("[data-account-mode]")];
  let mode = "signup";

  function showMessage(value) { if (message) message.textContent = value; }
  function setMode(next, clearMessage = true) {
    mode = next;
    modeButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.accountMode === mode)));
    submit.textContent = mode === "signup" ? "Create account" : "Sign in";
    password.autocomplete = mode === "signup" ? "new-password" : "current-password";
    password.minLength = mode === "signup" ? 8 : 1;
    if (clearMessage) showMessage("");
  }

  async function refreshView() {
    const token = await getAccountAccessToken();
    const session = readSession();
    signedOut.hidden = Boolean(token);
    signedIn.hidden = !token;
    if (token && identity) identity.textContent = session?.user?.email || session?.email || "Signed in";
    announce(token ? session : null);
  }

  async function sendRecoveryRequest(kind) {
    const address = email.value.trim();
    if (!address) {
      showMessage("Enter your Gmail address first.");
      email.focus();
      return;
    }
    resend.disabled = true;
    recovery.disabled = true;
    try {
      if (kind === "confirmation") {
        await authRequest(redirectToCallback("resend"), { type: "signup", email: address });
        showMessage("If this account still needs confirmation, a fresh link has been requested. Check Inbox and Spam. If it is already confirmed, use Sign in or Forgot password.");
      } else {
        await authRequest(redirectToCallback("recover"), { email: address });
        showMessage("If an account exists for this address, a password-reset link has been requested. Check Inbox and Spam.");
      }
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to request account email.");
    } finally {
      resend.disabled = false;
      recovery.disabled = false;
    }
  }

  modeButtons.forEach(button => button.addEventListener("click", () => setMode(button.dataset.accountMode)));
  form?.addEventListener("submit", async event => {
    event.preventDefault();
    const address = email.value.trim();
    const secret = password.value;
    if (!address || !secret) { showMessage("Enter your email and password."); return; }
    if (mode === "signup" && secret.length < 8) { showMessage("Use a password with at least 8 characters."); return; }

    submit.disabled = true;
    showMessage(mode === "signup" ? "Creating your account…" : "Signing in…");
    try {
      const payload = mode === "signup"
        ? await authRequest(redirectToCallback("signup"), { email: address, password: secret })
        : await authRequest("token?grant_type=password", { email: address, password: secret });

      if (payload.access_token) {
        writeSession(payload);
        await refreshView();
        showMessage(mode === "signup" ? "Your account is ready." : "You are signed in. Your saved audit library is available.");
        const next = returnPath();
        if (next !== "/" && window.location.pathname === "/") window.location.assign(next);
      } else if (mode === "signup" && Array.isArray(payload.user?.identities) && payload.user.identities.length === 0) {
        setMode("signin", false);
        showMessage("An account already exists for this address. A repeated sign-up does not send another confirmation email. Sign in, use Forgot password, or request a confirmation link if the account is still unconfirmed.");
      } else {
        setMode("signin", false);
        showMessage("Account request received. Check your email for the confirmation link. If it does not arrive, use Resend confirmation email.");
      }
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to complete account request.");
    } finally {
      submit.disabled = false;
    }
  });

  claimForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const jobId = claimId.value.trim();
    const accessKey = claimKey.value;
    if (!jobId || !accessKey) {
      if (claimMessage) claimMessage.textContent = "Enter the audit reference and its private key.";
      return;
    }
    const claimButton = claimForm.querySelector('button[type="submit"]');
    claimButton.disabled = true;
    if (claimMessage) claimMessage.textContent = "Adding your audit to this account…";
    try {
      const response = await accountFetch("/v1/account/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, accessKey }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || "Unable to add this audit.");
      claimForm.reset();
      if (claimMessage) claimMessage.textContent = "Audit added. Open Audit History to access its available reports.";
    } catch (error) {
      if (claimMessage) claimMessage.textContent = error instanceof Error ? error.message : "Unable to add this audit.";
    } finally {
      claimButton.disabled = false;
    }
  });

  resend?.addEventListener("click", () => sendRecoveryRequest("confirmation"));
  recovery?.addEventListener("click", () => sendRecoveryRequest("recovery"));
  signOut?.addEventListener("click", async () => {
    try {
      const token = await getAccountAccessToken();
      if (token) await authRequest("logout", {}, token);
    } catch { /* Local sign-out still clears an expired remote session. */ }
    writeSession(null);
    await refreshView();
    showMessage("You have signed out.");
  });

  setMode("signup");
  refreshView();
}

export function initAuthCallback() {
  const root = document.querySelector("[data-auth-callback]");
  if (!root) return;
  const message = root.querySelector("#authCallbackMessage");
  const recoveryForm = root.querySelector("#recoveryForm");
  const recoveryPassword = root.querySelector("#recoveryPassword");
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const type = params.get("type") || new URLSearchParams(window.location.search).get("type") || "";
  const errorDescription = params.get("error_description") || new URLSearchParams(window.location.search).get("error_description");

  const next = safeNextPath(new URLSearchParams(window.location.search).get("next"), "/");
  if (errorDescription) {
    if (message) message.textContent = "This confirmation link is invalid or has expired. Return to account access and request a fresh email.";
    return;
  }
  if (!accessToken || !refreshToken) {
    if (message) message.textContent = "The confirmation link did not contain a valid session. Return to account access and request a fresh link.";
    return;
  }

  writeSession({ access_token: accessToken, refresh_token: refreshToken, expires_in: params.get("expires_in") || 3600, token_type: params.get("token_type") || "bearer" });
  history.replaceState({}, document.title, window.location.pathname + window.location.search);

  if (type === "recovery") {
    if (message) message.textContent = "Your recovery link is valid. Choose a new password below.";
    if (recoveryForm) recoveryForm.hidden = false;
    recoveryForm?.addEventListener("submit", async event => {
      event.preventDefault();
      const password = recoveryPassword.value;
      if (password.length < 8) { if (message) message.textContent = "Use a password with at least 8 characters."; return; }
      const button = recoveryForm.querySelector("button");
      button.disabled = true;
      try {
        await authRequest("user", { password }, accessToken, "PUT");
        writeSession(null);
        recoveryForm.hidden = true;
        if (message) message.textContent = "Password updated. Return to Reson8 and sign in with your new password.";
      } catch (error) {
        if (message) message.textContent = error instanceof Error ? error.message : "Unable to update your password.";
      } finally { button.disabled = false; }
    });
    return;
  }

  if (message) message.textContent = "Email confirmed successfully. Your account is ready; opening Reson8…";
  window.setTimeout(() => window.location.replace(next), 900);
}

initAccountAccess();
initAuthCallback();
