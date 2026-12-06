-- 036（2026-12-06）：七天任務＋球款
--   第一次進大廳就開始；第 N 天的任務在開始後第 N 天（台北時間）打開，打開後一直都能做，不用連續登入。
--   每天 5 個任務，全部完成就能領當天的禮物。第 3 天的禮物是紅白藍膠面球（tricolor）、第 5 天是紅綠白 S 形球（molten）。
--   任務進度直接從伺服器記的比賽（match_records，035 起只有台北伺服器能寫）算：只算那一天打開之後打的場次。
--   球款：balls＝擁有的球、ball＝正在用的球（只換自己畫面上的球）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 004、019（team_today）、035。
begin;

alter table public.player_progress
  add column if not exists week_start date,
  add column if not exists week_claimed integer[] not null default '{}',
  add column if not exists balls text[] not null default '{classic}',
  add column if not exists ball text not null default 'classic';

-- 七天的任務和禮物（要改任務內容只改這裡；網頁照這份顯示）
-- 任務種類：login 進大廳、play 打完比賽、win 贏球、kill 扣球得分、block 攔網得分、ace 發球得分、assist 助攻、perfect 完美接球、mvp 拿 MVP
create or replace function public.week_plan() returns jsonb
language sql immutable set search_path = '' as $$ select '[
  {"gift":{"coins":50},   "tasks":[["login",1],["play",1],["kill",3],["ace",1],["win",1]]},
  {"gift":{"coins":80},   "tasks":[["login",1],["play",2],["kill",5],["block",1],["assist",3]]},
  {"gift":{"ball":"tricolor"}, "tasks":[["login",1],["play",3],["win",2],["kill",8],["perfect",5]]},
  {"gift":{"coins":100},  "tasks":[["login",1],["play",3],["block",3],["ace",3],["assist",8]]},
  {"gift":{"ball":"molten"}, "tasks":[["login",1],["play",4],["win",2],["kill",12],["mvp",1]]},
  {"gift":{"coins":150},  "tasks":[["login",1],["play",4],["perfect",15],["block",4],["ace",4]]},
  {"gift":{"coins":200},  "tasks":[["login",1],["play",5],["win",3],["kill",20],["mvp",2]]}
]'::jsonb $$;

-- 某一天打開之後的累計數字
create or replace function public.week_metrics(uid uuid, since date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (select payload p from public.match_records
             where user_id = uid and created_at >= (since::timestamp at time zone 'Asia/Taipei')
               and not coalesce((payload->>'partial')::boolean, false)),
  n as (select coalesce(sum(least(greatest(coalesce((x)::int, 0), 0), 200)), 0) v, k from m,
        lateral (values (p->'perf'->>'k', 'kill'), (p->'perf'->>'b', 'block'), (p->'perf'->>'a', 'ace'),
                        (p->'perf'->>'as', 'assist'), (p->'extra'->>'p', 'perfect')) t(x, k) group by k)
  select jsonb_build_object('login', 1, 'play', (select count(*) from m),
    'win', (select count(*) from m where (p->>'won')::boolean),
    'mvp', (select count(*) from m where coalesce((p->'perf'->>'mvp')::boolean, false)))
    || coalesce((select jsonb_object_agg(k, v) from n), '{}'::jsonb);
$$;
revoke all on function public.week_metrics(uuid, date) from public, anon, authenticated;

-- 面板資料：每天打開了沒、每個任務的進度、領過沒
-- p_dry＝true（測試站用）：只算、完全不寫入——還沒開始的帳號當作今天開始，不會替正式帳號開始計天
drop function if exists public.login_week();
create or replace function public.login_week(p_dry boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_progress; today date := public.team_today(); plan jsonb := public.week_plan();
  days jsonb := '[]'::jsonb; d int; opens date; met jsonb; tasks jsonb; t jsonb; cur int; all_done boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not coalesce(p_dry, false) then
    insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
    update public.player_progress set week_start = today where user_id = uid and week_start is null;
  end if;
  select * into r from public.player_progress where user_id = uid;
  if not found then r.user_id := uid; r.week_claimed := '{}'; r.balls := '{classic}'; r.ball := 'classic'; end if;
  r.week_start := coalesce(r.week_start, today);
  for d in 1..7 loop
    opens := r.week_start + (d - 1);
    tasks := '[]'::jsonb; all_done := opens <= today;
    if opens <= today then met := public.week_metrics(uid, opens); end if;
    for t in select * from jsonb_array_elements(plan->(d - 1)->'tasks') loop
      cur := case when opens <= today then least(coalesce((met->>(t->>0))::int, 0), (t->>1)::int) else 0 end;
      if cur < (t->>1)::int then all_done := false; end if;
      tasks := tasks || jsonb_build_array(jsonb_build_object('k', t->>0, 'need', (t->>1)::int, 'have', cur));
    end loop;
    days := days || jsonb_build_array(jsonb_build_object('day', d, 'open', opens <= today, 'opens', opens, 'done', all_done,
      'claimed', d = any(r.week_claimed), 'gift', plan->(d - 1)->'gift', 'tasks', tasks));
  end loop;
  return jsonb_build_object('today', today, 'days', days, 'balls', to_jsonb(r.balls), 'ball', r.ball);
end; $$;
revoke all on function public.login_week(boolean) from public, anon;
grant execute on function public.login_week(boolean) to authenticated;

-- 領第 p_day 天的禮物（那天 5 個任務都要完成）
create or replace function public.claim_week_day(p_day integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_progress; info jsonb; dd jsonb; g jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_day is null or p_day not between 1 and 7 then raise exception 'bad day'; end if;
  info := public.login_week(false);
  dd := info->'days'->(p_day - 1);
  select * into r from public.player_progress where user_id = uid for update;
  if p_day = any(r.week_claimed) then return jsonb_build_object('dup', true); end if;
  if not (dd->>'done')::boolean then raise exception 'not yet'; end if;
  g := dd->'gift';
  update public.player_progress set week_claimed = array_append(week_claimed, p_day),
    coins = coins + coalesce((g->>'coins')::int, 0),
    balls = case when g ? 'ball' and not (g->>'ball') = any(balls) then array_append(balls, g->>'ball') else balls end,
    updated_at = now() where user_id = uid;
  return jsonb_build_object('ok', true, 'gift', g);
end; $$;
revoke all on function public.claim_week_day(integer) from public, anon;
grant execute on function public.claim_week_day(integer) to authenticated;

-- 換球（只能換自己有的）
create or replace function public.set_ball(p_ball text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  update public.player_progress set ball = p_ball, updated_at = now() where user_id = uid and p_ball = any(balls);
  if not found then raise exception 'locked'; end if;
end; $$;
revoke all on function public.set_ball(text) from public, anon;
grant execute on function public.set_ball(text) to authenticated;

commit;
