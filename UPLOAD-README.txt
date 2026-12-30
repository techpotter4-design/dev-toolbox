UQVARETHI TECH — CHEAT SHEETS V2
================================

REPLACE THESE ROOT-LEVEL FILES
- cheat-sheets.html
- cheat-sheets.css
- cheat-sheets.js

ADD THIS BRAND ASSET
- uqvarethi-mascot.png

KEEP THESE EXISTING ROOT FILES
- pwa.js
- manifest.webmanifest
- sw.js
- devtoolbox-logo.png (favicon / existing app icon)
- cheat-sheets.sql (existing table and access setup; do not replace or rerun for this UI rebuild)

WHAT V2 INCLUDES
- New UQVARETHI TECH identity and the uploaded mascot on the landing page.
- Black / neon-green / white visual system, responsive desktop and mobile navigation.
- Eight curated starter references: Git, HTML, CSS, JavaScript, Python, SQL, Networking and Linux.
- Search across titles, topics, languages, explanations and code.
- Topic filters, skill-level filter, recommended / A–Z / recent sorting.
- Reference viewer with section-by-section copy and Copy All.
- Save-for-later and explored tracking, stored locally per signed-in user/device.
- Personal references: create and save notes to the existing public.cheat_sheets table.
- Existing Supabase session storage key and correct publishable key retained.
- Existing paid-access contract retained: 100 coins for 7 days, verified through the existing wallet RPCs.
- No repeated wallet polling while the user is reading. Entitlement is checked at entry; the database RLS policies remain the final authority for personal reference records.
- Install control uses the existing pwa.js + manifest.webmanifest. It is shown only when the browser reports that installation is available (or Safari's Add to Home Screen flow applies).

INSTALLATION
1. Upload the three replacement files to the repository root, replacing the existing cheat-sheets.html, cheat-sheets.css and cheat-sheets.js.
2. Upload uqvarethi-mascot.png to the same repository root.
3. Keep the existing pwa.js, manifest.webmanifest, sw.js, devtoolbox-logo.png and cheat-sheets.sql unchanged.
4. Open cheat-sheets.html from the signed-in app.

DATABASE NOTES
- This UI rebuild does not introduce a new table or change the existing schema.
- Personal references continue to use public.cheat_sheets and its existing row-level security policies.
- Paid access continues to use tool ID a46c1b4d-7f32-4e95-9d4b-6e82a1c5f903 and wallet_unlock_tool({p_tool_id}).
- Unlock is only attempted after the user explicitly presses the unlock button. A failed access check does not itself deduct coins.

VALIDATION
- JavaScript syntax checked with Node.js.
- HTML IDs and referenced local assets checked for consistency.
- Live Supabase sign-in, live wallet unlock and deployed browser testing have not been performed as part of this package build.
