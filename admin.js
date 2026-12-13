(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const when = value => value ? new Date(value).toLocaleString([], {dateStyle:"medium",timeStyle:"short"}) : "—";
  const coins = value => Number(value || 0).toLocaleString();
  const money = (amount,currency) => { try{return new Intl.NumberFormat(undefined,{style:"currency",currency}).format(Number(amount||0));}catch{return `${currency||""} ${amount||0}`;} };
  let orders = [];
  let toastTimer;

  function toast(message){const el=$("adminToast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3200);}
  function showError(message){const el=$("accessError");el.textContent=message;el.classList.remove("hidden");}
  function hideError(){$("accessError").classList.add("hidden");}

  async function requireAdmin(){
    const {data:{session},error}=await supabase.auth.getSession();
    if(error)throw error;
    if(!session){location.replace("index.html");return null;}
    $("adminEmail").textContent=session.user.email||"Signed-in administrator";
    const {data,error:adminError}=await supabase.rpc("payment_is_admin",{p_user_id:session.user.id});
    if(adminError)throw adminError;
    if(data!==true)throw new Error("This account is not registered as a DevToolbox administrator. Sign in with the account listed in the payment_admins table.");
    return session.user;
  }

  async function loadDashboard(){
    hideError();
    const user=await requireAdmin();
    if(!user)return;
    const [orderResult,toolResult]=await Promise.all([
      supabase.rpc("wallet_admin_list_coin_orders_v2"),
      supabase.from("tools").select("id,name,description,coin_price,duration_days,is_active").order("sort_order")
    ]);
    if(orderResult.error)throw orderResult.error;
    if(toolResult.error)throw toolResult.error;
    orders=orderResult.data||[];
    renderOrders();
    renderMetrics();
    renderTools(toolResult.data||[]);
  }

  function renderMetrics(){
    $("metricTotal").textContent=coins(orders.length);
    $("metricPending").textContent=coins(orders.filter(o=>["pending","more_info_required"].includes(o.status)).length);
    $("metricApproved").textContent=coins(orders.filter(o=>o.status==="approved").length);
    $("metricRejected").textContent=coins(orders.filter(o=>o.status==="rejected").length);
  }

  function filteredOrders(){
    const term=$("orderSearch").value.trim().toLowerCase();
    const status=$("statusFilter").value;
    return orders.filter(o=>{
      const matchesStatus=status==="all"||o.status===status;
      const haystack=[o.user_email,o.payment_reference,o.id,o.product_name,o.delivery_contact].join(" ").toLowerCase();
      return matchesStatus&&(!term||haystack.includes(term));
    });
  }

  function renderOrders(){
    const list=filteredOrders();
    $("orderCount").textContent=`Showing ${list.length} of ${orders.length} order(s)`;
    if(!list.length){$("orderRows").innerHTML='<tr><td colspan="6" class="admin-empty">No payment orders match this filter.</td></tr>';return;}
    $("orderRows").innerHTML=list.map(o=>{
      const statusClass=`status-${o.status}`;
      const canReview=["pending","more_info_required"].includes(o.status);
      const canIssue=o.status==="approved"&&o.pin_status!=="issued";
      return `<tr>
        <td><div class="admin-customer"><b>${esc(o.user_email||"Customer")}</b><small>${esc(o.user_id)}</small><small>Delivery: ${esc(o.delivery_contact||"Not supplied")} (${esc(o.pin_delivery||"—")})</small></div></td>
        <td><div class="admin-purchase"><b>${esc(o.product_name)}</b><small>${coins(o.coins_amount)} coins</small><small>${money(o.price_amount,o.currency)}</small><small>Order: ${esc(o.id.slice(0,8))}…</small></div></td>
        <td><div class="admin-payment"><strong>${esc((o.payment_method||"—").toUpperCase())}</strong><small>Ref: ${esc(o.payment_reference||"—")}</small><small>Paid from: ${esc(o.paid_from_number||"—")}</small><small>PIN: ${esc(o.pin_status||"not_issued")}</small></div></td>
        <td><span class="admin-status ${statusClass}">${esc(o.status.replaceAll("_"," "))}</span></td>
        <td>${when(o.created_at)}</td>
        <td><div class="admin-actions">
          ${o.proof_path?`<button class="admin-action proof" data-proof="${esc(o.id)}">View proof</button>`:""}
          ${canReview?`<button class="admin-action approve" data-review="approved" data-id="${esc(o.id)}">Approve</button><button class="admin-action reject" data-review="rejected" data-id="${esc(o.id)}">Reject</button><button class="admin-action" data-review="more_info_required" data-id="${esc(o.id)}">Need info</button>`:""}
          ${canIssue?`<button class="admin-action pin" data-issue-pin="${esc(o.id)}">Issue PIN</button>`:""}
          ${o.admin_note?`<small>Note: ${esc(o.admin_note)}</small>`:""}
        </div></td></tr>`;
    }).join("");
  }

  function renderTools(tools){
    $("toolRows").innerHTML=tools.length?tools.map(t=>`<article class="admin-tool-card"><b>${esc(t.name)} ${t.is_active?"":"· INACTIVE"}</b><p>${esc(t.description||"Developer tool")}</p><small>${coins(t.coin_price)} coins · ${coins(t.duration_days)} days</small></article>`).join(""):'<div class="admin-empty">No tools have been added yet.</div>';
  }

  async function reviewOrder(orderId,decision){
    const labels={approved:"approve this payment",rejected:"reject this payment",more_info_required:"request more information"};
    if(!confirm(`Are you sure you want to ${labels[decision]}?`))return;
    const note=prompt("Optional note for the customer (leave blank if none):","");
    const buttons=[...document.querySelectorAll(`[data-id="${CSS.escape(orderId)}"]`)];buttons.forEach(b=>b.disabled=true);
    try{
      const {data,error}=await supabase.rpc("wallet_admin_review_coin_order",{p_order_id:orderId,p_decision:decision,p_admin_note:note||null});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.message||"The order could not be updated.");
      toast(`Order ${decision.replaceAll("_"," ")}.`);
      await loadDashboard();
    }catch(error){toast(error.message||"Review failed.");buttons.forEach(b=>b.disabled=false);}
  }

  async function issuePin(orderId){
    if(!confirm("Issue a 30-day access PIN for this approved order? The PIN will be displayed once."))return;
    const button=document.querySelector(`[data-issue-pin="${CSS.escape(orderId)}"]`);if(button){button.disabled=true;button.textContent="Generating…";}
    try{
      const {data,error}=await supabase.rpc("wallet_admin_issue_pin",{p_order_id:orderId,p_valid_days:30});
      if(error)throw error;
      if(!data?.success||!data?.pin)throw new Error(data?.message||"PIN generation failed.");
      $("generatedPin").textContent=data.pin;
      $("pinExpiry").textContent=`Expires: ${when(data.expires_at)} · Deliver this PIN manually to the customer.`;
      $("pinModal").classList.remove("hidden");
      await loadDashboard();
    }catch(error){toast(error.message||"Could not issue PIN.");if(button){button.disabled=false;button.textContent="Issue PIN";}}
  }

  async function viewProof(orderId){
    const order=orders.find(o=>o.id===orderId);if(!order?.proof_path)return;
    try{
      const {data,error}=await supabase.storage.from("payment-evidence").createSignedUrl(order.proof_path,900);
      if(error)throw error;
      if(!data?.signedUrl)throw new Error("A temporary proof link could not be created.");
      window.open(data.signedUrl,"_blank","noopener,noreferrer");
    }catch(error){toast(error.message||"Unable to open payment evidence.");}
  }

  function exportOrders(){
    const rows=filteredOrders();
    const fields=["id","user_email","product_name","coins_amount","price_amount","currency","payment_method","payment_reference","paid_from_number","status","pin_status","created_at"];
    const quote=value=>`"${String(value??"").replaceAll('"','""')}"`;
    const csv=[fields.join(","),...rows.map(row=>fields.map(field=>quote(row[field])).join(","))].join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="devtoolbox-payment-orders.csv";a.click();URL.revokeObjectURL(url);
  }

  async function signOut(){await supabase.auth.signOut();location.replace("index.html");}

  document.addEventListener("click",event=>{
    const review=event.target.closest("[data-review]");if(review){reviewOrder(review.dataset.id,review.dataset.review);return;}
    const pin=event.target.closest("[data-issue-pin]");if(pin){issuePin(pin.dataset.issuePin);return;}
    const proof=event.target.closest("[data-proof]");if(proof){viewProof(proof.dataset.proof);return;}
  });
  $("orderSearch").addEventListener("input",renderOrders);
  $("statusFilter").addEventListener("change",renderOrders);
  $("refreshBtn").addEventListener("click",()=>loadDashboard().catch(e=>showError(e.message)));
  $("logoutBtn").addEventListener("click",signOut);
  $("closePinModal").addEventListener("click",()=>$("pinModal").classList.add("hidden"));
  $("pinModal").addEventListener("click",e=>{if(e.target===$("pinModal"))$("pinModal").classList.add("hidden");});
  $("copyPinBtn").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("generatedPin").textContent);toast("PIN copied. Deliver it securely.");}catch{toast("Copy unavailable. Select and copy the PIN manually.");}});
  const exportButton=document.createElement("button");exportButton.className="admin-btn secondary";exportButton.textContent="Export CSV";exportButton.addEventListener("click",exportOrders);$("refreshBtn").before(exportButton);

  loadDashboard().catch(error=>showError(error.message||"Unable to load the admin dashboard."));
})();
