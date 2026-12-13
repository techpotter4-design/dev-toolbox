(() => {
  "use strict";

  // Replace only these three receiving details with your verified payment account details.
  const PAYMENT_DETAILS = {
    mpesa: "REPLACE_WITH_YOUR_SAFARICOM_MPESA_NUMBER",
    airtel: "REPLACE_WITH_YOUR_AIRTEL_MONEY_NUMBER",
    binance: "REPLACE_WITH_YOUR_BINANCE_PAY_ID"
  };

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const $ = (id) => document.getElementById(id);
  const money = (value, currency = "USD") => new Intl.NumberFormat(undefined, {style:"currency",currency}).format(Number(value || 0));
  const coins = (value) => Number(value || 0).toLocaleString();
  const date = (value) => new Date(value).toLocaleString([], {dateStyle:"medium",timeStyle:"short"});
  const toast = (message) => {
    const el = $("toast"); if (!el) return;
    el.textContent = message; el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
  };
  const message = (id, text, error = false) => {
    const el = $(id); if (!el) return;
    el.textContent = text; el.classList.toggle("error", error);
  };
  const fail = (error) => error?.message || "Something went wrong. Please try again.";

  async function requireUser() {
    const {data:{session},error} = await supabase.auth.getSession();
    if (error) throw error;
    if (!session) { location.replace("index.html"); return null; }
    return session.user;
  }

  async function loadWallet() {
    const user = await requireUser(); if (!user) return;
    const [balanceRes, unlockRes, txRes, toolsRes] = await Promise.all([
      supabase.rpc("wallet_get_my_balance"),
      supabase.rpc("wallet_list_my_active_unlocks"),
      supabase.rpc("wallet_list_my_transactions", {p_limit:30}),
      supabase.from("tools").select("id,name,description,coin_price,duration_days").eq("is_active",true).order("sort_order")
    ]);
    if (balanceRes.error) throw balanceRes.error;
    if (unlockRes.error) throw unlockRes.error;
    if (txRes.error) throw txRes.error;
    if (toolsRes.error) throw toolsRes.error;
    const balance = balanceRes.data || {};
    $("coinBalance").textContent = coins(balance.balance_available ?? balance.balance ?? 0);
    $("totalReceived").textContent = coins(balance.total_received ?? 0);
    $("totalSpent").textContent = coins(balance.total_spent ?? 0);
    renderUnlocks(unlockRes.data || []);
    renderTools(toolsRes.data || [], unlockRes.data || []);
    renderTransactions(txRes.data || []);
  }

  function renderUnlocks(items) {
    $("unlockCount").textContent = `${items.length} active`;
    $("activeUnlocks").innerHTML = items.length ? items.map(x => `
      <article class="unlock-row"><div><b>${escapeHtml(x.tool_name)}</b><small>Unlocked ${date(x.starts_at)} · ${coins(x.coin_price)} coins paid</small></div>
      <div class="expiry">Expires ${date(x.expires_at)}<small>${coins(x.days_left)} day(s) remaining</small></div></article>`).join("") :
      `<div class="empty-state">You have no active tool unlocks. Browse the tool catalogue below to get started.</div>`;
  }

  function renderTools(tools, unlocks) {
    const active = new Map(unlocks.map(x => [x.tool_id,x]));
    $("toolGrid").innerHTML = tools.length ? tools.map(t => {
      const access = active.get(t.id);
      return `<article class="tool-card ${access ? "unlocked" : ""}">
        <div class="tool-card-top"><span class="tool-symbol">⌘</span><span class="tool-status">${access ? "ACCESS ACTIVE" : "LOCKED"}</span></div>
        <h3>${escapeHtml(t.name)}</h3><p>${escapeHtml(t.description || "Developer tool access.")}</p>
        <div class="tool-card-bottom"><span class="tool-price">${coins(t.coin_price)} coins / ${t.duration_days} days</span>
        <button class="tool-action" data-unlock="${t.id}">${access ? "Extend access" : "Unlock tool"}</button></div>
      </article>`;
    }).join("") : `<div class="empty-state">No tools have been published yet. Tool access and weekly prices are managed by the administrator.</div>`;
  }

  function renderTransactions(items) {
    $("transactionRows").innerHTML = items.length ? items.map(x => `<tr>
      <td>${escapeHtml(x.description || x.transaction_type || "Wallet activity")}</td><td>${date(x.created_at)}</td>
      <td class="${Number(x.amount)>=0?"positive":"negative"}">${Number(x.amount)>0?"+":""}${coins(x.amount)}</td><td>${coins(x.balance_after)}</td>
    </tr>`).join("") : `<tr><td colspan="4" class="empty-cell">No coin transactions yet.</td></tr>`;
  }

  async function unlockTool(toolId, button) {
    button.disabled = true; button.textContent = "Checking…";
    try {
      const {data,error} = await supabase.rpc("wallet_unlock_tool", {p_tool_id:toolId});
      if (error) throw error;
      if (data?.insufficient_coins) {
        toast(`You need ${coins(data.required)} coins. Your balance is ${coins(data.balance)}.`);
        location.href = "buy.html";
        return;
      }
      if (!data?.success) throw new Error(data?.message || "The tool could not be unlocked.");
      toast(data.already_unlocked ? "This tool is already active." : "Tool unlocked successfully.");
      await loadWallet();
    } catch (e) { toast(fail(e)); button.disabled = false; button.textContent = "Unlock tool"; }
  }

  async function redeemPin(event) {
    event.preventDefault();
    const pin = $("pinInput").value.trim();
    if (!pin) return;
    const btn = $("redeemBtn"); btn.disabled = true; btn.textContent = "Verifying…";
    message("redeemMessage","");
    try {
      const {data,error} = await supabase.rpc("wallet_redeem_pin",{p_pin:pin});
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "This PIN could not be redeemed.");
      $("redeemForm").reset(); message("redeemMessage",`PIN redeemed. ${coins(data.coins_added || data.coins)} coins have been credited.`);
      await loadWallet();
    } catch(e) { message("redeemMessage",fail(e),true); }
    finally { btn.disabled=false; btn.textContent="Redeem PIN"; }
  }

  async function loadBuyPage() {
    await requireUser();
    $("mpesaDetails").textContent = PAYMENT_DETAILS.mpesa;
    $("airtelDetails").textContent = PAYMENT_DETAILS.airtel;
    $("binanceDetails").textContent = PAYMENT_DETAILS.binance;
    const {data,error} = await supabase.rpc("wallet_list_coin_products");
    if (error) throw error;
    const packs = data || [];
    const packGrid = $("packGrid"), select = $("selectedPack");
    if (!packs.length) {
      packGrid.innerHTML = `<div class="empty-state">Coin packs are not available right now. Please contact the administrator.</div>`;
      return;
    }
    select.innerHTML = `<option value="">Choose a pack</option>` + packs.map(p => `<option value="${p.id}">${escapeHtml(p.name)} — ${coins(p.coins_amount)} coins (${money(p.price_amount,p.currency)})</option>`).join("");
    packGrid.innerHTML = packs.map((p,i) => `<button type="button" class="pack-card ${i===1?"selected":""}" data-pack="${p.id}">
      <span class="eyebrow">${i===0?"STARTER":i===1?"POPULAR":"LARGER BALANCE"}</span><div class="pack-coins">${coins(p.coins_amount)}</div><div class="pack-unit">COINS</div>
      <div class="pack-price">${money(p.price_amount,p.currency)}</div><p>${escapeHtml(p.description || p.name)}</p></button>`).join("");
    if (packs[1]) select.value = packs[1].id;
    $("packGrid").querySelectorAll("[data-pack]").forEach(b => b.addEventListener("click",() => choosePack(b.dataset.pack)));
    document.querySelectorAll(".method-card").forEach(b => b.addEventListener("click",() => {
      document.querySelectorAll(".method-card").forEach(x=>x.classList.remove("selected")); b.classList.add("selected");
    }));
  }

  function choosePack(id) {
    $("selectedPack").value=id;
    document.querySelectorAll(".pack-card").forEach(x=>x.classList.toggle("selected",x.dataset.pack===id));
  }

  async function submitPurchase(event) {
    event.preventDefault();
    const btn=$("submitPaymentBtn"); btn.disabled=true; btn.textContent="Uploading proof…";
    message("purchaseMessage","");
    try {
      const user=await requireUser(); if(!user) return;
      const file=$("paymentScreenshot").files[0];
      if(!file) throw new Error("Please attach your payment screenshot.");
      if(file.size>5*1024*1024) throw new Error("The screenshot must be 5 MB or smaller.");
      const allowed=["image/jpeg","image/png","image/webp","application/pdf"];
      if(!allowed.includes(file.type)) throw new Error("Upload a JPG, PNG, WebP or PDF file.");
      const method=document.querySelector(".method-card.selected")?.dataset.method;
      if(!method) throw new Error("Choose a payment method.");
      const ext=(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"");
      const path=`${user.id}/${crypto.randomUUID()}.${ext}`;
      const upload=await supabase.storage.from("payment-evidence").upload(path,file,{contentType:file.type,upsert:false});
      if(upload.error) throw upload.error;
      btn.textContent="Submitting for review…";
      const {data,error}=await supabase.rpc("wallet_create_coin_purchase_order_v4",{
        p_product_id:$("selectedPack").value,
        p_payment_method:method,
        p_payment_reference:$("transactionId").value.trim(),
        p_proof_path:path,
        p_paid_from_number:$("paidFromNumber").value.trim(),
        p_pin_delivery:$("pinDelivery").value,
        p_delivery_contact:$("deliveryContact").value.trim()
      });
      if(error) throw error;
      message("purchaseMessage",`Payment submitted. Reference: ${data.order_id}. Status: pending review.`);
      $("purchaseForm").reset(); toast("Payment evidence submitted for admin review.");
    } catch(e) { message("purchaseMessage",fail(e),true); }
    finally { btn.disabled=false; btn.textContent="Submit payment for review"; }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }

  document.addEventListener("DOMContentLoaded", async () => {
    if ($("year")) $("year").textContent=new Date().getFullYear();
    try {
      if (document.body.dataset.page==="buy") {
        await loadBuyPage();
        $("purchaseForm").addEventListener("submit",submitPurchase);
      } else {
        await loadWallet();
        $("redeemForm").addEventListener("submit",redeemPin);
        $("refreshBtn").addEventListener("click",()=>loadWallet().catch(e=>toast(fail(e))));
        $("toolGrid").addEventListener("click",e=>{
          const button=e.target.closest("[data-unlock]");
          if(button) unlockTool(button.dataset.unlock,button);
        });
      }
    } catch(e) { toast(fail(e)); }
  });
})();