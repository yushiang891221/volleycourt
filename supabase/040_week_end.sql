-- 040（2026-12-07）：七天任務是限量活動，只到 2027-01-01（台北時間，1/1 當天還能領）
--   1/2 起不能再領禮物（已經領到的耳機、球、噴漆、限量 T 恤照樣能用）；網頁 1/2 起也不再顯示七天任務按鈕（js/login-week.js 的 WEEK_END）
--   任務進度本來就是「那一天打開後一直累積」（week_metrics 算打開那天之後所有比賽），不用當天做完，這裡不改
--   要先執行過 036、038。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
begin;

create or replace function public.week_end() returns date
language sql immutable set search_path = '' as $$ select date '2027-01-01' $$;

create or replace function public.claim_week_day(p_day integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_progress; info jsonb; dd jsonb; g jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if public.team_today() > public.week_end() then raise exception 'event over'; end if;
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

commit;
