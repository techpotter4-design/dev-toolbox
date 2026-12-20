DEV TOOLBOX — CHALLENGES V2
============================

FILES
- challenges.html
- challenges.css
- challenges.js
- challenges-v2-database.sql

WHAT CHANGED
- 20 scenario-based advanced/expert developer questions covering JavaScript runtime, Node streams, PostgreSQL, Supabase RLS, SSRF, TLS, Kubernetes, distributed locks, API idempotency, networking, JWT, CSRF and concurrency.
- Three visible red X strike marks; no heart indicators.
- Five questions per UTC daily run.
- One 20-coin reward after all five questions are answered correctly.
- Answers remain in the private database schema and are checked by authenticated RPCs.
- Per-question tokens prevent duplicate/replayed submissions from consuming extra strikes or advancing twice.
- Each question has an external technical reference link.

INSTALL
1. Review and run challenges-v2-database.sql in the Supabase SQL Editor. It creates new versioned tables and RPCs; it does not drop or overwrite the legacy challenge tables/RPCs.
2. Replace challenges.html, challenges.css and challenges.js in the GitHub repository root.
3. Keep dashboard.html unchanged; it already links to challenges.html.
4. Hard refresh / clear stale browser cache.
5. Test with a non-production test account: verify correct answers, wrong-answer strike reduction, refresh persistence, failed run, one-time reward, and wallet ledger entry.

REWARD MODEL
One daily run = five questions + three strikes + one +20 coin reward only on successful completion. No partial or failed-run reward. Existing wallet tables and wallet purchase/unlock functions are reused; coin prices are unchanged.

IMPORTANT
This package is prepared but not deployed. The SQL has not been applied, and frontend files have not been uploaded to GitHub.
