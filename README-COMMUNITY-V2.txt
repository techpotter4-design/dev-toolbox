# DEV TOOLBOX Community V2

## Files
- `community.html`, `community.css`, `community.js`: rebuilt mobile-first Community.
- `community-upgrade.sql`: required database upgrade. Review before applying.
- `community-push-sw.js`: browser service worker for system notifications.
- `community-push-function.ts`: Supabase Edge Function source for sending web push.

## Install frontend
Replace the existing `community.html`, `community.css`, and `community.js` in the repository root. Upload `community-push-sw.js` to the repository root too. Do not delete existing buckets or run the original community foundation SQL again.

## Database upgrade
The front end expects the new columns/tables/functions in `community-upgrade.sql`. This migration:
- adds group posting mode, avatar, wallpaper and invite links;
- adds message reply and forward references;
- fixes the cross-conversation participant admin-policy defect;
- makes Community profiles searchable by authenticated members;
- adds push subscriptions and private call signaling;
- adds a 300-coin / 14-day calling pass using the existing private wallet and coin ledger.

Do not run it until you have reviewed it and confirmed the backup/rollback plan. It does not debit anyone merely by being applied.

## Four-digit PIN
Existing long-password locks are preserved. On the first entry after this update, choose “Convert my previous password…” and enter the old password once, then set the new four-digit PIN. New users create and confirm four digits. PINs are salted and PBKDF2-hashed, but a four-digit PIN is still a convenience lock, not account-grade security.

## Push notifications
Web push needs HTTPS, a service worker, user permission, VAPID keys and a server sender. A local notification permission alone cannot deliver messages while the app is closed.
1. Generate a VAPID key pair on a trusted computer/server.
2. Put the public key in `VAPID_PUBLIC_KEY` in `community.js`.
3. Deploy `community-push-function.ts` as the Supabase Edge Function named `community-push`.
4. Set the function secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (for example `mailto:admin@your-domain`), and `COMMUNITY_WEBHOOK_SECRET`.
5. In Supabase Database Webhooks, create an INSERT webhook on `public.community_messages` that POSTs the row payload to the deployed function and sends `x-community-webhook-secret` with the same secret.
6. Users tap the bell-with-plus icon once to grant notification permission and save their device subscription.
7. On iPhone/iPad, the site must be added to the Home Screen before web push is available. On Android, use an installed/current browser and allow notifications.

Never put the service-role key, VAPID private key or webhook secret in `community.js`.

## Calls
Voice/video calling uses browser WebRTC with STUN servers. The calling pass costs 300 coins for 14 days and is charged through the new server-side RPC. Reliable calls across restrictive mobile networks require a TURN relay; configure your own TURN service and add its credentials to the `RTCPeerConnection` iceServers list in `community.js`. Calls are one-to-one; group calls are not included. Incoming calls require an explicit Accept/Decline action. The included WebRTC signaling is a starter implementation and must be verified on two devices before public launch. Test on two separate devices and different networks before announcing calls as live.

## Important verification
- Test old-password-to-PIN conversion before telling users to change PIN.
- Test direct messages, attachments, stickers, reply, copy, forward, edit and delete.
- Test group creation, join, invite link, group photo, wallpaper and admin-only posting with two non-admin accounts.
- Test push notifications with the app closed on Android; iOS requires Home Screen installation.
- Test call pass deduction and two-device voice/video calls. No production readiness claim until all these tests pass.


MESSAGE REACTIONS UPDATE
- Message bubbles now have a reaction icon and quick picker (like, love, laugh, surprise, sad, celebrate).
- Reactions are stored per message in community_message_reactions and remain after reload.
- If you already applied the earlier community-upgrade.sql, run only community-reactions.sql once in Supabase SQL Editor.
- Replace community.html, community.css and community.js in the repository with the updated files.
