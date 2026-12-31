-- 100 盃賽獎品球衣＋第 1～4 名獎金＋沒報到扣 10 分（12-31 使用者「第一名-第四名獎金還沒地方設欸 球衣也都要給他們 5000 3000 2000 1000」「整隊平分」「並扣除些許信譽分數 -10」）
--   這份已經包含 099 的全部內容：099 還沒貼的不用貼，貼過的也可以再貼這份。
--   一、球衣：主辦選「前 4 名獎品」，打完自動發給前 4 名的隊裡有報到的人（替補也有）。
--   二、獎金：一個名次一筆，是整隊的總額，由那隊有報到的真人平分，零頭捨去；沒報到的人、電腦不發。跟球衣同時發，同一場同一個人只發一次；取消不發。
--       沒打季軍戰＝準決賽輸的兩隊並列，第 3、4 名的獎金加起來各拿一半。只有測試帳號能設，每名最多 10000。
--   三、信譽分數：報名了沒報到，從「直接剩 60」改成「扣 10 分」（最低 0）；90 分才能報名、打完一場積分賽加 1 分照舊。以前扣過的不重算。
--   網頁先上、後上都沒關係；不用換台北。在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 087、091、097。
--   貼過這份之後，不要再貼 087、089、091、097、099（會把這裡改的蓋掉）。以後改 cup_card、cup_me、credit_rules、credit_add 要從這份改起。
begin;

-- ★ 信譽分數的規則都在這一行：最高（也是一開始）、報名盃賽要幾分、沒報到扣幾分、打完一場積分賽加幾分
drop function if exists public.credit_rules();
create function public.credit_rules() returns table (top integer, need integer, noshow integer, ranked integer)
language sql immutable set search_path = '' as $$ select 100, 90, 10, 1 $$;
revoke all on function public.credit_rules() from public, anon, authenticated;

-- 算一次（照 091）：noshow＝扣 10（最低 0，已經 0 分也記一筆）、ranked＝加 1。這次有記到才回 true（同一場算過了、滿分再加＝false）
create or replace function public.credit_add(p_user uuid, p_kind text, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare cur integer; nxt integer; t integer; k integer; g integer;
begin
  select top, noshow, ranked into t, k, g from public.credit_rules();
  if p_kind = 'ranked' and not exists (select 1 from public.player_credit where user_id = p_user and score < t) then return false; end if;
  insert into public.player_credit(user_id, score) values (p_user, t) on conflict (user_id) do nothing;
  select score into cur from public.player_credit where user_id = p_user for update;
  nxt := case when p_kind = 'noshow' then greatest(0, least(cur, t) - k) else least(t, cur + g) end;
  if p_kind = 'ranked' and nxt = cur then return false; end if;
  insert into public.credit_log(user_id, kind, ref, delta, score) values (p_user, p_kind, p_ref, nxt - cur, nxt) on conflict do nothing;
  if not found then return false; end if;
  update public.player_credit set score = nxt, updated_at = now() where user_id = p_user;
  return true;
end; $$;
revoke all on function public.credit_add(uuid, text, text) from public, anon, authenticated;

-- 獎金：設在盃賽上（第 1～4 名，整隊的總額）；發過的記一張表，防止重發
alter table public.cups add column if not exists prize integer[];
alter table public.cups drop constraint if exists cups_prize_check;
alter table public.cups add constraint cups_prize_check check (prize is null or (cardinality(prize) = 4 and array_position(prize, null) is null and 0 <= all (prize) and 10000 >= all (prize)));
create table if not exists public.cup_prizes (
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  place smallint not null,
  coins integer not null check (coins > 0),
  at timestamptz not null default now(),
  primary key (cup_id, user_id)
);
alter table public.cup_prizes enable row level security;
revoke all on public.cup_prizes from public, anon, authenticated;

create table if not exists public.cup_gifts (
  user_id uuid not null references auth.users(id) on delete cascade,
  gift text not null check (gift in ('tee2027')),
  cup_id bigint references public.cups(id) on delete set null,
  at timestamptz not null default now(),
  primary key (user_id, gift)
);
create index if not exists cup_gifts_cup on public.cup_gifts(cup_id);
alter table public.cup_gifts enable row level security;
revoke all on public.cup_gifts from public, anon, authenticated;

alter table public.cups add column if not exists gift text;
alter table public.cups drop constraint if exists cups_gift_check;
alter table public.cups add constraint cups_gift_check check (gift in ('tee2027'));

-- 我有的東西（照 087，多盃賽獎品）：登入時 my_looks 會一起帶回網頁
create or replace function public.shop_mine(uid uuid) returns text[]
language sql stable set search_path = '' as $$ select coalesce(array_agg(x.item order by x.item), '{}') from (select item from public.shop_owned where user_id = uid union select gift from public.cup_gifts where user_id = uid) x $$;

-- 網頁看到 gift 才畫「前 4 名獎品」、看到 prize 才畫獎金那四格（只有測試帳號能設）、noshow＝沒報到扣幾分
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', t.on, 'sched', true, 'late', true, 'size', true, 'gift', true, 'prize', t.on, 'need', r.need, 'noshow', r.noshow, 'credit', case when t.on or auth.uid() is null then null else public.credit_score(auth.uid()) end)
  from public.credit_rules() r, (select public.cup_is_tester(auth.uid()) as on) t;
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

-- 卡片（照 097，多 gift、prize 四個名次的整隊獎金、won 我分到幾枚）
create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'trophy', c.trophy, 'about', c.about, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'size', c.size, 'gift', c.gift, 'prize', c.prize, 'won', (select w.coins from public.cup_prizes w where w.cup_id = c.id and w.user_id = uid), 'roster', c.roster, 'mode', c.mode, 'team_fee', c.team_fee,
    'format', c.format, 'third', c.third, 'best_final', c.best_final, 'draw', c.draw, 'courts', c.courts, 'rest_min', c.rest_min, 'wait_min', c.wait_min,
    'plan', c.plan, 'notice', c.notice, 'max_lv', c.max_lv, 'locked', c.code is not null, 'code', case when c.code is not null and public.cup_can_run(c.id, uid) then c.code end, 'ended_at', c.ended_at,
    'n', (select count(*) from public.cup_entries e where e.cup_id = c.id) + (select count(*) from public.cup_fakes f where f.cup_id = c.id),
    'nteams', (select count(distinct x.team) from (select e.team from public.cup_entries e where e.cup_id = c.id union select f.team from public.cup_fakes f where f.cup_id = c.id
      union select s.slot from public.cup_squads s where s.cup_id = c.id) x),
    'hosts', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.nickname, '球友'), 'ok', h.accepted_at is not null, 'lead', h.user_id = c.host) order by h.user_id is distinct from c.host, p.nickname)
      from public.cup_hosts h left join public.profiles p on p.id = h.user_id where h.cup_id = c.id), '[]'::jsonb),
    'host', (select case when h.accepted_at is null then 'ask' when h.user_id = c.host then 'lead' else 'co' end from public.cup_hosts h where h.cup_id = c.id and h.user_id = uid),
    'me', (select jsonb_build_object('team', e.team, 'checked', e.checked_at is not null) from public.cup_entries e where e.cup_id = c.id and e.user_id = uid),
    'cap', (select jsonb_build_object('name', t.name, 'slot', s.slot) from public.team_members m join public.teams t on t.id = m.team_id
      left join public.cup_squads s on s.cup_id = c.id and s.team_id = m.team_id where m.user_id = uid and m.role in ('owner', 'vice'))
  );
$$;
revoke all on function public.cup_card(public.cups, uuid) from public, anon, authenticated;

-- 主辦選獎品；空的＝不送。打完或取消就不能改
create or replace function public.cup_gift(p_id bigint, p_gift text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; g text := nullif(btrim(coalesce(p_gift, '')), '');
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'cup not found'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not a host'; end if;
  if c.status not in ('draft', 'open', 'drawn', 'playing') then raise exception 'cup closed'; end if;
  if g is not null and g not in ('tee2027') then raise exception 'bad gift'; end if;
  if g is distinct from c.gift then update public.cups set gift = g where id = p_id returning * into c; end if;
  return public.cup_card(c, uid);
end; $$;
revoke all on function public.cup_gift(bigint, text) from public, anon;
grant execute on function public.cup_gift(bigint, text) to authenticated;

-- 前 4 名是哪幾隊（賽程跟 js/cup-rules.js 同一份資料）
--   有淘汰賽＝打進準決賽的隊；只有一場決賽＝那兩隊；全部互打＝名次表前 4（勝場、得失局、得失分、對戰、抽籤順序；退賽的不算）
create or replace function public.cup_top4(br jsonb) returns integer[]
language plpgsql immutable set search_path = '' as $$
declare r integer := coalesce(jsonb_array_length(br->'rounds'), 0); out integer[]; need numeric := (coalesce((br->>'bo')::int, 1) + 1) / 2.0;
begin
  if r > 0 then
    select array_agg(distinct v.t::int) into out from jsonb_array_elements(br->'rounds'->greatest(r - 2, 0)) m, lateral (values (m->>'a'), (m->>'b')) v(t) where v.t ~ '^[0-9]+$';
    return coalesce(out, '{}');
  end if;
  with t as (select v.value::int as t, v.ordinality as k from jsonb_array_elements_text(br->'groups'->0) with ordinality v where not coalesce(br->'wd', '[]'::jsonb) @> v.value::jsonb),
  g as (select (m->>'a')::int as a, (m->>'b')::int as b, (m->>'w')::int as w,
      case when coalesce((m->>'ff') not in ('false', '0'), false) or (coalesce((m->>'adj') not in ('false', '0'), false) and jsonb_typeof(m->'sets') is distinct from 'array') then need * case when m->>'w' = m->>'a' then 1 else -1 end
        when jsonb_typeof(m->'sets') = 'array' and (m->'sets'->>0)::int <> (m->'sets'->>1)::int then (m->'sets'->>0)::int - (m->'sets'->>1)::int
        else case when m->>'w' = m->>'a' then 1 else -1 end end as sd,
      case when jsonb_typeof(m->'log') = 'array' and jsonb_array_length(m->'log') > 0 then (select sum((x->>0)::int - (x->>1)::int) from jsonb_array_elements(m->'log') x)
        when jsonb_typeof(m->'sc') = 'array' and coalesce((br->>'bo')::int, 1) <= 1 then (m->'sc'->>0)::int - (m->'sc'->>1)::int else 0 end as pd
    from jsonb_array_elements(br->'pre') p, jsonb_array_elements(p) m where m->>'st' = 'done'),
  s as (select t.t, t.k, coalesce(sum((g.w = t.t)::int), 0) as w, coalesce(sum(case when g.a = t.t then g.sd else -g.sd end), 0) as sd, coalesce(sum(case when g.a = t.t then g.pd else -g.pd end), 0) as pd
    from t left join g on t.t in (g.a, g.b) group by t.t, t.k),
  o as (select s.*, (select count(*) from s z join g on g.w = s.t and z.t in (g.a, g.b) where z.t <> s.t and (z.w, z.sd, z.pd) = (s.w, s.sd, s.pd)) as h from s)
  select array_agg(q.t) into out from (select o.t from o order by o.w desc, o.sd desc, o.pd desc, o.h desc, o.k limit 4) q;
  return coalesce(out, '{}');
end; $$;
revoke all on function public.cup_top4(jsonb) from public, anon, authenticated;

-- 發獎品：前 4 名的隊裡有報到的真人。可以重複執行，有的人不會再發
create or replace function public.cup_give(p_id bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer;
begin
  select * into c from public.cups where id = p_id;
  if not found or c.status <> 'done' or c.gift is null or c.bracket is null then return 0; end if;
  insert into public.cup_gifts(user_id, gift, cup_id) select e.user_id, c.gift, c.id from public.cup_entries e
    where e.cup_id = c.id and e.checked_at is not null and e.team = any(public.cup_top4(c.bracket)) on conflict do nothing;
  get diagnostics n = row_count; return n;
end; $$;
revoke all on function public.cup_give(bigint) from public, anon, authenticated;

create or replace function public.cup_give_on_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cup_give(new.id); return null;
exception when others then raise warning '盃賽獎品：% 沒發成 %', new.id, sqlerrm; return null;   -- 發不成也不能害盃賽結算失敗；可以再執行一次 cup_give(編號)
end; $$;
revoke all on function public.cup_give_on_done() from public, anon, authenticated;
drop trigger if exists cup_give_on_done on public.cups;
create trigger cup_give_on_done after update of status on public.cups for each row when (new.status = 'done' and old.status <> 'done' and new.gift is not null) execute function public.cup_give_on_done();

-- ---------- 獎金 ----------
-- 主辦設第 1～4 名獎金；都是 0＝沒有獎金。只有測試帳號；打完或取消就不能改
create or replace function public.cup_prize(p_id bigint, p_prize integer[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; g integer[] := p_prize;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'cup not found'; end if;
  if not public.cup_is_tester(uid) then raise exception 'testers only'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not a host'; end if;
  if c.status not in ('draft', 'open', 'drawn', 'playing') then raise exception 'cup closed'; end if;
  if g is not null and (cardinality(g) <> 4 or array_position(g, null) is not null or not (0 <= all (g) and 10000 >= all (g))) then raise exception 'bad prize'; end if;
  if g is not null and 0 = all (g) then g := null; end if;
  if g is distinct from c.prize then update public.cups set prize = g where id = p_id returning * into c; end if;
  return public.cup_card(c, uid);
end; $$;
revoke all on function public.cup_prize(bigint, integer[]) from public, anon;
grant execute on function public.cup_prize(bigint, integer[]) to authenticated;

-- 哪一隊第幾名（lo～hi；並列＝3～4）。賽程跟 js/cup-rules.js 同一份資料
create or replace function public.cup_places(br jsonb) returns table (team integer, lo integer, hi integer)
language plpgsql immutable set search_path = '' as $$
declare r integer := coalesce(jsonb_array_length(br->'rounds'), 0); f jsonb; th jsonb := br->'third'; x integer[];
begin
  if r = 0 then return query select v.t, v.k::int, v.k::int from unnest(public.cup_top4(br)) with ordinality v(t, k); return; end if;
  f := br->'rounds'->(r - 1)->0;
  if f->>'st' is distinct from 'done' or f->>'w' is null then return; end if;
  return query select v.t::int, case when v.t = f->>'w' then 1 else 2 end, case when v.t = f->>'w' then 1 else 2 end from (values (f->>'a'), (f->>'b')) v(t) where v.t ~ '^[0-9]+$';
  if r < 2 then return; end if;
  if jsonb_typeof(th) = 'object' then
    if th->>'w' is null then return; end if;
    return query select v.t::int, case when v.t = th->>'w' then 3 else 4 end, case when v.t = th->>'w' then 3 else 4 end from (values (th->>'a'), (th->>'b')) v(t) where v.t ~ '^[0-9]+$';
    return;
  end if;
  select array_agg(v.t::int) into x from jsonb_array_elements(br->'rounds'->(r - 2)) m, lateral (values (m->>'a'), (m->>'b')) v(t) where m->>'st' = 'done' and v.t ~ '^[0-9]+$' and v.t is distinct from m->>'w';
  return query select v.t, 3, 2 + cardinality(x) from unnest(x) v(t);   -- 沒打季軍戰：輸的兩隊並列 3～4；只有一隊輸（3 隊的比賽）＝第 3
end; $$;
revoke all on function public.cup_places(jsonb) from public, anon, authenticated;

-- 發獎金：可以重複執行，發過的人不會再發。金幣跟盃賽退費同一種寫法（直接加，同一個交易裡記一筆）
create or replace function public.cup_prize_pay(p_id bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer;
begin
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'done' or c.prize is null or c.bracket is null then return 0; end if;
  insert into public.player_progress(user_id) select e.user_id from public.cup_entries e where e.cup_id = p_id and e.checked_at is not null on conflict (user_id) do nothing;   -- 沒有存檔那一列的人先補一列，不然加不進去又被記成領過
  with who as (select e.user_id, e.team, count(*) over (partition by e.team) as cnt from public.cup_entries e where e.cup_id = p_id and e.checked_at is not null),
  share as (select w.user_id, p.lo, (select sum(c.prize[i]) from generate_series(p.lo, p.hi) i) / (p.hi - p.lo + 1) / w.cnt as amt from public.cup_places(c.bracket) p join who w on w.team = p.team),
  paid as (insert into public.cup_prizes(cup_id, user_id, place, coins) select p_id, s.user_id, s.lo, s.amt from share s where s.amt > 0 on conflict do nothing returning user_id, coins)
  update public.player_progress g set coins = g.coins + paid.coins, updated_at = now() from paid where g.user_id = paid.user_id;
  get diagnostics n = row_count; return n;
end; $$;
revoke all on function public.cup_prize_pay(bigint) from public, anon, authenticated;

create or replace function public.cup_prize_on_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cup_prize_pay(new.id); return null;
exception when others then raise warning '盃賽獎金：% 沒發成 %', new.id, sqlerrm; return null;   -- 發不成也不能害盃賽結算失敗；可以再執行一次 cup_prize_pay(編號)
end; $$;
revoke all on function public.cup_prize_on_done() from public, anon, authenticated;
drop trigger if exists cup_prize_on_done on public.cups;
create trigger cup_prize_on_done after update of status on public.cups for each row when (new.status = 'done' and old.status <> 'done' and new.prize is not null) execute function public.cup_prize_on_done();

commit;
