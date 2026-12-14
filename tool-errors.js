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

// ============================================
// PART 3 — ANALYSIS ENGINE + REPORT RENDERING
// ============================================

function detectPossibleSecrets(source, consoleText) {
  const patterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
    /\b(?:sk_live_|sk_test_|gh[pousr]_|xox[baprs]-)[A-Za-z0-9_-]{12,}/,
    /\bAIza[0-9A-Za-z_-]{30,}/,
    /\b(?:api[_-]?key|secret|access[_-]?token|password)\s*[:=]\s*["'][^"']{8,}["']/i
  ];

  return patterns.some(pattern =>
    pattern.test(source) || pattern.test(consoleText)
  );
}

function runLocalAnalysis(source) {
  const lines = source.split("\n");
  const findings = [];
  const add = (severity, title, detail, line) => {
    findings.push({ severity, title, detail, line });
  };

  let openBraces = 0;
  let openParens = 0;
  let openBrackets = 0;

  lines.forEach((line, index) => {
    const n = index + 1;
    const trimmed = line.trim();

    if (/TODO|FIXME|XXX/i.test(line)) {
      add("info", "Unfinished work",
        "This line contains a TODO, FIXME or XXX marker.", n);
    }

    if (/console\.log\s*\(/.test(line)) {
      add("info", "Console logging",
        "Consider removing or controlling debug output before production.", n);
    }

    if (/\bdebugger\s*;?/.test(line)) {
      add("medium", "Debugger statement",
        "A debugger statement can pause execution when developer tools are open.", n);
    }

    if (/\beval\s*\(/.test(line)) {
      add("high", "Use of eval()",
        "eval() executes dynamically supplied code and can create security risks.", n);
    }

    if (/\bdocument\.write\s*\(/.test(line)) {
      add("medium", "document.write() detected",
        "This API can overwrite document content and is usually unsuitable for modern applications.", n);
    }

    if (/\bvar\s+[A-Za-z_$]/.test(line)) {
      add("info", "var declaration",
        "Consider let or const for clearer block-scoped variable behavior.", n);
    }

    if (/==(?!=)/.test(line)) {
      add("low", "Loose equality",
        "Check whether strict equality (===) is more appropriate here.", n);
    }

    if (/\.innerHTML\s*=/.test(line)) {
      add("medium", "HTML injection surface",
        "Avoid inserting untrusted content with innerHTML. Prefer textContent when displaying plain text.", n);
    }

    if (/Math\.random\s*\(/.test(line)) {
      add("info", "Non-cryptographic randomness",
        "Math.random() is not suitable for security tokens or cryptographic values.", n);
    }

    if (trimmed && !trimmed.startsWith("//")) {
      for (const char of trimmed) {
        if (char === "{") openBraces++;
        if (char === "}") openBraces--;
        if (char === "(") openParens++;
        if (char === ")") openParens--;
        if (char === "[") openBrackets++;
        if (char === "]") openBrackets--;
      }
    }
  });

  if (openBraces !== 0) {
    add("medium", "Possible brace mismatch",
      "The number of opening and closing braces differs. Strings and comments can affect this simple check.", null);
  }

  if (openParens !== 0) {
    add("medium", "Possible parenthesis mismatch",
      "The number of opening and closing parentheses differs. This is a heuristic, not a parser result.", null);
  }

  if (openBrackets !== 0) {
    add("medium", "Possible bracket mismatch",
      "The number of opening and closing brackets differs. Review the source manually.", null);
  }

  const functionCount =
    (source.match(/\bfunction\s+[A-Za-z_$][\w$]*\s*\(/g) || []).length;

  const arrowCount =
    (source.match(/(?:=>)/g) || []).length;

  const commentCount =
    (source.match(/^\s*\/\//gm) || []).length;

  return {
    findings,
    metrics: {
      lines: lines.length,
      characters: source.length,
      functions: functionCount,
      arrowFunctions: arrowCount,
      singleLineComments: commentCount
    }
  };
}

function createAnalysisArea() {
  let area = $("#analysis-results");
  if (area) return area;

  const parent =
    $(".editor-main") ||
    $(".editor-content") ||
    $("#workspace");

  if (!parent) return null;

  area = document.createElement("section");
  area.id = "analysis-results";
  area.className = "analysis-results";
  area.hidden = true;
  parent.appendChild(area);
  return area;
}

function addReportSection(parent, heading, content) {
  const section = document.createElement("section");
  section.className = "report-section";

  const title = document.createElement("h3");
  title.textContent = heading;
  section.appendChild(title);

  const body = document.createElement("div");
  body.className = "report-section-content";
  body.textContent = content || "No information available.";
  section.appendChild(body);

  parent.appendChild(section);
}

function addReportList(parent, heading, items, formatter) {
  const section = document.createElement("section");
  section.className = "report-section";

  const title = document.createElement("h3");
  title.textContent = heading;
  section.appendChild(title);

  const list = document.createElement("div");
  list.className = "report-list";

  if (!Array.isArray(items) || !items.length) {
    const empty = document.createElement("p");
    empty.textContent = "No items reported.";
    list.appendChild(empty);
  } else {
    items.forEach(item => {
      const card = document.createElement("article");
      card.className = "report-item";
      card.textContent = formatter(item);
      list.appendChild(card);
    });
  }

  section.appendChild(list);
  parent.appendChild(section);
}

function renderAnalysisReport(analysis, localResult) {
  const area = createAnalysisArea();
  if (!area) {
    notify("Analysis completed, but the report area could not be created.", "error");
    return;
  }

  area.replaceChildren();
  area.hidden = false;

  const heading = document.createElement("h2");
  heading.textContent = "Code Explanation Report";
  area.appendChild(heading);

  const confidence = document.createElement("p");
  confidence.textContent = `AI confidence: ${analysis.confidence || "unknown"} | Local checks: ${localResult.findings.length}`;
  area.appendChild(confidence);

  addReportSection(area, "Overview", analysis.overview);
  addReportSection(area, "Purpose", analysis.purpose);
  addReportSection(area, "Beginner Explanation", analysis.beginner_explanation);

  addReportList(area, "Execution Flow", analysis.execution_flow,
    item => `Step ${item.step ?? "?"}: ${item.title || "Untitled"}\n${item.detail || ""}\nLines: ${item.line_start ?? "?"}–${item.line_end ?? "?"}`);

  addReportList(area, "Functions", analysis.functions,
    item => `${item.name || "Unnamed function"}\nPurpose: ${item.purpose || "Not specified"}\nParameters: ${item.parameters || "Unknown"}\nReturns: ${item.returns || "Unknown"}\nLine: ${item.line ?? "Unknown"}`);

  addReportList(area, "Variables", analysis.variables,
    item => `${item.name || "Unnamed variable"} — ${item.role || "Role not explained"} (line ${item.line ?? "unknown"})`);

  addReportList(area, "Dependencies", analysis.dependencies,
    item => `${item.name || "Unknown"} (${item.kind || "unknown"}) — ${item.why || ""}`);

  addReportList(area, "AI Diagnostics", analysis.diagnostics,
    item => `[${item.severity || "info"}] ${item.title || "Finding"}\n${item.detail || ""}\nLine: ${item.line ?? "unknown"}\nSuggested fix: ${item.fix || "Review manually."}`);

  addReportList(area, "Local Static Checks", localResult.findings,
    item => `[${item.severity}] ${item.title}\n${item.detail}\nLine: ${item.line ?? "unknown"}`);

  addReportList(area, "Console Interpretation", analysis.console_interpretation,
    item => `[${item.kind || "info"}] ${item.message || ""}\nMeaning: ${item.meaning || ""}\nNext step: ${item.next_step || ""}`);

  addReportList(area, "Suggested Improvements", analysis.improvements,
    item => `[${item.priority || "normal"}] ${item.suggestion || ""}\nReason: ${item.reason || ""}`);

  addReportSection(area, "Complexity", analysis.complexity);

  addReportList(area, "Limitations", analysis.limitations,
    item => String(item));

  addReportSection(area, "Local Metrics",
    `Lines: ${localResult.metrics.lines}\nCharacters: ${localResult.metrics.characters}\nNamed functions: ${localResult.metrics.functions}\nArrow functions: ${localResult.metrics.arrowFunctions}\nSingle-line comments: ${localResult.metrics.singleLineComments}`);

  const note = document.createElement("p");
  note.className = "report-disclaimer";
  note.textContent = "This report is an explanation and static review. Your code was not executed, compiled, or runtime-tested.";
  area.appendChild(note);

  area.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");
}

async function explainCode() {
  if (App.busy) return;

  const source = editor.value;
  const consoleText = $("#console-output")?.value || "";

  if (!source.trim()) {
    notify("Add some code before requesting an explanation.", "error");
    return;
  }

  if (source.length > MAX_SOURCE_LENGTH) {
    notify("This file exceeds the 80,000 character limit.", "error");
    return;
  }

  const localResult = runLocalAnalysis(source);

  if (detectPossibleSecrets(source, consoleText)) {
    notify("Possible credentials detected. Remove them before analysis.", "error");
    return;
  }

  const consentBox = $("#cloud-consent");
  if (!consentBox?.checked) {
    notify("Review the cloud-sharing notice and approve this submission first.", "error");
    return;
  }

  const approvedAt = new Date().toISOString();
  const sourceHash = await sha256(source);

  const button = $("#explain-button");
  App.busy = true;
  setButtonBusy(button, true, "Explaining...");

  try {
    const { data, error } = await db.functions.invoke(EDGE_FUNCTION, {
      body: {
        source_code: source,
        file_name: App.currentFileName || "untitled",
        language: App.currentLanguage || "plaintext",
        console_output: consoleText,
        consent: {
          approved: true,
          scope: "single_submission",
          version: CONSENT_VERSION,
          approved_at: approvedAt,
          source_sha256: sourceHash
        }
      }
    });

    if (error) throw error;
    if (!data?.success || !data?.analysis) {
      throw new Error(data?.message || data?.error || "The explanation could not be completed.");
    }

 App.currentReport = data.analysis;
renderAnalysisReport(data.analysis, localResult);
await saveHistoryRecord(data.analysis);

    notify("Explanation completed.", "success");
  } catch (error) {
    console.error("Code Explainer:", error);
    notify(error.message || "Analysis failed. Try again.", "error");
  } finally {
    App.busy = false;
    setButtonBusy(button, false);
    if (consentBox) consentBox.checked = false;
  }
}

// ============================================
// PART 4 — HISTORY, EXPORT, IMPORT + INIT
// ============================================

async function saveHistoryRecord(analysis) {
  if (!App.user) return;

  try {
    const record = {
      user_id: App.user.id,
      file_name: App.currentFileName || "untitled",
      language: App.currentLanguage || "plaintext",
      analysis
    };

    const { data, error } = await db
      .from("code_explainer_history")
      .insert(record)
      .select("id, file_name, language, created_at, analysis")
      .single();

    if (error) throw error;

    App.currentHistoryId = data.id;
    notify("Report saved to your private history.", "success");
    await loadHistory();
  } catch (error) {
    console.error("History save failed:", error);
    notify("Analysis completed, but history could not be saved.", "error");
  }
}

async function loadHistory() {
  if (!App.user) return;

  const list = $("#history-list");
  if (list) list.textContent = "Loading history...";

  try {
    const { data, error } = await db
      .from("code_explainer_history")
      .select("id, file_name, language, created_at, analysis")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;

    App.history = data || [];
    renderHistory();
  } catch (error) {
    console.error("History loading failed:", error);
    if (list) list.textContent = "Could not load history.";
  }
}

function renderHistory() {
  const list = $("#history-list");
  if (!list) return;

  list.replaceChildren();

  if (!App.history.length) {
    list.textContent = "No saved reports yet.";
    return;
  }

  App.history.forEach(record => {
    const item = document.createElement("article");
    item.className = "history-item";

    const open = document.createElement("button");
    open.type = "button";
    open.className = "history-open";
    open.textContent =
      `${record.file_name} · ${record.language} · ${formatDate(record.created_at)}`;

    open.addEventListener("click", () => {
      App.currentReport = record.analysis;
      App.currentFileName = record.file_name;
      App.currentLanguage = record.language;

      renderAnalysisReport(record.analysis, {
        findings: [],
        metrics: {
          lines: 0,
          characters: 0,
          functions: 0,
          arrowFunctions: 0,
          singleLineComments: 0
        }
      });

      App.currentHistoryId = record.id;
      closeHistory();
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "history-delete";
    remove.textContent = "Delete";

    remove.addEventListener("click", async () => {
      if (!confirm("Delete this saved report permanently?")) return;
      await deleteHistoryRecord(record.id);
    });

    item.append(open, remove);
    list.appendChild(item);
  });
}

async function deleteHistoryRecord(id) {
  if (!App.user || !id) return;

  try {
    const { error } = await db
      .from("code_explainer_history")
      .delete()
      .eq("id", id)
      .eq("user_id", App.user.id);

    if (error) throw error;

    App.history = App.history.filter(item => item.id !== id);
    renderHistory();
    notify("History record deleted.", "success");
  } catch (error) {
    console.error("History deletion failed:", error);
    notify("Could not delete this report.", "error");
  }
}

function openHistory() {
  const drawer = $("#history-drawer");
  if (drawer) drawer.hidden = false;
  loadHistory();
}

function closeHistory() {
  const drawer = $("#history-drawer");
  if (drawer) drawer.hidden = true;
}

function exportCurrentReport() {
  if (!App.currentReport) {
    notify("There is no report to export.", "error");
    return;
  }

  const payload = {
    application: "DEV TOOLBOX — Code Explainer",
    exported_at: new Date().toISOString(),
    file_name: App.currentFileName || "untitled",
    language: App.currentLanguage || "plaintext",
    analysis: App.currentReport
  };

  downloadJson(payload, "code-explainer-report.json");
}

function exportHistory() {
  const payload = {
    application: "DEV TOOLBOX — Code Explainer",
    exported_at: new Date().toISOString(),
    reports: App.history
  };

  downloadJson(payload, "code-explainer-history.json");
}

function downloadJson(data, filename) {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function importReportFile(file) {
  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    notify("Import file is too large. Maximum size is 2 MB.", "error");
    return;
  }

  try {
    const parsed = JSON.parse(await file.text());
    const report = parsed.analysis ? parsed : null;

    if (!report || typeof report.analysis !== "object") {
      throw new Error("Invalid report format.");
    }

    App.currentReport = report.analysis;
    App.currentFileName = report.file_name || "imported-report";
    App.currentLanguage = report.language || "plaintext";

    renderAnalysisReport(report.analysis, {
      findings: [],
      metrics: {
        lines: 0,
        characters: 0,
        functions: 0,
        arrowFunctions: 0,
        singleLineComments: 0
      }
    });

    notify("Report imported. It has not been saved to cloud history.", "success");
  } catch (error) {
    notify(error.message || "Could not import this report.", "error");
  }
}

function bindWorkspaceControls() {
  $("#explain-button")?.addEventListener("click", explainCode);
  $("#history-button")?.addEventListener("click", openHistory);
  $("#close-history")?.addEventListener("click", closeHistory);
  $("#history-close")?.addEventListener("click", closeHistory);

  $("#export-report")?.addEventListener("click", exportCurrentReport);
  $("#export-history")?.addEventListener("click", exportHistory);

  $("#import-report")?.addEventListener("click", () => {
    $("#report-import-file")?.click();
  });

  $("#report-import-file")?.addEventListener("change", event => {
    const file = event.target.files?.[0];
    importReportFile(file);
    event.target.value = "";
  });

  $("#guide-button")?.addEventListener("click", () => {
    showElement($("#guide-modal"));
  });

  $("#close-guide")?.addEventListener("click", () => {
    hideElement($("#guide-modal"));
  });

  $("#logout-button")?.addEventListener("click", signOut);
  $("#sign-out")?.addEventListener("click", signOut);

  $("#refresh-account")?.addEventListener("click", refreshAccount);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeHistory();
      hideElement($("#guide-modal"));
    }

    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      explainCode();
    }
  });
}

async function initializeWorkspace() {
  try {
    bindEditorEvents();
    bindWorkspaceControls();

    loadSample();
    updateLineNumbers();
    updateCursorPosition();

    const authenticated = await requireAuthentication();
    if (!authenticated) return;

    await refreshAccount();
    await loadHistory();

    showElement($("#workspace"));
    hideElement($("#access-gate"));

    appendTerminal("DEV TOOLBOX Code Explainer ready.");
    appendTerminal("Local static checks are available.");
    appendTerminal("Cloud explanation requires one-time consent.");
  } catch (error) {
    console.error("Workspace initialization failed:", error);
    notify("The workspace could not initialize. Refresh and try again.", "error");
  }
}

document.addEventListener("DOMContentLoaded", initializeWorkspace);
