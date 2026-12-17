-- Pocket Cosmos — Initial Supabase Schema (Profiles, Mirage Cloister Records & Leaderboards)

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(trim(username)) between 2 and 20),
  username_lower text not null unique check (username_lower = lower(trim(username))),
  avatar_id text not null default 'spire' check (avatar_id in ('spire', 'prism', 'arch', 'compass', 'moon', 'crown')),
  unlocked_index integer not null default 0 check (unlocked_index between 0 and 11),
  total_moves bigint not null default 0 check (total_moves >= 0),
  total_illusions bigint not null default 0 check (total_illusions >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.guard_profile_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('role', true) <> 'service_role' then
    if new.username is distinct from old.username or new.username_lower is distinct from old.username_lower then
      raise exception 'Username cannot be changed directly';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_username on public.profiles;
create trigger trg_guard_profile_username
  before update on public.profiles
  for each row
  execute function public.guard_profile_username();

create table if not exists public.chapter_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id integer not null check (chapter_id between 1 and 12),
  best_time_ms integer not null check (best_time_ms between 500 and 86400000),
  best_moves integer check (best_moves is null or best_moves between 1 and 10000),
  clears integer not null default 1 check (clears >= 1),
  first_cleared_at timestamptz not null default now(),
  last_cleared_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, chapter_id)
);

create index if not exists chapter_records_user_id_idx on public.chapter_records (user_id);
create index if not exists chapter_records_chapter_best_time_idx on public.chapter_records (chapter_id, best_time_ms asc, last_cleared_at asc);

alter table public.profiles enable row level security;
alter table public.chapter_records enable row level security;

create policy "profiles_public_read" on public.profiles for select to anon, authenticated using (true);
create policy "profiles_owner_insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_owner_update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "chapter_records_public_read" on public.chapter_records for select to anon, authenticated using (true);
create policy "chapter_records_owner_insert" on public.chapter_records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "chapter_records_owner_update" on public.chapter_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_name text := trim(coalesce(new.raw_user_meta_data->>'username', ''));
  v_avatar text := coalesce(new.raw_user_meta_data->>'avatar_id', 'spire');
begin
  if char_length(v_raw_name) < 2 or char_length(v_raw_name) > 20 then
    v_raw_name := 'Pilgrim_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  if v_avatar not in ('spire', 'prism', 'arch', 'compass', 'moon', 'crown') then
    v_avatar := 'spire';
  end if;
  insert into public.profiles (id, username, username_lower, avatar_id)
  values (new.id, v_raw_name, lower(v_raw_name), v_avatar)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();
