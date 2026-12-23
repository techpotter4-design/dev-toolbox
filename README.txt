DEVTOOLBOX — CHATS V4
=====================

FILES
- chats.html  Main chat-only interface.
- chats.css   Mobile-first layout, rounded Instagram-inspired bubbles, dashboard-aligned colours.
- chats.js    Supabase messaging, reactions, floating long-press actions, media, audio, stickers, themes, wallpaper, settings and notifications.

INSTALL
1. Upload these three files to the ROOT of the dev-toolbox GitHub repository.
2. Replace the existing chats.html, chats.css and chats.js files.
3. Do not delete chats-v3.css or chats-v3.js yet; the new chats.html no longer loads them.
4. Keep the existing Supabase project URL, publishable key and community-media bucket unchanged.
5. Open Chats from the Community member conversation link, which must pass ?conversation=<conversation UUID>.

DATABASE
The build reuses existing tables and policies, including community_conversations,
community_participants, community_profiles, community_messages, community_attachments,
community_message_reactions, community_message_reads, community_chat_user_settings,
community_conversation_pins, community_message_marks, community_chat_blocks,
community_notifications, community_reports, community_stickers and community_saved_stickers.
No dashboard, wallet, group pricing, coin balance or group records were changed.

MEDIA
- Photos are fitted without distortion; the editor supports fit/downscale, rotate and blur-brush redaction.
- Videos retain the source aspect ratio and original file when no trim is selected. Optional trim uses browser MediaRecorder support and exports WebM.
- Audio is displayed in a rounded player card.
- Stickers use square previews with rounded corners.
- Storage uploads use ordinary upload for smaller files and resumable TUS uploads above 6 MB. The existing bucket limit is 25 MB.

NOTIFICATIONS
- The in-app notification bell reads community_notifications.
- The Enable phone notifications button registers the existing service worker and saves this device's push subscription.
- The existing community-push Edge Function is ACTIVE and was updated to version 4 so notification taps open chats.html?conversation=...&return=community.html.

TESTING NOTES
- JavaScript syntax check passed with Node.js.
- HTML parsing check passed.
- CSS brace-balance check passed.
- A full two-account browser/device test still needs to be performed after these files are uploaded and opened on the live site.
- Video trimming depends on MediaRecorder/captureStream support in the device browser; sending the original video remains the fallback.

GITHUB / EDGE FUNCTION NOTE
The connected GitHub integration returned HTTP 403 when asked to write repository files, so the three Chats files are provided for manual upload. The live Supabase community-push Edge Function was successfully deployed as version 4 and now deep-links notification taps into chats.html. The repository source mirror still needs the one-line change documented in community-push-route-patch.txt before a future redeployment from GitHub.
