DEV TOOLBOX — NETWORK LAB PROFESSIONAL REBUILD

Replace these existing files in the repository root:
- network-lab.html
- network-lab.css
- network-lab-access.js
- network-lab-ui.js (new)
- pwa.js

Replace all nine existing module pages:
- network-topology.html
- network-subnet.html
- network-vlan.html
- network-routing.html
- network-firewall.html
- network-wireless.html
- network-services.html
- network-troubleshoot.html
- network-commands.html

Keep the existing network-lab-core.js. It contains the existing calculators, command references and record engine. The new network-lab-ui.js makes its export label consistent with the refreshed UI.

BRAND ASSET:
The pages use the repository-root asset /devtoolbox-logo.png. It already exists in your repository, so do not replace it with text initials or another placeholder.

INSTALL EXPERIENCE:
The Install app control is hidden by default. It appears when the browser reports that the PWA can be installed and the app is not already installed. On Safari for iPhone/iPad, it opens the correct Add to Home Screen instructions. It hides after app installation.

ACCESS EXPERIENCE:
- The existing tool id and 100 coin / 7-day pass are preserved.
- wallet_unlock_tool remains the authoritative debit/unlock RPC.
- wallet_list_my_active_unlocks remains the authoritative entitlement source.
- After a server-confirmed pass is found, its expiry is cached in localStorage for the current signed-in user and shared across module pages and tabs.
- Moving between module pages across module pages and tabs reuses that verified pass and does not call the wallet RPC again.
- The page schedules a single local expiry timer and checks again only once the pass expires (including when returning to a suspended tab).
- It does not poll the wallet every minute.
- A browser with no valid cache performs a server check once.
- A network failure shows an error state, not a false “unpaid” state; no coins are charged by an access check.

SECURITY NOTE:
The local access cache is a user-experience optimisation, not a server-side security boundary. Any future server-backed Network Lab data or execution endpoint must independently validate the user's entitlement on the server. The current suite is a browser-side planning/documentation tool.

PWA NOTE:
The existing /manifest.webmanifest, /sw.js, /devtoolbox-logo.png and /icon-192.png / /icon-512.png assets are reused. The new pwa.js registers the existing service worker and controls the install UI.

TEST:
1. Open network-lab.html signed in with an active pass.
2. Open each module from the mobile module rail; it should enter directly without a wallet check.
3. Reload or open a new tab; a fresh tab checks the entitlement once.
4. Verify a user with no pass sees the 100-coin unlock screen.
5. Let a pass expire; the paywall should appear only after expiry.
6. Verify install action is absent in standalone/installed mode and visible only when install is available (or Safari manual install is supported).
