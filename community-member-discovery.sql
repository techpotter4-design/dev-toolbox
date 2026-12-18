-- DEV TOOLBOX: global member directory synchronization
-- Run once in Supabase SQL Editor AFTER reviewing this migration.
-- This does not expose auth.users or private account fields.

create or replace function public.sync_community_profile_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
  v_display_name text;
begin
  v_username := coalesce(nullif(btrim(new.username), ''), 'member_' || left(replace(new.id::text, '-', ''), 12));
  if v_username !~ '^[A-Za-z0-9_]{3,24}$' then
    v_username := 'member_' || left(replace(new.id::text, '-', ''), 12);
  end if;
  v_display_name := left(coalesce(nullif(btrim(new.display_name), ''), v_username), 60);

  begin
    insert into public.community_profiles
      (id, username, display_name, avatar_path, discoverable, created_at, updated_at)
    values
      (new.id, v_username, v_display_name, new.avatar_path, true, coalesce(new.created_at, now()), now())
    on conflict (id) do update set
      username = excluded.username,
      display_name = excluded.display_name,
      avatar_path = excluded.avatar_path,
      updated_at = now();
  exception when unique_violation then
    -- A legacy Community username may already belong to another profile.
    -- Use a deterministic, valid fallback without blocking account registration.
    v_username := 'member_' || left(replace(new.id::text, '-', ''), 17);
    insert into public.community_profiles
      (id, username, display_name, avatar_path, discoverable, created_at, updated_at)
    values
      (new.id, v_username, v_display_name, new.avatar_path, true, coalesce(new.created_at, now()), now())
    on conflict (id) do update set
      username = excluded.username,
      display_name = excluded.display_name,
      avatar_path = excluded.avatar_path,
      updated_at = now();
  end;

  return new;
end;
$$;

revoke all on function public.sync_community_profile_from_profile() from public, anon, authenticated;

drop trigger if exists profiles_sync_community_profile on public.profiles;
create trigger profiles_sync_community_profile
after insert or update of username, display_name, avatar_path
on public.profiles
for each row execute function public.sync_community_profile_from_profile();

-- Backfill every existing platform profile. Preserve each existing Community bio
-- and discoverable preference; only synchronize canonical identity fields.
do $$
declare
  p record;
  v_username text;
  v_display_name text;
begin
  for p in select id, username, display_name, avatar_path, created_at from public.profiles loop
    v_username := coalesce(nullif(btrim(p.username), ''), 'member_' || left(replace(p.id::text, '-', ''), 12));
    if v_username !~ '^[A-Za-z0-9_]{3,24}$' then
      v_username := 'member_' || left(replace(p.id::text, '-', ''), 12);
    end if;
    v_display_name := left(coalesce(nullif(btrim(p.display_name), ''), v_username), 60);
    begin
      insert into public.community_profiles
        (id, username, display_name, avatar_path, discoverable, created_at, updated_at)
      values
        (p.id, v_username, v_display_name, p.avatar_path, true, coalesce(p.created_at, now()), now())
      on conflict (id) do update set
        username = excluded.username,
        display_name = excluded.display_name,
        avatar_path = excluded.avatar_path,
        updated_at = now();
    exception when unique_violation then
      v_username := 'member_' || left(replace(p.id::text, '-', ''), 17);
      insert into public.community_profiles
        (id, username, display_name, avatar_path, discoverable, created_at, updated_at)
      values
        (p.id, v_username, v_display_name, p.avatar_path, true, coalesce(p.created_at, now()), now())
      on conflict (id) do update set
        username = excluded.username,
        display_name = excluded.display_name,
        avatar_path = excluded.avatar_path,
        updated_at = now();
    end;
  end loop;
end;
$$;

-- RLS remains the privacy boundary. Existing SELECT policy limits results to
-- discoverable profiles (plus the signed-in user's own profile).
grant select on public.community_profiles to authenticated;
