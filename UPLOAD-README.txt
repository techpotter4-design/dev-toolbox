UQVARETHI TECH — ERROR EXPLAINER V2
==================================

REPLACE / ADD THESE FILES IN THE DEV-TOOLBOX REPOSITORY ROOT:
  tool-errors.html             (replace)
  tool-errors.css              (replace)
  tool-errors.js               (replace)
  tool-errors-backend.js       (replace)
  tool-errors-engine.js        (new)
  uqvarethi-mascot.png         (new)

KEEP THESE EXISTING ROOT FILES:
  dashboard.html
  terms.html
  privacy-policy.html
  pwa.js
  sw.js
  manifest.webmanifest

The page links to dashboard.html, terms.html, privacy-policy.html and community.html.
It loads the existing pwa.js installation flow. The install button appears only when
an install prompt is available (or manual iOS Safari instructions are applicable),
and is hidden for installed app mode.

IMPORTANT IMPLEMENTATION NOTES
------------------------------
1. Supabase URL, publishable key, Code Explainer tool UUID, wallet RPC names and
   report-history table are retained from the current repository implementation.
2. Access is checked at page start, on auth changes, and when the page becomes visible.
   There is no 60-second wallet polling while a user is actively working.
3. The AI flow retains explicit single-submission consent. The backend adapter now
   forwards the user's observed error and intent as optional context to the existing
   code-explainer Edge Function. The Edge Function must be checked to ensure it accepts
   and uses these optional fields; unknown JSON fields may simply be ignored.
4. Local analysis is parser-backed for JavaScript/JSX, TypeScript (including a limited
   in-memory compiler check), Python grammar, JSON, HTML DOM parsing and CSS parsing.
   Java/C++ currently receive heuristic checks only; no native compiler is bundled.
5. Runtime sandbox supports JavaScript and HTML only. It uses a sandboxed iframe with
   a restrictive CSP, no same-origin access and no network connections, plus a 4-second
   stop timer. Browser sandboxing is defense-in-depth, not a guarantee against every
   hostile payload. Do not treat it as a substitute for a disposable server/container.
6. The analyzer intentionally reports coverage and limitations. It does not claim to
   prove code is correct, secure, or free of bugs. HTML DOMParser repairs some markup;
   Python parsing is grammar-only; TypeScript checking uses no project tsconfig or
   external dependency declarations.
7. External parser packages are loaded from esm.sh on demand. First use requires an
   internet connection. If they fail to load, the report clearly states the limitation.
8. No analytics token was added. Enable Cloudflare Web Analytics in the Cloudflare
   dashboard for the Workers/Pages deployment. Do not invent or reuse a token.

DEPLOYMENT CHECKLIST
--------------------
- Upload all six files to repository root, preserving exact filenames.
- Confirm the existing code-explainer Edge Function is deployed and the wallet RPCs
  still return the same response contract.
- Test guest, signed-in locked, insufficient coins, successful unlock, active pass,
  expired pass, AI consent accepted/cancelled, report save, and mobile install prompt.
- Test JavaScript syntax errors, TypeScript type errors, Python indentation errors,
  malformed JSON, malformed CSS, HTML accessibility signals and runtime exceptions.
- Confirm terms/privacy links open correctly and dashboard link returns to dashboard.
- Test on a real Android phone and a desktop browser before announcing paid availability.

No live Supabase unlock or deployed-site test was performed while creating this package.


DATABASE CONNECTION UPDATE (V2)
- Uses the existing DevToolbox Supabase project and authenticated session.
- Error Explainer now uses its own product ID (100 coins / 7 days), not Code Explainer.
- AI requests call the error-explainer Edge Function.
- Successful AI reports are saved to public.code_explainer_history through the signed-in user JWT and existing RLS policies.
- Only the diagnostic report is stored; submitted source code is not persisted.
- Saved reports are loaded from the same user-owned table.
- The Edge Function was deployed to Supabase as version 8.
