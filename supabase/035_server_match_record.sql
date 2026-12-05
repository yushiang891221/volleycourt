-- 035（2026-12-05 資安）：一般比賽的經驗、金幣、勝敗改由台北伺服器寫入，玩家網頁不能再自己回報
--   以前 record_match 開放給所有登入玩家，勝負、評分、MVP 都是網頁自己送的 → 可以灌經驗、金幣。
--   現在：
--   1. record_match_for（只有 service_role＝台北伺服器能呼叫）：伺服器裁判打完，替每位真人玩家記這場。
--      內部直接沿用 014 的 record_match（計算方式完全不變），只是把「是誰」換成伺服器指定的玩家。
--   2. record_match 收回玩家的執行權限。
--   3. record_match_extra（玩家可呼叫）：只有玩家自己電腦才知道的三項——完美接球次數、一局舉球 10 次沒犯規（setter）、
--      浪子（lk）。不給經驗、不給金幣，只加完美接球次數與相關成就；必須是伺服器 15 分鐘內已經記過的那場，而且每場只能送一次。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 014、027。
begin;

create or replace function public.record_match_for(p_player uuid, p_match text, p_level integer, p_human boolean, p_won boolean,
  p_sets integer, p_points integer, p_seconds integer, p_perf jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_player is null then raise exception 'bad player'; end if;
  -- auth.uid() 讀的是這兩個設定：只在這次呼叫（這個交易）裡生效
  perform set_config('request.jwt.claim.sub', p_player::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_player::text, 'role', 'authenticated')::text, true);
  -- 伺服器記的不帶只有玩家電腦才知道的三項（由 record_match_extra 補）
  return public.record_match(p_match, p_level, p_human, p_won, p_sets, p_points, p_seconds, coalesce(p_perf, '{}'::jsonb) - 'p' - 'clean' - 'lk');
end; $$;
revoke all on function public.record_match_for(uuid,text,integer,boolean,boolean,integer,integer,integer,jsonb) from public, anon, authenticated;
grant execute on function public.record_match_for(uuid,text,integer,boolean,boolean,integer,integer,integer,jsonb) to service_role;

-- 玩家不能再自己記比賽
revoke all on function public.record_match(text,integer,boolean,boolean,integer,integer,integer,jsonb) from public, anon, authenticated;

create or replace function public.record_match_extra(p_match text, p_perf jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); rec public.match_records; r public.player_progress; p int; ach text[]; got text[] := '{}';
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into rec from public.match_records where user_id = uid and match_id = p_match for update;
  if not found or rec.created_at < now() - interval '15 minutes' or coalesce((rec.payload->>'partial')::boolean, false) then return jsonb_build_object('ok', false); end if;
  if rec.payload ? 'extra' then return jsonb_build_object('dup', true); end if;
  p := least(greatest(coalesce((p_perf->>'p')::int, 0), 0), 200);
  update public.match_records set payload = payload || jsonb_build_object('extra', jsonb_build_object('p', p, 'clean', coalesce((p_perf->>'clean')::boolean, false), 'lk', least(greatest(coalesce((p_perf->>'lk')::int, 0), 0), 50)))
    where user_id = uid and match_id = p_match;
  select * into r from public.player_progress where user_id = uid for update;
  if not found then return jsonb_build_object('ok', false); end if;
  r.perfects := r.perfects + p; ach := r.achievements;
  if r.perfects >= 100 and not 'libero1' = any(ach) then got := array_append(got, 'libero1'); end if;
  if r.perfects >= 500 and not 'libero2' = any(ach) then got := array_append(got, 'libero2'); end if;
  if r.perfects >= 1000 and not 'libero3' = any(ach) then got := array_append(got, 'libero3'); end if;
  if r.perfects >= 3000 and not 'libero4' = any(ach) then got := array_append(got, 'libero4'); end if;
  if r.perfects >= 5000 and not 'libero5' = any(ach) then got := array_append(got, 'libero5'); end if;
  if coalesce((p_perf->>'clean')::boolean, false) and not 'setter' = any(ach) then got := array_append(got, 'setter'); end if;
  if coalesce((p_perf->>'lk')::int, 0) >= 1 and not 'langzi' = any(ach) then got := array_append(got, 'langzi'); end if;
  update public.player_progress set perfects = r.perfects, achievements = ach || got, updated_at = now() where user_id = uid;
  return jsonb_build_object('ok', true, 'new', to_jsonb(got));
end; $$;
revoke all on function public.record_match_extra(text, jsonb) from public, anon;
grant execute on function public.record_match_extra(text, jsonb) to authenticated;

-- 低風險順手修：查積分要登入（以前沒登入、知道 uuid 就能查）；台北伺服器用 service_role 查，不受影響
revoke all on function public.ranked_ratings_of(uuid[], text) from public, anon;
grant execute on function public.ranked_ratings_of(uuid[], text) to authenticated, service_role;

commit;
