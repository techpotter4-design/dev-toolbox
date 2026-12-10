import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CONFIG = window.DEV_TOOLBOX_CONFIG || {};
const SUPABASE_URL = CONFIG.supabaseUrl || "https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY = CONFIG.supabaseAnonKey || "";
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

let supabase = null;
let currentUser = null;
let currentProfile = null;

const safeText = (value, fallback = "") => typeof value === "string" && value.trim() ? value.trim() : fallback;
const initials = (value) => safeText(value, "D").split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
const showToast = (message, type = "success") => {
  const region = $("#toastRegion");
  if (!region) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type === "error" ? "error" : ""}`;
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => toast.remove(), 3800);
};

function setTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  const state = $("#themeState");
  if (state) state.textContent = next[0].toUpperCase() + next.slice(1);
  const button = $("#themeToggle");
  if (button) button.setAttribute("aria-label", `Switch to ${next === "dark" ? "light" : "dark"} theme`);
  try { localStorage.setItem("dev-toolbox-theme", next); } catch { /* storage may be unavailable */ }
}

function initTheme() {
  let saved = "dark";
  try { saved = localStorage.getItem("dev-toolbox-theme") || "dark"; } catch { /* use default */ }
  setTheme(saved);
  $("#themeToggle")?.addEventListener("click", () => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });
}

function setSessionUI(user, profile = null) {
  currentUser = user || null;
  currentProfile = profile || null;
  const email = safeText(user?.email, "Not signed in");
  const displayName = safeText(profile?.display_name) ||
    safeText(profile?.full_name) ||
    safeText(profile?.username) ||
    safeText(user?.user_metadata?.full_name) ||
    safeText(user?.user_metadata?.name) ||
    (user?.email ? user.email.split("@")[0] : "Developer");
  const avatarText = initials(displayName);

  $("#topUserName").textContent = displayName;
  $("#topAvatar").textContent = avatarText;
  $("#welcomeName").textContent = displayName;
  $("#welcomeAvatar").textContent = avatarText;
  $("#profileName").textContent = displayName;
  $("#profileEmail").textContent = email;
  $("#profileAvatar").textContent = avatarText;
  $("#accountEmail").textContent = email;
  $("#accountStatus").textContent = user ? "Authenticated" : "Guest session";
  $("#accountCaption").textContent = user ? "Supabase Auth session detected" : "Sign in to access your account";
  $("#accountRule").style.width = user ? "100%" : "18%";
  $("#terminalAccount").textContent = user ? "Authenticated session detected." : "No authenticated session detected.";
  $("#profileState").textContent = user ? "SIGNED IN" : "GUEST";
  $("#logoutButton").disabled = !user;
  $("#profileMessage").textContent = user
    ? "Signed-in identity verified. Profile details are read from public.profiles when a matching record is available."
    : "Sign in through your existing DEV TOOLBOX authentication page to load your account profile.";
}

async function loadProfile(user) {
  if (!user || !supabase) {
    setSessionUI(user, null);
    return;
  }

  // Read the existing profile record. No profile schema or columns are created here.
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.warn("Profile lookup unavailable:", error.message);
    setSessionUI(user, null);
    $("#profileMessage").textContent = "Your sign-in is valid, but the existing profile record could not be loaded. Check the public.profiles schema and its SELECT policy.";
    return;
  }
  setSessionUI(user, data);
}

async function initSupabase() {
  if (!SUPABASE_KEY) {
    setSessionUI(null, null);
    $("#terminalAccount").textContent = "Supabase publishable key not configured.";
    $("#profileMessage").textContent = "Add the DEV TOOLBOX Supabase publishable (or anon) key to DEV_TOOLBOX_CONFIG. Never use a service-role key in this file.";
    showToast("Supabase key is not configured. Dashboard is in display-only mode.", "error");
    return;
  }

  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    await loadProfile(data.session?.user || null);
    supabase.auth.onAuthStateChange((_event, session) => {
      // Avoid blocking the auth callback while profile data is fetched.
      queueMicrotask(() => loadProfile(session?.user || null));
    });
  } catch (error) {
    console.error("Supabase initialization failed:", error);
    setSessionUI(null, null);
    $("#profileMessage").textContent = "The dashboard could not initialize Supabase. Verify the project URL, publishable key and network connection.";
    showToast("Could not connect to the account service.", "error");
  }
}

function initNavigation() {
  const sidebar = $("#desktopSidebar");
  const backdrop = $("#mobileNavBackdrop");
  const menuButton = $("#mobileMenuButton");
  const closeButton = $("#sidebarCloseButton");
  const closeMenu = () => {
    sidebar.classList.remove("is-open");
    backdrop.hidden = true;
    document.body.classList.remove("sidebar-open");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Open navigation");
  };
  menuButton.addEventListener("click", () => {
    const open = sidebar.classList.toggle("is-open");
    backdrop.hidden = !open;
    document.body.classList.toggle("sidebar-open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  });
  closeButton?.addEventListener("click", closeMenu);
  backdrop.addEventListener("click", closeMenu);
  $$(".product-nav .nav-link").forEach(link => link.addEventListener("click", closeMenu));

  const updateActive = (section) => {
    $$("[data-section]").forEach(link => link.classList.toggle("active", link.dataset.section === section));
    const title = section === "toolbox" ? "Developer tools" :
      section === "activity" ? "Activity" :
      section === "profile" ? "Profile" :
      section === "referrals" ? "Referrals" :
      section === "notifications" ? "Notifications" :
      section === "billing" ? "Billing & access" :
      section === "resources" ? "Resources" : "Overview";
    $("#breadcrumbCurrent").textContent = title;
  };

  $$("[data-section]").forEach(link => link.addEventListener("click", () => {
    updateActive(link.dataset.section);
    closeMenu();
  }));
  $$("[data-go]").forEach(control => control.addEventListener("click", () => {
    const target = control.dataset.go;
    document.getElementById(target)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    updateActive(target);
  }));

  const sections = ["overview", "toolbox", "activity", "profile", "referrals", "notifications", "billing", "resources"]
    .map(id => document.getElementById(id)).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) updateActive(visible.target.id);
    }, { rootMargin: "-20% 0px -65% 0px", threshold: [0, .15, .4] });
    sections.forEach(section => observer.observe(section));
  }
}

function initAccountActions() {
  $("#refreshAccount").addEventListener("click", async () => {
    if (!supabase) {
      showToast("Account service is not configured.", "error");
      return;
    }
    const button = $("#refreshAccount");
    button.disabled = true;
    button.textContent = "Refreshing…";
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      await loadProfile(data.user || null);
      showToast("Account information refreshed.");
    } catch (error) {
      console.error(error);
      showToast("Unable to refresh account information.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "Refresh account";
    }
  });

  $("#logoutButton").addEventListener("click", async () => {
    if (!supabase || !currentUser) return;
    const button = $("#logoutButton");
    button.disabled = true;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setSessionUI(null, null);
      showToast("You have been signed out.");
    } catch (error) {
      console.error(error);
      showToast("Sign out failed. Please try again.", "error");
      button.disabled = false;
    }
  });
}

function initYear() {
  $("#currentYear").textContent = String(new Date().getFullYear());
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initNavigation();
  initAccountActions();
  initYear();
  initSupabase();
});
