/* DEV TOOLBOX dashboard controller */
(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const DASHBOARD_URL = new URL("dashboard.html", location.href).href;
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  let client, currentUser, currentProfile, toastTimer;

  function toast(message) {
    const el = $("#toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function initials(value) {
    const parts = String(value || "Developer").trim().split(/\s+/).filter(Boolean);
    return parts.slice(0,2).map(x => x[0].toUpperCase()).join("") || "DT";
  }
  function safeText(value, fallback="Developer") { return typeof value === "string" && value.trim() ? value.trim() : fallback; }

  async function initAuth() {
    if (!window.supabase?.createClient) throw new Error("Supabase client library did not load.");
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) { location.replace("index.html"); return false; }
    currentUser = data.user;
    if (!(currentUser.email_confirmed_at || currentUser.confirmed_at)) {
      await client.auth.signOut(); location.replace("index.html?verification=required"); return false;
    }
    return true;
  }

  async function loadProfile() {
    const meta = currentUser.user_metadata || {};
    let profile = null;
    const { data } = await client.from("profiles")
      .select("username,display_name,whatsapp,referral_code")
      .eq("id", currentUser.id).maybeSingle();
    profile = data || {};
    currentProfile = profile;
    const display = safeText(profile.display_name || meta.display_name || meta.username || currentUser.email?.split("@")[0]);
    const username = safeText(profile.username || meta.username, "Not set");
    const phone = profile.whatsapp || meta.whatsapp || "not set";
    $("#welcomeName").textContent = display.toLowerCase().replace(/\s+/g, "_");
    $("#profileName").textContent = display;
    $("#profileEmail").textContent = currentUser.email || "";
    $("#profilePhone").textContent = `WhatsApp: ${phone}`;
    $("#profileInitials").textContent = initials(display);
    $("#topAvatar").textContent = initials(display);
    $("#displayNameInput").value = profile.display_name || meta.display_name || "";
    $("#usernameDisplay").value = username;
    const code = profile.referral_code;
    const link = code ? `${location.origin}${location.pathname.replace(/[^/]*$/, "")}index.html?ref=${encodeURIComponent(code)}` : "";
    $("#referralLink").value = link || "Your referral code is not available yet.";
    if (!code) $("#referralFeedback").textContent = "Referral code has not been assigned to this profile yet.";
  }

  function switchView(view) {
    const target = $(`#view-${view}`);
    if (!target) return;
    $$(".view").forEach(v => v.classList.remove("active-view"));
    target.classList.add("active-view");
    $$(".nav-item,.bottom-item").forEach(b => b.classList.toggle("active", b.dataset.view === view));
    const title = view === "api" ? "API laboratory" : view === "snippets" ? "Snippet vault" :
      view === "workspace" ? "Developer workspace" : view === "challenges" ? "Code challenges" :
      view === "community" ? "Developer network" : view === "resources" ? "Resources" :
      view.charAt(0).toUpperCase() + view.slice(1);
    $("#crumbTitle").textContent = title;
    $("#sidebar").classList.remove("open"); $("#mobileScrim").classList.remove("show");
    window.scrollTo({top:0,behavior:"smooth"});
  }

  function bindNavigation() {
    document.addEventListener("click", e => {
      const btn = e.target.closest("[data-view]");
      if (btn) { e.preventDefault(); switchView(btn.dataset.view); }
    });
    $("#menuButton").addEventListener("click", () => {
      $("#sidebar").classList.add("open"); $("#mobileScrim").classList.add("show");
    });
    $("#mobileScrim").addEventListener("click", () => {
      $("#sidebar").classList.remove("open"); $("#mobileScrim").classList.remove("show");
    });
  }

  function toggleTheme() {
    document.body.classList.toggle("light");
    const light = document.body.classList.contains("light");
    localStorage.setItem("devtoolbox-theme", light ? "light" : "dark");
    $("#themeToggle").textContent = light ? "☾" : "☼";
    toast(light ? "Light mode enabled" : "Dark mode enabled");
  }

  async function logout() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) { toast("Could not sign out. Please try again."); return; }
    location.replace("index.html");
  }

  function bindFocusAndChallenges() {
    const saved = localStorage.getItem("dt-focus");
    if (saved) $("#focusCurrent").innerHTML = `<span class="focus-check">✓</span><span></span>`, $("#focusCurrent span:last-child").textContent = saved;
    $("#saveFocus").addEventListener("click", () => {
      const value = $("#focusInput").value.trim();
      if (!value) { toast("Write a focus task first."); return; }
      localStorage.setItem("dt-focus", value);
      $("#focusCurrent").innerHTML = '<span class="focus-check">✓</span><span></span>';
      $("#focusCurrent span:last-child").textContent = value;
      $("#focusInput").value = ""; toast("Today's focus saved on this device.");
    });
    $("#checkAnswer").addEventListener("click", () => {
      const answer = Number($("#answerInput").value);
      $("#answerFeedback").textContent = answer === 30 ? "Correct. The gaps are 4, 6, 8, 10. Next gap: 12." : "Not quite. Compare the gaps between terms: 4, 6, 8…";
      $("#answerFeedback").style.color = answer === 30 ? "var(--green)" : "var(--muted)";
    });
    $("#submitChallenge").addEventListener("click", () => {
      const answer = Number($("#missingAnswer").value);
      $("#challengeFeedback").textContent = answer === 2 ? "Correct — 2 is missing from the range 0 to 3." : "Try again. Which value from 0, 1, 2, 3 is absent?";
    });
  }

  function bindPlayground() {
    $("#runCode").addEventListener("click", () => {
      const output = [];
      const safeConsole = { log: (...args) => output.push(args.map(v => typeof v === "string" ? v : JSON.stringify(v)).join(" ")),
        warn: (...args) => output.push("WARN: " + args.join(" ")), error: (...args) => output.push("ERROR: " + args.join(" ")) };
      try {
        // Runs user-entered code only in this page's isolated function scope.
        const run = new Function("console", `"use strict";\n${$("#codeEditor").value}`);
        run(safeConsole);
        $("#codeOutput").textContent = output.join("\n") || "Executed. No console output.";
      } catch (err) { $("#codeOutput").textContent = `${err.name}: ${err.message}`; }
    });
    $("#clearOutput").addEventListener("click", () => $("#codeOutput").textContent = "Console cleared.");
    $$(".copy-snippet").forEach(button => button.addEventListener("click", async () => {
      const code = button.parentElement.querySelector("pre").textContent;
      try { await navigator.clipboard.writeText(code); toast("Snippet copied."); }
      catch { toast("Clipboard permission was unavailable."); }
    }));
  }

  function bindApiLab() {
    $("#sendRequest").addEventListener("click", async () => {
      const status = $("#apiStatus"), output = $("#apiOutput"), method = $("#apiMethod").value;
      let url;
      try { url = new URL($("#apiUrl").value); if (!["http:","https:"].includes(url.protocol)) throw new Error(); }
      catch { status.textContent = "Enter a valid HTTP or HTTPS URL."; return; }
      status.textContent = "Sending request…"; output.textContent = "Waiting for response…";
      try {
        const options = { method, headers: { "Accept": "application/json" } };
        if (method === "POST") { options.headers["Content-Type"] = "application/json"; options.body = $("#apiBody").value; }
        const response = await fetch(url, options);
        const body = await response.text();
        let formatted = body; try { formatted = JSON.stringify(JSON.parse(body), null, 2); } catch {}
        status.textContent = `${response.status} ${response.statusText}`;
        output.textContent = formatted.slice(0, 12000);
      } catch (err) { status.textContent = `Request failed: ${err.message}`; output.textContent = "The endpoint may block browser requests (CORS), or the network request failed."; }
    });
  }

  function bindProfile() {
    $("#saveProfile").addEventListener("click", async () => {
      const name = $("#displayNameInput").value.trim();
      if (name.length < 2) { $("#profileFeedback").textContent = "Enter a display name with at least 2 characters."; return; }
      $("#saveProfile").disabled = true;
      const { error } = await client.from("profiles").update({ display_name: name }).eq("id", currentUser.id);
      $("#saveProfile").disabled = false;
      if (error) { $("#profileFeedback").textContent = "Could not save profile. Check the profiles table permissions."; return; }
      $("#profileName").textContent = name; $("#welcomeName").textContent = name.toLowerCase().replace(/\s+/g,"_");
      $("#profileInitials").textContent = initials(name); $("#topAvatar").textContent = initials(name);
      $("#profileFeedback").textContent = "Display name saved."; toast("Profile updated.");
    });
    $("#copyReferral").addEventListener("click", async () => {
      const link = $("#referralLink").value;
      if (!link.startsWith("http")) { toast("No referral link is assigned yet."); return; }
      try { await navigator.clipboard.writeText(link); $("#referralFeedback").textContent = "Invite link copied."; toast("Referral link copied."); }
      catch { toast("Clipboard permission was unavailable."); }
    });
  }

  function bindUI() {
    bindNavigation();
    $("#themeToggle").addEventListener("click", toggleTheme);
    $("#settingsTheme").addEventListener("click", toggleTheme);
    $("#logoutButton").addEventListener("click", logout);
    $("#settingsLogout").addEventListener("click", logout);
    bindFocusAndChallenges(); bindPlayground(); bindApiLab(); bindProfile();
    $("#todayLabel").textContent = new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric"}).format(new Date()).toUpperCase();
    if (localStorage.getItem("devtoolbox-theme") === "light") document.body.classList.add("light");
    $("#themeToggle").textContent = document.body.classList.contains("light") ? "☾" : "☼";
  }

  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const ok = await initAuth(); if (!ok) return;
      bindUI();
      await loadProfile();
    } catch (err) {
      console.error(err);
      document.body.innerHTML = `<main style="min-height:100vh;display:grid;place-items:center;padding:24px;color:#e7f2e9;background:#07130f;font:14px system-ui"><div><h2>Workspace could not start</h2><p>${String(err.message || err)}</p><a style="color:#38e58c" href="index.html">Return to sign in</a></div></main>`;
    }
  });
})();