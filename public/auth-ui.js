/**
 * Collapsible Supabase account panel. Collapsed by default on every page.
 * Loads the Supabase browser client from CDN so the plain-HTML app needs no bundler.
 * Email confirmation clicks are handled by /auth/confirm (auth-confirm.js).
 */

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";
const REDIRECT_PATH = "/auth/confirm";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded === "true") return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => { script.dataset.loaded = "true"; resolve(); };
    script.onerror = () => reject(new Error("Unable to load Supabase client"));
    document.head.appendChild(script);
  });
}

function panelMarkup() {
  return `
    <button class="auth-trigger" type="button" aria-expanded="false" aria-controls="authPanelBody">
      <span class="auth-dot"></span><span class="auth-label">Account</span><span class="auth-caret">⌄</span>
    </button>
    <div class="auth-panel" id="authPanelBody" hidden>
      <h3>Your account</h3>
      <p class="auth-sub">Sign in to link audits to your profile. Email sign-up requires confirmation.</p>
      <div class="auth-session" id="authSession" hidden></div>
      <button class="auth-signout" type="button" id="authSignOut" hidden>Sign out</button>
      <div id="authFormWrap">
        <div class="auth-tabs" role="tablist">
          <button class="auth-tab" type="button" role="tab" aria-selected="true" data-auth-mode="signin">Sign in</button>
          <button class="auth-tab" type="button" role="tab" aria-selected="false" data-auth-mode="signup">Create profile</button>
        </div>
        <form id="authForm" novalidate>
          <label for="authEmail">Email</label>
          <input id="authEmail" type="email" autocomplete="email" required />
          <label for="authPassword">Password</label>
          <input id="authPassword" type="password" autocomplete="current-password" required minlength="6" />
          <button class="auth-submit" type="submit" id="authSubmit">Sign in</button>
        </form>
      </div>
      <p class="auth-msg" id="authMsg" role="status" aria-live="polite"></p>
    </div>`;
}

async function initAuthUI() {
  const mount = document.getElementById("authMount");
  if (!mount) return;
  mount.classList.add("auth-ui");
  mount.innerHTML = panelMarkup();

  const trigger = mount.querySelector(".auth-trigger");
  const panel = mount.querySelector(".auth-panel");
  const label = mount.querySelector(".auth-label");
  const sessionBox = mount.querySelector("#authSession");
  const signOutBtn = mount.querySelector("#authSignOut");
  const formWrap = mount.querySelector("#authFormWrap");
  const form = mount.querySelector("#authForm");
  const submit = mount.querySelector("#authSubmit");
  const msg = mount.querySelector("#authMsg");
  const tabs = Array.from(mount.querySelectorAll(".auth-tab"));

  const setMessage = (text, kind = "info") => {
    msg.textContent = text;
    msg.dataset.kind = kind;
  };

  // Collapsed by default: only open on explicit user click.
  trigger.addEventListener("click", () => {
    const open = trigger.getAttribute("aria-expanded") === "true";
    trigger.setAttribute("aria-expanded", open ? "false" : "true");
    panel.hidden = open;
  });
  document.addEventListener("click", (e) => {
    if (!mount.contains(e.target) && trigger.getAttribute("aria-expanded") === "true") {
      trigger.setAttribute("aria-expanded", "false");
      panel.hidden = true;
    }
  });

  let mode = "signin";
  tabs.forEach((tab) => tab.addEventListener("click", () => {
    mode = tab.dataset.authMode;
    tabs.forEach((t) => t.setAttribute("aria-selected", t === tab ? "true" : "false"));
    submit.textContent = mode === "signup" ? "Create profile" : "Sign in";
    mount.querySelector("#authPassword").autocomplete = mode === "signup" ? "new-password" : "current-password";
    setMessage("");
  }));

  let config;
  try {
    const res = await fetch("/auth/config");
    config = await res.json();
  } catch { config = { available: false }; }

  if (!config.available) {
    submit.disabled = true;
    setMessage("Account sign-in is not configured on this deployment. Ask the operator to set SUPABASE_ANON_KEY.", "error");
    return;
  }

  await loadScript(SUPABASE_CDN);
  const supabase = window.supabase.createClient(config.supabaseUrl, config.anonKey, {
    auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
  });
  window.__reson8Supabase = supabase;

  const showSession = (session) => {
    const user = session?.user;
    if (user) {
      label.textContent = user.email || "Signed in";
      trigger.dataset.signedIn = "true";
      sessionBox.hidden = false;
      sessionBox.innerHTML = `Signed in as <strong>${user.email ? String(user.email).replace(/[&<>]/g, "") : "account"}</strong>`;
      formWrap.hidden = true;
      signOutBtn.hidden = false;
    } else {
      label.textContent = "Account";
      trigger.dataset.signedIn = "false";
      sessionBox.hidden = true;
      formWrap.hidden = false;
      signOutBtn.hidden = true;
    }
  };

  const { data: initial } = await supabase.auth.getSession();
  showSession(initial?.session);
  supabase.auth.onAuthStateChange((_event, session) => showSession(session));

  signOutBtn.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    setMessage(error ? `Sign out failed: ${error.message}` : "Signed out.", error ? "error" : "success");
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = mount.querySelector("#authEmail").value.trim();
    const password = mount.querySelector("#authPassword").value;
    if (!email || !password) { setMessage("Enter an email and password.", "error"); return; }
    submit.disabled = true;

    try {
      if (mode === "signup") {
        const redirectTo = new URL(REDIRECT_PATH, window.location.origin).toString();
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: redirectTo, data: { source: "reson8-audit-engine" } },
        });
        if (error) throw error;
        if (data?.user && !data.session) {
          setMessage("Check your email and click the confirmation link to activate the profile. This panel stays closed until you return.", "success");
        } else {
          setMessage("Profile created and signed in.", "success");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setMessage("Signed in.", "success");
      }
    } catch (error) {
      setMessage(error?.message || "Authentication failed.", "error");
    } finally {
      submit.disabled = false;
    }
  });
}

initAuthUI();
