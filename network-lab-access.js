/* Shared entitlement guard for the complete Network Lab suite.
   100 coins / 7 days. The wallet RPC performs the actual debit. */
(() => {
  "use strict";
  const CFG = {
    url: "https://xrkqcvhjbpwlimchkodo.supabase.co",
    key: "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2",
    toolId: "3c5990c9-7a3b-45a8-8cfe-1073a94694d8",
    price: 100,
    days: 7
  };
  const app = document.getElementById("nlApp");
  if (!app) return;
  app.hidden = true;

  const gate = document.getElementById("nlGate");
  const title = document.getElementById("nlGateTitle");
  const detail = document.getElementById("nlGateDetail");
  const action = document.getElementById("nlGateAction");
  const wallet = document.getElementById("nlGateWallet");
  const set = (h, d) => { title.textContent = h; detail.textContent = d; };
  let client, hasAccess = false, checking = false;

  async function init() {
    if (!window.supabase?.createClient) {
      set("Access service unavailable", "The secure access library could not load. Check your connection and reload.");
      return;
    }
    client = window.supabase.createClient(CFG.url, CFG.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth?.user) { location.replace("index.html"); return; }

    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) location.replace("index.html");
    });

    async function check() {
      if (checking) return hasAccess;
      checking = true;
      action.disabled = true;
      action.textContent = "Checking access…";
      wallet.hidden = true;
      try {
        const { data: rows, error } = await client.rpc("wallet_list_my_active_unlocks");
        if (error) throw error;
        const item = (Array.isArray(rows) ? rows : []).find(x =>
          x.tool_id === CFG.toolId && new Date(x.expires_at).getTime() > Date.now()
        );
        if (item) {
          hasAccess = true;
          gate.hidden = true;
          app.hidden = false;
          const until = new Date(item.expires_at);
          const expiry = document.getElementById("nlExpiry");
          if (expiry) expiry.textContent = `Access active until ${until.toLocaleString()}`;
          return true;
        }

        hasAccess = false;
        app.hidden = true;
        gate.hidden = false;
        const { data: bal, error: balError } = await client.rpc("wallet_get_my_balance");
        if (balError) throw balError;
        const available = Number(bal?.balance_available ?? 0);
        set("Unlock Network Lab", `One pass unlocks every Network Lab activity for 7 days. Price: 100 coins. Your available balance: ${available.toLocaleString()} coins.`);
        action.dataset.mode = available >= CFG.price ? "unlock" : "wallet";
        action.disabled = false;
        action.textContent = available >= CFG.price ? "Redeem 100 coins · Unlock for 7 days" : "Insufficient coins · Open wallet";
        wallet.hidden = available >= CFG.price;
        return false;
      } catch (err) {
        hasAccess = false;
        app.hidden = true;
        gate.hidden = false;
        set("We couldn't verify your access", err?.message || "Please check your connection and reload.");
        action.disabled = true;
        action.textContent = "Access verification unavailable";
        return false;
      } finally {
        checking = false;
      }
    }

    action.addEventListener("click", async () => {
      if (action.dataset.mode === "wallet") { location.href = "wallet.html"; return; }
      action.disabled = true;
      action.textContent = "Redeeming coins…";
      try {
        const { data, error } = await client.rpc("wallet_unlock_tool", { p_tool_id: CFG.toolId });
        if (error) throw error;
        if (data?.insufficient_coins) {
          set("Not enough coins", `You need ${Number(data.required ?? CFG.price)} coins. Your current balance is ${Number(data.balance ?? 0)}.`);
          action.dataset.mode = "wallet";
          action.disabled = false;
          action.textContent = "Open coin wallet";
          wallet.hidden = false;
          return;
        }
        if (!data?.success) throw new Error("The wallet did not confirm this unlock.");
        set("Unlock confirmed", "Your seven-day Network Lab pass is active. Loading your workspace…");
        await check();
      } catch (err) {
        set("Redemption failed", err?.message || "No access was granted. Please try again.");
        action.disabled = false;
        action.dataset.mode = "unlock";
        action.textContent = "Try redeeming 100 coins again";
      }
    });

    await check();
    // Re-check expiry while a module remains open. Never leave expired UI available.
    window.setInterval(async () => {
      if (document.visibilityState === "visible") {
        const stillActive = await check();
        if (!stillActive) app.hidden = true;
      }
    }, 60000);
  }

  init().catch(err => {
    console.error("Network Lab access guard:", err);
    set("Access verification failed", "Reload the page or sign in again.");
  });
})();