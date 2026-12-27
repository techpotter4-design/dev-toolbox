DEVTOOLBOX COMMUNITY — FRESH INTERFACE
Files:
- community.html
- community.css
- community.js

Upload all three to the repository root and replace the existing Community files.
Open community.html while signed in to DevToolbox.

This is a new interface with no demo/sample conversations. It uses the existing
Supabase project and the existing Community tables/functions:
- community_profiles
- community_conversations / community_participants / community_messages
- community_attachments
- community_create_group / community_join_group
- community_start_direct_chat
- community_transfer_coins
- wallet_get_my_balance

The code does NOT delete existing database messages or chat records. Existing
account data remains in Supabase; the fresh inbox does not fabricate sample history.
If you intend to permanently erase old stored messages for all users, that is a
separate destructive database operation and is not performed by this file package.

Known scope:
- SPA-style in-page navigation; no full-page reload for internal Community screens.
- Real-time message and profile updates.
- Registered-member discovery, direct chats, group discovery/join/create,
  profile editing/photo upload, wallet balance and coin transfer.
- Attachment upload uses the existing private community-media bucket.
- Actual voice/video calling, push notification delivery, read receipts,
  typing indicators, advanced group moderation, and scheduled post delivery
  are not claimed as complete in this package.
- Browser-side Supabase publishable key only; no service-role key.
