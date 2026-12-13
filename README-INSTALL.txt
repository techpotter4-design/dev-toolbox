DEV TOOLBOX — NETWORK LAB SUITE
================================

This package rebuilds Network Lab as a suite:
- network-lab.html: gated suite dashboard
- 9 dedicated activity pages, each with its own HTML file
- network-lab-access.js: shared entitlement gate
- network-lab-core.js: shared browser-side activity engine
- network-lab.css: shared responsive design system

ACCESS RULE
The entire Network Lab suite costs 100 coins for 7 days. Unlock once; all 9
activities are available during the same entitlement window. Each page checks
the same existing Supabase wallet entitlement. It uses:
- wallet_list_my_active_unlocks
- wallet_get_my_balance
- wallet_unlock_tool(p_tool_id)

Tool ID: 3c5990c9-7a3b-45a8-8cfe-1073a94694d8

DEPLOY
Upload all files in this package to the repository root:
network-lab.html
network-topology.html
network-subnet.html
network-vlan.html
network-routing.html
network-firewall.html
network-wireless.html
network-services.html
network-troubleshoot.html
network-commands.html
network-lab.css
network-lab-access.js
network-lab-core.js

Then replace the old Network Lab card href in dashboard.html:
href="tool-networklab.html"
with:
href="network-lab.html"

The old tool-networklab.* files can remain temporarily as backup. Do not delete
them until the new pages have been deployed and tested.

IMPORTANT SCOPE / SECURITY
This is a browser-based planning and documentation suite. It does not run real
vendor CLI commands, push configs, scan networks, capture live packets, or
emulate hardware. The entitlement is checked with existing server-side wallet
RPCs before each page shows its UI. Because the tools themselves run locally in
the browser, a technically determined user could tamper with client-side code;
do not store secrets or treat local records as protected server data. Any future
server-side premium action must independently validate the entitlement.

Local browser storage is used for records. Export each module's JSON to back up
its work. Clearing browser data can erase local records.

RESEARCH BASIS
GNS3 documentation distinguishes emulation of actual device images from built-in
simulation and explains that real emulation requires device images and a
server/VM environment. Its topology workspace supports devices, links, notes,
and project maps. This package therefore provides planning and documentation
features, not false claims of a full emulator.

References:
- https://docs.gns3.com/docs
- https://docs.gns3.com/docs/getting-started/your-first-gns3-topology
- https://docs.gns3.com/docs-3.1-en/web-ui/project-topology
- https://networkfortify.com/en/engineering
