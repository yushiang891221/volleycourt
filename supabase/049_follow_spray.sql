-- 049（2026-12-16）：點「關於遊戲 → 首頁」的脆（Threads）帳號，送問號噴漆 qmark
--   脆沒有給外部網站查「有沒有追蹤」的方法，所以只能做到「點進去就送」。
--   一個帳號只會加一次（已經有就不重複）。要先執行過 038（player_progress.sprays）。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
create or replace function public.claim_follow_spray() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); got boolean; s text[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  select 'qmark' = any(sprays), sprays into got, s from public.player_progress where user_id = uid for update;
  if not got then
    update public.player_progress set sprays = array_append(sprays, 'qmark'), updated_at = now() where user_id = uid returning sprays into s;
  end if;
  return jsonb_build_object('new', not got, 'sprays', to_jsonb(s));
end; $$;
revoke all on function public.claim_follow_spray() from public, anon;
grant execute on function public.claim_follow_spray() to authenticated;
