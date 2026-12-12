(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let db,adminUser,modalAction=null,queues={orders:[],payments:[],rewards:[]},toastTimer;
const titles={
 overview:["Administration overview","Review financial activity, control voucher issuance and manage platform operations."],
 "coin-orders":["Coin purchase orders","Verify payment evidence and record administrator decisions."],
 pins:["PIN & voucher control","Generate coin purchase PINs only after payment verification and order approval."],
 payments:["Subscription payment submissions","Review subscription payments and activate approved subscriptions."],
 wallets:["Wallets & ledger","Review the existing coin economy and its protected transaction controls."],
 subscriptions:["Subscriptions","Monitor subscription activation through the existing payment workflow."],
 rewards:["Rewards & claims","Review reward requests through the existing protected reward workflow."],
 entitlements:["Entitlements","Review existing purchase entitlement infrastructure."],
 "ai-coach":["AI Coach pricing","Configure server-stored session pricing and tier policies."],
 audit:["Audit activity","Review administrative and financial workflow records."],
 settings:["Administrator settings","Manage interface preferences and the current administrator session."]
};
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3500)}
function icons(){window.lucide?.createIcons()}
function client(){if(!window.supabase?.createClient)throw Error("Supabase client library did not load.");return db ||= window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}
function safe(value){return String(value??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function showError(error){console.error(error);const box=$("#alert");box.hidden=false;box.textContent=error?.message||String(error);toast(box.textContent)}
function clearError(){$("#alert").hidden=true}
async function rpc(name,args={}){const {data,error}=await client().rpc(name,args);if(error)throw error;return data}
async function guard(){
 const c=client(),{data:{session},error}=await c.auth.getSession();if(error)throw error;
 if(!session){location.replace("index.html");return false}
 const {data:{user},error:userError}=await c.auth.getUser();if(userError||!user){await c.auth.signOut();location.replace("index.html");return false}
 const {data:isAdmin,error:adminError}=await c.rpc("payment_is_admin",{p_user_id:user.id});if(adminError)throw adminError;
 if(!isAdmin){await c.auth.signOut();location.replace("dashboard.html");return false}
 adminUser=user;const email=user.email||"Administrator",initials=email.slice(0,2).toUpperCase();
 $("#adminEmail").textContent=email;$("#adminAvatar").textContent=initials;$("#topAvatar").textContent=initials;return true;
}
function navigate(view){
 if(!titles[view])return;
 $$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
 $$(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+view));
 $("#pageTitle").textContent=titles[view][0];$("#pageDescription").textContent=titles[view][1];
 $("#sectionCode").textContent=String(Object.keys(titles).indexOf(view)+1).padStart(2,"0");
 document.body.classList.remove("nav-open");window.scrollTo({top:0,behavior:"smooth"});
 if(view==="pins")renderPins();if(view==="coin-orders")renderOrders();if(view==="payments")renderPayments();if(view==="rewards")renderRewards();if(view==="ai-coach")loadTiers();
}
function setupTheme(){
 if(localStorage.getItem("dt-admin-theme")==="light")document.body.classList.add("light");
 const paint=()=>{$("#themeBtn").innerHTML=`<i data-lucide="${document.body.classList.contains("light")?"sun":"moon"}"></i>`;icons()};
 const toggle=()=>{document.body.classList.toggle("light");localStorage.setItem("dt-admin-theme",document.body.classList.contains("light")?"light":"dark");paint()};
 $("#themeBtn").onclick=toggle;$("#settingsTheme").onclick=toggle;paint();
}
function openModal(title,body,action,confirmLabel="Confirm"){
 $("#modalTitle").textContent=title;$("#modalBody").innerHTML=body;$("#modal").hidden=false;modalAction=action;$("#modalConfirm").textContent=confirmLabel;icons();
}
function closeModal(){$("#modal").hidden=true;modalAction=null;$("#modalConfirm").textContent="Confirm"}
function renderTable(selector,headers,rows,empty="No records found."){
 const target=$(selector);if(!target)return;
 target.innerHTML=rows.length?`<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`:`<div class="empty">${empty}</div>`;
}
function status(value){
 const s=String(value||"unknown"),kind=s==="approved"||s==="redeemed"||s==="active"?"good":s==="rejected"||s==="expired"||s==="revoked"?"bad":"";
 return `<span class="status-pill ${kind}">${safe(s.replaceAll("_"," "))}</span>`;
}
async function refresh(){
 clearError();
 try{
  const [orders,payments,rewards]=await Promise.all([
   rpc("wallet_admin_list_coin_orders"),rpc("payment_admin_list_submissions"),rpc("wallet_admin_list_reward_claims")
  ]);
  queues.orders=Array.isArray(orders)?orders:[];queues.payments=Array.isArray(payments)?payments:[];queues.rewards=Array.isArray(rewards)?rewards:[];
  const pendingOrders=queues.orders.filter(o=>["pending","more_info_required"].includes(o.status));
  const pendingPayments=queues.payments.filter(p=>["pending","more_info_required"].includes(p.status));
  const eligiblePins=queues.orders.filter(o=>o.product_type==="coin_pack"&&o.status==="approved"&&!o.pin_issued);
  $("#ordersCount").textContent=pendingOrders.length;$("#paymentsCount").textContent=pendingPayments.length;$("#rewardsCount").textContent=queues.rewards.length;
  $("#metricOrders").textContent=pendingOrders.length;$("#metricPayments").textContent=pendingPayments.length;$("#metricRewards").textContent=queues.rewards.length;$("#metricPins").textContent=eligiblePins.length;
  $("#lastUpdated").textContent="Updated "+new Date().toLocaleTimeString();
  renderQueue();renderOrders();renderPins();renderPayments();renderRewards();
 }catch(error){showError(error)}
}
function renderQueue(){
 const items=[
  ["Coin orders awaiting verification",queues.orders.filter(o=>["pending","more_info_required"].includes(o.status)).length,"coin-orders"],
  ["Approved orders awaiting PIN",queues.orders.filter(o=>o.product_type==="coin_pack"&&o.status==="approved"&&!o.pin_issued).length,"pins"],
  ["Subscription payments awaiting review",queues.payments.filter(p=>["pending","more_info_required"].includes(p.status)).length,"payments"],
  ["Reward claims awaiting review",queues.rewards.length,"rewards"]
 ];
 $("#queueList").innerHTML=items.map(([name,count,view])=>`<div class="queue-item"><div><b>${name}</b><small>${count} record(s) currently require attention</small></div><button data-go="${view}">Open queue →</button></div>`).join("");
 $$("[data-go]").forEach(b=>b.onclick=()=>navigate(b.dataset.go));
}
function orderActions(o){
 if(o.status==="pending"||o.status==="more_info_required")return `<button data-order="${safe(o.id)}" data-decision="approved">Approve payment</button><button data-order="${safe(o.id)}" data-decision="rejected">Reject</button><button data-order="${safe(o.id)}" data-decision="more_info_required">Request info</button>`;
 if(o.status==="approved"&&o.product_type==="coin_pack"&&!o.pin_issued)return `<button class="primary-action" data-issue-pin="${safe(o.id)}">Generate PIN</button>`;
 if(o.pin_issued)return `<span class="status-pill good">PIN already issued</span>`;
 return "—";
}
function renderOrders(){
 const rows=queues.orders.map(o=>`<tr>
 <td>${safe(o.username||o.user_id)}<small>${safe(o.id)}</small></td>
 <td>${safe(o.product_code)}<small>${safe(o.product_type)}</small></td>
 <td>${safe(o.coin_amount)} coins<small>${safe(o.price_usdt)} USDT</small></td>
 <td>${safe(o.payment_method)}<small>${safe(o.transaction_reference)}</small></td>
 <td>${safe(o.delivery_channel||"Not provided")}<small>${safe(o.delivery_destination||"No destination provided")}</small></td>
 <td>${status(o.status)}<small>${o.pin_issued?"PIN issued":"PIN not issued"}</small></td>
 <td><div class="row-actions">${orderActions(o)}</div></td></tr>`);
 renderTable("#ordersTable",["Customer / order","Package","Value","Payment reference","PIN delivery destination","Order / PIN status","Admin actions"],rows,"There are no coin purchase orders.");
 $$("[data-order]").forEach(b=>b.onclick=()=>reviewOrder(b.dataset.order,b.dataset.decision));
 $$("[data-issue-pin]").forEach(b=>b.onclick=()=>issueCoinPin(b.dataset.issuePin));
}
function filteredPinOrders(){
 const filter=$("#pinFilter")?.value||"all",q=($("#pinSearch")?.value||"").trim().toLowerCase();
 return queues.orders.filter(o=>{
  if(o.product_type!=="coin_pack")return false;
  if(filter==="ready"&&!(o.status==="approved"&&!o.pin_issued))return false;
  if(filter==="issued"&&!o.pin_issued)return false;
  if(filter==="pending"&&!["pending","more_info_required"].includes(o.status))return false;
  if(filter==="rejected"&&o.status!=="rejected")return false;
  const hay=[o.username,o.user_id,o.id,o.transaction_reference,o.delivery_destination,o.product_code].join(" ").toLowerCase();
  return !q||hay.includes(q);
 });
}
function renderPins(){
 const rows=filteredPinOrders().map(o=>{
  const eligible=o.status==="approved"&&!o.pin_issued;
  const pinState=o.pin_issued?status(o.pin_status||"issued"):eligible?'<span class="status-pill good">Approved · ready</span>':status(o.status);
  const action=eligible?`<button class="primary-action" data-issue-pin="${safe(o.id)}">Generate PIN</button>`:o.pin_issued?"Already generated":o.status==="rejected"?"Not eligible":"Awaiting payment approval";
  return `<tr><td>${safe(o.username||o.user_id)}<small>${safe(o.id)}</small></td><td>${safe(o.coin_amount)} coins<small>${safe(o.product_code)}</small></td><td>${safe(o.delivery_channel||"Not provided")}<small>${safe(o.delivery_destination||"Not provided")}</small></td><td>${status(o.status)}<small>${safe(o.transaction_reference)}</small></td><td>${pinState}<small>${o.pin_expires_at?"Expires "+safe(new Date(o.pin_expires_at).toLocaleDateString()):""}</small></td><td><div class="row-actions">${action}</div></td></tr>`;
 });
 renderTable("#pinsTable",["Customer / order","Voucher value","Delivery channel / destination","Payment verification","PIN status / expiry","Administrator action"],rows,"No coin purchase vouchers match this filter.");
 $$("[data-issue-pin]").forEach(b=>b.onclick=()=>issueCoinPin(b.dataset.issuePin));
}
function reviewOrder(id,decision){
 const order=queues.orders.find(o=>o.id===id);if(!order)return;
 const decisionText=decision.replaceAll("_"," ");
 const body=`<p class="modal-copy">You are about to record <b>${safe(decisionText)}</b> for this coin purchase. Verify the actual transaction outside the dashboard before approving it.</p>
 <div class="detail-box"><b>Customer:</b> ${safe(order.username||order.user_id)}<br><b>Package:</b> ${safe(order.product_code)} · ${safe(order.coin_amount)} coins<br><b>Payment method:</b> ${safe(order.payment_method)}<br><b>Reference:</b> ${safe(order.transaction_reference)}<br><b>Receipt:</b> ${safe(order.receipt_path)}</div>
 <div class="field"><label for="decisionNote">Administrator note</label><textarea id="decisionNote" rows="3" maxlength="1000" placeholder="Record what you verified or why more information is required"></textarea></div>`;
 openModal("Review coin purchase",body,async()=>{
  await rpc("wallet_admin_review_coin_order",{p_order_id:id,p_decision:decision,p_admin_note:$("#decisionNote").value});
  closeModal();toast("Coin purchase decision saved.");await refresh();
 },decision==="approved"?"Confirm payment approval":"Save decision");
}
function issueCoinPin(orderId){
 const order=queues.orders.find(o=>o.id===orderId);
 if(!order)throw Error("Purchase order not found. Refresh the dashboard.");
 if(order.status!=="approved")throw Error("Payment must be verified and approved before generating a PIN.");
 if(order.product_type!=="coin_pack")throw Error("Only coin-pack orders can receive a coin purchase PIN.");
 if(order.pin_issued)throw Error("A PIN has already been issued for this purchase.");
 if(!order.delivery_channel||!order.delivery_destination)throw Error("This order has no customer delivery channel or destination recorded. Collect those details before issuing a PIN.");
 const body=`<p class="modal-copy">Confirm that you independently verified this payment as successful. The protected database function will re-check the approved order and coin amount before issuing the PIN.</p>
 <div class="detail-box"><b>Customer:</b> ${safe(order.username||order.user_id)}<br><b>Purchase:</b> ${safe(order.product_code)}<br><b>Coin value:</b> ${safe(order.coin_amount)} coins<br><b>Transaction reference:</b> ${safe(order.transaction_reference)}<br><b>Delivery channel:</b> ${safe(order.delivery_channel)}<br><b>Delivery destination:</b> ${safe(order.delivery_destination)}</div>
 <p class="modal-copy">The PIN will appear once after successful issuance. It will not be sent automatically. You must copy it and deliver it manually.</p>`;
 openModal("Authorize coin PIN generation",body,async()=>{
  const pin=securePin();
  const hash=await sha256(pin);
  await rpc("wallet_admin_issue_pin",{
   p_user_id:order.user_id,p_pin_hash:hash,p_pin_hint:pin.slice(-4),
   p_pin_type:"coin_purchase",p_coin_amount:Number(order.coin_amount),
   p_source_type:"coin_purchase_order",p_source_id:order.id,p_expires_at:null
  });
  closeModal();await refresh();
  openModal("PIN generated — copy and deliver",`<p class="modal-copy">This is the only display of the complete PIN. Copy it now and manually send it to the customer's selected channel.</p>
   <div class="field"><label for="oneTimePin">One-time customer PIN</label><input id="oneTimePin" value="${pin}" readonly inputmode="numeric"></div>
   <div class="detail-box"><b>Delivery channel:</b> ${safe(order.delivery_channel)}<br><b>Destination:</b> ${safe(order.delivery_destination)}<br><b>Voucher value:</b> ${safe(order.coin_amount)} coins<br><b>Expiry:</b> 60 days from issuance, as set by the database function.</div>`,
   async()=>{try{await navigator.clipboard.writeText(pin);toast("PIN copied. Deliver it manually to the customer.");}catch{const input=$("#oneTimePin");input.select();toast("Select and copy the PIN manually.");}closeModal();},
   "Copy PIN & close"
  );
  $("#oneTimePin")?.select();
 },"Generate PIN");
}
function securePin(){
 const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);
 return Array.from(bytes,b=>String(b%10)).join("");
}
async function sha256(value){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
function renderPayments(){
 const pending=queues.payments.filter(p=>["pending","more_info_required"].includes(p.status));
 const rows=pending.map(p=>`<tr><td>${safe(p.email||p.user_id)}<small>${safe(p.id)}</small></td><td>${safe(p.plan_id)}</td><td>${safe(p.amount_sent)} ${safe(p.currency_code)}<small>Plan snapshot €${safe(p.eur_price)}</small></td><td>${safe(p.payment_method)}<small>${safe(p.transaction_reference)}</small></td><td>${status(p.status)}</td><td><div class="row-actions"><button data-payment="${safe(p.id)}" data-decision="approved">Approve</button><button data-payment="${safe(p.id)}" data-decision="rejected">Reject</button><button data-payment="${safe(p.id)}" data-decision="more_info_required">Request info</button></div></td></tr>`);
 renderTable("#paymentsTable",["Customer / submission","Plan","Amount submitted","Payment reference","Status","Decision"],rows,"No subscription payment submissions are awaiting review.");
 $$("[data-payment]").forEach(b=>b.onclick=()=>reviewPayment(b.dataset.payment,b.dataset.decision));
}
function reviewPayment(id,decision){
 const body=`<p class="modal-copy">Record the subscription payment decision. Approval activates the subscription through the existing protected payment workflow.</p>
 ${decision==="approved"?'<div class="field"><label for="subDays">Subscription duration (days)</label><input id="subDays" type="number" min="1" max="3650" value="30"></div>':""}
 <div class="field"><label for="paymentNote">Administrator note</label><textarea id="paymentNote" rows="3" maxlength="1000"></textarea></div>`;
 openModal("Review subscription payment",body,async()=>{
  const days=decision==="approved"?Number($("#subDays").value):null;
  if(decision==="approved"&&(!Number.isInteger(days)||days<1||days>3650))throw Error("Enter a valid subscription duration.");
  await rpc("payment_review_submission",{p_admin_user_id:adminUser.id,p_submission_id:id,p_decision:decision,p_admin_note:$("#paymentNote").value,p_subscription_days:days});
  closeModal();toast("Subscription payment decision saved.");await refresh();
 },decision==="approved"?"Approve payment":"Save decision");
}
function renderRewards(){
 const rows=queues.rewards.map(r=>`<tr><td>${safe(r.username||r.user_id)}<small>${safe(r.id)}</small></td><td>${safe(r.claim_type)}</td><td>${safe(r.task_key)}<small>${safe(r.period_key)}</small></td><td>${safe(r.user_note)}</td><td>${safe(r.created_at)}</td><td><div class="row-actions"><button data-claim="${safe(r.id)}" data-decision="approve">Approve & issue reward PIN</button><button data-claim="${safe(r.id)}" data-decision="reject">Reject</button></div></td></tr>`);
 renderTable("#rewardsTable",["Customer / claim","Claim type","Task / period","Customer note","Submitted","Decision"],rows,"No reward claims are awaiting review.");
 $$("[data-claim]").forEach(b=>b.onclick=()=>reviewReward(b.dataset.claim,b.dataset.decision));
}
function randomLegacyRewardPin(){const a=new Uint32Array(1);crypto.getRandomValues(a);return String(a[0]%100000000).padStart(8,"0")}
async function reviewReward(id,decision){
 if(decision==="reject"){
  openModal("Reject reward claim",'<p class="modal-copy">Provide a reason that will be recorded for this rejection.</p><div class="field"><label for="rejectNote">Rejection reason</label><textarea id="rejectNote" rows="3" maxlength="500" required></textarea></div>',async()=>{
   const note=$("#rejectNote").value.trim();if(!note)throw Error("A rejection reason is required.");
   await rpc("wallet_admin_reject_reward_claim",{p_claim_id:id,p_admin_note:note});closeModal();toast("Reward claim rejected.");await refresh();
  },"Reject claim");return;
 }
 const claim=queues.rewards.find(x=>x.id===id);if(!claim)throw Error("Reward claim not found.");
 const amount=claim.claim_type==="streak"?100:claim.claim_type==="daily_task"?10:0;
 if(!amount)throw Error("This reward type has no verified configured amount. No PIN was issued.");
 openModal("Approve reward claim",'<p class="modal-copy">A reward PIN will be issued through the existing protected reward function. Confirm that the claim is valid.</p>',async()=>{
  const pin=randomLegacyRewardPin(),hash=await sha256(pin);
  await rpc("wallet_admin_issue_pin",{p_user_id:claim.user_id,p_pin_hash:hash,p_pin_hint:pin.slice(-4),p_pin_type:"reward",p_coin_amount:amount,p_source_type:claim.claim_type,p_source_id:id,p_expires_at:null});
  closeModal();
  openModal("Reward PIN generated",`<p class="modal-copy">Copy this reward PIN now. It is displayed once.</p><div class="field"><label for="rewardPin">One-time reward PIN</label><input id="rewardPin" value="${pin}" readonly></div>`,async()=>{
   try{await navigator.clipboard.writeText(pin);toast("Reward PIN copied.");}catch{toast("Select and copy the PIN manually.");}
   closeModal();await refresh();
  },"Copy PIN & close");
 },"Approve & issue");
}
async function loadTiers(){
 try{
  const data=await rpc("admin_ai_coach_get_config"),tiers=data?.tiers||[];
  $("#tierConfig").innerHTML=tiers.map(t=>`<form class="tier-card" data-tier="${safe(t.tier_code)}"><h3>${safe(t.display_name)}</h3>
   <div class="field"><label>Session price (coins)</label><input name="price" type="number" min="0" max="1000000" value="${safe(t.session_price_coins)}" required></div>
   <div class="field"><label>Session duration (minutes)</label><input name="duration" type="number" min="5" max="240" value="${safe(t.session_duration_minutes)}" required></div>
   <label class="checkline"><input name="included" type="checkbox" ${t.normal_sessions_included?"checked":""}> Normal sessions included in subscription</label>
   <div class="field"><label>Special operations policy</label><select name="policy"><option value="pay_per_use" ${t.special_operations_policy==="pay_per_use"?"selected":""}>Charged separately</option><option value="included_allowance" ${t.special_operations_policy==="included_allowance"?"selected":""}>Included monthly allowance</option><option value="included" ${t.special_operations_policy==="included"?"selected":""}>Included without allowance cap</option></select></div>
   <div class="field"><label>Special operations / month</label><input name="allowance" type="number" min="0" max="10000" value="${safe(t.special_operations_monthly_allowance)}"></div>
   <label class="checkline"><input name="active" type="checkbox" ${t.active?"checked":""}> Tier available</label><button class="button primary" type="submit">Save ${safe(t.display_name)} settings</button></form>`).join("");
  $$(".tier-card").forEach(form=>form.onsubmit=async e=>{
   e.preventDefault();const f=new FormData(form);
   try{await rpc("admin_ai_coach_update_tier",{p_tier_code:form.dataset.tier,p_session_price_coins:Number(f.get("price")),p_session_duration_minutes:Number(f.get("duration")),p_normal_sessions_included:f.has("included"),p_special_operations_policy:f.get("policy"),p_special_operations_monthly_allowance:Number(f.get("allowance")),p_active:f.has("active")});toast("AI Coach tier configuration saved.");await loadTiers();}
   catch(error){showError(error)}
  });
 }catch(error){showError(error);$("#tierConfig").innerHTML=`<div class="empty">Pricing configuration unavailable: ${safe(error.message)}</div>`}
}
function setup(){
 $$(".nav-item").forEach(b=>b.onclick=()=>navigate(b.dataset.view));
 $("#menuBtn").onclick=()=>document.body.classList.add("nav-open");$("#scrim").onclick=()=>document.body.classList.remove("nav-open");
 $("#refreshBtn").onclick=refresh;$$("[data-refresh]").forEach(b=>b.onclick=refresh);
 $("#logoutBtn").onclick=logout;$("#settingsLogout").onclick=logout;
 $("#modalClose").onclick=closeModal;$("#modalCancel").onclick=closeModal;
 $("#modal").onclick=e=>{if(e.target.id==="modal")closeModal()};
 $("#modalConfirm").onclick=async()=>{if(!modalAction)return;const button=$("#modalConfirm");button.disabled=true;try{await modalAction()}catch(error){showError(error)}finally{button.disabled=false}};
 $("#pinFilter").onchange=renderPins;$("#pinSearch").oninput=renderPins;
 setupTheme();icons();
}
async function logout(){try{await client().auth.signOut()}finally{location.replace("index.html")}}
async function init(){setup();try{if(await guard())await refresh()}catch(error){showError(error);if(String(error.message).includes("admin_required"))location.replace("dashboard.html")}}
document.addEventListener("DOMContentLoaded",init);
})();