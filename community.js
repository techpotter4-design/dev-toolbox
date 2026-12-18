(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=s=>String(s||"Member").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
const stamp=s=>new Date(s).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
const time=s=>new Date(s).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
let incomingCall=null,user=null,profile=null,conversations=[],active=null,messages=[],memberRows=[],online=new Set(),presenceChannel=null,chatChannel=null,replyTo=null,homeTab="chats",filter="all",groupFilter="mine",groupMembers=[],call=null,localStream=null,peer=null,signalChannel=null,typingTimer=null;
const BUCKET="community-media";
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>$("toast").classList.remove("show"),2600)}
function showScreen(name){$("chatScreen").hidden=true;document.querySelectorAll(".screen").forEach(x=>x.classList.toggle("active",x.id==="screen-"+name));document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x.dataset.screen===name));if(name==="calls")loadCalls();if(name==="wallet")loadWallet();if(name==="profile")fillProfile();if(name==="notifications")loadNotifications();if(name==="home")loadConversations()}
function setHomeTab(tab){homeTab=tab;document.querySelectorAll("[data-home-tab]").forEach(x=>x.classList.toggle("active",x.dataset.homeTab===tab));document.querySelectorAll(".home-panel").forEach(x=>x.classList.toggle("active",x.id==="home-"+tab));if(tab==="discover")loadMembers();if(tab==="groups")loadGroups()}
async function init(){
 const {data,error}=await db.auth.getUser();if(error)throw error;user=data.user;if(!user){location.replace("index.html");return}
 await ensureProfile();await loadWallet();await loadConversations();await loadNotifications();startPresence();subscribeNotifications();listenIncomingCalls();bindUI();
 const invite=new URLSearchParams(location.search).get("invite");if(invite){const joined=await db.rpc("community_join_group_by_invite",{p_invite_code:invite});if(joined.error)toast(joined.error.message);else{history.replaceState({}, "", location.pathname);await loadConversations();toast("You joined the invited group.")}}
}
async function ensureProfile(){
 let r=await db.from("community_profiles").select("*").eq("id",user.id).maybeSingle();if(r.error)throw r.error;
 if(!r.data){const raw=(user.user_metadata?.username||user.email?.split("@")[0]||"member").replace(/[^A-Za-z0-9_]/g,"").slice(0,16)||"member";r=await db.from("community_profiles").insert({id:user.id,username:(raw+"_"+user.id.slice(0,5)).slice(0,24),display_name:user.user_metadata?.full_name||raw,discoverable:true}).select().single();if(r.error)throw r.error}
 profile=r.data;
}
async function loadWallet(){
 const r=await db.rpc("wallet_get_my_balance");if(r.error){$("coinBalance").textContent="—";$("walletLargeBalance").textContent="—";return}
 const row=Array.isArray(r.data)?r.data[0]:r.data;const n=Number(row?.balance_available??row?.balance??0);
 $("coinBalance").textContent=n.toLocaleString();$("walletLargeBalance").textContent=n.toLocaleString();
 const tx=await db.rpc("wallet_list_my_transactions",{p_limit:30});const rows=Array.isArray(tx.data)?tx.data:[];
 $("walletTransactions").innerHTML=rows.map(x=>`<article class="transaction-row"><div class="row-main"><b>${esc(x.description||x.transaction_type||"Wallet activity")}</b><small>${stamp(x.created_at)}</small></div><strong class="amount">${Number(x.amount)>0?"+":""}${Number(x.amount||0).toLocaleString()}</strong></article>`).join("")||'<div class="empty-note">No wallet transactions yet.</div>';
}
function displayName(c){if(c.kind==="group")return c.title||"Community group";const p=(c.people||[]).find(x=>x.id!==user.id);return p?.display_name||p?.username||"Member"}
function avatar(name,id){return `<span class="avatar-wrap"><span class="avatar">${esc(initials(name))}</span>${id&&online.has(id)?'<i class="online-dot" title="Online"></i>':""}</span>`}
async function loadConversations(){
 const p=await db.from("community_participants").select("conversation_id,role").eq("user_id",user.id);if(p.error)throw p.error;
 const ids=[...new Set((p.data||[]).map(x=>x.conversation_id))];if(!ids.length){conversations=[];renderConversations();return}
 const [cr,pr,mr]=await Promise.all([
  db.from("community_conversations").select("*").in("id",ids).order("last_message_at",{ascending:false}),
  db.from("community_participants").select("conversation_id,user_id,role").in("conversation_id",ids),
  db.from("community_messages").select("id,conversation_id,body,message_type,created_at,sender_id").in("conversation_id",ids).is("deleted_at",null).order("created_at",{ascending:false}).limit(300)
 ]);
 if(cr.error)throw cr.error;if(pr.error)throw pr.error;
 const uids=[...new Set(pr.data.map(x=>x.user_id))];const pp=await db.from("community_profiles").select("id,username,display_name,avatar_path").in("id",uids);if(pp.error)throw pp.error;
 const pm=new Map((pp.data||[]).map(x=>[x.id,x]));const last=new Map();(mr.data||[]).forEach(m=>{if(!last.has(m.conversation_id))last.set(m.conversation_id,m)});
 conversations=cr.data.map(c=>({...c,role:p.data.find(x=>x.conversation_id===c.id)?.role,people:pr.data.filter(x=>x.conversation_id===c.id).map(x=>pm.get(x.user_id)).filter(Boolean),last:last.get(c.id)}));
 renderConversations();
}
function renderConversations(){
 const q=($("chatSearch").value||"").toLowerCase();
 const rows=conversations.filter(c=>(filter==="all"||c.kind===filter)&&(!q||displayName(c).toLowerCase().includes(q)||(c.last?.body||"").toLowerCase().includes(q)));
 $("conversationList").innerHTML=rows.map(c=>{
  const other=c.kind==="private"?c.people.find(x=>x.id!==user.id):null;const last=c.last;
  return `<button class="conversation" data-open-chat="${c.id}">${avatar(displayName(c),other?.id)}<span class="conversation-copy"><b>${esc(displayName(c))}</b><small>${esc(last?.body||c.description||"Start a conversation")}</small></span><span class="conversation-meta"><time>${last?time(last.created_at):""}</time></span></button>`;
 }).join("")||'<div class="empty-note">No conversations yet. Search for a member or explore public groups.</div>';
}
async function loadMembers(){
 const r=await db.from("community_profiles").select("id,username,display_name,bio,avatar_path").eq("discoverable",true).neq("id",user.id).order("display_name").limit(150);
 if(r.error){$("memberList").innerHTML=`<div class="empty-note">${esc(r.error.message)}</div>`;return}
 memberRows=r.data||[];renderMembers();
}
function renderMembers(){
 const q=($("memberSearch").value||"").trim().toLowerCase();const rows=memberRows.filter(p=>(p.display_name+" "+p.username).toLowerCase().includes(q));
 $("memberList").innerHTML=rows.map(p=>`<article class="member-card">${avatar(p.display_name||p.username,p.id)}<div class="member-info"><b>${esc(p.display_name||p.username)}</b><small>@${esc(p.username)}${p.bio?" · "+esc(p.bio):""}</small></div><button data-message-member="${p.id}">Message</button></article>`).join("")||'<div class="empty-note">No members match that search.</div>';
}
async function startDM(id){
 const {data,error}=await db.rpc("community_start_direct_chat",{target_user_id:id});if(error)throw error;
 const cid=typeof data==="string"?data:data?.conversation_id;if(!cid)throw Error("Could not create conversation.");
 await loadConversations();await openChat(cid);
}
async function loadGroups(){
 const idsRes=await db.from("community_participants").select("conversation_id,role").eq("user_id",user.id);if(idsRes.error)throw idsRes.error;
 const ids=(idsRes.data||[]).map(x=>x.conversation_id);
 let q=db.from("community_conversations").select("id,title,description,is_public,posting_mode,created_by,private_access_until,invite_code").eq("kind","group");
 if(groupFilter==="mine"){if(!ids.length){$("groupList").innerHTML='<div class="empty-note">You have not joined any groups yet.</div>';return}q=q.in("id",ids)}else q=q.eq("is_public",true);
 const r=await q.order("created_at",{ascending:false}).limit(100);if(r.error)throw r.error;
 $("groupList").innerHTML=(r.data||[]).map(g=>{
  const joined=ids.includes(g.id),isOwner=g.created_by===user.id,expired=!g.is_public&&g.private_access_until&&new Date(g.private_access_until)<new Date();
  return `<article class="group-card"><h3>${esc(g.title)}</h3><p>${esc(g.description||"A Dev Toolbox community group.")}</p><div class="group-meta"><span>${g.is_public?"PUBLIC · FREE":"PRIVATE · ADMIN REDEEMS 100 COINS / 7 DAYS"}</span><span>${g.posting_mode==="admins"?"ADMIN POSTS":"EVERYONE CAN POST"}</span></div><div class="actions">${joined?`<button data-open-group="${g.id}">Open group</button>`:`<button data-join-group="${g.id}">Join free</button>`}${isOwner&&!g.is_public?`<button data-renew-group="${g.id}">${expired?"Renew access":"Extend 7 days · 100 coins"}</button><button data-manage-group="${g.id}">Manage</button><button data-invite-group="${g.id}" data-code="${esc(g.invite_code||"")}">Copy invite</button>`:""}</div></article>`;
 }).join("")||'<div class="empty-note">No groups found.</div>';
}
async function openChat(id){
 active=conversations.find(c=>c.id===id);if(!active){await loadConversations();active=conversations.find(c=>c.id===id)}if(!active)return;
 $("chatScreen").hidden=false;$("bottomNav").hidden=true;$("chatTitle").textContent=displayName(active);$("chatAvatar").textContent=initials(displayName(active));
 const other=active.kind==="private"?active.people.find(x=>x.id!==user.id):null;
 $("chatSubtitle").textContent=active.kind==="group"?(active.is_public?"Public group":"Private group")+" · "+active.people.length+" members":(other&&online.has(other.id)?"Online":"");
 $("chatOnlineDot").hidden=!(other&&online.has(other.id));
 $("groupBanner").hidden=!(active.kind==="group"&&active.posting_mode==="admins"&&!["owner","admin"].includes(active.role));
 $("groupBanner").textContent="Only group admins can publish here. Members can view and react.";
 $("chatMenu").hidden=true;replyTo=null;$("replyPreview").hidden=true;
 await loadMessages(true);subscribeChat();await markRead();
}
function closeChat(){if(chatChannel)db.removeChannel(chatChannel);chatChannel=null;active=null;$("chatScreen").hidden=true;$("bottomNav").hidden=false;loadConversations()}
async function loadMessages(initial=false){
 if(!active)return;const el=$("messages");const nearBottom=el.scrollHeight-el.scrollTop-el.clientHeight<100;
 const r=await db.from("community_messages").select("id,conversation_id,sender_id,body,message_type,created_at,edited_at,deleted_at,reply_to,expires_at,community_attachments(id,storage_path,file_name,mime_type,file_size),community_message_reactions(emoji,user_id),community_message_reads(user_id,read_at)").eq("conversation_id",active.id).or("expires_at.is.null,expires_at.gt."+new Date().toISOString()).order("created_at",{ascending:true}).limit(400);
 if(r.error)throw r.error;messages=r.data||[];
 const senderIds=[...new Set(messages.map(x=>x.sender_id))];const ps=senderIds.length?await db.from("community_profiles").select("id,display_name,username").in("id",senderIds):{data:[]};const names=new Map((ps.data||[]).map(p=>[p.id,p.display_name||p.username]));
 const attachmentPaths=messages.map(m=>m.community_attachments?.[0]?.storage_path).filter(Boolean);const signed={};
 for(const path of attachmentPaths){const s=await db.storage.from(BUCKET).createSignedUrl(path,3600);if(!s.error)signed[path]=s.data.signedUrl}
 el.innerHTML=messages.map(m=>{
  const mine=m.sender_id===user.id,att=m.community_attachments?.[0],url=att?signed[att.storage_path]:"";
  let media="";if(att&&url){if(att.mime_type?.startsWith("image/"))media=`<img src="${esc(url)}" alt="${esc(att.file_name)}">`;else if(att.mime_type?.startsWith("video/"))media=`<video controls playsinline src="${esc(url)}"></video>`;else if(att.mime_type?.startsWith("audio/"))media=`<audio controls src="${esc(url)}"></audio>`;else media=`<a href="${esc(url)}" target="_blank" rel="noopener">📎 ${esc(att.file_name)}</a>`}
  const reactions=(m.community_message_reactions||[]).map(x=>x.emoji).filter(Boolean);
  const quoted=m.reply_to?messages.find(x=>x.id===m.reply_to):null;
  return `<article class="message-row ${mine?"mine":""}" data-message="${m.id}"><div class="message-bubble">${!mine&&active.kind==="group"?`<div class="reply-quote">${esc(names.get(m.sender_id)||"Member")}</div>`:""}${quoted?`<div class="reply-quote">${esc(quoted.body||"Attachment")}</div>`:""}<p>${m.deleted_at?"This message was deleted":esc(m.body)}</p>${media}<div class="message-meta">${time(m.created_at)}${m.edited_at?" · edited":""}${mine&&(m.community_message_reads||[]).some(x=>x.user_id!==user.id)?" · ✓✓":""}</div></div>${reactions.length?`<div class="reaction-line">${esc(reactions.join(" "))}</div>`:""}<div class="message-tools"><button data-reply="${m.id}">Reply</button><button data-react="${m.id}">❤️</button><button data-copy="${m.id}">Copy</button>${mine&&!m.deleted_at?`<button data-edit="${m.id}">Edit</button><button data-delete="${m.id}">Delete</button>`:""}</div></article>`;
 }).join("")||'<div class="empty-note">No messages yet. Say hello 👋</div>';
 if(initial||nearBottom)requestAnimationFrame(()=>{el.scrollTop=el.scrollHeight});
}
async function markRead(){
 if(!active)return;
 const rows=messages.filter(m=>m.sender_id!==user.id).map(m=>({message_id:m.id,user_id:user.id,read_at:new Date().toISOString()}));
 if(rows.length)await db.from("community_message_reads").upsert(rows,{onConflict:"message_id,user_id"});
}
function subscribeChat(){
 if(chatChannel)db.removeChannel(chatChannel);
 chatChannel=db.channel("community-chat-"+active.id)
 .on("postgres_changes",{event:"*",schema:"public",table:"community_messages",filter:"conversation_id=eq."+active.id},()=>loadMessages(false).then(markRead))
 .on("postgres_changes",{event:"*",schema:"public",table:"community_message_reactions"},()=>loadMessages(false))
 .on("postgres_changes",{event:"*",schema:"public",table:"community_message_reads"},()=>loadMessages(false))
 .on("broadcast",{event:"typing"},p=>{if(p.payload?.user_id!==user.id){$("typingIndicator").hidden=!p.payload?.typing;$("typingIndicator").textContent=p.payload?.typing?(p.payload?.name||"Member")+" is typing…":""}})
 .subscribe();
}
function sendTyping(){if(!chatChannel)return;chatChannel.send({type:"broadcast",event:"typing",payload:{user_id:user.id,name:profile.display_name,typing:true}});clearTimeout(typingTimer);typingTimer=setTimeout(()=>chatChannel?.send({type:"broadcast",event:"typing",payload:{user_id:user.id,typing:false}}),1200)}
async function sendMessage(body,type="text"){
 if(!active||!body.trim())return;
 if(active.kind==="group"&&active.posting_mode==="admins"&&!["owner","admin"].includes(active.role)){toast("Only group admins can post in this group.");return}
 const r=await db.from("community_messages").insert({conversation_id:active.id,sender_id:user.id,body:body.trim(),message_type:type,reply_to:replyTo}).select().single();if(r.error)throw r.error;
 replyTo=null;$("replyPreview").hidden=true;$("messageInput").value="";$("messageInput").style.height="auto";
 await loadMessages(false);await loadConversations();await notifyConversationMembers(body.trim());
}
async function notifyConversationMembers(body){
 if(!active)return;
 const p=await db.from("community_participants").select("user_id").eq("conversation_id",active.id);
 if(p.error)return;
 const rows=(p.data||[]).filter(x=>x.user_id!==user.id).map(x=>({user_id:x.user_id,actor_id:user.id,conversation_id:active.id,notification_type:"message",title:active.kind==="group"?displayName(active):"New message",body:body.slice(0,160)}));
 if(rows.length)await db.from("community_notifications").insert(rows);
}
async function uploadFile(file){
 if(!active||!file)return;if(file.size>25*1024*1024)throw Error("Maximum attachment size is 25 MB.");
 const path=`${user.id}/${active.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
 const up=await db.storage.from(BUCKET).upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});if(up.error)throw up.error;
 const kind=file.type.startsWith("image/")?"image":file.type.startsWith("video/")?"video":file.type.startsWith("audio/")?"audio":"file";
 const m=await db.from("community_messages").insert({conversation_id:active.id,sender_id:user.id,body:file.name,message_type:kind}).select().single();if(m.error)throw m.error;
 const a=await db.from("community_attachments").insert({message_id:m.data.id,conversation_id:active.id,uploader_id:user.id,storage_path:path,file_name:file.name,mime_type:file.type||"application/octet-stream",file_size:file.size});if(a.error)throw a.error;
 await loadMessages(false);await loadConversations();await notifyConversationMembers("Shared an attachment");
}
async function reactTo(id){const emoji="❤️";const r=await db.from("community_message_reactions").insert({message_id:id,user_id:user.id,emoji});if(r.error&&r.code!=="23505")throw r.error;await loadMessages(false)}
async function editMessage(id){const m=messages.find(x=>x.id===id);if(!m)return;const body=prompt("Edit your message",m.body);if(body===null||!body.trim())return;const r=await db.from("community_messages").update({body:body.trim(),edited_at:new Date().toISOString()}).eq("id",id).eq("sender_id",user.id);if(r.error)throw r.error;await loadMessages(false)}
async function deleteMessage(id){if(!confirm("Delete this message?"))return;const r=await db.from("community_messages").update({deleted_at:new Date().toISOString(),body:""}).eq("id",id).eq("sender_id",user.id);if(r.error)throw r.error;await loadMessages(false)}
async function loadCalls(){
 const r=await db.from("community_call_history").select("*").or(`caller_id.eq.${user.id},recipient_id.eq.${user.id}`).order("started_at",{ascending:false}).limit(100);
 if(r.error){$("callHistoryList").innerHTML=`<div class="empty-note">${esc(r.error.message)}</div>`;return}
 const ids=[...new Set((r.data||[]).map(x=>x.caller_id===user.id?x.recipient_id:x.caller_id))];const p=ids.length?await db.from("community_profiles").select("id,display_name,username").in("id",ids):{data:[]};const pm=new Map((p.data||[]).map(x=>[x.id,x]));
 $("callHistoryList").innerHTML=(r.data||[]).map(c=>{const other=pm.get(c.caller_id===user.id?c.recipient_id:c.caller_id);const incoming=c.recipient_id===user.id;const status=c.status==="missed"?"Missed":c.status==="declined"?"Declined":c.status==="failed"?"Failed":c.status==="ended"?"Completed":c.status;return `<article class="call-row">${avatar(other?.display_name||other?.username||"Member")}<div class="row-main"><b>${esc(other?.display_name||other?.username||"Member")}</b><small>${incoming?"Incoming":"Outgoing"} ${c.call_type} · ${status} · ${stamp(c.started_at)}</small></div><span class="amount">${c.duration_seconds?Math.floor(c.duration_seconds/60)+"m "+c.duration_seconds%60+"s":""}</span></article>`}).join("")||'<div class="empty-note">No calls yet.</div>';
}
async function loadNotifications(){
 const r=await db.from("community_notifications").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).limit(80);
 if(r.error){$("notificationList").innerHTML='<div class="empty-note">No notifications yet.</div>';$("notificationDot").hidden=true;return}
 $("notificationList").innerHTML=(r.data||[]).map(n=>`<article class="notification-row"><div class="row-main"><b>${esc(n.title||"Community update")}</b><small>${esc(n.body||"")} · ${stamp(n.created_at)}</small></div>${n.read_at?"":'<span class="unread">NEW</span>'}</article>`).join("")||'<div class="empty-note">You are all caught up.</div>';
 $("notificationDot").hidden=!(r.data||[]).some(n=>!n.read_at);
}
function subscribeNotifications(){db.channel("community-notifications-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"community_notifications",filter:"user_id=eq."+user.id},()=>loadNotifications()).subscribe()}
async function markNotificationsRead(){await db.from("community_notifications").update({read_at:new Date().toISOString()}).eq("user_id",user.id).is("read_at",null);$("notificationDot").hidden=true}
async function createGroup(){
 openModal(`<p class="eyebrow">NEW COMMUNITY SPACE</p><h2>Create a group</h2><form id="createGroupForm"><label>Group name<input name="name" maxlength="100" required></label><label>Description<textarea name="description" maxlength="240"></textarea></label><label>Group type<select name="type"><option value="public">Public · Free</option><option value="private">Private · 100 coins every 7 days</option></select></label><label>Who can post?<select name="posting"><option value="everyone">All members</option><option value="admins">Admins only</option></select></label><p class="hint">Private groups charge the creator 100 coins for 7 days. Group content remains saved when access expires.</p><button class="primary-button">Create group</button></form>`);
 $("createGroupForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {data,error}=await db.rpc("community_create_group",{p_name:f.get("name"),p_description:f.get("description")||"",p_is_public:f.get("type")==="public",p_posting_mode:f.get("posting")});if(error)throw error;closeModal();toast("Group created.");await loadConversations();await loadGroups();const id=typeof data==="string"?data:data?.conversation_id;if(id)await openChat(id)};
}
async function renewGroup(id){if(!confirm("Redeem 100 coins to extend this private group for 7 days?"))return;const r=await db.rpc("community_renew_private_group",{p_conversation_id:id});if(r.error)throw r.error;toast("Private group access renewed for 7 days.");await loadWallet();await loadGroups()}
async function joinGroup(id){const r=await db.rpc("community_join_group",{p_conversation_id:id});if(r.error)throw r.error;toast("You joined the group.");await loadConversations();await loadGroups()}
function openModal(html){$("modalBody").innerHTML=html;$("modalBackdrop").hidden=false}
function closeModal(){$("modalBackdrop").hidden=true;$("modalBody").innerHTML=""}
async function manageGroup(id){
 const c=conversations.find(x=>x.id===id);if(!c)return;
 const r=await db.from("community_participants").select("user_id,role").eq("conversation_id",id);if(r.error)throw r.error;
 const users=[...new Set(r.data.map(x=>x.user_id))];const ps=users.length?await db.from("community_profiles").select("id,username,display_name").in("id",users):{data:[]};const pm=new Map((ps.data||[]).map(x=>[x.id,x]));
 openModal(`<p class="eyebrow">GROUP ADMINISTRATION</p><h2>${esc(c.title)}</h2><form id="groupSettingsForm"><label>Group name<input name="title" value="${esc(c.title)}" maxlength="100"></label><label>Description<textarea name="description" maxlength="240">${esc(c.description||"")}</textarea></label><label>Posting permissions<select name="posting" ${!c.is_public?"disabled":""}><option value="everyone" ${c.posting_mode==="everyone"?"selected":""}>All members can post</option><option value="admins" ${c.posting_mode==="admins"?"selected":""}>Admins only can post</option></select>${!c.is_public?'<span class="hint">Private groups are admin-posting spaces; members can view and react.</span>':''}</label><label>Disappearing messages<select name="disappearing"><option value="0">Off</option><option value="86400">After 24 hours</option><option value="604800">After 7 days</option><option value="2592000">After 30 days</option></select></label><button class="primary-button">Save group settings</button></form><div class="section-title">Members & roles</div>${r.data.map(x=>{const p=pm.get(x.user_id);return `<div class="member-card"><div class="member-info"><b>${esc(p?.display_name||p?.username||"Member")}</b><small>${esc(x.role)}</small></div>${x.user_id!==user.id?`<button data-role-user="${x.user_id}" data-role="${x.role}">${x.role==="admin"?"Make member":"Make admin"}</button><button data-remove-user="${x.user_id}">Remove</button>`:""}</div>`}).join("")}`);
 $("groupSettingsForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const x=await db.from("community_conversations").update({title:f.get("title"),description:f.get("description"),posting_mode:c.is_public?f.get("posting")||"everyone":"admins",disappearing_seconds:Number(f.get("disappearing")||0)}).eq("id",id);if(x.error)throw x.error;closeModal();await loadConversations();await loadGroups();toast("Group updated.")};
}
async function changeRole(groupId,userId,role){const r=await db.rpc("community_set_member_role",{p_conversation_id:groupId,p_user_id:userId,p_role:role});if(r.error)throw r.error;await manageGroup(groupId)}
async function removeMember(groupId,userId){if(!confirm("Remove this member from the group?"))return;const r=await db.rpc("community_remove_member",{p_conversation_id:groupId,p_user_id:userId});if(r.error)throw r.error;await manageGroup(groupId);toast("Member removed.")}
function fillProfile(){$("profileName").value=profile?.display_name||"";$("profileUsername").value=profile?.username||"";$("profileBio").value=profile?.bio||"";$("profileDiscoverable").checked=profile?.discoverable!==false;$("profilePresence").checked=true}
async function saveProfile(e){e.preventDefault();const username=$("profileUsername").value.trim();if(!/^[A-Za-z0-9_]{3,24}$/.test(username)){toast("Username must be 3–24 letters, numbers or underscores.");return}const r=await db.from("community_profiles").update({display_name:$("profileName").value.trim(),username,bio:$("profileBio").value.trim(),discoverable:$("profileDiscoverable").checked,show_online:$("profilePresence").checked,updated_at:new Date().toISOString()}).eq("id",user.id);if(r.error)throw r.error;await ensureProfile();startPresence();toast("Profile saved.");}
function startPresence(){
 if(presenceChannel){db.removeChannel(presenceChannel);presenceChannel=null}
 if(profile?.show_online===false){online.clear();renderConversations();return;}
 presenceChannel=db.channel("community-presence",{config:{presence:{key:user.id}}});
 presenceChannel.on("presence",{event:"sync"},()=>{online=new Set(Object.keys(presenceChannel.presenceState()));renderConversations();if(active){const other=active.people?.find(p=>p.id!==user.id);$("chatOnlineDot").hidden=!(other&&online.has(other.id));$("chatSubtitle").textContent=other&&online.has(other.id)?"Online":"Offline"}});
 presenceChannel.subscribe(async status=>{if(status==="SUBSCRIBED")await presenceChannel.track({user_id:user.id,online_at:new Date().toISOString()})});
}
function openSearchResults(rows){$("searchResults").innerHTML=rows.map(p=>`<button class="search-result" data-search-member="${p.id}">${avatar(p.display_name||p.username,p.id)}<span><b>${esc(p.display_name||p.username)}</b><small>@${esc(p.username)}</small></span></button>`).join("")||'<div class="empty-note">No members found.</div>';$("searchResults").hidden=false}
async function globalSearch(q){
 if(!q.trim()){$("searchResults").hidden=true;return}
 const r=await db.from("community_profiles").select("id,username,display_name").eq("discoverable",true).neq("id",user.id).or(`username.ilike.%${q.replace(/[%_,]/g,"")}%,display_name.ilike.%${q.replace(/[%_,]/g,"")}%`).limit(12);
 if(r.error)throw r.error;openSearchResults(r.data||[]);
}
async function beginCall(type){
 if(!active||active.kind!=="private"){toast("Calls are currently available in one-to-one chats.");return}
 const pass=await db.rpc("wallet_get_community_call_pass");if(pass.error)throw pass.error;if(!pass.data?.active){if(confirm("Voice and video calls require the existing 300-coin, 14-day calling pass. Open your wallet?"))showScreen("wallet");return}
 const other=active.people.find(p=>p.id!==user.id);if(!other)throw Error("Member not found.");
 const callId=crypto.randomUUID();call={id:callId,type,otherId:other.id,conversationId:active.id,startedAt:new Date().toISOString(),incoming:false};
 $("endCall").hidden=false;
 $("callName").textContent=other.display_name||other.username;$("callAvatar").textContent=initials(other.display_name||other.username);$("callMode").textContent=type==="video"?"Video call":"Audio call";$("callStatus").textContent="CALLING";$("callOverlay").hidden=false;
 localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:type==="video"});$("localVideo").srcObject=localStream;$("localVideo").hidden=type!=="video";
 peer=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});localStream.getTracks().forEach(t=>peer.addTrack(t,localStream));peer.ontrack=e=>{$("remoteVideo").srcObject=e.streams[0]};peer.onicecandidate=e=>{if(e.candidate)sendSignal("ice",{candidate:e.candidate})};
 signalChannel=db.channel("community-call-"+callId).on("postgres_changes",{event:"INSERT",schema:"public",table:"community_call_signals",filter:"call_id=eq."+callId},payload=>receiveSignal(payload.new)).subscribe();
 const offer=await peer.createOffer();await peer.setLocalDescription(offer);await sendSignal("offer",{sdp:offer,call_type:type});await db.from("community_call_history").insert({call_id:callId,conversation_id:active.id,caller_id:user.id,recipient_id:other.id,call_type:type,status:"ringing",started_at:call.startedAt});
}
function listenIncomingCalls(){
 db.channel("community-incoming-calls-"+user.id)
 .on("postgres_changes",{event:"INSERT",schema:"public",table:"community_call_signals",filter:"recipient_id=eq."+user.id},payload=>{
  const s=payload.new;if(s.signal_type==="offer"&&!call)incomingOffer(s).catch(e=>toast(e.message));
 }).subscribe();
}
async function incomingOffer(signal){
 if(call)return;
 const convo=conversations.find(c=>c.id===signal.conversation_id);
 if(!convo)return;
 const other=convo.people?.find(p=>p.id===signal.sender_id);
 const who=other?.display_name||other?.username||"A member";
 const accept=confirm(`${who} is calling you. Accept ${signal.payload?.call_type==="video"?"video":"audio"} call?`);
 call={id:signal.call_id,type:signal.payload?.call_type||"audio",otherId:signal.sender_id,startedAt:new Date().toISOString(),incoming:true,conversationId:signal.conversation_id};
 active=convo;
 if(!accept){
  await db.from("community_call_signals").insert({conversation_id:signal.conversation_id,call_id:signal.call_id,sender_id:user.id,recipient_id:signal.sender_id,signal_type:"decline",payload:{}});
  await db.from("community_call_history").update({status:"declined",ended_at:new Date().toISOString()}).eq("call_id",signal.call_id);
  call=null;return;
 }
 $("callName").textContent=who;$("callAvatar").textContent=initials(who);$("callMode").textContent=call.type==="video"?"Video call":"Audio call";$("callStatus").textContent="CONNECTING";$("callOverlay").hidden=false;
 $("endCall").hidden=false;
 localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:call.type==="video"});
 $("localVideo").srcObject=localStream;$("localVideo").hidden=call.type!=="video";
 peer=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
 localStream.getTracks().forEach(t=>peer.addTrack(t,localStream));peer.ontrack=e=>$("remoteVideo").srcObject=e.streams[0];
 peer.onicecandidate=e=>{if(e.candidate)sendSignal("ice",{candidate:e.candidate}).catch(()=>{})};
 signalChannel=db.channel("community-call-"+call.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"community_call_signals",filter:"call_id=eq."+call.id},p=>receiveSignal(p.new)).subscribe();
 await peer.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp));
 const answer=await peer.createAnswer();await peer.setLocalDescription(answer);await sendSignal("answer",answer);
 await db.from("community_call_history").update({status:"accepted",answered_at:new Date().toISOString()}).eq("call_id",call.id);
 $("callStatus").textContent="CONNECTED";
}
async function sendSignal(signalType,payload){const r=await db.from("community_call_signals").insert({conversation_id:call.conversationId||active.id,call_id:call.id,sender_id:user.id,recipient_id:call.otherId,signal_type:signalType,payload});if(r.error)throw r.error}
async function receiveSignal(s){
 if(!call||s.sender_id===user.id)return;
 if(s.signal_type==="answer"){await peer.setRemoteDescription(new RTCSessionDescription(s.payload));$("callStatus").textContent="CONNECTED";await db.from("community_call_history").update({status:"accepted",answered_at:new Date().toISOString()}).eq("call_id",call.id)}
 if(s.signal_type==="ice"&&s.payload?.candidate)await peer.addIceCandidate(new RTCIceCandidate(s.payload.candidate));
 if(["end","decline"].includes(s.signal_type))endCall(false,s.signal_type==="decline"?"declined":"ended");
}
async function endCall(send=true,status="ended"){
 if(!call)return;const old=call;if(send)await sendSignal("end",{}).catch(()=>{});
 const duration=Math.max(0,Math.floor((Date.now()-new Date(old.startedAt).getTime())/1000));
 await db.from("community_call_history").update({status:status==="ended"?"ended":status,ended_at:new Date().toISOString(),duration_seconds:duration}).eq("call_id",old.id);
 localStream?.getTracks().forEach(t=>t.stop());peer?.close();if(signalChannel)db.removeChannel(signalChannel);localStream=null;peer=null;signalChannel=null;call=null;$("callOverlay").hidden=true;$("remoteVideo").srcObject=null;$("localVideo").srcObject=null;loadCalls();
}
function bindUI(){
 document.querySelectorAll("[data-screen]").forEach(b=>b.addEventListener("click",()=>showScreen(b.dataset.screen)));
 document.querySelectorAll("[data-home-tab]").forEach(b=>b.addEventListener("click",()=>setHomeTab(b.dataset.homeTab)));
 document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));renderConversations()}));
 document.querySelectorAll("[data-group-filter]").forEach(b=>b.addEventListener("click",()=>{groupFilter=b.dataset.groupFilter;document.querySelectorAll("[data-group-filter]").forEach(x=>x.classList.toggle("active",x===b));loadGroups()}));
 $("chatSearch").addEventListener("input",renderConversations);$("memberSearch").addEventListener("input",renderMembers);
 $("globalSearch").addEventListener("input",e=>{clearTimeout(globalSearch.t);globalSearch.t=setTimeout(()=>globalSearch(e.target.value).catch(err=>toast(err.message)),250)});
 $("globalSearch").addEventListener("keydown",e=>{if(e.key==="Escape")$("searchResults").hidden=true});
 document.addEventListener("click",e=>{if(!e.target.closest(".top-search"))$("searchResults").hidden=true});
 $("notificationsButton").onclick=async()=>{showScreen("notifications");await markNotificationsRead();loadNotifications()};
 $("walletQuick").onclick=()=>showScreen("wallet");$("newMessageButton").onclick=()=>setHomeTab("discover");$("createGroupButton").onclick=()=>createGroup().catch(e=>toast(e.message));
 $("backToInbox").onclick=closeChat;$("messageForm").onsubmit=e=>{e.preventDefault();sendMessage($("messageInput").value).catch(x=>toast(x.message))};
 $("messageInput").addEventListener("input",()=>{const el=$("messageInput");el.style.height="auto";el.style.height=Math.min(el.scrollHeight,120)+"px";sendTyping()});
 $("attachmentInput").onchange=e=>{const f=e.target.files[0];uploadFile(f).catch(x=>toast(x.message));e.target.value=""};
 $("emojiButton").onclick=()=>{const emojis=["😀","😂","❤️","🔥","👍","🙏","😍","🎉"];const v=prompt("Choose an emoji:\n"+emojis.join(" "),"😀");if(v)$("messageInput").value+=$("messageInput").value?v:$("messageInput").value+v};
 $("cancelReply").onclick=()=>{replyTo=null;$("replyPreview").hidden=true};
 $("chatMoreButton").onclick=()=>$("chatMenu").hidden=!$("chatMenu").hidden;
 $("chatMenu").onclick=e=>{const a=e.target.closest("[data-chat-action]")?.dataset.chatAction;if(a==="search"){$("messageSearchRow").hidden=false;$("chatMenu").hidden=true;$("messageSearchInput").focus()}if(a==="settings"&&active?.kind==="group")manageGroup(active.id).catch(x=>toast(x.message));if(a==="members"&&active?.kind==="group")showGroupMembers();if(a==="report")reportConversation();if(a==="media")showChatMedia()};
 $("messageSearchClose").onclick=()=>$("messageSearchRow").hidden=true;
 $("messageSearchRun").onclick=()=>{const q=$("messageSearchInput").value.toLowerCase();const hit=messages.find(m=>m.body.toLowerCase().includes(q));if(hit)document.querySelector(`[data-message="${hit.id}"]`)?.scrollIntoView({behavior:"smooth",block:"center"});else toast("No matching message found.")};
 $("audioCallButton").onclick=()=>beginCall("audio").catch(x=>toast(x.message));$("videoCallButton").onclick=()=>beginCall("video").catch(x=>toast(x.message));$("endCall").onclick=()=>endCall().catch(x=>toast(x.message));

 $("muteCall").onclick=()=>{const t=localStream?.getAudioTracks()[0];if(t){t.enabled=!t.enabled;$("muteCall").textContent=t.enabled?"Mic":"Muted"}};
 $("cameraCall").onclick=()=>{const t=localStream?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;$("cameraCall").textContent=t.enabled?"Camera":"Camera off"}};
 $("profileForm").onsubmit=saveProfile;$("logoutButton").onclick=async()=>{await db.auth.signOut();location.replace("index.html")};
 $("modalClose").onclick=closeModal;$("modalBackdrop").onclick=e=>{if(e.target===$("modalBackdrop"))closeModal()};
 $("conversationList").onclick=e=>{const b=e.target.closest("[data-open-chat]");if(b)openChat(b.dataset.openChat).catch(x=>toast(x.message))};
 $("memberList").onclick=e=>{const b=e.target.closest("[data-message-member]");if(b)startDM(b.dataset.messageMember).catch(x=>toast(x.message))};
 $("groupList").onclick=e=>{const b=e.target.closest("button");if(!b)return;const id=b.dataset.openGroup||b.dataset.joinGroup||b.dataset.renewGroup||b.dataset.manageGroup;if(!id)return;const action=b.dataset;if(action.openGroup)openChat(id).catch(x=>toast(x.message));if(action.joinGroup)joinGroup(id).catch(x=>toast(x.message));if(action.renewGroup)renewGroup(id).catch(x=>toast(x.message));if(action.manageGroup)manageGroup(id).catch(x=>toast(x.message));if(action.inviteGroup){const link=location.origin+location.pathname+"?invite="+encodeURIComponent(b.dataset.code||"");navigator.clipboard?.writeText(link).then(()=>toast("Invite link copied")).catch(()=>toast(link))}};
 $("messages").onclick=e=>{const b=e.target.closest("button");if(!b)return;const id=b.dataset.reply||b.dataset.react||b.dataset.copy||b.dataset.edit||b.dataset.delete;if(!id)return;const m=messages.find(x=>x.id===id);if(b.dataset.reply){replyTo=id;$("replyPreviewText").textContent=m?.body||"Attachment";$("replyPreview").hidden=false;$("messageInput").focus()}if(b.dataset.react)reactTo(id).catch(x=>toast(x.message));if(b.dataset.copy)navigator.clipboard?.writeText(m?.body||"").then(()=>toast("Copied")).catch(()=>toast("Copy unavailable"));if(b.dataset.edit)editMessage(id).catch(x=>toast(x.message));if(b.dataset.delete)deleteMessage(id).catch(x=>toast(x.message))};
 $("searchResults").onclick=e=>{const b=e.target.closest("[data-search-member]");if(b){$("searchResults").hidden=true;$("globalSearch").value="";startDM(b.dataset.searchMember).catch(x=>toast(x.message))}};
}
async function showGroupMembers(){
 const r=await db.from("community_participants").select("user_id,role").eq("conversation_id",active.id);if(r.error)throw r.error;const ids=r.data.map(x=>x.user_id);const p=await db.from("community_profiles").select("id,display_name,username").in("id",ids);const pm=new Map((p.data||[]).map(x=>[x.id,x]));openModal(`<h2>Group members</h2>${r.data.map(x=>`<div class="member-card"><div class="member-info"><b>${esc(pm.get(x.user_id)?.display_name||pm.get(x.user_id)?.username||"Member")}</b><small>${esc(x.role)}</small></div></div>`).join("")}`)}
async function showChatMedia(){const r=await db.from("community_attachments").select("file_name,mime_type,storage_path,created_at").eq("conversation_id",active.id).order("created_at",{ascending:false}).limit(50);if(r.error)throw r.error;openModal(`<h2>Shared media</h2>${r.data.map(x=>`<p class="hint">${esc(x.file_name)} · ${esc(x.mime_type)}</p>`).join("")||'<p class="hint">No shared files yet.</p>'}`)}
async function reportConversation(){const reason=prompt("Tell us why you are reporting this conversation:");if(!reason||reason.trim().length<3)return;const r=await db.from("community_reports").insert({reporter_id:user.id,conversation_id:active?.id,reason:reason.trim()});if(r.error)throw r.error;toast("Report submitted for review.")}
function closeModal(){$("modalBackdrop").hidden=true;$("modalBody").innerHTML=""}
document.addEventListener("DOMContentLoaded",()=>init().catch(e=>{console.error(e);toast(e.message||"Community could not load.")}));
})();
