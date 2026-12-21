# DevToolbox Community rebuild status

Updated source files: `community.html`, `community.css`, `community.js`.

## Integrated in these files
- Dashboard color palette applied to Community styling.
- Instagram Direct-inspired message bubble layout and responsive media bounds.
- Unread `NEW` badge based on existing `community_message_reads` rows; opening a chat marks incoming messages read and refreshes the inbox.
- Message reaction picker for supported emoji.
- Forward action for text and existing attachment references.
- Offline presence dot removed; blue online indicator retained.
- Wallpaper image resize/compression to WebP (maximum edge 1600px) before upload, with a size guard.
- WhatsApp developer contact link added using the supplied developer contact number.
- Existing script dependencies, Supabase integration, typing broadcasts, group functionality, wallet integration, profile functionality, and push script references retained.

## Pending database integration
- Per-user conversation hide/restore. This needs a dedicated table, RLS policies, and frontend integration.
- Member block/unblock with server-side enforcement. This needs a block table, RLS policies, and a database-side guard against blocked direct messages.

These two items are deliberately not simulated with browser-only storage or UI-only restrictions. They are not complete until the database migration and frontend integration are applied and tested.

## Verification still required
- Run the Community page against the live Supabase project and test unread counts with two accounts.
- Test reactions and forwarding, including attachments, against the current RLS policies.
- Test push delivery while the browser/PWA is backgrounded. Existing push infrastructure was preserved; delivery is not certified by this frontend rebuild.
- Test wallpaper compression and upload on target Android browsers.

No database tables, policies, RPCs, wallet logic, coin rules, or existing triggers were changed by this rebuild.
