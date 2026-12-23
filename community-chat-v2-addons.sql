-- DevToolbox Community Chat V2 additive migration
-- Adds expiring pins and enforces one keyboard-selected reaction per user/message.
-- Existing duplicate reactions were checked before preparing this migration; none were found.
begin;
alter table public.community_message_marks
  add column if not exists expires_at timestamptz;
create index if not exists community_message_marks_active_pin_idx
  on public.community_message_marks(user_id, mark_type, expires_at)
  where mark_type = 'pin';
-- Old unique key included emoji and therefore allowed multiple emoji rows per user/message.
create unique index if not exists community_message_reactions_one_per_user_message
  on public.community_message_reactions(message_id, user_id);
-- Allow keyboard-entered emoji instead of only the original preset list.
alter table public.community_message_reactions
  drop constraint if exists community_message_reactions_emoji_check;
alter table public.community_message_reactions
  add constraint community_message_reactions_emoji_check
  check (length(btrim(emoji)) between 1 and 12);

-- Upsert replacement requires an UPDATE policy; keep updates limited to the actor's own row.
drop policy if exists "Members update own message reactions" on public.community_message_reactions;
create policy "Members update own message reactions"
on public.community_message_reactions
for update to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1 from public.community_messages m
    where m.id = community_message_reactions.message_id
      and private.is_community_member(m.conversation_id)
  )
)
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.community_messages m
    where m.id = community_message_reactions.message_id
      and private.is_community_member(m.conversation_id)
  )
);

-- A shared conversation pin: every member sees the same pinned message at the top.
create table if not exists public.community_conversation_pins (
  conversation_id uuid primary key references public.community_conversations(id) on delete cascade,
  message_id uuid not null references public.community_messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.community_conversation_pins enable row level security;

drop policy if exists "Conversation members read shared pin" on public.community_conversation_pins;
create policy "Conversation members read shared pin"
on public.community_conversation_pins for select to authenticated
using (private.is_community_member(conversation_id));

drop policy if exists "Conversation members add shared pin" on public.community_conversation_pins;
create policy "Conversation members add shared pin"
on public.community_conversation_pins for insert to authenticated
with check (
  pinned_by = auth.uid()
  and private.is_community_member(conversation_id)
  and exists (
    select 1 from public.community_messages m
    where m.id = community_conversation_pins.message_id
      and m.conversation_id = community_conversation_pins.conversation_id
  )
);

drop policy if exists "Conversation members replace shared pin" on public.community_conversation_pins;
create policy "Conversation members replace shared pin"
on public.community_conversation_pins for update to authenticated
using (private.is_community_member(conversation_id))
with check (
  pinned_by = auth.uid()
  and private.is_community_member(conversation_id)
  and exists (
    select 1 from public.community_messages m
    where m.id = community_conversation_pins.message_id
      and m.conversation_id = community_conversation_pins.conversation_id
  )
);

drop policy if exists "Conversation members remove shared pin" on public.community_conversation_pins;
create policy "Conversation members remove shared pin"
on public.community_conversation_pins for delete to authenticated
using (private.is_community_member(conversation_id));

commit;
notify pgrst, 'reload schema';
