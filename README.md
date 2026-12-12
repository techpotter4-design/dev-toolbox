# DEV TOOLBOX Payment Centre — Updated Version

## Files
- `payment.html`
- `payment.js`

Keep the existing `payment.css` file unchanged. The rebuilt HTML preserves its class structure and adds only small page-local styles for the new delivery, order confirmation and purchase-history controls.

## What changed
- Replaces the old non-functional preview submit handler with real receipt upload and order creation.
- Adds the required Coin PIN delivery channel and destination for coin packs: WhatsApp, Telegram, Gmail or Instagram.
- Premium purchases do not request a PIN delivery destination because Premium is activated against the purchaser's account after approval.
- Uploads evidence to the existing private `payment-evidence` bucket under the signed-in user's own folder.
- Calls `wallet_create_coin_purchase_order_v3` after upload.
- Displays a pending order reference and the saved delivery destination.
- Adds the user's purchase history using `wallet_list_my_purchase_orders`.
- Retains manual payment verification. No coin PIN is generated on the customer page and no automatic messaging is performed.

## Supabase change applied
Migration `coin_purchase_order_delivery_submission_v3` created:
`public.wallet_create_coin_purchase_order_v3(text,text,text,text,numeric,text,text,text,date,text,text)`

It:
- Requires `auth.uid()`.
- Looks up active products in `private.coin_products`; price, product type, coin amount and validity are server-sourced.
- Validates payment method/currency, amount, payer details, date, transaction reference and receipt path ownership.
- Requires one of `whatsapp`, `telegram`, `gmail`, `instagram` and a destination for `coin_pack` orders.
- Inserts the delivery channel and destination into `private.coin_purchase_orders`.
- Does not approve the order or issue a PIN.
- Revokes execution from PUBLIC and anon and grants it to authenticated.

The migration was verified: authenticated execute = true, anon execute = false, security definer = true.

## Existing storage access
The `payment-evidence` bucket is private. The existing storage policy permits authenticated users to upload only into their own UID folder. This page follows that path convention. It does not make receipts public.

## Installation
Replace `payment.html` and `payment.js` in the repository root. Keep the existing `payment.css` in place. Upload the files with their exact filenames and paths.

## Important validation notes
- Payment receiving identifiers are retained from the existing payment page. Verify that the Binance Pay ID, Airtel Money number and M-Pesa number are still correct before accepting real customer payments.
- The customer page creates pending records only. Admin payment verification and PIN generation remain separate administrator actions.
- The admin dashboard should be able to see the new delivery fields because its protected order-list RPC was already updated to return them.
- Browser upload plus RPC has not been tested using a real customer session in this environment.
- If receipt upload succeeds but order creation fails, the receipt can remain as an unused private object. A cleanup policy/job can be added later after reviewing storage retention requirements.
- The current admin list exposes the receipt path, but a secure admin-only signed-URL viewing action may still be needed for convenient visual receipt review.
