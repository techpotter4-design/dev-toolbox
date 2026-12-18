-- DEV TOOLBOX COMMUNITY V2
-- Review this migration before applying it. It does not alter coin prices or existing wallet balances.

alter table public.community_conversations
  add column if not exists posting_mode text not null default 'everyone'
    check (posting_mode in ('everyone','admins')),
  add column if not exists group_avatar_path text,
  add column if not exists group_wallpaper_path text,
  add column if not exists invite_code text;

create unique index if not exists community_conversations_invite_code_uidx
  on public.community_conversations(invite_code) where invite_code is not null;

update public.community_conversations
set invite_code = lower(substr(replace(gen_random_uuid()::text,'-',''),1,18))
where kind='group' and invite_code is null;

alter table public.community_messages
  add column if not exists reply_to uuid references public.community_messages(id) on delete set null,
  add column if not exists forwarded_from uuid references public.community_messages(id) on delete set null;

-- Ensure every existing and future authenticated account gets a minimal discoverable Community profile.
-- Usernames are generated from a stable UUID suffix; existing profile rows are left untouched.
insert into public.community_profiles (id, username, display_name, bio, discoverable)
select
  u.id,
  'member_' || substr(replace(u.id::text,'-',''),1,12),
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''), split_part(coalesce(u.email,'member'), '@', 1)),
  '',
  true
from auth.users u
where not exists (select 1 from public.community_profiles cp where cp.id=u.id)
on conflict (id) do nothing;

create or replace function private.handle_new_community_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_name text;
begin
  base_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''), split_part(coalesce(new.email,'member'), '@', 1));
  insert into public.community_profiles(id,username,display_name,bio,discoverable)
  values(new.id,'member_' || substr(replace(new.id::text,'-',''),1,12),base_name,'',true)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_community_profile on auth.users;
create trigger on_auth_user_created_community_profile
after insert on auth.users
for each row execute function private.handle_new_community_profile();

-- Discover all registered Community profiles. Only the fields in community_profiles are exposed.
drop policy if exists "Community profiles are discoverable" on public.community_profiles;
create policy "Authenticated members can discover community profiles"
on public.community_profiles for select to authenticated
using (true);

-- Fix the cross-conversation admin check. A group admin can manage only the group they administer.
drop policy if exists "Conversation creator adds participants" on public.community_participants;
create policy "Conversation creator or same group admins add participants"
on public.community_participants for insert to authenticated
with check (
  exists (
    select 1 from public.community_conversations c
    where c.id = community_participants.conversation_id
      and c.created_by = (select auth.uid())
  )
  or (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.community_conversations c
      where c.id = community_participants.conversation_id
        and c.kind = 'group' and c.is_public = true
    )
  )
  or exists (
    select 1 from public.community_participants p
    where p.conversation_id = community_participants.conversation_id
      and p.user_id = (select auth.uid())
      and p.role in ('owner','admin')
  )
);

drop policy if exists "Owners remove participants" on public.community_participants;
create policy "Members leave or same group admins remove participants"
on public.community_participants for delete to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.community_participants p
    where p.conversation_id = community_participants.conversation_id
      and p.user_id = (select auth.uid())
      and p.role in ('owner','admin')
  )
);

-- Enforce admin-only posting at the database boundary, not just in the UI.
drop policy if exists "Members send messages to own conversations" on public.community_messages;
create policy "Members send messages allowed by group posting mode"
on public.community_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and private.is_community_member(conversation_id)
  and (
    not exists (
      select 1 from public.community_conversations c
      where c.id = community_messages.conversation_id
        and c.kind='group' and c.posting_mode='admins'
    )
    or exists (
      select 1 from public.community_participants p
      where p.conversation_id = community_messages.conversation_id
        and p.user_id = (select auth.uid())
        and p.role in ('owner','admin')
    )
  )
);

create table if not exists public.community_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.community_push_subscriptions enable row level security;
drop policy if exists "Users manage own push subscriptions" on public.community_push_subscriptions;
create policy "Users manage own push subscriptions"
on public.community_push_subscriptions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- Call signaling is limited to two authenticated participants in the same conversation.
create table if not exists public.community_call_signals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  call_id uuid not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  signal_type text not null check (signal_type in ('offer','answer','ice','end','decline')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.community_call_signals enable row level security;
drop policy if exists "Participants read their call signals" on public.community_call_signals;
create policy "Participants read their call signals"
on public.community_call_signals for select to authenticated
using (
  (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and private.is_community_member(conversation_id)
);
drop policy if exists "Members send call signals to conversation peers" on public.community_call_signals;
create policy "Members send call signals to conversation peers"
on public.community_call_signals for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and recipient_id <> (select auth.uid())
  and private.is_community_member(conversation_id)
  and exists (
    select 1 from public.community_participants p
    where p.conversation_id = community_call_signals.conversation_id
      and p.user_id = community_call_signals.recipient_id
  )
);

-- Add call signaling to Realtime if the publication exists and the table is not already included.
do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname='supabase_realtime'
         and schemaname='public'
         and tablename='community_call_signals'
     ) then
    alter publication supabase_realtime add table public.community_call_signals;
  end if;
end $$;

-- Securely join a private or public group by its high-entropy invite code.
create or replace function public.community_join_group_by_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare u uuid := auth.uid(); c public.community_conversations%rowtype;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_code is null or length(p_code) < 12 then raise exception 'Invalid invite link'; end if;
  select * into c from public.community_conversations
    where kind='group' and invite_code=p_code;
  if not found then raise exception 'Invalid invite link'; end if;
  insert into public.community_participants(conversation_id,user_id,role)
    values(c.id,u,'member') on conflict(conversation_id,user_id) do nothing;
  return jsonb_build_object('success',true,'conversation_id',c.id);
end;
$$;
revoke all on function public.community_join_group_by_invite(text) from public, anon;
grant execute on function public.community_join_group_by_invite(text) to authenticated;

-- Paid calling pass: 300 coins / 14 days. Existing wallet tables and ledger are reused.
create table if not exists private.community_call_passes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create or replace function public.wallet_get_community_call_pass()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare u uuid := auth.uid(); e timestamptz;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select expires_at into e from private.community_call_passes where user_id=u;
  return jsonb_build_object('active', coalesce(e > now(),false), 'expires_at',e);
end;
$$;

create or replace function public.wallet_purchase_community_call_pass()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  w private.coin_wallets%rowtype;
  e timestamptz;
  new_expiry timestamptz;
  new_balance bigint;
begin
  if u is null then raise exception 'Authentication required'; end if;
  insert into private.coin_wallets(user_id) values(u) on conflict(user_id) do nothing;
  select * into w from private.coin_wallets where user_id=u for update;
  select expires_at into e from private.community_call_passes where user_id=u for update;
  if e is not null and e > now() then
    return jsonb_build_object('success',true,'already_active',true,'expires_at',e,'balance',w.balance_available);
  end if;
  if w.balance_available < 300 then
    return jsonb_build_object('success',false,'insufficient_coins',true,'required',300,'balance',w.balance_available,'message','You need 300 coins for the 14-day calling pass.');
  end if;
  new_balance := w.balance_available - 300;
  update private.coin_wallets
    set balance_available=new_balance,total_spent=total_spent+300,updated_at=now()
    where user_id=u;
  new_expiry := now() + interval '14 days';
  insert into private.community_call_passes(user_id,expires_at,updated_at)
    values(u,new_expiry,now())
    on conflict(user_id) do update set expires_at=excluded.expires_at,updated_at=now();
  insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type,reference_id)
    values(u,'purchase',-300,new_balance,'Community voice/video calling pass (14 days)','community_call_pass',u);
  return jsonb_build_object('success',true,'already_active',false,'expires_at',new_expiry,'balance',new_balance);
end;
$$;

revoke all on function private.handle_new_community_profile() from public, anon, authenticated;

revoke all on function public.wallet_get_community_call_pass() from public, anon;
grant execute on function public.wallet_get_community_call_pass() to authenticated;
revoke all on function public.wallet_purchase_community_call_pass() from public, anon;
grant execute on function public.wallet_purchase_community_call_pass() to authenticated;

grant select,insert,update,delete on public.community_push_subscriptions to authenticated;
grant select,insert on public.community_call_signals to authenticated;


-- Durable per-message reactions (one user may use multiple reaction types per message).
create table if not exists public.community_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.community_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂','😮','😢','🙌')) ,
  created_at timestamptz not null default now(),
  unique (message_id,user_id,emoji)
);
create index if not exists community_message_reactions_message_idx on public.community_message_reactions(message_id);
alter table public.community_message_reactions enable row level security;
drop policy if exists "Conversation members read message reactions" on public.community_message_reactions;
create policy "Conversation members read message reactions"
on public.community_message_reactions for select to authenticated
using (exists (select 1 from public.community_messages m where m.id=community_message_reactions.message_id and private.is_community_member(m.conversation_id)));
drop policy if exists "Members add own message reactions" on public.community_message_reactions;
create policy "Members add own message reactions"
on public.community_message_reactions for insert to authenticated
with check (user_id=(select auth.uid()) and exists (select 1 from public.community_messages m where m.id=community_message_reactions.message_id and private.is_community_member(m.conversation_id)));
drop policy if exists "Users remove own message reactions" on public.community_message_reactions;
create policy "Users remove own message reactions"
on public.community_message_reactions for delete to authenticated
using (user_id=(select auth.uid()) and exists (select 1 from public.community_messages m where m.id=community_message_reactions.message_id and private.is_community_member(m.conversation_id)));
grant select,insert,delete on public.community_message_reactions to authenticated;
