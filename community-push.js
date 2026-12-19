/* DEV TOOLBOX COMMUNITY PUSH SETTINGS
 * Set COMMUNITY_VAPID_PUBLIC_KEY after generating the VAPID pair.
 * Never put the VAPID private key in this file or in GitHub.
 */
(() => {
  'use strict';

  const SUPABASE_URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const COMMUNITY_VAPID_PUBLIC_KEY = 'BLabBYt98iXZZWBw9xAr3ZHSS9zXrw1NZPzmqgp8GVQKZ549HZaewTFFE1PQYCkPGkxhzg8vBxL-w6xIrbp02zk';
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const $ = (id) => document.getElementById(id);
  let currentUser = null;

  function toast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function publicKeyBytes(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from(raw, (char) => char.charCodeAt(0));
  }

  function mountSettings() {
    const profileForm = $('profileForm');
    if (!profileForm || $('communityPushSettings')) return;

    const panel = document.createElement('section');
    panel.id = 'communityPushSettings';
    panel.className = 'push-settings';
    panel.innerHTML = `
      <div class="push-settings-copy">
        <span class="push-settings-kicker">PHONE ALERTS</span>
        <h2>Message notifications</h2>
        <p>Get a phone notification when someone sends you a direct message or when a member posts in a group you own or administer. Tap the alert to open that conversation.</p>
        <small id="communityPushStatus" role="status" aria-live="polite">Checking this device…</small>
      </div>
      <div class="push-settings-actions">
        <button type="button" id="enableCommunityPush" class="primary-button">Enable on this phone</button>
        <button type="button" id="disableCommunityPush" class="push-disable-button">Turn off on this phone</button>
      </div>`;
    profileForm.insertAdjacentElement('afterend', panel);

    $('enableCommunityPush').addEventListener('click', enablePush);
    $('disableCommunityPush').addEventListener('click', disablePush);
    refreshStatus();
  }

  function setStatus(text, enabled = false) {
    const status = $('communityPushStatus');
    if (status) status.textContent = text;
    const enable = $('enableCommunityPush');
    const disable = $('disableCommunityPush');
    if (enable) enable.hidden = enabled;
    if (disable) disable.hidden = !enabled;
  }

  async function getUser() {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Sign in to enable message notifications.');
    currentUser = data.user;
    return currentUser;
  }

  async function getRegistration() {
    if (!('serviceWorker' in navigator)) throw new Error('This browser does not support service workers.');
    await navigator.serviceWorker.register('./sw.js');
    return navigator.serviceWorker.ready;
  }

  async function refreshStatus() {
    try {
      if (!('Notification' in window) || !('PushManager' in window)) {
        setStatus('Push notifications are not supported by this browser. Try installing DevToolbox in Chrome on Android.');
        return;
      }
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      if (Notification.permission === 'denied') {
        setStatus('Notifications are blocked in browser settings. Allow them in Chrome site settings to continue.');
      } else if (subscription) {
        setStatus('Notifications are enabled on this device.', true);
      } else {
        setStatus('Notifications are currently off on this device.');
      }
    } catch (error) {
      setStatus(error.message || 'Could not check notification status.');
    }
  }

  async function enablePush() {
    const button = $('enableCommunityPush');
    if (button) { button.disabled = true; button.textContent = 'Enabling…'; }
    try {
      await getUser();
      if (COMMUNITY_VAPID_PUBLIC_KEY === 'PASTE_VAPID_PUBLIC_KEY_HERE') {
        throw new Error('The VAPID public key has not been added to community-push.js yet. Follow COMMUNITY-PUSH-SETUP.txt first.');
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
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('The browser returned an incomplete push subscription.');
      }

      const { error } = await db.from('community_push_subscriptions').upsert({
        user_id: currentUser.id,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' });
      if (error) throw error;
      setStatus('Notifications are enabled on this device.', true);
      toast('Phone notifications enabled.');
    } catch (error) {
      setStatus(error.message || 'Could not enable notifications.');
      toast(error.message || 'Could not enable notifications.');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Enable on this phone'; }
    }
  }

  async function disablePush() {
    const button = $('disableCommunityPush');
    if (button) { button.disabled = true; button.textContent = 'Turning off…'; }
    try {
      await getUser();
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const { error } = await db.from('community_push_subscriptions')
          .delete().eq('user_id', currentUser.id).eq('endpoint', subscription.endpoint);
        if (error) throw error;
        await subscription.unsubscribe();
      }
      setStatus('Notifications are off on this device.');
      toast('Phone notifications turned off.');
    } catch (error) {
      setStatus(error.message || 'Could not turn off notifications.');
      toast(error.message || 'Could not turn off notifications.');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Turn off on this phone'; }
    }
  }

  // Notification taps open community.html?conversation=<uuid>. Wait for the
  // authenticated inbox to render, then use its existing open-chat handler.
  function openConversationFromNotification() {
    const id = new URLSearchParams(location.search).get('conversation');
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    const list = $('conversationList');
    if (!list) return;
    let attempts = 0;
    let opened = false;
    let fallback = null;
    let observer;
    const stopWatching = () => {
      if (observer) observer.disconnect();
      if (fallback) clearInterval(fallback);
    };
    const tryOpen = () => {
      if (opened) return true;
      const button = [...list.querySelectorAll('[data-open-chat]')]
        .find((node) => node.dataset.openChat === id);
      if (button) {
        opened = true;
        button.click();
        const clean = new URL(location.href);
        clean.searchParams.delete('conversation');
        history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
        stopWatching();
        return true;
      }
      return false;
    };
    observer = new MutationObserver(() => {
      attempts += 1;
      if (tryOpen() || attempts > 100) stopWatching();
    });
    observer.observe(list, { childList: true, subtree: true });
    if (tryOpen()) return;
    // The inbox may already be loading when this script runs.
    fallback = setInterval(() => {
      attempts += 1;
      if (tryOpen() || attempts > 100) stopWatching();
    }, 150);
  }

  document.addEventListener('DOMContentLoaded', () => {
    mountSettings();
    openConversationFromNotification();
  });
})();
