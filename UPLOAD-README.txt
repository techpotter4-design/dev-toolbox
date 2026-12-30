DEVTOOLBOX EMERALD SETTINGS REBUILD

Upload these five files to the ROOT of https://github.com/techpotter4-design/dev-toolbox (main branch), replacing matching files:

1. settings.html
2. settings.css
3. settings.js
4. pwa.js
5. manifest.webmanifest

No dashboard.html edit is required. The existing dashboard already loads pwa.js; the revised pwa.js adds quiet background refresh for the dashboard balance, activity and unread-notification badge every 45 seconds, when the tab becomes active, and when the device reconnects. It does not reload the page or depend on scrolling.

WHAT CHANGED
- Emerald and forest-green settings interface with responsive mobile navigation.
- Profile editing, password updates and verified email-change flow retained through Supabase Auth.
- Share coins uses the existing wallet_share_coins RPC signature (p_recipient_email, p_amount), with email entry, eight presets and a designed confirmation dialog.
- Human-friendly error messages, custom dialogs, status messages and toast feedback.
- Privacy policy, terms, and personal-data request links.
- Theme preference and device-local reminder preference.
- Install app control with an icon and a friendly browser-menu fallback.
- Quiet dashboard background data refresh without manual reloads.

IMPORTANT BACKEND NOTE
The existing settings code already calls wallet_share_coins. The repository's tracked SQL files do not contain this function definition, so this rebuild retains the existing RPC contract and does not invent a replacement database implementation. Confirm that the function is deployed in Supabase and resolves recipients by authenticated account email, performs an atomic balance transfer, and prevents self-transfers and negative balances.

The existing publishable Supabase key is retained from the project configuration. Never put a Supabase service-role key in browser files.

PWA NOTE
The browser controls whether the native install prompt is available. On Android browsers that do not expose the prompt event, the button explains how to use the browser's own Install app / Add to Home screen option. On iOS, use the browser share/menu flow to add the app to the Home Screen.
