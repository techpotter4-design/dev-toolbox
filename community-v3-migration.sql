-- DevToolbox Community v3 additive migration.
-- Review and run in Supabase SQL Editor. Existing wallet and group billing RPCs remain untouched.
begin;

create table if not exists public.community_premium_badges(
 user_id uuid primary key references auth.users(id) on delete cascade,
 badge_code text not null default 'founding-premium',
 granted_by uuid references auth.users(id),
 granted_at timestamptz not null default now(),
 note text
);
alter table public.community_premium_badges enable row level security;
drop policy if exists "premium badges readable by signed in users" on public.community_premium_badges;
create policy "premium badges readable by signed in users" on public.community_premium_badges for select to authenticated using(true);
-- Only trusted server/admin tooling should grant/revoke badges. No client insert/update/delete policy.

create table if not exists public.community_group_join_requests(
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.community_conversations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 unique(conversation_id,user_id)
);
alter table public.community_group_join_requests enable row level security;
drop policy if exists "join requests own read" on public.community_group_join_requests;
create policy "join requests own read" on public.community_group_join_requests for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.community_participants p where p.conversation_id=community_group_join_requests.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));
drop policy if exists "join requests own insert" on public.community_group_join_requests;
create policy "join requests own insert" on public.community_group_join_requests for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.community_conversations c where c.id=conversation_id and c.kind='group' and c.is_public=false));
create or replace function public.community_review_join_request(p_request_id uuid,p_decision text)
returns void language plpgsql security definer set search_path='' as $$
declare q public.community_group_join_requests%rowtype;
begin
 if auth.uid() is null or p_decision not in ('approved','rejected') then raise exception 'Invalid request'; end if;
 select * into q from public.community_group_join_requests where id=p_request_id for update;
 if not found then raise exception 'Request not found'; end if;
 if not exists(select 1 from public.community_participants p where p.conversation_id=q.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')) then raise exception 'Admin permission required'; end if;
 update public.community_group_join_requests set status=p_decision,reviewed_at=now(),reviewed_by=auth.uid() where id=p_request_id;
 if p_decision='approved' then insert into public.community_participants(conversation_id,user_id,role) values(q.conversation_id,q.user_id,'member') on conflict do nothing; end if;
end $$;
revoke all on function public.community_review_join_request(uuid,text) from public,anon;
grant execute on function public.community_review_join_request(uuid,text) to authenticated;

create table if not exists public.community_group_posts(
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.community_conversations(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 body text not null default '',
 media_path text,
 media_name text,
 created_at timestamptz not null default now()
);
create index if not exists community_group_posts_feed_idx on public.community_group_posts(conversation_id,created_at desc);
alter table public.community_group_posts enable row level security;
drop policy if exists "group members read posts" on public.community_group_posts;
create policy "group members read posts" on public.community_group_posts for select to authenticated using(exists(select 1 from public.community_participants p where p.conversation_id=community_group_posts.conversation_id and p.user_id=auth.uid()));
drop policy if exists "group admins publish posts" on public.community_group_posts;
create policy "group admins publish posts" on public.community_group_posts for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.community_participants p join public.community_conversations c on c.id=p.conversation_id where p.conversation_id=community_group_posts.conversation_id and p.user_id=auth.uid() and (c.posting_mode<>'admins' or p.role in ('owner','admin'))));
drop policy if exists "post author or admin delete" on public.community_group_posts;
create policy "post author or admin delete" on public.community_group_posts for delete to authenticated using(author_id=auth.uid() or exists(select 1 from public.community_participants p where p.conversation_id=community_group_posts.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));

create table if not exists public.community_group_post_reactions(
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.community_group_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 emoji text not null,
 created_at timestamptz not null default now(),
 unique(post_id,user_id,emoji)
);
alter table public.community_group_post_reactions enable row level security;
drop policy if exists "group reactions members read" on public.community_group_post_reactions;
create policy "group reactions members read" on public.community_group_post_reactions for select to authenticated using(exists(select 1 from public.community_group_posts gp join public.community_participants p on p.conversation_id=gp.conversation_id where gp.id=post_id and p.user_id=auth.uid()));
drop policy if exists "group reactions self manage" on public.community_group_post_reactions;
create policy "group reactions self manage" on public.community_group_post_reactions for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and exists(select 1 from public.community_group_posts gp join public.community_participants p on p.conversation_id=gp.conversation_id where gp.id=post_id and p.user_id=auth.uid()));

create table if not exists public.community_scheduled_posts(
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.community_conversations(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 body text not null default '',
 publish_at timestamptz not null,
 published_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.community_scheduled_posts enable row level security;
drop policy if exists "scheduled posts admin access" on public.community_scheduled_posts;
create policy "scheduled posts admin access" on public.community_scheduled_posts for all to authenticated using(exists(select 1 from public.community_participants p where p.conversation_id=community_scheduled_posts.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin'))) with check(created_by=auth.uid() and exists(select 1 from public.community_participants p where p.conversation_id=community_scheduled_posts.conversation_id and p.user_id=auth.uid() and p.role in ('owner','admin')));

create or replace function public.community_transfer_coins(p_recipient_username text,p_amount bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare sender uuid:=auth.uid(); recipient uuid; sender_balance bigint; recipient_balance bigint;
begin
 if sender is null then raise exception 'Sign in required'; end if;
 if p_amount is null or p_amount<1 or p_amount>100000 then raise exception 'Invalid transfer amount'; end if;
 select id into recipient from public.community_profiles where lower(username)=lower(trim(p_recipient_username));
 if recipient is null or recipient=sender then raise exception 'Recipient not found'; end if;
 perform pg_advisory_xact_lock(hashtext(least(sender::text,recipient::text)),hashtext(greatest(sender::text,recipient::text)));
 select balance_available into sender_balance from private.coin_wallets where user_id=sender for update;
 if coalesce(sender_balance,0)<p_amount then raise exception 'Insufficient coin balance'; end if;
 update private.coin_wallets set balance_available=balance_available-p_amount,total_spent=total_spent+p_amount,updated_at=now() where user_id=sender;
 insert into private.coin_wallets(user_id,balance_available,total_received,total_spent) values(recipient,p_amount,p_amount,0)
 on conflict(user_id) do update set balance_available=private.coin_wallets.balance_available+p_amount,total_received=private.coin_wallets.total_received+p_amount,updated_at=now()
 returning balance_available into recipient_balance;
 select balance_available into sender_balance from private.coin_wallets where user_id=sender;
 insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type)
 values(sender,'coin_transfer',-p_amount,sender_balance,'Coins sent to @'||trim(p_recipient_username),'community_coin_transfer');
 insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type)
 values(recipient,'coin_transfer',p_amount,recipient_balance,'Coins received from a Community member','community_coin_transfer');
 return sender_balance;
end $$;
revoke all on function public.community_transfer_coins(text,bigint) from public,anon;
grant execute on function public.community_transfer_coins(text,bigint) to authenticated;

commit;

-- IMPORTANT:
-- 1. Premium badges must be granted only after a trusted payment/order approval check.
--    This migration intentionally does not guess which purchase products qualify.
-- 2. Automatic scheduled publishing requires a secured Supabase Cron/Edge Function.
--    A browser timer is not reliable and must not be used for automatic publication.
-- 3. Private group approval requires the invite/request UI to call community_review_join_request.
