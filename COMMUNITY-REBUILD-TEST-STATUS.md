# DevToolbox Community — Fresh UI Rebuild Notes
Date: 18 December 2026

## What this rebuild changes
A complete mobile-first Community interface with a broader community identity: technology discovery, beginner learning paths, members, groups and messaging. It keeps the requested bottom navigation order: Chats, Groups, Stickers, Filters, Discover.

## Authentication and first-time setup
The main DEVTOOLBOX Supabase Auth session is preserved. On first entry after this rebuild, the Community gate creates a separate Community password and confirmation, replacing any legacy Community-only lock once, collects a country calling code and phone digits in separate fields, saves a salted PBKDF2 hash to the existing `community_lock_settings` table, and stores the phone number in the signed-in user's own auth metadata. It does not change the user's main DEVTOOLBOX password.

## Database compatibility checked
Existing project schema inspected:
- `community_profiles`
- `community_conversations`
- `community_participants`
- `community_messages`
- `community_attachments`
- `community_message_reactions`
- `community_lock_settings`
- `community_stickers`
- `community_call_signals`
- `community_call_history`

The private `community-media` bucket exists. The existing `community-stickers` bucket policies are used for each user's sticker collection. Existing call-pass RPCs remain the source of call entitlement and purchase.

## Important implementation behavior
- Messages render in a dedicated scrollable region; chat header and composer are separate flex children.
- `visualViewport` resize updates the app viewport height when the mobile keyboard appears.
- Phone number is not written to the public `community_profiles` row.
- Message attachments use the existing conversation/user folder structure required by Storage RLS.
- No wallet balance, price, deduction or call-pass logic is changed.

## Not yet verified
This source package has not been deployed to the live Worker. Two-account real-time messaging, mobile browser keyboard behavior, attachment upload/download, sticker policies, group membership, call signaling, microphone/camera permissions, TURN connectivity and session expiry require live testing. No end-to-end pass is claimed.
