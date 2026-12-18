DEVTOOLBOX COMMUNITY — FRESH INTERFACE PACKAGE

Files:
- community.html
- community.css
- community.js

Installation:
1. Back up the current community.html, community.css and community.js from GitHub.
2. Replace those three files in the repository root with the matching files in this package.
3. Keep your existing Supabase project and public publishable key configuration. community.js currently uses the same project URL and publishable key already present in your existing community.js.
4. Do not delete the existing community tables, RLS policies, storage buckets or RPC functions.
5. Open the Community page while signed in to DEVTOOLBOX.

First-time Community setup:
- The existing DEVTOOLBOX authentication remains the main sign-in.
- On the first visit after this rebuild, the user is prompted to complete a fresh Community setup, create a separate Community password and confirm it. Existing legacy Community locks are replaced by the new password once; the main DEVTOOLBOX password is not changed. A private auth-metadata version flag prevents repeating setup on every visit.
- Phone is split into a country-code field and a phone-digits field.
- The phone is saved only to the authenticated user's own auth metadata (community_phone_e164); it is not added to the discoverable Community profile.
- The Community password is stored in community_lock_settings as a PBKDF2-SHA256 hash with a per-user random salt. The raw password is never stored.
- Existing users with an existing Community lock are prompted to unlock with their existing Community password/PIN.

Design and behavior:
- Mobile-first responsive UI with bottom navigation: Chats, Groups, Stickers, Filters, Discover.
- Conversation list and selected chat view are separate.
- The message history is a flex scroll region; the composer stays at the bottom of the chat viewport.
- The visual viewport resize handler helps the chat resize above the Android on-screen keyboard.
- Existing conversation, participant, message, attachment, reaction, group, sticker, call-signal and call-pass tables/RPCs are reused.
- Existing 300-coin / 14-day call-pass purchase RPCs are called without changing their logic.

Important limitations:
- Audio/video calls use the existing signaling table and STUN only. STUN does not guarantee connectivity on all mobile networks; a TURN service and credentials are needed for reliable NAT traversal.
- Browser permission, two-account realtime delivery, upload policies and the live Cloudflare deployment must be tested with two authenticated accounts/devices before production sign-off.
- The package does not claim those end-to-end tests have passed.
- Existing `community_call_history` rows are displayed if present; this UI does not invent call-history data.
- If the Supabase profile username already exists, the first-time profile save will report the unique constraint error; choose another username.
