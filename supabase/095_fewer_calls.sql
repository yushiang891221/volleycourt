-- 095 把分好幾次問的合成一次（使用者 2026-12-28「再想辦法壓」，要留在免費方案）
--   player_card：台北在玩家進大廳時問的兩種積分＋讚數，三次變一次。
--   trial_steps_add：試玩步驟一包有幾步就打幾次，改成一包一次。
--   只新增兩個函式，原本的函式和資料都不動；只有伺服器能叫。
--   沒貼會怎樣：照舊分開問，不會壞，只是省不到。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
begin;

create or replace function public.player_card(p_player uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    '2v2', (select to_jsonb(a) from public.ranked_ratings_of(array[p_player], '2v2') a),
    '6v6', (select to_jsonb(b) from public.ranked_ratings_of(array[p_player], '6v6') b),
    'likes', coalesce((select t.likes from public.player_like_totals t where t.player = p_player), 0));
$$;
revoke all on function public.player_card(uuid) from public, anon, authenticated;
grant execute on function public.player_card(uuid) to service_role;

create or replace function public.trial_steps_add(p_steps text[], p_dev text, p_env text) returns void
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  -- 照字母順序加：兩包同時寫同樣幾步也不會互相卡住
  for s in select distinct x from unnest(p_steps[1:8]) x where x is not null order by x loop perform public.trial_step(s, p_dev, p_env); end loop;
end $$;
revoke all on function public.trial_steps_add(text[], text, text) from public, anon, authenticated;
grant execute on function public.trial_steps_add(text[], text, text) to service_role;

commit;
