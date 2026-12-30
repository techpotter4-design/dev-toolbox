/* UQVARETHI TECH — sign-in, session restore and PWA installation. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const USER_HOME = "/dashboard.html";
  const ADMIN_HOME = "/admin.html";
  const $ = id => document.getElementById(id);

  let supabaseClient = null;
  let routing = false;
  let installPrompt = null;

  const notice = $("notice");
  const authOptions = $("authOptions");
  const emailForm = $("emailForm");
  const emailInput = $("emailInput");
  const emailSubmit = $("emailSubmit");
  const installBtn = $("installBtn");
  const installHint = $("installHint");

  function client() {
    if (supabaseClient) return supabaseClient;
    if (!window.supabase?.createClient) {
      throw new Error("Authentication could not load. Check your connection and try again.");
    }
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
        storage: window.localStorage
      }
    });
    return supabaseClient;
  }

  function showMessage(text, type = "error") {
    notice.textContent = text;
    notice.dataset.type = type;
    notice.hidden = false;
  }

  function clearMessage() {
    notice.textContent = "";
    notice.hidden = true;
    delete notice.dataset.type;
  }

  async function destination(user) {
    const { data, error } = await client().rpc("payment_is_admin", {
      p_user_id: user.id
    });
    if (error) {
      throw new Error("Signed in, but account access could not be verified. " + error.message);
    }
    return data === true ? ADMIN_HOME : USER_HOME;
  }

  async function route(user) {
    if (!user || routing) return;
    routing = true;
    try {
      const target = await destination(user);
      if (location.pathname !== target) location.replace(target);
    } catch (error) {
      routing = false;
      showMessage(error.message || "We could not open your workspace. Please try again.");
    }
  }

  async function oauth(provider) {
    clearMessage();
    const buttons = [$("googleBtn"), $("githubBtn"), $("emailBtn")];
    buttons.forEach(button => button.disabled = true);
    try {
      const { error } = await client().auth.signInWithOAuth({
        provider,
        options: { redirectTo: new URL("/", location.origin).href }
      });
      if (error) throw error;
    } catch (error) {
      showMessage(error.message || provider + " sign-in could not start.");
      buttons.forEach(button => button.disabled = false);
    }
  }

  function showEmail() {
    clearMessage();
    authOptions.hidden = true;
    emailForm.hidden = false;
    emailInput.focus();
  }

  function hideEmail() {
    clearMessage();
    emailForm.hidden = true;
    authOptions.hidden = false;
    emailInput.value = "";
  }

  async function sendMagicLink(email) {
    const { error } = await client().auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: new URL("/", location.origin).href
      }
    });
    if (error) throw error;
    showMessage("Check your inbox and open the secure sign-in link to continue to UQVARETHI TECH.", "success");
    emailSubmit.textContent = "Send link again";
  }

  $("emailBtn").addEventListener("click", showEmail);
  $("emailBack").addEventListener("click", hideEmail);
  $("googleBtn").addEventListener("click", () => oauth("google"));
  $("githubBtn").addEventListener("click", () => oauth("github"));

  emailForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();
    const email = emailInput.value.trim();
    if (!emailInput.checkValidity()) {
      showMessage("Enter a valid email address.");
      emailInput.focus();
      return;
    }
    emailSubmit.disabled = true;
    emailSubmit.textContent = "Sending link…";
    try {
      await sendMagicLink(email);
    } catch (error) {
      showMessage(error.message || "We could not send the sign-in link.");
    } finally {
      emailSubmit.disabled = false;
      if (notice.dataset.type !== "success") emailSubmit.textContent = "Send sign-in link";
    }
  });

  // Restore an existing Supabase session without asking the user to sign in again.
  (async () => {
    try {
      const { data, error } = await client().auth.getSession();
      if (error) throw error;
      if (data.session?.user) {
        const { data: userData, error: userError } = await client().auth.getUser();
        if (userError) throw userError;
        if (userData.user) await route(userData.user);
      }
    } catch (error) {
      console.error("Session restore:", error);
      showMessage(error.message || "Could not restore your saved session. Please sign in again.");
    }
  })();

  client().auth.onAuthStateChange((event, session) => {
    if (session?.user && ["SIGNED_IN", "TOKEN_REFRESHED", "INITIAL_SESSION"].includes(event)) {
      Promise.resolve().then(() => route(session.user));
    }
    if (event === "SIGNED_OUT") routing = false;
  });

  // Keep the install tag visible whenever the app is not already installed.
  const standalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true;

  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

  function hideInstall() {
    installBtn.hidden = true;
    installHint.hidden = true;
  }

  function showInstall() {
    if (!standalone()) installBtn.hidden = false;
  }

  if (standalone()) {
    hideInstall();
  } else {
    // Do not hide the install control while waiting for Chrome's install event.
    showInstall();
  }

  window.addEventListener("beforeinstallprompt", event => {
    if (standalone()) return;
    event.preventDefault();
    installPrompt = event;
    showInstall();
  });

  installBtn.addEventListener("click", async () => {
    if (standalone()) {
      hideInstall();
      return;
    }

    if (installPrompt) {
      installBtn.disabled = true;
      try {
        installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice?.outcome === "accepted") hideInstall();
      } catch (error) {
        showMessage("Installation could not be started. Try your browser's install option.");
      } finally {
        installPrompt = null;
        installBtn.disabled = false;
      }
      return;
    }

    if (isIOS()) {
      installHint.innerHTML = 'To install, tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.';
    } else {
      installHint.innerHTML = 'Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.';
    }
    installHint.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    hideInstall();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && standalone()) hideInstall();
  });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" })
        .catch(error => console.warn("Service worker registration:", error));
    });
  }
})();
