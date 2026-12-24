-- 084（2026-12-24 使用者選「三個都開始」：每日任務和金幣商店）：每日任務
--   每天三個小任務（台灣時間半夜 12 點換新的），全部人同一組；打 2～3 場做得完，至少兩個不用贏。漏一天沒有處罰，也不用連續。
--   進度從伺服器記的比賽（match_records，只有台北伺服器能寫）算，玩家網頁不能自己回報；做完一個就能領一個，同一天不能重複領。
--   my_missions：七天任務（login_week）＋每日任務一次讀回來，不多一次請求。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 041。不會改任何人現有的金幣和進度。
begin;

-- 每人每天一列：領過第幾個（1～3）、一共領了多少
create table if not exists public.daily_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  slots smallint[] not null default '{}',
  coins integer not null default 0 check (coins >= 0),
  primary key (user_id, day)
);
create index if not exists daily_claims_day on public.daily_claims(day);
alter table public.daily_claims enable row level security;
revoke all on public.daily_claims from public, anon, authenticated;

-- 某一天的三個任務：[種類, 次數, 金幣]。要改內容、金幣只改這裡（種類跟 week_metrics 一樣）
create or replace function public.daily_plan(p_day date) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_array('["play",2,10]'::jsonb,
    '[["kill",4,15],["assist",3,15],["ace",2,15],["block",1,15],["perfect",3,15]]'::jsonb -> ((p_day - date '2026-01-01') % 5),
    '[["win",1,15],["fun",1,15],["win",1,15]]'::jsonb -> ((p_day - date '2026-01-01') % 3))
$$;

create or replace function public.daily_state(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select public.team_today() d),
  m as materialized (select public.week_metrics(uid, t.d) v from t),
  c as (select coalesce((select slots from public.daily_claims, t where user_id = uid and day = t.d), '{}') s)
  select jsonb_build_object('day', t.d, 'tasks', (
    select jsonb_agg(jsonb_build_object('k', x->>0, 'need', (x->>1)::int, 'coins', (x->>2)::int,
      'have', least(coalesce((m.v->>(x->>0))::int, 0), (x->>1)::int), 'claimed', i = any(c.s)) order by i)
    from m, c, jsonb_array_elements(public.daily_plan(t.d)) with ordinality e(x, i))) from t
$$;

-- 大廳讀一次就拿到七天任務＋每日任務；p_dry＝true 只讀不寫（測試站）
create or replace function public.my_missions(p_dry boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  w := public.login_week(p_dry);
  return w || jsonb_build_object('daily', public.daily_state(uid));
end; $$;

-- 領今天做完、還沒領的（一次全領）。先鎖住自己那列，同時按兩下、開兩個分頁都只會加一次
create or replace function public.claim_daily() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); st jsonb; add_slots smallint[]; amt integer; total integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  perform 1 from public.player_progress where user_id = uid for update;
  st := public.daily_state(uid);
  select array_agg(i::smallint order by i), coalesce(sum((x->>'coins')::int), 0) into add_slots, amt
    from jsonb_array_elements(st->'tasks') with ordinality e(x, i)
    where not (x->>'claimed')::boolean and (x->>'have')::int >= (x->>'need')::int;
  if add_slots is null then return jsonb_build_object('coins', 0, 'daily', st); end if;
  insert into public.daily_claims as d (user_id, day, slots, coins) values (uid, (st->>'day')::date, add_slots, amt)
    on conflict (user_id, day) do update set slots = d.slots || excluded.slots, coins = d.coins + excluded.coins;
  update public.player_progress set coins = coins + amt, updated_at = now() where user_id = uid returning coins into total;
  return jsonb_build_object('coins', amt, 'total', total, 'daily', public.daily_state(uid));
end; $$;

-- 監控頁：每天幾人領了任務、幾人三個都領完、一共發出多少金幣（只有合計；測試員不算；只有我們的伺服器金鑰能叫）
create or replace function public.ops_daily_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('d', day, 'any', a, 'all', f, 'coins', c) order by day), '[]'::jsonb) from (
    select day, count(*) a, count(*) filter (where cardinality(slots) >= 3) f, sum(coins) c from public.daily_claims
    where day > public.team_today() - 60 and not exists (select 1 from public.cup_testers t where t.user_id = daily_claims.user_id) group by day) z
$$;

revoke all on function public.daily_plan(date) from public, anon, authenticated;
revoke all on function public.daily_state(uuid) from public, anon, authenticated;
revoke all on function public.my_missions(boolean) from public, anon;
grant execute on function public.my_missions(boolean) to authenticated;
revoke all on function public.claim_daily() from public, anon;
grant execute on function public.claim_daily() to authenticated;
revoke all on function public.ops_daily_stats() from public, anon, authenticated;
grant execute on function public.ops_daily_stats() to service_role;
commit;

-- 執行完下面會列出大家手上的金幣（只有合計，沒有名字），訂商店價格要用
select count(*) as "有打過的人", percentile_disc(0.25) within group (order by coins) as "四分之一的人不到", percentile_disc(0.5) within group (order by coins) as "一半的人不到",
       percentile_disc(0.75) within group (order by coins) as "四分之三的人不到", percentile_disc(0.95) within group (order by coins) as "九成五的人不到", max(coins) as "最多",
       count(*) filter (where coins >= 300) as "三百以上幾人", count(*) filter (where coins >= 1000) as "一千以上幾人"
from public.player_progress where exp > 0 and not exists (select 1 from public.cup_testers t where t.user_id = player_progress.user_id);
