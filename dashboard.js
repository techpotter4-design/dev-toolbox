(() => {
  "use strict";

  // Keep the existing Supabase project and wallet RPC unchanged.
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const FAVORITES_KEY = "devtoolbox.dashboard.v2.favorites";
  const RECENT_KEY = "devtoolbox.dashboard.v2.recent";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  let db = null;
  let activeCategory = "all";
  let favoritesOnly = false;
  let searchOpen = false;
  let toastTimer = null;

  const setText = (selector, value) => {
    const node = $(selector);
    if (node) node.textContent = value;
  };
  const formatCoins = value => Number(value ?? 0).toLocaleString();

  function showToast(message) {
    const node = $("#toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2800);
  }

  function readStoredArray(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.warn(`Could not read ${key}:`, error);
      return [];
    }
  }

  function writeStoredArray(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.warn(`Could not save ${key}:`, error);
      showToast("Your browser could not save this preference.");
      return false;
    }
  }

  function updateDate() {
    const now = new Date();
    setText("#year", now.getFullYear());
    setText("#dateStamp", now.toLocaleDateString(undefined, {
      weekday: "short", day: "2-digit", month: "short"
    }).toUpperCase());
  }

  function updateGreeting(user) {
    const metadata = user?.user_metadata || {};
    const fullName = metadata.display_name || metadata.full_name || metadata.username || metadata.name || "";
    const firstName = String(fullName).trim().split(/\s+/)[0];
    setText("#welcomeName", firstName ? `, ${firstName}.` : "!");
  }

  function initDrawer() {
    const sidebar = $("#sidebar");
    const menuButton = $("#menuButton");
    const scrim = $("#drawerScrim");
    if (!sidebar || !menuButton || !scrim) return;

    const close = () => {
      sidebar.classList.remove("open");
      scrim.classList.remove("visible");
      menuButton.setAttribute("aria-expanded", "false");
      document.body.classList.remove("drawer-open");
    };
    const open = () => {
      sidebar.classList.add("open");
      scrim.classList.add("visible");
      menuButton.setAttribute("aria-expanded", "true");
      document.body.classList.add("drawer-open");
    };

    menuButton.addEventListener("click", () => {
      sidebar.classList.contains("open") ? close() : open();
    });
    scrim.addEventListener("click", close);
    $$(".side-link", sidebar).forEach(link => link.addEventListener("click", () => {
      if (window.innerWidth <= 700) close();
    }));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") close();
    });
  }

  function scrollToTools(event) {
    const target = $("#tool-library");
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (window.innerWidth <= 700 && $("#sidebar")?.classList.contains("open")) {
      $("#sidebar").classList.remove("open");
      $("#drawerScrim")?.classList.remove("visible");
      $("#menuButton")?.setAttribute("aria-expanded", "false");
    }
  }

  function initScrollLinks() {
    $$('[data-scroll-tools]').forEach(link => link.addEventListener("click", scrollToTools));
  }

  function openSearch() {
    const form = $("#searchForm");
    const input = $("#globalSearch");
    if (!form || !input) return;
    searchOpen = true;
    form.classList.add("mobile-open");
    setTimeout(() => input.focus(), 30);
  }

  function closeSearch(clear = false) {
    const form = $("#searchForm");
    const input = $("#globalSearch");
    const clearButton = $("#closeSearch");
    searchOpen = false;
    form?.classList.remove("mobile-open");
    if (clear && input) input.value = "";
    if (clearButton) clearButton.hidden = !input?.value;
    applyToolFilters();
  }

  function initSearch() {
    const form = $("#searchForm");
    const input = $("#globalSearch");
    const toggle = $("#searchToggle");
    const clearButton = $("#closeSearch");
    if (!form || !input) return;

    toggle?.addEventListener("click", () => {
      if (searchOpen) closeSearch();
      else openSearch();
    });
    clearButton?.addEventListener("click", () => {
      closeSearch(true);
      if (window.innerWidth > 700) input.focus();
    });
    input.addEventListener("input", () => {
      if (clearButton) clearButton.hidden = !input.value;
      applyToolFilters();
    });
    form.addEventListener("submit", event => event.preventDefault());

    document.addEventListener("keydown", event => {
      const isShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (isShortcut) {
        event.preventDefault();
        openSearch();
      }
      if (event.key === "Escape" && searchOpen) closeSearch();
    });
  }

  function getFavorites() {
    return readStoredArray(FAVORITES_KEY).filter(value => typeof value === "string");
  }

  function getRecent() {
    return readStoredArray(RECENT_KEY).filter(value => typeof value === "string");
  }

  function renderFavorites() {
    const favorites = getFavorites();
    $$("[data-favorite]").forEach(button => {
      const selected = favorites.includes(button.dataset.favorite);
      button.setAttribute("aria-pressed", String(selected));
      const toolName = $(".tool-card h3", button.closest(".tool-card"))?.textContent || "tool";
      button.setAttribute("aria-label", `${selected ? "Remove" : "Add"} ${toolName} ${selected ? "from" : "to"} favorites`);
    });
    setText("#favoriteCount", favorites.length);
  }

  function toggleFavorite(toolId) {
    const favorites = getFavorites();
    const next = favorites.includes(toolId)
      ? favorites.filter(id => id !== toolId)
      : [...favorites, toolId];
    if (writeStoredArray(FAVORITES_KEY, next)) {
      renderFavorites();
      applyToolFilters();
      showToast(next.includes(toolId) ? "Added to your favorites." : "Removed from your favorites.");
    }
  }

  function recordRecent(toolId) {
    const recent = getRecent().filter(id => id !== toolId);
    recent.unshift(toolId);
    writeStoredArray(RECENT_KEY, recent.slice(0, 7));
  }

  function applyToolFilters() {
    const query = String($("#globalSearch")?.value || "").trim().toLowerCase();
    const favorites = getFavorites();
    const cards = $$(".tool-card", $("#toolGrid"));
    const sortMode = $("#toolSort")?.value || "default";
    let visible = 0;

    cards.forEach(card => {
      const matchesCategory = activeCategory === "all" || card.dataset.category === activeCategory;
      const haystack = `${card.dataset.search || ""} ${card.textContent}`.toLowerCase();
      const matchesSearch = !query || haystack.includes(query);
      const matchesFavorite = !favoritesOnly || favorites.includes(card.dataset.toolId);
      const show = matchesCategory && matchesSearch && matchesFavorite;
      card.hidden = !show;
      if (show) visible += 1;
    });

    if (sortMode === "az") {
      cards.sort((a, b) => $("h3", a).textContent.localeCompare($("h3", b).textContent));
    } else if (sortMode === "recent") {
      const recent = getRecent();
      cards.sort((a, b) => {
        const ai = recent.indexOf(a.dataset.toolId);
        const bi = recent.indexOf(b.dataset.toolId);
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      });
    } else {
      const order = ["bughunt", "errors", "regex", "network", "speed", "git", "cheatsheets"];
      cards.sort((a, b) => order.indexOf(a.dataset.toolId) - order.indexOf(b.dataset.toolId));
    }
    const grid = $("#toolGrid");
    cards.forEach(card => grid.appendChild(card));

    const empty = $("#noResults");
    if (empty) empty.hidden = visible !== 0;
    setText("#visibleToolCount", visible);
  }

  function initToolControls() {
    const grid = $("#toolGrid");
    if (!grid) return;

    $$("[data-filter]").forEach(button => button.addEventListener("click", () => {
      activeCategory = button.dataset.filter;
      $$("[data-filter]").forEach(chip => {
        const active = chip === button;
        chip.classList.toggle("active", active);
        chip.setAttribute("aria-pressed", String(active));
      });
      applyToolFilters();
    }));

    $("#favoritesToggle")?.addEventListener("click", event => {
      favoritesOnly = !favoritesOnly;
      event.currentTarget.setAttribute("aria-pressed", String(favoritesOnly));
      applyToolFilters();
    });
    $("#toolSort")?.addEventListener("change", applyToolFilters);
    $("#resetFilters")?.addEventListener("click", () => {
      activeCategory = "all";
      favoritesOnly = false;
      $$("[data-filter]").forEach(chip => {
        const active = chip.dataset.filter === "all";
        chip.classList.toggle("active", active);
        chip.setAttribute("aria-pressed", String(active));
      });
      $("#favoritesToggle")?.setAttribute("aria-pressed", "false");
      $("#toolSort").value = "default";
      closeSearch(true);
      applyToolFilters();
    });

    grid.addEventListener("click", event => {
      const favoriteButton = event.target.closest("[data-favorite]");
      if (favoriteButton) {
        event.preventDefault();
        event.stopPropagation();
        toggleFavorite(favoriteButton.dataset.favorite);
        return;
      }
      const link = event.target.closest("[data-tool-link]");
      if (link) recordRecent(link.closest(".tool-card")?.dataset.toolId);
    });

    renderFavorites();
    applyToolFilters();
  }

  async function loadWallet() {
    const { data, error } = await db.rpc("wallet_get_my_balance");
    if (error) throw error;
    if (!data || data.balance_available == null) {
      throw new Error("Wallet service returned no available balance.");
    }
    const balance = formatCoins(data.balance_available);
    setText("#headerBalance", balance);
    setText("#mainBalance", balance);
    setText("#totalReceived", formatCoins(data.total_received));
    setText("#totalSpent", formatCoins(data.total_spent));
    setText("#walletStatus", "Balance retrieved securely from your account.");
  }

  async function countRows(table, column, userId, refine) {
    let query = db.from(table).select("id", { count: "exact", head: true }).eq(column, userId);
    if (typeof refine === "function") query = refine(query);
    const { count, error } = await query;
    if (error) {
      console.warn(`Could not count ${table}:`, error.message);
      return null;
    }
    return count || 0;
  }

  async function loadActivity(userId) {
    const [ai, bugs, code, community] = await Promise.all([
      countRows("anonymous_messages", "user_id", userId, query => query.eq("role", "user")),
      countRows("bug_hunt_scans", "user_id", userId),
      countRows("code_explainer_history", "user_id", userId),
      countRows("community_messages", "sender_id", userId)
    ]);
    setText("#aiQuestions", ai === null ? "—" : formatCoins(ai));
    setText("#bugScans", bugs === null ? "—" : formatCoins(bugs));
    setText("#codeReports", code === null ? "—" : formatCoins(code));
    setText("#communityMessages", community === null ? "—" : formatCoins(community));
  }

  async function loadNotifications(userId) {
    const { count, error } = await db.from("user_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
    const dot = $("#notificationDot");
    if (!dot) return;
    if (error) {
      console.warn("Notification badge unavailable:", error.message);
      dot.hidden = true;
    } else {
      dot.hidden = !(count > 0);
    }
  }

  async function initDashboard() {
    if (!window.supabase?.createClient) {
      showToast("Authentication service could not load. Check your connection.");
      return;
    }

    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    const { data, error } = await db.auth.getUser();
    if (error || !data?.user) {
      window.location.replace("index.html");
      return;
    }

    updateGreeting(data.user);

    const walletTask = loadWallet().catch(error => {
      console.error("Wallet balance failed:", error);
      setText("#headerBalance", "Unavailable");
      setText("#mainBalance", "Unavailable");
      setText("#walletStatus", "Could not retrieve your balance. Open Wallet to inspect the account.");
      showToast("Wallet could not load. Your coins were not changed.");
    });

    await Promise.all([
      walletTask,
      loadActivity(data.user.id),
      loadNotifications(data.user.id)
    ]);

    const signOutButton = $("#signOutButton");
    signOutButton?.addEventListener("click", async () => {
      signOutButton.disabled = true;
      const { error: signOutError } = await db.auth.signOut();
      if (signOutError) {
        signOutButton.disabled = false;
        showToast(signOutError.message || "Sign out failed.");
        return;
      }
      window.location.replace("index.html");
    });

    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) window.location.replace("index.html");
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    updateDate();
    initDrawer();
    initScrollLinks();
    initSearch();
    initToolControls();
    if (window.lucide?.createIcons) window.lucide.createIcons();
    initDashboard().catch(error => {
      console.error("Dashboard initialization failed:", error);
      showToast("Dashboard could not finish loading. Reload and try again.");
    });
  });
})();
