DEVTOOLBOX BUY COINS V2
=======================

Files:
- buy.html
- buy-v2.css
- buy.js

Upload these three files to the repository root, replacing the existing
buy.html and buy-v2.css and adding/replacing buy.js.

Integration retained from the existing DevToolbox wallet.js:
- wallet_get_my_balance
- wallet_list_coin_products
- wallet_create_coin_purchase_order_v4
- wallet_redeem_pin
- payment-evidence storage bucket

Payment receiving details currently displayed:
- M-PESA: 254714 543 685
- Airtel Money: 254781 103 969
- Binance Pay ID: 1194887816

IMPORTANT:
Verify all receiving details are still correct and owned by DevToolbox before
accepting customer payments. Payment is submitted for administrator review.
Coins are not credited until the issued one-time PIN is redeemed.

Automatic balance refresh:
- Initial load
- Every 45 seconds while the page is visible and online
- When the page becomes visible again
- When network connectivity returns
No scroll listener or pull-to-refresh logic is used.

The country/currency conversion from the LifeTrack reference is not used to
change the payable amount. DevToolbox's live coin-product price and currency
from wallet_list_coin_products remain authoritative, preventing a displayed
conversion from conflicting with the amount the administrator expects.
