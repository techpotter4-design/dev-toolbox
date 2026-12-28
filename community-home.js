(()=>{"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const BUCKET="community-media";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=s=>(String(s||"M").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("")||"M").toUpperCase();
const state={user:null,tab:sessionStorage.getItem("community-home-tab")||"all",query:"",conversations:[],members:[],memberMap:new Map(),readIds:new Set(),settings:new Map(),realtime:null,refreshing:false};
const toast=s=>{const el=$("homeToast");el.textContent=s;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),2300)};
async function signed(path){if(!path)return null;const r=await db.storage.from(BUCKET).createSignedUrl(path,3600);return r.error?null:r.data?.signedUrl||null}
function timeLabel(value){if(!value)return"";const d=new Date(value),now=new Date();if(!Number.isFinite(d.getTime()))return"";if(d.toDateString()===now.toDateString())return d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});const y=new Date(now);y.setDate(y.getDate()-1);if(d.toDateString()===y.toDateString())return"Yesterday";return d.toLocaleDateString([],{month:"short",day:"numeric"})}
function avatar(name,url,cls="row-avatar"){return `<span class="${cls}">${url?`<img src="${esc(url)}" alt="">`:esc(initials(name))}</span>`}
async function auth(){const r=await db.auth.getSession();if(r.error)throw r.error;if(!r.data.session?.user){location.replace("index.html");return false}state.user=r.data.session.user;return true}
async function loadMembers(){
 const r=await db.from("community_profiles").select("id,username,display_name,avatar_path,updated_at").eq("discoverable",true).neq("id",state.user.id).order("updated_at",{ascending:false}).limit(100);
 if(r.error)throw r.error;
 const rows=r.data||[];
 state.members=await Promise.all(rows.map(async p=>({...p,avatarUrl:await signed(p.avatar_path)})));
 state.memberMap=new Map(state.members.map(m=>[m.id,m]));
}
async function loadConversations(){
 const p=await db.from("community_participants").select("conversation_id").eq("user_id",state.user.id);
 if(p.error)throw p.error;
 const ids=[...new Set((p.data||[]).map(x=>x.conversation_id))];
 if(!ids.length){state.conversations=[];return}
 const c=await db.from("community_conversations").select("id,kind,title,last_message_at,is_public,group_avatar_path").in("id",ids).order("last_message_at",{ascending:false,nullsFirst:false}).limit(150);
 if(c.error)throw c.error;
 const [m,reads,settings]=await Promise.all([
  db.from("community_messages").select("id,conversation_id,sender_id,body,message_type,created_at,deleted_at").in("conversation_id",ids).is("deleted_at",null).order("created_at",{ascending:false}).limit(600),
  db.from("community_message_reads").select("message_id").eq("user_id",state.user.id),
  db.from("community_chat_user_settings").select("conversation_id,muted_until").eq("user_id",state.user.id)
 ]);
 state.readIds=new Set((reads.data||[]).map(x=>x.message_id));
 state.settings=new Map((settings.data||[]).map(x=>[x.conversation_id,x]));
 const messages=m.error?[]:(m.data||[]);
 const latest=new Map(),unread=new Map(),senderIds=new Set();
 for(const msg of messages){
  if(!latest.has(msg.conversation_id))latest.set(msg.conversation_id,msg);
  if(msg.sender_id!==state.user.id){senderIds.add(msg.sender_id);if(!state.readIds.has(msg.id))unread.set(msg.conversation_id,(unread.get(msg.conversation_id)||0)+1)}
 }
 const convRows=c.data||[];
 const participantRows=await db.from("community_participants").select("conversation_id,user_id").in("conversation_id",convRows.filter(x=>x.kind!=="group").map(x=>x.id)).neq("user_id",state.user.id);
 const peerByConv=new Map((participantRows.data||[]).map(x=>[x.conversation_id,x.user_id]));
 for(const id of peerByConv.values())senderIds.add(id);
 const profileResult=senderIds.size?await db.from("community_profiles").select("id,display_name,username,avatar_path").in("id",[...senderIds]):{data:[],error:null};
 const profiles=new Map((profileResult.data||[]).map(x=>[x.id,x]));
 state.conversations=await Promise.all(convRows.map(async conv=>{
  const last=latest.get(conv.id)||null;
  if(conv.kind==="group"&&!last&&!conv.last_message_at)return null;
  const isGroup=conv.kind==="group";
  const peerId=peerByConv.get(conv.id);
  const peer=peerId?profiles.get(peerId):null;
  const title=isGroup?(conv.title||"Community group"):(peer?.display_name||peer?.username||"Member");
  const avatarPath=isGroup?conv.group_avatar_path:peer?.avatar_path;
  const avatarUrl=await signed(avatarPath);
  const sender=last?(last.sender_id===state.user.id?{display_name:state.user.user_metadata?.display_name||"You"}:profiles.get(last.sender_id)):null;
  let preview=last?(last.message_type==="text"?(last.body||""):last.message_type==="image"?"Photo":last.message_type==="video"?"Video":last.message_type==="audio"?"Audio":"Attachment"):"Start a conversation";
  const mutedUntil=state.settings.get(conv.id)?.muted_until;
  const muted=!!mutedUntil&&new Date(mutedUntil)>new Date();
  return {id:conv.id,type:isGroup?"group":"chat",name:title,avatarUrl,muted,lastSender:sender?.display_name||sender?.username||"Member",lastMessage:preview,lastMessageAt:last?.created_at||conv.last_message_at||null,unreadCount:unread.get(conv.id)||0};
 }));
 state.conversations=state.conversations.filter(Boolean).sort((a,b)=>new Date(b.lastMessageAt||0)-new Date(a.lastMessageAt||0));
}
function setTab(tab){state.tab=tab;sessionStorage.setItem("community-home-tab",tab);document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));render()}
function counts(){
 const chats=state.conversations.filter(c=>c.type==="chat").length,groups=state.conversations.filter(c=>c.type==="group").length;
 $("countAll").textContent=state.conversations.length;$("countMembers").textContent=state.members.length;$("countChats").textContent=chats;$("countGroups").textContent=groups;
 const total=state.conversations.reduce((n,c)=>n+c.unreadCount,0);$("totalUnread").hidden=total<1;$("totalUnread").textContent=total>99?"99+":String(total);
}
function renderActiveMembers(){
 const recent=state.members.slice(0,3);
 $("activeMembers").innerHTML=recent.map((m,i)=>avatar(m.display_name||m.username,m.avatarUrl,"active-avatar")).join("")||'<span class="active-avatar">DT</span>';
 $("activeMembers").title=recent.map(m=>m.username).join(", ");
}
function render(){
 counts();renderActiveMembers();
 const q=state.query.trim().toLowerCase();
 let rows=[];
 if(state.tab==="members"){
  rows=state.members.filter(m=>(m.username||"").toLowerCase().includes(q)||(m.display_name||"").toLowerCase().includes(q)).map(m=>({kind:"member",...m}));
 }else{
  rows=state.conversations.filter(c=>(state.tab==="all"||(state.tab==="chats"&&c.type==="chat")||(state.tab==="groups"&&c.type==="group"))&&c.name.toLowerCase().includes(q)).map(c=>({kind:"conversation",...c}));
 }
 if(!rows.length){$("homeList").innerHTML=`<div class="empty-state">${state.tab==="members"?"No members match your search.":"No recent conversations here yet."}</div>`;$("homeList").setAttribute("aria-busy","false");return}
 $("homeList").innerHTML=rows.map(item=>{
  if(item.kind==="member")return `<button class="list-row member-row" type="button" data-member="${esc(item.id)}">${avatar(item.display_name||item.username,item.avatarUrl)}<span class="row-copy"><span class="row-title">@${esc(item.username||"member")}</span></span></button>`;
  const muted=item.muted,unread=item.unreadCount||0;
  return `<button class="list-row" type="button" data-open-type="${item.type}" data-id="${esc(item.id)}">${avatar(item.name,item.avatarUrl)}<span class="row-copy"><span class="row-title-line"><span class="row-title">${esc(item.name)}</span>${muted?'<span class="material-symbols-rounded mute-icon" aria-label="Muted">notifications_off</span>':""}</span><span class="row-preview"><strong>${esc(item.lastSender||"Member")}:</strong> ${esc(item.lastMessage||"")}</span></span><span class="row-meta"><time class="row-time">${esc(timeLabel(item.lastMessageAt))}</time>${unread?`<span class="unread-badge ${muted?"muted":""}">${unread>999?"999+":unread}</span>`:""}</span></button>`;
 }).join("");
 $("homeList").setAttribute("aria-busy","false");
}
async function openConversation(id,type){
 sessionStorage.setItem("community-home-tab",state.tab);
 if(type==="group"){location.href=`group-room.html?id=${encodeURIComponent(id)}&return=community.html`;return}
 location.href=`chats.html?conversation=${encodeURIComponent(id)}&return=community.html`;
}
async function startDirect(memberId){
 const r=await db.rpc("community_start_direct_chat",{target_user_id:memberId});
 if(r.error)throw r.error;
 const id=typeof r.data==="string"?r.data:r.data?.conversation_id||r.data?.id;
 if(!id)throw Error("The server did not return a conversation ID.");
 sessionStorage.setItem("community-home-tab","members");
 location.href=`chats.html?conversation=${encodeURIComponent(id)}&return=community.html`;
}
function openSheet(){$("sheetScrim").hidden=false}
function closeSheet(){$("sheetScrim").hidden=true}
function bind(){
 const homeLink=document.querySelector('.bottom-item[href="community.html"]');if(homeLink)homeLink.addEventListener("click",e=>{e.preventDefault();refresh().catch(err=>toast(err.message))});
 $("filterTabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(b)setTab(b.dataset.tab)});
 $("homeSearch").addEventListener("input",e=>{state.query=e.target.value;render()});
 $("homeList").addEventListener("click",e=>{const member=e.target.closest("[data-member]");if(member){startDirect(member.dataset.member).catch(err=>toast(err.message));return}const row=e.target.closest("[data-open-type]");if(row)openConversation(row.dataset.id,row.dataset.openType)});
 $("activeMembers").addEventListener("click",()=>location.href="discover.html");
 $("newChatButton").addEventListener("click",openSheet);
 $("sheetCancel").addEventListener("click",closeSheet);
 $("sheetScrim").addEventListener("click",e=>{if(e.target===$("sheetScrim"))closeSheet()});
 $("sheetNewChat").addEventListener("click",()=>{closeSheet();$("homeSearch").value="";state.query="";setTab("members")});
 $("menuButton").addEventListener("click",()=>{$("menuPopover").hidden=!$("menuPopover").hidden});
 $("refreshButton").addEventListener("click",()=>{ $("menuPopover").hidden=true;refresh().catch(err=>toast(err.message))});
 $("signOutButton").addEventListener("click",async()=>{const r=await db.auth.signOut();if(r.error)toast(r.error.message);else location.replace("index.html")});
 document.addEventListener("click",e=>{if(!e.target.closest("#menuButton")&&!e.target.closest("#menuPopover"))$("menuPopover").hidden=true});
 $("sheetNewGroup").addEventListener("click",closeSheet);
}
async function refresh({silent=false}={}){if(state.refreshing)return;state.refreshing=true;$("homeList").setAttribute("aria-busy","true");try{await Promise.all([loadMembers(),loadConversations()]);render();if(!silent)toast("Community updated")}finally{state.refreshing=false;$("homeList").setAttribute("aria-busy","false")}}
function setupAppMode(){let startY=0;document.addEventListener("touchstart",e=>{if(e.touches.length===1)startY=e.touches[0].clientY},{passive:true});document.addEventListener("touchmove",e=>{if(!startY||!e.touches.length)return;const delta=e.touches[0].clientY-startY;const top=(document.scrollingElement?.scrollTop??window.scrollY)<=0;if(top&&delta>8)e.preventDefault()},{passive:false});document.addEventListener("touchend",()=>{startY=0},{passive:true});window.addEventListener("keydown",e=>{if(e.key==="F5"||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="r")){e.preventDefault();refresh().catch(err=>toast(err.message))}});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.user)refresh({silent:true}).catch(()=>{})});window.addEventListener("pageshow",e=>{if(e.persisted&&state.user)refresh({silent:true}).catch(()=>{})})}
async function boot(){
 if(!await auth())return;
 setupAppMode();bind();await Promise.all([loadMembers(),loadConversations()]);
 $("homeList").setAttribute("aria-busy","false");
 $("appTitle").textContent="DevToolbox";
 setTab(["all","members","chats","groups"].includes(state.tab)?state.tab:"all");
 const channel=db.channel("community-home-live")
  .on("postgres_changes",{event:"*",schema:"public",table:"community_messages"},()=>refresh({silent:true}).catch(()=>{}))
  .on("postgres_changes",{event:"*",schema:"public",table:"community_participants",filter:`user_id=eq.${state.user.id}`},()=>refresh({silent:true}).catch(()=>{}))
  .on("postgres_changes",{event:"*",schema:"public",table:"community_profiles"},()=>loadMembers().then(render).catch(()=>{}))
  .subscribe();
 state.realtime=channel;
 db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("index.html")});
}
document.addEventListener("DOMContentLoaded",()=>boot().catch(err=>{$("homeList").innerHTML=`<div class="error-state">${esc(err.message||"Could not load Community.")}</div>`;$("homeList").setAttribute("aria-busy","false");console.error(err)}));
window.addEventListener("pagehide",()=>{if(state.realtime)db.removeChannel(state.realtime)});
})();