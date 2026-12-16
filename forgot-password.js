(() => {
"use strict";
const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const REDIRECT_URL = window.location.origin + "/forgot-password.html";
const $ = (id) => document.getElementById(id);
if (!window.supabase?.createClient) { console.error("Supabase JS failed to load."); return; }
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
});
let recoverySession = false, lastEmail = "";
$("year").textContent = new Date().getFullYear();

function notice(message, type = "error") {
  const box = $("notice"); box.textContent = message;
  box.className = "notice" + (type === "success" ? " success" : ""); box.hidden = false;
}
function clearNotice() { $("notice").hidden = true; $("notice").textContent = ""; }
function busy(button, state, label) { button.disabled = state; button.querySelector("span").textContent = state ? "Please wait…" : label; }
function stage(name) {
  ["emailForm", "emailSent", "passwordForm"].forEach(id => $(id).hidden = id !== name);
  const password = name === "passwordForm";
  $("panelTitle").textContent = password ? "Create a new password." : name === "emailSent" ? "Email verification sent." : "Verify your email.";
  $("progress1").classList.toggle("done", password);
  $("progress1").classList.toggle("active", !password);
  $("progress2").classList.toggle("active", password);
  clearNotice();
}
function strongPassword(value) {
  return value.length >= 12 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}
async function sendRecovery(email, button) {
  busy(button, true, "Send verification email");
  try {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: REDIRECT_URL });
    if (error) throw error;
    lastEmail = email; stage("emailSent");
    notice("If that address belongs to a DEV TOOLBOX account, a recovery email has been sent.", "success");
  } catch (error) {
    console.error("Recovery email request failed:", error.message);
    notice("We could not process that request right now. Please wait and try again.");
  } finally { busy(button, false, "Send verification email"); }
}
$("emailForm").addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("email").value.trim().toLowerCase();
  if (!email) return notice("Enter your account email address.");
  await sendRecovery(email, $("sendEmail"));
});
$("resendEmail").addEventListener("click", async () => {
  if (!lastEmail) return stage("emailForm");
  const button = $("resendEmail"); button.disabled = true; button.textContent = "Sending…";
  try {
    const { error } = await db.auth.resetPasswordForEmail(lastEmail, { redirectTo: REDIRECT_URL });
    if (error) throw error;
    notice("If that address belongs to a DEV TOOLBOX account, another recovery email has been sent.", "success");
  } catch (error) {
    console.error("Recovery email resend failed:", error.message);
    notice("The email could not be resent. Please try again later.");
  } finally { button.disabled = false; button.textContent = "Send another recovery email"; }
});
$("changeEmail").addEventListener("click", () => { $("emailForm").reset(); stage("emailForm"); $("email").focus(); });
$("passwordForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!recoverySession) return notice("Open the password recovery link sent to your email before changing your password.");
  const password = $("newPassword").value, confirmation = $("confirmPassword").value;
  if (!strongPassword(password)) return notice("Use at least 12 characters with uppercase, lowercase, a number and a special character.");
  if (password !== confirmation) return notice("The passwords do not match.");
  const button = $("savePassword"); busy(button, true, "Save new password");
  try {
    const { error } = await db.auth.updateUser({ password });
    if (error) throw error;
    recoverySession = false; $("passwordForm").reset(); await db.auth.signOut();
    notice("Your password has been changed. You can now sign in with your new password.", "success");
    setTimeout(() => window.location.replace("/index.html?password-reset=success"), 1600);
  } catch (error) {
    console.error("Password update failed:", error.message);
    notice(error.message || "Password update failed. Reopen the latest recovery email and try again.");
  } finally { busy(button, false, "Save new password"); }
});
document.querySelectorAll("[data-password]").forEach(button => button.addEventListener("click", () => {
  const input = $(button.dataset.password), reveal = input.type === "password";
  input.type = reveal ? "text" : "password"; button.textContent = reveal ? "Hide" : "Show";
}));
db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY" && session) {
    recoverySession = true; stage("passwordForm");
    notice("Email verified. Set your new password below.", "success");
  }
});
(async () => {
  const params = new URLSearchParams(window.location.search);
  if (params.has("error")) { notice("That recovery link is invalid or expired. Request a new email link."); return; }
  const { data, error } = await db.auth.getSession();
  if (error) console.warn("Could not read auth session:", error.message);
  if (data.session && params.get("type") === "recovery") {
    recoverySession = true; stage("passwordForm");
    notice("Email verified. Set your new password below.", "success");
  }
})();
})();