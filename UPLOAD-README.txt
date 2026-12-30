DEV TOOLBOX — NETWORK LAB EMERALD REFRESH

Replace these existing repository-root files:
1. network-lab.html
2. network-lab.css
3. network-lab-access.js
4. pwa.js

IMPORTANT:
- Keep the existing network-lab-core.js and all existing network-*.html module files.
- Existing module pages already use network-lab.css and network-lab-access.js. The new CSS keeps their shared form/table classes.
- Add this line immediately before </body> in each of these module pages if it is not already present:
  <script defer src="/pwa.js"></script>
  Pages: network-topology.html, network-subnet.html, network-vlan.html,
  network-routing.html, network-firewall.html, network-wireless.html,
  network-services.html, network-troubleshoot.html, network-commands.html.
- The install control appears on the Network Lab overview. Other module pages get a floating install control.
- The existing weekly entitlement remains 100 coins / 7 days and uses the existing wallet RPCs.
- The workspace does not manually reload. Access is rechecked quietly every 60 seconds and when the page becomes visible or the connection returns. Saved module records continue to be stored by network-lab-core.js in local browser storage.
- This package does not modify the Supabase schema or debit logic.

Before replacing, keep a backup of your current files. Test the overview, a module page, access expiry, and PWA installation after upload.
