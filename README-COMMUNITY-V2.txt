# DevToolbox Community V2 — front-end build

## Files (place every file in the repository root)
- community.html — main Community landing/inbox
- chats.html — independent chat workspace and conversation deep links
- discover.html — member discovery
- groups.html — group discovery and management UI
- profile.html — profile settings and photo upload
- community-v2.css — shared responsive styling
- community-v2.js — shared Supabase-backed controller
- community-profile.js — profile photo upload handler

Keep the existing `terms.html`, `dashboard.html`, and `manifest.webmanifest` files.

## Important integration boundary
This build reuses the current Community tables and RPC names. It does not create or alter database objects. The existing client code confirms these calls exist in the source: `community_start_direct_chat`, `community_create_group`, `community_join_group`, and `community_renew_private_group`. Their server-side implementation and RLS policies have not been inspected.

**Private group purchase is deliberately not enabled in this handoff.** The current JavaScript only shows owner renewal and a generic join RPC; it does not prove that a non-owner is charged 100 coins or that access is restricted for exactly seven days. A browser-side check is not security. Do not enable private-group join until the actual SQL function, wallet debit, membership entitlement, message/file RLS, and storage policies are verified or a safe migration is applied. Private groups are visible as previews, but the paid access control is disabled.

The original source also referenced `community-v2-profile.js`, `community-v2-profile.css`, and `community-push.js`, none of which were included in the uploaded files. The missing profile photo behavior is supplied here. Push notifications are not included because their VAPID key, service worker, subscription table, and delivery endpoint were not supplied.

## Verification performed
- Original `community.js` passed `node --check` before changes.
- Updated `community-v2.js` is checked with `node --check` in this package.
- HTML pages were generated from the supplied markup and preserve required DOM IDs for the existing controller.
- No live Supabase account tests, two-user messaging tests, RLS tests, wallet deduction tests, storage policy tests, or browser/device tests were possible in this environment. Do not describe this as production-verified until those are completed.

## Install
Upload all eight files together to the repository root. Replace the old `community.html`, `community.css`, and `community.js` only after backing them up. The new pages load `community-v2.css` and `community-v2.js`; keep old files until the new version has been verified.
