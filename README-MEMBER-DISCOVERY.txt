DEV TOOLBOX COMMUNITY MEMBER DISCOVERY UPDATE

WHAT WAS VERIFIED
- The current GitHub community.html uses #globalSearch and #discoverSearch.
- The existing JS only reads public directory rows from community_profiles.
- Supabase RLS allows authenticated users to read discoverable community_profiles.
- Supabase RLS on profiles allows each user to read only their own platform profile.
- Therefore JavaScript cannot discover users whose community_profiles row has never been created.

FILES
1. community.js: complete replacement for the current GitHub community.js. It preserves the existing page features and adds paginated directory loading, live Realtime refresh, focus/visibility refresh, and better username/name/bio search.
2. community-member-discovery.sql: creates/synchronizes community_profiles from profiles and backfills existing platform profiles. Review and run this SQL once in Supabase SQL Editor. It does not change sign-in or login logic.

INSTALL
1. Replace only community.js in the GitHub repository root. Do not replace community.html or community.css.
2. In Supabase SQL Editor, review then run community-member-discovery.sql once.
3. Wait for the Cloudflare Pages/Workers static asset deployment to finish, then hard refresh Community.
4. Test with two existing accounts. Search each by exact username and display name in both directions.
5. Register a third test account and confirm that both existing users can find it without the new user first opening Community.

NOTES
- No login/authentication code was changed.
- No live deployment or live end-to-end browser test was performed.
- Realtime refresh depends on community_profiles being enabled in the Supabase Realtime publication; focus/visibility refresh remains as a fallback.
- Search intentionally shows only discoverable community profiles and never reads auth.users or private account fields.
