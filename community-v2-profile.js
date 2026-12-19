/* Community profile V2: avatar upload + live online indicators.
   Uses existing community_profiles.avatar_path and community-media bucket. */
(() => {
  'use strict';
  const URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const BUCKET = 'community-media';
  const db = window.supabase.createClient(URL, KEY, {auth:{persistSession:true,autoRefreshToken:true}});
  const $ = id => document.getElementById(id);
  let user = null, profile = null, presence = null, onlineIds = new Set(), signed = new Map();
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = s => { const t=$('toast'); if(t){t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500);} };

  async function boot(){
    const a=await db.auth.getUser(); user=a.data?.user; if(!user)return;
    const p=await db.from('community_profiles').select('*').eq('id',user.id).maybeSingle();
    if(p.error)throw p.error; profile=p.data;
    renderOwnPhoto(); bindPhotoUpload(); startLivePresence(); watchRenderedCards();
  }
  function renderOwnPhoto(){
    const box=$('profilePhotoPreview'); if(!box)return;
    if(profile?.avatar_path) signedUrl(profile.avatar_path).then(url=>{
      if(url)box.innerHTML=`<img src="${esc(url)}" alt="Your profile photo">`;
    });
  }
  function bindPhotoUpload(){
    $('profilePhotoInput')?.addEventListener('change',async e=>{
      const file=e.target.files?.[0]; e.target.value=''; if(!file)return;
      if(!['image/jpeg','image/png','image/webp'].includes(file.type))return toast('Choose a JPG, PNG or WebP image.');
      if(file.size>5*1024*1024)return toast('Profile photos must be 5 MB or smaller.');
      const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
      const path=`avatars/${user.id}/${crypto.randomUUID()}.${ext}`;
      const up=await db.storage.from(BUCKET).upload(path,file,{upsert:false,contentType:file.type});
      if(up.error)return toast(up.error.message);
      const save=await db.from('community_profiles').update({avatar_path:path,updated_at:new Date().toISOString()}).eq('id',user.id);
      if(save.error){await db.storage.from(BUCKET).remove([path]);return toast(save.error.message);}
      profile.avatar_path=path; renderOwnPhoto(); decorateAll(); toast('Profile photo updated.');
    });
  }
  async function signedUrl(path){
    if(signed.has(path))return signed.get(path);
    const r=await db.storage.from(BUCKET).createSignedUrl(path,3600);
    if(r.error)return null; signed.set(path,r.data.signedUrl);return r.data.signedUrl;
  }
  function startLivePresence(){
    presence=db.channel('community-presence-v2',{config:{presence:{key:user.id}}})
      .on('presence',{event:'sync'},refreshOnline)
      .on('presence',{event:'join'},refreshOnline)
      .on('presence',{event:'leave'},refreshOnline)
      .subscribe(async status=>{if(status==='SUBSCRIBED')await presence.track({user_id:user.id,online_at:new Date().toISOString()});});
  }
  function refreshOnline(){
    onlineIds=new Set(Object.keys(presence.presenceState()||{}));
    decorateAll();
  }
  function decorateAll(){
    document.querySelectorAll('.conversation[data-open-chat]').forEach(async row=>{
      const convId=row.dataset.openChat;
      const copy=row.querySelector('.conversation-copy b')?.textContent||'';
      const img=await findAvatarForConversation(convId);
      if(img)paintAvatar(row.querySelector('.avatar'),img);
      const peer=await peerForConversation(convId);
      setStatus(row.querySelector('.avatar'),peer);
    });
    document.querySelectorAll('.member-card').forEach(async row=>{
      const id=row.querySelector('[data-message-member]')?.dataset.messageMember;
      if(!id)return;
      const img=await avatarFor(id); if(img)paintAvatar(row.querySelector('.avatar'),img);
      setStatus(row.querySelector('.avatar'),id);
    });
  }
  async function avatarFor(id){
    const r=await db.from('community_profiles').select('avatar_path').eq('id',id).maybeSingle();
    if(r.error||!r.data?.avatar_path)return null;return signedUrl(r.data.avatar_path);
  }
  async function peerForConversation(id){
    const r=await db.from('community_participants').select('user_id').eq('conversation_id',id).neq('user_id',user.id).limit(1);
    return r.data?.[0]?.user_id||null;
  }
  async function findAvatarForConversation(id){
    const peer=await peerForConversation(id);return peer?avatarFor(peer):null;
  }
  function paintAvatar(el,url){
    if(!el||el.dataset.photoApplied===url)return;
    el.dataset.photoApplied=url;el.innerHTML=`<img src="${esc(url)}" alt="" loading="lazy">`;
  }
  function setStatus(el,id){
    if(!el||!id)return;
    let dot=el.querySelector('.member-presence-dot');
    if(!dot){dot=document.createElement('i');dot.className='member-presence-dot';el.append(dot);}
    const online=onlineIds.has(id);
    dot.classList.toggle('is-online',online);dot.classList.toggle('is-offline',!online);
    dot.title=online?'Online':'Offline';dot.setAttribute('aria-label',dot.title);
  }
  function watchRenderedCards(){
    const targets=['conversationList','memberList'];
    const observer=new MutationObserver(()=>decorateAll());
    targets.forEach(id=>{if($(id))observer.observe($(id),{childList:true,subtree:true});});
    const profileObserver=new MutationObserver(()=>renderOwnPhoto());
    if($('screen-profile'))profileObserver.observe($('screen-profile'),{childList:true,subtree:true});
    decorateAll();
  }
  document.addEventListener('DOMContentLoaded',()=>boot().catch(e=>{console.error('Community profile V2',e);toast(e.message||'Profile upgrade could not load.');}));
})();
