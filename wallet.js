(() => {
  "use strict";

  // Verify these receiving details before publishing. These are display details only.
  const PAYMENT_DETAILS = {
    mpesa: "254714 543 685",
    airtel: "254781 103 969",
    binance: "1194887816"
  };

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const $ = id => document.getElementById(id);
  const money = (value, currency = "USD") => {
    try { return new Intl.NumberFormat(undefined, {style:"currency", currency}).format(Number(value || 0)); }
    catch { return `${currency} ${Number(value || 0).toFixed(2)}`; }
  };
  const coins = value => Number(value || 0).toLocaleString();
  const date = value => value ? new Date(value).toLocaleString([], {dateStyle:"medium",timeStyle:"short"}) : "—";
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fail = error => error?.message || "Something went wrong. Please try again.";
  let transactionCache = [];
  let balanceVisible = true;
  let currentBalance = "—";
  let coinPacks = [];

  function toast(text) {
    const el = $("toast");
    if (!el) return;
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 3400);
  }

  function setMessage(id, text, error = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("error", error);
  }

  async function requireUser() {
    const {data:{session}, error} = await supabase.auth.getSession();
    if (error) throw error;
    if (!session) {
      location.replace("index.html");
      return null;
    }
    return session.user;
  }

  async function loadWallet() {
    const user = await requireUser();
    if (!user) return;
    const [balanceRes, unlockRes, txRes, toolsRes] = await Promise.all([
      supabase.rpc("wallet_get_my_balance"),
      supabase.rpc("wallet_list_my_active_unlocks"),
      supabase.rpc("wallet_list_my_transactions", {p_limit:30}),
      supabase.from("tools").select("id,name,description,coin_price,duration_days").eq("is_active",true).order("sort_order")
    ]);
    for (const result of [balanceRes, unlockRes, txRes, toolsRes]) if (result.error) throw result.error;

    const balance = balanceRes.data || {};
    currentBalance = coins(balance.balance_available ?? balance.balance ?? 0);
    $("coinBalance").textContent = balanceVisible ? currentBalance : "••••••";
    $("totalReceived").textContent = coins(balance.total_received ?? 0);
    $("totalSpent").textContent = coins(balance.total_spent ?? 0);

    const unlocks = unlockRes.data || [];
    $("unlockMetric").textContent = coins(unlocks.length);
    renderUnlocks(unlocks);
    renderTools(toolsRes.data || [], unlocks);
    transactionCache = txRes.data || [];
    renderTransactions(transactionCache);
  }

  function renderUnlocks(items) {
    $("unlockCount").textContent = `${items.length} active`;
    $("activeUnlocks").innerHTML = items.length ? items.map(item => `
      <article class="unlock-row">
        <div><b>${escapeHtml(item.tool_name)}</b><small>Unlocked ${date(item.starts_at)} · ${coins(item.coin_price)} coins paid</small></div>
        <div class="expiry">Expires ${date(item.expires_at)}<small>${coins(item.days_left)} day(s) remaining</small></div>
      </article>`).join("") :
      `<div class="empty-state">No active tool unlocks yet. Explore the marketplace below when you're ready.</div>`;
  }

  function renderTools(tools, unlocks) {
    const active = new Map(unlocks.map(item => [item.tool_id, item]));
    $("toolGrid").innerHTML = tools.length ? tools.map(tool => {
      const access = active.get(tool.id);
      return `<article class="tool-card ${access ? "unlocked" : ""}">
        <div class="tool-card-top"><span class="tool-symbol">⌘</span><span class="tool-status">${access ? "ACCESS ACTIVE" : "AVAILABLE TO UNLOCK"}</span></div>
        <h3>${escapeHtml(tool.name)}</h3><p>${escapeHtml(tool.description || "Developer tool access.")}</p>
        <div class="tool-card-bottom"><span class="tool-price">${coins(tool.coin_price)} coins / ${coins(tool.duration_days)} days</span>
        <button class="tool-action" data-unlock="${escapeHtml(tool.id)}">${access ? "Extend access" : "Unlock tool"}</button></div>
      </article>`;
    }).join("") : `<div class="empty-state">No tools are currently listed. Please check back later.</div>`;
  }

  function renderTransactions(items) {
    $("transactionRows").innerHTML = items.length ? items.map(item => `
      <tr><td>${escapeHtml(item.description || item.transaction_type || "Wallet activity")}</td>
      <td>${date(item.created_at)}</td>
      <td class="${Number(item.amount) >= 0 ? "positive" : "negative"}">${Number(item.amount) > 0 ? "+" : ""}${coins(item.amount)}</td>
      <td>${coins(item.balance_after)}</td></tr>`).join("") :
      `<tr><td colspan="4" class="empty-cell">No coin transactions yet.</td></tr>`;
  }

  async function unlockTool(toolId, button) {
    button.disabled = true;
    button.textContent = "Checking…";
    try {
      const {data, error} = await supabase.rpc("wallet_unlock_tool", {p_tool_id:toolId});
      if (error) throw error;
      if (data?.insufficient_coins) {
        toast(`You need ${coins(data.required)} coins. Your balance is ${coins(data.balance)}.`);
        location.href = "buy.html";
        return;
      }
      if (!data?.success) throw new Error(data?.message || "The tool could not be unlocked.");
      toast(data.already_unlocked ? "This tool is already active." : "Tool unlocked successfully.");
      await loadWallet();
    } catch (error) {
      toast(fail(error));
      button.disabled = false;
      button.textContent = "Unlock tool";
    }
  }

  async function redeemPin(event) {
    event.preventDefault();
    const pin = $("pinInput").value.trim();
    if (!pin) return;
    const button = $("redeemBtn");
    button.disabled = true;
    button.textContent = "Verifying…";
    setMessage("redeemMessage", "");
    try {
      const {data, error} = await supabase.rpc("wallet_redeem_pin", {p_pin:pin});
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "This PIN could not be redeemed.");
      $("redeemForm").reset();
      setMessage("redeemMessage", `PIN redeemed. ${coins(data.coins_added ?? data.coins)} coins have been credited.`);
      await loadWallet();
    } catch (error) {
      setMessage("redeemMessage", fail(error), true);
    } finally {
      button.disabled = false;
      button.textContent = "Redeem PIN";
    }
  }

  async function loadBuyPage() {
    const user = await requireUser();
    if (!user) return;
    $("mpesaDetails").textContent = PAYMENT_DETAILS.mpesa;
    $("airtelDetails").textContent = PAYMENT_DETAILS.airtel;
    $("binanceDetails").textContent = PAYMENT_DETAILS.binance;

    const {data, error} = await supabase.rpc("wallet_list_coin_products");
    if (error) throw error;
    coinPacks = data || [];
    if (!coinPacks.length) {
      $("packGrid").innerHTML = `<div class="empty-state">Coin packs are unavailable right now. Please contact the administrator.</div>`;
      return;
    }

    $("selectedPack").innerHTML = `<option value="">Choose a pack</option>` + coinPacks.map(pack =>
      `<option value="${escapeHtml(pack.id)}">${escapeHtml(pack.name)} — ${coins(pack.coins_amount)} coins (${money(pack.price_amount,pack.currency)})</option>`
    ).join("");

    $("packGrid").innerHTML = coinPacks.map((pack, index) => `
      <button type="button" class="pack-card ${index === 1 ? "selected" : ""}" data-pack="${escapeHtml(pack.id)}">
        <span class="eyebrow">${index === 0 ? "STARTER" : index === 1 ? "POPULAR CHOICE" : "EXTENDED BALANCE"}</span>
        <div class="pack-coins">${coins(pack.coins_amount)}</div><div class="pack-unit">COINS</div>
        <div class="pack-price">${money(pack.price_amount,pack.currency)}</div>
        <p>${escapeHtml(pack.description || pack.name)}</p>
      </button>`).join("");

    if (coinPacks[1]) choosePack(coinPacks[1].id);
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
    $("copyPaymentDetail").addEventListener("click", copyPaymentDetail);
    updatePaymentDetail();
  }

  function choosePack(id) {
    $("selectedPack").value = id || "";
    document.querySelectorAll(".pack-card").forEach(card => card.classList.toggle("selected", card.dataset.pack === id));
    const pack = coinPacks.find(item => item.id === id);
    $("checkoutPackName").textContent = pack ? pack.name : "Select a coin pack";
    $("checkoutPackDescription").textContent = pack ? (pack.description || "Coin balance for developer tools.") : "Your selected pack details will appear here.";
    $("checkoutTotal").textContent = pack ? money(pack.price_amount, pack.currency) : "—";
    $("checkoutCoinTotal").textContent = pack ? `${coins(pack.coins_amount)} coins` : "No pack selected";
  }

  function updatePaymentDetail() {
    const method = document.querySelector(".method-card.selected")?.dataset.method;
    const labels = {mpesa:"M-Pesa receiving number",airtel:"Airtel Money receiving number",binance:"Binance Pay ID"};
    const detail = method ? PAYMENT_DETAILS[method] : "";
    $("selectedPaymentDetail").textContent = detail || "Choose a payment method";
    $("paymentDetailCaption").textContent = labels[method] || "Payment receiving details";
  }

  async function copyPaymentDetail() {
    const value = $("selectedPaymentDetail").textContent;
    if (!value || value.startsWith("Choose")) return toast("Select a payment method first.");
    try {
      await navigator.clipboard.writeText(value);
      toast("Payment details copied.");
    } catch {
      toast("Copy is unavailable in this browser. Please copy the details manually.");
    }
  }

  async function submitPurchase(event) {
    event.preventDefault();
    const button = $("submitPaymentBtn");
    button.disabled = true;
    button.textContent = "Uploading evidence…";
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
      const allowed = ["image/jpeg","image/png","image/webp","application/pdf"];
      if (!allowed.includes(file.type)) throw new Error("Upload a JPG, PNG, WebP or PDF file.");

      const method = document.querySelector(".method-card.selected")?.dataset.method;
      if (!method) throw new Error("Choose a payment method.");
      const reference = $("transactionId").value.trim();
      if (reference.length < 3) throw new Error("Enter a valid transaction reference.");
      const deliveryContact = $("deliveryContact").value.trim();
      if (deliveryContact.length < 4) throw new Error("Enter a valid PIN delivery contact.");

      const extension = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
      uploadedPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const upload = await supabase.storage.from("payment-evidence").upload(uploadedPath, file, {contentType:file.type, upsert:false});
      if (upload.error) throw upload.error;

      button.textContent = "Submitting order…";
      const {data, error} = await supabase.rpc("wallet_create_coin_purchase_order_v4", {
        p_product_id:productId,
        p_payment_method:method,
        p_payment_reference:reference,
        p_proof_path:uploadedPath,
        p_paid_from_number:$("paidFromNumber").value.trim(),
        p_pin_delivery:$("pinDelivery").value,
        p_delivery_contact:deliveryContact
      });
      if (error) throw error;
      setMessage("purchaseMessage", `Payment submitted successfully. Order reference: ${data.order_id}. Your status is pending review.`);
      $("purchaseForm").reset();
      document.querySelectorAll(".method-card").forEach(card => card.classList.toggle("selected", card.dataset.method === "mpesa"));
      updatePaymentDetail();
      toast("Evidence submitted. Await administrator review.");
    } catch (error) {
      setMessage("purchaseMessage", fail(error), true);
    } finally {
      button.disabled = false;
      button.textContent = "Submit payment for review";
    }
  }

  function exportTransactions() {
    const rows = [["Activity","Date","Coin amount","Balance after"], ...transactionCache.map(item => [
      item.description || item.transaction_type || "Wallet activity",
      item.created_at || "",
      item.amount ?? "",
      item.balance_after ?? ""
    ])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g,'""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], {type:"text/csv;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "dev-toolbox-wallet-history.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    $("year").textContent = new Date().getFullYear();
    try {
      if (document.body.dataset.page === "buy") {
        await loadBuyPage();
        $("purchaseForm").addEventListener("submit", submitPurchase);
      } else {
        await loadWallet();
        $("redeemForm").addEventListener("submit", redeemPin);
        $("refreshBtn").addEventListener("click", () => loadWallet().catch(error => toast(fail(error))));
        $("toolGrid").addEventListener("click", event => {
          const button = event.target.closest("[data-unlock]");
          if (button) unlockTool(button.dataset.unlock, button);
        });
        $("balanceToggle").addEventListener("click", () => {
          balanceVisible = !balanceVisible;
          $("coinBalance").textContent = balanceVisible ? currentBalance : "••••••";
          $("balanceToggle").textContent = balanceVisible ? "Hide" : "Show";
        });
        $("transactionSearch").addEventListener("input", event => {
          const query = event.target.value.toLowerCase().trim();
          renderTransactions(transactionCache.filter(item =>
            [item.description,item.transaction_type,item.created_at].join(" ").toLowerCase().includes(query)
          ));
        });
        $("exportTransactions").addEventListener("click", exportTransactions);
      }
    } catch (error) {
      toast(fail(error));
      console.error("DEV TOOLBOX wallet error:", error);
    }
  });
})();