-- DEVTOOLBOX COMMUNITY V2: personal chat controls, blocking, admin group removal
-- Apply in Supabase SQL Editor. This migration does not delete existing messages.

create table if not exists public.community_hidden_conversations (
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
alter table public.community_hidden_conversations enable row level security;
revoke all on public.community_hidden_conversations from anon;
grant select, insert, delete on public.community_hidden_conversations to authenticated;
drop policy if exists "Users view own hidden conversations" on public.community_hidden_conversations;
create policy "Users view own hidden conversations" on public.community_hidden_conversations
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users hide own conversations" on public.community_hidden_conversations;
create policy "Users hide own conversations" on public.community_hidden_conversations
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.community_participants p
      where p.conversation_id = community_hidden_conversations.conversation_id
        and p.user_id = (select auth.uid())
    )
  );
drop policy if exists "Users unhide own conversations" on public.community_hidden_conversations;
create policy "Users unhide own conversations" on public.community_hidden_conversations
  for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.community_user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint community_no_self_block check (blocker_id <> blocked_id)
);
create index if not exists community_user_blocks_blocked_idx
  on public.community_user_blocks(blocked_id);
alter table public.community_user_blocks enable row level security;
revoke all on public.community_user_blocks from anon;
grant select, insert, delete on public.community_user_blocks to authenticated;
drop policy if exists "Users view blocks they created" on public.community_user_blocks;
create policy "Users view blocks they created" on public.community_user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists "Users block others" on public.community_user_blocks;
create policy "Users block others" on public.community_user_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
drop policy if exists "Users unblock others" on public.community_user_blocks;
create policy "Users unblock others" on public.community_user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

-- Enforce blocks on the server, not just in the browser.
create or replace function private.community_reject_blocked_dm()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_kind text;
  v_blocked boolean;
begin
  select c.kind into v_kind
  from public.community_conversations c
  where c.id = new.conversation_id;

  if v_kind = 'private' then
    select exists (
      select 1
      from public.community_participants p
      join public.community_user_blocks b
        on (b.blocker_id = p.user_id and b.blocked_id = new.sender_id)
        or (b.blocker_id = new.sender_id and b.blocked_id = p.user_id)
      where p.conversation_id = new.conversation_id
        and p.user_id <> new.sender_id
    ) into v_blocked;

    if v_blocked then
      raise exception 'You cannot message this member because one of you has blocked the other.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists community_reject_blocked_dm on public.community_messages;
create trigger community_reject_blocked_dm
before insert on public.community_messages
for each row execute function private.community_reject_blocked_dm();

-- Only a group owner/admin can remove a member. Admins cannot remove the owner
-- or another admin; the owner can remove any non-owner participant.
create or replace function public.community_admin_remove_group_member(
  p_conversation_id uuid,
  p_member_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_kind text;
  v_actor_role text;
  v_target_role text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select c.kind into v_kind
  from public.community_conversations c
  where c.id = p_conversation_id;

  if v_kind is distinct from 'group' then
    raise exception 'This action is only available in groups.';
  end if;

  select p.role into v_actor_role
  from public.community_participants p
  where p.conversation_id = p_conversation_id and p.user_id = auth.uid();

  select p.role into v_target_role
  from public.community_participants p
  where p.conversation_id = p_conversation_id and p.user_id = p_member_id;

  if v_actor_role not in ('owner', 'admin') or v_actor_role is null then
    raise exception 'Only group admins can remove members.' using errcode = '42501';
  end if;
  if v_target_role is null then
    raise exception 'That member is not in this group.';
  end if;
  if v_target_role = 'owner' or p_member_id = auth.uid() then
    raise exception 'The group owner cannot be removed and this action cannot remove yourself.';
  end if;
  if v_actor_role = 'admin' and v_target_role = 'admin' then
    raise exception 'Only the group owner can remove another admin.' using errcode = '42501';
  end if;

  delete from public.community_participants
  where conversation_id = p_conversation_id and user_id = p_member_id;
end;
$$;

revoke all on function public.community_admin_remove_group_member(uuid, uuid) from public, anon;
grant execute on function public.community_admin_remove_group_member(uuid, uuid) to authenticated;

-- Keep private schema functions inaccessible through the public Data API.
comment on function public.community_admin_remove_group_member(uuid, uuid)
  is 'V2: owner/admin-only group member removal; admins cannot remove owners or other admins.';
comment on function private.community_reject_blocked_dm()
  is 'V2: server-side prevention of direct messages between users when either side has blocked the other.';
