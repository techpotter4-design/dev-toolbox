-- DEV TOOLBOX wallet foundation. Additive migration: no existing tables are dropped.
-- Reuses private.payment_admins, public.payment_is_admin(uuid), and the private
-- Storage bucket payment-evidence already present in this Supabase project.
create schema if not exists private;

create table if not exists private.coin_products (
 id uuid primary key default gen_random_uuid(), name text not null, description text not null default '',
 coins_amount bigint not null check(coins_amount>0), price_amount numeric(12,2) not null check(price_amount>0),
 currency text not null default 'KES' check(currency ~ '^[A-Z]{3}$'), is_active boolean not null default true,
 sort_order integer not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists private.coin_wallets (
 user_id uuid primary key references auth.users(id) on delete cascade,
 balance_available bigint not null default 0 check(balance_available>=0),
 total_received bigint not null default 0 check(total_received>=0), total_spent bigint not null default 0 check(total_spent>=0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists private.coin_purchase_orders (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete restrict,
 product_id uuid references private.coin_products(id) on delete restrict, product_name text not null,
 coins_amount bigint not null check(coins_amount>0), price_amount numeric(12,2) not null check(price_amount>0),
 currency text not null check(currency ~ '^[A-Z]{3}$'), payment_reference text not null, proof_path text not null,
 status text not null default 'pending' check(status in('pending','more_info_required','approved','rejected')),
 admin_note text, reviewed_by uuid references auth.users(id) on delete set null, reviewed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists coin_purchase_orders_user_created_idx on private.coin_purchase_orders(user_id,created_at desc);
create index if not exists coin_purchase_orders_status_created_idx on private.coin_purchase_orders(status,created_at desc);
create table if not exists private.coin_pins (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references private.coin_purchase_orders(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete restrict, pin_hash text not null unique,
 status text not null default 'issued' check(status in('issued','redeemed','expired')),
 expires_at timestamptz, issued_by uuid references auth.users(id) on delete set null,
 issued_at timestamptz not null default now(), redeemed_at timestamptz
);
create table if not exists private.coin_ledger (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete restrict,
 transaction_type text not null check(transaction_type in('purchase_credit','feature_charge','permanent_unlock','time_pass','admin_adjustment','refund','reward')),
 amount bigint not null check(amount<>0), balance_after bigint not null check(balance_after>=0),
 description text not null, reference_type text, reference_id uuid, created_at timestamptz not null default now()
);
create index if not exists coin_ledger_user_created_idx on private.coin_ledger(user_id,created_at desc);
create table if not exists private.coin_admin_audit (
 id uuid primary key default gen_random_uuid(), admin_user_id uuid not null references auth.users(id) on delete restrict,
 action text not null, target_type text not null, target_id uuid, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

alter table private.coin_products enable row level security;
alter table private.coin_wallets enable row level security;
alter table private.coin_purchase_orders enable row level security;
alter table private.coin_pins enable row level security;
alter table private.coin_ledger enable row level security;
alter table private.coin_admin_audit enable row level security;
revoke all on private.coin_products,private.coin_wallets,private.coin_purchase_orders,private.coin_pins,private.coin_ledger,private.coin_admin_audit from anon,authenticated;

create or replace function public.wallet_get_my_balance() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); w private.coin_wallets%rowtype;
begin if u is null then raise exception 'Authentication required'; end if;
 insert into private.coin_wallets(user_id) values(u) on conflict(user_id) do nothing;
 select * into w from private.coin_wallets where user_id=u;
 return jsonb_build_object('user_id',u,'balance_available',w.balance_available,'total_received',w.total_received,'total_spent',w.total_spent,'updated_at',w.updated_at);
end $$;

create or replace function public.wallet_list_coin_products() returns table(id uuid,name text,description text,coins_amount bigint,price_amount numeric,currency text)
language sql stable security definer set search_path='' as $$
 select p.id,p.name,p.description,p.coins_amount,p.price_amount,p.currency from private.coin_products p where p.is_active order by p.sort_order,p.price_amount $$;

create or replace function public.wallet_create_coin_purchase_order_v3(p_product_id uuid,p_payment_reference text,p_proof_path text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p private.coin_products%rowtype; oid uuid;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if nullif(btrim(p_payment_reference),'') is null or length(p_payment_reference)>120 then raise exception 'Enter a valid payment reference'; end if;
 if p_proof_path is null or left(p_proof_path,length(u::text)+1)<>u::text||'/' then raise exception 'Invalid payment evidence path'; end if;
 select * into p from private.coin_products where id=p_product_id and is_active for share;
 if not found then raise exception 'This coin package is unavailable'; end if;
 insert into private.coin_purchase_orders(user_id,product_id,product_name,coins_amount,price_amount,currency,payment_reference,proof_path)
 values(u,p.id,p.name,p.coins_amount,p.price_amount,p.currency,btrim(p_payment_reference),p_proof_path) returning id into oid;
 return jsonb_build_object('order_id',oid,'status','pending','message','Purchase request submitted for administrator review.');
end $$;

create or replace function public.wallet_list_my_purchase_orders()
returns table(id uuid,product_name text,payment_reference text,status text,admin_note text,created_at timestamptz,pin_status text)
language sql stable security definer set search_path='' as $$
 select o.id,o.product_name,o.payment_reference,o.status,o.admin_note,o.created_at,coalesce(p.status,'not_issued')
 from private.coin_purchase_orders o left join private.coin_pins p on p.order_id=o.id
 where o.user_id=auth.uid() order by o.created_at desc limit 100 $$;

create or replace function public.wallet_list_my_transactions(p_limit integer default 50)
returns table(id uuid,transaction_type text,amount bigint,balance_after bigint,description text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select l.id,l.transaction_type,l.amount,l.balance_after,l.description,l.created_at from private.coin_ledger l
 where l.user_id=auth.uid() order by l.created_at desc limit greatest(1,least(coalesce(p_limit,50),100)) $$;

create or replace function public.wallet_redeem_pin(p_pin text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); ph private.coin_pins%rowtype; o private.coin_purchase_orders%rowtype; w private.coin_wallets%rowtype; newbal bigint; h text;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if nullif(btrim(p_pin),'') is null then raise exception 'Enter your activation PIN'; end if;
 h:=encode(extensions.digest(convert_to(upper(btrim(p_pin)),'UTF8'),'sha256'),'hex');
 select * into ph from private.coin_pins where pin_hash=h and user_id=u for update;
 if not found then raise exception 'PIN is invalid or does not belong to this account'; end if;
 if ph.status<>'issued' then raise exception 'This PIN has already been used or is no longer valid'; end if;
 if ph.expires_at is not null and ph.expires_at<=now() then update private.coin_pins set status='expired' where id=ph.id; raise exception 'This PIN has expired'; end if;
 select * into o from private.coin_purchase_orders where id=ph.order_id and user_id=u for update;
 if not found or o.status<>'approved' then raise exception 'The associated purchase is not approved'; end if;
 insert into private.coin_wallets(user_id) values(u) on conflict(user_id) do nothing;
 select * into w from private.coin_wallets where user_id=u for update; newbal:=w.balance_available+o.coins_amount;
 update private.coin_wallets set balance_available=newbal,total_received=total_received+o.coins_amount,updated_at=now() where user_id=u;
 insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type,reference_id)
 values(u,'purchase_credit',o.coins_amount,newbal,'Coin purchase credited after PIN redemption','purchase_order',o.id);
 update private.coin_pins set status='redeemed',redeemed_at=now() where id=ph.id;
 return jsonb_build_object('success',true,'coins_credited',o.coins_amount,'balance_available',newbal,'message',o.coins_amount||' coins have been added to your wallet.');
end $$;

create or replace function public.wallet_admin_list_coin_orders()
returns table(id uuid,user_id uuid,product_name text,coins_amount bigint,price_amount numeric,currency text,payment_reference text,proof_path text,status text,admin_note text,created_at timestamptz,pin_status text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.payment_is_admin(auth.uid()) then raise exception 'Administrator access required'; end if;
 return query select o.id,o.user_id,o.product_name,o.coins_amount,o.price_amount,o.currency,o.payment_reference,o.proof_path,o.status,o.admin_note,o.created_at,coalesce(p.status,'not_issued')
 from private.coin_purchase_orders o left join private.coin_pins p on p.order_id=o.id order by o.created_at desc;
end $$;

create or replace function public.wallet_admin_review_coin_order(p_order_id uuid,p_decision text,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s text;
begin
 if not public.payment_is_admin(u) then raise exception 'Administrator access required'; end if;
 if p_decision not in('approved','rejected','more_info_required') then raise exception 'Invalid review decision'; end if;
 update private.coin_purchase_orders set status=p_decision,admin_note=nullif(btrim(p_admin_note),''),reviewed_by=u,reviewed_at=now(),updated_at=now()
 where id=p_order_id and status in('pending','more_info_required') returning status into s;
 if not found then raise exception 'Order not found or no longer reviewable'; end if;
 insert into private.coin_admin_audit(admin_user_id,action,target_type,target_id,details) values(u,'review_coin_order','purchase_order',p_order_id,jsonb_build_object('decision',p_decision,'note',p_admin_note));
 return jsonb_build_object('success',true,'status',s);
end $$;

create or replace function public.wallet_admin_issue_pin(p_order_id uuid,p_valid_days integer default 30)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); o private.coin_purchase_orders%rowtype; pintext text; h text; expiry timestamptz;
begin
 if not public.payment_is_admin(u) then raise exception 'Administrator access required'; end if;
 if p_valid_days<1 or p_valid_days>365 then raise exception 'PIN validity must be 1–365 days'; end if;
 select * into o from private.coin_purchase_orders where id=p_order_id for update;
 if not found or o.status<>'approved' then raise exception 'Only an approved order can receive a PIN'; end if;
 if exists(select 1 from private.coin_pins where order_id=p_order_id) then raise exception 'A PIN has already been issued for this order'; end if;
 pintext:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,20)); h:=encode(extensions.digest(convert_to(pintext,'UTF8'),'sha256'),'hex'); expiry:=now()+make_interval(days=>p_valid_days);
 insert into private.coin_pins(order_id,user_id,pin_hash,expires_at,issued_by) values(p_order_id,o.user_id,h,expiry,u);
 insert into private.coin_admin_audit(admin_user_id,action,target_type,target_id,details) values(u,'issue_coin_pin','purchase_order',p_order_id,jsonb_build_object('valid_days',p_valid_days));
 return jsonb_build_object('success',true,'pin',pintext,'expires_at',expiry,'delivery_instruction','Deliver this PIN to the customer through the approved manual channel. It is shown only once.');
end $$;

-- Existing payment-evidence bucket is private. Restrict access to each user's own folder;
-- administrators may read submitted evidence using the existing DB-side admin check.
drop policy if exists "Wallet users upload own payment evidence" on storage.objects;
create policy "Wallet users upload own payment evidence" on storage.objects for insert to authenticated
with check(bucket_id='payment-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Wallet users read own payment evidence" on storage.objects;
create policy "Wallet users read own payment evidence" on storage.objects for select to authenticated
using(bucket_id='payment-evidence' and ((storage.foldername(name))[1]=(select auth.uid())::text or public.payment_is_admin((select auth.uid()))));

revoke all on function public.wallet_get_my_balance() from public,anon;
revoke all on function public.wallet_list_coin_products() from public,anon;
revoke all on function public.wallet_create_coin_purchase_order_v3(uuid,text,text) from public,anon;
revoke all on function public.wallet_list_my_purchase_orders() from public,anon;
revoke all on function public.wallet_list_my_transactions(integer) from public,anon;
revoke all on function public.wallet_redeem_pin(text) from public,anon;
revoke all on function public.wallet_admin_list_coin_orders() from public,anon;
revoke all on function public.wallet_admin_review_coin_order(uuid,text,text) from public,anon;
revoke all on function public.wallet_admin_issue_pin(uuid,integer) from public,anon;
grant execute on function public.wallet_get_my_balance() to authenticated;
grant execute on function public.wallet_list_coin_products() to authenticated;
grant execute on function public.wallet_create_coin_purchase_order_v3(uuid,text,text) to authenticated;
grant execute on function public.wallet_list_my_purchase_orders() to authenticated;
grant execute on function public.wallet_list_my_transactions(integer) to authenticated;
grant execute on function public.wallet_redeem_pin(text) to authenticated;
grant execute on function public.wallet_admin_list_coin_orders() to authenticated;
grant execute on function public.wallet_admin_review_coin_order(uuid,text,text) to authenticated;
grant execute on function public.wallet_admin_issue_pin(uuid,integer) to authenticated;
