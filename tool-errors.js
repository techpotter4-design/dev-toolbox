/* =========================================================
   DEV TOOLBOX — CODE EXPLAINER
   File: tool-errors.js
   Part 1: Configuration, authentication and wallet
   ========================================================= */

"use strict";

/* ---------- SUPABASE CONFIGURATION ---------- */

const SUPABASE_URL =
  "https://xrkqcvhjbpwlimchkodo.supabase.co";

const SUPABASE_PUBLIC_KEY =
  "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";

const TOOL_ID =
  "7c5c3e91-18f6-4c24-9ef7-2d37b2b7c401";

const EDGE_FUNCTION =
  "code-explainer";

const CONSENT_VERSION =
  "code-explainer-cloud-v1";

const TOOL_PRICE = 100;
const TOOL_DURATION_DAYS = 7;
const MAX_SOURCE_LENGTH = 80000;

/* ---------- SUPABASE CLIENT ---------- */

if (!window.supabase) {
  throw new Error(
    "Supabase library failed to load. Check your internet connection."
  );
}

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLIC_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

/* ---------- APPLICATION STATE ---------- */

const App = {
  user: null,
  session: null,
  walletBalance: 0,
  unlocked: false,
  expiresAt: null,
  currentReport: null,
  currentHistoryId: null,
  currentFileName: "sample.js",
  currentLanguage: "javascript",
  busy: false,
  history: []
};

/* ---------- DOM HELPERS ---------- */

const $ = (selector) =>
  document.querySelector(selector);

const $$ = (selector) =>
  Array.from(document.querySelectorAll(selector));

function setText(selector, value) {
  const element = $(selector);

  if (element) {
    element.textContent = String(value ?? "");
  }
}

function showElement(selector) {
  const element = $(selector);

  if (element) {
    element.hidden = false;
  }
}

function hideElement(selector) {
  const element = $(selector);

  if (element) {
    element.hidden = true;
  }
}

function setButtonBusy(button, busy, busyText) {
  if (!button) return;

  if (busy) {
    button.dataset.originalText =
      button.textContent;

    button.disabled = true;
    button.textContent =
      busyText || "Please wait…";
  } else {
    button.disabled = false;

    if (button.dataset.originalText) {
      button.textContent =
        button.dataset.originalText;
    }
  }
}

/* ---------- NOTIFICATIONS ---------- */

let toastTimer = null;

function notify(message, type = "info") {
  const toast = $("#toast");

  if (!toast) {
    alert(message);
    return;
  }

  toast.textContent = message;
  toast.dataset.type = type;
  toast.classList.add("visible");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 3500);
}

/* ---------- DATE HELPERS ---------- */

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function daysRemaining(value) {
  if (!value) return 0;

  const difference =
    new Date(value).getTime() - Date.now();

  return Math.max(
    0,
    Math.ceil(difference / 86400000)
  );
}

/* ---------- AUTHENTICATION ---------- */

async function getCurrentSession() {
  const { data, error } =
    await db.auth.getSession();

  if (error) throw error;

  App.session = data.session || null;
  App.user = data.session?.user || null;

  return App.session;
}

function redirectToLogin() {
  const next =
    encodeURIComponent(
      window.location.pathname +
      window.location.search
    );

  window.location.href =
    `login.html?next=${next}`;
}

async function requireAuthentication() {
  const session = await getCurrentSession();

  if (!session || !session.user) {
    redirectToLogin();
    return false;
  }

  App.user = session.user;

  setText(
    "#user-label",
    session.user.email ||
    session.user.id.slice(0, 8)
  );

  return true;
}

/* ---------- WALLET BALANCE ---------- */

async function loadWalletBalance() {
  const { data, error } =
    await db.rpc("wallet_get_my_balance");

  if (error) {
    console.error(
      "Wallet balance error:",
      error
    );

    throw new Error(
      "Unable to retrieve your wallet balance."
    );
  }

  const balance = Number(
    data?.balance_available
  );

  if (!Number.isFinite(balance)) {
    throw new Error(
      "The wallet returned an invalid balance."
    );
  }

  App.walletBalance = balance;

  setText(
    "#wallet-balance",
    `${balance.toLocaleString()} coins`
  );

  return balance;
}

/* ---------- TOOL ACCESS ---------- */

async function loadToolAccess() {
  const { data, error } =
    await db.rpc("wallet_list_my_active_unlocks");

  if (error) {
    console.error(
      "Unlock lookup error:",
      error
    );

    throw new Error(
      "Unable to verify your tool access."
    );
  }

  const unlocks = Array.isArray(data)
    ? data
    : [];

  const activeUnlock = unlocks.find(
    item => item.tool_id === TOOL_ID
  );

  App.unlocked = Boolean(activeUnlock);
  App.expiresAt =
    activeUnlock?.expires_at || null;

  if (App.unlocked) {
    setText("#access-state", "ACTIVE");
    setText(
      "#expiry-state",
      `Expires ${formatDate(App.expiresAt)}`
    );

    hideElement("#unlock-button");
    showElement("#workspace");
    hideElement("#access-gate");
  } else {
    setText("#access-state", "LOCKED");
    setText("#expiry-state", "100 coins / 7 days");

    showElement("#unlock-button");
  }

  return App.unlocked;
}

/* ---------- WALLET REFRESH ---------- */

async function refreshAccount() {
  await loadWalletBalance();
  await loadToolAccess();
}

/* ---------- SIGN OUT ---------- */

async function signOut() {
  const confirmed = window.confirm(
    "Sign out of DEV TOOLBOX?"
  );

  if (!confirmed) return;

  const { error } = await db.auth.signOut();

  if (error) {
    notify(error.message, "error");
    return;
  }

  window.location.href = "login.html";
}

/* ---------- AUTH STATE LISTENER ---------- */

db.auth.onAuthStateChange(
  (event, session) => {
    App.session = session || null;
    App.user = session?.user || null;

    if (event === "SIGNED_OUT") {
      window.location.href = "login.html";
    }
  }
);
/* =========================================================
   PART 2 — PAID ACCESS AND EDITOR CONTROLS
   ========================================================= */

/* ---------- UNLOCK TOOL ---------- */

async function unlockTool() {
  if (App.busy) return;

  const button = $("#unlock-button");

  if (App.walletBalance < TOOL_PRICE) {
    notify(
      `Insufficient coins. You need ${TOOL_PRICE} coins.`,
      "error"
    );
    return;
  }

  const confirmed = window.confirm(
    `Unlock Code Explainer for ${TOOL_DURATION_DAYS} days?\n\n` +
    `Cost: ${TOOL_PRICE} coins\n` +
    `Your balance: ${App.walletBalance} coins`
  );

  if (!confirmed) return;

  App.busy = true;
  setButtonBusy(button, true, "Unlocking…");

  try {
    const { data, error } = await db.rpc(
      "wallet_unlock_tool",
      { p_tool_id: TOOL_ID }
    );

    if (error) throw error;

    if (!data?.success) {
      if (data?.insufficient_coins) {
        notify(
          `You need ${data.required} coins. Your balance is ${data.balance}.`,
          "error"
        );
        await loadWalletBalance();
        return;
      }

      throw new Error(
        data?.message || "Tool unlock was unsuccessful."
      );
    }

    await refreshAccount();

    if (!App.unlocked) {
      throw new Error(
        "Payment was processed but access could not be verified. Contact support."
      );
    }

    notify(
      data.already_unlocked
        ? "Your existing access is active."
        : "Code Explainer unlocked successfully!",
      "success"
    );

  } catch (error) {
    console.error("Unlock error:", error);
    notify(error.message, "error");
  } finally {
    App.busy = false;
    setButtonBusy(button, false);
  }
}

/* ---------- EDITOR ELEMENTS ---------- */

const editor = $("#source-code");
const lineNumbers = $("#line-numbers");

const DEFAULT_SAMPLE = `// DEV TOOLBOX — CODE EXPLAINER
// Replace this sample with your own code.

function calculateAverage(numbers) {
  let total = 0;

  for (let i = 0; i < numbers.length; i++) {
    total += numbers[i];
  }

  return total / numbers.length;
}

const scores = [80, 90, 75, 95];

console.log(
  "Average score:",
  calculateAverage(scores)
);
`;

/* ---------- EDITOR STATISTICS ---------- */

function getEditorLines() {
  return (editor?.value || "").split("\n");
}

function updateLineNumbers() {
  if (!editor || !lineNumbers) return;

  const lines = getEditorLines();

  lineNumbers.textContent = lines
    .map((_, index) => index + 1)
    .join("\n");

  setText(
    "#code-stats",
    `${lines.length} lines · ${editor.value.length} characters`
  );

  lineNumbers.scrollTop = editor.scrollTop;
}

function updateCursorPosition() {
  if (!editor) return;

  const position = editor.selectionStart;
  const beforeCursor =
    editor.value.slice(0, position);

  const lines = beforeCursor.split("\n");

  const line = lines.length;
  const column = lines[lines.length - 1].length + 1;

  const label = `Ln ${line}, Col ${column}`;

  setText("#cursor-position", label);
  setText("#status-line", label);
}

function updateEditor() {
  updateLineNumbers();
  updateCursorPosition();
}

/* ---------- LANGUAGE DETECTION ---------- */

const EXTENSION_LANGUAGES = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  html: "html",
  htm: "html",
  css: "css",
  scss: "css",
  sql: "sql",
  json: "json",
  java: "java",
  c: "cpp",
  cpp: "cpp",
  h: "cpp",
  cs: "csharp",
  php: "php",
  go: "go",
  rs: "rust",
  rb: "other",
  sh: "bash",
  md: "other",
  txt: "other",
  log: "other"
};

function detectLanguage(fileName, source = "") {
  const extension =
    fileName.split(".").pop().toLowerCase();

  if (EXTENSION_LANGUAGES[extension]) {
    return EXTENSION_LANGUAGES[extension];
  }

  if (/^\s*<(!DOCTYPE|html|head|body)/i.test(source)) {
    return "html";
  }

  if (/\b(def|import|elif|print)\b/.test(source)) {
    return "python";
  }

  if (/\b(function|const|let|=>)\b/.test(source)) {
    return "javascript";
  }

  return "other";
}

function updateLanguage(language) {
  App.currentLanguage = language;

  const select = $("#language");

  if (select) {
    select.value = language;
  }

  const label = language.toUpperCase();

  setText("#language-label", label);
  setText("#file-language", label);
  setText("#status-language", label);
}

/* ---------- LOAD SAMPLE ---------- */

function loadSample() {
  if (!editor) return;

  editor.value = DEFAULT_SAMPLE;

  App.currentFileName = "sample.js";

  setText("#active-file", "sample.js");
  setText("#crumb-file", "sample.js");

  updateLanguage("javascript");
  updateEditor();

  notify("Sample code loaded.", "success");
}

/* ---------- OPEN LOCAL FILE ---------- */

async function openLocalFile(file) {
  if (!file) return;

  if (file.size > 1024 * 1024) {
    notify("File is too large. Maximum size is 1 MB.", "error");
    return;
  }

  try {
    const source = await file.text();

    editor.value = source;
    App.currentFileName = file.name;

    setText("#active-file", file.name);
    setText("#crumb-file", file.name);

    updateLanguage(
      detectLanguage(file.name, source)
    );

    updateEditor();

    notify(
      `${file.name} loaded successfully.`,
      "success"
    );

  } catch (error) {
    console.error(error);
    notify("Unable to read this file.", "error");
  }
}

/* ---------- FILE TREE ---------- */

function selectFile(name) {
  $$(".tree-file").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.file === name
    );
  });

  if (name === "sample.js") {
    loadSample();
  } else {
    notify(
      "Use Open file to load your own source file.",
      "info"
    );
  }
}

/* ---------- EDITOR TABS ---------- */

function switchEditorTab(tab) {
  const codeView = $("#code-view");
  const analysisView = $("#analysis-view");

  const showAnalysis = tab === "analysis";

  codeView.hidden = showAnalysis;
  analysisView.hidden = !showAnalysis;

  $$(".editor-tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });
}

/* ---------- BOTTOM PANEL ---------- */

function switchPanel(name) {
  const panels = [
    "terminal",
    "problems",
    "output",
    "debug"
  ];

  panels.forEach(panel => {
    const element = $(`#panel-${panel}`);

    if (element) {
      element.hidden = panel !== name;
    }
  });

  $$(".panel-tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.panel === name
    );
  });
}

/* ---------- TERMINAL OUTPUT ---------- */

function appendTerminal(message, type = "info") {
  const terminal = $("#terminal-lines");

  if (!terminal) return;

  const line = document.createElement("p");

  line.className = `terminal-message ${type}`;
  line.textContent = message;

  terminal.appendChild(line);
  terminal.scrollTop = terminal.scrollHeight;
}

function clearTerminal() {
  const terminal = $("#terminal-lines");

  if (!terminal) return;

  terminal.replaceChildren();

  appendTerminal(
    "Console cleared. This panel does not execute shell commands."
  );
}

/* ---------- EDITOR EVENT LISTENERS ---------- */

function bindEditorEvents() {
  if (!editor) return;

  editor.addEventListener("input", updateEditor);

  editor.addEventListener("scroll", () => {
    if (lineNumbers) {
      lineNumbers.scrollTop = editor.scrollTop;
    }
  });

  editor.addEventListener(
    "click",
    updateCursorPosition
  );

  editor.addEventListener(
    "keyup",
    updateCursorPosition
  );

  editor.addEventListener(
    "select",
    updateCursorPosition
  );

  $("#upload-file")?.addEventListener(
    "click",
    () => $("#file-picker")?.click()
  );

  $("#file-picker")?.addEventListener(
    "change",
    event => {
      const file = event.target.files?.[0];

      if (file) openLocalFile(file);

      event.target.value = "";
    }
  );

  $("#sample-reset")?.addEventListener(
    "click",
    loadSample
  );

  $("#clear-code")?.addEventListener(
    "click",
    () => {
      if (!window.confirm("Clear the editor?")) return;

      editor.value = "";
      updateEditor();
    }
  );

  $$(".tree-file").forEach(button => {
    button.addEventListener("click", () => {
      selectFile(button.dataset.file);
    });
  });

  $$(".editor-tab").forEach(button => {
    button.addEventListener("click", () => {
      switchEditorTab(button.dataset.tab);
    });
  });

  $$(".panel-tab").forEach(button => {
    button.addEventListener("click", () => {
      switchPanel(button.dataset.panel);
    });
  });

  $("#clear-terminal")?.addEventListener(
    "click",
    clearTerminal
  );

  $("#panel-toggle")?.addEventListener(
    "click",
    () => {
      const panel = $(".bottom-panel");

      if (panel) {
        panel.classList.toggle("collapsed");
      }
    }
  );

  $("#split-editor")?.addEventListener(
    "click",
    () => {
      $(".editor-region")?.classList.toggle("split-mode");
    }
  );

  $("#console-output")?.addEventListener(
    "input",
    event => {
      const value = event.target.value;

      setText(
        "#status-problems",
        value.trim()
          ? "Console output supplied"
          : "0 errors · 0 warnings"
      );
    }
  );
}