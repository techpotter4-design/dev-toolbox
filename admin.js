(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  if (!window.supabase?.createClient) { document.getElementById("accessError").textContent = "Supabase could not load. Check your connection and reload."; document.getElementById("accessError").classList.remove("hidden"); return; }
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const when = value => value ? new Date(value).toLocaleString([], {dateStyle:"medium",timeStyle:"short"}) : "—";
  const coins = value => Number(value || 0).toLocaleString();
  const money = (amount,currency) => { try { return new Intl.NumberFormat(undefined,{style:"currency",currency}).format(Number(amount||0)); } catch { return `${currency||""} ${amount||0}`; } };
  let orders = [], toastTimer;
  function toast(message){const el=$("adminToast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3000);}
  function showError(message){const el=$("accessError");el.textContent=message;el.classList.remove("hidden");}
  function hideError(){$("accessError").classList.add("hidden");}
  async function requireAdmin(){
    const {data:{session},error}=await supabase.auth.getSession(); if(error)throw error;
    if(!session){location.replace("index.html");return null;}
    $("adminEmail").textContent=session.user.email||"Administrator";
    const {data,error:adminError}=await supabase.rpc("payment_is_admin",{p_user_id:session.user.id});
    if(adminError)throw adminError;
    if(data!==true)throw new Error("Administrator access denied. Sign in using the authorised administrator account.");
    return session.user;
  }
  async function loadDashboard(){
    hideError(); $("refreshBtn").disabled=true; $("refreshBtn").innerHTML="↻ Loading…";
    try{
      const user=await requireAdmin(); if(!user)return;
      const [orderResult,toolResult]=await Promise.all([
        supabase.rpc("wallet_admin_list_coin_orders_v2"),
        supabase.from("tools").select("id,name,description,coin_price,duration_days,is_active").order("sort_order")
      ]);
      if(orderResult.error)throw new Error(`Payment orders: ${orderResult.error.message}`);
      if(toolResult.error)throw new Error(`Tool catalogue: ${toolResult.error.message}`);
      orders=Array.isArray(orderResult.data)?orderResult.data:[];
      renderMetrics(); renderOrders(); renderRecent(); renderTools(toolResult.data||[]);
    } finally { $("refreshBtn").disabled=false; $("refreshBtn").innerHTML="↻ Refresh data"; }
  }
  function renderMetrics(){
    $("metricTotal").textContent=coins(orders.length);
    $("metricPending").textContent=coins(orders.filter(o=>["pending","more_info_required"].includes(o.status)).length);
    $("metricApproved").textContent=coins(orders.filter(o=>o.status==="approved").length);
    $("metricRejected").textContent=coins(orders.filter(o=>o.status==="rejected").length);
    const pending=orders.filter(o=>["pending","more_info_required"].includes(o.status)).length;
    $("navOrderCount").textContent=coins(pending); $("mobileOrderCount").textContent=coins(pending); $("mobileOrderCount").classList.toggle("hidden",!pending);
  }
  function statusPill(status){return `<span class="status-pill status-${esc(status)}">${esc(String(status||"unknown").replaceAll("_"," "))}</span>`;}
  function orderCard(o){
    const canReview=["pending","more_info_required"].includes(o.status), canIssue=o.status==="approved"&&o.pin_status!=="issued";
    return `<article class="order-card">
      <div class="order-customer"><b>${esc(o.user_email||"Customer")}</b><small>${esc(o.user_id)}</small><small>Delivery: ${esc(o.delivery_contact||"Not supplied")} · ${esc(o.pin_delivery||"—")}</small></div>
      <div class="order-purchase"><b>${esc(o.product_name||"Coin purchase")}</b><small>${coins(o.coins_amount)} coins · ${money(o.price_amount,o.currency)}</small><small>Order #${esc(String(o.id||"").slice(0,8))}</small></div>
      <div class="order-payment"><b>${esc((o.payment_method||"Payment").toUpperCase())}</b><small>Reference: ${esc(o.payment_reference||"—")}</small><small>Paid from: ${esc(o.paid_from_number||"—")}</small><small>PIN: ${esc(o.pin_status||"not issued")}</small></div>
      ${statusPill(o.status)}
      <div class="order-actions">${o.proof_path?`<button class="action-btn proof" data-proof="${esc(o.id)}">View receipt</button>`:""}${canReview?`<button class="action-btn approve" data-review="approved" data-id="${esc(o.id)}">Approve</button><button class="action-btn reject" data-review="rejected" data-id="${esc(o.id)}">Reject</button><button class="action-btn" data-review="more_info_required" data-id="${esc(o.id)}">Need info</button>`:""}${canIssue?`<button class="action-btn pin" data-issue-pin="${esc(o.id)}">Issue PIN</button>`:""}${o.admin_note?`<small class="admin-note">Note: ${esc(o.admin_note)}</small>`:""}</div>
    </article>`;
  }
  function renderOrders(){
    const term=$("orderSearch").value.trim().toLowerCase(), status=$("statusFilter").value;
    const list=orders.filter(o=>(status==="all"||o.status===status)&&(!term||[o.user_email,o.payment_reference,o.id,o.product_name,o.delivery_contact].join(" ").toLowerCase().includes(term)));
    $("orderCount").textContent=`Showing ${list.length} of ${orders.length} payment order(s)`;
    $("orderRows").innerHTML=list.length?list.map(orderCard).join(""):'<div class="empty-state">No payment orders match your search or filter.</div>';
  }
  function renderRecent(){
    const list=[...orders].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,5);
    $("recentOrders").innerHTML=list.length?list.map(o=>`<div class="recent-item"><div class="recent-customer"><b>${esc(o.user_email||"Customer")}</b><small>${esc(o.payment_reference||"No payment reference")}</small></div><div class="recent-purchase"><b>${esc(o.product_name||"Coin purchase")}</b><small>${coins(o.coins_amount)} coins · ${money(o.price_amount,o.currency)}</small></div>${statusPill(o.status)}<span class="recent-date">${when(o.created_at)}</span></div>`).join(""):'<div class="empty-state">No payment activity has been submitted yet.</div>';
  }
  function renderTools(tools){
    $("toolCount").textContent=`${tools.length} tools`;
    $("toolRows").innerHTML=tools.length?tools.map(t=>`<article class="tool-card"><div class="tool-card-top"><h3>${esc(t.name)}</h3><span class="tool-state ${t.is_active?"":"inactive"}">${t.is_active?"ACTIVE":"INACTIVE"}</span></div><p>${esc(t.description||"Developer utility")}</p><small>${coins(t.coin_price)} coins · ${coins(t.duration_days)} days access</small></article>`).join(""):'<div class="empty-state">No developer tools have been added to the catalogue.</div>';
  }
  async function reviewOrder(orderId,decision){
    const label={approved:"approve this payment",rejected:"reject this payment",more_info_required:"request more information"}[decision];
    if(!confirm(`Are you sure you want to ${label}?`))return;
    const note=prompt("Optional administrator note:","");
    const buttons=[...document.querySelectorAll(`[data-id="${CSS.escape(orderId)}"]`)];buttons.forEach(b=>b.disabled=true);
    try{const {data,error}=await supabase.rpc("wallet_admin_review_coin_order",{p_order_id:orderId,p_decision:decision,p_admin_note:note||null});if(error)throw error;if(!data?.success)throw new Error(data?.message||"The order could not be updated.");toast(`Payment ${decision.replaceAll("_"," ")}.`);await loadDashboard();}
    catch(error){toast(error.message||"Payment review failed.");buttons.forEach(b=>b.disabled=false);}
  }
  async function issuePin(orderId){
    if(!confirm("Issue a 30-day access PIN for this approved purchase? The PIN will only be shown once."))return;
    const button=document.querySelector(`[data-issue-pin="${CSS.escape(orderId)}"]`);if(button){button.disabled=true;button.textContent="Creating…";}
    try{const {data,error}=await supabase.rpc("wallet_admin_issue_pin",{p_order_id:orderId,p_valid_days:30});if(error)throw error;if(!data?.success||!data?.pin)throw new Error(data?.message||"PIN generation failed.");$("generatedPin").textContent=data.pin;$("pinExpiry").textContent=`Expires ${when(data.expires_at)} · deliver manually to the verified customer.`;$("pinModal").classList.remove("hidden");await loadDashboard();}
    catch(error){toast(error.message||"Could not issue the PIN.");if(button){button.disabled=false;button.textContent="Issue PIN";}}
  }
  async function viewProof(orderId){
    const order=orders.find(o=>o.id===orderId);if(!order?.proof_path)return;
    try{const {data,error}=await supabase.storage.from("payment-evidence").createSignedUrl(order.proof_path,900);if(error)throw error;if(!data?.signedUrl)throw new Error("A temporary receipt link could not be created.");window.open(data.signedUrl,"_blank","noopener,noreferrer");}
    catch(error){toast(error.message||"Unable to open payment evidence.");}
  }
  function exportOrders(){
    const term=$("orderSearch").value.trim().toLowerCase(),status=$("statusFilter").value;
    const rows=orders.filter(o=>(status==="all"||o.status===status)&&(!term||[o.user_email,o.payment_reference,o.id,o.product_name,o.delivery_contact].join(" ").toLowerCase().includes(term)));
    const fields=["id","user_email","product_name","coins_amount","price_amount","currency","payment_method","payment_reference","paid_from_number","status","pin_status","created_at"];
    const quote=v=>`"${String(v??"").replaceAll('"','""')}"`;
    const csv=[fields.join(","),...rows.map(row=>fields.map(field=>quote(row[field])).join(","))].join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="devtoolbox-payment-orders.csv";a.click();URL.revokeObjectURL(url);
  }
  async function signOut(){await supabase.auth.signOut();location.replace("index.html");}
  function setActiveSection(id){
    const name={overview:"Overview",orders:"Payment orders",tools:"Tool catalogue"}[id]||"Overview";
    $("breadcrumbCurrent").textContent=name;
    document.querySelectorAll("[data-nav]").forEach(link=>link.classList.toggle("active",link.dataset.nav===id));
  }
  document.addEventListener("click",event=>{
    const nav=event.target.closest("[data-nav]");if(nav){const id=nav.dataset.nav;setActiveSection(id);}
    const review=event.target.closest("[data-review]");if(review){reviewOrder(review.dataset.id,review.dataset.review);return;}
    const pin=event.target.closest("[data-issue-pin]");if(pin){issuePin(pin.dataset.issuePin);return;}
    const proof=event.target.closest("[data-proof]");if(proof){viewProof(proof.dataset.proof);return;}
  });
  const observer=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible)setActiveSection(visible.target.id);},{rootMargin:"-20% 0px -60% 0px",threshold:[0,.2,.5]});
  document.querySelectorAll(".page-section").forEach(section=>observer.observe(section));
  $("orderSearch").addEventListener("input",renderOrders);$("statusFilter").addEventListener("change",renderOrders);
  $("refreshBtn").addEventListener("click",()=>loadDashboard().catch(e=>showError(e.message||"Unable to refresh the dashboard.")));
  $("exportBtn").addEventListener("click",exportOrders);$("logoutBtn")?.addEventListener("click",signOut);$("topLogout").addEventListener("click",signOut);$("sidebarLogout").addEventListener("click",signOut);
  $("mobileMore").addEventListener("click",()=>{if(confirm("Sign out of the administrator workspace?"))signOut();});
  $("closePinModal").addEventListener("click",()=>$ ("pinModal").classList.add("hidden"));
  $("pinModal").addEventListener("click",e=>{if(e.target===$("pinModal"))$("pinModal").classList.add("hidden");});
  $("copyPinBtn").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("generatedPin").textContent);toast("PIN copied. Deliver it securely.");}catch{toast("Copy unavailable. Select and copy the PIN manually.");}});
  loadDashboard().catch(error=>showError(error.message||"Unable to load the administrator workspace."));
})();
