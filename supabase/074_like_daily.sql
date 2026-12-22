-- 074（12-22 使用者）點讚改成：每個模式都能按、同一個人對同一個人「一天一次」（台灣日期，半夜 12 點重算）
--   使用者原話：「讚是每個模式都可以按但是 一天只能對一個人按一次」「對同一個人只能按一次」；問過後定「每天一次」
--   （今天讚過小明就不能再讚他，明天可以再讚；對不同的人各自可以讚一次；跨場次、跨模式合在一起算）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。依賴：048 點讚（已執行）。
--
-- 做法：
--   1. 新表 player_like_days（giver, receiver, 台灣日期）主鍵＝一對一天只能有一列 → 同時送兩次也只會算一次。
--   2. 新函式 like_give_day（給台北用）：回傳 ok（這次有沒有算）＋likes（對方現在總讚數）。
--   3. 舊的 like_give 留著（台北換好前還在用），但也改走「一天一次」，免得換台北那段時間新舊兩邊各算一次。
--   4. 以前累積的讚數（player_like_totals）完全不動；舊紀錄照日期補進新表，今天已經讚過的人今天不能再讚。
--   5. 新表只需要最近幾天：偶爾清掉 3 天以前的列，不會一直長大（每一筆讚的完整紀錄還是留在 player_likes）。
begin;

create table if not exists public.player_like_days (
  giver uuid not null references auth.users(id) on delete cascade,
  receiver uuid not null references auth.users(id) on delete cascade,
  day date not null,
  match text not null,
  created_at timestamptz not null default now(),
  primary key (giver, receiver, day),
  check (giver <> receiver)
);
alter table public.player_like_days enable row level security;   -- 沒有任何 policy：只有 service_role（透過下面的函式）讀寫
revoke all on public.player_like_days from public, anon, authenticated;

-- 舊紀錄補進來（同一天同一對有好幾筆只留一列；只補最近 3 天，夠擋住今天重複讚）
insert into public.player_like_days(giver, receiver, day, match, created_at)
select l.giver, l.receiver, (l.created_at at time zone 'Asia/Taipei')::date, min(l.match), min(l.created_at)
  from public.player_likes l
 where l.created_at > now() - interval '3 days'
 group by l.giver, l.receiver, (l.created_at at time zone 'Asia/Taipei')::date
on conflict do nothing;

-- 記一個讚（內部共用）：今天這一對還沒讚過才算，算了就加總數；回傳有沒有算
create or replace function public.like_give_once(p_match text, p_giver uuid, p_receiver uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.player_like_days(giver, receiver, day, match)
    values (p_giver, p_receiver, (now() at time zone 'Asia/Taipei')::date, p_match)
    on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  insert into public.player_likes(match, giver, receiver) values (p_match, p_giver, p_receiver) on conflict do nothing;
  insert into public.player_like_totals(player, likes) values (p_receiver, 1)
    on conflict (player) do update set likes = public.player_like_totals.likes + 1;
  if random() < 0.01 then delete from public.player_like_days where day < (now() at time zone 'Asia/Taipei')::date - 3; end if;
  return true;
end; $$;
revoke all on function public.like_give_once(text, uuid, uuid) from public, anon, authenticated;

-- 台北用（新）：ok＝這次有沒有算（false＝今天已經讚過這個人），likes＝收到的人現在總讚數；自己讚自己、場次代碼不對＝不回列
create or replace function public.like_give_day(p_match text, p_giver uuid, p_receiver uuid) returns table(ok boolean, likes integer)
language plpgsql security definer set search_path = '' as $$
declare got boolean;
begin
  if p_giver is null or p_receiver is null or p_giver = p_receiver or char_length(coalesce(p_match, '')) not between 1 and 80 then return; end if;
  got := public.like_give_once(p_match, p_giver, p_receiver);
  return query select got, coalesce((select t.likes from public.player_like_totals t where t.player = p_receiver), 0);
end; $$;
revoke all on function public.like_give_day(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.like_give_day(text, uuid, uuid) to service_role;

-- 台北用（舊，換好前還在用）：參數、回傳跟 048 一樣（收到的人現在總讚數），規則改成一天一次
create or replace function public.like_give(p_match text, p_giver uuid, p_receiver uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_giver is null or p_receiver is null or p_giver = p_receiver or char_length(coalesce(p_match, '')) not between 1 and 80 then return null; end if;
  perform public.like_give_once(p_match, p_giver, p_receiver);
  select t.likes into n from public.player_like_totals t where t.player = p_receiver;
  return coalesce(n, 0);
end; $$;
revoke all on function public.like_give(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.like_give(text, uuid, uuid) to service_role;

commit;
