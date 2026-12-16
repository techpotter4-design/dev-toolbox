DEV TOOLBOX PASSWORD RECOVERY
==============================

Files:
- forgot-password.html
- forgot-password.css
- forgot-password.js
- forgot-password-recovery.sql

The Supabase migration has already been applied to project:
xrkqcvhjbpwlimchkodo

The Supabase Edge Function `password-recovery` has been deployed.
It expects these Edge Function secrets:
- META_WA_ACCESS_TOKEN
- META_WA_PHONE_NUMBER_ID
- META_WA_TEMPLATE_NAME (default: devtoolbox_password_recovery)
- META_WA_TEMPLATE_LANGUAGE (default: en_US)
- META_GRAPH_API_VERSION (default: v27.0)
- RECOVERY_RATE_SALT (recommended random value)

Set secrets in Supabase Dashboard > Edge Functions > Secrets.
Never put these values in the HTML, JavaScript, or GitHub.

Meta setup:
1. Create and get approval for an AUTHENTICATION template named
   devtoolbox_password_recovery, language en_US, with a COPY_CODE OTP button.
2. Use the WhatsApp Business phone-number ID, not the WABA ID, as
   META_WA_PHONE_NUMBER_ID.
3. Set the permanent/system-user access token as META_WA_ACCESS_TOKEN.

Supabase Auth:
- Add https://dev-toolbox.techpotter4.workers.dev/forgot-password.html
  to Authentication > URL Configuration > Redirect URLs.
- Ensure Supabase email delivery/SMTP is configured and testable.
- Email template must retain Supabase's recovery confirmation URL.

GitHub:
Upload the three frontend files to the repository root. The forgot-password
link already exists in index.html. Do not add a duplicate script include.

IMPORTANT:
The Edge Function is deployed but end-to-end delivery is not verified until
the Meta secrets, approved template, and Supabase redirect/email configuration
are set. A successful password reset returns the user to sign-in; they sign in
again to enter the dashboard.
