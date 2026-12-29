DEVTOOLBOX BUY COINS — V5

Replace these existing root-level files in your GitHub repository:
  buy.html
  buy-v2.css
  buy.js

Also upload the complete folder:
  assets/payment/
    mpesa-mark.png
    airtel-mark.png
    binance-mark.svg

Do not upload only the three root files: the payment-logo image paths are local and must be kept at the exact paths above.

WHAT CHANGED
- Payment marks are standalone, transparent brand artwork. The logos themselves have no white, red, yellow or dark badge/container behind them. The payment option remains a tappable choice card.
- The selected package has a clear name, description, coin amount and payable total rather than only a generic “Selected” label.
- A prominent security warning tells customers never to share PINs, passwords, OTPs, private keys or recovery phrases.
- The existing DevToolbox payment details and wallet RPC/storage workflow are retained.
- Balance sync runs in the background every 45 seconds, and on app return/network reconnection. There is no scroll-triggered refresh, page-reload call or pull-to-refresh gesture.
- Selection changes update in place so cards are not rebuilt while the user is interacting with them.

PAYMENT DETAILS CURRENTLY DISPLAYED
M-PESA: 254714 543 685
Airtel Money: 254781 103 969
Binance Pay ID: 1194887816

PAYMENT FLOW
Customer selects pack and method → submits transaction reference and receipt → administrator reviews payment → administrator issues one-time PIN → customer redeems PIN → wallet balance is credited.

INTEGRATION KEPT
Supabase project: xrkqcvhjbpwlimchkodo
RPCs: wallet_get_my_balance, wallet_list_coin_products,
      wallet_create_coin_purchase_order_v4, wallet_redeem_pin
Storage bucket: payment-evidence

IMPORTANT
This package does not make or commit changes to GitHub. Upload the replacements and the assets folder yourself. The payment numbers above were read from the existing DevToolbox wallet.js; verify the receiving accounts are still correct before publishing.

The page prevents browser pull-to-refresh using CSS overscroll behaviour. This is not a native Android application wrapper; it remains the existing web app/PWA page.
