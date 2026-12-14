DEVTOOLSBOX — CHEAT SHEETS

FILES
- cheat-sheets.html       Page markup
- cheat-sheets.css        Responsive dark developer interface
- cheat-sheets.js         Supabase Auth + private CRUD + search/filter/favorites
- cheat-sheets.sql        Database schema and owner-only RLS policies

DATABASE STATUS
The SQL has already been applied to the connected Supabase project:
xrkqcvhjbpwlimchkodo
Table: public.cheat_sheets

INSTALL
1. Upload all three frontend files into the same folder in your GitHub repository.
2. Keep the filenames unchanged.
3. The SQL file is supplied for version control/documentation; do not run it a second time unless needed (it is safe to re-run).
4. Open cheat-sheets.html through your deployed DevToolsBox site while signed in.
5. The page uses the same Supabase project's standard browser auth storage key. A user must be signed in first.

FEATURES
- Create, edit, and delete personal cheat sheets
- Categories, language/technology, comma-separated tags
- Search across title, category, language, tags, and content
- Favorite toggle, filters, sorting
- Cloud persistence in Supabase
- Row Level Security: each authenticated user can access only rows where user_id = auth.uid()

IMPORTANT DEPLOYMENT CHECK
Supabase changed Data API exposure defaults in 2026. If the new table is not exposed to the Data API in your project settings, enable public.cheat_sheets under the project's Data API / exposed schemas settings. This is separate from SQL grants and RLS. Do not expose private schemas and never put a service_role/secret key in browser files.

The app does not create an authentication/login UI; it expects the existing DevToolsBox login session. It does not alter wallet, payments, or tool unlocks.


PAID ACCESS UPDATE
------------------
Cheat Sheets now uses the existing DevToolsBox wallet and tool-unlock system.
Price: 100 coins. Duration: 7 days from successful unlock.
The feature is registered in public.tools with ID:
a46c1b4d-7f32-4e95-9d4b-6e82a1c5f903
The browser calls wallet_unlock_tool and wallet_list_my_active_unlocks.
Database RLS also blocks all cheat_sheets reads/writes without an active unlock.
The access expiry is checked server-side; hiding the interface is not the security boundary.
