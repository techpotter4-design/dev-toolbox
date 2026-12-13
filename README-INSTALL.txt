DEV TOOLBOX — CHALLENGES SUPABASE FRONTEND UPDATE

The Supabase database migration has already been applied to project xrkqcvhjbpwlimchkodo.
The existing challenges.html and challenges.css in the repository are already aligned with the page IDs used by this script.

Install:
1. Replace the repository's root-level challenges.js with this file.
2. Commit/push the change.
3. Refresh challenges.html after signing in.

What changed:
- Reads the real wallet balance through wallet_get_my_balance().
- Shows the actual balance_available value instead of displaying "+20 coins" as if it were the wallet balance.
- Refreshes the wallet balance after the 20-coin reward is issued.
- Keeps the challenge RPC calls and authenticated-session requirement.
- Does not change wallet, unlock, payment, or authentication logic.

Database:
- challenge_get_daily() and challenge_submit_answer(text) are live.
- The public RPCs are SECURITY INVOKER wrappers; privileged implementations live in private.
- Anonymous execution is revoked; authenticated execution is granted.
- The reward is written to the existing private.coin_wallets and private.coin_ledger tables.
