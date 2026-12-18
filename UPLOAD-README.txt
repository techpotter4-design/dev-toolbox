DEV TOOLBOX COMMUNITY REBUILD

Files to upload to the ROOT of techpotter4-design/dev-toolbox (main):
1. community.html
2. community.css
3. community.js
4. manifest.json
5. sw.js
6. community-schema.sql

The repository already contains icon-192.png and icon-512.png; keep both in the root.
The community page registers ./sw.js and links ./manifest.json itself.

SUPABASE
Before testing the new UI, run community-schema.sql in the SQL Editor for project:
xrkqcvhjbpwlimchkodo

The SQL reuses the existing community_profiles, community_conversations,
community_participants, community_messages, community_attachments,
community_message_reactions, community_call_history, community_call_signals,
community-media bucket and wallet RPCs. It adds private-group billing/renewal,
invite-code joining, notification and read-receipt tables, online visibility, invite links and disappearing-message expiry.

ACCESS
There is no separate Community password/PIN screen. The page uses the existing
Dev Toolbox Supabase sign-in session and returns signed-out users to index.html.

CALLS
One-to-one audio/video call signalling uses the existing 300-coin / 14-day
calling pass and existing call tables. Group voice/video calls are not included
in this first upload because the current call-signalling schema is one-to-one.

PWA
The manifest expects icon-192.png and icon-512.png in the repository root.
After upload/deploy, open community.html in Chrome and use Install app / Add to Home screen.
