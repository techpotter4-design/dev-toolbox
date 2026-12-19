-- DevToolbox Community messaging add-on
-- Safe, additive migration: preserves wallet, group billing, messages and conversations.

create table if not exists public.community_chat_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.community_conversations(id) on delete cascade,
  theme_key text not null default 'forest' check (theme_key in ('forest','midnight','berry','snow')),
  wallpaper_path text,
  updated_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);

create table if not exists public.community_saved_stickers (
  user_id uuid not null references auth.users(id) on delete cascade,
  sticker_id uuid not null references public.community_stickers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, sticker_id)
);

alter table public.community_chat_preferences enable row level security;
alter table public.community_saved_stickers enable row level security;
alter table public.community_stickers enable row level security;

drop policy if exists "Users manage their own chat preferences" on public.community_chat_preferences;
create policy "Users manage their own chat preferences"
on public.community_chat_preferences for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their saved stickers" on public.community_saved_stickers;
create policy "Users manage their saved stickers"
on public.community_saved_stickers for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Authenticated members can read community stickers" on public.community_stickers;
create policy "Authenticated members can read community stickers"
on public.community_stickers for select to authenticated
using (true);

drop policy if exists "Members create their own community stickers" on public.community_stickers;
create policy "Members create their own community stickers"
on public.community_stickers for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Members delete their own community stickers" on public.community_stickers;
create policy "Members delete their own community stickers"
on public.community_stickers for delete to authenticated
using ((select auth.uid()) = user_id);

grant select, insert, delete on public.community_stickers to authenticated;
grant select, insert, update, delete on public.community_chat_preferences to authenticated;
grant select, insert, delete on public.community_saved_stickers to authenticated;

-- Sticker files use community-media/stickers/<auth-user-id>/<filename>.
-- Existing conversation attachment policies are not changed.
drop policy if exists "Community members read saved sticker files" on storage.objects;
create policy "Community members read saved sticker files"
on storage.objects for select to authenticated
using (
  bucket_id = 'community-media'
  and (storage.foldername(name))[1] = 'stickers'
  and exists (
    select 1 from public.community_stickers s
    where s.storage_path = name
  )
);

drop policy if exists "Members upload their own sticker files" on storage.objects;
create policy "Members upload their own sticker files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'community-media'
  and (storage.foldername(name))[1] = 'stickers'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

drop policy if exists "Members delete their own sticker files" on storage.objects;
create policy "Members delete their own sticker files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'community-media'
  and (storage.foldername(name))[1] = 'stickers'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
