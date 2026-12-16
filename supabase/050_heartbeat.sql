-- 050 合併心跳（2026-12-16 使用者「Supabase 有辦法減少用量嗎」→「三招都做」）
-- 以前網頁每 2 分鐘各自打四次：online_ping（遊玩時數）、active_sessions（同帳號檢查）、friend_badge（好友紅點），
--   外加每 5 分鐘 touch_seen_dev（最後上線＋今天用什麼裝置）。6 小時合計約 2 萬次，是 Supabase 用量的四成。
-- 改成一次 heartbeat(p_dev) 全部做完、回一小包：{ t: 遊玩秒數, s: 現在登記的裝置代碼, b: 好友紅點 }。
-- 網頁（js/online-time.js）先試這個；還沒執行這份 SQL 時自動用舊的四個，不會壞。
-- 依賴：037 online_ping、045 touch_seen_dev、002 active_sessions、010 friend_badge（都已執行）。
begin;

create or replace function public.heartbeat(p_dev text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); total bigint; sid text; badge jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  total := public.online_ping();
  perform public.touch_seen_dev(p_dev);
  select a.session_id into sid from public.active_sessions a where a.user_id = uid;
  badge := public.friend_badge(true);
  return jsonb_build_object('t', total, 's', sid, 'b', badge);
end; $$;

revoke all on function public.heartbeat(text) from public, anon;
grant execute on function public.heartbeat(text) to authenticated;

commit;
