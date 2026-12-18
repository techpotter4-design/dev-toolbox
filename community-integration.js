(() => {
  "use strict";

  const URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  let db = null, user = null, signalChannels = [], historyChannel = null;
  let historyBusy = false, bootedFor = null;

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function wireExistingButtons() {
    const sendForm = $("messageForm");
    const sendButton = sendForm?.querySelector(".send-btn");
    if (sendButton && sendForm) {
      sendButton.type = "button";
      sendButton.addEventListener("click", () => sendForm.requestSubmit());
    }

    const groupForm = $("groupForm");
    const groupButton = groupForm?.querySelector("button.primary-btn");
    if (groupButton && groupForm) {
      groupButton.type = "button";
      groupButton.addEventListener("click", () => groupForm.requestSubmit());
    }

    const pinForm = $("pinForm");
    const pinButton = $("pinSubmit");
    if (pinButton && pinForm) {
      pinButton.type = "button";
      pinButton.addEventListener("click", () => pinForm.requestSubmit());
    }

    $("messageInput")?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        sendForm?.requestSubmit();
      }
    });
  }

  function otherUserId(row) {
    return row.caller_id === user.id ? row.recipient_id : row.caller_id;
  }

  async function profilesById(ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return new Map();
    const result = await db.from("community_profiles")
      .select("id,username,display_name,avatar_path")
      .in("id", unique);
    if (result.error) throw result.error;
    return new Map((result.data || []).map((p) => [p.id, p]));
  }

  async function loadCallHistory() {
    if (!user || historyBusy) return;
    historyBusy = true;
    try {
      const result = await db.from("community_call_history")
        .select("call_id,conversation_id,caller_id,recipient_id,call_type,status,started_at,answered_at,ended_at,duration_seconds")
        .or(`caller_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order("started_at", { ascending: false })
        .limit(100);
      if (result.error) throw result.error;

      const rows = result.data || [];
      const stale = rows.filter((r) => r.status === "ringing" &&
        Date.now() - new Date(r.started_at).getTime() > 60000);
      for (const row of stale) {
        await db.from("community_call_history")
          .update({ status: "missed", ended_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("call_id", row.call_id)
          .eq("status", "ringing");
      }

      const people = await profilesById(rows.map(otherUserId));
      const list = $("callHistoryList");
      if (!list) return;
      if (!rows.length) {
        list.innerHTML = '<p class="muted">No calls recorded yet.</p>';
        return;
      }

      list.innerHTML = rows.map((r) => {
        const p = people.get(otherUserId(r));
        const name = p?.display_name || p?.username || "Community member";
        const direction = r.caller_id === user.id ? "Outgoing" : "Incoming";
        const duration = Number(r.duration_seconds || 0);
        const mins = Math.floor(duration / 60);
        const secs = duration % 60;
        const length = duration ? `${mins}:${String(secs).padStart(2, "0")}` : "—";
        const label = r.status === "missed" ? "Missed" :
          r.status === "declined" ? "Declined" :
          r.status === "failed" ? "Failed" :
          r.status === "ringing" ? "Ringing" :
          r.status === "accepted" ? "Connected" : "Ended";
        const icon = r.call_type === "video" ? "Video call" : "Audio call";
        return `<article class="history-entry">
          <div class="history-entry-main">
            <strong>${esc(name)}</strong>
            <small>${esc(direction)} · ${esc(icon)} · ${esc(label)}</small>
          </div>
          <div class="history-entry-meta">
            <time>${esc(new Date(r.started_at).toLocaleString())}</time>
            <small>${esc(length)}</small>
          </div>
        </article>`;
      }).join("");
    } catch (error) {
      console.error("Community call history:", error);
      if ($("callHistoryList")) $("callHistoryList").innerHTML =
        `<p class="muted">Call history could not load: ${esc(error.message)}</p>`;
    } finally {
      historyBusy = false;
    }
  }

  async function loadVideoHistory() {
    if (!user) return;
    const list = $("videoHistoryList");
    if (!list) return;
    list.innerHTML = '<p class="muted">Loading shared videos…</p>';
    try {
      const result = await db.from("community_attachments")
        .select("id,message_id,conversation_id,uploader_id,storage_path,file_name,mime_type,file_size,created_at,community_messages!inner(sender_id,body,created_at)")
        .like("mime_type", "video/%")
        .order("created_at", { ascending: false })
        .limit(100);
      if (result.error) throw result.error;
      const rows = result.data || [];
      if (!rows.length) {
        list.innerHTML = '<p class="muted">No videos have been shared in your conversations yet.</p>';
        return;
      }
      const convIds = [...new Set(rows.map((r) => r.conversation_id))];
      const [profiles, convs] = await Promise.all([
        profilesById(rows.map((r) => r.uploader_id)),
        db.from("community_conversations").select("id,title,kind").in("id", convIds)
      ]);
      if (convs.error) throw convs.error;
      const titles = new Map((convs.data || []).map((c) => [c.id, c.title || (c.kind === "group" ? "Group" : "Private chat")]));
      const cards = [];
      for (const row of rows) {
        const signed = await db.storage.from("community-media").createSignedUrl(row.storage_path, 1800);
        if (signed.error || !signed.data?.signedUrl) continue;
        const person = profiles.get(row.uploader_id);
        cards.push(`<article class="video-history-entry">
          <video controls playsinline preload="metadata" src="${esc(signed.data.signedUrl)}"></video>
          <div class="history-entry-main">
            <strong>${esc(row.file_name || "Shared video")}</strong>
            <small>${esc(person?.display_name || person?.username || "Member")} · ${esc(titles.get(row.conversation_id) || "Conversation")}</small>
            <small>${esc(new Date(row.created_at).toLocaleString())}</small>
          </div>
        </article>`);
      }
      list.innerHTML = cards.join("") || '<p class="muted">Video files were found, but their private links could not be opened.</p>';
    } catch (error) {
      console.error("Community video history:", error);
      list.innerHTML = `<p class="muted">Shared video history could not load: ${esc(error.message)}</p>`;
    }
  }

  async function processCallSignal(signal) {
    if (!signal || !user) return;
    const now = new Date().toISOString();
    if (signal.signal_type === "offer") {
      const isParticipant = user.id === signal.sender_id || user.id === signal.recipient_id;
      if (!isParticipant) return;
      const video = signal.payload?.video === true;
      const inserted = await db.from("community_call_history").upsert({
        call_id: signal.call_id,
        conversation_id: signal.conversation_id,
        caller_id: signal.sender_id,
        recipient_id: signal.recipient_id,
        call_type: video ? "video" : "audio",
        status: "ringing",
        started_at: signal.created_at || now,
        updated_at: now
      }, { onConflict: "call_id", ignoreDuplicates: true });
      if (inserted.error) console.warn("Call history offer:", inserted.error.message);
      return;
    }

    const patch = { updated_at: now };
    if (signal.signal_type === "answer") {
      patch.status = "accepted";
      patch.answered_at = signal.created_at || now;
    } else if (signal.signal_type === "decline") {
      patch.status = "declined";
      patch.ended_at = signal.created_at || now;
    } else if (signal.signal_type === "end") {
      patch.status = "ended";
      patch.ended_at = signal.created_at || now;
      const prior = await db.from("community_call_history")
        .select("answered_at")
        .eq("call_id", signal.call_id)
        .maybeSingle();
      if (prior.data?.answered_at) {
        patch.duration_seconds = Math.max(0, Math.floor(
          (new Date(patch.ended_at).getTime() - new Date(prior.data.answered_at).getTime()) / 1000
        ));
      }
    }
    if (patch.status) {
      const updated = await db.from("community_call_history")
        .update(patch)
        .eq("call_id", signal.call_id);
      if (updated.error) console.warn("Call history update:", updated.error.message);
    }
  }

  function subscribeCallSignals() {
    if (!user) return;
    for (const field of ["sender_id", "recipient_id"]) {
      const channel = db.channel(`community-call-history-${field}-${user.id}`)
        .on("postgres_changes", {
          event: "INSERT", schema: "public", table: "community_call_signals",
          filter: `${field}=eq.${user.id}`
        }, (event) => {
          processCallSignal(event.new).then(loadCallHistory).catch((e) =>
            console.warn("Call event processing:", e));
        }).subscribe();
      signalChannels.push(channel);
    }

    historyChannel = db.channel(`community-call-history-live-${user.id}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "community_call_history"
      }, loadCallHistory)
      .subscribe();
  }

  function setupHistoryTabs() {
    document.querySelectorAll("[data-history-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        const type = button.dataset.historyTab;
        document.querySelectorAll("[data-history-tab]").forEach((x) =>
          x.classList.toggle("active", x === button));
        if ($("callHistoryList")) $("callHistoryList").hidden = type !== "calls";
        if ($("videoHistoryList")) $("videoHistoryList").hidden = type !== "videos";
        if (type === "calls") loadCallHistory();
        if (type === "videos") loadVideoHistory();
      });
    });
    document.querySelectorAll('[data-community-nav="history"]').forEach((button) => {
      button.addEventListener("click", () => {
        document.querySelectorAll(".view").forEach((view) =>
          view.classList.toggle("active", view.id === "view-history"));
        $("app")?.classList.remove("chat-open");
        document.querySelectorAll(".community-nav-item").forEach((x) =>
          x.classList.toggle("is-active", x === button));
        loadCallHistory();
      });
    });
  }

  async function boot() {
    db = window.communityDB;
    user = window.communityUser;
    if (!db || !user || bootedFor === user.id) return;
    bootedFor = user.id;
    wireExistingButtons();
    setupHistoryTabs();
    subscribeCallSignals();
    await loadCallHistory();
  }

  document.addEventListener("community-authenticated", () => {
    boot().catch((error) => toast(error.message));
  });
  document.addEventListener("DOMContentLoaded", () => {
    if (window.communityDB && window.communityUser) {
      boot().catch((error) => toast(error.message));
    }
  });
})();
