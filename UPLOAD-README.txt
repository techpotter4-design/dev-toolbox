UQVARETHI TECH — LOGIN + LEGAL DOCUMENTS V2

Replace these files in the repository ROOT:
- index.html
- index.css
- terms.html
- privacy-policy.html
- security-policy.html
- security.html (keeps the existing alias in sync)
- policies.html
- legal.css

Keep the existing index.js. It contains the current Supabase authentication behaviour for Email, Google and GitHub and the session restoration logic. The new index.html deliberately preserves its existing element IDs and form structure.

Keep the existing shared assets and backend files, including:
- index.js
- favicon.svg / icon-192.png
- manifest.webmanifest
- pwa.js and sw.js
- dashboard.html and dashboard.css
- payment-guide.html

The sign-in page now links to all four legal documents. The policy pages link back to the workspace and to one another. The install button continues to use the existing index.js install logic.

Important legal note:
These are operational platform documents, not a substitute for review by a qualified Kenyan data-protection/consumer-law professional. Confirm the Operator's full registered legal identity and address, actual processor/vendor configuration, retention schedule and any required registrations before treating the documents as final legal sign-off.

Version: 2.0
Effective date shown in documents: 30 December 2026
