DEVTOOLBOX CHAT — COMPLETE EMERALD REPLACEMENT FILES

Files in this package:
- chats.html
- chats.css
- chats.js
- share-coins.html
- share-coins.css
- share-coins.js

Upload these six files to the ROOT of techpotter4-design/dev-toolbox, replacing files with the same names. Keep the filenames unchanged.

Included:
- Emerald mobile-first chat interface
- Supabase authentication and existing conversation/participant/profile tables
- Realtime messages, online presence and typing indicator
- Text, image, video, audio and document uploads (25 MB cap; resumable upload for larger files)
- Clickable URLs with host shown on hover/title
- Per-user wallpaper upload and aurora wallpaper effect styling
- Long-press/context menu actions (reply, react, copy, delete)
- Voice recording and sending
- Share Coins menu route with return-to-chat link

IMPORTANT COMPATIBILITY NOTES:
- Uses the existing Supabase project, publishable key, community-media storage bucket and the table/column names found in the current chats.js.
- Existing Storage RLS policies must permit authenticated users to upload/read their own permitted conversation objects.
- Realtime must be enabled for community_messages and community_message_reactions; Supabase Realtime Presence/Broadcast must be available.
- This package does not change database schema or policies.
- The share-coins page uses existing RPCs wallet_get_my_balance() and community_transfer_coins(p_recipient_username, p_amount).

TEST STATUS:
- JavaScript syntax checks: passed.
- HTML structure/reference checks: passed.
- CSS/HTML/JS local static integration checks: passed.
- Live two-account Supabase, upload, push-notification and coin-transfer tests: not run from this package environment. Test with two signed-in accounts before announcing production availability.

The chat page expects chats.html?conversation=CONVERSATION_UUID&return=community.html (or dashboard.html).