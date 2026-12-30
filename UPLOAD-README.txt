UQVARETHI TECH — REGEX DOJO V2
================================

REPLACEMENT FILES
- tool-regex.html
- tool-regex.css
- tool-regex.js
- uqvarethi-mascot.png

ROOT FILE DEPENDENCIES (KEEP THESE EXISTING FILES)
- dashboard.html
- terms.html
- privacy-policy.html
- wallet.html
- login.html
- pwa.js
- sw.js
- manifest.webmanifest
- The existing Supabase project and wallet RPC functions.

UPLOAD
1. Upload the four replacement files to the repository root.
2. Replace the existing tool-regex.html, tool-regex.css and tool-regex.js.
3. Upload uqvarethi-mascot.png to the root. The landing page and access gate both use it.
4. Keep pwa.js, sw.js and manifest.webmanifest. The page loads the existing pwa.js install control.
5. Open tool-regex.html from the live site and test access with an account that has an active pass.

ACCESS CONTRACT PRESERVED
- Supabase project URL and publishable key are the current values supplied for DevToolbox.
- Tool UUID: 3f8a82e6-8eae-41a6-bc06-ab96d32c5274
- Unlock RPC: wallet_unlock_tool({ p_tool_id })
- Active unlock RPC: wallet_list_my_active_unlocks()
- Balance RPC: wallet_get_my_balance()
- Price: 100 coins / 7 days.
- No coins are deducted by the access check. Deduction occurs only when the user explicitly presses Unlock.
- The page does not poll the wallet while the workspace is open. A short session cache avoids repeated checks during the same visit.

MOBILE AND APP BEHAVIOUR
- Mobile-first stacked layout and a fixed/sticky in-page tool switcher.
- Switching sections uses client-side state; it does not reload the document.
- Pattern execution runs inside a Web Worker with a timeout, so an expensive regex is less likely to freeze the main interface.
- Input is capped at 50,000 characters and match output at 5,000 results for mobile stability.
- Pattern snapshots and test cases are stored locally in this browser. They are not synced to an account.
- Dashboard, Terms & Conditions, Privacy Policy and Support links are included.
- The install control uses the existing PWA script and appears only when installation is available (or Safari provides its manual add-to-home-screen flow).

TRAFFIC ANALYTICS
The current repository does not expose a verified analytics property ID, Cloudflare Web Analytics token, or analytics event table. This build does not invent one or send visitor data to an unconfigured third party. To activate site-wide traffic reporting, enable Cloudflare Web Analytics for the deployed Worker/site (or provide the chosen analytics property ID) and add its official beacon snippet to the shared site shell. The app's in-page interactions are ready to be instrumented once the destination is configured.

LEGAL
The page links to the repository's existing terms.html and privacy-policy.html. Review those policies to ensure they accurately describe local browser storage, analytics choices, and the Network Lab / Regex Dojo subscription terms.

VALIDATION
JavaScript syntax and HTML structure were checked locally. Live Supabase unlock and payment deduction were not executed as part of this file build.
