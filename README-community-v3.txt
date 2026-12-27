DEVTOOLBOX COMMUNITY V3 — MANUAL INSTALL GUIDE

Package files:
- community-v3.css
- community-v3.js
- group-room.html
- group-room.js
- share-coins.html
- community-v3-migration.sql

Important:
This is an additive upgrade pack. It does not replace community-v2.js, chats.js, wallet logic, coin purchase RPCs, or existing tables.
It is a first implementation layer, not a claim that every requested feature is fully wired into the current app.

INSTALL:
1. Upload all files to the repository root.
2. In community.html, add this after community-v2.js:
   <link rel="stylesheet" href="community-v3.css">
   <script src="community-v3.js"></script>
   (The CSS link belongs in <head>; the JS script belongs after community-v2.js.)
3. In the Community group cards, change the Open group target to:
   group-room.html?id=GROUP_UUID
   Keep GROUP_UUID URL-encoded.
4. Add a link to share-coins.html from the Community coin/wallet navigation.
5. Review community-v3-migration.sql carefully, then run it in Supabase SQL Editor.

CURRENT LIMITATIONS / REQUIRED FOLLOW-UP:
- This migration adds secure coin transfer, join requests, group post/reaction storage and scheduled-post records.
- Scheduled publishing needs a secured server-side Supabase Cron/Edge Function; a browser timer is deliberately not used.
- Premium badge granting is intentionally not automated until the approved coin-order/product schema and exact eligibility rule are confirmed. The badge table has no client-side write policy.
- Group-room is a separate group page. Connect group card links to it as described above.
- Public/private group moderation controls, file previews, member approval UI, scheduled post publishing worker, and premium badge rendering in all chat/discover surfaces need a final integration pass.
- The current chat page has its own internal rendering code. The add-on does not rewrite it or pretend to remove its loading delay. The performance fix should be applied to the existing chats.js after validating its exact code.
- The long-press member action is currently added to the Community inbox list only. It does not remove group members.
- Terms/referrals navigation is added as a small secondary row below the existing bottom nav. Existing navigation is preserved.
- The notification bell handler opens the notification screen and suppresses any other click handler. Incoming message content remains in Chats.

TEST ON A COPY FIRST:
- Check public group creation/joining.
- Check private group access/renewal (existing 100 coins / 7 days RPC remains untouched).
- Check coin transfer with two test accounts.
- Check RLS policies in Supabase.
- Verify media bucket policies before allowing members to upload group attachments.
