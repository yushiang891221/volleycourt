-- 051 排行榜改版（使用者 12-16「排行榜照草案做」）：天梯以外多兩個分頁
--   本週紀錄：最快扣球（km/h）、最高打點（公分）、最多 ACE；台灣時間每週一 00:00 歸零
--   生涯：總勝場、最長連勝、等級
-- 每個分頁一樣分 全服／好友／球隊；回傳前 100 名＋自己的名次（沒上榜也看得到自己第幾）。
-- 防作弊：本週紀錄只從 match_records 算——035 起只有伺服器（service_role）能寫這張表，網頁自己回報的數字進不來。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 004、026、035。
begin;

-- 最長連勝：以前只記「現在連勝幾場」，多一欄記最高紀錄；每次更新進度時自動保留最大值
alter table public.player_progress add column if not exists best_streak integer not null default 0;
update public.player_progress set best_streak = streak where best_streak < streak;
create or replace function public.progress_best_streak() returns trigger language plpgsql set search_path = '' as $$
begin
  new.best_streak := greatest(coalesce(old.best_streak, 0), coalesce(new.best_streak, 0), coalesce(new.streak, 0));
  return new;
end $$;
drop trigger if exists progress_best_streak on public.player_progress;
create trigger progress_best_streak before update on public.player_progress for each row execute function public.progress_best_streak();

-- 本週紀錄要照時間找這週的比賽
create index if not exists match_records_created_at on public.match_records (created_at);

create or replace function public.leaderboard_board(p_tab text, p_kind text, p_scope text default 'all')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wk timestamptz; rows jsonb; me jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not ((p_tab = 'week' and p_kind in ('km', 'hh', 'ace')) or (p_tab = 'career' and p_kind in ('wins', 'streak', 'level'))) then raise exception 'bad board'; end if;
  if p_scope not in ('all', 'friends', 'team') then raise exception 'bad scope'; end if;
  wk := date_trunc('week', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei';   -- 這週一 00:00（台灣時間）
  with vals as (
    select m.user_id as player,
      case p_kind
        when 'km' then max(least(greatest(coalesce((m.payload #>> '{perf,km}')::numeric, 0), 0), 200))
        when 'hh' then max(case when (m.payload #>> '{perf,hh}')::numeric between 150 and 450 then (m.payload #>> '{perf,hh}')::numeric else 0 end)
        else sum(least(greatest(coalesce((m.payload #>> '{perf,a}')::numeric, 0), 0), 80)) end as v
    from public.match_records m
    where p_tab = 'week' and m.created_at >= wk
    group by m.user_id
    union all
    select g.user_id,
      case p_kind
        when 'wins' then (select coalesce(sum(case when e.value ~ '^\d+$' then e.value::numeric else 0 end), 0) from jsonb_each_text(coalesce(g.stats -> 'w', '{}'::jsonb)) e)
        when 'streak' then greatest(g.best_streak, g.streak)::numeric
        else (g.exp / 500 + 1)::numeric end
    from public.player_progress g
    where p_tab = 'career'
  ), elig as (
    select v.player, v.v, case when p_kind = 'level' then g.exp else 0 end as tie
    from vals v left join public.player_progress g on p_kind = 'level' and g.user_id = v.player
    where v.v > 0
      and (p_scope = 'all'
        or (p_scope = 'friends' and (v.player = uid or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.a = uid and f.b = v.player) or (f.b = uid and f.a = v.player)))))
        or (p_scope = 'team' and exists (select 1 from public.team_members m1 join public.team_members m2 on m2.team_id = m1.team_id where m1.user_id = uid and m2.user_id = v.player)))
  ), ranked as (
    select e.*, row_number() over (order by e.v desc, e.tie desc, e.player) as rank from elig e
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', x.rank, 'id', x.player, 'name', p.nickname, 'look', p.appearance, 'v', x.v) order by x.rank), '[]'::jsonb),
         (select jsonb_build_object('rank', y.rank, 'v', y.v) from ranked y where y.player = uid)
    into rows, me
    from (select * from ranked order by rank limit 100) x left join public.profiles p on p.id = x.player;
  return jsonb_build_object('rows', rows, 'me', coalesce(me, jsonb_build_object('rank', null, 'v', 0)), 'since', wk);
end $$;
revoke all on function public.leaderboard_board(text, text, text) from public, anon;
grant execute on function public.leaderboard_board(text, text, text) to authenticated;

commit;
