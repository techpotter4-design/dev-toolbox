-- DevToolbox Community Chat add-on migration
-- Additive only: creates new tables, policies and a trigger. No existing rows are deleted.
begin;

create table if not exists public.community_chat_user_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  theme_mode text not null default 'dark' check (theme_mode in ('light','dark')),
  wallpaper_color text not null default 'forest' check (wallpaper_color in ('blue','brown','black','white','red','green','indigo','violet','gray','emerald','glowing','forest')),
  wallpaper_effect text not null default 'none' check (wallpaper_effect in ('none','network','grid','aurora')),
  wallpaper_path text,
  muted_until timestamptz,
  cleared_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);

create table if not exists public.community_chat_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_user_id),
  constraint community_chat_blocks_no_self check (blocker_id <> blocked_user_id)
);

create table if not exists public.community_message_marks (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.community_messages(id) on delete cascade,
  mark_type text not null check (mark_type in ('pin','star')),
  created_at timestamptz not null default now(),
  primary key (user_id, message_id, mark_type)
);

create index if not exists community_chat_settings_conversation_idx
  on public.community_chat_user_settings(conversation_id);
create index if not exists community_message_marks_user_idx
  on public.community_message_marks(user_id, mark_type, created_at desc);

alter table public.community_chat_user_settings enable row level security;
alter table public.community_chat_blocks enable row level security;
alter table public.community_message_marks enable row level security;

drop policy if exists "chat settings self select" on public.community_chat_user_settings;
create policy "chat settings self select" on public.community_chat_user_settings
for select to authenticated using (user_id = auth.uid());

drop policy if exists "chat settings self insert" on public.community_chat_user_settings;
create policy "chat settings self insert" on public.community_chat_user_settings
for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.community_participants p
    where p.conversation_id = community_chat_user_settings.conversation_id
      and p.user_id = auth.uid()
  )
);

drop policy if exists "chat settings self update" on public.community_chat_user_settings;
create policy "chat settings self update" on public.community_chat_user_settings
for update to authenticated using (user_id = auth.uid())
with check (
  user_id = auth.uid() and exists (
    select 1 from public.community_participants p
    where p.conversation_id = community_chat_user_settings.conversation_id
      and p.user_id = auth.uid()
  )
);

drop policy if exists "chat blocks owner select" on public.community_chat_blocks;
create policy "chat blocks owner select" on public.community_chat_blocks
for select to authenticated using (blocker_id = auth.uid());

drop policy if exists "chat blocks owner insert" on public.community_chat_blocks;
create policy "chat blocks owner insert" on public.community_chat_blocks
for insert to authenticated with check (blocker_id = auth.uid());

drop policy if exists "chat blocks owner delete" on public.community_chat_blocks;
create policy "chat blocks owner delete" on public.community_chat_blocks
for delete to authenticated using (blocker_id = auth.uid());

drop policy if exists "message marks self select" on public.community_message_marks;
create policy "message marks self select" on public.community_message_marks
for select to authenticated using (user_id = auth.uid());

drop policy if exists "message marks self insert" on public.community_message_marks;
create policy "message marks self insert" on public.community_message_marks
for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.community_messages m
    join public.community_participants p on p.conversation_id = m.conversation_id
    where m.id = community_message_marks.message_id and p.user_id = auth.uid()
  )
);

drop policy if exists "message marks self delete" on public.community_message_marks;
create policy "message marks self delete" on public.community_message_marks
for delete to authenticated using (user_id = auth.uid());

-- Prevent a blocked user from sending new messages into a one-to-one conversation.
-- Group conversations are intentionally not affected by this pairwise block rule.
create or replace function public.community_enforce_direct_chat_blocks()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind text;
  v_other uuid;
begin
  if auth.uid() is not null and new.sender_id <> auth.uid() then
    raise exception 'Message sender does not match authenticated user';
  end if;

  select c.kind into v_kind
  from public.community_conversations c
  where c.id = new.conversation_id;

  if v_kind = 'private' then
    select p.user_id into v_other
    from public.community_participants p
    where p.conversation_id = new.conversation_id
      and p.user_id <> new.sender_id
    limit 1;

    if v_other is not null and exists (
      select 1 from public.community_chat_blocks b
      where (b.blocker_id = v_other and b.blocked_user_id = new.sender_id)
         or (b.blocker_id = new.sender_id and b.blocked_user_id = v_other)
    ) then
      raise exception 'This direct conversation is unavailable because one member has blocked the other';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists community_direct_chat_block_guard on public.community_messages;
create trigger community_direct_chat_block_guard
before insert on public.community_messages
for each row execute function public.community_enforce_direct_chat_blocks();

commit;
