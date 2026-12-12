# DEV TOOLBOX Admin Control Centre

Files:
- `admin.html`
- `admin.css`
- `admin.js`

## Setup
Upload these files to the repository root. The dashboard expects the existing Supabase project and its existing public RPC functions. It uses the publishable/anon client key only; never put a service-role key in browser code.

## Access
The page checks the authenticated user against `payment_is_admin(p_user_id)`. Add authorized administrators to the existing `private.payment_admins` table through a trusted administrator workflow. Non-admin users are redirected.

## Database migration
The AI Coach pricing table and protected RPCs were created using migration `admin_control_center_ai_coach_pricing`:
- `private.ai_coach_tier_config`
- `public.admin_ai_coach_get_config()`
- `public.admin_ai_coach_update_tier(...)`

Initial values: Standard 40, Premium 90, Pro 160 coins; 60-minute sessions. Premium and Pro normal sessions are marked included as initial policy settings. Pro starts with a configurable 10-operation monthly allowance. These settings are configuration only: the existing deployed AI Coach endpoint still uses legacy per-question billing until its session engine is migrated and tested.

## Existing functions used
- `payment_is_admin`
- `wallet_admin_list_coin_orders`
- `wallet_admin_review_coin_order`
- `payment_admin_list_submissions`
- `payment_review_submission`
- `wallet_admin_list_reward_claims`
- `wallet_admin_reject_reward_claim`
- `wallet_admin_issue_pin`

## Important limitations
Wallet balance editing, manual subscription mutation, raw ledger writes, and arbitrary PIN retrieval are intentionally not exposed. The dashboard avoids unsafe direct writes and uses existing server-side functions. Subscription approval uses the existing plan ID and selected duration; plan-name reconciliation remains a separate migration task.

## Deploy
After upload, open `admin.html` while signed in with an account registered in `private.payment_admins`. The dashboard is a frontend page and must be deployed by the site's existing hosting workflow.
