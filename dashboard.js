(() => {
  "use strict";

  // This is the Supabase publishable key, which is intended for browser use.
  // Never place a Supabase service_role or secret key in this file.
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";

  const $ = (id) => document.getElementById(id);
  const notice = (message) => {
    const element = $("notice");
    element.textContent = message;
    element.hidden = false;
  };

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    notice("Supabase could not load. Check your internet connection and refresh.");
    return;
  }

  const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  // Theme preference is local presentation state only.
  const savedTheme = localStorage.getItem("devtoolbox-dashboard-theme");
  if (savedTheme === "light") document.body.classList.add("light");

  $("themeToggle").addEventListener("click", () => {
    const light = document.body.classList.toggle("light");
    localStorage.setItem("devtoolbox-dashboard-theme", light ? "light" : "dark");
  });

  $("todayLabel").textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long", month: "short", day: "numeric"
  }).format(new Date()).toUpperCase();

  async function loadAccount() {
    // getUser() validates the user with Supabase Auth instead of trusting
    // an unverified value read from browser storage.
    const { data, error } = await supabaseClient.auth.getUser();

    if (error || !data.user) {
      window.location.replace("index.html");
      return;
    }

    const user = data.user;
    $("emailLabel").textContent = user.email || "Authenticated account";

    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("username, display_name, avatar_path")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.warn("Profile could not be loaded:", profileError.message);
    }

    const metadata = user.user_metadata || {};
    const displayName = profile?.display_name || profile?.username ||
      metadata.display_name || metadata.username || "Developer";

    $("displayName").textContent = displayName;
    $("usernameLabel").textContent = profile?.username
      ? "@" + profile.username
      : (metadata.username ? "@" + metadata.username : "Developer account");
    $("avatar").textContent = (displayName.trim().charAt(0) || "D").toUpperCase();
  }

  $("signOut").addEventListener("click", async () => {
    const button = $("signOut");
    button.disabled = true;
    button.textContent = "Signing out…";

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      notice("Sign out failed. Please try again.");
      button.disabled = false;
      button.textContent = "Sign out ↗";
      return;
    }

    window.location.replace("index.html");
  });

  loadAccount().catch((error) => {
    console.error("Dashboard initialization failed:", error);
    window.location.replace("index.html");
  });
})();
