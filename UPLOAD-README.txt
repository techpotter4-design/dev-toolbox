DEVTOOLBOX CHAT V2 — UPLOAD NOTES

Files
- chats.html
- chats.css
- chats.js

Upload all three files to the repository root, replacing the existing files together. Keep a copy of the current files before replacement. Do not upload only one or two files because the HTML, CSS and JavaScript are designed as a set.

Implemented in this package
- Restored the chat feature foundation: text messages, reactions, long-press message actions, reply, forward, copy, edit, delete, pin, star, attachment handling, sticker collection, voice recording, notifications, shared media/links/documents, wallpaper effects, themes, mute, clear, block, report and export.
- Added the signed-in user's own wallet balance in the chat header using wallet_get_my_balance().
- Added Create a group to the three-dot menu. Public groups are free; private groups cost 100 coins for seven days and use admin-only posting.
- Group creation calls the existing community_create_group RPC with p_name, p_description, p_is_public and p_posting_mode. This RPC deducts private-group coins transactionally and creates the group owner membership.
- Uses Supabase Realtime for messages, reactions, read receipts, typing broadcasts, database notifications and direct-chat presence. Read-receipt updates refresh the tick state without rebuilding the video player. The page does not use a manual refresh loop.
- Uses a compact back chevron beside the member avatar; the header notification bell is removed and notifications are available from the three-dot menu.
- Removed a full-page loading message; an empty chat remains clean while data is fetched.

Important integration notes
- Private group payment is confirmed by the database RPC. The browser balance check is only an early convenience; the database is authoritative.
- After successful group creation, navigation goes to group-room.html?id=<id>, matching the existing group-room.js route. The group interface itself has intentionally not been redesigned pending your group blueprint.
- The current chat media bucket is community-media and the client upload cap is 25 MB, matching the inspected project setup.
- No database schema or policies were changed by this package.

Validation performed
- JavaScript syntax check with Node.js.
- HTML parsing and CSS brace-balance checks.
- Static element-ID and event-target checks.

Not yet verified
- A real two-account realtime session, media upload from an Android device, push delivery while the app is closed, or an actual coin deduction/group creation in a live user session. Those require a signed-in browser session and device testing. Image previews use temporary browser blob URLs so the visible image is not opened as a raw Supabase URL; the underlying file is still securely fetched from Supabase Storage.
