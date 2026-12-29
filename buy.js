(() => {
  "use strict";

  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const PAYMENT_DETAILS = {
    mpesa: "254714 543 685",
    airtel: "254781 103 969",
    binance: "1194887816"
  };
  const $ = id => document.getElementById(id);
  const num = value => Number(value ?? 0);
  const fmt = value => num(value).toLocaleString();
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money = (value, currency) => {
    try { return new Intl.NumberFormat(undefined,{style:"currency",currency:currency || "USD",maximumFractionDigits:2}).format(num(value)); }
    catch { return `${currency || ""} ${num(value).toFixed(2)}`; }
  };

  let db, user, packs = [], selectedPackId = "", selectedMethod = "mpesa";
  let balanceBusy = false, balanceTimer = null, toastTimer = null, purchaseBusy = false;

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function message(id, text, error = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("error", !!error);
  }

  function setBalance(value) {
    $("buyCoinBalance").textContent = fmt(value);
    $("balanceSyncDot").style.background = "#7ce6b4";
    $("balanceSyncDot").title = "Balance synced automatically";
  }

  async function requireSession() {
    const {data,error} = await db.auth.getSession();
    if (error) throw error;
    if (!data.session?.user) {
      location.replace("index.html");
      return null;
    }
    user = data.session.user;
    return user;
  }

  async function refreshBalance({quiet=true}={}) {
    if (balanceBusy || !db) return;
    balanceBusy = true;
    try {
      const {data,error} = await db.rpc("wallet_get_my_balance");
      if (error) throw error;
      const row = Array.isArray(data) ? (data[0] || {}) : (data || {});
      setBalance(row.balance_available ?? row.balance ?? 0);
    } catch (error) {
      console.warn("Coin balance sync failed:", error);
      $("balanceSyncDot").style.background = "#e9a45d";
      $("balanceSyncDot").title = "Balance sync temporarily unavailable";
      if (!quiet) toast(error.message || "Could not refresh your coin balance.");
    } finally {
      balanceBusy = false;
    }
  }

  function selectedPack() {
    return packs.find(pack => String(pack.id) === String(selectedPackId));
  }

  function renderPacks() {
    const host = $("packGrid");
    if (!packs.length) {
      host.innerHTML = '<div class="skeleton">Coin packs are currently unavailable. Please try again later.</div>';
      return;
    }
    host.innerHTML = packs.map((pack,index) => {
      const id = safe(pack.id);
      const tag = index === 0 ? "STARTER PACK" : index === 1 ? "POPULAR CHOICE" : "MORE TO BUILD";
      return `<button type="button" class="pack-card ${String(pack.id)===String(selectedPackId)?"selected":""}" data-pack="${id}" aria-pressed="${String(pack.id)===String(selectedPackId)}">
        <span class="pack-tag">${tag}</span><span class="pack-check">✓</span>
        <strong class="pack-coins">${fmt(pack.coins_amount)}</strong><span class="pack-unit">COINS</span>
        <div class="pack-price">${money(pack.price_amount,pack.currency)}</div>
        <p>${safe(pack.description || pack.name || "DevToolbox coin balance")}</p>
      </button>`;
    }).join("");
    $("selectedPack").innerHTML = '<option value="">Choose a pack</option>' + packs.map(pack =>
      `<option value="${safe(pack.id)}">${safe(pack.name)} — ${fmt(pack.coins_amount)} coins</option>`
    ).join("");
    if (selectedPackId) $("selectedPack").value = selectedPackId;
    updateSelectionSummary();
  }

  function choosePack(id) {
    if (!packs.some(pack => String(pack.id) === String(id))) return;
    selectedPackId = String(id);
    $("selectedPack").value = selectedPackId;
    renderPacks();
  }

  function updateSelectionSummary() {
    const pack = selectedPack();
    $("checkoutPackName").textContent = pack ? (pack.name || "Selected coin pack") : "Choose a package";
    $("checkoutTotal").textContent = pack ? money(pack.price_amount,pack.currency) : "—";
  }

  function selectMethod(method) {
    if (!PAYMENT_DETAILS[method]) return;
    selectedMethod = method;
    document.querySelectorAll(".method-card").forEach(card => {
      const active = card.dataset.method === method;
      card.classList.toggle("selected",active);
      card.setAttribute("aria-pressed",String(active));
    });
    const labels = {
      mpesa:["M-PESA RECEIVING NUMBER","Send the exact package amount to this number."],
      airtel:["AIRTEL MONEY RECEIVING NUMBER","Send the exact package amount to this number."],
      binance:["BINANCE PAY ID","Use this Binance Pay ID and confirm the recipient before sending."]
    };
    $("destinationLabel").textContent = labels[method][0];
    $("selectedPaymentDetail").textContent = PAYMENT_DETAILS[method];
    $("paymentDetailCaption").textContent = labels[method][1];
    $("paidFromNumber").required = method !== "binance";
    $("paidFromNumber").placeholder = method === "binance" ? "Optional for Binance" : "+254…";
  }

  async function copyPaymentDetail() {
    const value = PAYMENT_DETAILS[selectedMethod];
    try {
      await navigator.clipboard.writeText(value);
      toast("Payment details copied.");
    } catch {
      toast("Copy is unavailable. Please copy the number manually.");
    }
  }

  function initializeFileInput() {
    $("paymentScreenshot").addEventListener("change", event => {
      const file = event.target.files?.[0];
      const preview = $("filePreview");
      preview.hidden = true;
      preview.textContent = "";
      if (!file) return;
      const allowed = ["image/jpeg","image/png","image/webp","application/pdf"];
      if (!allowed.includes(file.type)) {
        event.target.value = "";
        message("purchaseMessage","Upload a JPG, PNG, WebP or PDF receipt.",true);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        event.target.value = "";
        message("purchaseMessage","Your receipt must be 5 MB or smaller.",true);
        return;
      }
      message("purchaseMessage","");
      preview.textContent = `${file.name} · ${(file.size/1024/1024).toFixed(2)} MB`;
      preview.hidden = false;
    });
  }

  async function submitPurchase(event) {
    event.preventDefault();
    if (purchaseBusy) return;
    purchaseBusy = true;
    const button = $("submitPaymentBtn");
    button.disabled = true;
    button.textContent = "Submitting payment…";
    message("purchaseMessage","");
    let uploadedPath = "";
    try {
      const activeUser = await requireSession();
      if (!activeUser) return;
      const pack = selectedPack();
      if (!pack) throw new Error("Choose a coin pack first.");
      const reference = $("transactionId").value.trim();
      const paidFrom = $("paidFromNumber").value.trim();
      const delivery = $("pinDelivery").value;
      const deliveryContact = $("deliveryContact").value.trim();
      const file = $("paymentScreenshot").files?.[0];
      if (reference.length < 3) throw new Error("Enter a valid payment transaction reference.");
      if (selectedMethod !== "binance" && paidFrom.length < 7) throw new Error("Enter the phone number used to make the payment.");
      if (!deliveryContact || deliveryContact.length < 4) throw new Error("Enter a valid PIN delivery contact.");
      if (!file) throw new Error("Upload your payment receipt.");
      if (file.size > 5*1024*1024) throw new Error("Your receipt must be 5 MB or smaller.");
      if (!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type)) throw new Error("Upload a JPG, PNG, WebP or PDF receipt.");
      if (!$("paymentConfirm").checked) throw new Error("Confirm that the payment has been completed.");

      const extension = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g,"");
      uploadedPath = `${activeUser.id}/${crypto.randomUUID()}.${extension}`;
      const upload = await db.storage.from("payment-evidence").upload(uploadedPath,file,{contentType:file.type,upsert:false});
      if (upload.error) throw upload.error;

      button.textContent = "Sending for review…";
      const {data,error} = await db.rpc("wallet_create_coin_purchase_order_v4",{
        p_product_id:pack.id,
        p_payment_method:selectedMethod,
        p_payment_reference:reference,
        p_proof_path:uploadedPath,
        p_paid_from_number:paidFrom || null,
        p_pin_delivery:delivery,
        p_delivery_contact:deliveryContact
      });
      if (error) throw error;
      if (!data?.order_id) throw new Error("The order was submitted, but no reference was returned. Please contact support before submitting again.");

      message("purchaseMessage",`Payment submitted. Order reference: ${data.order_id}. Your payment is awaiting administrator review.`);
      $("purchaseForm").reset();
      $("filePreview").hidden = true;
      $("filePreview").textContent = "";
      $("paymentConfirm").checked = false;
      $("paidFromNumber").required = true;
      selectMethod("mpesa");
      toast("Payment evidence submitted for review.");
      await refreshBalance({quiet:true});
    } catch (error) {
      console.error("Coin purchase submission failed:",error);
      message("purchaseMessage",error.message || "Payment submission failed. Please try again.",true);
      if (uploadedPath) {
        try { await db.storage.from("payment-evidence").remove([uploadedPath]); } catch (_) {}
      }
    } finally {
      purchaseBusy = false;
      button.disabled = false;
      button.innerHTML = 'Submit for administrator review <span>→</span>';
    }
  }

  async function redeemPin(event) {
    event.preventDefault();
    const pin = $("pinInput").value.trim();
    if (!pin) return;
    const button = $("redeemBtn");
    button.disabled = true;
    button.textContent = "Verifying…";
    message("redeemMessage","");
    try {
      const {data,error} = await db.rpc("wallet_redeem_pin",{p_pin:pin});
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "This PIN could not be redeemed.");
      $("redeemForm").reset();
      message("redeemMessage",`PIN redeemed successfully. ${fmt(data.coins_added ?? data.coins)} coins have been credited.`);
      toast("Your wallet has been credited.");
      await refreshBalance({quiet:false});
    } catch (error) {
      message("redeemMessage",error.message || "PIN redemption failed.",true);
    } finally {
      button.disabled = false;
      button.textContent = "Redeem PIN";
    }
  }

  async function loadProducts() {
    const {data,error} = await db.rpc("wallet_list_coin_products");
    if (error) throw error;
    packs = Array.isArray(data) ? data : [];
    if (!packs.length) {
      renderPacks();
      return;
    }
    const preferred = packs[1] || packs[0];
    selectedPackId = String(preferred.id);
    renderPacks();
  }

  function installAutomaticSync() {
    if (balanceTimer) clearInterval(balanceTimer);
    // Time-based and visibility/online based only. Scrolling never triggers a request.
    balanceTimer = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) refreshBalance({quiet:true});
    },45000);
    document.addEventListener("visibilitychange",() => {
      if (document.visibilityState === "visible" && navigator.onLine) refreshBalance({quiet:true});
    });
    window.addEventListener("online",() => refreshBalance({quiet:true}));
    window.addEventListener("pagehide",() => {
      if (balanceTimer) clearInterval(balanceTimer);
    });
  }

  async function initialize() {
    $("year").textContent = new Date().getFullYear();
    if (!window.supabase?.createClient) throw new Error("Secure connection could not start. Please check your connection and reload the page.");
    db = window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{
      auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
    });
    const activeUser = await requireSession();
    if (!activeUser) return;
    await Promise.all([loadProducts(),refreshBalance({quiet:true})]);
    document.querySelectorAll(".method-card").forEach(button => button.addEventListener("click",() => selectMethod(button.dataset.method)));
    $("copyPaymentDetail").addEventListener("click",copyPaymentDetail);
    $("packGrid").addEventListener("click",event => {
      const card = event.target.closest("[data-pack]");
      if (card) choosePack(card.dataset.pack);
    });
    $("selectedPack").addEventListener("change",() => choosePack($("selectedPack").value));
    $("purchaseForm").addEventListener("submit",submitPurchase);
    $("redeemForm").addEventListener("submit",redeemPin);
    initializeFileInput();
    selectMethod("mpesa");
    installAutomaticSync();
    db.auth.onAuthStateChange((event,session) => {
      if (event === "SIGNED_OUT" || !session) location.replace("index.html");
    });
  }

  document.addEventListener("DOMContentLoaded",() => {
    initialize().catch(error => {
      console.error("Buy Coins initialisation failed:",error);
      message("purchaseMessage",error.message || "The buying dashboard could not load. Please try again.",true);
      $("packGrid").innerHTML = '<div class="skeleton">We could not load coin packages. Check your connection and try again.</div>';
    });
  });
})();