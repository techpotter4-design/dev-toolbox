(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const PAYMENT_DETAILS = {
    mpesa: "254714 543 685",
    airtel: "254781 103 969",
    binance: "1194887816"
  };

  if (!window.supabase?.createClient) {
    console.error("Supabase client library did not load.");
    return;
  }

  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const $ = id => document.getElementById(id);
  const number = value => Number(value ?? 0);
  const coins = value => number(value).toLocaleString();
  const dateTime = value => value ? new Date(value).toLocaleString([], {dateStyle:"medium", timeStyle:"short"}) : "—";
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const messageOf = error => error?.message || "Something went wrong. Please try again.";

  let transactionCache = [];
  let unlockCache = [];
  let toolsCache = [];
  let currentBalance = "—";
  let balanceVisible = true;
  let coinPacks = [];
  let refreshInProgress = false;
  let refreshTimer = null;
  let toastTimer = null;

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function setMessage(id, message, isError = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("error", isError);
  }

  function setSyncStatus(status, isError = false) {
    const indicator = $("syncIndicator");
    const label = $("syncStatus");
    if (label) label.textContent = status;
    if (indicator) indicator.classList.toggle("sync-error", isError);
  }

  async function requireUser() {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    if (!data.session?.user) {
      location.replace("index.html");
      return null;
    }
    return data.session.user;
  }

  function updateDate() {
    if ($("year")) $("year").textContent = new Date().getFullYear();
    if ($("dateStamp")) {
      $("dateStamp").textContent = new Date().toLocaleDateString(undefined, {
        weekday:"short", day:"2-digit", month:"short"
      }).toUpperCase();
    }
  }

  function renderUnlocks(items) {
    if (!$("activeUnlocks")) return;
    $("unlockCount").textContent = `${items.length} active`;
    $("unlockMetric").textContent = coins(items.length);

    $("activeUnlocks").innerHTML = items.length ? items.map(item => `
      <article class="access-row">
        <div class="access-main">
          <span class="access-symbol">⌘</span>
          <div>
            <strong>${escapeHtml(item.tool_name)}</strong>
            <small>${coins(item.coin_price)} coins paid · Started ${dateTime(item.starts_at)}</small>
          </div>
        </div>
        <div class="access-expiry">
          Expires ${dateTime(item.expires_at)}
          <small>${coins(item.days_left)} day(s) remaining</small>
        </div>
      </article>
    `).join("") : `<div class="empty-state">No active tool unlocks yet. Explore the marketplace when you're ready.</div>`;
  }

  function renderTools() {
    const container = $("toolGrid");
    if (!container) return;
    const active = new Map(unlockCache.map(item => [item.tool_id, item]));
    const query = ($("toolSearch")?.value || "").trim().toLowerCase();
    const filtered = toolsCache.filter(tool =>
      `${tool.name} ${tool.description || ""}`.toLowerCase().includes(query)
    );

    container.innerHTML = filtered.length ? filtered.map(tool => {
      const access = active.get(tool.id);
      return `
        <article class="tool-card ${access ? "unlocked" : ""}">
          <div class="tool-card-top">
            <span class="tool-symbol">⌘</span>
            <span class="tool-status">${access ? "ACCESS ACTIVE" : "AVAILABLE TO UNLOCK"}</span>
          </div>
          <h3>${escapeHtml(tool.name)}</h3>
          <p>${escapeHtml(tool.description || "Developer tool access.")}</p>
          <div class="tool-card-bottom">
            <span class="tool-price">${coins(tool.coin_price)} coins / ${coins(tool.duration_days)} days</span>
            <button class="tool-action" data-unlock="${escapeHtml(tool.id)}" type="button">${access ? "Extend access" : "Unlock tool"}</button>
          </div>
        </article>`;
    }).join("") : `<div class="empty-state">${toolsCache.length ? "No tools match your search." : "No tools are currently listed."}</div>`;
  }

  function transactionType(item) {
    const amount = number(item.amount);
    const type = String(item.transaction_type || "").toLowerCase();
    if (amount > 0 || ["credit","deposit","purchase","redeem","referral","refund"].some(x => type.includes(x))) return "received";
    return "spent";
  }

  function renderTransactions() {
    const container = $("transactionRows");
    if (!container) return;

    const query = ($("transactionSearch")?.value || "").trim().toLowerCase();
    const filter = $("transactionFilter")?.value || "all";
    const filtered = transactionCache.filter(item => {
      const text = `${item.description || ""} ${item.transaction_type || ""} ${item.created_at || ""}`.toLowerCase();
      return (!query || text.includes(query)) && (filter === "all" || transactionType(item) === filter);
    });

    $("transactionMetric").textContent = coins(transactionCache.length);
    $("ledgerCount").textContent = `LATEST ${transactionCache.length}`;

    container.innerHTML = filtered.length ? filtered.map(item => {
      const amount = number(item.amount);
      const received = amount >= 0;
      return `
        <article class="transaction-row">
          <div class="transaction-description">
            <strong>${escapeHtml(item.description || item.transaction_type || "Wallet activity")}</strong>
            <small>${escapeHtml(dateTime(item.created_at))}</small>
          </div>
          <div class="transaction-amount ${received ? "positive" : "negative"}">${received ? "+" : "−"}${coins(Math.abs(amount))}</div>
          <div class="transaction-balance"><small>BALANCE AFTER</small>${coins(item.balance_after)}</div>
        </article>`;
    }).join("") : `<div class="empty-state">No transactions match this filter.</div>`;

    if ($("transactionFooter")) {
      $("transactionFooter").textContent = `Showing ${filtered.length} of ${transactionCache.length} loaded transactions.`;
    }
  }

  function renderChart(items) {
    const chart = $("walletChart");
    if (!chart) return;

    const days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setHours(0,0,0,0);
      d.setDate(d.getDate() - i);
      days.push({ key:d.toLocaleDateString(), label:d.toLocaleDateString(undefined,{weekday:"short"}), received:0, spent:0 });
    }

    let receivedTotal = 0;
    let spentTotal = 0;
    for (const item of items) {
      const amount = number(item.amount);
      if (amount >= 0) receivedTotal += amount;
      else spentTotal += Math.abs(amount);
      const itemDate = item.created_at ? new Date(item.created_at) : null;
      if (!itemDate) continue;
      const day = days.find(x => x.key === itemDate.toLocaleDateString());
      if (!day) continue;
      if (amount >= 0) day.received += amount;
      else day.spent += Math.abs(amount);
    }

    if ($("chartReceived")) $("chartReceived").textContent = coins(receivedTotal);
    if ($("chartSpent")) $("chartSpent").textContent = coins(spentTotal);

    const max = Math.max(1, ...days.flatMap(day => [day.received, day.spent]));
    chart.innerHTML = days.map(day => {
      const r = Math.max(day.received ? 4 : 2, day.received / max * 100);
      const s = Math.max(day.spent ? 4 : 2, day.spent / max * 100);
      return `<div class="chart-day" title="${escapeHtml(day.label)} · Received ${coins(day.received)} · Spent ${coins(day.spent)}">
        <div class="chart-bars">
          <span class="chart-bar received" style="height:${r}%"></span>
          <span class="chart-bar spent" style="height:${s}%"></span>
        </div>
        <small>${escapeHtml(day.label)}</small>
      </div>`;
    }).join("");
  }

  async function loadWallet({quiet = false} = {}) {
    if (refreshInProgress) return;
    refreshInProgress = true;
    if (!quiet) setSyncStatus("Synchronising");

    try {
      const user = await requireUser();
      if (!user) return;

      const [balanceResult, unlockResult, transactionResult, toolsResult] = await Promise.all([
        db.rpc("wallet_get_my_balance"),
        db.rpc("wallet_list_my_active_unlocks"),
        db.rpc("wallet_list_my_transactions", { p_limit:30 }),
        db.from("tools").select("id,name,description,coin_price,duration_days").eq("is_active", true).order("sort_order")
      ]);

      for (const result of [balanceResult, unlockResult, transactionResult, toolsResult]) {
        if (result.error) throw result.error;
      }

      const balance = Array.isArray(balanceResult.data) ? (balanceResult.data[0] || {}) : (balanceResult.data || {});
      currentBalance = coins(balance.balance_available ?? balance.balance ?? 0);

      if ($("coinBalance")) $("coinBalance").textContent = balanceVisible ? currentBalance : "••••••";
      if ($("totalReceived")) $("totalReceived").textContent = coins(balance.total_received);
      if ($("totalSpent")) $("totalSpent").textContent = coins(balance.total_spent);
      if ($("balanceCaption")) $("balanceCaption").textContent = `Last synced ${new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;

      unlockCache = unlockResult.data || [];
      transactionCache = transactionResult.data || [];
      toolsCache = toolsResult.data || [];

      renderUnlocks(unlockCache);
      renderTools();
      renderTransactions();
      renderChart(transactionCache);
      setSyncStatus("Up to date");
    } catch (error) {
      console.error("Wallet synchronisation failed:", error);
      setSyncStatus("Sync issue", true);
      if (!quiet) toast(messageOf(error));
      throw error;
    } finally {
      refreshInProgress = false;
    }
  }

  async function unlockTool(toolId, button) {
    button.disabled = true;
    button.textContent = "Checking...";
    try {
      const { data, error } = await db.rpc("wallet_unlock_tool", { p_tool_id:toolId });
      if (error) throw error;
      if (data?.insufficient_coins) {
        toast(`You need ${coins(data.required)} coins. Your balance is ${coins(data.balance)}.`);
        location.href = "buy.html";
        return;
      }
      if (!data?.success) throw new Error(data?.message || "The tool could not be unlocked.");
      toast(data.already_unlocked ? "This tool is already active." : "Tool unlocked successfully.");
      await loadWallet({quiet:true});
    } catch (error) {
      toast(messageOf(error));
      button.disabled = false;
      button.textContent = "Unlock tool";
    }
  }

  async function redeemPin(event) {
    event.preventDefault();
    const pin = $("pinInput")?.value.trim();
    if (!pin) return;
    const button = $("redeemBtn");
    button.disabled = true;
    button.textContent = "Verifying...";
    setMessage("redeemMessage", "");

    try {
      const { data, error } = await db.rpc("wallet_redeem_pin", { p_pin:pin });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "This PIN could not be redeemed.");
      $("redeemForm").reset();
      setMessage("redeemMessage", `PIN redeemed. ${coins(data.coins_added ?? data.coins)} coins have been credited.`);
      toast("Wallet credited successfully.");
      await loadWallet({quiet:true});
    } catch (error) {
      setMessage("redeemMessage", messageOf(error), true);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Redeem PIN <span>→</span>';
    }
  }

  function exportTransactions() {
    if (!transactionCache.length) return toast("There are no transactions to export yet.");
    const rows = [
      ["Activity","Date","Coin amount","Balance after"],
      ...transactionCache.map(item => [
        item.description || item.transaction_type || "Wallet activity",
        item.created_at || "",
        item.amount ?? "",
        item.balance_after ?? ""
      ])
    ];
    const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g,'""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], {type:"text/csv;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dev-toolbox-wallet-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function installWalletEvents() {
    $("refreshBtn")?.addEventListener("click", () => loadWallet().catch(() => {}));
    $("redeemForm")?.addEventListener("submit", redeemPin);
    $("toolGrid")?.addEventListener("click", event => {
      const button = event.target.closest("[data-unlock]");
      if (button) unlockTool(button.dataset.unlock, button);
    });
    $("toolSearch")?.addEventListener("input", renderTools);
    $("transactionSearch")?.addEventListener("input", renderTransactions);
    $("transactionFilter")?.addEventListener("change", renderTransactions);
    $("clearTransactionSearch")?.addEventListener("click", () => {
      if ($("transactionSearch")) $("transactionSearch").value = "";
      if ($("transactionFilter")) $("transactionFilter").value = "all";
      renderTransactions();
    });
    $("exportTransactions")?.addEventListener("click", exportTransactions);
    $("balanceToggle")?.addEventListener("click", () => {
      balanceVisible = !balanceVisible;
      $("coinBalance").textContent = balanceVisible ? currentBalance : "••••••";
      $("privacyText").textContent = balanceVisible ? "Hide" : "Show";
      $("privacyIcon").textContent = balanceVisible ? "◉" : "◎";
    });
    $("openRedeem")?.addEventListener("click", () => {
      $("redeemSection")?.scrollIntoView({behavior:"smooth",block:"center"});
      setTimeout(() => $("pinInput")?.focus(), 350);
    });
    $("openInsights")?.addEventListener("click", () => $("insightsSection")?.scrollIntoView({behavior:"smooth",block:"start"}));
  }

  /* Existing checkout workflow: RPC signatures, storage bucket and payment rules retained. */
  async function loadBuyPage() {
    const user = await requireUser();
    if (!user) return;

    if ($("mpesaDetails")) $("mpesaDetails").textContent = PAYMENT_DETAILS.mpesa;
    if ($("airtelDetails")) $("airtelDetails").textContent = PAYMENT_DETAILS.airtel;
    if ($("binanceDetails")) $("binanceDetails").textContent = PAYMENT_DETAILS.binance;

    const { data, error } = await db.rpc("wallet_list_coin_products");
    if (error) throw error;
    coinPacks = data || [];

    if (!coinPacks.length) {
      $("packGrid").innerHTML = `<div class="empty-state">Coin packs are unavailable right now. Please contact the administrator.</div>`;
      return;
    }

    $("selectedPack").innerHTML = `<option value="">Choose a pack</option>` + coinPacks.map(pack =>
      `<option value="${escapeHtml(pack.id)}">${escapeHtml(pack.name)} — ${coins(pack.coins_amount)} coins</option>`
    ).join("");

    $("packGrid").innerHTML = coinPacks.map((pack, index) => `
      <button type="button" class="pack-card ${index === 1 ? "selected" : ""}" data-pack="${escapeHtml(pack.id)}">
        <span class="eyebrow">${index === 0 ? "STARTER" : index === 1 ? "POPULAR CHOICE" : "EXTENDED BALANCE"}</span>
        <div class="pack-coins">${coins(pack.coins_amount)}</div><div class="pack-unit">COINS</div>
        <div class="pack-price">${formatMoney(pack.price_amount, pack.currency)}</div>
        <p>${escapeHtml(pack.description || pack.name)}</p>
      </button>`).join("");

    if (coinPacks[1]) choosePack(coinPacks[1].id);
    else choosePack(coinPacks[0].id);

    $("packGrid").addEventListener("click", event => {
      const card = event.target.closest("[data-pack]");
      if (card) choosePack(card.dataset.pack);
    });
    $("selectedPack").addEventListener("change", () => choosePack($("selectedPack").value));

    document.querySelectorAll(".method-card").forEach(button => button.addEventListener("click", () => {
      document.querySelectorAll(".method-card").forEach(card => card.classList.remove("selected"));
      button.classList.add("selected");
      updatePaymentDetail();
    }));
    $("copyPaymentDetail")?.addEventListener("click", copyPaymentDetail);
    $("purchaseForm")?.addEventListener("submit", submitPurchase);
    updatePaymentDetail();
  }

  function formatMoney(value, currency = "USD") {
    try {
      return new Intl.NumberFormat(undefined, {style:"currency",currency}).format(number(value));
    } catch {
      return `${currency} ${number(value).toFixed(2)}`;
    }
  }

  function choosePack(id) {
    if ($("selectedPack")) $("selectedPack").value = id || "";
    document.querySelectorAll(".pack-card").forEach(card => card.classList.toggle("selected", card.dataset.pack === id));
    const pack = coinPacks.find(item => item.id === id);
    if ($("checkoutPackName")) $("checkoutPackName").textContent = pack ? pack.name : "Select a coin pack";
    if ($("checkoutPackDescription")) $("checkoutPackDescription").textContent = pack ? (pack.description || "Coin balance for developer tools.") : "Your selected pack details will appear here.";
    if ($("checkoutTotal")) $("checkoutTotal").textContent = pack ? formatMoney(pack.price_amount, pack.currency) : "—";
    if ($("checkoutCoinTotal")) $("checkoutCoinTotal").textContent = pack ? `${coins(pack.coins_amount)} coins` : "No pack selected";
  }

  function updatePaymentDetail() {
    const method = document.querySelector(".method-card.selected")?.dataset.method;
    const labels = {mpesa:"M-Pesa receiving number",airtel:"Airtel Money receiving number",binance:"Binance Pay ID"};
    if ($("selectedPaymentDetail")) $("selectedPaymentDetail").textContent = method ? PAYMENT_DETAILS[method] : "Choose a payment method";
    if ($("paymentDetailCaption")) $("paymentDetailCaption").textContent = labels[method] || "Payment receiving details";
  }

  async function copyPaymentDetail() {
    const value = $("selectedPaymentDetail")?.textContent || "";
    if (!value || value.startsWith("Choose")) return toast("Select a payment method first.");
    try {
      await navigator.clipboard.writeText(value);
      toast("Payment details copied.");
    } catch {
      toast("Copy is unavailable. Please copy the details manually.");
    }
  }

  async function submitPurchase(event) {
    event.preventDefault();
    const button = $("submitPaymentBtn");
    button.disabled = true;
    button.textContent = "Uploading evidence...";
    setMessage("purchaseMessage", "");
    let uploadedPath = "";

    try {
      const user = await requireUser();
      if (!user) return;

      const productId = $("selectedPack").value;
      if (!productId) throw new Error("Choose a coin pack first.");
      if (!$("paymentConfirm").checked) throw new Error("Confirm the payment details before submitting.");

      const file = $("paymentScreenshot").files[0];
      if (!file) throw new Error("Attach your payment receipt or screenshot.");
      if (file.size > 5 * 1024 * 1024) throw new Error("The receipt must be 5 MB or smaller.");
      if (!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type)) {
        throw new Error("Upload a JPG, PNG, WebP or PDF file.");
      }

      const method = document.querySelector(".method-card.selected")?.dataset.method;
      if (!method) throw new Error("Choose a payment method.");
      const reference = $("transactionId").value.trim();
      if (reference.length < 3) throw new Error("Enter a valid transaction reference.");
      const deliveryContact = $("deliveryContact").value.trim();
      if (deliveryContact.length < 4) throw new Error("Enter a valid PIN delivery contact.");

      const extension = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
      uploadedPath = `${user.id}/${crypto.randomUUID()}.${extension}`;

      const upload = await db.storage.from("payment-evidence").upload(uploadedPath, file, {
        contentType:file.type, upsert:false
      });
      if (upload.error) throw upload.error;

      button.textContent = "Submitting order...";
      const { data, error } = await db.rpc("wallet_create_coin_purchase_order_v4", {
        p_product_id:productId,
        p_payment_method:method,
        p_payment_reference:reference,
        p_proof_path:uploadedPath,
        p_paid_from_number:$("paidFromNumber").value.trim(),
        p_pin_delivery:$("pinDelivery").value,
        p_delivery_contact:deliveryContact
      });
      if (error) throw error;

      setMessage("purchaseMessage", `Payment submitted successfully. Order reference: ${data.order_id}. Status: pending review.`);
      $("purchaseForm").reset();
      document.querySelectorAll(".method-card").forEach(card => card.classList.toggle("selected", card.dataset.method === "mpesa"));
      updatePaymentDetail();
      toast("Evidence submitted. Await administrator review.");
    } catch (error) {
      setMessage("purchaseMessage", messageOf(error), true);
    } finally {
      button.disabled = false;
      button.textContent = "Submit payment for review";
    }
  }

  async function startWallet() {
    updateDate();
    installWalletEvents();
    await loadWallet();
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(() => {
      if (document.visibilityState === "visible") loadWallet({quiet:true}).catch(() => {});
    }, 45000);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") loadWallet({quiet:true}).catch(() => {});
    });
    window.addEventListener("online", () => loadWallet({quiet:true}).catch(() => {}));
    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) location.replace("index.html");
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    updateDate();
    try {
      if (document.body.dataset.page === "buy") {
        await loadBuyPage();
      } else {
        await startWallet();
      }
    } catch (error) {
      console.error("DEV TOOLBOX wallet initialisation failed:", error);
      setSyncStatus("Connection issue", true);
      toast(messageOf(error));
    }
  });
})();
