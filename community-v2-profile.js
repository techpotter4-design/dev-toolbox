/* Community avatar + presence fix.
   Uses the existing community_profiles.avatar_path and community-media bucket. */
(() => {
  'use strict';
  const URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const BUCKET = 'community-media';
  const db = window.supabase.createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
  const $ = id => document.getElementById(id);
  let user = null, profile = null, presence = null;
  let onlineIds = new Set();
  const signed = new Map();

  const toast = message => {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2600);
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));

  async function boot() {
    const auth = await db.auth.getUser();
    user = auth.data?.user;
    if (!user) return;

    const result = await db.from('community_profiles')
      .select('id,avatar_path')
      .eq('id', user.id)
      .maybeSingle();
    if (result.error) throw result.error;
    profile = result.data;

    bindPhotoUpload();
    renderOwnPhoto();
    startLivePresence();
    watchRenderedCards();
  }

  async function signedUrl(path) {
    if (!path) return null;
    if (signed.has(path)) return signed.get(path);
    const result = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (result.error) {
      console.error('Could not read avatar:', result.error);
      return null;
    }
    signed.set(path, result.data.signedUrl);
    return result.data.signedUrl;
  }

  async function renderOwnPhoto() {
    const box = $('profilePhotoPreview');
    if (!box || !profile?.avatar_path) return;
    const url = await signedUrl(profile.avatar_path);
    if (url) box.innerHTML = `<img src="${esc(url)}" alt="Your profile photo">`;
  }

  function bindPhotoUpload() {
    const input = $('profilePhotoInput');
    if (!input || input.dataset.bound === 'yes') return;
    input.dataset.bound = 'yes';
    input.addEventListener('change', async event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        toast('Choose a JPG, PNG or WebP image.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast('Profile photos must be 5 MB or smaller.');
        return;
      }
      const ext = file.type === 'image/png' ? 'png' :
        file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `avatars/${user.id}/${crypto.randomUUID()}.${ext}`;
      const upload = await db.storage.from(BUCKET).upload(path, file, {
        upsert: false, contentType: file.type
      });
      if (upload.error) {
        toast(upload.error.message);
        return;
      }
      const save = await db.from('community_profiles')
        .update({ avatar_path: path, updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (save.error) {
        await db.storage.from(BUCKET).remove([path]);
        toast(save.error.message);
        return;
      }
      profile = { ...(profile || {}), avatar_path: path };
      signed.delete(path);
      await renderOwnPhoto();
      decorateAll();
      toast('Profile photo updated.');
    });
  }

  /* IMPORTANT: use the exact same topic as community.js.
     The old community-presence-v2 topic could not see other members. */
  function startLivePresence() {
    presence = db.channel('community-presence', {
      config: { presence: { key: user.id } }
    })
      .on('presence', { event: 'sync' }, refreshOnline)
      .on('presence', { event: 'join' }, refreshOnline)
      .on('presence', { event: 'leave' }, refreshOnline)
      .subscribe(async status => {
        if (status === 'SUBSCRIBED') {
          await presence.track({
            user_id: user.id,
            online_at: new Date().toISOString()
          });
        }
      });
  }

  function refreshOnline() {
    onlineIds = new Set(Object.keys(presence?.presenceState?.() || {}));
    decorateAll();
  }

  async function avatarFor(id) {
    if (!id) return null;
    const result = await db.from('community_profiles')
      .select('avatar_path').eq('id', id).maybeSingle();
    if (result.error || !result.data?.avatar_path) return null;
    return signedUrl(result.data.avatar_path);
  }

  async function peerForConversation(conversationId) {
    const result = await db.from('community_participants')
      .select('user_id')
      .eq('conversation_id', conversationId)
      .neq('user_id', user.id)
      .limit(1);
    if (result.error) {
      console.error('Could not load chat participant:', result.error);
      return null;
    }
    return result.data?.[0]?.user_id || null;
  }

  function paintAvatar(element, url) {
    if (!element || !url || element.dataset.photoApplied === url) return;
    element.dataset.photoApplied = url;
    element.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy">`;
  }

  function setStatus(element, memberId) {
    if (!element || !memberId) return;
    let dot = element.querySelector('.member-presence-dot');
    if (!dot) {
      dot = document.createElement('i');
      dot.className = 'member-presence-dot';
      element.appendChild(dot);
    }
    const online = onlineIds.has(memberId);
    dot.classList.toggle('is-online', online);
    dot.classList.toggle('is-offline', !online);
    dot.title = online ? 'Online' : 'Offline';
    dot.setAttribute('aria-label', dot.title);
  }

  async function decorateConversation(row) {
    const conversationId = row.dataset.openChat;
    const peerId = await peerForConversation(conversationId);
    if (!peerId) return;
    const imageUrl = await avatarFor(peerId);
    if (imageUrl) paintAvatar(row.querySelector('.avatar'), imageUrl);
    setStatus(row.querySelector('.avatar'), peerId);
  }

  async function decorateMember(row) {
    const memberId = row.querySelector('[data-message-member]')?.dataset.messageMember;
    if (!memberId) return;
    const imageUrl = await avatarFor(memberId);
    if (imageUrl) paintAvatar(row.querySelector('.avatar'), imageUrl);
    setStatus(row.querySelector('.avatar'), memberId);
  }

  function decorateAll() {
    document.querySelectorAll('.conversation[data-open-chat]').forEach(row => {
      decorateConversation(row).catch(console.error);
    });
    document.querySelectorAll('.member-card').forEach(row => {
      decorateMember(row).catch(console.error);
    });
  }

  function watchRenderedCards() {
    const observer = new MutationObserver(decorateAll);
    ['conversationList', 'memberList'].forEach(id => {
      const target = $(id);
      if (target) observer.observe(target, { childList: true, subtree: true });
    });
    decorateAll();
  }

  document.addEventListener('DOMContentLoaded', () => {
    boot().catch(error => {
      console.error('Community avatar/presence fix:', error);
      toast(error.message || 'Profile photos and presence could not load.');
    });
  });
})();
