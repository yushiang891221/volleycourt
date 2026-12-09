-- 041（2026-12-09）：七天任務第 4～7 天加「玩娛樂模式」和「跟真人玩家對戰」
--   比賽紀錄（只有台北伺服器能寫）從這版起在 perf 多記：fun＝娛樂模式（dark 關燈、cloth 黑布、items 道具）、vh＝對面隊伍有真人
--   （server/shared/match-record.mjs）。所以這兩個任務只算伺服器更新之後打的比賽。
--   任務種類多兩個：fun 玩娛樂模式、pvp 跟真人玩家對戰（不論輸贏，積分賽、自訂房間都算）
--   要先執行過 036、038、040。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
begin;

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
    'mvp', (select count(*) from m where coalesce((p->'perf'->>'mvp')::boolean, false)),
    'fun', (select count(*) from m where p->'perf'->>'fun' in ('dark', 'cloth', 'items')),
    'pvp', (select count(*) from m where coalesce((p->'perf'->>'vh')::boolean, false)))
    || coalesce((select jsonb_object_agg(k, v) from n), '{}'::jsonb);
$$;
revoke all on function public.week_metrics(uuid, date) from public, anon, authenticated;

-- 七天的任務和禮物（第 1～3 天跟 038 一樣；第 4～7 天各多 fun、pvp 兩個任務）
create or replace function public.week_plan() returns jsonb
language sql immutable set search_path = '' as $$ select '[
  {"gift":{"coins":50},   "tasks":[["login",1],["play",1],["kill",3],["ace",1],["win",1]]},
  {"gift":{"spray":"ace"}, "tasks":[["login",1],["play",2],["kill",5],["block",1],["assist",3]]},
  {"gift":{"ball":"tricolor"}, "tasks":[["login",1],["play",3],["win",2],["kill",8],["perfect",5]]},
  {"gift":{"spray":"block"}, "tasks":[["login",1],["play",3],["block",3],["ace",3],["assist",8],["fun",1],["pvp",1]]},
  {"gift":{"ball":"molten"}, "tasks":[["login",1],["play",4],["win",2],["kill",12],["mvp",1],["fun",2],["pvp",1]]},
  {"gift":{"spray":"veg"}, "tasks":[["login",1],["play",4],["perfect",15],["block",4],["ace",4],["fun",2],["pvp",2]]},
  {"gift":{"coins":200},  "tasks":[["login",1],["play",5],["win",3],["kill",20],["mvp",2],["fun",3],["pvp",3]]}
]'::jsonb $$;

commit;
