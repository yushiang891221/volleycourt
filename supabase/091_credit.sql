-- 091 信譽分數（使用者 12-25「今天報名沒來報到打比賽的人 要讓他們扣信譽分數 要滿滿累積正常的積分賽回到一定程度以上才可以正常報名盃賽
--   用隊伍去報也是 只要想報這個人如果他的信譽分數不夠高也是沒辦法報名他」「正常要90以上才能打盃賽」）
--   每個人從 100 開始。報名盃賽、那場打完了卻沒報到 → 直接剩 60（使用者 12-26「扣到剩60好了」；已經低於 60 的不變）；正常打完一場積分賽 → 加 1；不到標準就報不了盃賽（自己報、隊長報都一樣）。
--   過了原本的報到截止還沒報到，就算主辦延長報到後把他請出去（或他自己退出、隊長換掉），一樣算沒來；延長的時間裡有來報到就不算。
--   不扣：報到截止前退出或被請出去、盃賽取消、主辦提早開始（原本的報到時間還沒到）、報到過才被請出去。測試帳號和假人不扣也不擋。
--   中途離開、電腦代打到最後、棄權的那場不加分。同一場同一個人只會扣一次、加一次。
--   分數只有資料庫能改，每次加減留一筆紀錄。台北不用換。
-- 在 Supabase → SQL Editor 貼上整段執行一次（可重複執行，分數不會重算）。要先執行過 072、081、089。以後重貼 089 的話，這份也要再貼一次。
begin;

-- ★ 規則都在這裡，要改數字只改這一行：最高（也是一開始）、報名盃賽要幾分、沒報到直接剩幾分、打完一場積分賽加幾分
drop function if exists public.credit_rules();
create function public.credit_rules() returns table (top integer, need integer, noshow_left integer, ranked integer)
language sql immutable set search_path = '' as $$ select 100, 90, 60, 1 $$;
revoke all on function public.credit_rules() from public, anon, authenticated;

-- ---------- 資料表（沒有列＝滿分，沒被扣過的人不佔空間） ----------
create table if not exists public.player_credit (
  user_id uuid primary key references auth.users(id) on delete cascade,
  score integer not null check (score >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.credit_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('noshow', 'ranked')),
  ref text not null,                      -- noshow＝盃賽編號、ranked＝比賽代碼
  delta integer not null,                 -- 變了多少（沒報到但本來就低於 60＝0）；之前幾分＝score - delta
  score integer not null,                 -- 加減之後剩幾分
  created_at timestamptz not null default now(),
  primary key (user_id, kind, ref)        -- 同一場只算一次
);
create index if not exists credit_log_user_time on public.credit_log (user_id, created_at desc);
create table if not exists public.credit_skip (cup_id bigint primary key references public.cups(id) on delete cascade);   -- 主辦提早開始的盃賽：不扣
create table if not exists public.credit_late (                                                                       -- 主辦延長報到時，過了原本截止還沒報到的人：打完才結算，來報到就刪掉
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (cup_id, user_id)
);
alter table public.credit_late enable row level security;
alter table public.player_credit enable row level security;
alter table public.credit_log enable row level security;
alter table public.credit_skip enable row level security;
revoke all on public.player_credit, public.credit_log, public.credit_skip, public.credit_late from public, anon, authenticated;

create or replace function public.credit_score(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select least(c.score, r.top) from public.player_credit c where c.user_id = p_user), r.top) from public.credit_rules() r;
$$;
revoke all on function public.credit_score(uuid) from public, anon, authenticated;

-- 算一次：noshow＝降到剩 60（本來更低就不變，還是記一筆）、ranked＝加 1。這次有記到才回 true（同一場算過了、滿分再加＝false）
create or replace function public.credit_add(p_user uuid, p_kind text, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare cur integer; nxt integer; t integer; k integer; g integer;
begin
  select top, noshow_left, ranked into t, k, g from public.credit_rules();
  if p_kind = 'ranked' and not exists (select 1 from public.player_credit where user_id = p_user and score < t) then return false; end if;
  insert into public.player_credit(user_id, score) values (p_user, t) on conflict (user_id) do nothing;
  select score into cur from public.player_credit where user_id = p_user for update;
  nxt := case when p_kind = 'noshow' then least(cur, k) else least(t, cur + g) end;
  if p_kind = 'ranked' and nxt = cur then return false; end if;
  insert into public.credit_log(user_id, kind, ref, delta, score) values (p_user, p_kind, p_ref, nxt - cur, nxt) on conflict do nothing;
  if not found then return false; end if;
  update public.player_credit set score = nxt, updated_at = now() where user_id = p_user;
  return true;
end; $$;
revoke all on function public.credit_add(uuid, text, text) from public, anon, authenticated;

-- ---------- 扣分：盃賽打完，報名了卻沒報到的人（還在名單上的＋過了原本截止才被拿掉的） ----------
create or replace function public.credit_noshow(p_cup bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare e record; n integer := 0;
begin
  if not exists (select 1 from public.cups where id = p_cup and status = 'done') then return 0; end if;
  for e in select y.user_id from (
      select x.user_id from public.cup_entries x where x.cup_id = p_cup and x.checked_at is null and not exists (select 1 from public.credit_skip where cup_id = p_cup)
      union select l.user_id from public.credit_late l where l.cup_id = p_cup) y
    where not public.cup_is_tester(y.user_id) order by y.user_id loop
    if public.credit_add(e.user_id, 'noshow', p_cup::text) then n := n + 1; end if;
  end loop;
  return n;
end; $$;
revoke all on function public.credit_noshow(bigint) from public, anon, authenticated;

create or replace function public.credit_on_cup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'open' and new.starts_at < old.starts_at and now() >= old.starts_at - make_interval(mins => old.checkin_min) and now() < old.starts_at - interval '5 minutes' then
    insert into public.credit_skip(cup_id) values (new.id) on conflict do nothing;   -- 報到中就提早開始：沒報到的人原本還有時間，這場不扣
  end if;
  if old.status = 'open' and new.status = 'open' and new.starts_at > old.starts_at and now() >= old.starts_at - interval '5 minutes' and not exists (select 1 from public.credit_skip where cup_id = new.id) then
    insert into public.credit_late(cup_id, user_id) select new.id, x.user_id from public.cup_entries x where x.cup_id = new.id and x.checked_at is null on conflict do nothing;   -- 截止後才延長：先記名單
  end if;
  if new.status = 'done' and old.status <> 'done' then perform public.credit_noshow(new.id); end if;
  return null;
exception when others then raise warning '信譽分數：盃賽 % 沒算成 %', new.id, sqlerrm; return null;   -- 算不成也不能害盃賽結算失敗；可以再執行一次 credit_noshow(編號)
end; $$;
revoke all on function public.credit_on_cup() from public, anon, authenticated;
drop trigger if exists credit_on_cup on public.cups;
create trigger credit_on_cup after update on public.cups for each row execute function public.credit_on_cup();

create or replace function public.credit_on_checkin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.credit_late where cup_id = new.cup_id and user_id = new.user_id;   -- 延長的時間裡來報到了：不算沒來，之後被請出去也不扣
  return null;
end; $$;
revoke all on function public.credit_on_checkin() from public, anon, authenticated;
drop trigger if exists credit_on_checkin on public.cup_entries;
create trigger credit_on_checkin after insert or update on public.cup_entries for each row when (new.checked_at is not null) execute function public.credit_on_checkin();

-- ---------- 加分：正常打完一場積分賽 ----------
--   台北打完會分開寫三筆，先後不一定：戰績（match_records，中途離開的是 partial）、計分板（match_boards，rk＝積分賽代碼）、積分（ranked_matches）。
--   三筆都到了才加，所以三邊都掛；兩筆同時寫、互相看不到的話會漏加 → 用比賽代碼排隊，後到的一定看得到先到的
create or replace function public.credit_ranked(p_match text, p_user uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare rk text; x record; t integer;
begin
  select b.data->>'rk' into rk from public.match_boards b where b.match_id = p_match and not b.data ? 'cup';
  if rk is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('credit-rk:' || rk, 0));
  if not exists (select 1 from public.ranked_matches where id = rk) then return; end if;
  select top into t from public.credit_rules();
  for x in select r.user_id from public.match_records r join public.player_credit c on c.user_id = r.user_id and c.score < t
    where r.match_id = p_match and (p_user is null or r.user_id = p_user) and not coalesce((r.payload->>'partial')::boolean, false) order by r.user_id loop
    perform public.credit_add(x.user_id, 'ranked', p_match);
  end loop;
end; $$;
revoke all on function public.credit_ranked(text, uuid) from public, anon, authenticated;

create or replace function public.credit_on_match() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t integer; m text;
begin
  select top into t from public.credit_rules();
  if tg_table_name = 'match_records' then   -- 沒被扣過的人（幾乎所有人）到這裡就結束，不排隊
    if coalesce((new.payload->>'partial')::boolean, false) or not exists (select 1 from public.player_credit where user_id = new.user_id and score < t) then return null; end if;
    perform pg_advisory_xact_lock(hashtextextended('credit-m:' || new.match_id, 0));
    perform public.credit_ranked(new.match_id, new.user_id);
  elsif not exists (select 1 from public.player_credit where score < t) then return null;
  elsif tg_table_name = 'match_boards' then
    if new.data->>'rk' is null or new.data ? 'cup' then return null; end if;
    perform pg_advisory_xact_lock(hashtextextended('credit-m:' || new.match_id, 0));
    perform public.credit_ranked(new.match_id);
  else
    perform pg_advisory_xact_lock(hashtextextended('credit-rk:' || new.id, 0));
    for m in select b.match_id from public.match_boards b where b.created_at > now() - interval '1 hour' and b.data->>'rk' = new.id loop perform public.credit_ranked(m); end loop;
  end if;
  return null;
exception when others then raise warning '信譽分數：比賽沒算成 %', sqlerrm; return null;   -- 不能害戰績、積分寫不進去
end; $$;
revoke all on function public.credit_on_match() from public, anon, authenticated;
drop trigger if exists credit_on_match on public.match_records;
create trigger credit_on_match after insert on public.match_records for each row execute function public.credit_on_match();
drop trigger if exists credit_on_match on public.match_boards;
create trigger credit_on_match after insert on public.match_boards for each row execute function public.credit_on_match();
drop trigger if exists credit_on_match on public.ranked_matches;
create trigger credit_on_match after insert on public.ranked_matches for each row execute function public.credit_on_match();

-- ---------- 擋報名：報名表多一個人之前都看分數（自己加入、隊長報名、替補，以後新的加人方式也一樣繞不過去） ----------
--   已經在這場名單裡的人換隊、改名單順序不擋
create or replace function public.credit_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s integer; n integer;
begin
  if exists (select 1 from public.cup_entries where cup_id = new.cup_id and user_id = new.user_id) or public.cup_is_tester(new.user_id) then return new; end if;
  s := public.credit_score(new.user_id); select need into n from public.credit_rules();
  if s < n then
    if new.user_id = auth.uid() then raise exception 'credit too low: %/%', s, n; end if;
    raise exception 'member credit too low: %', (select nickname from public.profiles where id = new.user_id);
  end if;
  return new;
end; $$;
revoke all on function public.credit_gate() from public, anon, authenticated;
drop trigger if exists credit_gate on public.cup_entries;
create trigger credit_gate before insert on public.cup_entries for each row execute function public.credit_gate();

-- ---------- 給網頁看 ----------
-- 比賽分頁：我幾分、報名要幾分（測試帳號不擋＝null）；其他照 089
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', t.on, 'sched', true, 'late', true, 'need', r.need, 'credit', case when t.on or auth.uid() is null then null else public.credit_score(auth.uid()) end)
  from public.credit_rules() r, (select public.cup_is_tester(auth.uid()) as on) t;
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

-- 個人檔案：p_nick 空＝自己。分數大家看得到（隊長要看隊員）；為什麼被扣（哪一場）只有自己看得到
create or replace function public.credit_of(p_nick text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  target := public.match_target(p_nick);
  return jsonb_build_object('score', public.credit_score(target), 'need', (select need from public.credit_rules()))
    || case when target = uid then jsonb_build_object('log', coalesce((select jsonb_agg(jsonb_build_object('d', x.delta, 'name', x.name, 'at', x.created_at) order by x.created_at desc) from (
      select l.delta, c.name, l.created_at from public.credit_log l left join public.cups c on c.id::text = l.ref where l.user_id = uid and l.kind = 'noshow' and l.delta <> 0 order by l.created_at desc limit 3) x), '[]'::jsonb)) else '{}'::jsonb end;
end; $$;
revoke all on function public.credit_of(text) from public, anon;
grant execute on function public.credit_of(text) to authenticated;

-- 隊長選人（照 071，多 cr＝信譽分數，測試帳號 null）
create or replace function public.cup_team_pick(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tid uuid; r text; sl smallint;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select m.team_id, m.role into tid, r from public.team_members m where m.user_id = uid;
  if tid is null or r not in ('owner', 'vice') then raise exception 'not team manager'; end if;
  select * into c from public.cups where id = p_id;
  if not found or not public.cup_can_see(c, uid) then raise exception 'no cup'; end if;
  select slot into sl from public.cup_squads where cup_id = p_id and team_id = tid;
  return jsonb_build_object('team', (select name from public.teams where id = tid), 'slot', sl, 'need', (select need from public.credit_rules()),
    'members', coalesce((select jsonb_agg(jsonb_build_object('u', m.user_id, 'name', coalesce(p.nickname, '球友'), 'lv', public.cup_lv(m.user_id), 'role', m.role,
      'cr', case when public.cup_is_tester(m.user_id) then null else public.credit_score(m.user_id) end,
      'pick', (select x.k from (select e.user_id, row_number() over (order by e.created_at) k from public.cup_entries e where e.cup_id = p_id and e.team = sl) x where x.user_id = m.user_id),
      'other', exists (select 1 from public.cup_entries e where e.cup_id = p_id and e.user_id = m.user_id and e.team is distinct from sl))
      order by (m.role = 'owner') desc, (m.role = 'vice') desc, m.joined_at) from public.team_members m left join public.profiles p on p.id = m.user_id where m.team_id = tid), '[]'::jsonb));
end; $$;
revoke all on function public.cup_team_pick(bigint) from public, anon;
grant execute on function public.cup_team_pick(bigint) to authenticated;
commit;
