/* DevToolbox Community Dashboard V2 — Supabase inbox, wallet and device push settings. */
(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const MEDIA_BUCKET="community-media";
const VAPID_PUBLIC_KEY="BLabBYt98iXZZWBw9xAr3ZHSS9zXrw1NZPzmqgp8GVQKZ549HZaewTFFE1PQYCkPGkxhzg8vBxL-w6xIrbp02zk";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=v=>(String(v||"Member").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("")||"M").toUpperCase();
const state={user:null,tab:sessionStorage.getItem("community-home-tab")||"all",query:"",conversations:[],members:[],readIds:new Set(),settings:new Map(),pinned:loadPinned(),selected:new Set(),channel:null,refreshTimer:null,refreshing:false,pushSubscription:null};
function loadPinned(){try{return new Set(JSON.parse(localStorage.getItem("community-pinned")||"[]"))}catch(_){return new Set()}}
function toast(s){const el=$("homeToast");el.textContent=s;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),2600)}
async function signedUrl(path){if(!path)return null;const {data,error}=await db.storage.from(MEDIA_BUCKET).createSignedUrl(path,3600);return error?null:data?.signedUrl||null}
function timeLabel(v){if(!v)return"";const d=new Date(v),now=new Date();if(!Number.isFinite(d.getTime()))return"";if(d.toDateString()===now.toDateString())return d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});const y=new Date(now);y.setDate(y.getDate()-1);if(d.toDateString()===y.toDateString())return"Yesterday";return d.toLocaleDateString([],{month:"short",day:"numeric"})}
function avatar(name,url){return `<span class="row-avatar">${url?`<img src="${esc(url)}" alt="" loading="lazy">`:esc(initials(name))}</span>`}
async function authenticate(){const {data,error}=await db.auth.getSession();if(error)throw error;if(!data.session?.user){location.replace("/index.html");return false}state.user=data.session.user;return true}

async function loadMembers(){
 const {data,error}=await db.from("community_profiles").select("id,username,display_name,avatar_path,updated_at").eq("discoverable",true).neq("id",state.user.id).order("updated_at",{ascending:false}).limit(100);
 if(error)throw error;
 state.members=await Promise.all((data||[]).map(async p=>({...p,avatarUrl:await signedUrl(p.avatar_path)})));
}
async function loadConversations(){
 const {data:participantData,error:participantError}=await db.from("community_participants").select("conversation_id").eq("user_id",state.user.id);
 if(participantError)throw participantError;
 const ids=[...new Set((participantData||[]).map(x=>x.conversation_id))];
 if(!ids.length){state.conversations=[];state.readIds=new Set();state.settings=new Map();return}
 const [cr,mr,rr,sr]=await Promise.all([
  db.from("community_conversations").select("id,kind,title,last_message_at,is_public,group_avatar_path").in("id",ids).order("last_message_at",{ascending:false,nullsFirst:false}).limit(150),
  db.from("community_messages").select("id,conversation_id,sender_id,body,message_type,created_at,deleted_at").in("conversation_id",ids).is("deleted_at",null).order("created_at",{ascending:false}).limit(600),
  db.from("community_message_reads").select("message_id").eq("user_id",state.user.id),
  db.from("community_chat_user_settings").select("conversation_id,muted_until").eq("user_id",state.user.id)
 ]);
 for(const r of [cr,mr,rr,sr])if(r.error)throw r.error;
 state.readIds=new Set((rr.data||[]).map(x=>x.message_id));
 state.settings=new Map((sr.data||[]).map(x=>[x.conversation_id,x]));
 const latest=new Map(),unread=new Map(),profileIds=new Set();
 for(const m of mr.data||[]){if(!latest.has(m.conversation_id))latest.set(m.conversation_id,m);if(m.sender_id!==state.user.id){profileIds.add(m.sender_id);if(!state.readIds.has(m.id))unread.set(m.conversation_id,(unread.get(m.conversation_id)||0)+1)}}
 const rows=cr.data||[],directIds=rows.filter(x=>x.kind!=="group").map(x=>x.id);
 let peers=[];
 if(directIds.length){const r=await db.from("community_participants").select("conversation_id,user_id").in("conversation_id",directIds).neq("user_id",state.user.id);if(r.error)throw r.error;peers=r.data||[]}
 const peerByConv=new Map(peers.map(x=>[x.conversation_id,x.user_id]));peers.forEach(x=>profileIds.add(x.user_id));
 let profiles=[];
 if(profileIds.size){const r=await db.from("community_profiles").select("id,display_name,username,avatar_path").in("id",[...profileIds]);if(r.error)throw r.error;profiles=r.data||[]}
 const profileById=new Map(profiles.map(x=>[x.id,x]));
 const next=await Promise.all(rows.map(async c=>{
  const last=latest.get(c.id)||null;if(c.kind==="group"&&!last&&!c.last_message_at)return null;
  const group=c.kind==="group",peer=group?null:profileById.get(peerByConv.get(c.id));
  const name=group?(c.title||"Developer group"):(peer?.display_name||peer?.username||"Community member");
  const sender=last&&last.sender_id!==state.user.id?profileById.get(last.sender_id):null;
  const preview=!last?"Start a conversation":last.message_type==="text"?(last.body||"Message"):last.message_type==="image"?"Shared a photo":last.message_type==="video"?"Shared a video":last.message_type==="audio"?"Sent a voice note":"Shared an attachment";
  const mutedUntil=state.settings.get(c.id)?.muted_until;
  return{id:c.id,type:group?"group":"chat",name,avatarUrl:await signedUrl(group?c.group_avatar_path:peer?.avatar_path),muted:!!mutedUntil&&new Date(mutedUntil)>new Date(),lastSender:!last?"":last.sender_id===state.user.id?"You":sender?.display_name||sender?.username||"Member",lastMessage:preview,lastMessageAt:last?.created_at||c.last_message_at||null,unreadCount:unread.get(c.id)||0};
 }));
 state.conversations=next.filter(Boolean).sort((a,b)=>Number(state.pinned.has(b.id))-Number(state.pinned.has(a.id))||new Date(b.lastMessageAt||0)-new Date(a.lastMessageAt||0));
}
async function loadBalance(){const {data,error}=await db.rpc("wallet_get_my_balance");if(error)throw error;const n=Number(data?.balance_available??data?.balance??0);$("coinBalance").textContent=Number.isFinite(n)?n.toLocaleString():"0"}

function currentRows(){
 const q=state.query.trim().toLowerCase();
 if(state.tab==="members")return state.members.filter(m=>(m.username||"").toLowerCase().includes(q)||(m.display_name||"").toLowerCase().includes(q)).map(m=>({kind:"member",id:m.id,name:m.display_name||m.username||"Developer",username:m.username,avatarUrl:m.avatarUrl}));
 return state.conversations.filter(c=>(state.tab==="all"||(state.tab==="chats"&&c.type==="chat")||(state.tab==="groups"&&c.type==="group"))&&c.name.toLowerCase().includes(q)).map(c=>({kind:"conversation",...c}));
}
function updateCounts(){const chats=state.conversations.filter(x=>x.type==="chat").length,groups=state.conversations.filter(x=>x.type==="group").length;$("countAll").textContent=state.conversations.length;$("countMembers").textContent=state.members.length;$("countChats").textContent=chats;$("countGroups").textContent=groups;const total=state.conversations.reduce((n,x)=>n+x.unreadCount,0);$("totalUnread").hidden=total<1;$("totalUnread").textContent=total>99?"99+":String(total)}
function render(){
 updateCounts();$("clearSearch").hidden=!state.query;$("selectionStrip").hidden=!state.selected.size;$("selectionCount").textContent=`${state.selected.size} selected`;
 $("listHeading").textContent=({all:"Your conversations",members:"Developers on DevToolbox",chats:"Direct conversations",groups:"Your group spaces"})[state.tab]||"Your conversations";
 const rows=currentRows();
 if(!rows.length){const people=state.tab==="members";$("homeList").innerHTML=`<div class="empty-state"><span class="empty-icon"><span class="material-symbols-rounded">${people?"person_search":"forum"}</span></span><strong>${people?"No developers found":"Your space is ready"}</strong><p>${people?"Try another name or username. Only registered, discoverable members appear here.":"Start a conversation with a developer or create a group space."}</p></div>`;return}
 $("homeList").innerHTML=rows.map(item=>{
  const selected=state.selected.has(item.id),pinned=state.pinned.has(item.id),check=state.selected.size?`<span class="selection-check">${selected?'<span class="material-symbols-rounded">check</span>':""}</span>`:"";
  if(item.kind==="member")return `<button class="list-row member-row ${selected?"selected":""}" type="button" data-member="${esc(item.id)}" data-selectable="true">${check}${avatar(item.name,item.avatarUrl)}<span class="row-copy"><span class="row-title">${esc(item.name)}</span><span class="row-preview">@${esc(item.username||"developer")} · Registered member</span></span><span class="material-symbols-rounded row-open-icon">chat_bubble_outline</span></button>`;
  const unread=item.unreadCount||0;
  return `<button class="list-row ${selected?"selected":""}" type="button" data-open-type="${item.type}" data-id="${esc(item.id)}" data-selectable="true">${check}${avatar(item.name,item.avatarUrl)}<span class="row-copy"><span class="row-title-line"><span class="row-title">${esc(item.name)}</span>${pinned?'<span class="material-symbols-rounded pinned-mark">push_pin</span>':""}${item.muted?'<span class="material-symbols-rounded mute-icon">notifications_off</span>':""}</span><span class="row-preview">${item.lastSender?`<strong>${esc(item.lastSender)}:</strong> `:""}${esc(item.lastMessage||"")}</span></span><span class="row-meta"><time class="row-time">${esc(timeLabel(item.lastMessageAt))}</time>${unread?`<span class="unread-badge">${unread>999?"999+":unread}</span>`:""}</span></button>`;
 }).join("");
}
function setTab(tab){state.tab=tab;sessionStorage.setItem("community-home-tab",tab);state.selected.clear();document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));render()}
function openConversation(id,type){sessionStorage.setItem("community-home-tab",state.tab);location.href=type==="group"?`/group-room.html?id=${encodeURIComponent(id)}&return=community.html`:`/chats.html?conversation=${encodeURIComponent(id)}&return=community.html`}
async function startDirect(id){const {data,error}=await db.rpc("community_start_direct_chat",{target_user_id:id});if(error)throw error;const cid=typeof data==="string"?data:data?.conversation_id||data?.id;if(!cid)throw Error("The server did not return a conversation ID.");sessionStorage.setItem("community-home-tab","members");location.href=`/chats.html?conversation=${encodeURIComponent(cid)}&return=community.html`}
function pinSelected(){state.selected.forEach(id=>state.pinned.add(id));localStorage.setItem("community-pinned",JSON.stringify([...state.pinned]));state.selected.clear();render();toast("Pinned to the top of your Community.")}

function closePushPanel(){$("pushPanel").hidden=true;$("pushButton").setAttribute("aria-expanded","false")}
function openPushPanel(){$("pushPanel").hidden=false;$("pushButton").setAttribute("aria-expanded","true");refreshPushStatus()}
function setPushStatus(text,enabled=false){$("pushStatus").textContent=text;$("enablePush").hidden=enabled;$("disablePush").hidden=!enabled;$("pushIndicator").hidden=!enabled}
function keyBytes(v){const pad="=".repeat((4-v.length%4)%4),raw=atob((v+pad).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function swReady(){if(!("serviceWorker"in navigator))throw Error("This browser does not support background notifications.");await navigator.serviceWorker.register("/sw.js",{scope:"/"});return navigator.serviceWorker.ready}
async function refreshPushStatus(){
 try{
  if(!("Notification"in window)||!("PushManager"in window)){setPushStatus("Push alerts are not supported in this browser. Try Chrome on Android.");return}
  if(Notification.permission==="denied"){setPushStatus("Notifications are blocked by browser settings. Allow them in site settings to continue.");return}
  const reg=await swReady();state.pushSubscription=await reg.pushManager.getSubscription();
  setPushStatus(state.pushSubscription?"Phone notifications are enabled on this device.":"Phone notifications are currently off on this device.",!!state.pushSubscription);
 }catch(e){setPushStatus(e.message||"Could not check this device's notification status.")}
}
async function enablePush(){
 const button=$("enablePush");button.disabled=true;button.textContent="Enabling…";
 try{
  const {data,error:userError}=await db.auth.getUser();if(userError)throw userError;if(!data.user)throw Error("Sign in before enabling phone notifications.");
  if(!("Notification"in window)||!("PushManager"in window))throw Error("This browser does not support Web Push. Use Chrome on Android over HTTPS.");
  if(Notification.permission==="denied")throw Error("Notifications are blocked in browser settings. Allow them for this site, then try again.");
  const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();if(permission!=="granted")throw Error("Notification permission was not granted.");
  const reg=await swReady();let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(VAPID_PUBLIC_KEY)});
  const payload=sub.toJSON();if(!payload.endpoint||!payload.keys?.p256dh||!payload.keys?.auth)throw Error("The browser returned an incomplete push subscription.");
  const {error}=await db.from("community_push_subscriptions").upsert({user_id:data.user.id,endpoint:payload.endpoint,p256dh:payload.keys.p256dh,auth:payload.keys.auth,updated_at:new Date().toISOString()},{onConflict:"endpoint"});
  if(error)throw error;state.pushSubscription=sub;setPushStatus("Phone notifications are enabled on this device.",true);toast("Phone notifications enabled.");
 }catch(e){setPushStatus(e.message||"Could not enable phone notifications.");toast(e.message||"Could not enable notifications.")}
 finally{button.disabled=false;button.textContent="Enable notifications"}
}
async function disablePush(){
 const button=$("disablePush");button.disabled=true;button.textContent="Turning off…";
 try{
  const {data,error:userError}=await db.auth.getUser();if(userError)throw userError;if(!data.user)throw Error("Sign in to manage phone notifications.");
  const reg=await swReady(),sub=await reg.pushManager.getSubscription();
  if(sub){const {error}=await db.from("community_push_subscriptions").delete().eq("user_id",data.user.id).eq("endpoint",sub.endpoint);if(error)throw error;await sub.unsubscribe()}
  state.pushSubscription=null;setPushStatus("Phone notifications are off on this device.");toast("Phone notifications turned off.");
 }catch(e){setPushStatus(e.message||"Could not turn off phone notifications.");toast(e.message||"Could not turn off notifications.")}
 finally{button.disabled=false;button.textContent="Turn off on this device"}
}

async function refresh({initial=false,balance=false}={}){
 if(state.refreshing||!state.user)return;state.refreshing=true;$("homeList").setAttribute("aria-busy","true");
 try{const results=await Promise.allSettled([loadMembers(),loadConversations()]);const failed=results.find(x=>x.status==="rejected");if(failed)throw failed.reason;if(balance)await loadBalance().catch(e=>{console.warn("Wallet balance:",e);$("coinBalance").textContent="—"});render();$("syncLabel").textContent="LIVE SYNC"}
 catch(e){console.error("Community sync:",e);$("syncLabel").textContent="SYNC ISSUE";if(initial)$("homeList").innerHTML=`<div class="error-state">${esc(e.message||"Could not load Community. Check your connection and try again.")}</div>`;else toast("Community could not sync. It will retry when your connection returns.")}
 finally{state.refreshing=false;$("homeList").setAttribute("aria-busy","false")}
}
function scheduleRefresh(){clearTimeout(state.refreshTimer);state.refreshTimer=setTimeout(()=>refresh(),260)}
function bind(){
 $("filterTabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(b)setTab(b.dataset.tab)});
 $("homeSearch").addEventListener("input",e=>{state.query=e.target.value;render()});
 $("clearSearch").addEventListener("click",()=>{$("homeSearch").value="";state.query="";render();$("homeSearch").focus()});
 document.addEventListener("keydown",e=>{if(e.key==="/"&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName||"")){e.preventDefault();$("homeSearch").focus()}if(e.key==="Escape"){closePushPanel();$("menuPopover").hidden=true;$("sheetScrim").hidden=true}});
 let pressTimer=null,longPressed=false;
 $("homeList").addEventListener("pointerdown",e=>{const row=e.target.closest("[data-selectable]");if(!row)return;longPressed=false;clearTimeout(pressTimer);pressTimer=setTimeout(()=>{longPressed=true;const id=row.dataset.member||row.dataset.id;state.selected.has(id)?state.selected.delete(id):state.selected.add(id);render();if(navigator.vibrate)navigator.vibrate(18)},470)});
 ["pointerup","pointerleave","pointercancel"].forEach(t=>$("homeList").addEventListener(t,()=>clearTimeout(pressTimer)));
 $("homeList").addEventListener("click",e=>{const row=e.target.closest("[data-selectable]");if(!row)return;const id=row.dataset.member||row.dataset.id;if(longPressed){longPressed=false;return}if(state.selected.size){state.selected.has(id)?state.selected.delete(id):state.selected.add(id);render();return}if(row.dataset.member)startDirect(id).catch(err=>toast(err.message));else openConversation(id,row.dataset.openType)});
 $("newChatButton").addEventListener("click",()=>$("sheetScrim").hidden=false);$("sheetCancel").addEventListener("click",()=>$("sheetScrim").hidden=true);
 $("sheetScrim").addEventListener("click",e=>{if(e.target===$("sheetScrim"))$("sheetScrim").hidden=true});
 $("sheetNewChat").addEventListener("click",()=>{$("sheetScrim").hidden=true;$("homeSearch").value="";state.query="";setTab("members")});
 $("menuButton").addEventListener("click",()=>{const m=$("menuPopover");m.hidden=!m.hidden;$("menuButton").setAttribute("aria-expanded",String(!m.hidden));if(!m.hidden)closePushPanel()});
 $("signOutButton").addEventListener("click",async()=>{const {error}=await db.auth.signOut();if(error)toast(error.message);else location.replace("/index.html")});
 $("pushButton").addEventListener("click",()=>{$("pushPanel").hidden?openPushPanel():closePushPanel();$("menuPopover").hidden=true});
 $("enablePush").addEventListener("click",enablePush);$("disablePush").addEventListener("click",disablePush);
 $("selectionPinButton").addEventListener("click",pinSelected);$("clearSelection").addEventListener("click",()=>{state.selected.clear();render()});
 document.addEventListener("click",e=>{if(!e.target.closest("#pushPanel")&&!e.target.closest("#pushButton"))closePushPanel();if(!e.target.closest("#menuPopover")&&!e.target.closest("#menuButton")){$("menuPopover").hidden=true;$("menuButton").setAttribute("aria-expanded","false")}});
}
function subscribeRealtime(){
 state.channel=db.channel(`community-home-${state.user.id}`)
 .on("postgres_changes",{event:"*",schema:"public",table:"community_messages"},scheduleRefresh)
 .on("postgres_changes",{event:"*",schema:"public",table:"community_participants",filter:`user_id=eq.${state.user.id}`},scheduleRefresh)
 .on("postgres_changes",{event:"*",schema:"public",table:"community_profiles"},scheduleRefresh)
 .subscribe(status=>{if(status==="SUBSCRIBED")$("syncLabel").textContent="LIVE SYNC";if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")$("syncLabel").textContent="RECONNECTING"});
}
async function boot(){
 if(!await authenticate())return;bind();await refresh({initial:true,balance:true});subscribeRealtime();refreshPushStatus();
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh({balance:true})});
 window.addEventListener("focus",()=>refresh({balance:true}));window.addEventListener("online",()=>refresh({balance:true}));
 // Refresh only the balance periodically; the inbox itself is Realtime-driven.
 window.setInterval(()=>{if(!document.hidden)loadBalance().catch(e=>console.warn("Wallet balance refresh:",e))},90000);
 db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("/index.html")});
}
document.addEventListener("DOMContentLoaded",()=>boot().catch(e=>{$("homeList").innerHTML=`<div class="error-state">${esc(e.message||"Could not open Community. Please try again.")}</div>`;console.error("Community boot:",e)}));
window.addEventListener("pagehide",()=>{clearTimeout(state.refreshTimer);if(state.channel)db.removeChannel(state.channel)});
})();