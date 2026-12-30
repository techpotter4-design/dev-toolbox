DEV TOOLBOX — NETWORK LAB DEVELOPER BUILD
========================================

Replace these files in the ROOT of techpotter4-design/dev-toolbox:

network-lab.html
network-lab.css
network-lab-access.js
network-lab-core.js
network-topology.html
network-subnet.html
network-vlan.html
network-routing.html
network-firewall.html
network-wireless.html
network-services.html
network-troubleshoot.html
network-commands.html

Keep your existing /devtoolbox-logo.png, /pwa.js, /sw.js, favicon and manifest assets.

WHAT THIS BUILD DOES
- Rebuilt overview and all nine engineering workspaces with a shared responsive layout.
- Mobile module rail and desktop sidebar remain available on every page.
- Uses the real /devtoolbox-logo.png asset.
- Installs the Supabase JS SDK asynchronously with a primary CDN and a fallback CDN.
- Shows a clear startup error instead of leaving a dark empty screen if access startup fails.
- Verifies the Network Lab entitlement using wallet_list_my_active_unlocks.
- Charges 100 coins only through wallet_unlock_tool after the user explicitly taps Unlock.
- One successful pass opens all nine modules for seven days.
- Checks the server when access is first needed and at expiry; does not poll the wallet while a pass is active.
- Preserves access between modules and tabs using a user-bound local UX cache. The server remains authoritative.
- Engineering records are saved locally and can be exported as JSON.
- Subnet planner calculates IPv4 CIDR details.
- Command library supports platform and keyword filtering and copy-to-clipboard.

IMPORTANT BACKEND CONTRACT
This front end expects these existing authenticated Supabase RPCs:
1. wallet_list_my_active_unlocks()
2. wallet_get_my_balance()
3. wallet_unlock_tool(p_tool_id)

The unlock RPC must perform the 100-coin deduction and entitlement creation atomically on the server, prevent duplicate charges, and return {success, expires_at} or {insufficient_coins, balance, required}. The tool id in this build is:
3c5990c9-7a3b-45a8-8cfe-1073a94694d8

No service-role key is included. The browser cache does not grant entitlement by itself.

QA
JavaScript syntax is checked with Node. HTML structure and required navigation/access IDs are checked before packaging.
