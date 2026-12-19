/* DEVTOOLBOX COMMUNITY V2 ADD-ON
 * Load AFTER community.js. Requires the V2 SQL migration first.
 * Adds personal chat deletion, block/unblock, and admin-only group removal.
 * Existing conversations/messages are never hard-deleted by the "Delete chat" action.
 */
(() => {
  'use strict';
  const URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const db = window.supabase.createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  let user = null, currentConversation = null, currentKind = null, currentRole = null;
  let currentPeer = null, currentTitle = 'Conversation', hidden = new Set(), blocks = new Set();

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
  const toast = message => {
    const el = $('toast');
    if (el) { el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 3000); }
    else alert(message);
  };
  const confirmAction = message => window.confirm(message);

  async function init() {
    const auth = await db.auth.getUser();
    user = auth.data?.user;
    if (!user) return;
    await Promise.all([loadHidden(), loadBlocks()]);
    installCapture();
    addManagementButton();
    watchConversationList();
    watchChatHeader();
  }
  async function loadHidden() {
    const r = await db.from('community_hidden_conversations')
      .select('conversation_id').eq('user_id', user.id);
    if (r.error) throw r.error;
    hidden = new Set((r.data || []).map(x => x.conversation_id));
    applyHidden();
  }
  async function loadBlocks() {
    const r = await db.from('community_user_blocks').select('blocked_id').eq('blocker_id', user.id);
    if (r.error) throw r.error;
    blocks = new Set((r.data || []).map(x => x.blocked_id));
  }
  function applyHidden() {
    const list = $('conversationList');
    if (!list) return;
    list.querySelectorAll('[data-open-chat]').forEach(row => {
      if (hidden.has(row.dataset.openChat)) row.remove();
    });
  }
  function watchConversationList() {
    const list = $('conversationList');
    if (!list || !window.MutationObserver) return;
    new MutationObserver(applyHidden).observe(list, { childList:true, subtree:true });
  }
  function installCapture() {
    document.addEventListener('click', event => {
      const opener = event.target.closest('[data-open-chat],[data-open-group]');
      if (!opener) return;
      currentConversation = opener.dataset.openChat || opener.dataset.openGroup;
      currentKind = opener.dataset.openGroup ? 'group' : null;
      setTimeout(() => refreshCurrentConversation().catch(console.error), 100);
    }, true);
  }
  async function refreshCurrentConversation() {
    if (!currentConversation) return;
    const [c, p] = await Promise.all([
      db.from('community_conversations').select('id,kind,title').eq('id', currentConversation).maybeSingle(),
      db.from('community_participants').select('role,user_id').eq('conversation_id', currentConversation)
    ]);
    if (c.error) throw c.error;
    if (p.error) throw p.error;
    currentKind = c.data?.kind || currentKind;
    currentTitle = c.data?.title || document.getElementById('chatTitle')?.textContent || 'Conversation';
    const mine = (p.data || []).find(x => x.user_id === user.id);
    currentRole = mine?.role || null;
    currentPeer = currentKind === 'group' ? null : (p.data || []).find(x => x.user_id !== user.id)?.user_id || null;
    addManagementButton();
  }
  function watchChatHeader() {
    const header = document.querySelector('.chat-header');
    if (!header || !window.MutationObserver) return;
    new MutationObserver(() => addManagementButton()).observe(header, { childList:true, subtree:true });
  }
  function addManagementButton() {
    const header = document.querySelector('.chat-header');
    if (!header || $('communityV2Manage')) return;
    const button = document.createElement('button');
    button.id = 'communityV2Manage';
    button.type = 'button';
    button.className = 'chat-more community-v2-manage';
    button.textContent = 'Manage';
    button.setAttribute('aria-label', 'Chat and member management');
    button.addEventListener('click', () => openManagement());
    const more = $('chatMoreButton');
    if (more) more.insertAdjacentElement('beforebegin', button);
    else header.appendChild(button);
  }
  function openManagement() {
    if (!currentConversation) { toast('Open a conversation first.'); return; }
    const group = currentKind === 'group';
    const html = `<h2>Conversation controls</h2>
      <p class="community-v2-note">${esc(currentTitle)}</p>
      ${group ? `
        <button type="button" class="community-v2-action" id="v2Members">Manage group members</button>
        <p class="community-v2-note">Only the group owner or an admin can remove members. Admins cannot remove the owner or another admin.</p>
      ` : `
        <button type="button" class="community-v2-action" id="v2Block">${currentPeer && blocks.has(currentPeer) ? 'Unblock member' : 'Block member'}</button>
        <button type="button" class="community-v2-action danger" id="v2DeleteChat">Delete chat from my inbox</button>
        <p class="community-v2-note">Deleting removes this chat only from your inbox. The other person keeps their conversation and messages. Blocking prevents new direct messages in either direction.</p>
      `}`;
    const modal = $('modalBackdrop'), body = $('modalBody');
    if (!modal || !body) { toast('Community modal is unavailable.'); return; }
    body.innerHTML = html;
    modal.hidden = false;
    $('modalClose')?.addEventListener('click', () => { modal.hidden = true; }, { once:true });
    $('v2Block')?.addEventListener('click', () => blockOrUnblock());
    $('v2DeleteChat')?.addEventListener('click', () => deleteOwnChat());
    $('v2Members')?.addEventListener('click', () => listGroupMembers());
  }
  async function blockOrUnblock() {
    if (!currentPeer) return;
    if (blocks.has(currentPeer)) {
      if (!confirmAction('Unblock this member? They will be able to message you again unless they have blocked you.')) return;
      const r = await db.from('community_user_blocks').delete()
        .eq('blocker_id', user.id).eq('blocked_id', currentPeer);
      if (r.error) throw r.error;
      blocks.delete(currentPeer); toast('Member unblocked.');
    } else {
      if (!confirmAction('Block this member? Neither of you will be able to send new direct messages to the other.')) return;
      const r = await db.from('community_user_blocks').insert({ blocker_id:user.id, blocked_id:currentPeer });
      if (r.error) throw r.error;
      blocks.add(currentPeer); toast('Member blocked.');
    }
    $('modalBackdrop').hidden = true;
  }
  async function deleteOwnChat() {
    if (!confirmAction('Delete this chat from your inbox only? The other member keeps their copy and existing messages are not erased.')) return;
    const r = await db.from('community_hidden_conversations').insert({
      user_id:user.id, conversation_id:currentConversation
    });
    if (r.error && r.code !== '23505') throw r.error;
    hidden.add(currentConversation);
    const id = currentConversation;
    $('modalBackdrop').hidden = true;
    $('backToInbox')?.click();
    const row = document.querySelector(`[data-open-chat="${CSS.escape(id)}"]`);
    row?.remove();
    toast('Chat removed from your inbox.');
  }
  async function listGroupMembers() {
    if (!['owner','admin'].includes(currentRole)) {
      toast('Only group admins can manage members.'); return;
    }
    const p = await db.from('community_participants').select('user_id,role')
      .eq('conversation_id', currentConversation);
    if (p.error) throw p.error;
    const ids = (p.data || []).map(x => x.user_id);
    const profiles = await db.from('community_profiles')
      .select('id,display_name,username').in('id', ids);
    if (profiles.error) throw profiles.error;
    const byId = new Map((profiles.data || []).map(x => [x.id,x]));
    const body = $('modalBody');
    body.innerHTML = `<h2>Manage group members</h2><p class="community-v2-note">Removal is restricted to group owners/admins.</p>` +
      (p.data || []).map(member => {
        const profile = byId.get(member.user_id) || {};
        const name = profile.display_name || profile.username || 'Member';
        const allowed = member.user_id !== user.id && member.role !== 'owner' &&
          (currentRole === 'owner' || member.role !== 'admin');
        return `<div class="community-v2-member"><span><b>${esc(name)}</b><small>${esc(member.role)}</small></span>` +
          (allowed ? `<button type="button" data-v2-remove="${esc(member.user_id)}">Remove</button>` : '') + `</div>`;
      }).join('');
    body.querySelectorAll('[data-v2-remove]').forEach(button => {
      button.addEventListener('click', () => removeGroupMember(button.dataset.v2Remove));
    });
  }
  async function removeGroupMember(memberId) {
    if (!confirmAction('Remove this member from the group? Their old messages will remain in the group history, but they will lose access.')) return;
    const r = await db.rpc('community_admin_remove_group_member', {
      p_conversation_id: currentConversation, p_member_id: memberId
    });
    if (r.error) throw r.error;
    toast('Member removed from the group.');
    await listGroupMembers();
  }
  window.addEventListener('error', event => console.error('Community V2:', event.message));
  document.addEventListener('DOMContentLoaded', () => init().catch(error => {
    console.error('Community V2 setup failed:', error);
    toast(error.message || 'Community V2 controls could not load.');
  }));
})();
