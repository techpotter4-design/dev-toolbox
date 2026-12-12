DEVTOOLBOX AUTHENTICATION REDIRECT REBUILD

Files:
- index.js: sign-in, sign-up, Google/GitHub OAuth callback, email verification,
  and database-backed administrator routing.
- dashboard.js: standard dashboard session/profile handling and administrator
  redirect protection.

Important behaviour:
- The database RPC public.payment_is_admin(p_user_id uuid) is the source of
  truth for administrator access.
- Admin users are redirected to admin.html.
- Non-admin users are sent to dashboard.html.
- The standard dashboard repeats the administrator check as a safety net.
- Existing HTML IDs, forms, profile query and visual layout are retained.

Installation:
1. Replace the repository's index.js with this index.js.
2. Replace the repository's dashboard.js with this dashboard.js.
3. Keep the existing index.html and dashboard.html unchanged.
4. Ensure admin.html is deployed at the same site root.
5. Ensure Supabase Auth URL Configuration allows the deployed index.html URL
   as a redirect URL.
6. Clear site cache or use a hard refresh, then test Google sign-in.

Security:
- Uses only the existing Supabase publishable key in browser code.
- Admin authorization is checked through the database RPC, not local storage
  or user-editable metadata.
- If the role check fails, the dashboard does not proceed to load the profile.

Test cases:
A. Sign in with the configured admin Google account -> admin.html.
B. Sign in with an ordinary account -> dashboard.html.
C. Open dashboard.html directly as an admin -> admin.html.
D. Open admin.html as a non-admin -> existing admin.js guard should deny access.
