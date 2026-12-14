DEV TOOLBOX — LEGAL + PWA UPDATE PACKAGE
Prepared: 14 December 2026

FILES TO REPLACE IN REPOSITORY ROOT
- terms.html
- privacy-policy.html
- policies.html

FILES TO ADD TO REPOSITORY ROOT
- security-policy.html
- security.html (compatibility alias; wallet.html currently links here)
- payment-guide.html (index.html already links here)
- manifest.webmanifest
- sw.js
- pwa.js
- offline.html
- devtoolbox-logo.svg
- devtoolbox-logo.png
- icons/icon-192.png
- icons/icon-512.png

PWA ENTRY-POINT PATCHES
1. In index.html and dashboard.html, add this inside <head>:
   <link rel="manifest" href="/manifest.webmanifest">
   <meta name="theme-color" content="#07111d">
2. Add this before </body> in index.html and dashboard.html:
   <script defer src="/pwa.js"></script>
3. Add the same manifest link and pwa.js script to any other HTML page where you want Chrome's install prompt available. PWA manifest should be referenced by every page intended to act as an installable app page.
4. Ensure the site is served over HTTPS and that /sw.js is served from the domain root with JavaScript content type. The service worker scope is '/'.
5. Deploy all files before testing. Clear the old service worker/cache once after the first deployment if an older worker already exists.

SERVICE-WORKER SAFETY
The supplied sw.js deliberately does not cache HTML pages, Supabase requests, auth sessions, wallet balances, payment evidence, private reports or Cheat Sheets. It only stores the offline notice and public static assets. Offline mode therefore does not expose stale private account screens.

LEGAL COMPLETION ITEMS — DO NOT SKIP
- Confirm the full registered legal name of the operator behind Potter Tech Creation and publish its physical business address.
- Confirm the support/privacy/security mailbox is monitored.
- Verify Supabase project region, hosting vendor, AI provider(s), processor agreements and international transfer safeguards.
- Set and implement actual retention periods for payment evidence, audit/ledger records, user content, logs and backups; test account deletion.
- Confirm whether the operator must register with Kenya's ODPC as a controller/processor and complete any required registration.
- Adopt and publish a definitive refund, cancellation, complaints and appeal procedure consistent with applicable consumer law.
- Confirm minimum-age policy and legal jurisdiction after verifying the operator's legal establishment.
- Obtain Kenyan legal review before representing these pages as final legal advice or a guarantee of compliance.

IMPORTANT PRODUCT FACTS REFLECTED
- Coin purchases currently use manual evidence submission and administrator review; the app does not implement an automatic payment-provider API flow.
- Current checkout methods: M-Pesa, Airtel Money and Binance Pay.
- A receipt submission creates a pending order; approved orders use a manually issued, single-use PIN to credit coins.
- A feature configured for 100 coins / 7 days requires a separate server-verified unlock. Coin balance alone does not grant feature access.
- Bug Hunt and Code Errors local analysis run in the browser. Optional AI code explanation requires per-submission consent.
- Cheat Sheets content is saved in the cloud and protected by account ownership plus active-entitlement RLS policies.

This package does not alter database schema, wallet functions, payment configuration or authentication logic.

BRAND ASSETS
- Replace repository favicon.svg with the supplied favicon.svg (same vector emblem as devtoolbox-logo.svg).
- Copy devtoolbox-logo.png to the root if you want a high-resolution brand image in pages/social previews.
- Copy icons/icon-192.png and icons/icon-512.png into a root-level icons/ directory exactly as named; manifest paths depend on this structure.

LEGAL NAVIGATION PATCH
- Keep existing Terms and Privacy links pointing to terms.html and privacy-policy.html.
- Add a Security Policy link to the dashboard legal/navigation area pointing to security-policy.html.
- The new security.html file is included because wallet.html already links to security.html.
- The new payment-guide.html file resolves the existing payment-guide.html link in index.html.
- The sign-up checkbox remains an acknowledgement of Terms and Privacy; retain those links and do not pre-check consent.

GITHUB WRITE STATUS
The repository was inspected through GitHub. An attempted direct update was rejected by GitHub with HTTP 403 (Resource not accessible by integration), so these files have not been committed to the repository. Upload the supplied replacements/additions manually, then apply the HTML integration lines above.
