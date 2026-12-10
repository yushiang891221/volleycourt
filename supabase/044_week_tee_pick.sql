-- 044（2026-12-11）：第 7 天的限量 T 恤四款只能選一款（使用者「衣服是只能選一件領，不是每件都可以領」）
--   week_tee＝選了哪一款（0～3＝一接懸命、神隼狂舉、禁止通行、一鎚定音），null＝還沒選。選了就不能換，換電腦也照這個。
--   pick_week_tee(null)＝只讀；pick_week_tee(n)＝第一次選（要領過第 7 天），已經選過就回原本那款、不會改。
--   要先執行過 036。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
begin;

alter table public.player_progress
  add column if not exists week_tee smallint check (week_tee between 0 and 3);

create or replace function public.pick_week_tee(p_tee integer default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_progress;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into r from public.player_progress where user_id = uid for update;
  if not found then return -1; end if;
  if r.week_tee is not null or p_tee is null then return coalesce(r.week_tee, -1); end if;
  if not (7 = any(r.week_claimed)) then raise exception 'not yet'; end if;
  if p_tee not between 0 and 3 then raise exception 'bad tee'; end if;
  update public.player_progress set week_tee = p_tee, updated_at = now() where user_id = uid;
  return p_tee;
end; $$;
revoke all on function public.pick_week_tee(integer) from public, anon;
grant execute on function public.pick_week_tee(integer) to authenticated;

commit;
