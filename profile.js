/* DEV TOOLBOX profile page — profile data is owned by public.profiles; auth changes use Supabase Auth. */
(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const $ = (id) => document.getElementById(id);
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let currentUser = null;
  let profileRecord = null;
  let toastTimer = null;

  function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2800);
  }
  function notice(id, message, type = "info") {
    const node = $(id);
    node.textContent = message;
    node.className = id === "pageNotice" ? `notice ${type}` : `inline-message ${type}`;
    if (id === "pageNotice") node.hidden = false;
  }
  function setBusy(button, busy, label) {
    if (busy) {
      button.dataset.originalLabel = button.textContent;
      button.disabled = true;
      button.textContent = label;
    } else {
      button.disabled = false;
      button.textContent = button.dataset.originalLabel || label;
    }
  }
  function initials(value) {
    const parts = String(value || "DT").trim().split(/[\s@._-]+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || "D").slice(0, 2)).toUpperCase();
  }
  function formatDate(value, includeTime = false) {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not available";
    return new Intl.DateTimeFormat(undefined, includeTime
      ? { dateStyle: "medium", timeStyle: "short" }
      : { dateStyle: "medium" }).format(date);
  }
  function safeFilename(value) {
    return String(value || "member").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "member";
  }
  function profileName(profile, user) {
    return profile?.display_name?.trim() || profile?.username || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "DEV TOOLBOX member";
  }
  function renderProfile(profile, user) {
    const name = profileName(profile, user);
    const email = user.email || "Email unavailable";
    const tag = initials(name);
    $("heroName").textContent = name;
    $("heroEmail").textContent = email;
    $("avatarInitials").textContent = tag;
    $("accountEmail").value = email;
    $("username").value = profile.username || "";
    $("displayName").value = profile.display_name || "";
    $("whatsapp").value = profile.whatsapp || "";
    $("accountId").textContent = user.id;
    $("createdAt").textContent = formatDate(user.created_at || profile.created_at);
    $("lastSignIn").textContent = formatDate(user.last_sign_in_at, true);
    $("memberSince").textContent = `MEMBER SINCE ${new Date(user.created_at || profile.created_at).getFullYear() || "—"}`;
    const verified = Boolean(user.email_confirmed_at || user.confirmed_at);
    $("verifiedTag").textContent = verified ? "EMAIL VERIFIED" : "EMAIL NOT VERIFIED";
    $("verifiedTag").style.color = verified ? "var(--green)" : "#ffc27a";
    $("emailStatus").textContent = verified ? "Verified" : "Not verified";
    $("emailStatus").style.color = verified ? "var(--green)" : "#ffc27a";
    $("referralCode").textContent = profile.referral_code || "Not assigned";
    $("sidebarStatus").textContent = verified ? "Verified member session" : "Signed-in session";
    const complete = [Boolean(profile.username), Boolean(profile.display_name?.trim()), Boolean(profile.whatsapp?.trim())].filter(Boolean).length;
    const percent = Math.round((complete / 3) * 100);
    $("completionValue").textContent = `${percent}%`;
    $("completionBar").style.width = `${percent}%`;
    $("completionHint").textContent = percent === 100 ? "Your core profile details are complete." : `${3 - complete} profile detail${3 - complete === 1 ? "" : "s"} still missing: ${[!profile.username && "username", !profile.display_name?.trim() && "display name", !profile.whatsapp?.trim() && "WhatsApp number"].filter(Boolean).join(", ")}.`;
  }
  async function loadProfile() {
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError || !userData?.user) {
      location.replace("index.html");
      return;
    }
    currentUser = userData.user;
    const { data, error } = await db.from("profiles")
      .select("id,username,display_name,whatsapp,referral_code,created_at,updated_at")
      .eq("id", currentUser.id).single();
    if (error) throw new Error(`Profile could not be loaded: ${error.message}`);
    if (!data) throw new Error("No profile record was returned for this account.");
    profileRecord = data;
    renderProfile(profileRecord, currentUser);
  }
  async function saveProfile(event) {
    event.preventDefault();
    const button = $("saveProfile");
    const username = $("username").value.trim();
    const displayName = $("displayName").value.trim();
    const whatsapp = $("whatsapp").value.trim().replace(/[\s().-]/g, "");
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return notice("pageNotice", "Username must be 3–24 characters and use only letters, numbers or underscores.", "error");
    if (displayName.length > 60) return notice("pageNotice", "Display name must be 60 characters or fewer.", "error");
    if (whatsapp && !/^\+[1-9]\d{7,14}$/.test(whatsapp)) return notice("pageNotice", "Enter WhatsApp in international format, for example +254712345678.", "error");
    setBusy(button, true, "Saving profile…");
    try {
      const { data, error } = await db.from("profiles").update({
        username, display_name: displayName || null, whatsapp: whatsapp || null
      }).eq("id", currentUser.id).select("id,username,display_name,whatsapp,referral_code,created_at,updated_at").single();
      if (error) throw error;
      profileRecord = data;
      // Keep the existing dashboard identity display in sync. Metadata is display-only, never an authorization source.
      const { data: authData, error: authError } = await db.auth.updateUser({ data: { username, full_name: displayName || username } });
      if (!authError && authData?.user) currentUser = authData.user;
      renderProfile(profileRecord, currentUser);
      if (authError) notice("pageNotice", "Profile saved. Your dashboard identity cache could not be refreshed; sign out and back in if the old name remains visible.", "success");
      else notice("pageNotice", "Profile updated successfully.", "success");
    } catch (error) {
      const message = error.code === "23505" ? "That username is already in use. Choose another." : (error.message || "Profile could not be saved.");
      notice("pageNotice", message, "error");
    } finally { setBusy(button, false, "Save changes ↗"); }
  }
  async function changePassword(event) {
    event.preventDefault();
    const password = $("newPassword").value;
    const confirm = $("confirmPassword").value;
    const button = $("changePassword");
    if (password.length < 12) return notice("passwordNotice", "Use at least 12 characters.", "error");
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) return notice("passwordNotice", "Include uppercase, lowercase, a number and a special character.", "error");
    if (password !== confirm) return notice("passwordNotice", "The passwords do not match.", "error");
    setBusy(button, true, "Updating…");
    try {
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
      $("passwordForm").reset();
      notice("passwordNotice", "Password updated successfully.", "success");
    } catch (error) { notice("passwordNotice", error.message || "Password update failed.", "error"); }
    finally { setBusy(button, false, "Update password"); }
  }
  async function changeEmail(event) {
    event.preventDefault();
    const email = $("newEmail").value.trim().toLowerCase();
    const button = $("changeEmail");
    if (!email || email === (currentUser.email || "").toLowerCase()) return notice("emailNotice", "Enter a different email address.", "error");
    setBusy(button, true, "Requesting…");
    try {
      const { error } = await db.auth.updateUser({ email });
      if (error) throw error;
      $("emailForm").reset();
      notice("emailNotice", "Email change requested. Follow the confirmation instructions sent by Supabase. Your current address remains active until confirmation is complete.", "success");
    } catch (error) { notice("emailNotice", error.message || "Email change could not be requested.", "error"); }
    finally { setBusy(button, false, "Request email change"); }
  }
  async function copyReferral() {
    const code = profileRecord?.referral_code;
    if (!code) return toast("No referral code is assigned to this account.");
    try { await navigator.clipboard.writeText(code); toast("Referral code copied."); }
    catch (_) { toast(`Referral code: ${code}`); }
  }
  function exportData() {
    if (!profileRecord || !currentUser) return;
    const payload = {
      export_type: "DEV TOOLBOX personal profile export",
      exported_at: new Date().toISOString(),
      account: {
        id: currentUser.id, email: currentUser.email,
        email_verified: Boolean(currentUser.email_confirmed_at || currentUser.confirmed_at),
        created_at: currentUser.created_at, last_sign_in_at: currentUser.last_sign_in_at,
        sign_in_providers: (currentUser.app_metadata?.providers || []).slice()
      },
      profile: {
        username: profileRecord.username, display_name: profileRecord.display_name,
        whatsapp: profileRecord.whatsapp, referral_code: profileRecord.referral_code,
        created_at: profileRecord.created_at, updated_at: profileRecord.updated_at
      },
      note: "This export contains profile and basic authentication metadata only. It does not include wallet transactions, payment evidence, private tool content or server-side records."
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dev-toolbox-profile-${safeFilename(profileRecord.username)}.json`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    toast("Profile data export prepared.");
  }
  async function signOut() {
    const button = $("signOutButton");
    setBusy(button, true, "Signing out…");
    const { error } = await db.auth.signOut();
    if (error) { setBusy(button, false, "↗ Sign out"); return toast(error.message || "Sign out failed."); }
    location.replace("index.html");
  }
  function setupNavigation() {
    const menu = $("menuButton");
    const scrim = $("mobileScrim");
    const close = () => { document.body.classList.remove("nav-open"); menu.setAttribute("aria-expanded", "false"); };
    menu.addEventListener("click", () => {
      const open = !document.body.classList.contains("nav-open");
      document.body.classList.toggle("nav-open", open); menu.setAttribute("aria-expanded", String(open));
    });
    scrim.addEventListener("click", close);
    document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
  }
  document.addEventListener("DOMContentLoaded", async () => {
    $("year").textContent = new Date().getFullYear();
    setupNavigation();
    $("profileForm").addEventListener("submit", saveProfile);
    $("passwordForm").addEventListener("submit", changePassword);
    $("emailForm").addEventListener("submit", changeEmail);
    $("copyReferral").addEventListener("click", copyReferral);
    $("exportData").addEventListener("click", exportData);
    $("signOutButton").addEventListener("click", signOut);
    try { await loadProfile(); }
    catch (error) { console.error("DEV TOOLBOX profile initialization failed:", error); notice("pageNotice", error.message || "Profile could not initialise. Refresh and try again.", "error"); }
    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) location.replace("index.html");
      if (event === "USER_UPDATED" && session?.user) {
        currentUser = session.user;
        if (profileRecord) renderProfile(profileRecord, currentUser);
      }
    });
  });
})();
