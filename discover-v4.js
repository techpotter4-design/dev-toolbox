(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const AVATAR_BUCKET = "community-media";
  const PAGE_SIZE = 30;
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);

  let user = null;
  let profile = null;
  let members = [];
  let totalCount = 0;
  let offset = 0;
  let filter = "all";
  let searchTimer = null;
  let presenceChannel = null;
  let onlineIds = new Set();
  let avatarCache = new Map();
  let selectedMember = null;
  let loading = false;
  let hasMore = false;
  let toastTimer = null;
  let requestSerial = 0;

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function initials(value) {
    const parts = String(value || "Member").trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || "M").slice(0, 2)).toUpperCase();
  }

  function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2600);
  }

  function setLoading(value) {
    loading = value;
    $("memberGrid").setAttribute("aria-busy", String(value));
    $("refreshMembers").disabled = value;
    $("loadMore").disabled = value;
  }

  async function signedAvatar(path) {
    if (!path) return "";
    if (avatarCache.has(path)) return avatarCache.get(path);
    const { data, error } = await db.storage.from(AVATAR_BUCKET).createSignedUrl(path, 3600);
    if (error) {
      console.warn("Could not sign member avatar:", error.message);
      return "";
    }
    avatarCache.set(path, data.signedUrl);
    return data.signedUrl;
  }

  function online(member) {
    return member.show_online !== false && onlineIds.has(member.id);
  }

  function avatarMarkup(member, className = "member-avatar") {
    const url = member.avatar_url;
    return `<span class="${className}">${url ? `<img src="${escapeHtml(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : escapeHtml(initials(member.display_name || member.username))}<i class="status-dot ${online(member) ? "online" : ""}" aria-label="${online(member) ? "Online" : "Offline"}"></i></span>`;
  }

  function visibleMembers() {
    return filter === "online" ? members.filter(online) : members;
  }

  function render() {
    const rows = visibleMembers();
    $("memberGrid").innerHTML = rows.map(member => {
      const name = member.display_name || member.username || "DevToolbox member";
      const bio = member.bio?.trim() || "This member has not added an introduction yet.";
      return `<article class="member-card" data-member-card="${escapeHtml(member.id)}">
        <div class="member-top">
          ${avatarMarkup(member)}
          <div class="member-name-wrap">
            <b class="member-name">${escapeHtml(name)}</b>
            <span class="member-handle">@${escapeHtml(member.username || "member")}</span>
          </div>
        </div>
        <p class="member-bio">${escapeHtml(bio)}</p>
        <div class="member-footer">
          <span class="member-state ${online(member) ? "online" : ""}"><i></i>${online(member) ? "Online now" : "Community member"}</span>
          <span class="member-actions">
            <button class="mini-button" type="button" data-view-member="${escapeHtml(member.id)}">View profile</button>
            <button class="mini-button primary" type="button" data-message-member="${escapeHtml(member.id)}">Message</button>
          </span>
        </div>
      </article>`;
    }).join("");

    if (!rows.length) {
      const searching = Boolean($("memberSearch").value.trim());
      $("memberGrid").innerHTML = `<div class="empty-state"><span class="empty-icon">⌕</span><b>${filter === "online" ? "No members online right now" : searching ? "No matching members" : "No members to show yet"}</b><small>${filter === "online" ? "Try All members to see everyone who has enabled discovery." : searching ? "Try a different name, username or keyword from a member bio." : "Registered members who enable member discovery will appear here."}</small></div>`;
    }

    const onlineCount = rows.filter(online).length;
    $("onlineCount").textContent = String(onlineCount);
    $("memberCount").textContent = String(totalCount);
    const query = $("memberSearch").value.trim();
    $("resultSummary").textContent = query
      ? `${rows.length} ${rows.length === 1 ? "member" : "members"} shown for “${query}”`
      : filter === "online"
        ? `${rows.length} online ${rows.length === 1 ? "member" : "members"} in the loaded directory`
        : `${members.length} of ${totalCount} discoverable ${totalCount === 1 ? "member" : "members"} loaded`;
    $("loadMore").hidden = !hasMore || filter === "online";
  }

  function safeSearchTerm(value) {
    return String(value || "").trim().replace(/[(),%_*]/g, " ").replace(/\s+/g, " ").slice(0, 60);
  }

  async function loadMembers({ reset = false } = {}) {
    if (loading) return;
    const serial = ++requestSerial;
    setLoading(true);
    if (reset) {
      offset = 0;
      members = [];
      hasMore = false;
      $("memberGrid").innerHTML = `<div class="loading-card"><span class="loader"></span><b>Finding community members</b><small>Loading registered, discoverable profiles…</small></div>`;
    }

    try {
      const term = safeSearchTerm($("memberSearch").value);
      let query = db.from("community_profiles")
        .select("id,username,display_name,bio,avatar_path,show_online", { count: "exact" })
        .eq("discoverable", true)
        .neq("id", user.id)
        .order("display_name", { ascending: true, nullsFirst: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (term) {
        const pattern = `%${term}%`;
        query = query.or(`display_name.ilike.${pattern},username.ilike.${pattern},bio.ilike.${pattern}`);
      }

      const { data, count, error } = await query;
      if (error) throw error;
      if (serial !== requestSerial) return;

      const rows = data || [];
      totalCount = Number(count || 0);
      const hydrated = await Promise.all(rows.map(async member => ({
        ...member,
        avatar_url: await signedAvatar(member.avatar_path)
      })));
      if (serial !== requestSerial) return;

      members = reset ? hydrated : members.concat(hydrated);
      offset = members.length;
      hasMore = rows.length === PAGE_SIZE && offset < totalCount;
      render();
    } catch (error) {
      console.error("Member directory error:", error);
      if (reset) {
        $("memberGrid").innerHTML = `<div class="empty-state"><span class="empty-icon">!</span><b>Directory could not load</b><small>${escapeHtml(error.message || "Please refresh and try again.")}</small></div>`;
        $("resultSummary").textContent = "Unable to load members.";
      } else {
        toast(error.message || "Could not load more members.");
      }
    } finally {
      if (serial === requestSerial) setLoading(false);
    }
  }

  function updatePresence() {
    const state = presenceChannel?.presenceState?.() || {};
    const next = new Set();
    for (const [key, entries] of Object.entries(state)) {
      if (key) next.add(key);
      for (const entry of entries || []) {
        if (entry?.user_id) next.add(entry.user_id);
      }
    }
    onlineIds = next;
    if (members.length) render();
  }

  async function startPresence() {
    if (presenceChannel) await db.removeChannel(presenceChannel);
    presenceChannel = db.channel("community-presence", { config: { presence: { key: user.id } } })
      .on("presence", { event: "sync" }, updatePresence)
      .on("presence", { event: "join" }, updatePresence)
      .on("presence", { event: "leave" }, updatePresence)
      .subscribe(async status => {
        if (status === "SUBSCRIBED") {
          if (profile?.show_online !== false) {
            await presenceChannel.track({
              user_id: user.id,
              name: profile?.display_name || profile?.username || "Member",
              online_at: new Date().toISOString()
            });
          } else {
            await presenceChannel.untrack();
          }
          updatePresence();
        }
      });
  }

  async function startMessage(memberId) {
    if (!memberId || memberId === user.id) return;
    const button = document.querySelector(`[data-message-member="${CSS.escape(memberId)}"],#modalMessage`);
    if (button) button.disabled = true;
    try {
      const { data, error } = await db.rpc("community_start_direct_chat", { target_user_id: memberId });
      if (error) throw error;
      const conversationId = typeof data === "string" ? data : data?.conversation_id;
      if (!conversationId) throw new Error("The conversation could not be opened.");
      location.href = `chats.html?conversation=${encodeURIComponent(conversationId)}&return=discover.html`;
    } catch (error) {
      toast(error.message || "Could not start the conversation.");
      if (button) button.disabled = false;
    }
  }

  function openMember(memberId) {
    const member = members.find(item => item.id === memberId);
    if (!member) return;
    selectedMember = member;
    const name = member.display_name || member.username || "DevToolbox member";
    $("modalAvatar").innerHTML = member.avatar_url
      ? `<img src="${escapeHtml(member.avatar_url)}" alt="${escapeHtml(name)}">`
      : escapeHtml(initials(name));
    $("modalName").textContent = name;
    $("modalUsername").textContent = `@${member.username || "member"}`;
    $("modalBio").textContent = member.bio?.trim() || "This member has not added an introduction yet.";
    $("modalStatus").classList.toggle("online", online(member));
    $("modalStatus").querySelector("span").textContent = online(member) ? "Online now" : "Community member";
    $("profileBackdrop").hidden = false;
    $("modalMessage").focus();
  }

  function closeMember() {
    $("profileBackdrop").hidden = true;
    selectedMember = null;
  }

  function bind() {
    $("memberSearch").addEventListener("input", () => {
      $("clearSearch").hidden = !$("memberSearch").value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => loadMembers({ reset: true }), 280);
    });
    $("clearSearch").addEventListener("click", () => {
      $("memberSearch").value = "";
      $("clearSearch").hidden = true;
      loadMembers({ reset: true });
    });
    document.querySelectorAll("[data-filter]").forEach(button => {
      button.addEventListener("click", () => {
        filter = button.dataset.filter;
        document.querySelectorAll("[data-filter]").forEach(item => {
          const active = item === button;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        render();
      });
    });
    $("refreshMembers").addEventListener("click", () => loadMembers({ reset: true }));
    $("loadMore").addEventListener("click", () => loadMembers({ reset: false }));
    $("memberGrid").addEventListener("click", event => {
      const view = event.target.closest("[data-view-member]");
      const message = event.target.closest("[data-message-member]");
      if (view) openMember(view.dataset.viewMember);
      if (message) startMessage(message.dataset.messageMember);
    });
    $("closeProfile").addEventListener("click", closeMember);
    $("profileBackdrop").addEventListener("click", event => {
      if (event.target === $("profileBackdrop")) closeMember();
    });
    $("modalMessage").addEventListener("click", () => {
      if (selectedMember) startMessage(selectedMember.id);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !$("profileBackdrop").hidden) closeMember();
    });
  }

  async function init() {
    bind();
    try {
      const { data, error } = await db.auth.getUser();
      if (error) throw error;
      user = data?.user;
      if (!user) {
        location.replace("index.html");
        return;
      }

      const { data: ownProfile, error: profileError } = await db.from("community_profiles")
        .select("id,username,display_name,show_online")
        .eq("id", user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      profile = ownProfile || { id: user.id, show_online: true };

      await Promise.all([loadMembers({ reset: true }), startPresence()]);
    } catch (error) {
      console.error("Discovery initialisation failed:", error);
      $("memberGrid").innerHTML = `<div class="empty-state"><span class="empty-icon">!</span><b>Discovery is unavailable</b><small>${escapeHtml(error.message || "Sign in again and refresh this page.")}</small></div>`;
      $("resultSummary").textContent = "Could not start member discovery.";
      toast(error.message || "Could not open Discovery.");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
  window.addEventListener("pagehide", () => {
    if (presenceChannel) db.removeChannel(presenceChannel);
  });
})();
