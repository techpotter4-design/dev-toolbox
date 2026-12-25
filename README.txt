DevToolbox Chats — patched chats.js

Replace the repository-root chats.js with the chats.js included here.
Keep your existing chats.html, chats.css, database schema, and service worker.

Fixes included:
- Stops read-receipt realtime events from forcing full chat redraws.
- Writes read receipts only when the current user has not already read a message.
- Caches signed media URLs to reduce photo/video/audio flicker on refresh.
- Fixes the audio recorder lifecycle and safely uploads the completed recording.
- Uses endpoint,user_id as the push-subscription upsert conflict target.
- Cleans up the new message and uploaded object if attachment metadata insertion fails.
- Displays reactions as standalone emojis overlapping the lower-left edge of the bubble.

Important:
The separate community-push Edge Function webhook authorization/secret mismatch
is not fixed by this JavaScript patch. Server-side webhook configuration still
needs to be corrected for background push delivery.
