-- 073 心跳改每 3 分鐘（2026-12-22 使用者「1要做」：再省 Supabase 用量，一天約少 3,000 次）
-- 網頁（js/online-time.js）以前每 2 分鐘打一次 heartbeat；資料庫只把「隔 150 秒內」的回報當連續上線。
-- 改成每 3 分鐘後，150 秒就太短了（每次都會被當成重新上線、時數不會加），所以這份把它放寬到 210 秒。
-- heartbeat 多回一個 w＝210：網頁看到 w 才改成每 3 分鐘；這份還沒執行就照舊每 2 分鐘，時數不會少算。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。依賴：037、050（都已執行）。
begin;

create or replace function public.online_ping() returns bigint
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); last timestamptz; gap double precision; total bigint;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  select online_at into last from public.player_progress where user_id = uid for update;
  gap := case when last is null then 0 else extract(epoch from (now() - last)) end;
  if gap < 0 or gap > 210 then gap := 0; end if;   -- 037 是 150；網頁每 180 秒一次，留 30 秒給慢網路
  update public.player_progress set online_seconds = online_seconds + floor(gap)::bigint, online_at = now()
    where user_id = uid returning online_seconds into total;
  return total;
end; $$;
revoke all on function public.online_ping() from public, anon;
grant execute on function public.online_ping() to authenticated;

create or replace function public.heartbeat(p_dev text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); total bigint; sid text; badge jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  total := public.online_ping();
  perform public.touch_seen_dev(p_dev);
  select a.session_id into sid from public.active_sessions a where a.user_id = uid;
  badge := public.friend_badge(true);
  return jsonb_build_object('t', total, 's', sid, 'b', badge, 'w', 210);
end; $$;
revoke all on function public.heartbeat(text) from public, anon;
grant execute on function public.heartbeat(text) to authenticated;

commit;
