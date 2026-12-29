(() => {
"use strict";
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const PAY={mpesa:"254714 543 685",airtel:"254781 103 969",binance:"1194887816"};
const db=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const n=v=>Number(v??0);
const fmt=v=>n(v).toLocaleString();
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let packs=[], balanceBusy=false, toastTimer;
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3000)}
function message(id,msg,error=false){const el=$(id);el.textContent=msg;el.classList.toggle("error",error)}
function selectedMethod(){return document.querySelector(".method.selected")?.dataset.method||"mpesa"}
async function userRequired(){const {data,error}=await db.auth.getSession();if(error)throw error;if(!data.session?.user){location.replace("index.html");return null}return data.session.user}
async function loadBalance(){if(balanceBusy)return;balanceBusy=true;try{const {data,error}=await db.rpc("wallet_get_my_balance");if(error)throw error;const row=Array.isArray(data)?(data[0]||{}):(data||{});$("buyCoinBalance").textContent=fmt(row.balance_available??row.balance??0)+" coins"}catch(e){console.error("Balance sync:",e);$("buyCoinBalance").textContent="Unavailable"}finally{balanceBusy=false}}
function money(v,c="USD"){try{return new Intl.NumberFormat(undefined,{style:"currency",currency:c}).format(n(v))}catch{return `${c} ${n(v).toFixed(2)}`}}
function choosePack(id){$("selectedPack").value=id||"";document.querySelectorAll("[data-pack]").forEach(el=>el.classList.toggle("selected",el.dataset.pack===id))}
async function loadPacks(){const {data,error}=await db.rpc("wallet_list_coin_products");if(error)throw error;packs=data||[];if(!packs.length){$("packGrid").innerHTML='<p class="muted">Coin packs are currently unavailable. Please contact support.</p>';return}
$("selectedPack").innerHTML='<option value="">Choose a package</option>'+packs.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} — ${fmt(p.coins_amount)} coins</option>`).join("");
$("packGrid").innerHTML=packs.map((p,i)=>`<button type="button" class="pack-card ${i===1?"selected":""}" data-pack="${esc(p.id)}"><span class="tag">${i===0?"STARTER":i===1?"POPULAR CHOICE":"MORE COINS"}</span><strong>${fmt(p.coins_amount)}</strong><span class="unit">COINS</span><div class="price">${money(p.price_amount,p.currency)}</div><p>${esc(p.description||p.name)}</p></button>`).join("");
choosePack((packs[1]||packs[0]).id);
$("packGrid").addEventListener("click",e=>{const b=e.target.closest("[data-pack]");if(b)choosePack(b.dataset.pack)});
$("selectedPack").addEventListener("change",()=>choosePack($("selectedPack").value));
}
function updateDestination(){const m=selectedMethod();const labels={mpesa:"M-PESA PAYMENT NUMBER",airtel:"AIRTEL MONEY NUMBER",binance:"BINANCE PAY ID"};const captions={mpesa:"Send the exact package amount to this number.",airtel:"Send the exact package amount to this number.",binance:"Send the exact package amount to this Binance Pay ID."};$("selectedPaymentDetail").textContent=PAY[m];$("destinationLabel").textContent=labels[m];$("paymentDetailCaption").textContent=captions[m];document.querySelectorAll(".method").forEach(b=>{const on=b.dataset.method===m;b.classList.toggle("selected",on);b.setAttribute("aria-pressed",String(on))})}
async function copyDestination(){try{await navigator.clipboard.writeText(PAY[selectedMethod()]);toast("Payment details copied.")}catch{toast("Copy unavailable. Please copy the displayed details.")}}
async function submitPurchase(e){e.preventDefault();const button=$("submitPaymentBtn");button.disabled=true;button.textContent="Submitting securely…";message("purchaseMessage","");let path="";
try{const user=await userRequired();if(!user)return;const product=$("selectedPack").value;if(!product)throw Error("Choose a coin package first.");const file=$("paymentScreenshot").files[0];if(!file)throw Error("Attach your payment receipt.");if(file.size>5*1024*1024)throw Error("Your receipt must be 5 MB or smaller.");if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type))throw Error("Use a JPG, PNG, WebP or PDF receipt.");const ref=$("transactionId").value.trim();if(ref.length<3)throw Error("Enter a valid transaction reference.");const contact=$("deliveryContact").value.trim();if(contact.length<4)throw Error("Enter a valid PIN delivery contact.");if(!$("paymentConfirm").checked)throw Error("Confirm the payment details first.");
const ext=(file.name.split(".").pop()||"file").toLowerCase().replace(/[^a-z0-9]/g,"");path=`${user.id}/${crypto.randomUUID()}.${ext}`;
const upload=await db.storage.from("payment-evidence").upload(path,file,{contentType:file.type,upsert:false});if(upload.error)throw upload.error;
const {data,error}=await db.rpc("wallet_create_coin_purchase_order_v4",{p_product_id:product,p_payment_method:selectedMethod(),p_payment_reference:ref,p_proof_path:path,p_paid_from_number:$("paidFromNumber").value.trim(),p_pin_delivery:$("pinDelivery").value,p_delivery_contact:contact});if(error)throw error;
message("purchaseMessage",`Payment details submitted. Order reference: ${data.order_id}. Your order is pending administrator review. If approved, your one-time PIN will be sent using your selected delivery method.`);
$("purchaseForm").reset();document.querySelectorAll(".method").forEach(b=>b.classList.toggle("selected",b.dataset.method==="mpesa"));updateDestination();toast("Submission received for administrator review.");
}catch(err){console.error("Purchase submission:",err);message("purchaseMessage",err.message||"Could not submit your payment details.",true)}finally{button.disabled=false;button.innerHTML='Submit payment for review <span>→</span>'}}
async function redeemPin(e){e.preventDefault();const pin=$("pinInput").value.trim();if(!pin)return;const b=$("redeemBtn");b.disabled=true;b.textContent="Verifying…";message("redeemMessage","");
try{const {data,error}=await db.rpc("wallet_redeem_pin",{p_pin:pin});if(error)throw error;if(!data?.success)throw Error(data?.message||"This PIN could not be redeemed.");$("redeemForm").reset();message("redeemMessage",`PIN redeemed successfully. ${fmt(data.coins_added??data.coins)} coins have been credited to your wallet.`);await loadBalance();toast("Wallet balance updated.")}catch(err){message("redeemMessage",err.message||"PIN verification failed.",true)}finally{b.disabled=false;b.textContent="Redeem PIN"}}
async function start(){ $("year").textContent=new Date().getFullYear();try{const user=await userRequired();if(!user)return;await Promise.all([loadBalance(),loadPacks()]);updateDestination();$("copyPaymentDetail").addEventListener("click",copyDestination);$("purchaseForm").addEventListener("submit",submitPurchase);$("redeemForm").addEventListener("submit",redeemPin);document.querySelectorAll(".method").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".method").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");updateDestination()}));setInterval(()=>{if(document.visibilityState==="visible")loadBalance()},25000);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")loadBalance()});db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session)location.replace("index.html")})}catch(err){console.error("Buy Coins initialisation:",err);toast(err.message||"Could not load Buy Coins. Please try again.")}}
document.addEventListener("DOMContentLoaded",start);
})();