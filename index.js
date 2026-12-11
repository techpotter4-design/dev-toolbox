/* DEVTOOLBOX authentication — Supabase Auth */
(() => {
  "use strict";

  // Public browser configuration only. Never put a Supabase service-role key here.
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const DASHBOARD_URL = "dashboard.html";
  const $ = (selector) => document.querySelector(selector);

  let supabaseClient;
  let pendingVerificationEmail = "";

  const loginForm = $("#loginForm");
  const signupForm = $("#signupForm");
  const verificationPanel = $("#verificationPanel");
  const message = $("#authMessage");
  const socialArea = $("#socialArea");
  const switchLine = $("#switchLine");

  function client() {
    if (!window.supabase?.createClient) {
      throw new Error("The authentication library did not load. Check your internet connection and refresh.");
    }
    if (!supabaseClient) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
    return supabaseClient;
  }

  function showMessage(text, type = "error") {
    message.textContent = text;
    message.className = `message ${type}`;
    message.hidden = false;
  }
  function clearMessage() {
    message.hidden = true;
    message.textContent = "";
    message.className = "message";
  }
  function setBusy(button, busy, label) {
    button.disabled = busy;
    button.querySelector("span")?.replaceChildren(document.createTextNode(busy ? "Please wait…" : label));
    if (!button.querySelector("span")) button.textContent = busy ? "Please wait…" : label;
  }
  function redirectTarget() {
    // Add this exact site's URL and dashboard.html to Supabase Auth > URL Configuration.
    return new URL(DASHBOARD_URL, window.location.href).href;
  }
  function emailVerified(user) {
    return Boolean(user?.email_confirmed_at || user?.confirmed_at);
  }

  function updateSwitch(mode) {
    if (mode === "login") {
      switchLine.innerHTML = 'New to DEVTOOLBOX? <button id="switchSignup" type="button">Create an account</button>';
      $("#switchSignup").addEventListener("click", () => setMode("signup"));
    } else {
      switchLine.innerHTML = 'Already registered? <button id="switchLogin" type="button">Sign in</button>';
      $("#switchLogin").addEventListener("click", () => setMode("login"));
    }
  }

  function setMode(mode) {
    const isLogin = mode === "login";
    clearMessage();
    verificationPanel.hidden = true;
    loginForm.hidden = !isLogin;
    signupForm.hidden = isLogin;
    socialArea.hidden = false;
    switchLine.hidden = false;
    $("#loginTab").classList.toggle("active", isLogin);
    $("#signupTab").classList.toggle("active", !isLogin);
    $("#loginTab").setAttribute("aria-selected", String(isLogin));
    $("#signupTab").setAttribute("aria-selected", String(!isLogin));
    $("#headingTitle").textContent = isLogin ? "Welcome back." : "Create your account.";
    $("#headingText").textContent = isLogin
      ? "Sign in to access your developer tools and workspace."
      : "Set up your developer identity and get started.";
    updateSwitch(mode);
  }

  function showVerification(email, notice) {
    pendingVerificationEmail = email;
    clearMessage();
    loginForm.hidden = true;
    signupForm.hidden = true;
    verificationPanel.hidden = false;
    socialArea.hidden = true;
    switchLine.hidden = true;
    $("#loginTab").classList.remove("active");
    $("#signupTab").classList.remove("active");
    $("#headingTitle").textContent = "Verify your email.";
    $("#headingText").textContent = "One more step before your workspace is ready.";
    $("#verificationEmail").textContent = email;
    if (notice) showMessage(notice, "success");
  }

  $("#loginTab").addEventListener("click", () => setMode("login"));
  $("#signupTab").addEventListener("click", () => setMode("signup"));
  $("#switchSignup").addEventListener("click", () => setMode("signup"));
  $("#backToLoginButton").addEventListener("click", () => setMode("login"));

  document.querySelectorAll("[data-password]").forEach(button => {
    button.addEventListener("click", () => {
      const field = document.getElementById(button.dataset.password);
      const reveal = field.type === "password";
      field.type = reveal ? "text" : "password";
      button.textContent = reveal ? "Hide" : "Show";
    });
  });

  $("#themeToggle").addEventListener("click", () => {
    const light = document.body.classList.toggle("light");
    try { localStorage.setItem("devtoolbox-theme", light ? "light" : "dark"); } catch {}
  });
  try {
    if (localStorage.getItem("devtoolbox-theme") === "light") document.body.classList.add("light");
  } catch {}

  function passwordChecks(password) {
    return {
      length: password.length >= 12,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      number: /\d/.test(password),
      special: /[^A-Za-z0-9]/.test(password)
    };
  }
  function updatePasswordStrength() {
    const password = $("#signupPassword").value;
    const checks = passwordChecks(password);
    const passed = Object.values(checks).filter(Boolean).length;
    Object.entries(checks).forEach(([rule, valid]) => {
      $(`[data-rule="${rule}"]`).classList.toggle("pass", valid);
    });
    $("#passwordStrengthBar").style.width = `${passed * 20}%`;
    $("#passwordStrengthLabel").textContent = !password ? "Not checked" :
      passed <= 2 ? "Weak" : passed <= 4 ? "Almost there" : "Strong";
    return passed === 5;
  }
  $("#signupPassword").addEventListener("input", updatePasswordStrength);

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();
    if (!loginForm.reportValidity()) return;
    const button = $("#loginButton");
    const email = $("#loginEmail").value.trim().toLowerCase();
    const password = $("#loginPassword").value;
    setBusy(button, true, "Sign in");
    try {
      const { data, error } = await client().auth.signInWithPassword({ email, password });
      if (error) {
        if (/email not confirmed|email_not_confirmed/i.test(error.message || "")) {
          showVerification(email, "Your email is not verified. Check your inbox or resend the confirmation email.");
          return;
        }
        throw error;
      }
      if (!emailVerified(data.user)) {
        await client().auth.signOut();
        showVerification(email, "Please verify your email before signing in.");
        return;
      }
      window.location.assign(DASHBOARD_URL);
    } catch (error) {
      showMessage(error.message || "Sign in failed. Please try again.");
    } finally {
      setBusy(button, false, "Sign in");
    }
  });

  signupForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();
    if (!signupForm.reportValidity()) return;

    const username = $("#username").value.trim();
    const email = $("#signupEmail").value.trim().toLowerCase();
    const whatsapp = $("#whatsapp").value.trim().replace(/[()\s.-]/g, "");
    const password = $("#signupPassword").value;
    const confirm = $("#confirmPassword").value;
    const button = $("#signupButton");

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      showMessage("Username must be 3–24 characters and contain only letters, numbers or underscores.");
      return;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(whatsapp)) {
      showMessage("Enter a valid WhatsApp number including the country code, for example +2547XXXXXXXX.");
      return;
    }
    if (!updatePasswordStrength()) {
      showMessage("Use at least 12 characters with uppercase and lowercase letters, a number and a special character.");
      return;
    }
    if (password !== confirm) {
      showMessage("The passwords do not match.");
      return;
    }
    if (!$("#policyAgreement").checked) {
      showMessage("Please acknowledge the Terms & Conditions and Privacy Policy before registering.");
      return;
    }

    setBusy(button, true, "Create account");
    try {
      const { data, error } = await client().auth.signUp({
        email,
        password,
        options: {
          data: { username, whatsapp },
          emailRedirectTo: redirectTarget()
        }
      });
      if (error) throw error;

      // Supabase email confirmation is expected to be enabled.
      if (data.session && data.user && emailVerified(data.user)) {
        window.location.assign(DASHBOARD_URL);
        return;
      }
      if (data.session && data.user && !emailVerified(data.user)) {
        await client().auth.signOut();
      }
      showVerification(email, "Registration submitted. Check your email for the confirmation link before signing in.");
    } catch (error) {
      showMessage(error.message || "Account creation failed. Please try again.");
    } finally {
      setBusy(button, false, "Create account");
    }
  });

  $("#resendVerificationButton").addEventListener("click", async () => {
    const button = $("#resendVerificationButton");
    if (!pendingVerificationEmail) {
      showMessage("Return to the registration form and enter your email address first.");
      return;
    }
    setBusy(button, true, "Resend confirmation email");
    try {
      const { error } = await client().auth.resend({
        type: "signup",
        email: pendingVerificationEmail,
        options: { emailRedirectTo: redirectTarget() }
      });
      if (error) throw error;
      showMessage("If this address has a pending confirmation, a new email will be sent. Check your inbox and spam folder.", "success");
    } catch (error) {
      showMessage(error.message || "We couldn't resend the confirmation email.");
    } finally {
      setBusy(button, false, "Resend confirmation email");
    }
  });

  async function oauth(provider, button) {
    clearMessage();
    button.disabled = true;
    try {
      const { error } = await client().auth.signInWithOAuth({
        provider,
        options: { redirectTo: redirectTarget() }
      });
      if (error) throw error;
    } catch (error) {
      showMessage(error.message || `${provider} sign-in failed.`);
      button.disabled = false;
    }
  }
  $("#googleButton").addEventListener("click", event => oauth("google", event.currentTarget));
  $("#githubButton").addEventListener("click", event => oauth("github", event.currentTarget));

  $("#year").textContent = new Date().getFullYear();

  // A verified OAuth/email session returns here after Supabase redirects.
  (async () => {
    try {
      const { data, error } = await client().auth.getSession();
      if (error) throw error;
      if (!data.session) return;
      const { data: userData, error: userError } = await client().auth.getUser();
      if (userError) throw userError;
      if (emailVerified(userData.user)) {
        window.location.replace(DASHBOARD_URL);
      } else {
        const email = userData.user?.email || "";
        await client().auth.signOut();
        if (email) showVerification(email, "Your account is not verified yet. Check your email for the confirmation link.");
      }
    } catch (error) {
      console.warn("Could not check the current authentication session.", error);
    }
  })();
})();
