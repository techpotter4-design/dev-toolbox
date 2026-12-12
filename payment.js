(() => {
"use strict";
const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $ = s => document.querySelector(s);
const productCatalog = {
  coins_300: { name: "300 Coin Starter Pack", coins: 300, price: 3, validity: "60 days", type: "coin_pack" },
  coins_700: { name: "700 Coin Builder Pack", coins: 700, price: 6, validity: "60 days", type: "coin_pack" },
  coins_1500: { name: "1,500 Coin Pro Pack", coins: 1500, price: 12, validity: "60 days", type: "coin_pack" },
  premium_90d: { name: "Premium · 90 Days", coins: 0, price: 20, validity: "90 days", type: "premium_unlock" }
};
const paymentMethods = {
  binance_pay: {
    name: "Binance Pay", title: "BINANCE PAY ID", value: "1194887816",
    help: "Send the exact USDT amount shown for your selected package. Confirm the network and recipient details in Binance before authorizing the transfer."
  },
  airtel_money: {
    name: "Airtel Money", title: "AIRTEL MONEY NUMBER", value: "+254 781 103 969",
    help: "Send the KES equivalent after checking the current USDT-to-KES exchange rate and any applicable transfer charges. Confirm the recipient name shown by Airtel before sending."
  },
  safaricom_mpesa: {
    name: "Safaricom M-Pesa", title: "M-PESA NUMBER", value: "+254 714 543 685",
    help: "Send the KES equivalent after checking the current USDT-to-KES exchange rate and any applicable charges. Verify the recipient details shown by M-Pesa before confirming."
  }
};
let selectedProduct = null;
let selectedMethod = "binance_pay";
let supabaseClient;
let toastTimer;

function icons() { window.lucide?.createIcons({ attrs: { "stroke-width": 1.8 } }); }
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}
function getClient() {
  if (!window.supabase?.createClient) throw new Error("Supabase client library did not load.");
  return supabaseClient ||= window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}
function setSelectedProduct(code) {
  selectedProduct = productCatalog[code] ? code : null;
  document.querySelectorAll(".plan-card").forEach(card => {
    const active = card.dataset.product === selectedProduct;
    card.classList.toggle("selected", active);
    card.setAttribute("aria-pressed", String(active));
  });
  renderOrder();
  renderSelectedSummary();
}
function setSelectedMethod(method) {
  if (!paymentMethods[method]) return;
  selectedMethod = method;
  document.querySelectorAll(".method-card").forEach(card => {
    const active = card.dataset.method === method;
    card.classList.toggle("selected", active);
    card.setAttribute("aria-pressed", String(active));
    const icon = card.querySelector("svg");
    if (icon) icon.setAttribute("data-lucide", active ? "check-circle-2" : "circle");
  });
  const details = paymentMethods[method];
  $("#receiverTitle").textContent = details.title;
  $("#receiverValue").textContent = details.value;
  $("#receiverHelp").textContent = details.help;
  $("#orderMethod").textContent = details.name;
  $("#amountCurrency").value = method === "binance_pay" ? "USDT" : "KES";
  icons();
}
function renderOrder() {
  const empty = $("#orderEmpty"), filled = $("#orderFilled");
  if (!selectedProduct) {
    empty.hidden = false; filled.hidden = true; return;
  }
  const product = productCatalog[selectedProduct];
  empty.hidden = true; filled.hidden = false;
  $("#orderProduct").textContent = product.name;
  $("#orderPrice").textContent = `$${product.price.toFixed(2)} USDT`;
  $("#orderValidity").textContent = product.validity;
  $("#orderMethod").textContent = paymentMethods[selectedMethod].name;
  $("#orderTotal").textContent = `$${product.price.toFixed(2)}`;
}
function renderSelectedSummary() {
  const summary = $("#selectedSummary");
  if (!selectedProduct) {
    summary.innerHTML = '<i data-lucide="package"></i><span>Select a package above to populate your order summary.</span>';
  } else {
    const p = productCatalog[selectedProduct];
    summary.innerHTML = `<i data-lucide="package"></i><span><b>${p.name}</b> · $${p.price.toFixed(2)} USDT · ${p.validity}</span>`;
  }
  icons();
}
async function loadUser() {
  const client = getClient();
  const { data: { session }, error } = await client.auth.getSession();
  if (error) throw error;
  if (!session) { location.replace("index.html"); return; }
  const { data, error: userError } = await client.auth.getUser();
  if (userError || !data?.user) {
    await client.auth.signOut();
    location.replace("index.html");
    return;
  }
  const user = data.user;
  const { data: profile, error: profileError } = await client.from("profiles")
    .select("username,display_name").eq("id", user.id).maybeSingle();
  if (profileError) console.warn("Profile lookup:", profileError.message);
  const name = profile?.display_name || profile?.username ||
    user.user_metadata?.username || user.email?.split("@")[0] || "Developer";
  $("#topUsername").textContent = name;
  const parts = name.trim().split(/\s+/);
  $("#avatarInitials").textContent = (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0,2)).toUpperCase();
}
function setupMenu() {
  $("#menuToggle").onclick = () => document.body.classList.add("nav-open");
  $("#dockMenu").onclick = () => document.body.classList.add("nav-open");
  $("#scrim").onclick = () => document.body.classList.remove("nav-open");
  document.querySelectorAll(".side-link").forEach(link => link.addEventListener("click", () => document.body.classList.remove("nav-open")));
}
function setup() {
  $("#year").textContent = new Date().getFullYear();
  setupMenu();
  document.querySelectorAll(".plan-card").forEach(card => card.addEventListener("click", () => setSelectedProduct(card.dataset.product)));
  document.querySelectorAll(".method-card").forEach(card => card.addEventListener("click", () => setSelectedMethod(card.dataset.method)));
  $("#copyReceiver").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(paymentMethods[selectedMethod].value); showToast("Receiving details copied."); }
    catch { showToast("Copy is unavailable in this browser. Select the receiving details manually."); }
  });
  $("#receiptFile").addEventListener("change", () => {
    const file = $("#receiptFile").files[0];
    $("#fileName").textContent = file ? file.name : "Choose a file";
    if (file && file.size > 5 * 1024 * 1024) {
      $("#receiptFile").value = "";
      $("#fileName").textContent = "Choose a file";
      showToast("Receipt exceeds the 5 MB limit.");
    } else if (file && !["image/png","image/jpeg","image/webp","application/pdf"].includes(file.type)) {
      $("#receiptFile").value = "";
      $("#fileName").textContent = "Choose a file";
      showToast("Use PNG, JPG, WEBP or PDF.");
    }
  });
  $("#paymentForm").addEventListener("submit", event => {
    event.preventDefault();
    if (!selectedProduct) { showToast("Choose a package first."); $("#plans").scrollIntoView({behavior:"smooth"}); return; }
    if (!$("#transactionReference").value.trim() || !$("#amountSent").value || !$("#payerName").value.trim() || !$("#termsAccepted").checked) {
      showToast("Complete the required fields and accept the payment terms.");
      return;
    }
    showToast("Secure order submission is not connected yet. No order or payment record was created.");
  });
  setSelectedMethod("binance_pay");
  renderOrder();
  renderSelectedSummary();
}
async function init() {
  icons();
  setup();
  try { await loadUser(); }
  catch (error) {
    console.error("Payment page session error:", error);
    showToast("We could not verify your session. Please sign in again.");
    setTimeout(() => location.replace("index.html"), 1400);
  }
}
init();
})();