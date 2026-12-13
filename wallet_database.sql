-- DEV TOOLBOX coin wallet extension
-- Existing private.coin_wallets, private.coin_products, private.coin_purchase_orders,
-- private.coin_pins, private.coin_ledger and wallet RPCs are reused.
-- This migration extends purchase metadata and adds public tool catalogue + private unlocks.

alter table private.coin_purchase_orders
  add column if not exists payment_method text,
  add column if not exists paid_from_number text,
  add column if not exists pin_delivery text;

do $$ begin
  alter table private.coin_purchase_orders add constraint coin_purchase_orders_payment_method_check
  check (payment_method is null or payment_method in ('airtel','mpesa','binance'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table private.coin_purchase_orders add constraint coin_purchase_orders_pin_delivery_check
  check (pin_delivery is null or pin_delivery in ('sms','email'));
exception when duplicate_object then null; end $$;

create table if not exists public.tools (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  coin_price bigint not null check (coin_price > 0),
  duration_days integer not null default 7 check (duration_days > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tools enable row level security;
drop policy if exists "Authenticated users can view active tools" on public.tools;
create policy "Authenticated users can view active tools" on public.tools
for select to authenticated using (is_active = true);
grant select on public.tools to authenticated;

create table if not exists private.tool_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_id uuid not null references public.tools(id) on delete restrict,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  coins_paid bigint not null check (coins_paid > 0),
  created_at timestamptz not null default now(),
  unique(user_id,tool_id)
);
alter table private.tool_unlocks enable row level security;
revoke all on private.tool_unlocks from anon, authenticated;

-- Secure purchase submission RPC: users cannot choose coin quantity or price.
create or replace function public.wallet_create_coin_purchase_order_v4(
  p_product_id uuid,p_payment_method text,p_payment_reference text,
  p_proof_path text,p_paid_from_number text,p_pin_delivery text
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_product record; v_order_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_payment_method not in ('airtel','mpesa','binance') then raise exception 'Unsupported payment method'; end if;
  if p_pin_delivery not in ('sms','email') then raise exception 'Choose SMS or email PIN delivery'; end if;
  if length(trim(coalesce(p_payment_reference,''))) < 3 then raise exception 'Enter a valid transaction reference'; end if;
  if length(trim(coalesce(p_proof_path,''))) < 3 then raise exception 'Payment proof is required'; end if;
  select * into v_product from private.coin_products where id=p_product_id and is_active=true;
  if not found then raise exception 'Coin pack is unavailable'; end if;
  insert into private.coin_purchase_orders
    (user_id,product_id,product_name,coins_amount,price_amount,currency,payment_reference,proof_path,status,payment_method,paid_from_number,pin_delivery)
  values (v_user,v_product.id,v_product.name,v_product.coins_amount,v_product.price_amount,v_product.currency,
    trim(p_payment_reference),trim(p_proof_path),'pending',p_payment_method,
    nullif(trim(coalesce(p_paid_from_number,'')),''),p_pin_delivery)
  returning id into v_order_id;
  return jsonb_build_object('success',true,'order_id',v_order_id,'status','pending');
end $$;
revoke all on function public.wallet_create_coin_purchase_order_v4(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.wallet_create_coin_purchase_order_v4(uuid,text,text,text,text,text) to authenticated;

create or replace function public.wallet_list_my_active_unlocks()
returns table(tool_id uuid,tool_name text,coin_price bigint,starts_at timestamptz,expires_at timestamptz,days_left integer)
language sql stable security definer set search_path = ''
as $$
  select u.tool_id,t.name,u.coins_paid,u.starts_at,u.expires_at,
    greatest(0,ceil(extract(epoch from (u.expires_at-now()))/86400.0)::integer)
  from private.tool_unlocks u join public.tools t on t.id=u.tool_id
  where u.user_id=auth.uid() and u.expires_at>now() order by u.expires_at asc;
$$;
revoke all on function public.wallet_list_my_active_unlocks() from public,anon;
grant execute on function public.wallet_list_my_active_unlocks() to authenticated;

create or replace function public.wallet_unlock_tool(p_tool_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_tool record; v_wallet private.coin_wallets%rowtype;
  v_now timestamptz:=now(); v_expiry timestamptz; v_balance bigint;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select id,name,coin_price,duration_days into v_tool from public.tools where id=p_tool_id and is_active=true;
  if not found then raise exception 'Tool is unavailable'; end if;
  insert into private.coin_wallets(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_wallet from private.coin_wallets where user_id=v_user for update;
  select expires_at into v_expiry from private.tool_unlocks where user_id=v_user and tool_id=p_tool_id for update;
  if v_expiry is not null and v_expiry>v_now then
    return jsonb_build_object('success',true,'already_unlocked',true,'expires_at',v_expiry,'balance',v_wallet.balance_available);
  end if;
  if v_wallet.balance_available<v_tool.coin_price then
    return jsonb_build_object('success',false,'insufficient_coins',true,'required',v_tool.coin_price,'balance',v_wallet.balance_available);
  end if;
  v_balance:=v_wallet.balance_available-v_tool.coin_price;
  update private.coin_wallets set balance_available=v_balance,total_spent=total_spent+v_tool.coin_price,updated_at=v_now where user_id=v_user;
  v_expiry:=v_now+make_interval(days=>v_tool.duration_days);
  insert into private.tool_unlocks(user_id,tool_id,starts_at,expires_at,coins_paid)
  values(v_user,p_tool_id,v_now,v_expiry,v_tool.coin_price)
  on conflict(user_id,tool_id) do update set starts_at=excluded.starts_at,expires_at=excluded.expires_at,coins_paid=excluded.coins_paid;
  insert into private.coin_ledger(user_id,transaction_type,amount,balance_after,description,reference_type,reference_id)
  values(v_user,'unlock',-v_tool.coin_price,v_balance,'Unlocked '||v_tool.name,'tool',p_tool_id);
  return jsonb_build_object('success',true,'already_unlocked',false,'tool',v_tool.name,'expires_at',v_expiry,'balance',v_balance);
end $$;
revoke all on function public.wallet_unlock_tool(uuid) from public,anon;
grant execute on function public.wallet_unlock_tool(uuid) to authenticated;

insert into private.coin_products(name,description,coins_amount,price_amount,currency,is_active,sort_order)
select x.name,x.description,x.coins,x.price,'USD',true,x.sort_order
from (values
 ('Starter 300','300 coins for unlocking developer tools.',300::bigint,3::numeric,1),
 ('Builder 500','500 coins for extended tool access.',500::bigint,5::numeric,2),
 ('Pro 900','900 coins for a larger tool balance.',900::bigint,9::numeric,3)
) as x(name,description,coins,price,sort_order)
where not exists(select 1 from private.coin_products p where p.coins_amount=x.coins and p.price_amount=x.price and p.currency='USD');


-- Follow-up hardening: save the destination contact and constrain proof paths to the user's folder.
alter table private.coin_purchase_orders add column if not exists delivery_contact text;
drop function if exists public.wallet_create_coin_purchase_order_v4(uuid,text,text,text,text,text);
create or replace function public.wallet_create_coin_purchase_order_v4(
  p_product_id uuid,p_payment_method text,p_payment_reference text,p_proof_path text,
  p_paid_from_number text,p_pin_delivery text,p_delivery_contact text
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_product record; v_order_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_payment_method not in ('airtel','mpesa','binance') then raise exception 'Unsupported payment method'; end if;
  if p_pin_delivery not in ('sms','email') then raise exception 'Choose SMS or email PIN delivery'; end if;
  if length(trim(coalesce(p_payment_reference,'')))<3 then raise exception 'Enter a valid transaction reference'; end if;
  if length(trim(coalesce(p_proof_path,'')))<3 or split_part(p_proof_path,'/',1)<>v_user::text then
    raise exception 'Payment proof must be uploaded to your own account folder';
  end if;
  if length(trim(coalesce(p_delivery_contact,'')))<4 then raise exception 'Enter a valid PIN delivery contact'; end if;
  select * into v_product from private.coin_products where id=p_product_id and is_active=true;
  if not found then raise exception 'Coin pack is unavailable'; end if;
  insert into private.coin_purchase_orders
    (user_id,product_id,product_name,coins_amount,price_amount,currency,payment_reference,proof_path,status,
     payment_method,paid_from_number,pin_delivery,delivery_contact)
  values (v_user,v_product.id,v_product.name,v_product.coins_amount,v_product.price_amount,v_product.currency,
     trim(p_payment_reference),trim(p_proof_path),'pending',p_payment_method,
     nullif(trim(coalesce(p_paid_from_number,'')),''),p_pin_delivery,trim(p_delivery_contact))
  returning id into v_order_id;
  return jsonb_build_object('success',true,'order_id',v_order_id,'status','pending');
end $$;
revoke all on function public.wallet_create_coin_purchase_order_v4(uuid,text,text,text,text,text,text) from public,anon;
grant execute on function public.wallet_create_coin_purchase_order_v4(uuid,text,text,text,text,text,text) to authenticated;
