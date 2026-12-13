DEV TOOLBOX — HYBRID BUG HUNT AI REVIEW

Files:
- supabase/functions/bug-hunt-ai-review/index.ts : isolated Supabase Edge Function
- bughunt-ai-review.js : optional browser-side consent and invocation layer
- bughunt-ai.css : isolated styles for the consent dialog and AI results

Integration:
1. Keep the existing tool-bughunt.js, wallet RPCs, unlock logic, report save logic, and SQL unchanged.
2. Add this stylesheet to tool-bughunt.html:
   <link rel="stylesheet" href="bughunt-ai.css">
3. Add this script after the existing tool-bughunt.js script:
   <script defer src="bughunt-ai-review.js"></script>
4. Deploy the Edge Function named bug-hunt-ai-review with JWT verification enabled.
5. It reuses the existing GEMINI_API_KEY and SUPABASE_ANON_KEY server environment variables. It does not read, write, or deduct wallet coins and does not persist submitted source code.

Security behavior:
- Local analysis remains default.
- No network call occurs until the user checks the consent box and clicks the explicit approval button.
- Consent is one-time, expires after five minutes, and is bound to a SHA-256 digest of the exact source.
- Server independently verifies the Supabase user session.
- Server rejects likely hard-coded secrets.
- Request source size is capped at 100,000 characters.
- AI findings are advisory and separate from local findings.

Important:
- The Edge Function uses the same Gemini model identifier as the existing ai-coach-api. Provider model availability must be tested in the deployed project.
- CORS is permissive for static-host compatibility; authentication is enforced by JWT verification and an Auth user lookup. Restrict allowed origins to the production site when its exact origin is confirmed.
- The existing tool-bughunt.css was not available in the current Library retrieval, so this package adds a separate stylesheet and does not overwrite it.

Deployment status (2026-12-13): Supabase Edge Function bug-hunt-ai-review was deployed successfully to project xrkqcvhjbpwlimchkodo as version 1 with verify_jwt enabled. The endpoint has not yet been exercised with a real authenticated user and live Gemini request; deployment status is not the same as an end-to-end pass.
