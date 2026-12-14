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
