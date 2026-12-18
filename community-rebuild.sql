-- DEV TOOLBOX COMMUNITY REBUILD — additive schema migration.
-- Existing profiles, conversations, messages, storage, wallets and coin ledger are retained.
-- Review and apply once in Supabase SQL Editor or via the Supabase migration runner.

create extension if not exists pgcrypto;

-- Keep private-group history stored, but make expired private groups inaccessible.
create or replace function private.is_community_member(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.community_participants p
    join public.community_conversations c on c.id=p.conversation_id
    where p.conversation_id=p_conversation_id
      and p.user_id=(select auth.uid())
      and (c.kind <> 'group' or c.is_public=true or c.private_access_until is null or c.private_access_until>now())
  );
$$;

-- Moderators can moderate messages, but only owner/admin can change group identity/settings.
alter table public.community_participants drop constraint if exists community_participants_role_check;
alter table public.community_participants add constraint community_participants_role_check
  check(role in ('owner','admin','moderator','member'));

-- Remove the separate Community password feature. This does NOT change Dev Toolbox account auth.
drop table if exists public.community_lock_settings;

alter table public.community_conversations
  add column if not exists group_avatar_path text,
  add column if not exists group_wallpaper_path text,
  add column if not exists invite_code text,
  add column if not exists private_access_until timestamptz,
  add column if not exists archived_at timestamptz;

create unique index if not exists community_conversations_invite_code_uidx
  on public.community_conversations(invite_code) where invite_code is not null;

update public.community_conversations
set invite_code = lower(substr(replace(gen_random_uuid()::text,'-',''),1,18))
where kind='group' and invite_code is null;

create table if not exists public.community_message_reads(
  message_id uuid not null references public.community_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key(message_id,user_id)
);
create table if not exists public.community_bookmarks(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid references public.community_messages(id) on delete cascade,
  event_id uuid,
  created_at timestamptz not null default now(),
  constraint community_bookmarks_target_chk check (message_id is not null or event_id is not null)
);
create unique index if not exists community_bookmarks_message_uidx on public.community_bookmarks(user_id,message_id) where message_id is not null;

create table if not exists public.community_member_settings(
  user_id uuid primary key references auth.users(id) on delete cascade,
  show_online boolean not null default true,
  show_typing boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.community_events(
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  title text not null check(char_length(trim(title)) between 2 and 120),
  description text not null default '',
  starts_at timestamptz not null,
  location text not null default '',
  cover_path text,
  status text not null default 'scheduled' check(status in ('scheduled','cancelled','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.community_bookmarks drop constraint if exists community_bookmarks_event_id_fkey;
alter table public.community_bookmarks add constraint community_bookmarks_event_id_fkey
  foreign key(event_id) references public.community_events(id) on delete cascade;

create table if not exists public.community_event_rsvps(
  event_id uuid not null references public.community_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  response text not null check(response in ('going','not_going','maybe')),
  attended boolean,
  updated_at timestamptz not null default now(),
  primary key(event_id,user_id)
);
create table if not exists public.community_event_saves(
  event_id uuid not null references public.community_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(event_id,user_id)
);
create table if not exists public.community_personal_calendar(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(trim(title)) between 1 and 120),
  description text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  repeat_rule text not null default 'none' check(repeat_rule in ('none','daily','weekly','monthly')),
  reminder_minutes integer not null default 60,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.community_scheduled_posts(
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  body text not null,
  publish_at timestamptz not null,
  status text not null default 'scheduled' check(status in ('scheduled','published','cancelled','failed')),
  published_message_id uuid references public.community_messages(id),
  created_at timestamptz not null default now()
);
create table if not exists public.community_polls(
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  question text not null check(char_length(trim(question)) between 2 and 240),
  closes_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.community_poll_options(
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.community_polls(id) on delete cascade,
  option_text text not null check(char_length(trim(option_text)) between 1 and 120)
);
create table if not exists public.community_poll_votes(
  poll_id uuid not null references public.community_polls(id) on delete cascade,
  option_id uuid not null references public.community_poll_options(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(poll_id,user_id)
);

alter table public.community_message_reactions drop constraint if exists community_message_reactions_emoji_check;
alter table public.community_message_reactions add constraint community_message_reactions_emoji_check
  check (char_length(emoji) between 1 and 32);

-- RLS: group content can only be read by current group members.
alter table public.community_message_reads enable row level security;
alter table public.community_bookmarks enable row level security;
alter table public.community_member_settings enable row level security;
alter table public.community_events enable row level security;
alter table public.community_event_rsvps enable row level security;
alter table public.community_event_saves enable row level security;
alter table public.community_personal_calendar enable row level security;
alter table public.community_scheduled_posts enable row level security;
alter table public.community_polls enable row level security;
alter table public.community_poll_options enable row level security;
alter table public.community_poll_votes enable row level security;

drop policy if exists "message reads own or group members" on public.community_message_reads;
create policy "message reads own or group members" on public.community_message_reads for select to authenticated
using(user_id=auth.uid() or exists(select 1 from public.community_messages m where m.id=message_id and private.is_community_member(m.conversation_id)));
drop policy if exists "members mark own messages read" on public.community_message_reads;
create policy "members mark own messages read" on public.community_message_reads for insert to authenticated
with check(user_id=auth.uid() and exists(select 1 from public.community_messages m where m.id=message_id and private.is_community_member(m.conversation_id) and m.sender_id<>auth.uid()));
drop policy if exists "members update own reads" on public.community_message_reads;
create policy "members update own reads" on public.community_message_reads for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

drop policy if exists "bookmark owner access" on public.community_bookmarks;
create policy "bookmark owner access" on public.community_bookmarks for all to authenticated
using(user_id=auth.uid()) with check(user_id=auth.uid() and (
 (message_id is not null and exists(select 1 from public.community_messages m where m.id=message_id and private.is_community_member(m.conversation_id)))
 or (event_id is not null and exists(select 1 from public.community_events e where e.id=event_id and private.is_community_member(e.conversation_id)))
));

drop policy if exists "member settings own" on public.community_member_settings;
create policy "member settings own" on public.community_member_settings for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

drop policy if exists "event members read" on public.community_events;
create policy "event members read" on public.community_events for select to authenticated using(private.is_community_member(conversation_id));
drop policy if exists "event admins create" on public.community_events;
create policy "event admins create" on public.community_events for insert to authenticated with check(created_by=auth.uid() and exists(select 1 from public.community_participants p where p.conversation_id=community_events.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));
drop policy if exists "event admins update" on public.community_events;
create policy "event admins update" on public.community_events for update to authenticated using(exists(select 1 from public.community_participants p where p.conversation_id=community_events.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin'))) with check(exists(select 1 from public.community_participants p where p.conversation_id=community_events.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));

drop policy if exists "event rsvp member read" on public.community_event_rsvps;
create policy "event rsvp member read" on public.community_event_rsvps for select to authenticated using(exists(select 1 from public.community_events e where e.id=event_id and private.is_community_member(e.conversation_id)));
drop policy if exists "event rsvp own write" on public.community_event_rsvps;
create policy "event rsvp own write" on public.community_event_rsvps for all to authenticated using(user_id=auth.uid() and exists(select 1 from public.community_events e where e.id=event_id and private.is_community_member(e.conversation_id))) with check(user_id=auth.uid() and exists(select 1 from public.community_events e where e.id=event_id and private.is_community_member(e.conversation_id)));

drop policy if exists "event saves own" on public.community_event_saves;
create policy "event saves own" on public.community_event_saves for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and exists(select 1 from public.community_events e where e.id=event_id and private.is_community_member(e.conversation_id)));

drop policy if exists "calendar private own" on public.community_personal_calendar;
create policy "calendar private own" on public.community_personal_calendar for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

drop policy if exists "scheduled posts group admins" on public.community_scheduled_posts;
create policy "scheduled posts group admins" on public.community_scheduled_posts for all to authenticated using(exists(select 1 from public.community_participants p where p.conversation_id=community_scheduled_posts.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin'))) with check(created_by=auth.uid() and exists(select 1 from public.community_participants p where p.conversation_id=community_scheduled_posts.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));

drop policy if exists "poll members read" on public.community_polls;
create policy "poll members read" on public.community_polls for select to authenticated using(private.is_community_member(conversation_id));
drop policy if exists "poll admins create" on public.community_polls;
create policy "poll admins create" on public.community_polls for insert to authenticated with check(created_by=auth.uid() and exists(select 1 from public.community_participants p where p.conversation_id=community_polls.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));
drop policy if exists "poll options members read" on public.community_poll_options;
create policy "poll options members read" on public.community_poll_options for select to authenticated using(exists(select 1 from public.community_polls q where q.id=poll_id and private.is_community_member(q.conversation_id)));
drop policy if exists "poll options admins write" on public.community_poll_options;
create policy "poll options admins write" on public.community_poll_options for insert to authenticated with check(exists(select 1 from public.community_polls q join public.community_participants p on p.conversation_id=q.conversation_id where q.id=poll_id and p.user_id=auth.uid() and p.role in ('owner','admin')));
drop policy if exists "poll votes member read" on public.community_poll_votes;
create policy "poll votes member read" on public.community_poll_votes for select to authenticated using(exists(select 1 from public.community_polls q where q.id=poll_id and private.is_community_member(q.conversation_id)));
drop policy if exists "poll votes own write" on public.community_poll_votes;
create policy "poll votes own write" on public.community_poll_votes for all to authenticated using(user_id=auth.uid() and exists(select 1 from public.community_polls q where q.id=poll_id and private.is_community_member(q.conversation_id))) with check(user_id=auth.uid() and exists(select 1 from public.community_polls q where q.id=poll_id and private.is_community_member(q.conversation_id)));

-- Public group create and join. Private groups use the paid RPC below.
create or replace function public.community_create_public_group(group_name text, group_description text default '', group_posting_mode text default 'everyone')
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 insert into public.community_conversations(kind,title,description,created_by,is_public,posting_mode,invite_code)
 values('group',trim(group_name),coalesce(group_description,''),auth.uid(),true,coalesce(group_posting_mode,'everyone'),lower(substr(replace(gen_random_uuid()::text,'-',''),1,18)))
 returning id into new_id;
 insert into public.community_participants(conversation_id,user_id,role) values(new_id,auth.uid(),'owner');
 return new_id;
end $$;

create or replace function public.community_join_group(target_conversation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from public.community_conversations c where c.id=target_conversation_id and c.kind='group' and c.is_public=true) then
   if not exists(select 1 from public.community_conversations c join public.community_participants p on p.conversation_id=c.id where c.id=target_conversation_id and c.kind='group' and p.user_id=auth.uid() and (c.private_access_until is null or c.private_access_until>now())) then raise exception 'This group is private or unavailable'; end if;
 end if;
 insert into public.community_participants(conversation_id,user_id,role) values(target_conversation_id,auth.uid(),'member') on conflict do nothing;
end $$;

-- Private group purchase and renewal are atomic. The admin pays; members do not.
create or replace function public.community_create_private_group_paid(group_name text, group_description text default '', group_posting_mode text default 'admins')
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid; balance bigint;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select balance_available into balance from private.coin_wallets where user_id=auth.uid() for update;
 if coalesce(balance,0)<100 then raise exception 'You need 100 coins to create a private group'; end if;
 update private.coin_wallets set balance_available=balance_available-100,total_spent=total_spent+100,updated_at=now() where user_id=auth.uid();
 insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type)
 values(auth.uid(),'spend',-100,balance-100,'Private community group — 7 day access','community_private_group');
 insert into public.community_conversations(kind,title,description,created_by,is_public,posting_mode,invite_code,private_access_until)
 values('group',trim(group_name),coalesce(group_description,''),auth.uid(),false,'admins',lower(substr(replace(gen_random_uuid()::text,'-',''),1,18)),now()+interval '7 days')
 returning id into new_id;
 insert into public.community_participants(conversation_id,user_id,role) values(new_id,auth.uid(),'owner');
 return new_id;
end $$;

create or replace function public.community_renew_private_group_paid(target_conversation_id uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare c public.community_conversations%rowtype; balance bigint; new_expiry timestamptz;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into c from public.community_conversations where id=target_conversation_id and kind='group' and is_public=false for update;
 if not found then raise exception 'Private group not found'; end if;
 if c.created_by<>auth.uid() then raise exception 'Only the group admin can renew access'; end if;
 select balance_available into balance from private.coin_wallets where user_id=auth.uid() for update;
 if coalesce(balance,0)<100 then raise exception 'You need 100 coins to renew this group'; end if;
 update private.coin_wallets set balance_available=balance_available-100,total_spent=total_spent+100,updated_at=now() where user_id=auth.uid();
 insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type,reference_id)
 values(auth.uid(),'spend',-100,balance-100,'Private community group renewal — 7 days','community_private_group',target_conversation_id);
 new_expiry:=greatest(coalesce(c.private_access_until,now()),now())+interval '7 days';
 update public.community_conversations set private_access_until=new_expiry where id=target_conversation_id;
 return new_expiry;
end $$;

revoke all on function public.community_create_private_group_paid(text,text,text) from public, anon;
revoke all on function public.community_renew_private_group_paid(uuid) from public, anon;
revoke all on function public.community_create_public_group(text,text,text) from public, anon;
revoke all on function public.community_join_group(uuid) from public, anon;
grant execute on function public.community_create_private_group_paid(text,text,text) to authenticated;
grant execute on function public.community_renew_private_group_paid(uuid) to authenticated;
grant execute on function public.community_create_public_group(text,text,text) to authenticated;
grant execute on function public.community_join_group(uuid) to authenticated;

-- Private invite links: only active groups accept new members; joining never charges the member.
create or replace function public.community_join_private_group_by_invite(invite_code_input text)
returns uuid language plpgsql security definer set search_path='' as $$
declare target_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select id into target_id from public.community_conversations
 where kind='group' and is_public=false and invite_code=invite_code_input
   and private_access_until>now();
 if target_id is null then raise exception 'This private group invite has expired or is invalid'; end if;
 insert into public.community_participants(conversation_id,user_id,role)
 values(target_id,auth.uid(),'member') on conflict do nothing;
 return target_id;
end $$;
revoke all on function public.community_join_private_group_by_invite(text) from public, anon;
grant execute on function public.community_join_private_group_by_invite(text) to authenticated;

-- Moderators can hide/remove abusive messages; owner/admin retains group settings control.
drop policy if exists "Group moderators moderate messages" on public.community_messages;
create policy "Group moderators moderate messages" on public.community_messages for update to authenticated
using(exists(select 1 from public.community_participants p where p.conversation_id=community_messages.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin','moderator')))
with check(exists(select 1 from public.community_participants p where p.conversation_id=community_messages.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin','moderator')));

-- Direct chat helper: create-or-return the same one-to-one conversation.
create or replace function public.community_start_direct_chat(target_user_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare existing_id uuid; new_id uuid;
begin
 if auth.uid() is null or target_user_id=auth.uid() then raise exception 'Invalid chat participant'; end if;
 select c.id into existing_id from public.community_conversations c
 join public.community_participants a on a.conversation_id=c.id and a.user_id=auth.uid()
 join public.community_participants b on b.conversation_id=c.id and b.user_id=target_user_id
 where c.kind='private' limit 1;
 if existing_id is not null then return existing_id; end if;
 insert into public.community_conversations(kind,title,created_by,is_public)
 values('private','',auth.uid(),false) returning id into new_id;
 insert into public.community_participants(conversation_id,user_id,role) values(new_id,auth.uid(),'owner'),(new_id,target_user_id,'member');
 return new_id;
end $$;
revoke all on function public.community_start_direct_chat(uuid) from public, anon;
grant execute on function public.community_start_direct_chat(uuid) to authenticated;

-- No client can read another user's private calendar or saved collection.
grant select,insert,update,delete on public.community_message_reads,public.community_bookmarks,public.community_member_settings,
 public.community_events,public.community_event_rsvps,public.community_event_saves,public.community_personal_calendar,
 public.community_scheduled_posts,public.community_polls,public.community_poll_options,public.community_poll_votes to authenticated;

-- NOTE: realtime typing/presence uses Supabase Realtime channels. Server-side scheduled publication
-- and event reminders require a Supabase Cron/Edge Function deployment; the browser never owns timers.
