-- DevToolsBox Cheat Sheets
-- Safe to re-run. Each user can access only their own rows.
create table if not exists public.cheat_sheets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  category text not null default 'General' check (char_length(category) between 1 and 60),
  language text not null default 'General' check (char_length(language) between 1 and 60),
  content text not null check (char_length(content) between 1 and 30000),
  tags text[] not null default '{}',
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cheat_sheets_user_updated_idx on public.cheat_sheets(user_id, updated_at desc);
create index if not exists cheat_sheets_user_category_idx on public.cheat_sheets(user_id, category);
alter table public.cheat_sheets enable row level security;
drop policy if exists "Users read own cheat sheets" on public.cheat_sheets;
create policy "Users read own cheat sheets" on public.cheat_sheets for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users create own cheat sheets" on public.cheat_sheets;
create policy "Users create own cheat sheets" on public.cheat_sheets for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users update own cheat sheets" on public.cheat_sheets;
create policy "Users update own cheat sheets" on public.cheat_sheets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own cheat sheets" on public.cheat_sheets;
create policy "Users delete own cheat sheets" on public.cheat_sheets for delete to authenticated using ((select auth.uid()) = user_id);
create or replace function public.set_cheat_sheets_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists cheat_sheets_set_updated_at on public.cheat_sheets;
create trigger cheat_sheets_set_updated_at before update on public.cheat_sheets for each row execute function public.set_cheat_sheets_updated_at();
grant select, insert, update, delete on public.cheat_sheets to authenticated;


-- Paid access gate: 100 coins grants 7 days through the existing wallet system.
insert into public.tools (id,name,description,coin_price,duration_days,is_active,sort_order)
values ('a46c1b4d-7f32-4e95-9d4b-6e82a1c5f903','Cheat Sheets','Private developer reference library',100,7,true,80)
on conflict (id) do update set name=excluded.name,description=excluded.description,coin_price=100,duration_days=7,is_active=true;

create or replace function public.cheat_sheets_access_active()
returns boolean language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null and exists (
  select 1 from private.tool_unlocks u
  where u.user_id=auth.uid() and u.tool_id='a46c1b4d-7f32-4e95-9d4b-6e82a1c5f903'::uuid and u.expires_at>now()
); $$;
revoke all on function public.cheat_sheets_access_active() from public,anon;
grant execute on function public.cheat_sheets_access_active() to authenticated;

drop policy if exists "Users read own cheat sheets" on public.cheat_sheets;
drop policy if exists "Users create own cheat sheets" on public.cheat_sheets;
drop policy if exists "Users update own cheat sheets" on public.cheat_sheets;
drop policy if exists "Users delete own cheat sheets" on public.cheat_sheets;
create policy "Active unlock reads own cheat sheets" on public.cheat_sheets for select to authenticated
using ((select auth.uid())=user_id and (select public.cheat_sheets_access_active()));
create policy "Active unlock creates own cheat sheets" on public.cheat_sheets for insert to authenticated
with check ((select auth.uid())=user_id and (select public.cheat_sheets_access_active()));
create policy "Active unlock updates own cheat sheets" on public.cheat_sheets for update to authenticated
using ((select auth.uid())=user_id and (select public.cheat_sheets_access_active()))
with check ((select auth.uid())=user_id and (select public.cheat_sheets_access_active()));
create policy "Active unlock deletes own cheat sheets" on public.cheat_sheets for delete to authenticated
using ((select auth.uid())=user_id and (select public.cheat_sheets_access_active()));
