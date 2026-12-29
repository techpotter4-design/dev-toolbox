DEVTOOLBOX BUY COINS V4
Upload these files to the repository root, replacing buy.html and buy-v2.css:
- buy.html
- buy-v2.css
- buy.js
- wallet.css (not included; keep your existing wallet.css)
- favicon.svg (not included; keep your existing official project icon)

IMPORTANT:
1. This version uses the existing Supabase RPCs:
   wallet_get_my_balance
   wallet_list_coin_products
   wallet_create_coin_purchase_order_v4
   wallet_redeem_pin
2. It keeps manual administrator review. It does not claim to automate M-PESA,
   Airtel Money or Binance settlement.
3. Current receiving details are retained from the existing wallet.js:
   M-PESA: 254714 543 685
   Airtel Money: 254781 103 969
   Binance Pay ID: 1194887816
   Verify these are still your intended merchant destinations before publishing.
4. Payment evidence uses the existing `payment-evidence` Supabase Storage bucket.
5. Challenges and referrals link to challenges.html and referral.html.
6. No M-PESA/bank/card PIN, OTP, Binance password or recovery phrase is requested.
