/* Include this script on every page that should expose the DEV TOOLBOX PWA install flow. */
(() => {
  'use strict';
  const addManifest = () => {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/manifest.webmanifest';
      document.head.appendChild(link);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = '#07111d';
      document.head.appendChild(meta);
    }
  };
  addManifest();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(error => console.warn('DEV TOOLBOX offline worker registration failed:', error)));
  }

  let installPrompt = null;
  let installButton = null;
  const makeButton = () => {
    if (installButton) return installButton;
    installButton = document.createElement('button');
    installButton.type = 'button';
    installButton.textContent = 'Install app';
    installButton.setAttribute('aria-label', 'Install DEV TOOLBOX app');
    installButton.style.cssText = 'position:fixed;z-index:9999;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));border:1px solid #62d6c5;border-radius:10px;padding:12px 16px;background:#10283a;color:#eaffff;font:700 13px system-ui;box-shadow:0 8px 28px #0006;cursor:pointer';
    installButton.addEventListener('click', async () => {
      if (!installPrompt) {
        alert('To install DEV TOOLBOX in Chrome, open the browser menu and choose “Install app” or “Add to Home screen”.');
        return;
      }
      installButton.disabled = true;
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      installButton.remove();
      installButton = null;
    });
    document.body.appendChild(installButton);
    return installButton;
  };

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    makeButton();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    installButton?.remove();
    installButton = null;
  });
})();
