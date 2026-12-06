-- 038（2026-12-07）：七天任務第 2、4、6 天改送噴漆（ACE、禁止通行、對面好菜）
--   sprays＝擁有的噴漆。選哪一張只存在玩家自己的裝置（js/spray.js），這裡只記擁有哪些。
--   要先執行過 036。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
--   已經領過第 2／4／6 天金幣的帳號：補發對應的噴漆（金幣不收回）。
begin;

alter table public.player_progress
  add column if not exists sprays text[] not null default '{}';

-- 七天的任務和禮物（只改了第 2、4、6 天的禮物，任務不變）
create or replace function public.week_plan() returns jsonb
language sql immutable set search_path = '' as $$ select '[
  {"gift":{"coins":50},   "tasks":[["login",1],["play",1],["kill",3],["ace",1],["win",1]]},
  {"gift":{"spray":"ace"}, "tasks":[["login",1],["play",2],["kill",5],["block",1],["assist",3]]},
  {"gift":{"ball":"tricolor"}, "tasks":[["login",1],["play",3],["win",2],["kill",8],["perfect",5]]},
  {"gift":{"spray":"block"}, "tasks":[["login",1],["play",3],["block",3],["ace",3],["assist",8]]},
  {"gift":{"ball":"molten"}, "tasks":[["login",1],["play",4],["win",2],["kill",12],["mvp",1]]},
  {"gift":{"spray":"veg"}, "tasks":[["login",1],["play",4],["perfect",15],["block",4],["ace",4]]},
  {"gift":{"coins":200},  "tasks":[["login",1],["play",5],["win",3],["kill",20],["mvp",2]]}
]'::jsonb $$;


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
  if not found then r.user_id := uid; r.week_claimed := '{}'; r.balls := '{classic}'; r.ball := 'classic'; r.sprays := '{}'; end if;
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
  return jsonb_build_object('today', today, 'days', days, 'balls', to_jsonb(r.balls), 'ball', r.ball, 'sprays', to_jsonb(r.sprays));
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
    sprays = case when g ? 'spray' and not (g->>'spray') = any(sprays) then array_append(sprays, g->>'spray') else sprays end,
    balls = case when g ? 'ball' and not (g->>'ball') = any(balls) then array_append(balls, g->>'ball') else balls end,
    updated_at = now() where user_id = uid;
  return jsonb_build_object('ok', true, 'gift', g);
end; $$;
revoke all on function public.claim_week_day(integer) from public, anon;
grant execute on function public.claim_week_day(integer) to authenticated;


-- 以前領過第 2／4／6 天的人補噴漆
update public.player_progress p set sprays = (
  select coalesce(array_agg(distinct s), '{}') from unnest(p.sprays || array_remove(array[
    case when 2 = any(p.week_claimed) then 'ace' end,
    case when 4 = any(p.week_claimed) then 'block' end,
    case when 6 = any(p.week_claimed) then 'veg' end], null)) s)
where p.week_claimed && array[2, 4, 6];

commit;
