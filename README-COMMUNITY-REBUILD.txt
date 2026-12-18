DEV TOOLBOX COMMUNITY — FRESH CHAT-FIRST REBUILD

PACKAGE FILES
- community.html — new Instagram-inspired messaging dashboard.
- community.css — responsive mobile, tablet and desktop layout.
- community.js — Supabase-connected chat, people discovery, groups, media, saved items, history search, events, personal calendar, wallet and call-history screens.
- community-rebuild.sql — additive database migration, Community password removal, private-group coin RPCs, expiry-aware membership and RLS policies.

INSTALL
1. Back up the current Community files.
2. Upload and replace community.html, community.css and community.js in the ROOT of techpotter4-design/dev-toolbox.
3. Upload community-rebuild.sql to the repository root.
4. Review and apply community-rebuild.sql ONCE in Supabase SQL Editor.
5. Redeploy and open community.html while signed in to Dev Toolbox.

ACCESS
The separate Community password/setup screen is removed. Existing Dev Toolbox Supabase account authentication remains required. Signed-in members go directly to the Community dashboard; signed-out visitors are redirected to index.html. No extra Community password is requested.

COIN RULES
- Public groups: free to create and join.
- Private groups: 100 coins at creation and 100 coins every 7 days for renewal.
- Only the group creator/admin is charged; members join free.
- Charges use the existing private.coin_wallets and private.coin_ledger tables through security-definer database functions.
- Existing wallet balances, ledger entries, profiles, conversations, messages and stored media are not reset.
- Private group data is retained after expiry. The expiry-aware membership function blocks access until renewal.

WHAT THIS REBUILD CURRENTLY WIRES
- Chat-first desktop/mobile navigation, inbox and conversation view.
- Existing authenticated member discovery and direct-chat creation.
- Text messaging, image/video/document uploads, replies, edits, deletion, copy, save and emoji reaction.
- Public group creation/joining and private group creation/renewal through server-side 100-coin RPCs.
- Group admin-only publishing mode.
- Member online presence and typing indicator using Supabase Realtime.
- Group media gallery, group message history search limited to groups the member belongs to, saved messages, event RSVPs/saves, personal calendar recurrence records, call history and wallet display.
- Separate Community password table removal.

REMAINING BEFORE A PUBLIC LAUNCH
The following require further implementation and live testing; do not advertise them as complete yet:
- Full group voice/video calling, group calls, add-participant flow, incoming-call screen, call controls and reliable TURN relay. This package displays call history and call entry points but does not complete WebRTC calling.
- Voice-note recording/playback/forwarding and automatic failed-send retry UX.
- Group management UI for moderators, member removal/blocking, group profile photo/wallpaper, disappearing messages, announcements, pinning and admin-only polls.
- Complete event reminder delivery (24-hour and 1-hour), cancellation/change notifications, and scheduled publishing. These need Supabase Edge Functions/Cron so they work while the admin is offline.
- Complete group analytics and scheduled-post management UI.
- Full group-call signaling schema and event notification preference controls.
- Two-device and RLS verification for every role and group type.

IMPORTANT
- Do not rerun community-chat.sql or old foundation migrations.
- Do not delete existing profiles, participants, conversations, messages, storage buckets, wallet rows or coin ledger entries.
- Do not expose a service-role key in browser JavaScript.
- Apply the migration only once. The migration drops community_lock_settings because the separate Community password feature is being removed; this does not delete Dev Toolbox account authentication.
