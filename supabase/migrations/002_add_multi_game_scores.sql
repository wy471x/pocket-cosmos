-- Pocket Cosmos — Multi-Game High-Score & Speedrun Records (Iron Vanguard & Future Games)

create table if not exists public.game_scores (
  id bigint generated always as identity primary key,
  game_id text not null check (char_length(trim(game_id)) between 2 and 64),
  user_id uuid not null references public.profiles(id) on delete cascade,
  best_score bigint not null default 0 check (best_score >= 0 and best_score <= 999999999),
  best_stage integer not null default 1 check (best_stage between 1 and 99),
  best_clear_time_ms integer check (best_clear_time_ms is null or best_clear_time_ms between 1000 and 86400000),
  clears integer not null default 0 check (clears >= 0),
  runs integer not null default 1 check (runs >= 1),
  last_played_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (game_id, user_id)
);

create index if not exists game_scores_user_id_idx
  on public.game_scores (user_id);

create index if not exists game_scores_game_rank_idx
  on public.game_scores (game_id, best_score desc, best_clear_time_ms asc nulls last, updated_at asc);

alter table public.game_scores enable row level security;

drop policy if exists "game_scores_public_read" on public.game_scores;
create policy "game_scores_public_read"
  on public.game_scores
  for select
  to anon, authenticated
  using (true);

drop policy if exists "game_scores_owner_insert" on public.game_scores;
create policy "game_scores_owner_insert"
  on public.game_scores
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "game_scores_owner_update" on public.game_scores;
create policy "game_scores_owner_update"
  on public.game_scores
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace view public.game_leaderboard
with (security_invoker = true) as
select
  s.game_id,
  row_number() over (
    partition by s.game_id
    order by s.best_score desc, s.best_clear_time_ms asc nulls last, s.last_played_at asc
  )::integer as rank,
  s.user_id,
  p.username,
  p.avatar_id,
  s.best_score,
  s.best_stage,
  s.best_clear_time_ms,
  s.clears,
  s.runs,
  s.last_played_at
from public.game_scores s
join public.profiles p on p.id = s.user_id;

create or replace function public.submit_game_score(
  p_game_id text,
  p_score bigint,
  p_stage integer default 1,
  p_cleared boolean default false,
  p_clear_time_ms integer default null
)
returns public.game_scores
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_game text := lower(trim(p_game_id));
  v_score bigint := greatest(0, least(999999999, coalesce(p_score, 0)));
  v_stage integer := greatest(1, least(99, coalesce(p_stage, 1)));
  v_clear_ms integer := case
    when p_cleared and p_clear_time_ms is not null and p_clear_time_ms >= 1000
      then least(86400000, p_clear_time_ms)
    else null
  end;
  v_result public.game_scores;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if char_length(v_game) < 2 or char_length(v_game) > 64 then
    raise exception 'Invalid game_id';
  end if;

  insert into public.game_scores (
    game_id, user_id, best_score, best_stage, best_clear_time_ms, clears, runs, last_played_at, updated_at
  )
  values (
    v_game, v_uid, v_score, v_stage, v_clear_ms, case when p_cleared then 1 else 0 end, 1, now(), now()
  )
  on conflict (game_id, user_id) do update set
    best_score = greatest(public.game_scores.best_score, excluded.best_score),
    best_stage = greatest(public.game_scores.best_stage, excluded.best_stage),
    best_clear_time_ms = case
      when public.game_scores.best_clear_time_ms is null then excluded.best_clear_time_ms
      when excluded.best_clear_time_ms is null then public.game_scores.best_clear_time_ms
      else least(public.game_scores.best_clear_time_ms, excluded.best_clear_time_ms)
    end,
    clears = public.game_scores.clears + case when p_cleared then 1 else 0 end,
    runs = public.game_scores.runs + 1,
    last_played_at = now(),
    updated_at = now()
  returning * into v_result;

  return v_result;
end;
$$;

grant select on public.game_scores, public.game_leaderboard to anon, authenticated;
grant insert, update on public.game_scores to authenticated;
revoke all on function public.submit_game_score(text, bigint, integer, boolean, integer) from public, anon;
grant execute on function public.submit_game_score(text, bigint, integer, boolean, integer) to authenticated;
