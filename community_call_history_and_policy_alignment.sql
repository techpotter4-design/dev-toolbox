-- DEV TOOLBOX COMMUNITY: additive call-history and RLS alignment.
-- Applied to project xrkqcvhjbpwlimchkodo on 2026-12-18.

create table if not exists public.community_call_history (
  call_id uuid primary key,
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  caller_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('audio','video')),
  status text not null default 'ringing'
    check (status in ('ringing','accepted','missed','declined','ended','failed')),
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  updated_at timestamptz not null default now(),
  constraint community_call_history_distinct_users check (caller_id <> recipient_id)
);

create index if not exists community_call_history_caller_idx
  on public.community_call_history(caller_id, started_at desc);
create index if not exists community_call_history_recipient_idx
  on public.community_call_history(recipient_id, started_at desc);

alter table public.community_call_history enable row level security;

create policy "Participants read community call history"
on public.community_call_history for select to authenticated
using (
  (caller_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and private.is_community_member(conversation_id)
);

create policy "Participants update community call history"
on public.community_call_history for update to authenticated
using (
  (caller_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and private.is_community_member(conversation_id)
)
with check (
  (caller_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and private.is_community_member(conversation_id)
);

grant select,insert,update on public.community_call_history to authenticated;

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
        and c.kind = 'group' and c.posting_mode = 'admins'
    )
    or exists (
      select 1 from public.community_participants p
      where p.conversation_id = community_messages.conversation_id
        and p.user_id = (select auth.uid())
        and p.role in ('owner','admin')
    )
  )
);

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname='supabase_realtime' and schemaname='public'
         and tablename='community_call_history'
     ) then
    alter publication supabase_realtime add table public.community_call_history;
  end if;
end $$;
