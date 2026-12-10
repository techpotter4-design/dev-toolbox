# DEV TOOLBOX Dashboard — Stage 1

## Files
Place these files together in the repository root:

- `dashboard.html`
- `dashboard.css`
- `dashboard.js`

No feature pages or payment pages are included in this stage. No SQL migration is included because the DEV TOOLBOX Supabase schema could not be inspected from the connected account; creating guessed tables or policies would be unsafe.

## Navigation contract
The dashboard links to these dedicated product gateways:

| Product | Gateway | Future feature page |
|---|---|---|
| Developer Playground | `payment-playground.html` | `playground.html` |
| API Laboratory | `payment-api-lab.html` | `api-lab.html` |
| Snippet Vault | `payment-snippets.html` | `snippets.html` |
| Learning Hub | `payment-learning.html` | `learning.html` |
| Code Challenges | `payment-challenges.html` | `challenges.html` |
| Developer Network | `payment-network.html` | `network.html` |
| Developer Resources | `payment-resources.html` | `resources.html` |

Those gateway files are intentionally not part of this stage. Until they are created, the links are architecture targets, not working checkout flows. Do not replace them with a generic payment page.

## Supabase configuration
In `dashboard.html`, configure `window.DEV_TOOLBOX_CONFIG.supabaseAnonKey` with the DEV TOOLBOX project's **publishable key** (or legacy anon key if that project still uses one).

Never put a service-role key or secret key in browser code.

The dashboard uses Supabase Auth and reads the existing `public.profiles` row with `select('*').eq('id', user.id).maybeSingle()`. It does not create or alter the profile table. It only displays a small allowlist of common profile-name fields if they exist; email comes from the authenticated user.

The dashboard expects a `SELECT` RLS policy that permits a signed-in user to read their own profile row. Confirm the actual primary/foreign key and policy in the DEV TOOLBOX project before deployment. If the existing profile relation uses a different user key than `id`, adjust the lookup only after inspecting the schema.

## Important integration boundary
This dashboard does not determine paid entitlements, trust browser storage for purchases, or grant feature access. Every future feature gateway and feature backend must independently verify the authenticated user and the corresponding server-verified entitlement. Payment provider callbacks/webhooks and privileged verification belong on trusted server-side infrastructure.

No prices are hard-coded because the product's authoritative pricing and billing terms have not been supplied. The cards say “Pricing at checkout” rather than inventing prices or claiming access is active.

## Local testing
1. Serve the repository root with a local static server (do not rely on `file://` for ES module imports).
2. Configure the Supabase publishable/anon key.
3. Confirm a signed-in user is recognized and the profile loads under the existing RLS policy.
4. Confirm the signed-out state does not show fake account, payment, activity or referral data.
5. Verify each product card navigates to its own exact `payment-*.html` target.
6. Test at 320px, 360px, 390px, tablet and desktop widths; test keyboard navigation and reduced-motion preferences.

## Backend inspection status
The connected Supabase account exposed a project named `Lifetrack`, not the supplied DEV TOOLBOX project ref `xrkqcvhjbpwlimchkodo`. The LifeTrack project was not modified or used. Before implementing payments, entitlements, notifications, referral data or migrations, connect the correct DEV TOOLBOX Supabase project and inspect its tables, columns, functions, triggers and RLS policies.
