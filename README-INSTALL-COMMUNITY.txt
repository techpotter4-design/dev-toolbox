DEV TOOLBOX COMMUNITY — CHAT-FIRST REBUILD

Replace these files in the repository root:
1. community.html
2. community.css
3. community.js

Keep the existing root file chatting-terms-conditions.html. The new community.html continues to link to it. The older community-ui.js and community-history-ui.js are not loaded by this rebuild; they can remain in the repository but should not also be added to community.html.

WHAT CHANGED
- The Community opens on Chats. The chat list and selected conversation are the primary experience.
- The bottom navigation has only Chats and Discover. Groups, members, interests, sticker studio and call history are reached from Discover.
- Lucide icons replace decorative text glyphs for the main app controls.
- Voice notes can be recorded, cancelled and sent from the chat composer. The audio is uploaded to the existing private community-media bucket and linked through community_attachments.
- The sticker picker is inside the chat composer. Users can upload a photo, optionally add a caption, and save a generated square PNG sticker to the existing community-stickers bucket. Select a saved sticker in the composer to send it.
- Every message has a visible three-dot menu for reply, copy, edit and delete. Deletion has a short Undo action. Message reactions appear below the message and use the existing allowed reaction values: 👍 ❤️ 😂 😮 😢 🙌.
- Admin dashboard notifications appear in the Community notification bell. The page reads user_notifications for the signed-in user, marks only that user's notifications as read, and subscribes to new rows in real time. The existing admin_send_notification RPC and admin interface remain unchanged.
- Video calls use a dedicated full-screen overlay, separate from the group-creation modal. This prevents the group form from appearing behind the camera preview.
- The mobile keyboard layout continues to use the visual viewport sizing logic.

DATABASE / SECURITY
No SQL migration is included or required by this front-end update. It reuses the existing Supabase project, auth session, Community tables, RLS policies, private storage buckets, wallet call-pass RPCs and notification table. Do not disable RLS or replace your existing policies.

The sticker maker creates a square PNG from the uploaded image and optional caption. It does not perform AI background removal. The browser asks for microphone permission before recording a voice note.

INSTALL
Upload all three files to the GitHub repository root in the same commit/deployment. Refresh the deployed Community page after Cloudflare finishes deploying. If the browser keeps an old copy, refresh the page or clear that site's cached files.

TEST LIMITS
Static checks were run on the files (JavaScript syntax, HTML parsing, IDs and ZIP integrity). A real two-account Supabase test, mobile-device microphone test, camera call test, and production RLS/storage test have not been performed. Calls still rely on the existing WebRTC signalling and STUN configuration; restrictive networks may require TURN.
