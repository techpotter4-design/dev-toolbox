DEVTOOLSBOX — CODE ERRORS REBUILD
================================

FILES
-----
tool-errors.html          Page structure and script loading order
tool-errors.css           Responsive dark developer workspace styling
tool-errors.js            Local-first diagnostics, UI, consent flow, reports
tool-errors-backend.js   Supabase Auth, wallet, unlock, AI and report-history adapter

UPLOAD
------
Upload/replace these four files together in the same directory in your GitHub
repository. Keep the filenames exactly as written. The HTML loads the Supabase
SDK first, then tool-errors-backend.js, then tool-errors.js.

DATABASE
--------
This rebuild is wired to the existing Supabase project and Code Explainer records.
The live database was inspected before creating the adapter:
- public.code_explainer_history exists with id, user_id, file_name, language,
  analysis, created_at and report_key columns.
- RLS is enabled and per-user SELECT/INSERT/UPDATE/DELETE policies exist.
- A unique (user_id, report_key) index exists for safe upserts.
- wallet_get_my_balance(), wallet_list_my_active_unlocks(), and
  wallet_unlock_tool(p_tool_id uuid) exist.
- Code Explainer tool ID: 7c5c3e91-18f6-4c24-9ef7-2d37b2b7c401.
- code-explainer Edge Function is ACTIVE, version 2, with JWT verification enabled.

No SQL migration is required for this rebuild. Do not drop or recreate the existing
tables, wallet RPCs, unlock records, or Edge Function as part of uploading these files.

AUTHENTICATION
--------------
The page expects the user's existing DevToolsBox Supabase Auth session to be present
in this browser. Sign in through the main DevToolsBox account page first. This page
does not create a separate account system.

PRIVACY / AI
------------
Local checks run in the browser. Source code is sent to the code-explainer Edge
Function only after the user explicitly approves the single-submission consent
checkbox. The server independently validates the JWT, active unlock, consent version,
approval timestamp and SHA-256 source hash. Saved cloud reports omit source code.

TESTS PERFORMED ON THESE FILES
------------------------------
- Node syntax check passed for tool-errors.js and tool-errors-backend.js.
- HTML parser check passed.
- Every literal DOM ID referenced by tool-errors.js exists in tool-errors.html.
- Backend script is loaded before the page controller.
- Live Supabase schema, policies, indexes, wallet RPC signatures and Edge Function
  status were inspected. No live user transaction or AI request was run.

LIMITATIONS
-----------
The local engine provides useful baseline diagnostics, not a full compiler or
language-server replacement. TypeScript, Python, Java and C/C++ checks are heuristic.
A browser test with a signed-in user is still required to verify live wallet, unlock,
AI provider response and cloud-history behavior in the deployed environment.
