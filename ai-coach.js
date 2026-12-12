(() => {
"use strict";
const URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const API_URL = `${URL}/functions/v1/ai-coach-api`;
const $ = s => document.querySelector(s);
let client, session, busy = false, history = [], retryPayload = null;

const liveStyles = `
.status-strip.is-online{border-color:#62dfaa55;background:linear-gradient(90deg,#123b2d55,#122033)}
.status-strip.is-online .status-left b{color:#a8efc9}
.status-strip.is-online .status-pill{color:#62dfaa;border-color:#62dfaa66}
#messages{display:grid;gap:14px}
.chat-message{max-width:94%;padding:13px 15px;border:1px solid var(--line);border-radius:13px;background:#0b1a29;justify-self:start;min-width:0}
.chat-message.user{justify-self:end;background:#12313b;border-color:#28606a}
.chat-message.system{max-width:100%;background:#392d1d55;border-color:#a77d3d55}
.message-label{font:9px 'DM Mono';letter-spacing:1.2px;color:var(--cyan);margin-bottom:8px}
.chat-message.user .message-label{color:#a4d9e2}
.chat-message.system .message-label{color:#f0c77e}
.message-text{font-size:13px;line-height:1.7;color:#dce7f0;white-space:pre-wrap;overflow-wrap:anywhere}
.chat-message.thinking-message .message-text{color:#92a8ba;font-style:italic}
.retry-button{margin-top:10px;border:1px solid #52e5dc66;border-radius:8px;background:#12313b;color:var(--cyan);padding:8px 11px;font-size:11px;cursor:pointer}
.coach-controls{display:flex;align-items:center;gap:10px;margin:0 0 10px}
.coach-controls label{font:9px 'DM Mono';letter-spacing:1px;color:#8297aa}
.coach-controls select{background:#0d1d2c;color:#dce8f2;border:1px solid var(--line);border-radius:8px;padding:7px 10px;font:11px 'DM Sans';outline:none}
#sendButton:not(:disabled){background:#52e5dc;color:#06131d;cursor:pointer;font-weight:700}
.send-spinner{width:12px;height:12px;border:2px solid #9ab4c0;border-top-color:transparent;border-radius:50%;display:inline-block;animation:spin .7s linear infinite}
body.light .chat-message{background:#f5f9fc;border-color:#d5e1e9}
body.light .chat-message.user{background:#e5f4f5}
body.light .message-text{color:#20354a}
body.light .coach-controls select{background:#fff;color:#20354a}
@media(max-width:560px){.chat-message{max-width:100%}.coach-controls{margin-bottom:8px}}
`;

function db() {
  if (!window.supabase?.createClient) throw Error("Authentication library did not load.");
  return client ||= window.supabase.createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}
function icons() { window.lucide?.createIcons({ attrs: { "stroke-width": 1.8 } }); }
function initials(v) {
  const parts = String(v || "Developer").trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}
function installLiveUI() {
  const style = document.createElement("style");
  style.textContent = liveStyles;
  document.head.append(style);

  const textarea = $("#promptInput");
  if (textarea) {
    textarea.disabled = false;
    textarea.placeholder = "Ask a technical question…";
    textarea.maxLength = 8000;
  }
  const send = $("#sendButton");
  if (send) send.disabled = false;

  const composer = $(".composer");
  if (composer && !$("#coachMode")) {
    const controls = document.createElement("div");
    controls.className = "coach-controls";
    const label = document.createElement("label");
    label.htmlFor = "coachMode";
    label.textContent = "COACH MODE";
    const select = document.createElement("select");
    select.id = "coachMode";
    [["learn","Learn"],["debug","Debug"],["build","Build"],["review","Review"]].forEach(([value,text]) => {
      const option = document.createElement("option");
      option.value = value; option.textContent = text; select.append(option);
    });
    controls.append(label, select);
    composer.insertBefore(controls, textarea);
  }
  const status = $(".status-left");
  if (status) {
    status.querySelector("b").textContent = "Coach workspace ready";
    status.querySelector("small").textContent = "Gemini connects securely when you send your first question.";
  }
  const pill = $(".status-pill");
  if (pill) pill.textContent = "COACH STATUS";
  const note = $(".composer-note");
  if (note) note.textContent = "Standard questions cost 20 coins. Active Premium users are not charged coins.";
  const terminal = $(".terminal-mini b");
  if (terminal) terminal.textContent = "AI_READY";
  document.querySelectorAll(".prompt-chip").forEach(button => {
    button.style.opacity = "1";
    button.style.cursor = "pointer";
  });
}
function addMessage(role, content, extraClass = "") {
  const node = document.createElement("article");
  node.className = `chat-message ${role} ${extraClass}`.trim();
  const label = document.createElement("div");
  label.className = "message-label";
  label.textContent = role === "user" ? "YOU" : role === "assistant" ? "DEVTOOLBOX AI COACH" : "SYSTEM";
  const text = document.createElement("div");
  text.className = "message-text";
  text.textContent = content;
  node.append(label, text);
  $("#messages").append(node);
  node.scrollIntoView({ behavior: "smooth", block: "end" });
  return node;
}
function setStatus(online, title, detail) {
  const strip = $(".status-strip");
  if (!strip) return;
  strip.classList.toggle("is-online", online);
  $(".status-left b").textContent = title;
  $(".status-left small").textContent = detail;
  $(".status-pill").textContent = online ? "GEMINI LIVE" : "COACH STATUS";
  const dot = $(".status-dot");
  if (dot) dot.style.background = online ? "#62dfaa" : "#ffc66d";
  const small = $(".coach-identity small");
  if (small) small.innerHTML = `<span class="tiny-dot"></span> ${online ? "Gemini connected · Ready" : "Secure workspace · Ready"}`;
  const terminal = $(".terminal-mini b");
  if (terminal) terminal.textContent = online ? "GEMINI_ONLINE" : "AI_READY";
}
function setBalance(value) {
  const n = Number(value);
  if (Number.isFinite(n)) $(".wallet-row strong").innerHTML = `${n.toLocaleString()} <em>COINS</em>`;
}
async function refreshBalance() {
  const { data, error } = await db().rpc("wallet_get_my_balance");
  if (!error && data) setBalance(data.balance);
}
async function loadSession() {
  const { data: { session: current }, error } = await db().auth.getSession();
  if (error) throw error;
  if (!current) { location.replace("index.html"); return false; }
  const { data, error: userError } = await db().auth.getUser();
  if (userError || !data?.user) {
    await db().auth.signOut();
    location.replace("index.html");
    return false;
  }
  session = current;
  const user = data.user;
  const { data: profile, error: profileError } = await db()
    .from("profiles").select("username,display_name").eq("id", user.id).maybeSingle();
  if (profileError) console.warn(profileError.message);
  const name = profile?.display_name || profile?.username ||
    user.user_metadata?.username || user.email?.split("@")[0] || "Developer";
  $("#topUsername").textContent = name;
  $("#avatarInitials").textContent = initials(name);
  await refreshBalance();
  return true;
}
async function logout() {
  const button = $("#logoutButton");
  button.disabled = true;
  button.textContent = "Signing out…";
  try {
    const { error } = await db().auth.signOut();
    if (error) throw error;
    location.replace("index.html");
  } catch (error) {
    console.error(error);
    button.disabled = false;
    button.textContent = "Log out";
    alert("Could not sign out. Check your connection and retry.");
  }
}
function showError(message, retry = false) {
  const node = addMessage("system", message, "error-message");
  if (retry) {
    const button = document.createElement("button");
    button.className = "retry-button";
    button.textContent = "Retry same request";
    button.onclick = () => {
      node.remove();
      if (retryPayload) sendMessage(retryPayload.message, retryPayload.requestId);
    };
    node.append(button);
  }
}
function setBusy(value) {
  busy = value;
  $("#sendButton").disabled = value;
  $("#promptInput").disabled = value;
  $("#sendButton").innerHTML = value
    ? 'Thinking <span class="send-spinner"></span>'
    : 'Send <i data-lucide="arrow-up"></i>';
  icons();
}
async function sendMessage(text, existingRequestId = null) {
  const message = String(text || "").trim();
  if (!message || busy) return;
  if (!session?.access_token) {
    showError("Your session expired. Please sign in again.");
    location.replace("index.html");
    return;
  }
  const requestId = existingRequestId || crypto.randomUUID();
  const payload = {
    message,
    requestId,
    mode: $("#coachMode")?.value || "learn",
    history: history.slice(-10)
  };
  retryPayload = { message, requestId };
  $("#welcomeCard").hidden = true;
  addMessage("user", message);
  $("#promptInput").value = "";
  setBusy(true);
  const thinking = addMessage("assistant", "Working through your question…", "thinking-message");
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": KEY,
        "Authorization": `Bearer ${session.access_token}`
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    thinking.remove();
    if (!response.ok) {
      const messages = {
        insufficient_coins: `You have ${Number(result.balance || 0)} coins. Each standard question costs 20 coins. Get more coins to continue.`,
        ai_rate_limit: result.message || "Gemini is temporarily rate-limited. Please try again shortly.",
        billing_unavailable: result.message || "Wallet verification is temporarily unavailable. Retry the same request.",
        invalid_session: "Your session has expired. Please sign in again."
      };
      showError(messages[result.error] || result.message || "The Coach could not complete that request. No coins were charged.",
        ["billing_unavailable", "ai_provider_unavailable"].includes(result.error));
      if (result.balance !== undefined) setBalance(result.balance);
      if (result.error === "invalid_session") location.replace("index.html");
      return;
    }
    const answer = String(result.answer || "").trim();
    if (!answer) { showError("The Coach returned an empty answer. No response was added."); return; }
    addMessage("assistant", answer);
    history.push({ role: "user", content: message }, { role: "assistant", content: answer });
    history = history.slice(-10);
    if (result.billing) {
      setBalance(result.billing.balance);
      if (result.billing.premium) {
        $(".wallet-row .tag").textContent = "PREMIUM ACTIVE";
        $(".rail-note").textContent = "Premium is active. Your questions are unlimited during your entitlement period; no coins are deducted.";
      } else {
        $(".wallet-row .tag").textContent = `${Number(result.billing.charged || 0)} COINS / QUESTION`;
      }
    }
    setStatus(true, "Gemini AI Coach is online", "Your answer was generated and wallet access was verified.");
    retryPayload = null;
  } catch (error) {
    console.error("AI Coach request error:", error);
    thinking.remove();
    showError("Connection interrupted. Retry the same request. The same request ID is reused to prevent a duplicate coin charge.", true);
  } finally {
    setBusy(false);
    $("#promptInput").focus();
  }
}
function setup() {
  $("#year").textContent = new Date().getFullYear();
  $("#logoutButton").addEventListener("click", logout);
  $("#menuToggle").onclick = () => document.body.classList.add("nav-open");
  $("#dockMenu").onclick = () => document.body.classList.add("nav-open");
  $("#scrim").onclick = () => document.body.classList.remove("nav-open");
  $("#themeToggle").onclick = () => {
    const light = document.body.classList.toggle("light");
    try { localStorage.setItem("devtoolbox-theme", light ? "light" : "dark"); } catch {}
  };
  try { if (localStorage.getItem("devtoolbox-theme") === "light") document.body.classList.add("light"); } catch {}
  $("#clearChat").onclick = () => {
    $("#messages").replaceChildren();
    history = [];
    retryPayload = null;
    $("#welcomeCard").hidden = false;
  };
  $("#sendButton").onclick = () => sendMessage($("#promptInput").value);
  $("#promptInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage($("#promptInput").value);
    }
  });
  document.querySelectorAll(".prompt-chip").forEach(button => {
    button.onclick = () => {
      $("#promptInput").value = button.dataset.prompt || "";
      $("#promptInput").focus();
    };
  });
}
async function init() {
  icons();
  installLiveUI();
  setup();
  try {
    const authenticated = await loadSession();
    if (!authenticated) return;
    setStatus(false, "Coach workspace ready", "Gemini will connect when you send your first question.");
  } catch (error) {
    console.error(error);
    alert("We could not verify your session. Please sign in again.");
    location.replace("index.html");
  }
}
init();
})();