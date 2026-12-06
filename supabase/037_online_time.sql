-- 12-07 遊玩時數（上線就算：大廳、練習、比賽都算），顯示在個人檔案（自己和別人的都看得到）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。先完成 004。
-- 防灌時數：網頁只會每 60 秒呼叫一次 online_ping()，秒數由資料庫自己用「距離上次回報多久」算，
-- 不信任網頁送來的數字；隔超過 150 秒（關掉分頁、切到背景、斷線）就當成重新上線，那段空檔不算。
-- 同一個帳號開好幾個分頁也只會照真實經過的時間累積（每次都只加「距離任何一個分頁上次回報」的秒數）。
begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'player_progress' and column_name = 'online_seconds') then
    alter table public.player_progress add column online_seconds bigint not null default 0 check (online_seconds >= 0);
    alter table public.player_progress add column online_at timestamptz;
    -- 已經玩過的人：先用以前記到的比賽時數當起點（比賽時間一定也是上線時間），不會從 0 開始
    update public.player_progress set online_seconds = play_seconds where play_seconds > 0;
  end if;
end $$;

create or replace function public.online_ping() returns bigint
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); last timestamptz; gap double precision; total bigint;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  select online_at into last from public.player_progress where user_id = uid for update;
  gap := case when last is null then 0 else extract(epoch from (now() - last)) end;
  if gap < 0 or gap > 150 then gap := 0; end if;
  update public.player_progress set online_seconds = online_seconds + floor(gap)::bigint, online_at = now()
    where user_id = uid returning online_seconds into total;
  return total;
end; $$;
revoke all on function public.online_ping() from public, anon;
grant execute on function public.online_ping() to authenticated;

-- 公開個人資料的遊玩時數：另外一個函式，不改 public_profile（避免蓋掉資料庫裡較新的版本）
create or replace function public.public_online_time(p_nickname text) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return (select coalesce(r.online_seconds, 0) from public.profiles p
    left join public.player_progress r on r.user_id = p.id where p.nickname = btrim(p_nickname));
end; $$;
revoke all on function public.public_online_time(text) from public, anon;
grant execute on function public.public_online_time(text) to authenticated;
commit;
