UQVARETHI TECH — BUG HUNT V2
================================

REPLACE THESE FILES IN THE DEV-TOOLBOX REPOSITORY ROOT:
1. tool-bughunt.html
2. tool-bughunt.css
3. tool-bughunt.js
4. uqvarethi-mascot.png

KEEP THESE EXISTING ROOT FILES (DO NOT DELETE):
- bughunt-ai-review.js
- bughunt-ai.css
- pwa.js
- manifest.webmanifest
- sw.js
- favicon.svg
- dashboard.html
- terms.html
- privacy-policy.html
- security-policy.html
- bug-hunt-database.sql (existing live schema)

WHAT V2 CHANGES
- Rebuilt mobile-first landing and workspace using UQVARETHI TECH identity and mascot.
- One-page workspace navigation; switching sections does not reload the document.
- Local inspection for JavaScript, TypeScript (rule checks), Python (rule checks), HTML, CSS, SQL and JSON.
- Expanded evidence-based rules for credentials, dynamic execution, XSS sinks, browser storage, command execution, unsafe deserialization, SQL construction, HTML accessibility and common correctness issues.
- JavaScript syntax compile check only; the submitted code is never executed by this local check.
- Severity filters, findings explanations, suggested remediation, JSON export and private report history.
- Existing optional AI second-opinion panel is retained via bughunt-ai-review.js. It requires per-submission consent and has its own server-side checks.
- Install-app control; remains hidden in standalone/installed mode and offers browser installation guidance where a native prompt is unavailable.
- Existing Supabase project, publishable key, Bug Hunt product ID, wallet RPCs and report-save RPC are preserved.

PAYMENT BEHAVIOUR
- Existing server-side wallet unlock is retained: 100 coins for 7 days.
- No browser-side coin deduction and no repeated wallet polling while a user is actively working.
- Access is checked on entry; a local expiry timer closes the workspace when the known pass expires.
- Every backend operation remains subject to server-side entitlement checks where implemented.

IMPORTANT LIMITATIONS
- This is a browser-based local rule engine, not a full compiler, full SAST/taint engine, DAST, dependency vulnerability scanner or runtime test harness.
- TypeScript/Python/HTML/CSS/SQL checks are rule-based and do not replace their language-specific compiler/linter.
- The JavaScript syntax check compiles source for syntax only; it does not run the submitted program.
- AI review is an optional second opinion, not a guarantee. Verify suggestions with tests and review.

VALIDATION PERFORMED FOR THIS PACKAGE
- JavaScript syntax check (Node.js)
- HTML parser check and required element ID checks
- ZIP integrity check
- Mascot asset presence check

NOT PERFORMED
- No live user account was used to spend coins or unlock the page.
- No real customer AI request was submitted.
- No GitHub push or production deployment was performed.

Upload the four replacement files into the repository root. Do not run the old SQL setup again; the live Bug Hunt table, policies, save RPC and wallet functions already exist.
