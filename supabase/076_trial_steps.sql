-- 076 訪客試玩走到哪一步（使用者 12-23「要做」）：看新玩家在哪裡離開
--   只記「哪一天（台灣時間）、正式站或測試站、哪一步、手機／平板／電腦、幾次」的合計；沒有裝置代號、帳號、IP、國家。
--   只有網站的 /api/trial（functions/api/trial.js，service_role）能寫；玩家不能直接讀寫。
--   七步：open 打開體驗場、start 可以動了、taught 教完、skip 跳過教學、done 打完、login 體驗過的裝置第一次登入、real 登入後第一次進真的比賽
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行，不會歸零）。
begin;

create table if not exists public.trial_steps (
  d date not null,
  env text not null check (env in ('prod', 'test')),
  step text not null check (step in ('open', 'start', 'taught', 'skip', 'done', 'login', 'real')),
  dev text not null check (dev in ('phone', 'pad', 'pc')),
  n integer not null default 0,
  primary key (d, env, step, dev)
);
alter table public.trial_steps enable row level security;
revoke all on public.trial_steps from public, anon, authenticated;

-- 加一次。一格一天最多 20000（防灌），超過就不再加
create or replace function public.trial_step(p_step text, p_dev text, p_env text) returns void
language sql security definer set search_path = '' as $$
  insert into public.trial_steps as t (d, env, step, dev, n)
    values ((now() at time zone 'Asia/Taipei')::date, p_env, p_step, p_dev, 1)
    on conflict (d, env, step, dev) do update set n = t.n + 1 where t.n < 20000;
$$;
revoke all on function public.trial_step(text, text, text) from public, anon, authenticated;
grant execute on function public.trial_step(text, text, text) to service_role;

-- 看數字：最近 60 天每天各步幾次，和各裝置合計（只回合計）
create or replace function public.ops_trial_steps(p_env text default 'prod') returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select * from public.trial_steps where env = p_env and d > (now() at time zone 'Asia/Taipei')::date - 60)
  select jsonb_build_object('at', now(),
    'days', (select coalesce(jsonb_agg(x.o order by x.d), '[]'::jsonb) from (
      select d, jsonb_object_agg(step, n) || jsonb_build_object('d', d) o from (select d, step, sum(n) n from t group by d, step) a group by d) x),
    'devs', (select coalesce(jsonb_object_agg(y.dev, y.o), '{}'::jsonb) from (
      select dev, jsonb_object_agg(step, n) o from (select dev, step, sum(n) n from t group by dev, step) b group by dev) y));
$$;
revoke all on function public.ops_trial_steps(text) from public, anon, authenticated;
grant execute on function public.ops_trial_steps(text) to service_role;

commit;
