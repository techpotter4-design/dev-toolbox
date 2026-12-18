/* DEV TOOLBOX COMMUNITY — PHONE PUSH NOTIFICATIONS
 * Frontend only. Uses the existing Supabase project and authenticated session.
 * Replace COMMUNITY_VAPID_PUBLIC_KEY with the PUBLIC VAPID key only.
 * Never place VAPID_PRIVATE_KEY, service-role key, or webhook secret here.
 */
(() => {
  'use strict';

  const SUPABASE_URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const COMMUNITY_VAPID_PUBLIC_KEY = 'PASTE_VAPID_PUBLIC_KEY_HERE';
  const TABLE = 'community_push_subscriptions';

  if (!window.supabase?.createClient) {
    console.error('[Community Push] Supabase JS did not load.');
    return;
  }

  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const $ = (id) => document.getElementById(id);
  let currentUser = null;
  let busy = false;

  function toast(message) {
    const el = $('toast');
    if (!el) {
      console.info('[Community Push]', message);
      return;
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function publicKeyBytes(value) {
    const normalized = value.trim().replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
    return Uint8Array.from(raw, (char) => char.charCodeAt(0));
  }

  async function getUser() {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    if (!data?.user) throw new Error('Sign in before enabling phone notifications.');
    currentUser = data.user;
    return currentUser;
  }

  async function getRegistration() {
    if (!('serviceWorker' in navigator)) {
      throw new Error('This browser does not support service workers.');
    }
    // The site's existing sw.js must contain the push and notificationclick
    // handlers shown in COMMUNITY-PUSH-SETUP.txt.
    await navigator.serviceWorker.register('./sw.js');
    return navigator.serviceWorker.ready;
  }

  function setStatus(message, enabled = false, unavailable = false) {
    const status = $('communityPushStatus');
    const enable = $('enableCommunityPush');
    const disable = $('disableCommunityPush');
    if (status) {
      status.textContent = message;
      status.dataset.state = unavailable ? 'error' : enabled ? 'enabled' : 'off';
    }
    if (enable) enable.hidden = enabled;
    if (disable) disable.hidden = !enabled;
  }

  async function refreshStatus() {
    try {
      if (!('Notification' in window) || !('PushManager' in window)) {
        setStatus('Push notifications are not supported here. Use Chrome on Android over HTTPS.', false, true);
        return;
      }
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      if (Notification.permission === 'denied') {
        setStatus('Notifications are blocked. Allow them in your browser site settings.', false, true);
      } else if (subscription) {
        setStatus('Notifications are enabled on this device.', true);
      } else {
        setStatus('Notifications are currently off on this device.');
      }
    } catch (error) {
      setStatus(error.message || 'Could not check notification status.', false, true);
    }
  }

  async function enablePush() {
    if (busy) return;
    busy = true;
    const button = $('enableCommunityPush');
    if (button) { button.disabled = true; button.textContent = 'Enabling…'; }

    try {
      await getUser();
      if (!COMMUNITY_VAPID_PUBLIC_KEY || COMMUNITY_VAPID_PUBLIC_KEY === 'PASTE_VAPID_PUBLIC_KEY_HERE') {
        throw new Error('Add your PUBLIC VAPID key to community-push.js before enabling notifications.');
      }
      if (!('Notification' in window) || !('PushManager' in window)) {
        throw new Error('This browser does not support Web Push. Use Chrome on Android over HTTPS.');
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Notification permission was not granted.');

      const registration = await getRegistration();
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKeyBytes(COMMUNITY_VAPID_PUBLIC_KEY)
        });
      }

      const payload = subscription.toJSON();
      if (!payload.endpoint || !payload.keys?.p256dh || !payload.keys?.auth) {
        throw new Error('The browser returned an incomplete push subscription.');
      }

      const { error } = await db.from(TABLE).upsert({
        user_id: currentUser.id,
        endpoint: payload.endpoint,
        p256dh: payload.keys.p256dh,
        auth: payload.keys.auth,
        updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' });

      if (error) throw error;
      setStatus('Notifications are enabled on this device.', true);
      toast('Phone notifications enabled.');
    } catch (error) {
      console.error('[Community Push] Enable failed:', error);
      setStatus(error.message || 'Could not enable notifications.', false, true);
      toast(error.message || 'Could not enable notifications.');
    } finally {
      busy = false;
      if (button) { button.disabled = false; button.textContent = 'Enable on this phone'; }
    }
  }

  async function disablePush() {
    if (busy) return;
    busy = true;
    const button = $('disableCommunityPush');
    if (button) { button.disabled = true; button.textContent = 'Turning off…'; }

    try {
      await getUser();
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        const { error } = await db.from(TABLE)
          .delete()
          .eq('user_id', currentUser.id)
          .eq('endpoint', subscription.endpoint);
        if (error) throw error;
        await subscription.unsubscribe();
      }

      setStatus('Notifications are off on this device.');
      toast('Phone notifications turned off.');
    } catch (error) {
      console.error('[Community Push] Disable failed:', error);
      setStatus(error.message || 'Could not turn off notifications.', false, true);
      toast(error.message || 'Could not turn off notifications.');
    } finally {
      busy = false;
      if (button) { button.disabled = false; button.textContent = 'Turn off on this phone'; }
    }
  }

  function mountSettings() {
    const profileForm = $('profileForm');
    if (!profileForm || $('communityPushSettings')) return;

    const panel = document.createElement('section');
    panel.id = 'communityPushSettings';
    panel.className = 'push-settings';
    panel.setAttribute('aria-labelledby', 'communityPushTitle');
    panel.innerHTML = `
      <div class="push-settings-copy">
        <span class="push-settings-kicker">PHONE ALERTS</span>
        <h2 id="communityPushTitle">Message notifications</h2>
        <p>Receive an alert for new direct messages and activity in groups you own or administer. Message contents are never shown on your lock screen.</p>
        <small id="communityPushStatus" role="status" aria-live="polite">Checking this device…</small>
      </div>
      <div class="push-settings-actions">
        <button type="button" id="enableCommunityPush" class="primary-button">Enable on this phone</button>
        <button type="button" id="disableCommunityPush" class="push-disable-button" hidden>Turn off on this phone</button>
      </div>`;
    profileForm.insertAdjacentElement('afterend', panel);

    $('enableCommunityPush').addEventListener('click', enablePush);
    $('disableCommunityPush').addEventListener('click', disablePush);
    refreshStatus();
  }

  function openConversationFromNotification() {
    const params = new URLSearchParams(location.search);
    const id = params.get('conversation');
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;

    const list = $('conversationList');
    if (!list) return;

    let attempts = 0;
    let timer = null;
    let observer = null;
    let opened = false;

    const stop = () => {
      if (observer) observer.disconnect();
      if (timer) clearInterval(timer);
    };

    const tryOpen = () => {
      if (opened) return true;
      const target = [...list.querySelectorAll('[data-open-chat]')]
        .find((node) => node.dataset.openChat === id);
      if (!target) return false;

      opened = true;
      target.click();
      params.delete('conversation');
      const query = params.toString();
      history.replaceState({}, '', location.pathname + (query ? `?${query}` : '') + location.hash);
      stop();
      return true;
    };

    observer = new MutationObserver(() => {
      attempts += 1;
      if (tryOpen() || attempts >= 100) stop();
    });
    observer.observe(list, { childList: true, subtree: true });

    if (tryOpen()) return;
    timer = setInterval(() => {
      attempts += 1;
      if (tryOpen() || attempts >= 100) stop();
    }, 200);
  }

  function init() {
    mountSettings();
    openConversationFromNotification();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  // Expose only a small diagnostic surface; never expose credentials.
  window.CommunityPush = Object.freeze({ refreshStatus });
})();
