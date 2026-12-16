-- DEV TOOLBOX password recovery migration (applied to project xrkqcvhjbpwlimchkodo).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;
create table if not exists private.password_recovery_challenges (
 id uuid primary key default gen_random_uuid(),
 user_id uuid null references auth.users(id) on delete cascade,
 phone_e164 text not null, code_hash text not null, recovery_token_hash text,
 ip_hash text, attempts integer not null default 0, email_attempts integer not null default 0,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 verified_at timestamptz, consumed_at timestamptz
);
alter table private.password_recovery_challenges enable row level security;
revoke all on private.password_recovery_challenges from public, anon, authenticated;
grant select,insert,update,delete on private.password_recovery_challenges to service_role;
create or replace function public.lookup_recovery_profile(p_phone text)
returns uuid language sql security definer set search_path = '' as $$
 select p.id from public.profiles p where p.whatsapp is not null
 and regexp_replace(p.whatsapp,'[^0-9+]','','g')=p_phone limit 1;
$$;
revoke all on function public.lookup_recovery_profile(text) from public, anon, authenticated;
grant execute on function public.lookup_recovery_profile(text) to service_role;
create table if not exists public.password_recovery_challenges (
 id uuid primary key default gen_random_uuid(),
 user_id uuid null references auth.users(id) on delete cascade,
 phone_e164 text not null, code_hash text not null, recovery_token_hash text,
 ip_hash text, attempts integer not null default 0, email_attempts integer not null default 0,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 verified_at timestamptz, consumed_at timestamptz
);
alter table public.password_recovery_challenges enable row level security;
revoke all on public.password_recovery_challenges from public, anon, authenticated;
grant select,insert,update,delete on public.password_recovery_challenges to service_role;
create index if not exists password_recovery_phone_created_idx on public.password_recovery_challenges(phone_e164,created_at desc);
create index if not exists password_recovery_ip_created_idx on public.password_recovery_challenges(ip_hash,created_at desc);
