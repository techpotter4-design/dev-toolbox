DEV TOOLBOX PAYMENT FILES — MANUAL INSTALLATION
================================================

Files in this package
---------------------
1. payment-playground.html
   Replacement for the current payment checkout page. Preserves the checkout role while adding:
   - EUR-only plan pricing (€7 / €18 / €25)
   - customer-entered local currency and exchange-rate estimate
   - explicit warning that the estimate is not a live FX quote
   - Binance Pay ID and Airtel Money receiving number
   - recipient verification and no-secret-sharing warnings
   - responsive Kali-inspired terminal aesthetic, subtle motion and reduced-motion support
   - links to payment documentation and legal pages
   - honest notice that secure payment submissions are not enabled yet

2. payment-guide.html
   Standalone customer payment documentation.

3. payment-policy-additions.txt
   Exact sections to append to the existing Terms, Privacy and Security pages. This is an insert file, not a replacement for those existing legal pages.

Installation
------------
1. Back up the current files in your GitHub repository.
2. Replace the repository's payment-playground.html with this package's payment-playground.html.
3. Add payment-guide.html at the repository root.
4. Open terms.html, privacy-policy.html and security-policy.html. Append the matching sections from payment-policy-additions.txt before each page's closing </main>.
5. Add a link to payment-guide.html in the footer of each legal page if you want customers to find the standalone guide from every policy page.
6. Test all pages on desktop and mobile, including keyboard navigation and reduced-motion settings.

IMPORTANT — NOT A LIVE PAYMENT SYSTEM
-------------------------------------
The checkout intentionally does not accept receipt uploads or create payment submissions. There is no secure submission endpoint, private evidence bucket, administrator review queue or Workspace Pass issuance backend connected yet.

Do not accept real customer payments through this interface until those backend controls exist and have been tested. Do not remove the warning or simulate a successful payment in frontend JavaScript.

Before enabling real payment:
- Confirm the Binance recipient identity, accepted asset and exact per-plan amount.
- Confirm Airtel recipient display name and supported country/payment route.
- Define refunds, underpayments, overpayments, duplicates, disputes, review SLA and evidence retention.
- Implement authenticated server-side submissions, private evidence storage, strict RLS, file validation, duplicate transaction checks, admin-only verification, audit logging and atomic access entitlement issuance.
