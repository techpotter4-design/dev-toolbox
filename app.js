/* DEV TOOLBOX auth — Supabase email confirmation is required for email/password accounts. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const DASHBOARD_URL = "dashboard.html";
  const $ = (selector) => document.querySelector(selector);

  let sb = null;
  let phoneWidget = null;
  let pendingVerificationEmail = "";

  const loginForm = $("#loginForm");
  const signupForm = $("#signupForm");
  const verificationPanel = $("#verificationPanel");
  const message = $("#authMessage");
  const socialArea = $("#socialArea");
  const switchLine = $("#switchLine");

  function client() {
    if (!window.supabase?.createClient) throw new Error("Supabase did not load. Check your internet connection and refresh.");
    if (!sb) {
      const storage = {
        getItem: key => localStorage.getItem(key) ?? sessionStorage.getItem(key),
        setItem: (key, value) => {
          if ($("#rememberMe")?.checked !== false) {
            localStorage.setItem(key, value);
            sessionStorage.removeItem(key);
          } else {
            sessionStorage.setItem(key, value);
            localStorage.removeItem(key);
          }
        },
        removeItem: key => {
          localStorage.removeItem(key);
          sessionStorage.removeItem(key);
        }
      };
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
    return sb;
  }

  function showMessage(text, type = "") {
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
    button.dataset.label = label;
    button.textContent = busy ? "Please wait…" : label;
  }
  function redirectTarget() {
    // Must be included in Supabase Authentication > URL Configuration > Redirect URLs.
    return new URL(DASHBOARD_URL, window.location.href).href;
  }
  function userIsEmailVerified(user) {
    return Boolean(user?.email_confirmed_at || user?.confirmed_at);
  }

  function updateSwitch(mode) {
    if (mode === "login") {
      switchLine.innerHTML = 'New to Dev Toolbox? <button id="switchSignup" type="button">Create an account</button>';
      $("#switchSignup").addEventListener("click", () => setMode("signup"));
    } else {
      switchLine.innerHTML = 'Already have an account? <button id="switchLogin" type="button">Sign in</button>';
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
      : "Run the setup sequence and create your developer identity.";
    updateSwitch(mode);
  }

  function showVerification(email, notice = "") {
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

  // Login page controls retained: same sign-in fields, username RPC and social providers.
  $("#loginTab").addEventListener("click", () => setMode("login"));
  $("#signupTab").addEventListener("click", () => setMode("signup"));
  $("#switchSignup").addEventListener("click", () => setMode("signup"));
  $("#backToLoginButton").addEventListener("click", () => setMode("login"));

  document.querySelectorAll("[data-password]").forEach(button => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.password);
      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      button.textContent = reveal ? "Hide" : "Show";
    });
  });

  $("#themeToggle").addEventListener("click", () => {
    const light = document.body.classList.toggle("light");
    localStorage.setItem("devtoolbox-theme", light ? "light" : "dark");
  });
  if (localStorage.getItem("devtoolbox-theme") === "light") document.body.classList.add("light");

  // Kenya is the default, while users can select any country.
  if (window.intlTelInput && $("#whatsapp")) {
    phoneWidget = window.intlTelInput($("#whatsapp"), {
      initialCountry: "ke",
      separateDialCode: true,
      nationalMode: true,
      allowDropdown: true,
      autoPlaceholder: "polite",
      utilsScript: "https://cdn.jsdelivr.net/npm/intl-tel-input@25.3.1/build/js/utils.js"
    });
  }

  async function getWhatsAppNumber() {
    const input = $("#whatsapp");
    const raw = input.value.trim();
    if (!raw) throw new Error("Enter your WhatsApp number.");
    let number = "";
    if (phoneWidget) {
      if (phoneWidget.promise) {
        try { await phoneWidget.promise; } catch (error) { console.warn("Phone formatting utilities unavailable.", error); }
      }
      number = phoneWidget.getNumber() || "";
      if (!number) {
        const dial = phoneWidget.getSelectedCountryData()?.dialCode || "";
        const national = raw.replace(/\D/g, "").replace(/^0+/, "");
        number = dial ? `+${dial}${national}` : "";
      }
    } else {
      number = raw.replace(/[\s().-]/g, "");
    }
    if (!/^\+[1-9]\d{7,14}$/.test(number)) {
      throw new Error("Check the selected country and enter a valid number with its country code.");
    }
    return number;
  }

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
    $("#passwordStrengthLabel").style.color = passed === 5 ? "#9bd3a9" : "#c2b38a";
    return passed === 5;
  }
  $("#signupPassword").addEventListener("input", updatePasswordStrength);

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();
    if (!loginForm.reportValidity()) return;
    const button = $("#loginButton");
    const identity = $("#loginIdentity").value.trim();
    const password = $("#loginPassword").value;
    setBusy(button, true, "Sign in");
    try {
      let email = identity.toLowerCase();
      if (!email.includes("@")) {
        const { data, error } = await client().rpc("lookup_login_email", { input_username: identity });
        if (error) throw new Error("Username sign-in is unavailable right now. Try your email address.");
        email = typeof data === "string" ? data : data?.email;
        if (!email) throw new Error("No account was found for that username.");
      }
      const { data, error } = await client().auth.signInWithPassword({ email, password });
      if (error) {
        if (/email not confirmed|email_not_confirmed/i.test(error.message || "")) {
          pendingVerificationEmail = email;
          showVerification(email, "Your email is not verified yet. Open the confirmation email or resend it below.");
          return;
        }
        throw error;
      }
      if (!userIsEmailVerified(data.user)) {
        await client().auth.signOut();
        showVerification(email, "Please verify your email before signing in.");
        return;
      }
      window.location.assign(DASHBOARD_URL);
    } catch (error) {
      showMessage(error.message || "Sign in failed. Please try again.", "error");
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
    const password = $("#signupPassword").value;
    const confirm = $("#confirmPassword").value;
    const button = $("#signupButton");

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      showMessage("Username must be 3–24 characters and use letters, numbers or underscores.", "error");
      return;
    }
    if (!updatePasswordStrength()) {
      showMessage("Your password must contain at least 12 characters, uppercase and lowercase letters, a number and a special character.", "error");
      return;
    }
    if (password !== confirm) {
      showMessage("The passwords do not match.", "error");
      return;
    }
    if (!$("#policyAgreement").checked) {
      showMessage("Please read and accept the Terms, Privacy and Security policies before continuing.", "error");
      return;
    }

    setBusy(button, true, "Execute registration");
    try {
      const whatsapp = await getWhatsAppNumber();
      const { data, error } = await client().auth.signUp({
        email,
        password,
        options: {
          data: { username, whatsapp },
          emailRedirectTo: redirectTarget()
        }
      });
      if (error) throw error;

      // With Supabase Confirm email enabled, a successful email/password signup
      // normally returns a user and no session. Do not treat signup as verification.
      if (data.session && data.user && userIsEmailVerified(data.user)) {
        window.location.assign(DASHBOARD_URL);
        return;
      }
      if (data.session && data.user && !userIsEmailVerified(data.user)) {
        await client().auth.signOut();
      }
      showVerification(email, "Registration received. Supabase has been asked to send a confirmation email. Verify your address before signing in.");
    } catch (error) {
      showMessage(error.message || "Account creation failed. Please try again.", "error");
    } finally {
      setBusy(button, false, "Execute registration");
    }
  });

  $("#resendVerificationButton").addEventListener("click", async () => {
    const button = $("#resendVerificationButton");
    if (!pendingVerificationEmail) {
      showMessage("Enter your registration email by returning to the sign-up form first.", "error");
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
      showMessage("If this address has a pending confirmation, Supabase will send a new verification email. Check your inbox and spam folder.", "success");
    } catch (error) {
      showMessage(error.message || "We couldn't resend the confirmation email. Please try again later.", "error");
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
      showMessage(error.message || "Social sign-in failed.", "error");
      button.disabled = false;
    }
  }
  $("#googleButton").addEventListener("click", event => oauth("google", event.currentTarget));
  $("#githubButton").addEventListener("click", event => oauth("github", event.currentTarget));

  $("#year").textContent = new Date().getFullYear();

  // On return from the Supabase email confirmation link, require a confirmed email.
  (async () => {
    try {
      const { data, error } = await client().auth.getSession();
      if (error) throw error;
      const session = data.session;
      if (!session) return;
      const { data: userData, error: userError } = await client().auth.getUser();
      if (userError) throw userError;
      if (userIsEmailVerified(userData.user)) {
        window.location.replace(DASHBOARD_URL);
      } else {
        const email = userData.user?.email || "";
        await client().auth.signOut();
        if (email) showVerification(email, "Your account is not verified yet. Check your email for the confirmation link.");
      }
    } catch (error) {
      console.warn("Could not check existing authentication session.", error);
    }
  })();
})();
