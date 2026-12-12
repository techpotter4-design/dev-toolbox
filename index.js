/* DEVTOOLBOX authentication and role-aware routing */
(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const USER_HOME = "dashboard.html";
  const ADMIN_HOME = "admin.html";
  const $ = (s) => document.querySelector(s);
  let supabaseClient;
  let pendingEmail = "";

  const loginForm = $("#loginForm");
  const signupForm = $("#signupForm");
  const verifyPanel = $("#verificationPanel");
  const message = $("#authMessage");
  const socialArea = $("#socialArea");
  const switchLine = $("#switchLine");

  function client() {
    if (!window.supabase?.createClient) {
      throw new Error("Supabase did not load. Check your connection and refresh.");
    }
    return supabaseClient ||= window.supabase.createClient(
      SUPABASE_URL, SUPABASE_KEY,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
    );
  }

  function tell(text, type = "error") {
    if (!message) return;
    message.textContent = text;
    message.className = `message ${type}`;
    message.hidden = false;
  }
  function clearMessage() {
    if (!message) return;
    message.hidden = true;
    message.textContent = "";
    message.className = "message";
  }
  function busy(button, state, label) {
    if (!button) return;
    button.disabled = state;
    const span = button.querySelector("span");
    if (span) span.textContent = state ? "Please wait…" : label;
    else button.textContent = state ? "Please wait…" : label;
  }
  function callbackUrl() {
    return new URL("index.html", window.location.href).href;
  }
  function isVerified(user) {
    return Boolean(user?.email_confirmed_at || user?.confirmed_at);
  }

  // Role decision is always made by Supabase, never by browser-stored role data.
  async function destinationFor(user) {
    if (!user?.id) return USER_HOME;
    const { data, error } = await client().rpc("payment_is_admin", {
      p_user_id: user.id
    });
    if (error) throw new Error(`Could not verify administrator access: ${error.message}`);
    return data === true ? ADMIN_HOME : USER_HOME;
  }
  async function routeUser(user) {
    window.location.replace(await destinationFor(user));
  }

  function updateSwitch(mode) {
    if (!switchLine) return;
    if (mode === "login") {
      switchLine.innerHTML = 'New to DEVTOOLBOX? <button id="switchSignup" type="button">Create an account</button>';
      $("#switchSignup")?.addEventListener("click", () => setMode("signup"));
    } else {
      switchLine.innerHTML = 'Already registered? <button id="switchLogin" type="button">Sign in</button>';
      $("#switchLogin")?.addEventListener("click", () => setMode("login"));
    }
  }
  function setMode(mode) {
    const login = mode === "login";
    clearMessage();
    if (verifyPanel) verifyPanel.hidden = true;
    if (loginForm) loginForm.hidden = !login;
    if (signupForm) signupForm.hidden = login;
    if (socialArea) socialArea.hidden = false;
    if (switchLine) switchLine.hidden = false;
    $("#loginTab")?.classList.toggle("active", login);
    $("#signupTab")?.classList.toggle("active", !login);
    $("#loginTab")?.setAttribute("aria-selected", String(login));
    $("#signupTab")?.setAttribute("aria-selected", String(!login));
    if ($("#headingTitle")) $("#headingTitle").textContent = login ? "Welcome back." : "Create your account.";
    if ($("#headingText")) $("#headingText").textContent = login
      ? "Sign in to access your developer tools and workspace."
      : "Set up your developer identity and get started.";
    updateSwitch(mode);
  }
  function showVerification(email, notice) {
    pendingEmail = email;
    clearMessage();
    if (loginForm) loginForm.hidden = true;
    if (signupForm) signupForm.hidden = true;
    if (verifyPanel) verifyPanel.hidden = false;
    if (socialArea) socialArea.hidden = true;
    if (switchLine) switchLine.hidden = true;
    if ($("#headingTitle")) $("#headingTitle").textContent = "Verify your email.";
    if ($("#headingText")) $("#headingText").textContent = "One more step before your workspace is ready.";
    if ($("#verificationEmail")) $("#verificationEmail").textContent = email;
    if (notice) tell(notice, "success");
  }

  $("#loginTab")?.addEventListener("click", () => setMode("login"));
  $("#signupTab")?.addEventListener("click", () => setMode("signup"));
  $("#switchSignup")?.addEventListener("click", () => setMode("signup"));
  $("#backToLoginButton")?.addEventListener("click", () => setMode("login"));

  document.querySelectorAll("[data-password]").forEach(button => {
    button.addEventListener("click", () => {
      const field = document.getElementById(button.dataset.password);
      if (!field) return;
      const reveal = field.type === "password";
      field.type = reveal ? "text" : "password";
      button.textContent = reveal ? "Hide" : "Show";
    });
  });

  $("#themeToggle")?.addEventListener("click", () => {
    const light = document.body.classList.toggle("light");
    try { localStorage.setItem("devtoolbox-theme", light ? "light" : "dark"); } catch {}
  });
  try {
    if (localStorage.getItem("devtoolbox-theme") === "light") document.body.classList.add("light");
  } catch {}

  function passwordChecks(value) {
    return {
      length: value.length >= 12,
      upper: /[A-Z]/.test(value),
      lower: /[a-z]/.test(value),
      number: /\d/.test(value),
      special: /[^A-Za-z0-9]/.test(value)
    };
  }
  function updatePasswordStrength() {
    const field = $("#signupPassword");
    if (!field) return false;
    const checks = passwordChecks(field.value);
    const count = Object.values(checks).filter(Boolean).length;
    Object.entries(checks).forEach(([rule, valid]) => {
      $(`[data-rule="${rule}"]`)?.classList.toggle("pass", valid);
    });
    if ($("#passwordStrengthBar")) $("#passwordStrengthBar").style.width = `${count * 20}%`;
    if ($("#passwordStrengthLabel")) {
      $("#passwordStrengthLabel").textContent = !field.value ? "Not checked" :
        count <= 2 ? "Weak" : count <= 4 ? "Almost there" : "Strong";
    }
    return count === 5;
  }
  $("#signupPassword")?.addEventListener("input", updatePasswordStrength);

  loginForm?.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();
    if (!loginForm.reportValidity()) return;
    const button = $("#loginButton");
    const email = $("#loginEmail").value.trim().toLowerCase();
    busy(button, true, "Sign in");
    try {
      const { data, error } = await client().auth.signInWithPassword({
        email, password: $("#loginPassword").value
      });
      if (error) {
        if (/email not confirmed|email_not_confirmed/i.test(error.message || "")) {
          showVerification(email, "Your email is not verified. Check your inbox or resend the confirmation email.");
          return;
        }
        throw error;
      }
      if (!isVerified(data.user)) {
        await client().auth.signOut();
        showVerification(email, "Please verify your email before signing in.");
        return;
      }
      await routeUser(data.user);
    } catch (error) {
      tell(error.message || "Sign in failed. Please try again.");
    } finally {
      busy(button, false, "Sign in");
    }
  });

  signupForm?.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();
    if (!signupForm.reportValidity()) return;

    const username = $("#username").value.trim();
    const email = $("#signupEmail").value.trim().toLowerCase();
    const whatsapp = $("#whatsapp").value.trim().replace(/[()\s.-]/g, "");
    const password = $("#signupPassword").value;
    const button = $("#signupButton");

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      tell("Username must be 3–24 characters and contain only letters, numbers or underscores."); return;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(whatsapp)) {
      tell("Enter a valid WhatsApp number including the country code, for example +2547XXXXXXXX."); return;
    }
    if (!updatePasswordStrength()) {
      tell("Use at least 12 characters with uppercase and lowercase letters, a number and a special character."); return;
    }
    if (password !== $("#confirmPassword").value) {
      tell("The passwords do not match."); return;
    }
    if (!$("#policyAgreement").checked) {
      tell("Please acknowledge the Terms & Conditions and Privacy Policy before registering."); return;
    }

    busy(button, true, "Create account");
    try {
      const { data, error } = await client().auth.signUp({
        email, password,
        options: { data: { username, whatsapp }, emailRedirectTo: callbackUrl() }
      });
      if (error) {
        if (/already registered|already exists|user_already_exists/i.test(error.message || "")) {
          setMode("login");
          $("#loginEmail").value = email;
          tell("An account already exists for this email. Sign in with your existing method (Google if that is how you registered). Do not create another account.");
          return;
        }
        throw error;
      }
      if (data.session && data.user && isVerified(data.user)) {
        await routeUser(data.user);
        return;
      }
      if (data.session && data.user) await client().auth.signOut();
      showVerification(email, "Registration submitted. If this is a new account, check your email for the confirmation link. Existing Google accounts should sign in with Google.");
    } catch (error) {
      tell(error.message || "Account creation failed. Please try again.");
    } finally {
      busy(button, false, "Create account");
    }
  });

  $("#resendVerificationButton")?.addEventListener("click", async () => {
    const button = $("#resendVerificationButton");
    if (!pendingEmail) { tell("Return to registration and enter your email address first."); return; }
    busy(button, true, "Resend confirmation email");
    try {
      const { error } = await client().auth.resend({
        type: "signup", email: pendingEmail,
        options: { emailRedirectTo: callbackUrl() }
      });
      if (error) throw error;
      tell("If this address has a pending email confirmation, a new message will be sent. Check inbox, spam and promotions.", "success");
    } catch (error) {
      tell(error.message || "We couldn't resend the confirmation email.");
    } finally {
      busy(button, false, "Resend confirmation email");
    }
  });

  async function oauth(provider, button) {
    clearMessage();
    button.disabled = true;
    try {
      const { error } = await client().auth.signInWithOAuth({
        provider, options: { redirectTo: callbackUrl() }
      });
      if (error) throw error;
    } catch (error) {
      tell(error.message || `${provider} sign-in failed.`);
      button.disabled = false;
    }
  }
  $("#googleButton")?.addEventListener("click", event => oauth("google", event.currentTarget));
  $("#githubButton")?.addEventListener("click", event => oauth("github", event.currentTarget));

  if ($("#year")) $("#year").textContent = new Date().getFullYear();

  // OAuth returns to index.html. Resolve role after Supabase has restored the session.
  (async () => {
    try {
      const { data, error } = await client().auth.getSession();
      if (error) throw error;
      if (!data.session) return;
      const { data: result, error: userError } = await client().auth.getUser();
      if (userError) throw userError;
      if (!isVerified(result.user)) {
        const email = result.user?.email || "";
        await client().auth.signOut();
        if (email) showVerification(email, "Your account is not verified yet. Check your email for the confirmation link.");
        return;
      }
      await routeUser(result.user);
    } catch (error) {
      console.error("Authentication callback could not be completed:", error);
      tell(error.message || "We could not complete sign-in. Please try again.");
    }
  })();
})();