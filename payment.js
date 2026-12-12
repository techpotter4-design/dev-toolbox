(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $=s=>document.querySelector(s);
const products={
 coins_300:{name:"300 Coin Starter Pack",coins:300,price:3,validity:60,type:"coin_pack"},
 coins_700:{name:"700 Coin Builder Pack",coins:700,price:6,validity:60,type:"coin_pack"},
 coins_1500:{name:"1,500 Coin Pro Pack",coins:1500,price:12,validity:60,type:"coin_pack"},
 premium_90d:{name:"Premium · 90 Days",coins:0,price:20,validity:90,type:"premium_unlock"}
};
const methods={
 binance_pay:{name:"Binance Pay",title:"BINANCE PAY ID",value:"1194887816",currency:"USDT",help:"Send the exact USDT amount shown. Confirm the network and recipient details in Binance before authorizing the transfer."},
 airtel_money:{name:"Airtel Money",title:"AIRTEL MONEY NUMBER",value:"+254 781 103 969",currency:"KES",help:"Send the KES equivalent after checking the current USDT-to-KES quotation and applicable charges. Confirm the recipient name shown by Airtel before sending."},
 safaricom_mpesa:{name:"Safaricom M-Pesa",title:"M-PESA NUMBER",value:"+254 714 543 685",currency:"KES",help:"Send the KES equivalent after checking the current USDT-to-KES quotation and applicable charges. Verify the recipient details shown by M-Pesa before confirming."}
};
const allowedMime=["image/png","image/jpeg","image/webp","application/pdf"];
let selectedProduct=null,selectedMethod="binance_pay",client=null,currentUser=null,busy=false,toastTimer=null;

function icons(){window.lucide?.createIcons({attrs:{"stroke-width":1.8}})}
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),4200)}
function getClient(){if(!window.supabase?.createClient)throw Error("Supabase client library did not load.");return client ||= window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}
function safe(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function setProduct(code){
 selectedProduct=products[code]?code:null;
 document.querySelectorAll(".plan-card").forEach(card=>{const active=card.dataset.product===selectedProduct;card.classList.toggle("selected",active);card.setAttribute("aria-pressed",String(active))});
 const p=selectedProduct?products[selectedProduct]:null;
 $("#deliveryFields").hidden=!p||p.type!=="coin_pack";
 renderOrder();renderSummary();
}
function setMethod(method){
 if(!methods[method])return;selectedMethod=method;
 document.querySelectorAll(".method-card").forEach(card=>{const active=card.dataset.method===method;card.classList.toggle("selected",active);card.setAttribute("aria-pressed",String(active));const icon=card.querySelector("svg");if(icon)icon.setAttribute("data-lucide",active?"check-circle-2":"circle")});
 const m=methods[method];$("#receiverTitle").textContent=m.title;$("#receiverValue").textContent=m.value;$("#receiverHelp").textContent=m.help;$("#orderMethod").textContent=m.name;$("#amountCurrency").value=m.currency;icons();
}
function renderOrder(){
 const p=selectedProduct?products[selectedProduct]:null;$("#orderEmpty").hidden=!!p;$("#orderFilled").hidden=!p;
 if(!p)return;$("#orderProduct").textContent=p.name;$("#orderPrice").textContent=`$${p.price.toFixed(2)} USDT`;$("#orderValidity").textContent=`${p.validity} days`;$("#orderMethod").textContent=methods[selectedMethod].name;$("#orderTotal").textContent=`$${p.price.toFixed(2)}`;
}
function renderSummary(){
 const p=selectedProduct?products[selectedProduct]:null;
 $("#selectedSummary").innerHTML=p?`<i data-lucide="package"></i><span><b>${safe(p.name)}</b> · $${p.price.toFixed(2)} USDT · ${p.validity} days</span>`:'<i data-lucide="package"></i><span>Select a package above to populate your order summary.</span>';
 icons();
}
async function loadUser(){
 const c=getClient(),{data:{session},error}=await c.auth.getSession();if(error)throw error;
 if(!session){location.replace("index.html");return false}
 const {data,error:userError}=await c.auth.getUser();if(userError||!data?.user){await c.auth.signOut();location.replace("index.html");return false}
 currentUser=data.user;
 const {data:profile,error:profileError}=await c.from("profiles").select("username,display_name").eq("id",currentUser.id).maybeSingle();
 if(profileError)console.warn("Profile lookup:",profileError.message);
 const name=profile?.display_name||profile?.username||currentUser.user_metadata?.username||currentUser.email?.split("@")[0]||"Developer";
 $("#topUsername").textContent=name;const parts=name.trim().split(/\s+/);$("#avatarInitials").textContent=(parts.length>1?parts[0][0]+parts[1][0]:name.slice(0,2)).toUpperCase();
 return true;
}
function setupMenu(){
 $("#menuToggle").onclick=()=>document.body.classList.add("nav-open");$("#dockMenu").onclick=()=>document.body.classList.add("nav-open");$("#scrim").onclick=()=>document.body.classList.remove("nav-open");
 document.querySelectorAll(".side-link").forEach(a=>a.addEventListener("click",()=>document.body.classList.remove("nav-open")));
}
function validateFile(file){
 if(!file)throw Error("Attach your payment receipt before submitting.");
 if(file.size<1||file.size>5*1024*1024)throw Error("The receipt must be no larger than 5 MB.");
 if(!allowedMime.includes(file.type))throw Error("Use a PNG, JPG, WEBP or PDF receipt.");
}
function validateForm(){
 if(!selectedProduct)throw Error("Choose a package first.");
 const reference=$("#transactionReference").value.trim(),amount=Number($("#amountSent").value),payer=$("#payerName").value.trim(),country=$("#payerCountry").value.trim(),paidAt=$("#paidAt").value,file=$("#receiptFile").files[0];
 if(reference.length<3||reference.length>160)throw Error("Enter the exact payment reference (3–160 characters).");
 if(!Number.isFinite(amount)||amount<=0||amount>100000000)throw Error("Enter a valid amount sent.");
 if(payer.length<2||payer.length>100)throw Error("Enter the payer name shown on the payment account.");
 if(country.length<2||country.length>80)throw Error("Enter your country or region.");
 if(!paidAt)throw Error("Select the date the payment was made.");
 const date=new Date(`${paidAt}T00:00:00`);const today=new Date();today.setHours(0,0,0,0);
 const oldest=new Date(today);oldest.setDate(oldest.getDate()-180);
 if(Number.isNaN(date.getTime())||date>today||date<oldest)throw Error("Payment date must be within the last 180 days and cannot be in the future.");
 if($("#amountCurrency").value!==methods[selectedMethod].currency)throw Error("The amount currency does not match the selected payment method.");
 if(!$("#termsAccepted").checked)throw Error("Confirm the payment declaration and terms.");
 validateFile(file);
 let channel=null,destination=null;
 if(products[selectedProduct].type==="coin_pack"){
  channel=$("#deliveryChannel").value;destination=$("#deliveryDestination").value.trim();
  if(!["whatsapp","telegram","gmail","instagram"].includes(channel))throw Error("Select where the administrator should deliver your Coin PIN.");
  if(destination.length<3||destination.length>180)throw Error("Enter a valid delivery contact or destination.");
 }
 return {reference,amount,payer,country,paidAt,file,channel,destination};
}
async function submitOrder(data){
 const submit=$("#submitButton"),message=$("#formMessage");busy=true;submit.disabled=true;submit.textContent="Uploading receipt and creating order…";
 let uploadedPath=null;
 try{
  const ext=data.file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"")||"bin";
  const path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;
  const {data:upload,error:uploadError}=await getClient().storage.from("payment-evidence").upload(path,data.file,{cacheControl:"3600",upsert:false,contentType:data.file.type});
  if(uploadError)throw uploadError;
  uploadedPath=upload.path||path;
  const {data:order,error:orderError}=await getClient().rpc("wallet_create_coin_purchase_order_v3",{
   p_product_code:selectedProduct,
   p_payment_method:selectedMethod,
   p_transaction_reference:data.reference,
   p_receipt_path:uploadedPath,
   p_amount_sent:data.amount,
   p_currency_code:methods[selectedMethod].currency,
   p_payer_name:data.payer,
   p_payer_country:data.country,
   p_paid_at:data.paidAt,
   p_delivery_channel:data.channel,
   p_delivery_destination:data.destination
  });
  if(orderError)throw orderError;
  $("#orderResult").hidden=false;
  $("#orderResult").innerHTML=`<h3>Payment submission received</h3><p>Your order has been recorded with status <b>Pending review</b>. No coins or Premium access have been activated yet.</p><p>Order reference: <code>${safe(order.order_id)}</code></p><p>Product: <b>${safe(order.product_code)}</b> · ${safe(order.coin_amount)} coins · ${safe(order.validity_days)} days</p>${data.channel?`<p>PIN delivery destination saved: <b>${safe(data.channel)}</b> · ${safe(data.destination)}</p>`:"<p>Premium access will be activated only after administrator approval.</p>"}`;
  message.textContent="Submission saved. Your receipt is in private storage and your order is awaiting administrator verification.";
  toast("Your payment submission was received and is pending review.");
  $("#paymentForm").reset();$("#fileName").textContent="Choose a file";$("#payerCountry").value="Kenya";$("#paidAt").value=new Date().toISOString().slice(0,10);
  setProduct(null);await loadMyOrders();
 }catch(error){
  console.error("Payment submission failed:",error);
  const msg=error?.message||"Submission failed.";
  message.textContent=`Submission could not be completed: ${msg}`;
  toast(`Submission failed: ${msg}`);
  if(uploadedPath)console.warn("Receipt uploaded but order creation failed; orphaned private receipt path:",uploadedPath);
 }finally{
  busy=false;submit.disabled=false;submit.innerHTML='<i data-lucide="lock-keyhole"></i> Submit for administrator verification';icons();
 }
}
function renderHistory(orders){
 const el=$("#myOrders");
 if(!Array.isArray(orders)||!orders.length){el.innerHTML='<div class="empty-history">You have not submitted any purchase orders yet.</div>';return}
 el.innerHTML=orders.map(o=>`<div class="history-row"><div><b>${safe(o.product_code)}</b><small>${safe(o.id)} · ${o.created_at?safe(new Date(o.created_at).toLocaleString()):""}</small>${o.admin_note?`<small>Admin note: ${safe(o.admin_note)}</small>`:""}</div><span class="status-pill ${o.status==="approved"?"good":o.status==="rejected"?"bad":""}">${safe(String(o.status||"pending").replaceAll("_"," "))}</span></div>`).join("");
}
async function loadMyOrders(){
 const el=$("#myOrders");el.innerHTML='<div class="empty-history">Refreshing your purchase history…</div>';
 try{const {data,error}=await getClient().rpc("wallet_list_my_purchase_orders");if(error)throw error;renderHistory(data||[])}
 catch(error){console.error(error);el.innerHTML=`<div class="empty-history">Could not load purchase history: ${safe(error.message)}</div>`}
}
function setup(){
 $("#year").textContent=new Date().getFullYear();setupMenu();
 document.querySelectorAll(".plan-card").forEach(b=>b.addEventListener("click",()=>setProduct(b.dataset.product)));
 document.querySelectorAll(".method-card").forEach(b=>b.addEventListener("click",()=>setMethod(b.dataset.method)));
 $("#copyReceiver").onclick=async()=>{try{await navigator.clipboard.writeText(methods[selectedMethod].value);toast("Receiving details copied.")}catch{toast("Copy is unavailable. Select the receiving details manually.")}};
 $("#receiptFile").onchange=()=>{const file=$("#receiptFile").files[0];$("#fileName").textContent=file?file.name:"Choose a file";if(file){try{validateFile(file)}catch(error){$("#receiptFile").value="";$("#fileName").textContent="Choose a file";toast(error.message)}}};
 $("#paymentForm").onsubmit=async e=>{e.preventDefault();if(busy)return;try{const data=validateForm();await submitOrder(data)}catch(error){toast(error.message)}};
 $("#refreshOrders").onclick=loadMyOrders;
 const today=new Date();$("#paidAt").value=today.toISOString().slice(0,10);
 setMethod("binance_pay");setProduct(null);
}
async function init(){
 icons();setup();
 try{if(await loadUser())await loadMyOrders()}
 catch(error){console.error("Purchase centre initialization:",error);toast("We could not verify your account. Please sign in again.");setTimeout(()=>location.replace("index.html"),1600)}
}
document.addEventListener("DOMContentLoaded",init);
})();