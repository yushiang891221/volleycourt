-- 062 練習模式「挑戰模式」排行榜（使用者 12-19「專項練習改成挑戰模式……做排行榜」）
--   四種一分鐘挑戰：atk＝扣倒寶特瓶、block＝Monster Block、set＝舉進籃框、recv＝接起來
--   攻擊另外記最快球速（km/h）和最高打點（公分）的個人紀錄（使用者 12-19「攻擊也要記錄最高打點跟最快球速」）
--   排行榜分「本週」（台灣時間每週一 00:00 歸零）和「歷史最高」，一樣分 全服／好友／球隊。
-- 防作弊（使用者選「先自己報＋設上限」）：練習在玩家自己的電腦上跑，分數是網頁回報的
--   → 每種有上限（超過一分鐘做得到的球數就不收）、同一人兩次送分至少隔 50 秒（一場挑戰 63 秒）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 004、026。
begin;

create table if not exists public.challenge_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('atk', 'block', 'set', 'recv')),
  week date not null,                         -- 台灣時間那週的週一
  best integer not null default 0,
  plays integer not null default 0,
  best_km integer not null default 0,         -- 攻擊：這週最快球速 km/h
  best_hh integer not null default 0,         -- 攻擊：這週最高打點（公分）
  at timestamptz not null default now(),      -- 這週最佳是什麼時候打的（同分先打到的排前面）
  primary key (user_id, kind, week)
);
create index if not exists challenge_scores_board on public.challenge_scores (kind, week, best desc);
alter table public.challenge_scores add column if not exists best_km integer not null default 0;
alter table public.challenge_scores add column if not exists best_hh integer not null default 0;
alter table public.challenge_scores enable row level security;   -- 沒有 policy：只能透過下面的函式

create table if not exists public.challenge_last (
  user_id uuid primary key references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.challenge_last enable row level security;

-- 送分數：回傳這週最佳、歷史最佳、這週名次
drop function if exists public.challenge_submit(text, integer);
create or replace function public.challenge_submit(p_kind text, p_score integer, p_km integer default 0, p_hh integer default 0)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wk date; cap integer; last_at timestamptz; wbest integer; abest integer; rk bigint; akm integer; ahh integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  cap := case p_kind when 'atk' then 30 when 'block' then 30 when 'set' then 30 when 'recv' then 40 else null end;
  if cap is null then raise exception 'bad kind'; end if;
  if p_score is null or p_score < 0 or p_score > cap then raise exception 'bad score'; end if;
  -- 球速、打點：跟比賽的上限一樣（139 km/h；150～450 公分），不合理就當 0，只有攻擊記
  p_km := case when p_kind = 'atk' and p_km between 1 and 139 then p_km else 0 end;
  p_hh := case when p_kind = 'atk' and p_hh between 150 and 450 then p_hh else 0 end;
  select l.at into last_at from public.challenge_last l where l.user_id = uid;
  if last_at is not null and now() - last_at < interval '50 seconds' then raise exception 'too fast'; end if;
  insert into public.challenge_last (user_id, at) values (uid, now()) on conflict (user_id) do update set at = excluded.at;
  wk := date_trunc('week', now() at time zone 'Asia/Taipei')::date;
  insert into public.challenge_scores as c (user_id, kind, week, best, plays, at, best_km, best_hh) values (uid, p_kind, wk, p_score, 1, now(), p_km, p_hh)
    on conflict (user_id, kind, week) do update set plays = c.plays + 1, best_km = greatest(c.best_km, excluded.best_km), best_hh = greatest(c.best_hh, excluded.best_hh),
      best = greatest(c.best, excluded.best), at = case when excluded.best > c.best then now() else c.at end;
  select c.best into wbest from public.challenge_scores c where c.user_id = uid and c.kind = p_kind and c.week = wk;
  select max(c.best), max(c.best_km), max(c.best_hh) into abest, akm, ahh from public.challenge_scores c where c.user_id = uid and c.kind = p_kind;
  select count(*) + 1 into rk from public.challenge_scores c
    where c.kind = p_kind and c.week = wk and c.best > 0 and (c.best > wbest or (c.best = wbest and c.at < (select x.at from public.challenge_scores x where x.user_id = uid and x.kind = p_kind and x.week = wk)));
  return jsonb_build_object('week_best', wbest, 'all_best', abest, 'all_km', akm, 'all_hh', ahh, 'rank', case when wbest > 0 then rk else null end);
end $$;
revoke all on function public.challenge_submit(text, integer, integer, integer) from public, anon;
grant execute on function public.challenge_submit(text, integer, integer, integer) to authenticated;

-- 排行榜：前 100 名＋自己的名次（跟 051 leaderboard_board 同一個格式）
create or replace function public.challenge_board(p_kind text, p_period text default 'week', p_scope text default 'all')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wk date; rows jsonb; me jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_kind not in ('atk', 'block', 'set', 'recv') or p_period not in ('week', 'all') then raise exception 'bad board'; end if;
  if p_scope not in ('all', 'friends', 'team') then raise exception 'bad scope'; end if;
  wk := date_trunc('week', now() at time zone 'Asia/Taipei')::date;
  with vals as (
    select c.user_id as player, max(c.best) as v, min(c.at) filter (where c.best = (select max(y.best) from public.challenge_scores y where y.user_id = c.user_id and y.kind = p_kind and (p_period = 'all' or y.week = wk))) as at
    from public.challenge_scores c
    where c.kind = p_kind and (p_period = 'all' or c.week = wk)
    group by c.user_id
  ), elig as (
    select v.* from vals v
    where v.v > 0
      and (p_scope = 'all'
        or (p_scope = 'friends' and (v.player = uid or exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.a = uid and f.b = v.player) or (f.b = uid and f.a = v.player)))))
        or (p_scope = 'team' and exists (select 1 from public.team_members m1 join public.team_members m2 on m2.team_id = m1.team_id where m1.user_id = uid and m2.user_id = v.player)))
  ), ranked as (
    select e.*, row_number() over (order by e.v desc, e.at asc, e.player) as rank from elig e
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', x.rank, 'id', x.player, 'name', p.nickname, 'look', p.appearance, 'v', x.v) order by x.rank), '[]'::jsonb),
         (select jsonb_build_object('rank', y.rank, 'v', y.v) from ranked y where y.player = uid)
    into rows, me
    from (select * from ranked order by rank limit 100) x left join public.profiles p on p.id = x.player;
  return jsonb_build_object('rows', rows, 'me', coalesce(me, jsonb_build_object('rank', null, 'v', 0)), 'since', wk);
end $$;
revoke all on function public.challenge_board(text, text, text) from public, anon;
grant execute on function public.challenge_board(text, text, text) to authenticated;

commit;
