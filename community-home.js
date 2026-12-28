(()=>{"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const BUCKET="community-media";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=s=>(String(s||"M").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("")||"M").toUpperCase();
const state={user:null,tab:sessionStorage.getItem("community-home-tab")||"all",query:"",conversations:[],members:[],readIds:new Set(),settings:new Map(),realtime:null,refreshing:false,selected:new Set(),pressTimer:null,longPressed:false,theme:localStorage.getItem("community-theme")||"dark",pinned:new Set(JSON.parse(localStorage.getItem("community-pinned")||"[]"))};
const toast=s=>{const el=$("homeToast");el.textContent=s;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),2300)};
async function signed(path){if(!path)return null;const r=await db.storage.from(BUCKET).createSignedUrl(path,3600);return r.error?null:r.data?.signedUrl||null}
function timeLabel(value){if(!value)return"";const d=new Date(value),now=new Date();if(!Number.isFinite(d.getTime()))return"";if(d.toDateString()===now.toDateString())return d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});const y=new Date(now);y.setDate(y.getDate()-1);if(d.toDateString()===y.toDateString())return"Yesterday";return d.toLocaleDateString([],{month:"short",day:"numeric"})}
function avatar(name,url,cls="row-avatar"){return `<span class="${cls}">${url?`<img src="${esc(url)}" alt="">`:esc(initials(name))}</span>`}
async function auth(){const r=await db.auth.getSession();if(r.error)throw r.error;if(!r.data.session?.user){location.replace("index.html");return false}state.user=r.data.session.user;return true}
async function loadMembers(){
 const r=await db.from("community_profiles").select("id,username,display_name,avatar_path,updated_at").eq("discoverable",true).neq("id",state.user.id).order("updated_at",{ascending:false}).limit(100);
 if(r.error)throw r.error;
 state.members=await Promise.all((r.data||[]).map(async p=>({...p,avatarUrl:await signed(p.avatar_path)})));
}
async function loadConversations(){
 const p=await db.from("community_participants").select("conversation_id").eq("user_id",state.user.id);if(p.error)throw p.error;
 const ids=[...new Set((p.data||[]).map(x=>x.conversation_id))];if(!ids.length){state.conversations=[];return}
 const c=await db.from("community_conversations").select("id,kind,title,last_message_at,is_public,group_avatar_path").in("id",ids).order("last_message_at",{ascending:false,nullsFirst:false}).limit(150);if(c.error)throw c.error;
 const [m,reads,settings]=await Promise.all([
  db.from("community_messages").select("id,conversation_id,sender_id,body,message_type,created_at,deleted_at").in("conversation_id",ids).is("deleted_at",null).order("created_at",{ascending:false}).limit(600),
  db.from("community_message_reads").select("message_id").eq("user_id",state.user.id),
  db.from("community_chat_user_settings").select("conversation_id,muted_until").eq("user_id",state.user.id)
 ]);
 state.readIds=new Set((reads.data||[]).map(x=>x.message_id));state.settings=new Map((settings.data||[]).map(x=>[x.conversation_id,x]));
 const messages=m.error?[]:(m.data||[]),latest=new Map(),unread=new Map(),senderIds=new Set();
 for(const msg of messages){if(!latest.has(msg.conversation_id))latest.set(msg.conversation_id,msg);if(msg.sender_id!==state.user.id){senderIds.add(msg.sender_id);if(!state.readIds.has(msg.id))unread.set(msg.conversation_id,(unread.get(msg.conversation_id)||0)+1)}}
 const convRows=c.data||[],participantRows=await db.from("community_participants").select("conversation_id,user_id").in("conversation_id",convRows.filter(x=>x.kind!=="group").map(x=>x.id)).neq("user_id",state.user.id);
 const peerByConv=new Map((participantRows.data||[]).map(x=>[x.conversation_id,x.user_id]));for(const id of peerByConv.values())senderIds.add(id);
 const profileResult=senderIds.size?await db.from("community_profiles").select("id,display_name,username,avatar_path").in("id",[...senderIds]):{data:[],error:null};
 const profiles=new Map((profileResult.data||[]).map(x=>[x.id,x]));
 state.conversations=await Promise.all(convRows.map(async conv=>{
  const last=latest.get(conv.id)||null;if(conv.kind==="group"&&!last&&!conv.last_message_at)return null;
  const isGroup=conv.kind==="group",peerId=peerByConv.get(conv.id),peer=peerId?profiles.get(peerId):null;
  const title=isGroup?(conv.title||"Community group"):(peer?.display_name||peer?.username||"Member"),avatarPath=isGroup?conv.group_avatar_path:peer?.avatar_path,avatarUrl=await signed(avatarPath);
  const sender=last?(last.sender_id===state.user.id?{display_name:state.user.user_metadata?.display_name||"You"}:profiles.get(last.sender_id)):null;
  const preview=last?(last.message_type==="text"?(last.body||""):last.message_type==="image"?"Photo":last.message_type==="video"?"Video":last.message_type==="audio"?"Audio":"Attachment"):"Start a conversation";
  const mutedUntil=state.settings.get(conv.id)?.muted_until,muted=!!mutedUntil&&new Date(mutedUntil)>new Date();
  return{id:conv.id,type:isGroup?"group":"chat",name:title,avatarUrl,muted,lastSender:sender?.display_name||sender?.username||"Member",lastMessage:preview,lastMessageAt:last?.created_at||conv.last_message_at||null,unreadCount:unread.get(conv.id)||0};
 }));
 state.conversations=state.conversations.filter(Boolean).sort((a,b)=>Number(state.pinned.has(b.id))-Number(state.pinned.has(a.id))||new Date(b.lastMessageAt||0)-new Date(a.lastMessageAt||0));
}
function currentRows(){
 const q=state.query.trim().toLowerCase();
 if(state.tab==="members")return state.members.filter(m=>(m.username||"").toLowerCase().includes(q)||(m.display_name||"").toLowerCase().includes(q)).map(m=>({kind:"member",id:m.id,name:m.display_name||m.username||"Member",username:m.username,avatarUrl:m.avatarUrl}));
 return state.conversations.filter(c=>(state.tab==="all"||(state.tab==="chats"&&c.type==="chat")||(state.tab==="groups"&&c.type==="group"))&&c.name.toLowerCase().includes(q)).map(c=>({kind:"conversation",...c}));
}
function setTab(tab){state.tab=tab;sessionStorage.setItem("community-home-tab",tab);state.selected.clear();document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));render()}
function counts(){const chats=state.conversations.filter(c=>c.type==="chat").length,groups=state.conversations.filter(c=>c.type==="group").length;$("countAll").textContent=state.conversations.length;$("countMembers").textContent=state.members.length;$("countChats").textContent=chats;$("countGroups").textContent=groups;const total=state.conversations.reduce((n,c)=>n+c.unreadCount,0);$("totalUnread").hidden=total<1;$("totalUnread").textContent=total>99?"99+":String(total)}
function render(){
 counts();$("clearSearch").hidden=!state.query;
 const rows=currentRows();$("selectionStrip").hidden=!state.selected.size;$("selectionCount").textContent=`${state.selected.size} selected`;
 if(!rows.length){$("homeList").innerHTML=`<div class="empty-state">${state.tab==="members"?"No registered members match your search.":"No recent conversations here yet."}</div>`;return}
 $("homeList").innerHTML=rows.map(item=>{
  const selected=state.selected.has(item.id),pinned=state.pinned.has(item.id);
  const check=state.selected.size?`<span class="selection-check">${selected?'<span class="material-symbols-rounded">check</span>':""}</span>`:"";
  if(item.kind==="member")return `<button class="list-row member-row ${selected?"selected":""}" type="button" data-member="${esc(item.id)}" data-selectable="true">${check}${avatar(item.name,item.avatarUrl)}<span class="row-copy"><span class="row-title">@${esc(item.username||"member")}</span></span></button>`;
  const unread=item.unreadCount||0;
  return `<button class="list-row ${selected?"selected":""} ${pinned?"pinned":""}" type="button" data-open-type="${item.type}" data-id="${esc(item.id)}" data-selectable="true">${check}${avatar(item.name,item.avatarUrl)}<span class="row-copy"><span class="row-title-line"><span class="row-title">${esc(item.name)}</span>${item.muted?'<span class="material-symbols-rounded mute-icon" aria-label="Muted">notifications_off</span>':""}</span><span class="row-preview"><strong>${esc(item.lastSender||"Member")}:</strong> ${esc(item.lastMessage||"")}</span></span><span class="row-meta"><time class="row-time">${esc(timeLabel(item.lastMessageAt))}</time>${unread?`<span class="unread-badge">${unread>999?"999+":unread}</span>`:""}</span></button>`;
 }).join("");
}
function applyTheme(theme){state.theme=theme;document.documentElement.dataset.theme=theme;localStorage.setItem("community-theme",theme);$("themeLabel").textContent=theme==="dark"?"Light mode":"Dark mode";$("themeIcon").textContent=theme==="dark"?"light_mode":"dark_mode";const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==="dark"?"#101b26":"#f2f6f9"}
function openConversation(id,type){sessionStorage.setItem("community-home-tab",state.tab);location.href=type==="group"?`group-room.html?id=${encodeURIComponent(id)}&return=community.html`:`chats.html?conversation=${encodeURIComponent(id)}&return=community.html`}
async function startDirect(memberId){const r=await db.rpc("community_start_direct_chat",{target_user_id:memberId});if(r.error)throw r.error;const id=typeof r.data==="string"?r.data:r.data?.conversation_id||r.data?.id;if(!id)throw Error("The server did not return a conversation ID.");sessionStorage.setItem("community-home-tab","members");location.href=`chats.html?conversation=${encodeURIComponent(id)}&return=community.html`}
function openSheet(){$("sheetScrim").hidden=false}function closeSheet(){$("sheetScrim").hidden=true}
function toggleSelected(id){state.selected.has(id)?state.selected.delete(id):state.selected.add(id);render()}
function openContext(){if(!state.selected.size)return;$("contextTitle").textContent=state.selected.size===1?"Member actions":`${state.selected.size} selected`; $("contextScrim").hidden=false;$("menuPopover").hidden=true}
function closeContext(){$("contextScrim").hidden=true}
function selectAll(){currentRows().forEach(x=>state.selected.add(x.id));render();$("menuPopover").hidden=true;if(state.selected.size)openContext();else toast("Nothing to select")}
function handleAction(action){
 const ids=[...state.selected];
 if(action==="pin"){
  ids.forEach(id=>state.pinned.add(id));localStorage.setItem("community-pinned",JSON.stringify([...state.pinned]));state.conversations.sort((a,b)=>Number(state.pinned.has(b.id))-Number(state.pinned.has(a.id)));closeContext();state.selected.clear();render();toast("Pinned in this dashboard");
 }else{
  const labels={delete:"Deleting chats needs a confirmed server-side delete policy.",block:"Blocking needs the Community block table and policy.",report:"Reporting needs the Community report workflow.",mute:"Mute settings need a verified settings write policy.",disappearing:"Disappearing messages need a verified expiry field and server policy."};
  toast(labels[action]||"This action needs its server-side Community rules before it can be enabled.");
 }
}
function bind(){
 $("filterTabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(b)setTab(b.dataset.tab)});
 $("homeSearch").addEventListener("input",e=>{state.query=e.target.value;render()});
 $("clearSearch").addEventListener("click",()=>{$("homeSearch").value="";state.query="";render();$("homeSearch").focus()});
 $("homeList").addEventListener("pointerdown",e=>{const row=e.target.closest("[data-selectable]");if(!row)return;state.longPressed=false;clearTimeout(state.pressTimer);state.pressTimer=setTimeout(()=>{state.longPressed=true;toggleSelected(row.dataset.member||row.dataset.id);if(navigator.vibrate)navigator.vibrate(22)},480)});
 ["pointerup","pointerleave","pointercancel"].forEach(ev=>$("homeList").addEventListener(ev,()=>clearTimeout(state.pressTimer)));
 $("homeList").addEventListener("click",e=>{
  const row=e.target.closest("[data-selectable]");if(!row)return;
  const id=row.dataset.member||row.dataset.id;
  if(state.longPressed){state.longPressed=false;return}
  if(state.selected.size){toggleSelected(id);return}
  if(row.dataset.member)startDirect(id).catch(err=>toast(err.message));else openConversation(id,row.dataset.openType);
 });
 $("newChatButton").addEventListener("click",openSheet);$("sheetCancel").addEventListener("click",closeSheet);
 $("sheetScrim").addEventListener("click",e=>{if(e.target===$("sheetScrim"))closeSheet()});
 $("sheetNewChat").addEventListener("click",()=>{closeSheet();$("homeSearch").value="";state.query="";setTab("members")});
 $("menuButton").addEventListener("click",()=>{const menu=$("menuPopover");menu.hidden=!menu.hidden;$("menuButton").setAttribute("aria-expanded",String(!menu.hidden))});
 $("selectAllButton").addEventListener("click",selectAll);
 $("themeButton").addEventListener("click",()=>{applyTheme(state.theme==="dark"?"light":"dark");$("menuPopover").hidden=true});
 $("selectionMenuButton").addEventListener("click",openContext);$("clearSelection").addEventListener("click",()=>{state.selected.clear();render()});
 $("contextCancel").addEventListener("click",closeContext);$("contextScrim").addEventListener("click",e=>{if(e.target===$("contextScrim"))closeContext()});
 $("contextActions").addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(b)handleAction(b.dataset.action)});
 $("signOutButton").addEventListener("click",async()=>{const r=await db.auth.signOut();if(r.error)toast(r.error.message);else location.replace("index.html")});
 document.addEventListener("click",e=>{if(!e.target.closest("#menuButton")&&!e.target.closest("#menuPopover")){$("menuPopover").hidden=true;$("menuButton").setAttribute("aria-expanded","false")}});
}
async function refresh({initial=false}={}){if(state.refreshing||!state.user)return;state.refreshing=true;try{await Promise.all([loadMembers(),loadConversations()]);render()}catch(err){if(initial){$("homeList").innerHTML=`<div class="error-state">${esc(err.message||"Could not load Community.")}</div>`}else console.warn("Community background sync:",err)}finally{state.refreshing=false}}
function setupBackgroundSync(){
 let timer=null;const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>refresh(),45000)};
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
 window.addEventListener("online",()=>refresh());
 window.addEventListener("focus",()=>refresh());
 schedule();setInterval(()=>{if(!document.hidden)refresh()},45000);
}
async function boot(){
 applyTheme(state.theme);if(!await auth())return;bind();
 await refresh({initial:true});
 const channel=db.channel("community-home-live")
  .on("postgres_changes",{event:"*",schema:"public",table:"community_messages"},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"community_participants",filter:`user_id=eq.${state.user.id}`},()=>refresh())
  .on("postgres_changes",{event:"*",schema:"public",table:"community_profiles"},()=>refresh())
  .subscribe();
 state.realtime=channel;setupBackgroundSync();
 db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("index.html")});
}
document.addEventListener("DOMContentLoaded",()=>boot().catch(err=>{$("homeList").innerHTML=`<div class="error-state">${esc(err.message||"Could not load Community.")}</div>`;console.error(err)}));
window.addEventListener("pagehide",()=>{if(state.realtime)db.removeChannel(state.realtime)});
})();