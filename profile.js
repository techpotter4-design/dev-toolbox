(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const BUCKET = "community-media";
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  let user = null, account = null, community = null, toastTimer = null;

  function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2600);
  }
  function notice(id, message, type = "info") {
    const node = $(id);
    node.textContent = message;
    node.className = id === "pageNotice" ? `notice ${type}` : `inline-message ${type}`;
    if (id === "pageNotice") node.hidden = false;
  }
  function busy(button, value, label) {
    if (value) {
      button.dataset.label = button.textContent;
      button.disabled = true;
      button.textContent = label;
    } else {
      button.disabled = false;
      button.textContent = button.dataset.label || label;
    }
  }
  function initials(value) {
    const words = String(value || "DT").trim().split(/[\s@._-]+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "D").slice(0, 2)).toUpperCase();
  }
  function dateText(value, time = false) {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not available";
    return new Intl.DateTimeFormat(undefined, time
      ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(date);
  }
  function displayName() {
    return community?.display_name?.trim() || account?.display_name?.trim() ||
      community?.username || account?.username || user?.email?.split("@")[0] || "DevToolbox member";
  }
  function render() {
    const name = displayName();
    const email = user?.email || "Email unavailable";
    $("heroName").textContent = name;
    $("heroEmail").textContent = email;
    $("avatarInitials").textContent = initials(name);
    $("accountEmail").value = email;
    $("username").value = community?.username || account?.username || "";
    $("displayName").value = community?.display_name || account?.display_name || "";
    $("whatsapp").value = account?.whatsapp || "";
    $("bio").value = community?.bio || "";
    $("bioCount").textContent = String(($("bio").value || "").length);
    $("discoverable").checked = community?.discoverable !== false;
    $("showOnline").checked = community?.show_online !== false;
    $("accountId").textContent = user.id;
    $("createdAt").textContent = dateText(user.created_at || account?.created_at);
    $("lastSignIn").textContent = dateText(user.last_sign_in_at, true);
    $("memberSince").textContent = `MEMBER SINCE ${new Date(user.created_at || account?.created_at || Date.now()).getFullYear()}`;
    $("referralCode").textContent = account?.referral_code || "Not assigned";
    const verified = Boolean(user.email_confirmed_at || user.confirmed_at);
    $("verifiedTag").textContent = verified ? "EMAIL VERIFIED" : "EMAIL NOT VERIFIED";
    $("emailStatus").textContent = verified ? "Verified" : "Needs verification";
    $("emailStatus").style.color = verified ? "var(--green)" : "#ffc27a";
    const complete = [Boolean(community?.username || account?.username), Boolean(displayName()), Boolean(community?.bio?.trim())].filter(Boolean).length;
    const percent = Math.round(complete / 3 * 100);
    $("completionValue").textContent = `${percent}%`;
    $("completionBar").style.width = `${percent}%`;
    $("completionHint").textContent = percent === 100 ? "Your core profile details are complete." : `${3 - complete} profile detail${3 - complete === 1 ? "" : "s"} to complete.`;
  }
  async function loadAvatar(path) {
    const node = $("profileAvatar");
    if (!path) {
      node.innerHTML = `<span id="avatarInitials">${initials(displayName())}</span>`;
      return;
    }
    const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (error) throw error;
    node.innerHTML = `<img src="${data.signedUrl}" alt="Your profile photo">`;
  }
  async function load() {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    user = data?.user;
    if (!user) {
      location.replace("index.html");
      return;
    }
    const [accountResult, communityResult] = await Promise.all([
      db.from("profiles").select("id,username,display_name,whatsapp,avatar_path,referral_code,created_at,updated_at").eq("id", user.id).maybeSingle(),
      db.from("community_profiles").select("id,username,display_name,bio,avatar_path,discoverable,show_online,created_at,updated_at").eq("id", user.id).maybeSingle()
    ]);
    if (accountResult.error) throw new Error(`Account profile: ${accountResult.error.message}`);
    if (communityResult.error) throw new Error(`Community profile: ${communityResult.error.message}`);
    account = accountResult.data;
    community = communityResult.data;
    if (!account) throw new Error("Your DevToolbox account profile was not found.");
    if (!community) throw new Error("Your Community profile was not found. Please contact support before editing this page.");
    render();
    await loadAvatar(community.avatar_path || account.avatar_path);
  }
  async function saveProfile(event) {
    event.preventDefault();
    const button = $("saveProfile");
    const username = $("username").value.trim().toLowerCase();
    const name = $("displayName").value.trim();
    const whatsapp = $("whatsapp").value.trim().replace(/[\s().-]/g, "");
    const bio = $("bio").value.trim();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return notice("pageNotice", "Username must be 3–24 characters and use letters, numbers or underscores.", "error");
    if (name.length > 60 || bio.length > 240) return notice("pageNotice", "One of your profile fields is too long.", "error");
    if (whatsapp && !/^\+[1-9]\d{7,14}$/.test(whatsapp)) return notice("pageNotice", "Enter WhatsApp in international format, for example +254712345678.", "error");
    busy(button, true, "Saving…");
    try {
      const [a, c] = await Promise.all([
        db.from("profiles").update({ username, display_name: name || null, whatsapp: whatsapp || null }).eq("id", user.id).select("id,username,display_name,whatsapp,avatar_path,referral_code,created_at,updated_at").single(),
        db.from("community_profiles").update({ username, display_name: name || username, bio, updated_at: new Date().toISOString() }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,discoverable,show_online,created_at,updated_at").single()
      ]);
      if (a.error) throw a.error;
      if (c.error) throw c.error;
      account = a.data;
      community = c.data;
      const { data: updated, error: authError } = await db.auth.updateUser({ data: { username, full_name: name || username } });
      if (!authError && updated?.user) user = updated.user;
      render();
      notice("pageNotice", authError ? "Profile saved. Your sign-in identity cache may update after you sign in again." : "Profile updated successfully.", "success");
    } catch (error) {
      const message = error.code === "23505" ? "That username is already in use. Choose another." : (error.message || "Profile could not be saved.");
      notice("pageNotice", message, "error");
    } finally {
      busy(button, false, "Save changes ↗");
    }
  }
  async function updatePrivacy() {
    const discoverable = $("discoverable").checked;
    const showOnline = $("showOnline").checked;
    $("discoverable").disabled = true;
    $("showOnline").disabled = true;
    try {
      const { data, error } = await db.from("community_profiles").update({
        discoverable, show_online: showOnline, updated_at: new Date().toISOString()
      }).eq("id", user.id).select("id,username,display_name,bio,avatar_path,discoverable,show_online,created_at,updated_at").single();
      if (error) throw error;
      community = data;
      notice("privacyNotice", "Privacy settings saved.", "success");
    } catch (error) {
      $("discoverable").checked = community?.discoverable !== false;
      $("showOnline").checked = community?.show_online !== false;
      notice("privacyNotice", error.message || "Privacy settings could not be saved.", "error");
    } finally {
      $("discoverable").disabled = false;
      $("showOnline").disabled = false;
    }
  }
  async function uploadAvatar() {
    const input = $("avatarInput");
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast("Choose a JPG, PNG or WebP image.");
    if (file.size > 5 * 1024 * 1024) return toast("Profile photos must be 5 MB or smaller.");
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `avatars/${user.id}/${crypto.randomUUID()}-${safeName}`;
    const label = document.querySelector(".avatar-edit");
    label.style.pointerEvents = "none";
    try {
      const { error: uploadError } = await db.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type, cacheControl: "3600" });
      if (uploadError) throw uploadError;
      const [a, c] = await Promise.all([
        db.from("profiles").update({ avatar_path: path, updated_at: new Date().toISOString() }).eq("id", user.id),
        db.from("community_profiles").update({ avatar_path: path, updated_at: new Date().toISOString() }).eq("id", user.id)
      ]);
      if (a.error) throw a.error;
      if (c.error) throw c.error;
      account.avatar_path = path;
      community.avatar_path = path;
      await loadAvatar(path);
      toast("Profile photo updated.");
    } catch (error) {
      toast(error.message || "Profile photo could not be uploaded.");
    } finally {
      label.style.pointerEvents = "";
    }
  }
  async function changePassword(event) {
    event.preventDefault();
    const password = $("newPassword").value;
    if (password.length < 12) return notice("passwordNotice", "Use at least 12 characters.", "error");
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) return notice("passwordNotice", "Include uppercase, lowercase, a number and a special character.", "error");
    if (password !== $("confirmPassword").value) return notice("passwordNotice", "The passwords do not match.", "error");
    const button = $("changePassword");
    busy(button, true, "Updating…");
    try {
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
      $("passwordForm").reset();
      notice("passwordNotice", "Password updated successfully.", "success");
    } catch (error) {
      notice("passwordNotice", error.message || "Password update failed.", "error");
    } finally {
      busy(button, false, "Update password");
    }
  }
  async function changeEmail(event) {
    event.preventDefault();
    const email = $("newEmail").value.trim().toLowerCase();
    if (!email || email === (user.email || "").toLowerCase()) return notice("emailNotice", "Enter a different email address.", "error");
    const button = $("changeEmail");
    busy(button, true, "Requesting…");
    try {
      const { error } = await db.auth.updateUser({ email });
      if (error) throw error;
      $("emailForm").reset();
      notice("emailNotice", "Email change requested. Follow the confirmation instructions sent by Supabase.", "success");
    } catch (error) {
      notice("emailNotice", error.message || "Email change could not be requested.", "error");
    } finally {
      busy(button, false, "Change email");
    }
  }
  async function copyReferral() {
    const code = account?.referral_code;
    if (!code) return toast("No referral code is assigned to this account.");
    try {
      await navigator.clipboard.writeText(code);
      toast("Referral code copied.");
    } catch (_) {
      toast(`Referral code: ${code}`);
    }
  }
  function exportData() {
    if (!account || !community || !user) return;
    const payload = {
      export_type: "DEVTOOLBOX profile export",
      exported_at: new Date().toISOString(),
      account: {
        id: user.id, email: user.email,
        email_verified: Boolean(user.email_confirmed_at || user.confirmed_at),
        created_at: user.created_at, last_sign_in_at: user.last_sign_in_at
      },
      profile: {
        username: account.username, display_name: account.display_name,
        whatsapp: account.whatsapp, referral_code: account.referral_code
      },
      community_profile: {
        username: community.username, display_name: community.display_name,
        bio: community.bio, discoverable: community.discoverable,
        show_online: community.show_online
      },
      note: "This export contains basic account and profile information only. It does not include passwords, wallet transactions, payment evidence or private messages."
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `devtoolbox-profile-${account.username || "member"}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Profile data export prepared.");
  }
  async function signOut() {
    const button = $("signOutButton");
    if (!confirm("Sign out of DevToolbox on this device?")) return;
    busy(button, true, "Signing out…");
    try {
      const { error } = await db.auth.signOut();
      if (error) throw error;
      location.replace("index.html");
    } catch (error) {
      busy(button, false, "Sign out of account");
      toast(error.message || "Sign out failed.");
    }
  }
  document.addEventListener("DOMContentLoaded", async () => {
    $("profileForm").addEventListener("submit", saveProfile);
    $("passwordForm").addEventListener("submit", changePassword);
    $("emailForm").addEventListener("submit", changeEmail);
    $("avatarInput").addEventListener("change", uploadAvatar);
    $("discoverable").addEventListener("change", updatePrivacy);
    $("showOnline").addEventListener("change", updatePrivacy);
    $("copyReferral").addEventListener("click", copyReferral);
    $("exportData").addEventListener("click", exportData);
    $("signOutButton").addEventListener("click", signOut);
    $("bio").addEventListener("input", () => $("bioCount").textContent = String($("bio").value.length));
    try {
      await load();
      db.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || !session) location.replace("index.html");
      });
    } catch (error) {
      console.error("Profile initialisation failed:", error);
      notice("pageNotice", error.message || "Profile could not load. Refresh and try again.", "error");
    }
  });
})();
