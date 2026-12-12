# DEV TOOLBOX Admin Control Centre rebuild

## Files
- `admin.html`
- `admin.css`
- `admin.js`

## Installation
Replace the three existing files in the root of `techpotter4-design/dev-toolbox` with these files. Keep the filenames and paths exactly as shown. Do not upload the files into a nested folder.

## PIN issuance workflow
1. Customer submits a coin purchase order with delivery channel and destination.
2. Admin independently verifies the transaction.
3. Admin approves the order from Coin Purchase Orders.
4. Admin opens PIN & Voucher Control and selects Generate PIN.
5. The existing protected `wallet_admin_issue_pin` RPC re-checks the admin, approved order, customer, product type and coin amount.
6. The PIN is shown once. Admin copies and manually sends it to the customer's destination.
7. Customer redeems the PIN through the customer redemption flow.

The dashboard does not automatically send PINs. It does not show stored PIN hashes or previously issued plaintext PINs.

## Important integration notes
- Uses the existing Supabase project URL and browser publishable key already present in the current admin script. Never put a service-role key in browser code.
- Uses existing RPCs: `payment_is_admin`, `wallet_admin_list_coin_orders`, `wallet_admin_review_coin_order`, `payment_admin_list_submissions`, `payment_review_submission`, `wallet_admin_list_reward_claims`, `wallet_admin_reject_reward_claim`, `wallet_admin_issue_pin`, `admin_ai_coach_get_config`, and `admin_ai_coach_update_tier`.
- Coin purchase PIN issuance calls the verified signature with the exact arguments: `p_user_id`, `p_pin_hash`, `p_pin_hint`, `p_pin_type`, `p_coin_amount`, `p_source_type`, `p_source_id`, `p_expires_at`.
- The existing database function applies a 60-day default PIN expiry and validates that the order is approved and matches the requested user and coin amount.
- The admin order-list RPC must return `delivery_channel`, `delivery_destination`, `pin_issued`, `pin_status`, and `pin_expires_at`. Those database changes were applied separately.
- The customer payment page must be updated to collect delivery channel and destination and persist them to the coin purchase order. The existing payment page was previously identified as a preview and is not yet a live order submission integration.
- The customer PIN redemption page must be connected to the existing secure redemption RPC before the end-to-end workflow is live.

## Validation status
The files are a front-end rebuild based on the currently inspected admin HTML, CSS, JS and verified database RPC signatures. They have not been browser-tested against a live admin session. Do not describe the whole payment-to-PIN process as live until the customer order submission and redemption integrations are completed and tested.
