DEVTOOLBOX Purchase Centre frontend preview

Files:
- payment.html
- payment.css
- payment.js

Upload all three files to the root of the GitHub main branch.

Current behavior:
- Authenticated page shell using the existing Supabase project.
- Package selector mirrors the active private.coin_products catalogue:
  coins_300 = 300 coins / 3 USDT / 60 days
  coins_700 = 700 coins / 6 USDT / 60 days
  coins_1500 = 1,500 coins / 12 USDT / 60 days
  premium_90d = Premium / 20 USDT / 90 days
- Payment method selection and receiving details.
- Receipt field validation in the browser only.
- Referral Terms, Payment Terms and Payment Help footer anchors.
- Submission intentionally does NOT upload a receipt, create an order, or claim success. Backend connection is pending.
- API keys for Gemini are not included. No payment API is used.

Important review before public launch:
- Confirm the refund/cancellation/dispute policy.
- Confirm that the three receiver details are still correct.
- Confirm the referral eligibility and reward terms.
- The page requires Supabase authentication and redirects logged-out users to index.html.
