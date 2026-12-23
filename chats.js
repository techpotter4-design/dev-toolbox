(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const BUCKET="community-media";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=s=>new Date(s).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
const params=new URLSearchParams(location.search),conversationId=params.get("conversation"),returnTo=params.get("return")||"community.html";
let user,conversation,participants=[],messages=[],replyId=null,channel=null,settings={},recorder=null,recordStream=null,recorded=[],toastTimer,pinExpiryTimer=null;
const toast=s=>{const el=$("toast");el.textContent=s;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)};
const safe=fn=>Promise.resolve().then(fn).catch(e=>{console.error(e);toast(e.message||"Something went wrong")});
function goBack(){location.href=returnTo}
 
function setTheme() {
  const app = $("chatApp");

  app.classList.toggle(
    "theme-light",
    settings.theme_mode === "light"
  );

  app.classList.remove(
    "effect-network",
    "effect-grid",
    "effect-aurora"
  );

  if (
    settings.wallpaper_effect &&
    settings.wallpaper_effect !== "none"
  ) {
    app.classList.add(
      "effect-" + settings.wallpaper_effect
    );
  }

  const colors = {
    blue: "#102d4b",
    brown: "#3b281e",
    black: "#080a0d",
    white: "#e9eee9",
    red: "#451b22",
    green: "#102b20",
    indigo: "#211d48",
    violet: "#321b46",
    gray: "#30343a",
    emerald: "#064c3b",
    glowing: "#102e36",
    forest: "#091810"
  };

  app.style.backgroundColor =
    colors[settings.wallpaper_color || "forest"];

  app.style.backgroundImage = "";
  app.style.backgroundSize = "";
  app.style.backgroundPosition = "";
  app.style.backgroundRepeat = "";

  if (settings.wallpaper_path) {
    db.storage
      .from(BUCKET)
      .createSignedUrl(settings.wallpaper_path, 3600)
      .then(r => {
        if (r.error) {
          toast("Wallpaper could not load: " + r.error.message);
          return;
        }

        app.style.backgroundImage =
          `url("${r.data.signedUrl}")`;

        app.style.backgroundSize = "contain";
        app.style.backgroundPosition = "center center";
        app.style.backgroundRepeat = "no-repeat";
      })
      .catch(e => {
        toast("Wallpaper loading failed: " + e.message);
      });
  }
}

async function loadSettings(){const r=await db.from("community_chat_user_settings").select("*").eq("user_id",user.id).eq("conversation_id",conversationId).maybeSingle();if(r.error&&r.error.code!=="42P01")throw r.error;settings=r.data||{theme_mode:"dark",wallpaper_color:"forest",wallpaper_effect:"none"};setTheme();$("muteMenuItem").textContent=settings.muted_until&&new Date(settings.muted_until)>new Date()?"Unmute notifications":"Mute notifications"}
async function saveSettings(patch){settings={...settings,...patch,updated_at:new Date().toISOString()};const r=await db.from("community_chat_user_settings").upsert({user_id:user.id,conversation_id:conversationId,...settings},{onConflict:"user_id,conversation_id"});if(r.error)throw r.error;setTheme();$("muteMenuItem").textContent=settings.muted_until&&new Date(settings.muted_until)>new Date()?"Unmute notifications":"Mute notifications"}
async function loadConversation(){const p=await db.from("community_participants").select("user_id,role").eq("conversation_id",conversationId);if(p.error)throw p.error;if(!p.data.some(x=>x.user_id===user.id))throw Error("You are not a member of this conversation.");participants=p.data;const c=await db.from("community_conversations").select("*").eq("id",conversationId).single();if(c.error)throw c.error;conversation=c.data;const ids=participants.map(x=>x.user_id),profiles=await db.from("community_profiles").select("id,username,display_name,avatar_path").in("id",ids);if(profiles.error)throw profiles.error;const peer=profiles.data.find(x=>x.id!==user.id);const title=conversation.kind==="group"?(conversation.title||"Community group"):(peer?.display_name||peer?.username||"Member");$("peerName").textContent=title;$("peerStatus").textContent=conversation.kind==="group"?`${participants.length} members`:"DevToolbox Community";$("peerAvatar").textContent=(title.trim()[0]||"C").toUpperCase();if(peer?.avatar_path){const a=await db.storage.from(BUCKET).createSignedUrl(peer.avatar_path,3600);if(!a.error)$("peerAvatar").innerHTML=`<img src="${esc(a.data.signedUrl)}" alt="">`}if(conversation.kind==="group"&&conversation.posting_mode==="admins"&&!["owner","admin"].includes(participants.find(x=>x.user_id===user.id)?.role)){$("groupNotice").hidden=false;$("groupNotice").textContent="Only group admins can publish messages."}}
async function loadMessages(scroll=true){
 const q=await db.from("community_messages").select("id,conversation_id,sender_id,body,message_type,created_at,edited_at,deleted_at,reply_to,expires_at,community_attachments(id,storage_path,file_name,mime_type,file_size),community_message_reactions(emoji,user_id),community_message_reads(user_id,read_at)").eq("conversation_id",conversationId).or("expires_at.is.null,expires_at.gt."+new Date().toISOString()).order("created_at",{ascending:true}).limit(500);
 if(q.error)throw q.error;let rows=q.data||[];
 const clear=await db.from("community_chat_user_settings").select("cleared_at").eq("user_id",user.id).eq("conversation_id",conversationId).maybeSingle();
 if(clear.error)throw clear.error;if(clear.data?.cleared_at)rows=rows.filter(m=>m.created_at>clear.data.cleared_at);messages=rows;
 const ids=[...new Set(rows.map(m=>m.sender_id))],names=ids.length?await db.from("community_profiles").select("id,display_name,username").in("id",ids):{data:[]};
 if(names.error)throw names.error;const map=new Map((names.data||[]).map(x=>[x.id,x.display_name||x.username||"Member"]));
 const paths=[...new Set(rows.map(m=>m.community_attachments?.[0]?.storage_path).filter(Boolean))],urls={};
 await Promise.all(paths.map(async path=>{const s=await db.storage.from(BUCKET).createSignedUrl(path,3600);if(!s.error)urls[path]=s.data.signedUrl}));
 const pinResult=await db.from("community_conversation_pins").select("message_id,expires_at,created_at").eq("conversation_id",conversationId).maybeSingle();
 if(pinResult.error)throw pinResult.error;const now=Date.now(),pinned=pinResult.data&&new Date(pinResult.data.expires_at).getTime()>now?pinResult.data:null;
 const pinMessage=pinned?rows.find(x=>x.id===pinned.message_id):null,banner=$("pinnedBanner");
 clearTimeout(pinExpiryTimer);if(pinned)pinExpiryTimer=setTimeout(()=>safe(()=>loadMessages(false)),Math.max(1000,new Date(pinned.expires_at).getTime()-Date.now()+1000));
 if(banner){if(pinMessage){banner.hidden=false;banner.innerHTML=`<button class="pinned-jump" data-jump-pin="${pinMessage.id}"><span class="pin-symbol">⌖</span><span><b>Pinned message</b><small>${esc(pinMessage.body||pinMessage.community_attachments?.[0]?.file_name||"Attachment")}</small></span></button><button class="pin-unpin" data-unpin="${pinMessage.id}" aria-label="Unpin message">×</button>`}else{banner.hidden=true;banner.innerHTML=""}}
 const list=$("messageList");
 list.innerHTML=rows.map(m=>{
  const mine=m.sender_id===user.id,a=m.community_attachments?.[0],url=a?urls[a.storage_path]:"",quoted=rows.find(x=>x.id===m.reply_to),reactions=m.community_message_reactions||[],counts={};
  reactions.forEach(x=>counts[x.emoji]=(counts[x.emoji]||0)+1);
  const reactionHtml=Object.entries(counts).map(([emoji,count])=>`<span class="reaction-chip">${esc(emoji)}${count>1?` ${count}`:""}</span>`).join("");
  let media="";if(a&&url){if(a.mime_type?.startsWith("image/"))media=`<img class="message-media" loading="lazy" src="${esc(url)}" alt="${esc(a.file_name)}">`;else if(a.mime_type?.startsWith("video/"))media=`<div class="video-frame"><video class="message-media video" controls playsinline preload="metadata" src="${esc(url)}"></video></div>`;else if(a.mime_type?.startsWith("audio/"))media=`<audio class="message-media audio" controls preload="metadata" src="${esc(url)}"></audio>`;else media=`<a class="file-link" href="${esc(url)}" target="_blank" rel="noopener">▤ ${esc(a.file_name)}</a>`}
  const body=m.deleted_at?"This message was deleted.":m.body||"",code=body.split("\n").length>12||body.length>900,isPinned=!!pinned&&pinned.message_id===m.id;
  return `<article class="message-row ${mine?"mine":""}" data-message="${m.id}" tabindex="0"><div class="message-bubble">${!mine&&conversation.kind==="group"?`<div class="sender-name">${esc(map.get(m.sender_id)||"Member")}</div>`:""}${quoted?`<div class="reply-strip"><div><small>Replying to</small><span>${esc(quoted.body||"Attachment")}</span></div></div>`:""}${m.message_type==="sticker"?"":`<p class="message-text ${code?"code-like":""}">${esc(body)}</p>`}${media}<div class="message-meta">${fmt(m.created_at)}${m.edited_at?" · edited":""}${isPinned?" · Pinned":""}${mine&&(m.community_message_reads||[]).some(x=>x.user_id!==user.id)?" · ✓✓":""}</div></div>${reactionHtml?`<div class="reaction-line">${reactionHtml}</div>`:""}</article>`;
 }).join("")||'<div class="empty-state">No messages yet. Say hello 👋</div>';
 if(scroll)scrollLatest();markRead();
}
function scrollLatest(){const el=$("messageScroll");el.scrollTop=el.scrollHeight}
async function markRead(){const rows=messages.filter(m=>m.sender_id!==user.id).map(m=>({message_id:m.id,user_id:user.id,read_at:new Date().toISOString()}));if(rows.length){const r=await db.from("community_message_reads").upsert(rows,{onConflict:"message_id,user_id"});if(r.error)console.warn("Read receipt update failed",r.error)}}
function canPost(){const role=participants.find(x=>x.user_id===user.id)?.role;if(conversation.kind==="group"&&conversation.posting_mode==="admins"&&!["owner","admin"].includes(role)){toast("Only group admins can post here.");return false}return true}
async function sendMessage(text){const body=text.trim();if(!body)return;if(!canPost())return;const r=await db.from("community_messages").insert({conversation_id:conversationId,sender_id:user.id,body,message_type:"text",reply_to:replyId,expires_at:conversation.disappearing_seconds>0?new Date(Date.now()+conversation.disappearing_seconds*1000).toISOString():null}).select().single();if(r.error)throw r.error;replyId=null;$("replyStrip").hidden=true;$("messageInput").value="";$("messageInput").style.height="40px";await loadMessages();scrollLatest()}
async function uploadFile(file,typeOverride){if(!file)return;if(file.size>25*1024*1024)throw Error("Maximum attachment size is 25 MB.");if(!canPost())return;const name=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,140),path=`${conversationId}/${user.id}/${crypto.randomUUID()}-${name}`;const up=await db.storage.from(BUCKET).upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});if(up.error)throw up.error;const kind=typeOverride||(file.type.startsWith("image/")?"image":file.type.startsWith("video/")?"video":file.type.startsWith("audio/")?"audio":"file");const m=await db.from("community_messages").insert({conversation_id:conversationId,sender_id:user.id,body:file.name||"Attachment",message_type:kind,reply_to:replyId,expires_at:conversation.disappearing_seconds>0?new Date(Date.now()+conversation.disappearing_seconds*1000).toISOString():null}).select().single();if(m.error)throw m.error;const a=await db.from("community_attachments").insert({message_id:m.data.id,conversation_id:conversationId,uploader_id:user.id,storage_path:path,file_name:file.name||"voice-message.webm",mime_type:file.type||"application/octet-stream",file_size:file.size});if(a.error)throw a.error;replyId=null;$("replyStrip").hidden=true;await loadMessages();scrollLatest()}
async function stickerStudio(){const r=await db.from("community_stickers").select("id,user_id,storage_path,caption").order("created_at",{ascending:false}).limit(80);if(r.error)throw r.error;const saved=await db.from("community_saved_stickers").select("sticker_id").eq("user_id",user.id);if(saved.error)throw saved.error;const savedIds=new Set((saved.data||[]).map(x=>x.sticker_id));const rows=await Promise.all((r.data||[]).map(async x=>{const u=await db.storage.from(BUCKET).createSignedUrl(x.storage_path,3600);return {...x,url:u.error?"":u.data.signedUrl,saved:savedIds.has(x.id)}}));showSheet("Stickers",`<p>Tap a sticker to send it. Save favourites or upload your own PNG, WebP or GIF.</p><div class="choice-grid">${rows.filter(x=>x.url).map(x=>`<div class="sticker-card"><img src="${esc(x.url)}" alt="${esc(x.caption||"Sticker")}" style="width:100%;max-height:90px;object-fit:contain"><button class="secondary" data-send-sticker="${x.id}" data-path="${esc(x.storage_path)}">Send</button><button class="secondary" data-save-sticker="${x.id}">${x.saved?"Saved":"Save"}</button></div>`).join("")||"<p>No stickers available yet.</p>"}</div><label>Upload sticker<input id="stickerFile" type="file" accept="image/png,image/webp,image/gif"></label><input id="stickerCaption" maxlength="80" placeholder="Sticker caption"><button class="primary" id="uploadSticker">Upload sticker</button>`,()=>{document.querySelectorAll("[data-send-sticker]").forEach(b=>b.onclick=()=>safe(()=>sendSticker(b.dataset.path)));document.querySelectorAll("[data-save-sticker]").forEach(b=>b.onclick=()=>safe(async()=>{const q=await db.from("community_saved_stickers").upsert({user_id:user.id,sticker_id:b.dataset.saveSticker},{onConflict:"user_id,sticker_id"});if(q.error)throw q.error;b.textContent="Saved"}));$("uploadSticker").onclick=()=>safe(async()=>{const f=$("stickerFile").files[0];if(!f)return toast("Choose an image first.");if(f.size>8*1024*1024)throw Error("Sticker must be under 8 MB.");const path=`stickers/${user.id}/${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`,u=await db.storage.from(BUCKET).upload(path,f,{upsert:false,contentType:f.type});if(u.error)throw u.error;const q=await db.from("community_stickers").insert({user_id:user.id,storage_path:path,caption:$("stickerCaption").value.trim()});if(q.error)throw q.error;toast("Sticker uploaded");await stickerStudio()})})}
async function sendSticker(path){if(!canPost())return;const m=await db.from("community_messages").insert({conversation_id:conversationId,sender_id:user.id,body:"Sticker",message_type:"sticker",reply_to:replyId,expires_at:conversation.disappearing_seconds>0?new Date(Date.now()+conversation.disappearing_seconds*1000).toISOString():null}).select().single();if(m.error)throw m.error;const s=await db.storage.from(BUCKET).download(path);if(s.error)throw s.error;const file=new File([s.data],"sticker.webp",{type:s.data.type||"image/webp"});const upath=`${conversationId}/${user.id}/${crypto.randomUUID()}-sticker.webp`,up=await db.storage.from(BUCKET).upload(upath,file,{upsert:false,contentType:file.type});if(up.error)throw up.error;const a=await db.from("community_attachments").insert({message_id:m.data.id,conversation_id:conversationId,uploader_id:user.id,storage_path:upath,file_name:"sticker.webp",mime_type:file.type,file_size:file.size});if(a.error)throw a.error;replyId=null;$("replyStrip").hidden=true;closeSheet();await loadMessages()}
function showSheet(title,html,bind){$("sheetTitle").textContent=title;$("sheetBody").innerHTML=html;$("overlay").hidden=false;if(bind)bind()}
function closeSheet(){$("overlay").hidden=true;$("sheetBody").innerHTML=""}
function openMessageActions(id){
 const m=messages.find(x=>x.id===id);if(!m)return;
 const actions=[["reply","Reply"],["forward","Forward"],["copy","Copy"],["react","React with emoji"],...(m.sender_id===user.id&&!m.deleted_at?[["edit","Edit"],["delete","Delete"]]:[]),["share","Share"],["pin","Pin for…"],["star","Star"]];
 showSheet("Message actions",`<div class="portrait-actions">${actions.map(([key,label])=>`<button type="button" data-message-choice="${key}">${label}</button>`).join("")}</div>`,()=>document.querySelectorAll("[data-message-choice]").forEach(b=>b.onclick=()=>safe(async()=>{const key=b.dataset.messageChoice;closeSheet();await messageAction(key,id)})));
}
async function messageAction(action,id){
 const m=messages.find(x=>x.id===id);if(!m)return;
 if(action==="reply"){replyId=id;$("replyText").textContent=m.body||"Attachment";$("replyStrip").hidden=false;$("messageInput").focus();return}
 if(action==="copy"){await navigator.clipboard.writeText(m.body||"");toast("Message copied.");return}
 if(action==="react"){
  showSheet("React with your keyboard",`<p>Enter one emoji. Your next reaction replaces your previous reaction on this message.</p><input id="reactionEmojiInput" type="text" inputmode="text" autocomplete="off" maxlength="12" placeholder="Tap here, then choose an emoji from your keyboard"><button class="primary" id="saveKeyboardReaction">Add reaction</button><button class="secondary" id="removeKeyboardReaction">Remove my reaction</button>`,()=>{
   $("reactionEmojiInput").focus();
   $("saveKeyboardReaction").onclick=()=>safe(async()=>{const value=$("reactionEmojiInput").value.trim();let emoji="";if(typeof Intl.Segmenter==="function"){const parts=[...new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(value)];emoji=parts.find(x=>/\p{Extended_Pictographic}/u.test(x.segment))?.segment||""}else emoji=Array.from(value).find(ch=>/\p{Extended_Pictographic}/u.test(ch))||"";if(!emoji)return toast("Choose an emoji from your keyboard.");const r=await db.from("community_message_reactions").upsert({message_id:id,user_id:user.id,emoji},{onConflict:"message_id,user_id"});if(r.error)throw r.error;closeSheet();await loadMessages(false)});
   $("removeKeyboardReaction").onclick=()=>safe(async()=>{const r=await db.from("community_message_reactions").delete().eq("message_id",id).eq("user_id",user.id);if(r.error)throw r.error;closeSheet();await loadMessages(false)});
  });return;
 }
 if(action==="edit"){if(m.sender_id!==user.id)return toast("You can only edit your own messages.");showSheet("Edit message",`<textarea id="editText" rows="5"></textarea><button class="primary" id="saveEdit">Save changes</button>`,()=>{$("editText").value=m.body||"";$("saveEdit").onclick=()=>safe(async()=>{const r=await db.from("community_messages").update({body:$("editText").value.trim(),edited_at:new Date().toISOString()}).eq("id",id).eq("sender_id",user.id);if(r.error)throw r.error;closeSheet();await loadMessages(false)})});return}
 if(action==="delete"){if(m.sender_id!==user.id)return toast("You can only delete your own messages.");if(!confirm("Delete this message for everyone?"))return;const r=await db.from("community_messages").update({deleted_at:new Date().toISOString(),body:""}).eq("id",id).eq("sender_id",user.id);if(r.error)throw r.error;await loadMessages(false);return}
 if(action==="share"){const text=m.body||"Shared attachment";if(navigator.share)await navigator.share({text});else{await navigator.clipboard.writeText(text);toast("Message copied for sharing.")}return}
 if(action==="pin"){showSheet("Pin this message",`<p>Choose how long this message should stay at the top of the conversation.</p><div class="pin-duration-list"><button data-pin-hours="6">6 hours</button><button data-pin-hours="12">12 hours</button><button data-pin-hours="24">24 hours</button></div>`,()=>document.querySelectorAll("[data-pin-hours]").forEach(b=>b.onclick=()=>safe(async()=>{const hours=Number(b.dataset.pinHours),expires_at=new Date(Date.now()+hours*3600000).toISOString(),ins=await db.from("community_conversation_pins").upsert({conversation_id:conversationId,message_id:id,pinned_by:user.id,expires_at,created_at:new Date().toISOString()},{onConflict:"conversation_id"});if(ins.error)throw ins.error;closeSheet();toast(`Pinned for ${hours} hours`);await loadMessages(false)})));return}
 if(action==="star"){const exists=await db.from("community_message_marks").select("message_id").eq("user_id",user.id).eq("message_id",id).eq("mark_type","star").maybeSingle();if(exists.error)throw exists.error;if(exists.data){const d=await db.from("community_message_marks").delete().eq("user_id",user.id).eq("message_id",id).eq("mark_type","star");if(d.error)throw d.error;toast("Star removed")}else{const ins=await db.from("community_message_marks").insert({user_id:user.id,message_id:id,mark_type:"star"});if(ins.error)throw ins.error;toast("Message starred")}await loadMessages(false);return}
 if(action==="forward"){const ps=await db.from("community_participants").select("conversation_id").eq("user_id",user.id).neq("conversation_id",conversationId);if(ps.error)throw ps.error;const ids=ps.data.map(x=>x.conversation_id);if(!ids.length)return toast("No other conversation available to forward to.");const cs=await db.from("community_conversations").select("id,title,kind").in("id",ids);if(cs.error)throw cs.error;showSheet("Forward message",cs.data.map(c=>`<button class="secondary forward-target" data-target="${c.id}">${esc(c.title||(c.kind==="group"?"Group":"Conversation"))}</button>`).join(""),()=>document.querySelectorAll(".forward-target").forEach(b=>b.onclick=()=>safe(async()=>{const r=await db.from("community_messages").insert({conversation_id:b.dataset.target,sender_id:user.id,body:m.body||"Forwarded attachment",message_type:m.message_type||"text",expires_at:conversation.disappearing_seconds>0?new Date(Date.now()+conversation.disappearing_seconds*1000).toISOString():null}).select().single();if(r.error)throw r.error;closeSheet();toast("Message forwarded.")})));return}
}
async function menuAction(action){$("conversationMenu").hidden=true;if(action==="theme"){
 const palettes=[["forest","#091810"],["midnight","#101b2b"],["ocean","#102d4b"],["plum","#321b46"],["slate","#30343a"],["snow","#e9eee9"]];
 showSheet("Chat theme",`<p>Set the reading mode and colour atmosphere. These settings are private to your account.</p><div class="theme-mode-grid"><button class="choice" data-theme-mode="dark">☾ Dark mode</button><button class="choice" data-theme-mode="light">☀ Light mode</button></div><h3>Colour atmosphere</h3><div class="theme-palette">${palettes.map(([name,color])=>`<button class="theme-chip" data-palette="${name}" style="--swatch:${color}" aria-label="${name}"><span></span><small>${name}</small></button>`).join("")}</div>`,()=>{
  document.querySelectorAll("[data-theme-mode]").forEach(b=>b.onclick=()=>safe(async()=>{await saveSettings({theme_mode:b.dataset.themeMode});closeSheet()}));
  document.querySelectorAll("[data-palette]").forEach(b=>b.onclick=()=>safe(async()=>{const map={forest:"forest",midnight:"black",ocean:"blue",plum:"violet",slate:"gray",snow:"white"};await saveSettings({wallpaper_color:map[b.dataset.palette],wallpaper_path:null});closeSheet()}));
 });return;
}if(action==="wallpaper"){
 const colors=["blue","brown","black","white","red","green","indigo","violet","gray","emerald","glowing","forest"];
 showSheet("Wallpaper & background",`<p>Choose a solid background, upload a photo, or add a subtle animated effect.</p><div class="wallpaper-preview" id="wallpaperPreview"></div><h3>Colours</h3><div class="choice-grid">${colors.map(c=>`<button class="choice" data-color="${c}">${c}</button>`).join("")}</div><h3>Photo wallpaper</h3><label class="wallpaper-upload-button">Choose photo from device<input id="wallpaperFile" class="wallpaper-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/*"></label><small id="wallpaperUploadStatus" class="upload-status">Photos are resized before upload.</small><button class="secondary" id="removeWallpaper">Remove photo wallpaper</button><h3>Effects</h3><div class="choice-grid"><button class="choice" data-effect="none">None</button><button class="choice" data-effect="network">Network</button><button class="choice" data-effect="grid">Moving grid</button><button class="choice" data-effect="aurora">Aurora glow</button></div>`,()=>{
  document.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>safe(async()=>{await saveSettings({wallpaper_color:b.dataset.color,wallpaper_path:null});closeSheet()}));
  document.querySelectorAll("[data-effect]").forEach(b=>b.onclick=()=>safe(async()=>{await saveSettings({wallpaper_effect:b.dataset.effect});closeSheet()}));
  $("wallpaperFile").addEventListener("change",e=>safe(async()=>{
   const f=e.target.files?.[0];if(!f)return;const status=$("wallpaperUploadStatus");status.textContent="Preparing photo…";
   if(!f.type.startsWith("image/"))throw Error("Choose an image file.");if(f.size>20*1024*1024)throw Error("Choose an image smaller than 20 MB.");
   let blob=f,type=f.type||"image/jpeg",ext=(f.name.split(".").pop()||"jpg").toLowerCase();
   try{let bitmap;if("createImageBitmap" in window)bitmap=await createImageBitmap(f);else bitmap=await new Promise((resolve,reject)=>{const img=new Image(),url=URL.createObjectURL(f);img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error("This image format cannot be decoded."))};img.src=url});
    const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error("Image editor is unavailable.");ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();const compressed=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.82));if(compressed&&compressed.size){blob=compressed;type="image/jpeg";ext="jpg"}
   }catch(err){if(f.size>8*1024*1024)throw Error("This photo could not be compressed. Choose a JPG or PNG under 8 MB.");}
   if(blob.size>8*1024*1024)throw Error("Photo is still larger than 8 MB after compression. Choose a smaller photo.");
   status.textContent="Uploading photo…";const path=`${conversationId}/${user.id}/${crypto.randomUUID()}-wallpaper.${ext}`,up=await db.storage.from(BUCKET).upload(path,blob,{upsert:false,contentType:type,cacheControl:"3600"});if(up.error)throw Error("Wallpaper upload failed: "+up.error.message);
   await saveSettings({wallpaper_path:path});status.textContent="Wallpaper uploaded and applied.";closeSheet();toast("Wallpaper saved and applied.");
  }));
  $("removeWallpaper").onclick=()=>safe(async()=>{await saveSettings({wallpaper_path:null});closeSheet();toast("Photo wallpaper removed")});
 });return;
}if(action==="search"){showSheet("Search messages",`<input id="searchQuery" placeholder="Search in this conversation"><div id="searchResults"></div>`,()=>{$("searchQuery").oninput=()=>{const q=$("searchQuery").value.toLowerCase();$("searchResults").innerHTML=messages.filter(m=>(m.body||"").toLowerCase().includes(q)).map(m=>`<button class="secondary search-result" data-find="${m.id}">${esc(m.body.slice(0,160))}</button>`).join("")||"<p>No matching messages.</p>";document.querySelectorAll("[data-find]").forEach(b=>b.onclick=()=>{closeSheet();document.querySelector(`[data-message="${b.dataset.find}"]`)?.scrollIntoView({block:"center"})})}});return}if(action==="mute"){const muted=settings.muted_until&&new Date(settings.muted_until)>new Date();await saveSettings({muted_until:muted?null:new Date(Date.now()+365*86400000).toISOString()});toast(muted?"Notifications unmuted":"Conversation muted");return}if(action==="block"){if(conversation.kind!=="private")return toast("Blocking is available in direct conversations.");const peer=participants.find(x=>x.user_id!==user.id)?.user_id;if(!peer)return;if(!confirm("Block this member? They will not be able to send new direct messages to you."))return;const r=await db.from("community_chat_blocks").upsert({blocker_id:user.id,blocked_user_id:peer},{onConflict:"blocker_id,blocked_user_id"});if(r.error)throw r.error;toast("Member blocked");return}if(action==="report"){const peer=participants.find(x=>x.user_id!==user.id)?.user_id||null;showSheet("Report conversation",`<label>Why are you reporting this conversation?<select id="reportReason"><option>Spam</option><option>Harassment or bullying</option><option>Scam or fraud</option><option>Inappropriate content</option><option>Other</option></select></label><textarea id="reportDetails" rows="3" placeholder="Add details (optional)"></textarea><button class="primary" id="submitReport">Submit report</button>`,()=>{$("submitReport").onclick=()=>safe(async()=>{const r=await db.from("community_reports").insert({reporter_id:user.id,reported_user_id:peer,conversation_id:conversationId,reason:$("reportReason").value+": "+$("reportDetails").value,status:"pending"});if(r.error)throw r.error;closeSheet();toast("Report submitted")})});return}if(action==="disappear"){showSheet("Disappearing messages",`<p>New messages will expire after the selected period. This setting applies to the whole conversation.</p><div class="choice-grid"><button class="choice" data-seconds="0">Off</button><button class="choice" data-seconds="86400">1 day</button><button class="choice" data-seconds="259200">3 days</button><button class="choice" data-seconds="604800">1 week</button></div>`,()=>document.querySelectorAll("[data-seconds]").forEach(b=>b.onclick=()=>safe(async()=>{const seconds=Number(b.dataset.seconds),r=await db.from("community_conversations").update({disappearing_seconds:seconds}).eq("id",conversationId);if(r.error)throw r.error;conversation.disappearing_seconds=seconds;closeSheet();toast("Disappearing-message setting updated")})));return}if(action==="export"){const text=messages.map(m=>`[${new Date(m.created_at).toLocaleString()}] ${m.sender_id===user.id?"You":"Member"}: ${m.deleted_at?"[deleted]":m.body||"[attachment]"}`).join("\n");const blob=new Blob([text],{type:"text/plain"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="devtoolbox-chat.txt";a.click();URL.revokeObjectURL(url);return}if(["media","links","documents"].includes(action)){let rows=messages.filter(m=>m.community_attachments?.[0]);if(action==="media")rows=rows.filter(m=>/^(image|video|audio)\//.test(m.community_attachments[0].mime_type));if(action==="links")rows=messages.filter(m=>/https?:\/\/\S+/i.test(m.body||""));if(action==="documents")rows=rows.filter(m=>!/^(image|video|audio)\//.test(m.community_attachments[0].mime_type));showSheet(action[0].toUpperCase()+action.slice(1),rows.map(m=>`<p>${esc(m.community_attachments?.[0]?.file_name||m.body)}</p>`).join("")||"<p>Nothing shared here yet.</p>");return}if(action==="clear"){if(!confirm("Clear this conversation from your view? This will not delete messages for other members."))return;await saveSettings({cleared_at:new Date().toISOString()});await loadMessages();toast("Chat cleared from your view")}}
async function startRecording(){if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error("Voice recording is not supported by this browser.");recordStream=await navigator.mediaDevices.getUserMedia({audio:true});recorded=[];recorder=new MediaRecorder(recordStream);recorder.ondataavailable=e=>{if(e.data.size)recorded.push(e.data)};recorder.onstop=async()=>{recordStream?.getTracks().forEach(t=>t.stop());recordStream=null;const blob=new Blob(recorded,{type:recorder.mimeType||"audio/webm"});if(blob.size){const file=new File([blob],`voice-${Date.now()}.webm`,{type:blob.type||"audio/webm"});await safe(()=>uploadFile(file,"voice"))}};recorder.start();$("recordingBar").hidden=false;$("micButton").disabled=true}
function stopRecording(cancel=false){if(!recorder||recorder.state==="inactive")return;if(cancel)recorder.onstop=()=>recordStream?.getTracks().forEach(t=>t.stop());recorder.stop();$("recordingBar").hidden=true;$("micButton").disabled=false}
function bind(){ $("backButton").onclick=goBack;$("menuButton").onclick=()=>$("conversationMenu").hidden=!$("conversationMenu").hidden;$("conversationMenu").onclick=e=>{const b=e.target.closest("[data-menu]");if(b)safe(()=>menuAction(b.dataset.menu))};$("composer").onsubmit=e=>{e.preventDefault();safe(()=>sendMessage($("messageInput").value))};$("messageInput").oninput=()=>{const t=$("messageInput");t.style.height="40px";t.style.height=Math.min(t.scrollHeight,112)+"px"};$("uploadInput").onchange=e=>{const f=e.target.files?.[0];if(f)safe(()=>uploadFile(f));e.target.value=""};$("stickerButton").onclick=()=>safe(stickerStudio);$("micButton").onclick=()=>safe(startRecording);$("stopRecording").onclick=()=>stopRecording(false);$("cancelRecording").onclick=()=>stopRecording(true);$("cancelReply").onclick=()=>{replyId=null;$("replyStrip").hidden=true};$("closeSheet").onclick=closeSheet;$("overlay").onclick=e=>{if(e.target===$("overlay"))closeSheet()};let pressTimer=null,pressStart=null;
 $("messageList").addEventListener("pointerdown",e=>{const row=e.target.closest(".message-row");if(!row)return;pressStart={x:e.clientX,y:e.clientY};pressTimer=setTimeout(()=>openMessageActions(row.dataset.message),520)});
 ["pointerup","pointercancel","pointerleave"].forEach(type=>$("messageList").addEventListener(type,()=>{clearTimeout(pressTimer);pressTimer=null;pressStart=null}));
 $("messageList").addEventListener("pointermove",e=>{if(pressStart&&Math.hypot(e.clientX-pressStart.x,e.clientY-pressStart.y)>12){clearTimeout(pressTimer);pressTimer=null}});
 $("messageList").addEventListener("contextmenu",e=>{const row=e.target.closest(".message-row");if(row){e.preventDefault();openMessageActions(row.dataset.message)}});
 $("messageList").addEventListener("click",e=>{const jump=e.target.closest("[data-jump-pin]"),unpin=e.target.closest("[data-unpin]");if(jump){document.querySelector(`[data-message="${jump.dataset.jumpPin}"]`)?.scrollIntoView({behavior:"smooth",block:"center"});return}if(unpin)safe(async()=>{const r=await db.from("community_conversation_pins").delete().eq("conversation_id",conversationId);if(r.error)throw r.error;await loadMessages(false);toast("Message unpinned")})});
document.addEventListener("click",e=>{if(!e.target.closest(".conversation-menu")&&!e.target.closest("#menuButton"))$("conversationMenu").hidden=true});window.addEventListener("keydown",e=>{if(e.key==="Escape"){closeSheet();$("conversationMenu").hidden=true}});window.addEventListener("pagehide",()=>{if(channel)db.removeChannel(channel);clearTimeout(pinExpiryTimer);if(recordStream)recordStream.getTracks().forEach(t=>t.stop())});}
async function init(){if(!conversationId)throw Error("No conversation selected. Return to Community and open a chat.");const auth=await db.auth.getUser();if(auth.error)throw auth.error;user=auth.data.user;if(!user){location.replace("index.html");return}bind();await loadConversation();await loadSettings();await loadMessages();channel=db.channel("devtoolbox-chat-"+conversationId).on("postgres_changes",{event:"*",schema:"public",table:"community_messages",filter:"conversation_id=eq."+conversationId},()=>safe(()=>loadMessages(false))).on("postgres_changes",{event:"*",schema:"public",table:"community_message_reactions"},()=>safe(()=>loadMessages(false))).on("postgres_changes",{event:"*",schema:"public",table:"community_conversation_pins",filter:"conversation_id=eq."+conversationId},()=>safe(()=>loadMessages(false))).subscribe();}
init().catch(e=>{console.error(e);$("messageList").innerHTML=`<div class="empty-state">${esc(e.message||"Could not open chat.")}<p><button class="secondary" id="errorBack">Go back</button></p></div>`;document.getElementById("errorBack")?.addEventListener("click",()=>location.href=returnTo)});
})();
