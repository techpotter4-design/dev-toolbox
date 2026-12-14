DEV TOOLBOX ADMIN REBUILD — INSTALL NOTES
=========================================

UPLOAD THESE FIVE FILES TO THE REPOSITORY ROOT:
- admin.html
- admin.css
- admin.js
- dashboard-notifications.js
- dashboard-notifications.css

DATABASE
--------
The additive Supabase migration has already been applied to project xrkqcvhjbpwlimchkodo.
It creates public.user_notifications, private.admin_notification_campaigns, and the
admin-only RPCs admin_list_registered_users, admin_dashboard_overview,
admin_send_notification, and admin_list_notification_campaigns.
All new RPCs verify the existing payment_is_admin() function. Administrator accounts
are excluded from client totals, the customer directory and broadcast recipients.
No service-role or secret key is used in browser files.

CONNECT CUSTOMER DASHBOARD
--------------------------
In dashboard.html, add this inside <head> before </head>:
  <link rel="stylesheet" href="dashboard-notifications.css">
There is currently a duplicate closing </head> in the repository version. Keep only one.
Near the bottom, immediately after <script src="dashboard.js"></script>, add:
  <script src="dashboard-notifications.js"></script>
Keep the existing pwa.js script.

FEATURES
--------
- Customer directory, search, email verification status and CSV export.
- Aggregate customer registration and payment analytics with 14-day bar charts.
- Payment review, signed receipt preview and PIN issuance retained.
- Broadcast or individual dashboard notifications with preview, categories, optional expiry and campaign history.
- Customer notification bell, unread count, mark-read and realtime delivery.
- Tool catalogue snapshot.
- Mobile More menu opens Analytics, Tool Catalogue, Refresh and Sign out. It does not sign out merely because More was tapped.

PRIVACY
-------
Admin excludes individual coin spending, wallet history, tool-use history, saved reports,
source code, private conversations and feature activity. Those remain in the user's own account.

TEST
----
1. Open /admin.html and sign in using the authorized admin account.
2. Check Registered users, then search a client by email.
3. Send one notification to a client account you control.
4. Add the two dashboard assets and script tag, then sign in as that client.
5. Confirm the bell appears, the message arrives, and Mark as read clears the badge.
6. Only after the targeted test works, test a broadcast.
7. Verify payment review and PIN issuance still work.
8. On mobile, tap More. It should open the quick menu, not sign out.
