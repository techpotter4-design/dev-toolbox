# Community chat-first rebuild — test status

## Implemented in this package
- Chats-first home screen; Discover-only feature hub.
- Lucide icon set for primary app controls.
- Voice-note recording, cancel and upload through existing `community-media` storage and `community_attachments` records.
- In-chat sticker picker and square PNG photo-sticker creation with optional caption using existing `community-stickers` storage and `community_stickers` table.
- Three-dot per-message actions: reply, copy, edit, delete; delete supports a short undo action.
- Inline reaction picker under messages, limited to the six emoji values allowed by the existing `community_message_reactions` schema.
- Admin notifications read from `user_notifications`, with per-user mark-read and realtime insert updates.
- Dedicated call overlay independent from the group creation modal.
- Existing Community setup, private messaging, groups, storage, call-pass RPC and database names retained.

## Static validation
- `node --check community.js`: passed.
- HTML parser: passed.
- Duplicate HTML IDs: none.
- JavaScript DOM ID references: all referenced IDs exist in `community.html`.
- Chat-first initial state and two-item Chats / Discover navigation: confirmed in the HTML.
- ZIP integrity: passed.

## Not verified live
- Two-account messaging and reactions under production RLS.
- Actual Android microphone permission, MediaRecorder codec compatibility and audio playback.
- Actual two-device audio/video calls.
- Notification delivery from the live admin dashboard to a signed-in Community session.
- Storage upload/download under the production bucket policies.

The existing STUN-only WebRTC configuration is retained. TURN relay support may be needed for calls across restrictive mobile networks.
