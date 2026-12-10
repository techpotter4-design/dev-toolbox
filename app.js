/* Dev Toolbox authentication
   Add your Supabase project URL and publishable/anon key below.
   Never put a Supabase service_role key in browser code. */
const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const DASHBOARD_URL = "dashboard.html";

const $ = (selector) => document.querySelector(selector);
const signupForm = $("#signupForm");
const signinForm = $("#signinForm");
const notice = $("#authNotice");
const signupTab = $("#signupTab");
const signinTab = $("#signinTab");
const googleButton = $("#googleButton");
const signupButton = $("#signupButton");
const signinButton = $("#signinButton");
let supabaseClient = null;
let phoneInput = null;

function showNotice(message, type = "info") {
  notice.textContent = message;
  notice.className = "notice" + (type === "error" ? " error" : type === "success" ? " success" : "");
  notice.hidden = false;
}
function clearNotice() { notice.hidden = true; notice.textContent = ""; notice.className = "notice"; }
function setBusy(button, busy, text) {
  button.disabled = busy;
  const span = button.querySelector("span");
  if (span) span.textContent = busy ? "Please wait…" : text;
}
function switchMode(mode) {
  const isSignup = mode === "signup";
  clearNotice();
  signupForm.hidden = !isSignup;
  signinForm.hidden = isSignup;
  signupTab.classList.toggle("active", isSignup);
  signinTab.classList.toggle("active", !isSignup);
  signupTab.setAttribute("aria-selected", String(isSignup));
  signinTab.setAttribute("aria-selected", String(!isSignup));
  $("#formTitle").textContent = isSignup ? "Create your account" : "Welcome back";
  $("#formSubtitle").textContent = isSignup
    ? "Start building, learning and testing with Dev Toolbox."
    : "Sign in to continue where your developer journey left off.";
  $("#switchPrompt").innerHTML = isSignup
    ? 'Already have an account? <button type="button" id="switchToSignin">Sign in</button>'
    : 'New to Dev Toolbox? <button type="button" id="switchToSignup">Create an account</button>';
  $("#switchToSignin")?.addEventListener("click", () => switchMode("signin"));
  $("#switchToSignup")?.addEventListener("click", () => switchMode("signup"));
  googleButton.querySelector("span:last-child").textContent = isSignup ? "Continue with Google" : "Sign in with Google";
}
signupTab.addEventListener("click", () => switchMode("signup"));
signinTab.addEventListener("click", () => switchMode("signin"));
$("#switchToSignin").addEventListener("click", () => switchMode("signin"));

document.querySelectorAll("[data-toggle-password]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.togglePassword);
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    button.textContent = reveal ? "Hide" : "Show";
    button.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
  });
});

function initPhoneField() {
  const input = $("#whatsapp");
  if (window.intlTelInput) {
    phoneInput = window.intlTelInput(input, {
      initialCountry: "ke", separateDialCode: true, nationalMode: true,
      formatOnDisplay: true, autoPlaceholder: "polite",
      utilsScript: "https://cdn.jsdelivr.net/npm/intl-tel-input@25.3.1/build/js/utils.js"
    });
  }
}
function getPhoneE164() {
  if (phoneInput) {
    if (!phoneInput.isValidNumber()) throw new Error("Enter a valid, active WhatsApp number, including the correct country code.");
    return phoneInput.getNumber();
  }
  const value = $("#whatsapp").value.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(value)) throw new Error("Enter your WhatsApp number with its international country code, for example +2547XXXXXXXX.");
  return value;
}
function getClient() {
  if (!window.supabase?.createClient) throw new Error("The authentication library did not load. Check your internet connection and refresh.");
  if (SUPABASE_URL.startsWith("YOUR_") || SUPABASE_ANON_KEY.startsWith("YOUR_")) {
    throw new Error("Supabase is not configured yet. Add your project URL and publishable/anon key in app.js before testing authentication.");
  }
  if (!supabaseClient) supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: $("#rememberMe")?.checked ?? true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return supabaseClient;
}

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault(); clearNotice();
  if (!signupForm.reportValidity()) return;
  const username = $("#username").value.trim();
  const email = $("#signupEmail").value.trim().toLowerCase();
  const password = $("#signupPassword").value;
  const confirmPassword = $("#confirmPassword").value;
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) return showNotice("Username must be 3–24 characters and contain only letters, numbers or underscores.", "error");
  if (password.length < 8) return showNotice("Use a password with at least 8 characters.", "error");
  if (password !== confirmPassword) return showNotice("Your passwords do not match. Please check both fields.", "error");
  if (!$("#termsAgreement").checked) return showNotice("Please agree to the Terms, Privacy Policy and Security Policy to continue.", "error");
  try {
    const whatsapp = getPhoneE164();
    setBusy(signupButton, true, "Create account");
    const client = getClient();
    const { data, error } = await client.auth.signUp({
      email, password,
      options: {
        data: { username, whatsapp },
        emailRedirectTo: new URL(DASHBOARD_URL, window.location.href).href
      }
    });
    if (error) throw error;
    if (data.session) {
      showNotice("Your account has been created. Opening your dashboard…", "success");
      window.location.assign(DASHBOARD_URL);
    } else {
      showNotice("Account created. Check your email for the confirmation link, then sign in to continue.", "success");
      switchMode("signin");
    }
  } catch (error) {
    showNotice(error.message || "We couldn't create your account. Please try again.", "error");
  } finally { setBusy(signupButton, false, "Create account"); }
});

signinForm.addEventListener("submit", async (event) => {
  event.preventDefault(); clearNotice();
  if (!signinForm.reportValidity()) return;
  try {
    setBusy(signinButton, true, "Sign in to Dev Toolbox");
    const client = getClient();
    const email = $("#signinEmail").value.trim().toLowerCase();
    const password = $("#signinPassword").value;
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    showNotice("Signed in successfully. Opening your dashboard…", "success");
    window.location.assign(DASHBOARD_URL);
  } catch (error) {
    showNotice(error.message || "Sign-in failed. Check your details and try again.", "error");
  } finally { setBusy(signinButton, false, "Sign in to Dev Toolbox"); }
});

googleButton.addEventListener("click", async () => {
  clearNotice();
  try {
    googleButton.disabled = true;
    const client = getClient();
    const { error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: new URL(DASHBOARD_URL, window.location.href).href }
    });
    if (error) throw error;
  } catch (error) {
    showNotice(error.message || "Google sign-in could not be started.", "error");
    googleButton.disabled = false;
  }
});

$("#year").textContent = new Date().getFullYear();
initPhoneField();

(async () => {
  try {
    if (SUPABASE_URL.startsWith("YOUR_") || SUPABASE_ANON_KEY.startsWith("YOUR_")) return;
    const client = getClient();
    const { data: { session } } = await client.auth.getSession();
    if (session && !new URLSearchParams(location.search).has("stay")) window.location.replace(DASHBOARD_URL);
  } catch (error) { console.warn("Session check could not be completed.", error); }
})();
