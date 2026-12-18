-- DEV TOOLBOX COMMUNITY: browser push subscriptions
-- Run once in Supabase SQL Editor for project xrkqcvhjbpwlimchkodo.
-- The Edge Function uses the service role key server-side; clients can only
-- manage their own subscriptions through the policies below.

create table if not exists public.community_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint community_push_endpoint_length check (char_length(endpoint) between 20 and 4096),
  constraint community_push_p256dh_length check (char_length(p256dh) between 20 and 256),
  constraint community_push_auth_length check (char_length(auth) between 8 and 256)
);

create index if not exists community_push_subscriptions_user_id_idx
  on public.community_push_subscriptions(user_id);

alter table public.community_push_subscriptions enable row level security;
revoke all on public.community_push_subscriptions from anon;
grant select, insert, update, delete on public.community_push_subscriptions to authenticated;

 drop policy if exists "Users read their own push subscriptions" on public.community_push_subscriptions;
create policy "Users read their own push subscriptions"
  on public.community_push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

 drop policy if exists "Users add their own push subscriptions" on public.community_push_subscriptions;
create policy "Users add their own push subscriptions"
  on public.community_push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));

 drop policy if exists "Users update their own push subscriptions" on public.community_push_subscriptions;
create policy "Users update their own push subscriptions"
  on public.community_push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

 drop policy if exists "Users delete their own push subscriptions" on public.community_push_subscriptions;
create policy "Users delete their own push subscriptions"
  on public.community_push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

comment on table public.community_push_subscriptions is
  'Web Push endpoint and encryption keys for each authenticated DevToolbox device. Never expose these rows to other users.';
