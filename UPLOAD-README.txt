DEVTOOLBOX COMMUNITY DASHBOARD V2

Replace in repository root: community.html, community-home.css, community-home.js.
Keep /favicon.svg, /icon-192.png, /manifest.webmanifest, /pwa.js, /sw.js, /chats.html and /group-room.html with their existing supporting files.

Supabase project xrkqcvhjbpwlimchkodo contracts checked: community_profiles, community_participants, community_conversations, community_messages, community_message_reads, community_chat_user_settings; wallet_get_my_balance() returns balance_available; community_start_direct_chat(target_user_id uuid) returns uuid.

Push integration checked: community_push_subscriptions exists with own-user RLS policies; community-push Edge Function is ACTIVE (version 4); community_messages has the push trigger; Vault webhook secret is configured. The bell only manages device push and does not show notification history or message previews. The existing Edge Function sends generic alert text.

Conversation/member refresh is Supabase Realtime-driven, with refresh on foreground/reconnect. Wallet balance refreshes on load, focus/foreground/reconnect and every 90 seconds while visible. No manual refresh button is required.

A real authenticated two-account/device test is still required to certify direct-chat creation and end-to-end push delivery. No such two-device test is claimed here. No SQL migration is required for this dashboard package.
