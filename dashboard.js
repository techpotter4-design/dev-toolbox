/* DEV TOOLBOX dashboard shell.
   Feature logic remains in each feature's own page/module.
   Uses the public Supabase publishable key only. Never expose service-role keys here. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const toast = (message) => {
    const node = $("#toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => node.classList.remove("show"), 2800);
  };

  const getInitials = (value) => {
    const clean = String(value || "U").trim();
    const parts = clean.split(/[\s@._-]+/).filter(Boolean);
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  const goToLogin = () => {
    const current = window.location.pathname;
    if (!current.endsWith("/index.html") && !current.endsWith("/")) {
      window.location.replace("index.html");
    } else if (current.endsWith("/")) {
      window.location.replace("index.html");
    }
  };

  function setupDrawer() {
    const drawer = $("#drawer");
    const menu = $("#menuButton");
    const scrim = $("#scrim");
    if (!drawer || !menu || !scrim) return;

    const close = () => {
      drawer.classList.remove("open");
      scrim.classList.remove("visible");
      menu.setAttribute("aria-expanded", "false");
      document.body.classList.remove("drawer-open");
    };

    menu.addEventListener("click", () => {
      const open = !drawer.classList.contains("open");
      drawer.classList.toggle("open", open);
      scrim.classList.toggle("visible", open);
      menu.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("drawer-open", open);
    });

    scrim.addEventListener("click", close);
    $$(".drawer-link", drawer).forEach((link) => {
      link.addEventListener("click", () => {
        if (window.innerWidth <= 760) close();
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) close();
    });
  }

  function setupTheme() {
    const button = $("#themeButton");
    let theme = "dark";
    try {
      theme = localStorage.getItem("devtoolbox-theme") || "dark";
    } catch (_) {}
    if (theme === "light") document.body.classList.add("light");

    const updateLabel = () => {
      const light = document.body.classList.contains("light");
      button?.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
      button?.setAttribute("title", light ? "Switch to dark theme" : "Switch to light theme");
    };
    updateLabel();

    button?.addEventListener("click", () => {
      document.body.classList.toggle("light");
      const next = document.body.classList.contains("light") ? "light" : "dark";
      try {
        localStorage.setItem("devtoolbox-theme", next);
      } catch (_) {}
      updateLabel();
    });
  }

  function setupToolFilters() {
    const cards = $$(".tool-card");
    const tabs = $$(".filter-tab");
    const search = $("#globalSearch");
    const clear = $("#clearSearch");
    const noResults = $("#noResults");
    const searchResults = $("#searchResults");
    let activeFilter = "all";

    const apply = () => {
      const query = (search?.value || "").trim().toLowerCase();
      let visible = 0;
      const matches = [];

      cards.forEach((card) => {
        const categoryMatch = activeFilter === "all" || card.dataset.category === activeFilter;
        const searchable = `${card.dataset.search || ""} ${card.textContent || ""}`.toLowerCase();
        const queryMatch = !query || searchable.includes(query);
        const show = categoryMatch && queryMatch;
        card.hidden = !show;
        if (show) {
          visible += 1;
          matches.push({ title: $("h3", card)?.textContent || "Tool", href: card.getAttribute("href") });
        }
      });

      if (noResults) noResults.hidden = visible !== 0;
      if (clear) clear.hidden = !query;
      if (searchResults) {
        if (query) {
          searchResults.hidden = false;
          searchResults.replaceChildren();
          const heading = document.createElement("strong");
          heading.textContent = "SEARCH RESULTS / TOOL DIRECTORY";
          searchResults.appendChild(heading);
          if (matches.length) {
            matches.forEach((match) => {
              const link = document.createElement("a");
              link.href = match.href;
              link.textContent = match.title;
              searchResults.appendChild(link);
            });
          } else {
            const note = document.createElement("span");
            note.textContent = "No matching tool found in the current directory.";
            note.style.color = "var(--muted)";
            note.style.fontSize = "10px";
            searchResults.appendChild(note);
          }
        } else {
          searchResults.hidden = true;
          searchResults.replaceChildren();
        }
      }
    };

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        activeFilter = tab.dataset.filter || "all";
        tabs.forEach((item) => item.classList.toggle("active", item === tab));
        apply();
      });
    });
    search?.addEventListener("input", apply);
    clear?.addEventListener("click", () => {
      search.value = "";
      search.focus();
      apply();
    });
    apply();
  }

  function setupBottomNavigation() {
    const links = $$(".bottom-link");
    links.forEach((link) => {
      link.addEventListener("click", () => {
        links.forEach((item) => {
          item.classList.remove("active");
          item.removeAttribute("aria-current");
        });
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      });
    });
  }

  function setAccountIdentity(user) {
    const metadata = user.user_metadata || {};
    const email = user.email || "Authenticated user";
    const name = metadata.username || metadata.full_name || metadata.name || email.split("@")[0];
    const tag = getInitials(name);

    const values = {
      "#userEmail": email,
      "#headerName": name,
      "#avatarInitials": tag,
      "#largeAvatarInitials": tag,
      "#accountName": name,
      "#accountEmail": email
    };
    Object.entries(values).forEach(([selector, value]) => {
      const node = $(selector);
      if (node) node.textContent = value;
    });

    const connection = $("#connectionText");
    if (connection) connection.textContent = "Authenticated account active";
  }

  async function initAuth() {
    if (!window.supabase?.createClient) {
      const connection = $("#connectionText");
      if (connection) connection.textContent = "Authentication library unavailable";
      toast("Could not load the authentication service. Check your connection.");
      return;
    }

    const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) {
      goToLogin();
      return;
    }

    setAccountIdentity(data.user);

    const signOut = async () => {
      const button = $("#signOutButton");
      if (button) button.disabled = true;
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) {
        if (button) button.disabled = false;
        toast("Sign out failed. Please try again.");
        return;
      }
      goToLogin();
    };

    $("#signOutButton")?.addEventListener("click", signOut);
    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) goToLogin();
      if (event === "USER_UPDATED" && session?.user) setAccountIdentity(session.user);
    });
  }

  function setDateAndYear() {
    const now = new Date();
    const year = $("#year");
    const date = $("#dateStamp");
    if (year) year.textContent = String(now.getFullYear());
    if (date) {
      date.textContent = now.toLocaleDateString(undefined, {
        weekday: "short", day: "2-digit", month: "short", year: "numeric"
      }).toUpperCase();
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    setDateAndYear();
    setupDrawer();
    setupTheme();
    setupToolFilters();
    setupBottomNavigation();
    initAuth().catch((error) => {
      console.error("DEV TOOLBOX dashboard initialization failed:", error);
      toast("Workspace initialization failed. Please reload the page.");
    });
  });
})();
