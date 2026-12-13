/* DEV TOOLBOX — Network Lab weekly coin access gate.
   Add this script AFTER tool-networklab.js in tool-networklab.html.
   The wallet RPC is authoritative: no client-side coin deduction is performed. */
(() => {
  "use strict";

  const CONFIG = {
    supabaseUrl: "https://xrkqcvhjbpwlimchkodo.supabase.co",
    publishableKey: "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2",
    toolId: "3c5990c9-7a3b-45a8-8cfe-1073a94694d8",
    price: 100,
    durationDays: 7
  };

  const app = document.querySelector(".app-shell");
  if (!app) {
    console.error("Network Lab access gate: .app-shell was not found.");
    return;
  }

  // Cover the application immediately so its tools are not briefly visible.
  app.style.visibility = "hidden";
  app.setAttribute("aria-hidden", "true");

  const style = document.createElement("style");
  style.textContent = `
    #networkLabAccessGate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;
      padding:22px;background:radial-gradient(ellipse at 50% 10%,rgba(64,119,255,.2),transparent 55%),#080e19;
      color:#edf3ff;font-family:Manrope,Arial,sans-serif}
    #networkLabAccessGate *{box-sizing:border-box}
    #networkLabAccessGate .nlag-card{width:min(100%,510px);padding:40px;border:1px solid rgba(134,164,220,.22);
      border-radius:24px;background:rgba(17,27,45,.96);box-shadow:0 24px 90px rgba(0,0,0,.4);text-align:center}
    #networkLabAccessGate .nlag-mark{width:52px;height:52px;display:grid;place-items:center;margin:0 auto 22px;
      border-radius:15px;background:linear-gradient(135deg,#4e8dff,#8b6bff);font-weight:800}
    #networkLabAccessGate .nlag-kicker{font:11px monospace;letter-spacing:2px;color:#8da9d7}
    #networkLabAccessGate h1{margin:15px 0 10px;font-size:clamp(25px,5vw,34px);letter-spacing:-1px}
    #networkLabAccessGate p{margin:0 auto;color:#9eacc2;line-height:1.7;max-width:390px;font-size:14px}
    #networkLabAccessGate .nlag-price{display:flex;align-items:baseline;justify-content:center;gap:12px;margin:27px 0}
    #networkLabAccessGate .nlag-price strong{font-size:44px;letter-spacing:-2px}
    #networkLabAccessGate .nlag-price span{font:11px monospace;color:#a8bad8;letter-spacing:1px}
    #networkLabAccessGate button{width:100%;border:0;border-radius:12px;padding:15px 18px;
      background:linear-gradient(100deg,#4d8dff,#8267ff);color:white;font-weight:800;font-size:14px;cursor:pointer}
    #networkLabAccessGate button:disabled{opacity:.55;cursor:wait}
    #networkLabAccessGate a{display:block;margin-top:15px;color:#9ebcff;text-decoration:none;font-size:13px}
    #networkLabAccessGate a.nlag-back{color:#8796ad;font-size:12px}
    @media(max-width:520px){#networkLabAccessGate .nlag-card{padding:30px 22px;border-radius:18px}}
  `;
  document.head.appendChild(style);

  const gate = document.createElement("section");
  gate.id = "networkLabAccessGate";
  gate.setAttribute("role", "dialog");
  gate.setAttribute("aria-modal", "true");
  gate.setAttribute("aria-live", "polite");
  gate.innerHTML = `
    <div class="nlag-card">
      <div class="nlag-mark">DT</div>
      <div class="nlag-kicker">DEV TOOLBOX / PREMIUM MODULE</div>
      <h1 id="nlagTitle">Checking Network Lab access…</h1>
      <p id="nlagMessage">Verifying your account and weekly entitlement.</p>
      <div class="nlag-price"><strong>100</strong><span>COINS / 7 DAYS</span></div>
      <button id="nlagUnlock" type="button" disabled>Checking access…</button>
      <a id="nlagWallet" href="wallet.html" hidden>Open coin wallet →</a>
      <a class="nlag-back" href="dashboard.html">← Back to DEV TOOLBOX</a>
    </div>`;
  document.body.appendChild(gate);

  const title = gate.querySelector("#nlagTitle");
  const message = gate.querySelector("#nlagMessage");
  const button = gate.querySelector("#nlagUnlock");
  const walletLink = gate.querySelector("#nlagWallet");
  const say = (heading, detail) => {
    title.textContent = heading;
    message.textContent = detail;
  };

  async function start() {
    if (!window.supabase?.createClient) {
      say("Access service unavailable", "The secure access library did not load. Check your connection and reload.");
      return;
    }

    const client = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    const { data: userResult, error: userError } = await client.auth.getUser();
    if (userError || !userResult?.user) {
      window.location.replace("index.html");
      return;
    }

    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) window.location.replace("index.html");
    });

    async function verifyEntitlement() {
      button.disabled = true;
      button.textContent = "Checking access…";
      walletLink.hidden = true;

      const { data, error } = await client.rpc("wallet_list_my_active_unlocks");
      if (error) throw error;

      const active = (Array.isArray(data) ? data : []).find(item =>
        item.tool_id === CONFIG.toolId && new Date(item.expires_at).getTime() > Date.now()
      );

      if (active) {
        const expiry = new Date(active.expires_at);
        say("Network Lab access active", `Your workspace is unlocked until ${expiry.toLocaleString()}.`);
        button.textContent = `Access active · ${expiry.toLocaleDateString()}`;
        gate.remove();
        app.style.visibility = "visible";
        app.removeAttribute("aria-hidden");
        return true;
      }

      app.style.visibility = "hidden";
      gate.style.display = "grid";

      const { data: wallet, error: walletError } = await client.rpc("wallet_get_my_balance");
      if (walletError) throw walletError;
      const balance = Number(wallet?.balance_available ?? 0);

      say("Unlock Network Lab", `A seven-day pass costs 100 coins. Your available balance is ${balance.toLocaleString()} coins.`);
      button.disabled = false;
      button.dataset.action = balance >= CONFIG.price ? "unlock" : "wallet";
      button.textContent = balance >= CONFIG.price ? "Unlock for 100 coins" : "Insufficient coins — open wallet";
      walletLink.hidden = balance >= CONFIG.price;
      return false;
    }

    button.addEventListener("click", async () => {
      if (button.dataset.action === "wallet") {
        window.location.href = "wallet.html";
        return;
      }

      button.disabled = true;
      button.textContent = "Processing unlock…";
      try {
        const { data, error } = await client.rpc("wallet_unlock_tool", {
          p_tool_id: CONFIG.toolId
        });
        if (error) throw error;

        if (data?.insufficient_coins) {
          say("Not enough coins", `You need ${Number(data.required ?? CONFIG.price).toLocaleString()} coins. Your balance is ${Number(data.balance ?? 0).toLocaleString()}.`);
          button.dataset.action = "wallet";
          button.textContent = "Open coin wallet";
          button.disabled = false;
          walletLink.hidden = false;
          return;
        }

        if (!data?.success) throw new Error("The wallet did not confirm the unlock.");
        say("Unlock confirmed", "Your seven-day access is active. Opening Network Lab…");
        await verifyEntitlement();
      } catch (error) {
        console.error("Network Lab unlock failed:", error);
        say("Unlock could not be completed", error?.message || "Please check your wallet and try again.");
        button.dataset.action = "unlock";
        button.textContent = "Retry unlock";
        button.disabled = false;
      }
    });

    try {
      await verifyEntitlement();
    } catch (error) {
      console.error("Network Lab access verification failed:", error);
      say("Could not verify access", error?.message || "Reload the page or try again.");
      button.disabled = true;
      button.textContent = "Access check unavailable";
    }
  }

  start().catch(error => {
    console.error("Network Lab access initialization failed:", error);
    say("Could not initialize access", "Please reload the page and try again.");
    button.disabled = true;
  });
})();
