-- 2026-12-10 使用者：新手一開始 1000 分會遇到太強的對手 → 沒打過積分賽的人從 500 分開始（電腦強度照分數，會比較弱）。
--   前 10 場畫面上叫「開啟天梯模式」（原本叫定級）。已經有分數的人不動。
-- 要先執行過 026、027、037。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
-- 台北伺服器跟網頁也有同樣的預設（server/shared/*、js/ranks.js），這裡負責資料庫那一邊。
begin;

alter table public.ranked_ratings alter column rating set default 500;
alter table public.ranked_ratings alter column peak set default 500;

-- 查分數（沒打過的人回 500、0 場）：欄位跟 037 一樣
create or replace function public.ranked_ratings_of(p_players uuid[], p_mode text)
returns table (player uuid, rating integer, games integer, wins integer, losses integer, shields integer, shield_floor integer)
language sql stable security definer set search_path = '' as $$
  select u.id, coalesce(r.rating, 500), coalesce(r.games, 0), coalesce(r.wins, 0), coalesce(r.losses, 0), coalesce(r.shields, 0), coalesce(r.shield_floor, 0)
  from unnest(p_players[1:12]) as u(id)
  left join public.ranked_ratings r on r.player = u.id and r.mode = p_mode
$$;
revoke all on function public.ranked_ratings_of(uuid[], text) from public, anon;
grant execute on function public.ranked_ratings_of(uuid[], text) to authenticated, service_role;

-- 自己兩個模式的分數（大廳角色頭上顯示）
create or replace function public.ranked_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(m.mode, jsonb_build_object('rating', coalesce(r.rating, 500), 'games', coalesce(r.games, 0), 'wins', coalesce(r.wins, 0), 'losses', coalesce(r.losses, 0), 'peak', coalesce(r.peak, 500)))
  from (values ('2v2'), ('6v6')) as m(mode)
  left join public.ranked_ratings r on r.player = auth.uid() and r.mode = m.mode
  where auth.uid() is not null
$$;

-- 伺服器回報一場：第一次打的人從 500 開始加減（其餘跟 037 一樣）
create or replace function public.ranked_report(p_match text, p_mode text, p_changes jsonb, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c jsonb; pid uuid; d integer; w boolean; s integer; f integer; out jsonb := '{}'::jsonb; nr integer;
begin
  if p_mode not in ('2v2', '6v6') then raise exception 'bad mode'; end if;
  if p_match is null or length(p_match) < 8 or length(p_match) > 80 then raise exception 'bad match'; end if;
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) < 1 or jsonb_array_length(p_changes) > 12 then raise exception 'bad changes'; end if;
  insert into public.ranked_matches(id, mode, data) values (p_match, p_mode, coalesce(p_data, '{}'::jsonb) || jsonb_build_object('changes', p_changes))
    on conflict (id) do nothing;
  if not found then return jsonb_build_object('dup', true); end if;
  for c in select * from jsonb_array_elements(p_changes) loop
    pid := (c->>'player')::uuid; d := greatest(-100, least(100, coalesce((c->>'delta')::integer, 0))); w := coalesce((c->>'won')::boolean, false);
    s := case when c ? 'shields' then greatest(0, least(2, (c->>'shields')::integer)) end;
    f := case when c ? 'floor' then greatest(0, least(10000, (c->>'floor')::integer)) end;
    insert into public.ranked_ratings as r (player, mode, rating, games, wins, losses, peak, last_played, shields, shield_floor)
      values (pid, p_mode, greatest(0, 500 + d), 1, case when w then 1 else 0 end, case when w then 0 else 1 end, greatest(500, 500 + d), now(), coalesce(s, 0), coalesce(f, 0))
      on conflict (player, mode) do update set
        rating = greatest(0, r.rating + d), games = r.games + 1,
        wins = r.wins + case when w then 1 else 0 end, losses = r.losses + case when w then 0 else 1 end,
        peak = greatest(r.peak, r.rating + d), last_played = now(),
        shields = coalesce(s, r.shields), shield_floor = coalesce(f, r.shield_floor)
      returning rating into nr;
    out := out || jsonb_build_object(pid::text, nr);
  end loop;
  return jsonb_build_object('ratings', out);
end $$;
revoke all on function public.ranked_report(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.ranked_report(text, text, jsonb, jsonb) to service_role;

-- 排行榜：自己還沒打過時顯示 500（其餘跟 027 一樣）
create or replace function public.ranked_leaderboard(p_mode text, p_scope text default 'all')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); rows jsonb; me jsonb; my public.ranked_ratings;
begin
  if p_mode not in ('2v2', '6v6') then raise exception 'bad mode'; end if;
  if p_scope not in ('all', 'friends', 'team') then raise exception 'bad scope'; end if;
  with elig as (
    select r.player, r.rating, r.games from public.ranked_ratings r
    where r.mode = p_mode and r.games >= 10 and r.last_played > now() - interval '14 days'
      and (p_scope = 'all'
        or (p_scope = 'friends' and (r.player = uid or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.a = uid and f.b = r.player) or (f.b = uid and f.a = r.player)))))
        or (p_scope = 'team' and exists (select 1 from public.team_members m1 join public.team_members m2 on m2.team_id = m1.team_id where m1.user_id = uid and m2.user_id = r.player)))
  ), ranked as (
    select e.*, row_number() over (order by e.rating desc, e.games desc, e.player) as rank from elig e
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', x.rank, 'id', x.player, 'name', p.nickname, 'look', p.appearance, 'rating', x.rating) order by x.rank), '[]'::jsonb),
         (select jsonb_build_object('rank', y.rank) from ranked y where y.player = uid)
    into rows, me
    from (select * from ranked order by rank limit 100) x left join public.profiles p on p.id = x.player;
  select * into my from public.ranked_ratings where player = uid and mode = p_mode;
  me := coalesce(me, jsonb_build_object('rank', null)) || jsonb_build_object('rating', coalesce(my.rating, 500), 'games', coalesce(my.games, 0), 'need', greatest(0, 10 - coalesce(my.games, 0)));
  return jsonb_build_object('rows', rows, 'me', me);
end $$;
revoke all on function public.ranked_leaderboard(text, text) from public, anon;
grant execute on function public.ranked_leaderboard(text, text) to authenticated;

commit;
