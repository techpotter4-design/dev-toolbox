-- DEV TOOLBOX Community: durable message reactions
-- Run once in the Supabase SQL Editor.
create table if not exists public.community_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.community_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂','😮','😢','🙌')),
  created_at timestamptz not null default now(),
  unique (message_id,user_id,emoji)
);

create index if not exists community_message_reactions_message_idx
  on public.community_message_reactions(message_id);

alter table public.community_message_reactions enable row level security;

drop policy if exists "Conversation members read message reactions" on public.community_message_reactions;
create policy "Conversation members read message reactions"
on public.community_message_reactions for select to authenticated
using (
  exists (
    select 1 from public.community_messages m
    where m.id = community_message_reactions.message_id
      and private.is_community_member(m.conversation_id)
  )
);

drop policy if exists "Members add own message reactions" on public.community_message_reactions;
create policy "Members add own message reactions"
on public.community_message_reactions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.community_messages m
    where m.id = community_message_reactions.message_id
      and private.is_community_member(m.conversation_id)
  )
);

drop policy if exists "Users remove own message reactions" on public.community_message_reactions;
create policy "Users remove own message reactions"
on public.community_message_reactions for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.community_messages m
    where m.id = community_message_reactions.message_id
      and private.is_community_member(m.conversation_id)
  )
);

grant select, insert, delete on public.community_message_reactions to authenticated;
