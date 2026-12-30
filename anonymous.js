(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const FUNCTION_NAME = "ai-coach-api";
  const COINS_PER_QUESTION = 20;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const state = {
    client: null,
    session: null,
    user: null,
    conversations: [],
    activeConversationId: null,
    messages: [],
    mode: "learn",
    busy: false,
    theme: "dark",
    mobileKeyboardOpen: false
  };

  function toast(message, isError = false) {
    const node = $("#toast");
    node.textContent = message;
    node.classList.toggle("error", isError);
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 3600);
  }

  function initials(value) {
    const parts = String(value || "U").trim().split(/[\s@._-]+/).filter(Boolean);
    return parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : String(value || "U").slice(0, 2).toUpperCase();
  }

  function setConnection(online, label) {
    const node = $("#connectionStatus");
    node.classList.toggle("offline", !online);
    node.innerHTML = `<i></i> ${label}`;
  }

  function setBusy(value) {
    state.busy = value;
    $("#sendButton").disabled = value;
    $("#messageInput").disabled = value;
    $("#typingRow").hidden = !value;
    $("#sendButton").innerHTML = value ? "<span>…</span>" : "<span>↑</span>";
    if (value) scrollToBottom();
  }

  function scrollToBottom() {
    const area = $("#chatScroll");
    requestAnimationFrame(() => {
      if (area) area.scrollTop = area.scrollHeight;
    });
  }

  // Keep the app inside the actually visible viewport when the mobile keyboard opens.
  function syncViewport() {
    const viewport = window.visualViewport;
    const height = viewport ? viewport.height : window.innerHeight;
    const offsetTop = viewport ? viewport.offsetTop : 0;
    document.documentElement.style.setProperty("--app-height", `${Math.max(240, height)}px`);
    document.documentElement.style.setProperty("--viewport-offset", `${Math.max(0, offsetTop)}px`);
    const keyboardOpen = !!viewport && (window.innerHeight - viewport.height - viewport.offsetTop) > 130;
    if (keyboardOpen !== state.mobileKeyboardOpen) {
      state.mobileKeyboardOpen = keyboardOpen;
      document.body.classList.toggle("keyboard-open", keyboardOpen);
    }
  }

  function setupViewportHandling() {
    syncViewport();
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncViewport, { passive: true });
      window.visualViewport.addEventListener("scroll", syncViewport, { passive: true });
    }
    window.addEventListener("resize", syncViewport, { passive: true });
    window.addEventListener("orientationchange", () => setTimeout(syncViewport, 180), { passive: true });
  }

  function setMode(mode) {
    if (!["learn", "debug", "build", "review"].includes(mode)) return;
    state.mode = mode;
    $$(".mode-chip").forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
    if (state.activeConversationId) {
      state.client.from("anonymous_conversations")
        .update({ mode })
        .eq("id", state.activeConversationId)
        .then(({ error }) => { if (error) console.warn("Could not update conversation mode:", error.message); });
    }
  }

  function safeMarkdown(source) {
    const raw = window.marked
      ? window.marked.parse(String(source || ""), { gfm: true, breaks: true })
      : String(source || "").replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char])).replace(/\n/g, "<br>");
    return window.DOMPurify ? window.DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } }) : raw;
  }

  function addCodeCopyButtons(root) {
    root.querySelectorAll("pre").forEach(pre => {
      if (pre.querySelector(".code-copy")) return;
      const button = document.createElement("button");
      button.className = "code-copy";
      button.type = "button";
      button.textContent = "Copy code";
      button.addEventListener("click", async () => {
        const code = pre.querySelector("code")?.textContent || pre.textContent;
        try {
          await navigator.clipboard.writeText(code);
          button.textContent = "Copied";
          setTimeout(() => { button.textContent = "Copy code"; }, 1400);
        } catch {
          toast("Clipboard access is unavailable in this browser.", true);
        }
      });
      pre.appendChild(button);
    });
  }

  function renderMessages() {
    const welcome = $("#welcome");
    const container = $("#messages");
    welcome.hidden = state.messages.length > 0;
    container.replaceChildren();

    state.messages.forEach((message, index) => {
      const article = document.createElement("article");
      article.className = `message ${message.role === "user" ? "user" : "assistant"}`;

      const avatar = document.createElement("div");
      avatar.className = "message-avatar";
      avatar.textContent = message.role === "user" ? initials(state.user?.user_metadata?.username || state.user?.email) : "A";

      const body = document.createElement("div");
      body.className = "message-body";

      const head = document.createElement("div");
      head.className = "message-head";
      const name = document.createElement("strong");
      name.textContent = message.role === "user" ? "You" : "Anonymous";
      const time = document.createElement("time");
      time.textContent = message.created_at ? new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "NOW";
      head.append(name, time);

      const content = document.createElement("div");
      content.className = "message-content";
      if (message.role === "user") content.textContent = message.content;
      else content.innerHTML = safeMarkdown(message.content);

      body.append(head, content);
      if (message.role === "assistant") {
        const actions = document.createElement("div");
        actions.className = "message-actions";
        const copy = document.createElement("button");
        copy.className = "message-action";
        copy.type = "button";
        copy.textContent = "Copy response";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(message.content);
            copy.textContent = "Copied";
            setTimeout(() => { copy.textContent = "Copy response"; }, 1400);
          } catch { toast("Clipboard access is unavailable.", true); }
        });
        actions.append(copy);
        body.append(actions);
        addCodeCopyButtons(content);
      }
      article.append(avatar, body);
      container.append(article);
    });

    scrollToBottom();
  }

  function renderConversationList() {
    const list = $("#conversationList");
    const query = $("#historySearch").value.trim().toLowerCase();
    const filtered = state.conversations.filter(item => (item.title || "New conversation").toLowerCase().includes(query));
    $("#historyCount").textContent = String(filtered.length);
    list.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = query ? "No matching conversations." : "Your conversations will appear here.";
      list.append(empty);
      return;
    }

    filtered.forEach(conversation => {
      const row = document.createElement("div");
      row.className = `conversation-item${conversation.id === state.activeConversationId ? " active" : ""}`;

      const open = document.createElement("button");
      open.className = "conversation-open";
      open.type = "button";
      const icon = document.createElement("span");
      icon.textContent = "◌";
      const title = document.createElement("span");
      title.className = "conversation-title";
      title.textContent = conversation.title || "New conversation";
      open.append(icon, title);
      open.addEventListener("click", () => loadConversation(conversation.id));

      const remove = document.createElement("button");
      remove.className = "delete-chat";
      remove.type = "button";
      remove.textContent = "×";
      remove.title = "Delete conversation";
      remove.setAttribute("aria-label", `Delete ${conversation.title || "conversation"}`);
      remove.addEventListener("click", event => {
        event.stopPropagation();
        deleteConversation(conversation.id);
      });

      row.append(open, remove);
      list.append(row);
    });
  }

  async function loadConversations() {
    const { data, error } = await state.client
      .from("anonymous_conversations")
      .select("id,title,mode,updated_at")
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    state.conversations = data || [];
    renderConversationList();
  }

  async function loadConversation(id) {
    if (state.busy) return;
    const conversation = state.conversations.find(item => item.id === id);
    if (!conversation) return;
    const { data, error } = await state.client
      .from("anonymous_messages")
      .select("id,role,content,mode,created_at")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });
    if (error) {
      toast(`Could not load this conversation: ${error.message}`, true);
      return;
    }
    state.activeConversationId = id;
    state.messages = data || [];
    setMode(conversation.mode || "learn");
    renderMessages();
    renderConversationList();
    closeSidebar();
  }

  async function createConversation(firstMessage) {
    const id = crypto.randomUUID();
    const title = firstMessage.replace(/\s+/g, " ").trim().slice(0, 72) || "New conversation";
    const { data, error } = await state.client
      .from("anonymous_conversations")
      .insert({ id, user_id: state.user.id, title, mode: state.mode })
      .select("id,title,mode,updated_at")
      .single();
    if (error) throw error;
    state.activeConversationId = data.id;
    state.conversations.unshift(data);
    renderConversationList();
    return data.id;
  }

  async function deleteConversation(id) {
    const conversation = state.conversations.find(item => item.id === id);
    if (!window.confirm(`Delete "${conversation?.title || "this conversation"}"? This cannot be undone.`)) return;
    const { error } = await state.client.from("anonymous_conversations").delete().eq("id", id);
    if (error) {
      toast(`Could not delete conversation: ${error.message}`, true);
      return;
    }
    state.conversations = state.conversations.filter(item => item.id !== id);
    if (state.activeConversationId === id) newChat();
    renderConversationList();
    toast("Conversation deleted.");
  }

  async function loadWallet() {
    const { data, error } = await state.client.rpc("wallet_get_my_balance");
    if (error) throw error;
    const balance = Number(data?.balance_available ?? 0).toLocaleString();
    $("#walletBalance").textContent = balance;
    $("#topWalletBalance").textContent = balance;
  }

  async function exportActiveConversation() {
    if (!state.activeConversationId || !state.messages.length) {
      toast("Open a conversation before exporting it.", true);
      return;
    }
    const button = $("#exportChat");
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const conversation = state.conversations.find(item => item.id === state.activeConversationId);
      const exportData = {
        product: "DEV TOOLBOX / Anonymous",
        exported_at: new Date().toISOString(),
        conversation_id: state.activeConversationId,
        title: conversation?.title || "Conversation",
        mode: state.mode,
        messages: state.messages.map(item => ({
          role: item.role,
          content: item.content,
          mode: item.mode || state.mode,
          created_at: item.created_at || null
        }))
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
      const path = `${state.user.id}/${state.activeConversationId}/${Date.now()}.json`;
      const { error } = await state.client.storage
        .from("anonymous-history")
        .upload(path, blob, { contentType: "application/json", upsert: false });
      if (error) throw error;

      const localUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = localUrl;
      link.download = `anonymous-${state.activeConversationId}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(localUrl);
      toast("Private cloud backup saved and JSON downloaded.");
    } catch (error) {
      console.error("Conversation export failed:", error);
      toast(`Export failed: ${error?.message || "Storage is unavailable."}`, true);
    } finally {
      button.disabled = false;
      button.textContent = "Export chat";
    }
  }

  function showApiError(payload, status) {
    if (status === 402 || payload?.error === "insufficient_coins") {
      const balance = Number(payload?.balance ?? 0).toLocaleString();
      return `You need at least ${COINS_PER_QUESTION} coins to ask Anonymous. Your current balance is ${balance}. Open your wallet to add coins.`;
    }
    if (payload?.error === "authentication_required" || payload?.error === "invalid_session") {
      return "Your session has expired. Please sign in again.";
    }
    return payload?.message || payload?.error || `Anonymous could not complete the request (HTTP ${status}).`;
  }

  async function sendMessage(rawMessage) {
    const message = rawMessage.trim();
    if (!message || state.busy) return;
    const previousHistory = state.messages.slice(-10).map(item => ({ role: item.role, content: item.content }));
    setBusy(true);

    try {
      if (!state.activeConversationId) await createConversation(message);

      const userMessage = { role: "user", content: message, mode: state.mode, created_at: new Date().toISOString() };
      state.messages.push(userMessage);
      renderMessages();

      const requestId = crypto.randomUUID();
      const response = await fetch(`${SUPABASE_URL}/functions/v1/${FUNCTION_NAME}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${state.session.access_token}`
        },
        body: JSON.stringify({
          message,
          mode: state.mode,
          requestId,
          conversationId: state.activeConversationId,
          history: previousHistory
        })
      });

      let payload = {};
      try { payload = await response.json(); } catch {}
      if (!response.ok) {
        if (payload?.error === "invalid_session" || payload?.error === "authentication_required") {
          toast("Your session has expired. Sign in again.", true);
          setTimeout(() => { window.location.href = "index.html"; }, 1200);
          return;
        }
        throw new Error(showApiError(payload, response.status));
      }

      if (!payload.answer) throw new Error("The AI service returned an empty answer.");
      state.messages.push({
        role: "assistant",
        content: payload.answer,
        mode: state.mode,
        created_at: new Date().toISOString()
      });
      renderMessages();

      if (payload.history?.saved !== true) {
        toast("Answer received, but conversation history did not save. Refresh before leaving this chat.", true);
      } else {
        await loadConversations();
        renderConversationList();
      }

      if (payload.billing && Number.isFinite(Number(payload.billing.balance))) {
        const balance = Number(payload.billing.balance).toLocaleString();
        $("#walletBalance").textContent = balance;
        $("#topWalletBalance").textContent = balance;
      } else {
        await loadWallet();
      }
      setConnection(true, "CONNECTED");
    } catch (error) {
      console.error("Anonymous request failed:", error);
      const text = error?.message || "Something went wrong. Please try again.";
      if (state.messages.at(-1)?.role === "user" && state.messages.at(-1)?.content === message) {
        state.messages.pop();
        renderMessages();
      }
      toast(text, true);
      if (/session|sign in/i.test(text)) setConnection(false, "SESSION ISSUE");
    } finally {
      setBusy(false);
      // Do not force the on-screen keyboard back open after a response.
      if (!state.mobileKeyboardOpen && window.matchMedia("(pointer:fine)").matches) {
        $("#messageInput").focus();
      }
    }
  }

  function newChat() {
    if (state.busy) return;
    state.activeConversationId = null;
    state.messages = [];
    renderMessages();
    renderConversationList();
    setMode("learn");
    $("#messageInput").value = "";
    $("#messageInput").focus();
    closeSidebar();
  }

  function openSidebar() {
    $("#sidebar").classList.add("open");
    $("#sidebarScrim").classList.add("visible");
  }

  function closeSidebar() {
    $("#sidebar").classList.remove("open");
    $("#sidebarScrim").classList.remove("visible");
  }

  function setupTheme() {
    try { state.theme = localStorage.getItem("anonymous-theme") || "dark"; } catch {}
    if (state.theme === "light") document.body.classList.add("light");
    $("#themeToggle").addEventListener("click", () => {
      document.body.classList.toggle("light");
      state.theme = document.body.classList.contains("light") ? "light" : "dark";
      try { localStorage.setItem("anonymous-theme", state.theme); } catch {}
    });
    $("#exportChat").addEventListener("click", exportActiveConversation);
  }

  function setupEvents() {
    $("#newChat").addEventListener("click", newChat);
    $("#openSidebar").addEventListener("click", openSidebar);
    $("#closeSidebar").addEventListener("click", closeSidebar);
    $("#sidebarScrim").addEventListener("click", closeSidebar);
    $("#historySearch").addEventListener("input", renderConversationList);
    $("#composer").addEventListener("submit", event => {
      event.preventDefault();
      const input = $("#messageInput");
      const value = input.value;
      if (!value.trim()) return;
      input.value = "";
      input.style.height = "auto";
      sendMessage(value);
    });
    $("#messageInput").addEventListener("input", event => {
      event.target.style.height = "auto";
      event.target.style.height = `${Math.min(event.target.scrollHeight, 190)}px`;
    });
    $("#messageInput").addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        $("#composer").requestSubmit();
      }
    });
    $$(".mode-chip").forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));
    $$(".suggestion").forEach(button => button.addEventListener("click", () => {
      $("#messageInput").value = button.dataset.prompt || "";
      $("#messageInput").focus();
      $("#messageInput").dispatchEvent(new Event("input"));
    }));
    $("#signOut").addEventListener("click", async () => {
      const { error } = await state.client.auth.signOut();
      if (error) toast(`Sign out failed: ${error.message}`, true);
      else window.location.replace("index.html");
    });
    $("#modelButton").addEventListener("click", () => toast("Anonymous uses the existing DEV TOOLBOX Gemini service."));
    document.addEventListener("keydown", event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        newChat();
      }
      if (event.key === "Escape") closeSidebar();
    });
  }

  async function init() {
    if (!window.supabase?.createClient) {
      setConnection(false, "LIBRARY ERROR");
      toast("Supabase client could not load. Check your connection and reload.", true);
      return;
    }

    state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    const { data, error } = await state.client.auth.getSession();
    if (error || !data?.session) {
      window.location.replace("index.html");
      return;
    }

    state.session = data.session;
    state.user = data.session.user;
    const metadata = state.user.user_metadata || {};
    const displayName = metadata.display_name || metadata.full_name || metadata.username || state.user.email?.split("@")[0] || "User";
    $("#accountName").textContent = displayName;
    $("#accountEmail").textContent = state.user.email || "Authenticated account";
    $("#accountAvatar").textContent = initials(displayName);
    setConnection(true, "CONNECTED");

    state.client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) window.location.replace("index.html");
      else {
        state.session = session;
        state.user = session.user;
      }
    });

    const results = await Promise.allSettled([loadWallet(), loadConversations()]);
    const walletResult = results[0];
    if (walletResult.status === "rejected") {
      console.error("Wallet balance could not load:", walletResult.reason);
      $("#walletBalance").textContent = "—";
      $("#topWalletBalance").textContent = "—";
      toast("Wallet balance could not load. AI access will still be checked securely when you send a message.", true);
    }
    if (results[1].status === "rejected") {
      console.error("Conversation history could not load:", results[1].reason);
      toast("Conversation history could not load. Check your connection and reload.", true);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupViewportHandling();
    setupTheme();
    setupEvents();
    init().catch(error => {
      console.error("Anonymous initialization failed:", error);
      setConnection(false, "CONNECTION ERROR");
      toast("Anonymous could not initialize. Reload the page or sign in again.", true);
    });
  });
})();