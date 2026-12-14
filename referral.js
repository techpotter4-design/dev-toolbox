(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const $ = (id) => document.getElementById(id);
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  let currentCode = "";

  function notify(message, type = "info") {
    const box = $("notice");
    box.textContent = message;
    box.className = `notice show ${type}`;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function requireSession() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) {
      window.location.replace("index.html");
      return null;
    }
    return data.session;
  }

  async function loadDashboard() {
    const { data, error } = await client.rpc("referral_get_dashboard");
    if (error) throw error;
    currentCode = String(data.referral_code || "");
    $("my-code").textContent = currentCode || "Unavailable";
    $("referral-count").textContent = Number(data.successful_referrals || 0).toLocaleString();
    $("coins-earned").textContent = Number(data.coins_earned || 0).toLocaleString();
    $("activity-count").textContent = `${(data.recent_referrals || []).length} records`;

    const body = $("activity-body");
    const rows = data.recent_referrals || [];
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="3" class="empty">No successful referrals yet. Share your code to get started.</td></tr>';
      return;
    }
    body.replaceChildren();
    rows.forEach((item) => {
      const tr = document.createElement("tr");
      const date = document.createElement("td");
      const status = document.createElement("td");
      const reward = document.createElement("td");
      date.textContent = new Date(item.created_at).toLocaleString();
      const pill = document.createElement("span");
      pill.className = "status";
      pill.textContent = "Rewarded";
      status.appendChild(pill);
      reward.textContent = `+${Number(item.coins || 20)} coins`;
      tr.append(date, status, reward);
      body.appendChild(tr);
    });
  }

  async function copyText(value, successMessage) {
    try {
      await navigator.clipboard.writeText(value);
      notify(successMessage, "success");
    } catch {
      notify("Copy is unavailable in this browser. Select and copy the code manually.", "info");
    }
  }

  async function start() {
    const session = await requireSession();
    if (!session) return;
    const email = session.user.email || "";
    $("avatar").textContent = (email[0] || "D").toUpperCase();
    const invitedCode = new URLSearchParams(window.location.search).get("code");
    if (invitedCode && /^[A-Za-z0-9]{10}$/.test(invitedCode)) {
      $("referral-input").value = invitedCode.toUpperCase();
    }
    try {
      await loadDashboard();
    } catch (error) {
      console.error("Referral dashboard:", error);
      notify(error.message || "Could not load your referral dashboard.", "error");
    }

    $("copy-code").addEventListener("click", () => currentCode && copyText(currentCode, "Referral code copied."));
    $("copy-link").addEventListener("click", () => {
      const link = `${window.location.origin}/referral.html?code=${encodeURIComponent(currentCode)}`;
      copyText(link, "Invite link copied.");
    });
    $("share-code").addEventListener("click", async () => {
      const link = `${window.location.origin}/referral.html?code=${encodeURIComponent(currentCode)}`;
      const payload = { title: "Join DevToolbox", text: `Join me on DevToolbox. After you sign in, open this invite link and apply my code ${currentCode}. I receive 20 coins when the code is successfully applied.`, url: link };
      if (navigator.share) {
        try { await navigator.share(payload); } catch (e) { if (e.name !== "AbortError") notify("Sharing could not be opened.", "error"); }
      } else {
        await copyText(`${payload.text} ${link}`, "Invite message copied.");
      }
    });

    $("apply-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = $("apply-button");
      const code = $("referral-input").value.trim().toUpperCase();
      if (!/^[A-Z0-9]{10}$/.test(code)) {
        notify("Enter a valid 10-character referral code.", "error");
        return;
      }
      button.disabled = true;
      button.textContent = "Applying…";
      try {
        const { data, error } = await client.rpc("referral_apply_code", { p_referral_code: code });
        if (error) throw error;
        $("referral-input").value = "";
        notify(data.message || "Referral code applied successfully.", "success");
        await loadDashboard();
      } catch (error) {
        notify(error.message || "Could not apply this referral code.", "error");
      } finally {
        button.disabled = false;
        button.textContent = "Apply referral code";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", start);
})();
