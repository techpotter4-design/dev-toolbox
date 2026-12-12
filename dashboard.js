/* DEVTOOLBOX user dashboard — admin accounts are routed to admin.html */
(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  let supabaseClient;
  let currentUser;
  const $ = s => document.querySelector(s);

  function db() {
    if (!window.supabase?.createClient) throw new Error("Supabase authentication library is unavailable.");
    return supabaseClient ||= window.supabase.createClient(
      SUPABASE_URL, SUPABASE_KEY,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
    );
  }
  function icons() { window.lucide?.createIcons({ attrs: { "stroke-width": 1.8 } }); }
  function initials(value) {
    const parts = String(value || "Developer").trim().split(/\s+/);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
  }
  function notice(text) {
    let node = $("#notice");
    if (!node) {
      node = document.createElement("div");
      node.id = "notice";
      node.className = "notice";
      const anchor = $(".welcome-row") || $(".main-content") || document.body;
      anchor.append(node);
    }
    node.textContent = text;
  }
  async function signOutAndGoToLogin() {
    try { await db().auth.signOut(); } finally { location.replace("index.html"); }
  }

  async function load() {
    const { data: sessionData, error: sessionError } = await db().auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) { location.replace("index.html"); return; }

    const { data: userData, error: userError } = await db().auth.getUser();
    if (userError || !userData?.user) {
      await signOutAndGoToLogin();
      return;
    }
    currentUser = userData.user;

    // Fail closed: do not display the standard workspace if role verification fails.
    const { data: isAdmin, error: roleError } = await db().rpc("payment_is_admin", {
      p_user_id: currentUser.id
    });
    if (roleError) throw new Error(`Could not verify account permissions: ${roleError.message}`);
    if (isAdmin === true) {
      location.replace("admin.html");
      return;
    }

    const { data: profile, error: profileError } = await db()
      .from("profiles")
      .select("username,display_name,referral_code")
      .eq("id", currentUser.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const name = profile?.display_name || profile?.username ||
      currentUser.user_metadata?.username || currentUser.email?.split("@")[0] || "Developer";
    if ($("#welcomeName")) $("#welcomeName").textContent = name;
    if ($("#topUsername")) $("#topUsername").textContent = name;
    if ($("#avatarInitials")) $("#avatarInitials").textContent = initials(name);
    if ($("#referralCode")) $("#referralCode").textContent = profile?.referral_code || "CODE UNAVAILABLE";
    if ($("#todayDate")) {
      $("#todayDate").textContent = new Intl.DateTimeFormat(undefined, {
        weekday: "short", day: "2-digit", month: "short"
      }).format(new Date()).toUpperCase();
    }
    if ($("#year")) $("#year").textContent = new Date().getFullYear();
  }

  async function logout() {
    const button = $("#logoutButton");
    if (button) { button.disabled = true; button.textContent = "Signing out…"; }
    try {
      const { error } = await db().auth.signOut();
      if (error) throw error;
      location.replace("index.html");
    } catch (error) {
      if (button) { button.disabled = false; button.textContent = "Log out"; }
      notice(error.message || "Could not end your session. Check your connection and retry.");
    }
  }

  function setup() {
    $("#menuToggle")?.addEventListener("click", () => document.body.classList.add("nav-open"));
    $("#dockMenu")?.addEventListener("click", () => document.body.classList.add("nav-open"));
    $("#scrim")?.addEventListener("click", () => document.body.classList.remove("nav-open"));
    $("#logoutButton")?.addEventListener("click", logout);
    $("#profileButton")?.addEventListener("click", () => document.body.classList.toggle("nav-open"));
    $("#themeToggle")?.addEventListener("click", () => {
      const light = document.body.classList.toggle("light");
      try { localStorage.setItem("devtoolbox-theme", light ? "light" : "dark"); } catch {}
    });
    try {
      if (localStorage.getItem("devtoolbox-theme") === "light") document.body.classList.add("light");
    } catch {}
    $("#copyReferral")?.addEventListener("click", async () => {
      const code = $("#referralCode")?.textContent;
      if (!code || code === "CODE UNAVAILABLE") return;
      try {
        await navigator.clipboard.writeText(code);
        $("#copyReferral").innerHTML = '<i data-lucide="check"></i>';
        icons();
      } catch {
        notice("Clipboard unavailable. Select and copy the referral code manually.");
      }
    });
    document.querySelectorAll(".side-link[href^='#']").forEach(link => {
      link.addEventListener("click", () => document.body.classList.remove("nav-open"));
    });
  }

  async function init() {
    icons();
    setup();
    try {
      await load();
    } catch (error) {
      console.error("Dashboard initialization failed:", error);
      notice(error.message || "We could not load your workspace. Refresh or sign in again.");
    }
  }
  document.addEventListener("DOMContentLoaded", init, { once: true });
})();