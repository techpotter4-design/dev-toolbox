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