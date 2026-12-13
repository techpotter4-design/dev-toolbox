-- DEV TOOLBOX / Bug Hunt database setup
-- Live Supabase project has already been configured.
-- Existing wallet_unlock_tool(p_tool_id uuid) charges the full 100-coin pass once
-- and grants 7 days. Do not implement coin deductions in browser JavaScript.

insert into public.tools (name, description, coin_price, duration_days, is_active, sort_order)
values ('Bug Hunt','Local-first code diagnostics for common bugs, risky patterns, syntax mistakes and secure coding review. Includes private saved scan reports.',100,7,true,2)
on conflict (name) do update set description=excluded.description,coin_price=excluded.coin_price,duration_days=excluded.duration_days,is_active=excluded.is_active,sort_order=excluded.sort_order,updated_at=now();

create table if not exists public.bug_hunt_scans (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 file_name text not null default 'untitled',
 language text not null,
 line_count integer not null default 0 check (line_count >= 0 and line_count <= 20000),
 findings jsonb not null default '[]'::jsonb,
 summary jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 constraint bug_hunt_scans_file_name_length check (char_length(file_name) <= 180),
 constraint bug_hunt_scans_language_length check (char_length(language) <= 32),
 constraint bug_hunt_scans_findings_array check (jsonb_typeof(findings) = 'array')
);
create index if not exists bug_hunt_scans_user_created_idx on public.bug_hunt_scans(user_id,created_at desc);
alter table public.bug_hunt_scans enable row level security;
revoke all on public.bug_hunt_scans from anon;
grant select,delete on public.bug_hunt_scans to authenticated;
drop policy if exists "Users read own Bug Hunt scans" on public.bug_hunt_scans;
create policy "Users read own Bug Hunt scans" on public.bug_hunt_scans for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists "Users create own Bug Hunt scans" on public.bug_hunt_scans;

create or replace function public.bug_hunt_save_scan(
 p_file_name text,p_language text,p_line_count integer,p_findings jsonb,p_summary jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid:=auth.uid(); v_scan_id uuid; v_tool_id uuid:='566f4f03-7403-4cb3-a24c-d5ac17f9801f';
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from private.tool_unlocks where user_id=v_user and tool_id=v_tool_id and expires_at>now()) then raise exception 'An active seven-day Bug Hunt pass is required to save reports'; end if;
 if p_file_name is null or char_length(p_file_name)>180 then raise exception 'Invalid file label'; end if;
 if p_language not in ('javascript','typescript','python','html','css','sql','json') then raise exception 'Unsupported language'; end if;
 if p_line_count<0 or p_line_count>20000 then raise exception 'Invalid line count'; end if;
 if jsonb_typeof(p_findings)<>'array' or jsonb_array_length(p_findings)>1000 then raise exception 'Invalid findings payload'; end if;
 if octet_length(p_findings::text)>200000 or jsonb_typeof(p_summary)<>'object' then raise exception 'Report payload is too large or malformed'; end if;
 insert into public.bug_hunt_scans(user_id,file_name,language,line_count,findings,summary) values(v_user,left(trim(p_file_name),180),p_language,p_line_count,p_findings,p_summary) returning id into v_scan_id;
 return v_scan_id;
end; $$;
revoke all on function public.bug_hunt_save_scan(text,text,integer,jsonb,jsonb) from public;
revoke all on function public.bug_hunt_save_scan(text,text,integer,jsonb,jsonb) from anon;
grant execute on function public.bug_hunt_save_scan(text,text,integer,jsonb,jsonb) to authenticated;
drop policy if exists "Users delete own Bug Hunt scans" on public.bug_hunt_scans;
create policy "Users delete own Bug Hunt scans" on public.bug_hunt_scans for delete to authenticated using ((select auth.uid())=user_id);
