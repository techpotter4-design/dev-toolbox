(() => {
"use strict";

/* DevToolbox Community Chat — repaired V3 runtime.
   Keeps the existing Supabase project, tables, storage bucket and page element IDs. */

if (!window.supabase?.createClient) {
  const list = document.getElementById("messageList");
  if (list) list.innerHTML = '<div class="empty-state" role="alert">Chat service library failed to load. Check your connection, then reload this page.</div>';
  const status = document.getElementById("peerStatus");
  if (status) status.textContent = "Service unavailable";
  return;
}

const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const BUCKET = "community-media";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[char]));
const fmt = value => new Date(value).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"});
const params = new URLSearchParams(location.search);
const conversationId = params.get("conversation");
const returnTo = params.get("return") || "community.html";

let user, conversation, participants = [], messages = [], replyId = null;
let channel = null, settings = {}, recorder = null, recordStream = null;
let recorded = [], toastTimer = null, pinExpiryTimer = null, loading = false;

function toast(message) {
  const node = $("toast");
  if (!node) return;
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2800);
}
function safe(task) {
  Promise.resolve().then(task).catch(error => {
    console.error("[DevToolbox chat]", error);
    toast(error?.message || "Something went wrong. Please try again.");
  });
}
function goBack() { location.href = returnTo; }
function setStatus(message) {
  const node = $("peerStatus");
  if (node) node.textContent = message;
}
function showLoading(message = "Loading conversation…") {
  const list = $("messageList");
  if (list) list.innerHTML = `<div class="loading-state" role="status">${esc(message)}</div>`;
  setStatus("Connecting…");
}
function showFatalError(error) {
  const message = error?.message || "Could not open this conversation.";
  const list = $("messageList");
  if (list) {
    list.innerHTML = `<div class="empty-state" role="alert">
      <strong>Couldn't load this conversation.</strong>
      <p>${esc(message)}</p>
      <button class="secondary" id="retryChat">Try again</button>
      <button class="secondary" id="errorBack">Go back</button>
    </div>`;
    $("retryChat")?.addEventListener("click", () => safe(init));
    $("errorBack")?.addEventListener("click", goBack);
  }
  setStatus("Connection problem");
}

function setTheme() {
  const app = $("chatApp");
  if (!app) return;

  app.classList.toggle("theme-light", settings.theme_mode === "light");
  app.classList.remove("effect-network", "effect-grid", "effect-aurora");
  if (settings.wallpaper_effect && settings.wallpaper_effect !== "none") {
    app.classList.add("effect-" + settings.wallpaper_effect);
  }

  const colors = {
    blue:"#102d4b", brown:"#3b281e", black:"#080a0d", white:"#e9eee9",
    red:"#451b22", green:"#102b20", indigo:"#211d48", violet:"#321b46",
    gray:"#30343a", emerald:"#064c3b", glowing:"#102e36", forest:"#091810"
  };
  app.style.backgroundColor = colors[settings.wallpaper_color || "forest"] || "#091810";
  app.style.backgroundImage = "";
  app.style.backgroundSize = "";
  app.style.backgroundPosition = "";
  app.style.backgroundRepeat = "";

  if (settings.wallpaper_path) {
    db.storage.from(BUCKET)
      .createSignedUrl(settings.wallpaper_path, 3600)
      .then(result => {
        if (result.error) {
          toast("Wallpaper could not load: " + result.error.message);
          return;
        }
        const wallpaper = result.data.signedUrl;
        app.style.backgroundImage = `
          linear-gradient(rgba(4,10,18,.30), rgba(4,10,18,.30)),
          url("${wallpaper}"),
          url("${wallpaper}")
        `;
        app.style.backgroundSize = "cover, contain, cover";
        app.style.backgroundPosition = "center center";
        app.style.backgroundRepeat = "no-repeat";
      })
      .catch(error => {
        console.error("Wallpaper load failed", error);
        toast("Wallpaper could not be loaded.");
      });
  }
}

async function loadSettings() {
  const result = await db.from("community_chat_user_settings")
    .select("*").eq("user_id", user.id)
    .eq("conversation_id", conversationId).maybeSingle();
  if (result.error && result.error.code !== "42P01") throw result.error;
  settings = result.data || {
    theme_mode:"dark", wallpaper_color:"forest", wallpaper_effect:"none"
  };
  setTheme();
  const mute = $("muteMenuItem");
  if (mute) mute.textContent =
    settings.muted_until && new Date(settings.muted_until) > new Date()
      ? "Unmute notifications" : "Mute notifications";
}

async function saveSettings(patch) {
  settings = {...settings, ...patch, updated_at:new Date().toISOString()};
  const result = await db.from("community_chat_user_settings").upsert({
    user_id:user.id, conversation_id:conversationId, ...settings
  }, {onConflict:"user_id,conversation_id"});
  if (result.error) throw result.error;
  setTheme();
  const mute = $("muteMenuItem");
  if (mute) mute.textContent =
    settings.muted_until && new Date(settings.muted_until) > new Date()
      ? "Unmute notifications" : "Mute notifications";
}

async function loadConversation() {
  const participantResult = await db.from("community_participants")
    .select("user_id,role").eq("conversation_id", conversationId);
  if (participantResult.error) throw participantResult.error;
  participants = participantResult.data || [];
  if (!participants.some(item => item.user_id === user.id)) {
    throw new Error("You are not a member of this conversation.");
  }

  const conversationResult = await db.from("community_conversations")
    .select("*").eq("id", conversationId).single();
  if (conversationResult.error) throw conversationResult.error;
  conversation = conversationResult.data;

  const ids = participants.map(item => item.user_id);
  const profileResult = await db.from("community_profiles")
    .select("id,username,display_name,avatar_path").in("id", ids);
  if (profileResult.error) throw profileResult.error;

  const peer = profileResult.data.find(item => item.id !== user.id);
  const title = conversation.kind === "group"
    ? (conversation.title || "Community group")
    : (peer?.display_name || peer?.username || "Member");

  $("peerName").textContent = title;
  setStatus(conversation.kind === "group"
    ? `${participants.length} members` : "DevToolbox Community");
  $("peerAvatar").textContent = (title.trim()[0] || "C").toUpperCase();

  if (peer?.avatar_path) {
    const avatar = await db.storage.from(BUCKET)
      .createSignedUrl(peer.avatar_path, 3600);
    if (!avatar.error) {
      $("peerAvatar").innerHTML =
        `<img src="${esc(avatar.data.signedUrl)}" alt="${esc(title)}">`;
    }
  }

  if (conversation.kind === "group" &&
      conversation.posting_mode === "admins" &&
      !["owner","admin"].includes(
        participants.find(item => item.user_id === user.id)?.role
      )) {
    $("groupNotice").hidden = false;
    $("groupNotice").textContent = "Only group admins can publish messages.";
  }
}

function renderAttachment(attachment, url) {
  if (!attachment || !url) return "";
  const mime = attachment.mime_type || "";
  if (mime.startsWith("image/")) {
    return `<img class="message-media" loading="lazy" src="${esc(url)}"
      alt="${esc(attachment.file_name || "Image")}">`;
  }
  if (mime.startsWith("video/")) {
    return `<div class="video-frame"><video class="message-media video"
      controls playsinline preload="metadata" src="${esc(url)}"></video></div>`;
  }
  if (mime.startsWith("audio/")) {
    return `<audio class="message-media audio" controls preload="metadata"
      src="${esc(url)}"></audio>`;
  }
  return `<a class="file-link" href="${esc(url)}" target="_blank"
    rel="noopener">▤ ${esc(attachment.file_name || "Download file")}</a>`;
}

async function loadMessages(shouldScroll = true) {
  const query = await db.from("community_messages")
    .select("id,conversation_id,sender_id,body,message_type,created_at,edited_at,deleted_at,reply_to,expires_at,community_attachments(id,storage_path,file_name,mime_type,file_size),community_message_reactions(emoji,user_id),community_message_reads(user_id,read_at)")
    .eq("conversation_id", conversationId)
    .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
    .order("created_at", {ascending:true}).limit(500);
  if (query.error) throw query.error;

  let rows = query.data || [];
  const clearResult = await db.from("community_chat_user_settings")
    .select("cleared_at").eq("user_id", user.id)
    .eq("conversation_id", conversationId).maybeSingle();
  if (clearResult.error) throw clearResult.error;
  if (clearResult.data?.cleared_at) {
    rows = rows.filter(item => item.created_at > clearResult.data.cleared_at);
  }
  messages = rows;

  const senderIds = [...new Set(rows.map(item => item.sender_id))];
  const profiles = senderIds.length
    ? await db.from("community_profiles")
        .select("id,display_name,username").in("id", senderIds)
    : {data:[], error:null};
  if (profiles.error) throw profiles.error;
  const names = new Map((profiles.data || []).map(item => [
    item.id, item.display_name || item.username || "Member"
  ]));

  const paths = [...new Set(rows.map(item =>
    item.community_attachments?.[0]?.storage_path).filter(Boolean))];
  const urls = {};
  await Promise.all(paths.map(async path => {
    const signed = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (!signed.error) urls[path] = signed.data.signedUrl;
  }));

  const pinResult = await db.from("community_conversation_pins")
    .select("message_id,expires_at,created_at")
    .eq("conversation_id", conversationId).maybeSingle();
  if (pinResult.error) throw pinResult.error;
  const pin = pinResult.data &&
    new Date(pinResult.data.expires_at).getTime() > Date.now()
      ? pinResult.data : null;
  const pinMessage = pin ? rows.find(item => item.id === pin.message_id) : null;
  const banner = $("pinnedBanner");

  clearTimeout(pinExpiryTimer);
  if (pin) {
    pinExpiryTimer = setTimeout(
      () => safe(() => loadMessages(false)),
      Math.max(1000, new Date(pin.expires_at).getTime() - Date.now() + 1000)
    );
  }

  if (banner) {
    if (pinMessage) {
      banner.hidden = false;
      banner.innerHTML = `
        <button class="pinned-jump" data-jump-pin="${esc(pinMessage.id)}">
          <span class="pin-symbol">⌖</span>
          <span><b>Pinned message</b><small>${esc(
            pinMessage.body || pinMessage.community_attachments?.[0]?.file_name || "Attachment"
          )}</small></span>
        </button>
        <button class="pin-unpin" data-unpin="${esc(pinMessage.id)}"
          aria-label="Unpin message">×</button>`;
    } else {
      banner.hidden = true;
      banner.innerHTML = "";
    }
  }

  const list = $("messageList");
  list.innerHTML = rows.map(message => {
    const mine = message.sender_id === user.id;
    const attachment = message.community_attachments?.[0];
    const media = renderAttachment(
      attachment, attachment ? urls[attachment.storage_path] : ""
    );
    const quoted = rows.find(item => item.id === message.reply_to);
    const counts = {};
    (message.community_message_reactions || []).forEach(item => {
      counts[item.emoji] = (counts[item.emoji] || 0) + 1;
    });
    const reactions = Object.entries(counts).map(([emoji,count]) =>
      `<span class="reaction-chip" aria-label="${count} reaction${count === 1 ? "" : "s"}">${esc(emoji)}${count > 1 ? `<small>${count}</small>` : ""}</span>`
    ).join("");
    const body = message.deleted_at
      ? "This message was deleted." : (message.body || "");
    const isPinned = !!pin && pin.message_id === message.id;
    const read = mine && (message.community_message_reads || [])
      .some(item => item.user_id !== user.id);

    return `<article class="message-row ${mine ? "mine" : ""}"
      data-message="${esc(message.id)}" tabindex="0">
      <div class="message-bubble${reactions ? " has-reactions" : ""}">
        ${!mine && conversation.kind === "group"
          ? `<div class="sender-name">${esc(names.get(message.sender_id) || "Member")}</div>` : ""}
        ${quoted ? `<div class="reply-strip"><div><small>Replying to</small>
          <span>${esc(quoted.body || "Attachment")}</span></div></div>` : ""}
        ${message.message_type === "sticker"
          ? "" : `<p class="message-text">${esc(body)}</p>`}
        ${media}
        <div class="message-meta">${fmt(message.created_at)}${message.edited_at ? " · edited" : ""}${isPinned ? " · Pinned" : ""}${read ? " · ✓✓" : ""}</div>
        ${reactions ? `<div class="reaction-line">${reactions}</div>` : ""}
      </div>
    </article>`;
  }).join("") || '<div class="empty-state">No messages yet. Say hello 👋</div>';

  if (shouldScroll) scrollLatest();
  await markRead();
}
function scrollLatest() {
  const area = $("messageScroll");
  if (area) area.scrollTop = area.scrollHeight;
}
async function markRead() {
  const receipts = messages.filter(item => item.sender_id !== user.id)
    .map(item => ({
      message_id:item.id, user_id:user.id, read_at:new Date().toISOString()
    }));
  if (!receipts.length) return;
  const result = await db.from("community_message_reads")
    .upsert(receipts, {onConflict:"message_id,user_id"});
  if (result.error) console.warn("Read receipt update failed", result.error);
}
function canPost() {
  const role = participants.find(item => item.user_id === user.id)?.role;
  if (conversation.kind === "group" && conversation.posting_mode === "admins" &&
      !["owner","admin"].includes(role)) {
    toast("Only group admins can post here.");
    return false;
  }
  return true;
}
function clearReply() {
  replyId = null;
  $("replyStrip").hidden = true;
}
async function sendMessage(value) {
  const body = value.trim();
  if (!body || !canPost()) return;
  const result = await db.from("community_messages").insert({
    conversation_id:conversationId, sender_id:user.id, body,
    message_type:"text", reply_to:replyId,
    expires_at:conversation.disappearing_seconds > 0
      ? new Date(Date.now() + conversation.disappearing_seconds * 1000).toISOString()
      : null
  }).select().single();
  if (result.error) throw result.error;
  clearReply();
  $("messageInput").value = "";
  $("messageInput").style.height = "40px";
  await loadMessages();
}
async function uploadFile(file, typeOverride) {
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) throw new Error("Maximum attachment size is 25 MB.");
  if (!canPost()) return;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 140);
  const path = `${conversationId}/${user.id}/${crypto.randomUUID()}-${safeName}`;
  const upload = await db.storage.from(BUCKET).upload(path, file, {
    upsert:false, contentType:file.type || "application/octet-stream"
  });
  if (upload.error) throw upload.error;
  const kind = typeOverride ||
    (file.type.startsWith("image/") ? "image" :
     file.type.startsWith("video/") ? "video" :
     file.type.startsWith("audio/") ? "audio" : "file");
  const message = await db.from("community_messages").insert({
    conversation_id:conversationId, sender_id:user.id, body:file.name || "Attachment",
    message_type:kind, reply_to:replyId,
    expires_at:conversation.disappearing_seconds > 0
      ? new Date(Date.now() + conversation.disappearing_seconds * 1000).toISOString()
      : null
  }).select().single();
  if (message.error) throw message.error;
  const attachment = await db.from("community_attachments").insert({
    message_id:message.data.id, conversation_id:conversationId,
    uploader_id:user.id, storage_path:path,
    file_name:file.name || "voice-message.webm",
    mime_type:file.type || "application/octet-stream", file_size:file.size
  });
  if (attachment.error) throw attachment.error;
  clearReply();
  await loadMessages();
}

async function stickerStudio() {
  const result = await db.from("community_stickers")
    .select("id,user_id,storage_path,caption")
    .order("created_at", {ascending:false}).limit(80);
  if (result.error) throw result.error;
  const saved = await db.from("community_saved_stickers")
    .select("sticker_id").eq("user_id", user.id);
  if (saved.error) throw saved.error;
  const savedIds = new Set((saved.data || []).map(item => item.sticker_id));
  const stickers = await Promise.all((result.data || []).map(async item => {
    const signed = await db.storage.from(BUCKET).createSignedUrl(item.storage_path, 3600);
    return {...item, url:signed.error ? "" : signed.data.signedUrl,
      saved:savedIds.has(item.id)};
  }));

  showSheet("Stickers", `
    <p>Tap a sticker to send it. Save favourites or upload your own PNG, WebP or GIF.</p>
    <div class="choice-grid">${stickers.filter(item => item.url).map(item => `
      <div class="sticker-card">
        <img src="${esc(item.url)}" alt="${esc(item.caption || "Sticker")}"
          style="width:100%;max-height:90px;object-fit:contain">
        <button class="secondary" data-send-sticker data-path="${esc(item.storage_path)}">Send</button>
        <button class="secondary" data-save-sticker="${esc(item.id)}">${item.saved ? "Saved" : "Save"}</button>
      </div>`).join("") || "<p>No stickers available yet.</p>"}</div>
    <label>Upload sticker<input id="stickerFile" type="file" accept="image/png,image/webp,image/gif"></label>
    <input id="stickerCaption" maxlength="80" placeholder="Sticker caption">
    <button class="primary" id="uploadSticker">Upload sticker</button>`, () => {
      document.querySelectorAll("[data-send-sticker]").forEach(button => {
        button.onclick = () => safe(() => sendSticker(button.dataset.path));
      });
      document.querySelectorAll("[data-save-sticker]").forEach(button => {
        button.onclick = () => safe(async () => {
          const savedResult = await db.from("community_saved_stickers").upsert({
            user_id:user.id, sticker_id:button.dataset.saveSticker
          }, {onConflict:"user_id,sticker_id"});
          if (savedResult.error) throw savedResult.error;
          button.textContent = "Saved";
        });
      });
      $("uploadSticker").onclick = () => safe(async () => {
        const file = $("stickerFile").files[0];
        if (!file) return toast("Choose an image first.");
        if (file.size > 8 * 1024 * 1024) throw new Error("Sticker must be under 8 MB.");
        const path = `stickers/${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
        const upload = await db.storage.from(BUCKET).upload(path, file, {
          upsert:false, contentType:file.type
        });
        if (upload.error) throw upload.error;
        const insert = await db.from("community_stickers").insert({
          user_id:user.id, storage_path:path, caption:$("stickerCaption").value.trim()
        });
        if (insert.error) throw insert.error;
        toast("Sticker uploaded");
        await stickerStudio();
      });
    });
}
async function sendSticker(path) {
  if (!canPost()) return;
  const message = await db.from("community_messages").insert({
    conversation_id:conversationId, sender_id:user.id, body:"Sticker",
    message_type:"sticker", reply_to:replyId,
    expires_at:conversation.disappearing_seconds > 0
      ? new Date(Date.now() + conversation.disappearing_seconds * 1000).toISOString()
      : null
  }).select().single();
  if (message.error) throw message.error;
  const download = await db.storage.from(BUCKET).download(path);
  if (download.error) throw download.error;
  const file = new File([download.data], "sticker.webp", {
    type:download.data.type || "image/webp"
  });
  const target = `${conversationId}/${user.id}/${crypto.randomUUID()}-sticker.webp`;
  const upload = await db.storage.from(BUCKET).upload(target, file, {
    upsert:false, contentType:file.type
  });
  if (upload.error) throw upload.error;
  const attachment = await db.from("community_attachments").insert({
    message_id:message.data.id, conversation_id:conversationId,
    uploader_id:user.id, storage_path:target, file_name:"sticker.webp",
    mime_type:file.type, file_size:file.size
  });
  if (attachment.error) throw attachment.error;
  clearReply();
  closeSheet();
  await loadMessages();
}

function showSheet(title, html, bind) {
  $("sheetTitle").textContent = title;
  $("sheetBody").innerHTML = html;
  $("overlay").hidden = false;
  if (bind) bind();
}
function closeSheet() {
  $("overlay").hidden = true;
  $("sheetBody").innerHTML = "";
}
function openMessageActions(id) {
  const message = messages.find(item => item.id === id);
  if (!message) return;
  const actions = [
    ["reply","Reply"], ["forward","Forward"], ["copy","Copy"],
    ["react","React with emoji"],
    ...(message.sender_id === user.id && !message.deleted_at
      ? [["edit","Edit"],["delete","Delete"]] : []),
    ["share","Share"], ["pin","Pin for…"], ["star","Star"]
  ];
  showSheet("Message actions", `<div class="portrait-actions">${
    actions.map(([key,label]) =>
      `<button type="button" data-message-choice="${key}">${label}</button>`
    ).join("")
  }</div>`, () => {
    document.querySelectorAll("[data-message-choice]").forEach(button => {
      button.onclick = () => safe(async () => {
        const action = button.dataset.messageChoice;
        closeSheet();
        await messageAction(action, id);
      });
    });
  });
}
async function messageAction(action, id) {
  const message = messages.find(item => item.id === id);
  if (!message) return;

  if (action === "reply") {
    replyId = id;
    $("replyText").textContent = message.body || "Attachment";
    $("replyStrip").hidden = false;
    $("messageInput").focus();
    return;
  }
  if (action === "copy") {
    await navigator.clipboard.writeText(message.body || "");
    toast("Message copied.");
    return;
  }
  if (action === "react") {
    showSheet("React with your keyboard", `
      <p>Choose one emoji. Your reaction replaces your previous reaction on this message.</p>
      <input id="reactionEmojiInput" type="text" inputmode="text" maxlength="12"
        placeholder="Choose an emoji from your keyboard">
      <button class="primary" id="saveKeyboardReaction">Add reaction</button>
      <button class="secondary" id="removeKeyboardReaction">Remove my reaction</button>`, () => {
      $("saveKeyboardReaction").onclick = () => safe(async () => {
        const value = $("reactionEmojiInput").value.trim();
        let emoji = "";
        if (typeof Intl.Segmenter === "function") {
          const segments = [...new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(value)];
          emoji = segments.find(item => /\p{Extended_Pictographic}/u.test(item.segment))?.segment || "";
        } else {
          emoji = Array.from(value).find(char => /\p{Extended_Pictographic}/u.test(char)) || "";
        }
        if (!emoji) return toast("Choose an emoji from your keyboard.");
        const result = await db.from("community_message_reactions").upsert({
          message_id:id, user_id:user.id, emoji
        }, {onConflict:"message_id,user_id"});
        if (result.error) throw result.error;
        closeSheet();
        await loadMessages(false);
      });
      $("removeKeyboardReaction").onclick = () => safe(async () => {
        const result = await db.from("community_message_reactions").delete()
          .eq("message_id",id).eq("user_id",user.id);
        if (result.error) throw result.error;
        closeSheet();
        await loadMessages(false);
      });
    });
    return;
  }
  if (action === "edit") {
    if (message.sender_id !== user.id) return toast("You can only edit your own messages.");
    showSheet("Edit message", `<textarea id="editText" rows="5"></textarea>
      <button class="primary" id="saveEdit">Save changes</button>`, () => {
      $("editText").value = message.body || "";
      $("saveEdit").onclick = () => safe(async () => {
        const result = await db.from("community_messages").update({
          body:$("editText").value.trim(), edited_at:new Date().toISOString()
        }).eq("id",id).eq("sender_id",user.id);
        if (result.error) throw result.error;
        closeSheet();
        await loadMessages(false);
      });
    });
    return;
  }
  if (action === "delete") {
    if (message.sender_id !== user.id) return toast("You can only delete your own messages.");
    if (!confirm("Delete this message for everyone?")) return;
    const result = await db.from("community_messages").update({
      deleted_at:new Date().toISOString(), body:""
    }).eq("id",id).eq("sender_id",user.id);
    if (result.error) throw result.error;
    await loadMessages(false);
    return;
  }
  if (action === "share") {
    const text = message.body || "Shared attachment";
    if (navigator.share) await navigator.share({text});
    else {
      await navigator.clipboard.writeText(text);
      toast("Message copied for sharing.");
    }
    return;
  }
  if (action === "pin") {
    showSheet("Pin this message", `<p>Choose how long this message should stay at the top.</p>
      <div class="pin-duration-list">
        <button data-pin-hours="6">6 hours</button>
        <button data-pin-hours="12">12 hours</button>
        <button data-pin-hours="24">24 hours</button>
      </div>`, () => {
      document.querySelectorAll("[data-pin-hours]").forEach(button => {
        button.onclick = () => safe(async () => {
          const hours = Number(button.dataset.pinHours);
          const result = await db.from("community_conversation_pins").upsert({
            conversation_id:conversationId, message_id:id, pinned_by:user.id,
            expires_at:new Date(Date.now()+hours*3600000).toISOString(),
            created_at:new Date().toISOString()
          }, {onConflict:"conversation_id"});
          if (result.error) throw result.error;
          closeSheet();
          toast(`Pinned for ${hours} hours`);
          await loadMessages(false);
        });
      });
    });
    return;
  }
  if (action === "star") {
    const existing = await db.from("community_message_marks").select("message_id")
      .eq("user_id",user.id).eq("message_id",id).eq("mark_type","star").maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      const result = await db.from("community_message_marks").delete()
        .eq("user_id",user.id).eq("message_id",id).eq("mark_type","star");
      if (result.error) throw result.error;
      toast("Star removed");
    } else {
      const result = await db.from("community_message_marks").insert({
        user_id:user.id, message_id:id, mark_type:"star"
      });
      if (result.error) throw result.error;
      toast("Message starred");
    }
    await loadMessages(false);
    return;
  }
  if (action === "forward") {
    const participantResult = await db.from("community_participants")
      .select("conversation_id").eq("user_id",user.id).neq("conversation_id",conversationId);
    if (participantResult.error) throw participantResult.error;
    const ids = participantResult.data.map(item => item.conversation_id);
    if (!ids.length) return toast("No other conversation available to forward to.");
    const conversations = await db.from("community_conversations")
      .select("id,title,kind").in("id",ids);
    if (conversations.error) throw conversations.error;
    showSheet("Forward message", conversations.data.map(item =>
      `<button class="secondary forward-target" data-target="${esc(item.id)}">${
        esc(item.title || (item.kind === "group" ? "Group" : "Conversation"))
      }</button>`
    ).join(""), () => {
      document.querySelectorAll(".forward-target").forEach(button => {
        button.onclick = () => safe(async () => {
          const result = await db.from("community_messages").insert({
            conversation_id:button.dataset.target, sender_id:user.id,
            body:message.body || "Forwarded attachment",
            message_type:message.message_type || "text"
          }).select().single();
          if (result.error) throw result.error;
          closeSheet();
          toast("Message forwarded.");
        });
      });
    });
  }
}

async function menuAction(action) {
  $("conversationMenu").hidden = true;

  if (action === "theme") {
    const palettes = [
      ["forest","#091810"],["midnight","#101b2b"],["ocean","#102d4b"],
      ["plum","#321b46"],["slate","#30343a"],["snow","#e9eee9"]
    ];
    showSheet("Chat theme", `
      <p>These settings are private to your account.</p>
      <div class="theme-mode-grid">
        <button class="choice" data-theme-mode="dark">Dark mode</button>
        <button class="choice" data-theme-mode="light">Light mode</button>
      </div><h3>Colour atmosphere</h3><div class="theme-palette">${
        palettes.map(([name,color]) => `<button class="theme-chip" data-palette="${name}"
          style="--swatch:${color}" aria-label="${name}"><span></span><small>${name}</small></button>`).join("")
      }</div>`, () => {
      document.querySelectorAll("[data-theme-mode]").forEach(button => {
        button.onclick = () => safe(async () => {
          await saveSettings({theme_mode:button.dataset.themeMode}); closeSheet();
        });
      });
      document.querySelectorAll("[data-palette]").forEach(button => {
        button.onclick = () => safe(async () => {
          const palette = {forest:"forest",midnight:"black",ocean:"blue",plum:"violet",slate:"gray",snow:"white"};
          await saveSettings({wallpaper_color:palette[button.dataset.palette],wallpaper_path:null});
          closeSheet();
        });
      });
    });
    return;
  }

  if (action === "wallpaper") {
    const colors = ["blue","brown","black","white","red","green","indigo","violet","gray","emerald","glowing","forest"];
    showSheet("Wallpaper & background", `
      <p>Choose a background colour, upload a photo, or add a subtle effect.</p>
      <h3>Colours</h3><div class="choice-grid">${
        colors.map(color => `<button class="choice" data-color="${color}">${color}</button>`).join("")
      }</div>
      <h3>Photo wallpaper</h3>
      <label class="wallpaper-upload-button">Choose photo from device
        <input id="wallpaperFile" class="wallpaper-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/*">
      </label>
      <small id="wallpaperUploadStatus" class="upload-status">Photos are resized before upload.</small>
      <button class="secondary" id="removeWallpaper">Remove photo wallpaper</button>
      <h3>Effects</h3><div class="choice-grid">
        <button class="choice" data-effect="none">None</button>
        <button class="choice" data-effect="network">Network</button>
        <button class="choice" data-effect="grid">Moving grid</button>
        <button class="choice" data-effect="aurora">Aurora glow</button>
      </div>`, () => {
      document.querySelectorAll("[data-color]").forEach(button => {
        button.onclick = () => safe(async () => {
          await saveSettings({wallpaper_color:button.dataset.color,wallpaper_path:null});
          closeSheet();
        });
      });
      document.querySelectorAll("[data-effect]").forEach(button => {
        button.onclick = () => safe(async () => {
          await saveSettings({wallpaper_effect:button.dataset.effect}); closeSheet();
        });
      });
      $("wallpaperFile").addEventListener("change", event => safe(async () => {
        const file = event.target.files?.[0];
        if (!file) return;
        const status = $("wallpaperUploadStatus");
        status.textContent = "Preparing photo…";
        if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
        if (file.size > 20*1024*1024) throw new Error("Choose an image smaller than 20 MB.");

        let blob = file, contentType = file.type || "image/jpeg";
        let extension = (file.name.split(".").pop() || "jpg").toLowerCase();
        try {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1,Math.round(bitmap.width*scale));
          canvas.height = Math.max(1,Math.round(bitmap.height*scale));
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Image editor is unavailable.");
          context.drawImage(bitmap,0,0,canvas.width,canvas.height);
          bitmap.close?.();
          const compressed = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",.82));
          if (compressed?.size) { blob=compressed; contentType="image/jpeg"; extension="jpg"; }
        } catch (error) {
          if (file.size > 8*1024*1024) throw new Error("Choose a JPG or PNG under 8 MB.");
        }
        if (blob.size > 8*1024*1024) throw new Error("Photo is still larger than 8 MB.");
        status.textContent = "Uploading photo…";
        const path = `${conversationId}/${user.id}/${crypto.randomUUID()}-wallpaper.${extension}`;
        const upload = await db.storage.from(BUCKET).upload(path,blob,{
          upsert:false,contentType,cacheControl:"3600"
        });
        if (upload.error) throw new Error("Wallpaper upload failed: "+upload.error.message);
        await saveSettings({wallpaper_path:path});
        closeSheet();
        toast("Wallpaper saved and applied.");
      }));
      $("removeWallpaper").onclick = () => safe(async () => {
        await saveSettings({wallpaper_path:null});
        closeSheet(); toast("Photo wallpaper removed");
      });
    });
    return;
  }

  if (action === "search") {
    showSheet("Search messages", `<input id="searchQuery" placeholder="Search in this conversation">
      <div id="searchResults"></div>`, () => {
      $("searchQuery").oninput = () => {
        const query = $("searchQuery").value.toLowerCase();
        const matches = messages.filter(item => (item.body || "").toLowerCase().includes(query));
        $("searchResults").innerHTML = matches.map(item =>
          `<button class="secondary search-result" data-find="${esc(item.id)}">${esc((item.body || "Attachment").slice(0,160))}</button>`
        ).join("") || "<p>No matching messages.</p>";
        document.querySelectorAll("[data-find]").forEach(button => {
          button.onclick = () => {
            closeSheet();
            document.querySelector(`[data-message="${button.dataset.find}"]`)
              ?.scrollIntoView({block:"center",behavior:"smooth"});
          };
        });
      };
    });
    return;
  }

  if (action === "mute") {
    const muted = settings.muted_until && new Date(settings.muted_until) > new Date();
    await saveSettings({muted_until:muted ? null : new Date(Date.now()+365*86400000).toISOString()});
    toast(muted ? "Notifications unmuted" : "Conversation muted");
    return;
  }
  if (action === "block") {
    if (conversation.kind !== "private") return toast("Blocking is available in direct conversations.");
    const peer = participants.find(item => item.user_id !== user.id)?.user_id;
    if (!peer || !confirm("Block this member?")) return;
    const result = await db.from("community_chat_blocks").upsert({
      blocker_id:user.id, blocked_user_id:peer
    }, {onConflict:"blocker_id,blocked_user_id"});
    if (result.error) throw result.error;
    toast("Member blocked");
    return;
  }
  if (action === "report") {
    const peer = participants.find(item => item.user_id !== user.id)?.user_id || null;
    showSheet("Report conversation", `
      <label>Why are you reporting this conversation?
        <select id="reportReason"><option>Spam</option><option>Harassment or bullying</option>
          <option>Scam or fraud</option><option>Inappropriate content</option><option>Other</option></select>
      </label>
      <textarea id="reportDetails" rows="3" placeholder="Add details (optional)"></textarea>
      <button class="primary" id="submitReport">Submit report</button>`, () => {
      $("submitReport").onclick = () => safe(async () => {
        const result = await db.from("community_reports").insert({
          reporter_id:user.id, reported_user_id:peer, conversation_id:conversationId,
          reason:$("reportReason").value+": "+$("reportDetails").value, status:"pending"
        });
        if (result.error) throw result.error;
        closeSheet(); toast("Report submitted");
      });
    });
    return;
  }
  if (action === "disappear") {
    showSheet("Disappearing messages", `
      <p>New messages will expire after the selected period.</p>
      <div class="choice-grid">
        <button class="choice" data-seconds="0">Off</button>
        <button class="choice" data-seconds="86400">1 day</button>
        <button class="choice" data-seconds="259200">3 days</button>
        <button class="choice" data-seconds="604800">1 week</button>
      </div>`, () => {
      document.querySelectorAll("[data-seconds]").forEach(button => {
        button.onclick = () => safe(async () => {
          const seconds = Number(button.dataset.seconds);
          const result = await db.from("community_conversations")
            .update({disappearing_seconds:seconds}).eq("id",conversationId);
          if (result.error) throw result.error;
          conversation.disappearing_seconds = seconds;
          closeSheet(); toast("Disappearing-message setting updated");
        });
      });
    });
    return;
  }
  if (action === "export") {
    const content = messages.map(item =>
      `[${new Date(item.created_at).toLocaleString()}] ${item.sender_id === user.id ? "You" : "Member"}: ${item.deleted_at ? "[deleted]" : item.body || "[attachment]"}`
    ).join("\n");
    const blob = new Blob([content],{type:"text/plain"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href=url; anchor.download="devtoolbox-chat.txt"; anchor.click();
    URL.revokeObjectURL(url);
    return;
  }
  if (["media","links","documents"].includes(action)) {
    let rows = messages.filter(item => item.community_attachments?.[0]);
    if (action === "media") rows = rows.filter(item =>
      /^(image|video|audio)\//.test(item.community_attachments[0].mime_type || ""));
    if (action === "links") rows = messages.filter(item => /https?:\/\/\S+/i.test(item.body || ""));
    if (action === "documents") rows = rows.filter(item =>
      !/^(image|video|audio)\//.test(item.community_attachments[0].mime_type || ""));
    showSheet(action[0].toUpperCase()+action.slice(1),
      rows.map(item => `<p>${esc(item.community_attachments?.[0]?.file_name || item.body)}</p>`).join("")
      || "<p>Nothing shared here yet.</p>");
    return;
  }
  if (action === "clear") {
    if (!confirm("Clear this conversation from your view? This will not delete messages for other members.")) return;
    await saveSettings({cleared_at:new Date().toISOString()});
    await loadMessages();
    toast("Chat cleared from your view");
  }
}

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new Error("Voice recording is not supported by this browser.");
  }
  recordStream = await navigator.mediaDevices.getUserMedia({audio:true});
  recorded = [];
  recorder = new MediaRecorder(recordStream);
  recorder.ondataavailable = event => { if (event.data.size) recorded.push(event.data); };
  recorder.onstop = async () => {
    recordStream?.getTracks().forEach(track => track.stop());
    recordStream = null;
    const blob = new Blob(recorded,{type:recorder.mimeType || "audio/webm"});
    if (blob.size) {
      const file = new File([blob],`voice-${Date.now()}.webm`,{type:blob.type || "audio/webm"});
      await safe(() => uploadFile(file,"voice"));
    }
  };
  recorder.start();
  $("recordingBar").hidden = false;
  $("micButton").disabled = true;
}
function stopRecording(cancel = false) {
  if (!recorder || recorder.state === "inactive") return;
  if (cancel) recorder.onstop = () => recordStream?.getTracks().forEach(track => track.stop());
  recorder.stop();
  $("recordingBar").hidden = true;
  $("micButton").disabled = false;
}

function bind() {
  $("backButton").onclick = goBack;
  $("menuButton").onclick = () =>
    $("conversationMenu").hidden = !$("conversationMenu").hidden;
  $("conversationMenu").onclick = event => {
    const button = event.target.closest("[data-menu]");
    if (button) safe(() => menuAction(button.dataset.menu));
  };
  $("composer").onsubmit = event => {
    event.preventDefault();
    safe(() => sendMessage($("messageInput").value));
  };
  $("messageInput").oninput = () => {
    const input = $("messageInput");
    input.style.height = "40px";
    input.style.height = Math.min(input.scrollHeight,112)+"px";
  };
  $("uploadInput").onchange = event => {
    const file = event.target.files?.[0];
    if (file) safe(() => uploadFile(file));
    event.target.value = "";
  };
  $("stickerButton").onclick = () => safe(stickerStudio);
  $("micButton").onclick = () => safe(startRecording);
  $("stopRecording").onclick = () => stopRecording(false);
  $("cancelRecording").onclick = () => stopRecording(true);
  $("cancelReply").onclick = clearReply;
  $("closeSheet").onclick = closeSheet;
  $("overlay").onclick = event => { if (event.target === $("overlay")) closeSheet(); };

  let pressTimer = null, pressStart = null;
  $("messageList").addEventListener("pointerdown", event => {
    const row = event.target.closest(".message-row");
    if (!row) return;
    pressStart = {x:event.clientX,y:event.clientY};
    pressTimer = setTimeout(() => openMessageActions(row.dataset.message),520);
  });
  ["pointerup","pointercancel","pointerleave"].forEach(type => {
    $("messageList").addEventListener(type, () => {
      clearTimeout(pressTimer); pressTimer = null; pressStart = null;
    });
  });
  $("messageList").addEventListener("pointermove", event => {
    if (pressStart && Math.hypot(event.clientX-pressStart.x,event.clientY-pressStart.y)>12) {
      clearTimeout(pressTimer); pressTimer = null;
    }
  });
  $("messageList").addEventListener("contextmenu", event => {
    const row = event.target.closest(".message-row");
    if (row) { event.preventDefault(); openMessageActions(row.dataset.message); }
  });
  $("messageList").addEventListener("click", event => {
    const jump = event.target.closest("[data-jump-pin]");
    const unpin = event.target.closest("[data-unpin]");
    if (jump) {
      document.querySelector(`[data-message="${jump.dataset.jumpPin}"]`)
        ?.scrollIntoView({behavior:"smooth",block:"center"});
      return;
    }
    if (unpin) safe(async () => {
      const result = await db.from("community_conversation_pins").delete()
        .eq("conversation_id",conversationId);
      if (result.error) throw result.error;
      await loadMessages(false); toast("Message unpinned");
    });
  });

  document.addEventListener("click", event => {
    if (!event.target.closest(".conversation-menu") && !event.target.closest("#menuButton")) {
      $("conversationMenu").hidden = true;
    }
  });
  window.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeSheet();
      $("conversationMenu").hidden = true;
    }
  });
  window.addEventListener("pagehide", () => {
    if (channel) db.removeChannel(channel);
    clearTimeout(pinExpiryTimer);
    if (recordStream) recordStream.getTracks().forEach(track => track.stop());
  });
}

async function init() {
  if (loading) return;
  loading = true;
  showLoading("Connecting to your conversation…");
  try {
    if (!conversationId) throw new Error("No conversation selected. Return to Community and open a chat.");
    if (!window.supabase?.createClient) throw new Error("The chat service library did not load. Check your internet connection and reload.");
    const auth = await db.auth.getUser();
    if (auth.error) throw auth.error;
    user = auth.data.user;
    if (!user) {
      location.replace("index.html");
      return;
    }

    if (!init.bound) {
      bind();
      init.bound = true;
    }
    await loadConversation();
    await loadSettings();
    await loadMessages();

    if (channel) await db.removeChannel(channel);
    channel = db.channel("devtoolbox-chat-" + conversationId)
      .on("postgres_changes", {
        event:"*", schema:"public", table:"community_messages",
        filter:"conversation_id=eq." + conversationId
      }, () => safe(() => loadMessages(false)))
      .on("postgres_changes", {
        event:"*", schema:"public", table:"community_message_reactions"
      }, () => safe(() => loadMessages(false)))
      .on("postgres_changes", {
        event:"*", schema:"public", table:"community_conversation_pins",
        filter:"conversation_id=eq." + conversationId
      }, () => safe(() => loadMessages(false)))
      .subscribe(status => {
        if (status === "SUBSCRIBED") setStatus(
          conversation.kind === "group" ? `${participants.length} members` : "DevToolbox Community"
        );
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setStatus("Reconnecting…");
      });
  } catch (error) {
    showFatalError(error);
    throw error;
  } finally {
    loading = false;
  }
}
init().catch(error => console.error("Chat initialisation failed",error));

})();