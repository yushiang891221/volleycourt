-- 102 改名字：每個帳號免費改一次（2027-01-01 使用者「免費給一次改的機會」，蓋過 12-24「取好就不准再改」）
--   第一次取名不算；已經有名字的人也有一次；用掉就跟以前一樣改不了。管理員在 SQL Editor 改名不算、也不會用掉。
--   玩家還是不能直接改 profiles（078 照舊擋，錯誤訊息 locked nickname），只能走 rename_me()：記一筆「改過了」和換名字是同一次交易，
--     沒換成（撞名、髒話、斷線）那一筆也不會留；同時送兩次只有一次算數；名字沒變不扣。
--   取名規則照舊由 046、053、078、083 擋。盃賽抽籤後到打完之前不能改（台北記著名單上的名字）。
--   舊名字保留 90 天，別人不能拿去冒充（畫面看到的是「這個暱稱已有人使用」）；帳號刪掉就放出來。
-- 網頁先上沒關係：沒貼之前看不到「改名字」。不用換台北。在 Supabase → SQL Editor 貼上整段執行一次（可重複執行，改過的紀錄不會清掉）。要先執行過 058、078。
-- 要再給某個人一次機會：delete from public.name_changes where user_id = '帳號編號';（他的舊名字也會跟著放出來）
begin;

create table if not exists public.name_changes (
  user_id uuid primary key references auth.users(id) on delete cascade,   -- 一個帳號只能有一筆＝只能改一次
  old_name text not null,
  new_name text not null,
  at timestamptz not null default now()
);
create index if not exists name_changes_old on public.name_changes(old_name);
alter table public.name_changes enable row level security;
revoke all on public.name_changes from public, anon, authenticated;

-- 別人 90 天內用過的舊名字不能取。放在寫入之後檢查：剛好同一刻搶的人會先等對方改完，才看得到那一筆
create or replace function public.vb_profiles_held_guard() returns trigger
language plpgsql security definer set search_path = '' as $fn$
begin
  if new.nickname is not null and (tg_op = 'INSERT' or new.nickname is distinct from old.nickname)
     and exists (select 1 from public.name_changes c where c.old_name = new.nickname and c.user_id <> new.id and c.at > now() - interval '90 days') then
    raise exception 'held nickname' using errcode = '23505';
  end if;
  return null;
end $fn$;
revoke all on function public.vb_profiles_held_guard() from public, anon, authenticated;
drop trigger if exists vb_profiles_held_guard on public.profiles;
create trigger vb_profiles_held_guard after insert or update of nickname on public.profiles
  for each row execute function public.vb_profiles_held_guard();

-- 不給名字＝只問還剩幾次；給名字＝改。都回 { nickname, left }
create or replace function public.rename_me(p_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $fn$
declare uid uuid := auth.uid(); cur text; n text := btrim(coalesce(p_name, ''));
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if n <> '' then
    select nickname into cur from public.profiles where id = uid for update;
    if cur is null then raise exception 'no nickname' using errcode = 'P0001'; end if;
    if n <> cur then
      if exists (select 1 from public.cup_entries e join public.cups c on c.id = e.cup_id where e.user_id = uid and c.status in ('drawn', 'playing')) then
        raise exception 'cup nickname' using errcode = 'P0001'; end if;
      insert into public.name_changes(user_id, old_name, new_name) values (uid, cur, n) on conflict (user_id) do nothing;
      if not found then raise exception 'locked nickname' using errcode = 'P0001'; end if;
      update public.profiles set nickname = n where id = uid;
    end if;
  end if;
  return (select jsonb_build_object('nickname', p.nickname, 'left', case when p.nickname is null or exists (select 1 from public.name_changes c where c.user_id = uid) then 0 else 1 end)
    from public.profiles p where p.id = uid);
end $fn$;
revoke all on function public.rename_me(text) from public, anon;
grant execute on function public.rename_me(text) to authenticated;
commit;

-- 貼好會看到：改名功能 true、舊名字保留 true、改過名的人數（剛貼是 0）。只看數字，不改資料，之後也能單獨再跑
select to_regprocedure('public.rename_me(text)') is not null as "改名功能",
       exists (select 1 from pg_trigger where tgname = 'vb_profiles_held_guard' and tgrelid = 'public.profiles'::regclass and tgenabled <> 'D') as "舊名字保留",
       (select count(*) from public.name_changes) as "改過名的人數";
