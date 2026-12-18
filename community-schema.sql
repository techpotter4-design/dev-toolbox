-- Dev Toolbox Community rebuild
-- Apply this SQL in the Supabase SQL editor for project xrkqcvhjbpwlimchkodo.
-- Existing community message, member, call-history and wallet tables are reused.

alter table public.community_conversations
  add column if not exists private_access_until timestamptz;
alter table public.community_profiles
  add column if not exists show_online boolean not null default true;

create table if not exists public.community_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  conversation_id uuid references public.community_conversations(id) on delete cascade,
  notification_type text not null default 'general',
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.community_notifications enable row level security;
grant select,insert,update on public.community_notifications to authenticated;
drop policy if exists "Members read own community notifications" on public.community_notifications;
create policy "Members read own community notifications" on public.community_notifications
 for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "Members update own community notifications" on public.community_notifications;
create policy "Members update own community notifications" on public.community_notifications
 for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists "Conversation members create notifications" on public.community_notifications;
create policy "Conversation members create notifications" on public.community_notifications
 for insert to authenticated with check (
   actor_id=(select auth.uid())
   and user_id<>(select auth.uid())
   and (conversation_id is null or private.is_community_member(conversation_id))
 );

-- The member check used by existing RLS is extended to honour private-group expiry.
create or replace function private.is_community_member(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists (
   select 1 from public.community_participants p
   join public.community_conversations c on c.id=p.conversation_id
   where p.conversation_id=p_conversation_id
     and p.user_id=auth.uid()
     and (
       c.kind<>'group'
       or c.is_public=true
       or c.created_by=auth.uid()
       or exists(select 1 from public.community_participants p2
                 where p2.conversation_id=c.id and p2.user_id=auth.uid()
                   and p2.role in ('owner','admin'))
       or c.private_access_until is null
       or c.private_access_until>now()
     )
 );
$$;

create or replace function public.community_start_direct_chat(target_user_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); cid uuid;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if target_user_id is null or target_user_id=u then raise exception 'Choose another member'; end if;
 if not exists(select 1 from public.community_profiles where id=target_user_id and discoverable=true) then raise exception 'Member not found'; end if;
 select c.id into cid
 from public.community_conversations c
 join public.community_participants a on a.conversation_id=c.id and a.user_id=u
 join public.community_participants b on b.conversation_id=c.id and b.user_id=target_user_id
 where c.kind='private'
 limit 1;
 if cid is null then
  insert into public.community_conversations(kind,title,created_by) values('private','',u) returning id into cid;
  insert into public.community_participants(conversation_id,user_id,role) values(cid,u,'owner'),(cid,target_user_id,'member');
 end if;
 return cid;
end;
$$;
grant execute on function public.community_start_direct_chat(uuid) to authenticated;

create or replace function public.community_create_group(
 p_name text,p_description text default '',p_is_public boolean default true,p_posting_mode text default 'everyone'
) returns uuid language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); cid uuid; w private.coin_wallets%rowtype; new_balance bigint;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(p_name,'')))<2 then raise exception 'Group name is too short'; end if;
 if p_posting_mode not in ('everyone','admins') then raise exception 'Invalid posting permission'; end if;
 if not p_is_public then
  insert into private.coin_wallets(user_id) values(u) on conflict(user_id) do nothing;
  select * into w from private.coin_wallets where user_id=u for update;
  if w.balance_available<100 then raise exception 'You need 100 coins to create a private group'; end if;
  new_balance:=w.balance_available-100;
  update private.coin_wallets set balance_available=new_balance,total_spent=total_spent+100,updated_at=now() where user_id=u;
  insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type)
   values(u,'purchase',-100,new_balance,'Private community group access (7 days)','community_private_group');
 end if;
 insert into public.community_conversations(kind,title,description,created_by,is_public,posting_mode,private_access_until,invite_code)
 values('group',trim(p_name),left(coalesce(p_description,''),240),u,p_is_public,case when p_is_public then p_posting_mode else 'admins' end,
   case when p_is_public then null else now()+interval '7 days' end,md5(gen_random_uuid()::text))
 returning id into cid;
 insert into public.community_participants(conversation_id,user_id,role) values(cid,u,'owner');
 return cid;
end;
$$;
grant execute on function public.community_create_group(text,text,boolean,text) to authenticated;

create or replace function public.community_renew_private_group(p_conversation_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); c public.community_conversations%rowtype; w private.coin_wallets%rowtype; b bigint; expiry timestamptz;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into c from public.community_conversations where id=p_conversation_id and kind='group' for update;
 if not found or c.is_public then raise exception 'Private group not found'; end if;
 if c.created_by<>u and not exists(select 1 from public.community_participants where conversation_id=p_conversation_id and user_id=u and role in ('owner','admin')) then raise exception 'Only a group administrator can renew access'; end if;
 insert into private.coin_wallets(user_id) values(u) on conflict(user_id) do nothing;
 select * into w from private.coin_wallets where user_id=u for update;
 if w.balance_available<100 then raise exception 'You need 100 coins to renew this group'; end if;
 b:=w.balance_available-100;
 update private.coin_wallets set balance_available=b,total_spent=total_spent+100,updated_at=now() where user_id=u;
 expiry:=greatest(coalesce(c.private_access_until,now()),now())+interval '7 days';
 update public.community_conversations set private_access_until=expiry where id=p_conversation_id;
 insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type,reference_id)
 values(u,'purchase',-100,b,'Private community group renewal (7 days)','community_private_group',p_conversation_id);
 return jsonb_build_object('success',true,'expires_at',expiry,'balance',b);
end;
$$;
grant execute on function public.community_renew_private_group(uuid) to authenticated;

create or replace function public.community_join_group(p_conversation_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); c public.community_conversations%rowtype;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into c from public.community_conversations where id=p_conversation_id and kind='group';
 if not found or not c.is_public then raise exception 'This group is not publicly joinable'; end if;
 insert into public.community_participants(conversation_id,user_id,role) values(p_conversation_id,u,'member') on conflict do nothing;
end;
$$;
grant execute on function public.community_join_group(uuid) to authenticated;

create or replace function public.community_set_member_role(p_conversation_id uuid,p_user_id uuid,p_role text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_role not in ('admin','member') then raise exception 'Invalid role'; end if;
 if not exists(select 1 from public.community_participants where conversation_id=p_conversation_id and user_id=auth.uid() and role in ('owner','admin')) then raise exception 'Admin permission required'; end if;
 if exists(select 1 from public.community_participants where conversation_id=p_conversation_id and user_id=p_user_id and role='owner') then raise exception 'The group owner role cannot be changed'; end if;
 update public.community_participants set role=p_role where conversation_id=p_conversation_id and user_id=p_user_id;
end;
$$;
grant execute on function public.community_set_member_role(uuid,uuid,text) to authenticated;

-- A private group is readable only while paid access is active, except for its creator/admin.
-- The existing RLS policies call private.is_community_member(), so the function above
-- applies expiry checks to messages, attachments, participants and call history.


create or replace function public.community_join_group_by_invite(p_invite_code text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); cid uuid;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select id into cid from public.community_conversations
 where kind='group' and invite_code=p_invite_code
   and (is_public=true or private_access_until>now());
 if cid is null then raise exception 'Invite link is invalid or the private group access has expired'; end if;
 insert into public.community_participants(conversation_id,user_id,role)
 values(cid,u,'member') on conflict do nothing;
 return cid;
end;
$$;
grant execute on function public.community_join_group_by_invite(text) to authenticated;

alter table public.community_conversations
 add column if not exists disappearing_seconds integer not null default 0
 check (disappearing_seconds in (0,86400,604800,2592000));


create table if not exists public.community_message_reads (
 message_id uuid not null references public.community_messages(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(message_id,user_id)
);
alter table public.community_message_reads enable row level security;
grant select,insert,update on public.community_message_reads to authenticated;
drop policy if exists "Conversation members view message reads" on public.community_message_reads;
create policy "Conversation members view message reads" on public.community_message_reads
 for select to authenticated using (
  exists(select 1 from public.community_messages m
   where m.id=message_id and private.is_community_member(m.conversation_id))
 );
drop policy if exists "Members mark messages read" on public.community_message_reads;
create policy "Members mark messages read" on public.community_message_reads
 for insert to authenticated with check (
  user_id=(select auth.uid()) and exists(select 1 from public.community_messages m
   where m.id=message_id and private.is_community_member(m.conversation_id))
 );
drop policy if exists "Members update own message reads" on public.community_message_reads;
create policy "Members update own message reads" on public.community_message_reads
 for update to authenticated using (user_id=(select auth.uid()))
 with check (user_id=(select auth.uid()));


alter table public.community_messages
 add column if not exists expires_at timestamptz;

create or replace function private.set_community_message_expiry()
returns trigger language plpgsql security definer set search_path=''
as $$
declare seconds integer;
begin
 select c.disappearing_seconds into seconds
 from public.community_conversations c where c.id=new.conversation_id;
 if coalesce(seconds,0)>0 then new.expires_at:=now()+make_interval(secs=>seconds); end if;
 return new;
end;
$$;
drop trigger if exists community_message_expiry_trigger on public.community_messages;
create trigger community_message_expiry_trigger
 before insert on public.community_messages
 for each row execute function private.set_community_message_expiry();


create or replace function public.community_remove_member(p_conversation_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.community_participants where conversation_id=p_conversation_id and user_id=auth.uid() and role in ('owner','admin')) then raise exception 'Admin permission required'; end if;
 if exists(select 1 from public.community_participants where conversation_id=p_conversation_id and user_id=p_user_id and role='owner') then raise exception 'The group owner cannot be removed'; end if;
 if p_user_id=auth.uid() then raise exception 'Use leave group to remove yourself'; end if;
 delete from public.community_participants where conversation_id=p_conversation_id and user_id=p_user_id;
end;
$$;
grant execute on function public.community_remove_member(uuid,uuid) to authenticated;
