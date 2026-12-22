-- 071 辦比賽：球隊報名、每隊最多 6～8 人（多的當替補）、開賽前照報名順序遞補
--   12-22 使用者「用球隊名義報名、替補球員 要做 然後還有每隊可以報7-8個這種功能 然後如果前面報的人沒報到就會再開賽前遞補上去後面的人」
--   使用者選的規則：
--     ・主辦辦比賽時選一種：個人賽（大家點 A、B、C 隊加入，跟以前一樣）／球隊賽（只有球隊能報，賽程表寫隊名）
--     ・一隊最多幾人主辦選 6／7／8（上場固定 6 人，多的是替補）
--     ・球隊報名：隊長或副隊長從自己球隊的隊員裡勾人（照勾的順序排），報名費隊長一次付一筆（主辦設定 0～3000）；被勾的人自己還是要報到
--   遞補：每隊照報名順序（個人賽＝加入先後、球隊賽＝隊長勾的順序）排，報到截止時有報到的前 6 位上場、後面有報到的是替補，沒報到的不算
--     （台北 server/shared/cup.mjs 開房時分上場／替補；這裡只要名單照順序）
--   退費：取消全退（個人報名費退本人、球隊報名費退付錢的隊長）；球隊自己退出（報到截止前）退隊長；決賽打完球隊報名費一樣算進給主辦的錢
--   要先執行過 058～070。在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。
begin;

alter table public.cups add column if not exists roster smallint not null default 6;      -- 一隊最多幾人（6～8，舊的比賽都是 6）
alter table public.cups add column if not exists mode text not null default 'solo';        -- solo 個人賽／team 球隊賽
alter table public.cups add column if not exists team_fee integer not null default 0;      -- 球隊報名費（隊長付，0～3000）
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cups_roster_check') then alter table public.cups add constraint cups_roster_check check (roster between 6 and 8); end if;
  if not exists (select 1 from pg_constraint where conname = 'cups_mode_check') then alter table public.cups add constraint cups_mode_check check (mode in ('solo', 'team')); end if;
  if not exists (select 1 from pg_constraint where conname = 'cups_team_fee_check') then alter table public.cups add constraint cups_team_fee_check check (team_fee between 0 and 3000); end if;
end $$;

-- 報名的球隊：第幾隊（slot＝賽程表上的隊伍代號 0～15）是哪一支球隊、誰付的報名費
create table if not exists public.cup_squads (
  cup_id bigint not null references public.cups(id) on delete cascade,
  slot smallint not null check (slot between 0 and 15),
  team_id uuid references public.teams(id) on delete set null,      -- null＝測試員的假球隊
  name text not null check (char_length(name) between 1 and 12),   -- 報名當下的隊名（之後球隊改名不影響賽程表）
  captain uuid references auth.users(id) on delete set null,        -- 付報名費的人（退費退給他）
  paid integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (cup_id, slot)
);
create unique index if not exists cup_squads_team on public.cup_squads(cup_id, team_id);
alter table public.cup_squads enable row level security;
revoke all on public.cup_squads from public, anon, authenticated;
drop trigger if exists cup_ver on public.cup_squads;
create trigger cup_ver after insert or update or delete on public.cup_squads for each row execute function public.cup_ver_child();

-- 卡片：多帶 roster、mode、team_fee；cap＝我是球隊隊長／副隊長時我的球隊（球隊賽報名用，slot＝已經報了第幾隊）
create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'trophy', c.trophy, 'about', c.about, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'roster', c.roster, 'mode', c.mode, 'team_fee', c.team_fee,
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

-- 點進一場：多帶 squads（第幾隊是哪支球隊）
create or replace function public.cup_view(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.cup_card(c, uid) || jsonb_build_object('bracket', c.bracket,
    'teams', coalesce((select jsonb_agg(jsonb_build_object('t', x.team, 'names', x.names) order by x.team) from (
      select y.team, jsonb_agg(y.o order by y.k, y.at) names from (
        select e.team, 0 k, e.created_at at, jsonb_build_object('name', coalesce(p.nickname, '球友'), 'checked', e.checked_at is not null, 'me', e.user_id = uid, 'look', p.appearance) o
          from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = c.id
        union all
        select f.team, 1, f.created_at, jsonb_build_object('name', f.name, 'checked', true, 'me', false, 'fake', true)
          from public.cup_fakes f where f.cup_id = c.id) y group by y.team) x), '[]'::jsonb),
    'squads', coalesce((select jsonb_agg(jsonb_build_object('t', s.slot, 'name', s.name) order by s.slot) from public.cup_squads s where s.cup_id = c.id), '[]'::jsonb));
$$;
revoke all on function public.cup_view(public.cups, uuid) from public, anon, authenticated;

-- 台北名單：多帶 sq（球隊賽的隊名，個人賽沒有）
create or replace function public.cup_server_entries(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.o order by x.k, x.at), '[]'::jsonb) from (
    select 0 k, e.created_at at, jsonb_build_object('u', e.user_id, 'name', coalesce(p.nickname, '球友'), 'team', e.team, 'at', e.created_at, 'checked', e.checked_at is not null, 'look', p.appearance, 'sq', s.name) o
      from public.cup_entries e left join public.profiles p on p.id = e.user_id left join public.cup_squads s on s.cup_id = e.cup_id and s.slot = e.team where e.cup_id = p_id
    union all
    select 1, f.created_at, jsonb_build_object('u', null, 'name', f.name, 'team', f.team, 'at', f.created_at, 'checked', true, 'fake', true, 'sq', s.name)
      from public.cup_fakes f left join public.cup_squads s on s.cup_id = f.cup_id and s.slot = f.team where f.cup_id = p_id) x;
$$;
revoke all on function public.cup_server_entries(bigint) from public, anon, authenticated;
grant execute on function public.cup_server_entries(bigint) to service_role;

-- 辦比賽：多收 roster（6／7／8，沒送＝8）、mode（solo／team）、team_fee（0～3000）
create or replace function public.cup_host(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; ab text := btrim(coalesce(p->>'about', '')); st timestamptz := (p->>'starts_at')::timestamptz; nm text := btrim(coalesce(p->>'name', ''));
  tt text := btrim(coalesce(nullif(btrim(p->>'title'), ''), btrim(coalesce(p->>'name', '')) || '冠軍')); co uuid[] := '{}'; n text; who uuid; me text;
  tester boolean; lv integer := coalesce((p->>'min_lv')::int, 5); tr text := coalesce(nullif(p->>'trophy', ''), 'cup');
  ro integer := coalesce((p->>'roster')::int, 8); md text := coalesce(nullif(p->>'mode', ''), 'solo'); tf integer := coalesce((p->>'team_fee')::int, 0);
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  if not tester then raise exception 'testers only'; end if;   -- 063：目前只有測試帳號可以辦比賽（下面一般玩家的規則留著，之後開放時拿掉這行）
  if not tester and public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if lv not between 1 and 100 then raise exception 'bad level'; end if;
  if tr not in ('cup', 'ball') then raise exception 'bad trophy'; end if;
  if ro not between 6 and 8 then raise exception 'bad roster'; end if;
  if md not in ('solo', 'team') then raise exception 'bad mode'; end if;
  if tf not between 0 and 3000 then raise exception 'bad fee'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  if char_length(ab) > 200 then raise exception 'bad about'; end if;
  if public.vb_bad_name(ab) then raise exception 'bad words'; end if;
  if st is null or st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '7 days' then raise exception 'bad start'; end if;
  if not tester and exists (select 1 from public.cup_hosts h join public.cups x on x.id = h.cup_id where h.user_id = uid and x.status in ('draft', 'open', 'drawn', 'playing')) then raise exception 'already hosting'; end if;
  if jsonb_typeof(coalesce(p->'co', '[]'::jsonb)) <> 'array' or (not tester and jsonb_array_length(p->'co') <> 2) then raise exception 'need two co-hosts'; end if;
  select nickname into me from public.profiles where id = uid;
  for n in select btrim(x) from jsonb_array_elements_text(coalesce(p->'co', '[]'::jsonb)) x loop
    if tester and (n = '' or n = me) then continue; end if;
    select p2.id into who from public.profiles p2 where p2.nickname = n and p2.id <> uid and not (p2.id = any(co)) limit 1;
    if who is null then raise exception 'co-host not found: %', n; end if;
    if public.cup_lv(who) < 10 and not public.cup_is_tester(who) then raise exception 'co-host level too low: %', n; end if;
    co := co || who;
  end loop;
  if not tester then perform public.cup_pay(uid, 334); end if;
  insert into public.cups(name, starts_at, signup_until, score_to, best_of, max_teams, min_humans, fee, title, host, status, min_lv, trophy, about, roster, mode, team_fee)
    values (nm, st, st - interval '5 minutes', coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3), coalesce((p->>'max_teams')::int, 8),
      coalesce((p->>'min_humans')::int, 3), case when md = 'team' then 0 else coalesce((p->>'fee')::int, 0) end, tt, uid, case when cardinality(co) = 0 then 'open' else 'draft' end, lv, tr, ab,
      ro, md, case when md = 'team' then tf else 0 end)
    returning * into c;
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values (c.id, uid, now(), case when tester then 0 else 334 end);
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) select c.id, x, null, 0 from unnest(co) x;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host(jsonb) from public, anon;
grant execute on function public.cup_host(jsonb) to authenticated;

-- 改設定：多收 roster（不能少於現在人最多那隊）、mode（還沒人報名才能換）、team_fee（有球隊報名就鎖）
create or replace function public.cup_edit(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tester boolean; ab text;
  nm text; tt text; st timestamptz; mt integer; fe integer; lv integer; tr text; ro integer; md text; tf integer; any_in boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or not exists (select 1 from public.cup_hosts where cup_id = p_id and user_id = uid and accepted_at is not null) then raise exception 'not host'; end if;
  if c.status not in ('draft', 'open') or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  tester := public.cup_is_tester(uid);
  any_in := exists (select 1 from public.cup_entries where cup_id = p_id) or exists (select 1 from public.cup_fakes where cup_id = p_id) or exists (select 1 from public.cup_squads where cup_id = p_id);
  nm := coalesce(btrim(p->>'name'), c.name);
  tt := case when p ? 'title' then coalesce(nullif(btrim(p->>'title'), ''), nm || '冠軍') else c.title end;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  ab := case when p ? 'about' then btrim(coalesce(p->>'about', '')) else c.about end;
  if char_length(ab) > 200 then raise exception 'bad about'; end if;
  if public.vb_bad_name(ab) then raise exception 'bad words'; end if;
  st := coalesce((p->>'starts_at')::timestamptz, c.starts_at);
  if st <> c.starts_at and (st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '7 days') then raise exception 'bad start'; end if;
  mt := coalesce((p->>'max_teams')::int, c.max_teams);
  if mt not between 2 and 16 then raise exception 'bad teams'; end if;
  if exists (select 1 from public.cup_entries where cup_id = p_id and team >= mt) or exists (select 1 from public.cup_squads where cup_id = p_id and slot >= mt)
    or exists (select 1 from public.cup_fakes where cup_id = p_id and team >= mt) then raise exception 'teams in use'; end if;
  md := coalesce(nullif(p->>'mode', ''), c.mode);
  if md not in ('solo', 'team') then raise exception 'bad mode'; end if;
  if md <> c.mode and any_in then raise exception 'mode locked'; end if;
  ro := coalesce((p->>'roster')::int, c.roster);
  if ro not between 6 and 8 then raise exception 'bad roster'; end if;
  if ro < c.roster and exists (select 1 from (select e.team from public.cup_entries e where e.cup_id = p_id union all select f.team from public.cup_fakes f where f.cup_id = p_id) x
    group by x.team having count(*) > ro) then raise exception 'roster in use'; end if;
  fe := case when md = 'team' then 0 else coalesce((p->>'fee')::int, c.fee) end;
  if fe not between 0 and 500 then raise exception 'bad fee'; end if;
  if fe <> c.fee and exists (select 1 from public.cup_entries where cup_id = p_id) then raise exception 'fee locked'; end if;
  tf := case when md = 'team' then coalesce((p->>'team_fee')::int, c.team_fee) else 0 end;
  if tf not between 0 and 3000 then raise exception 'bad fee'; end if;
  if tf <> c.team_fee and exists (select 1 from public.cup_squads where cup_id = p_id) then raise exception 'fee locked'; end if;
  lv := coalesce((p->>'min_lv')::int, c.min_lv);
  if lv not between 1 and 100 then raise exception 'bad level'; end if;
  if lv <> c.min_lv and not tester and exists (select 1 from public.cup_entries where cup_id = p_id) then raise exception 'level locked'; end if;
  tr := coalesce(nullif(p->>'trophy', ''), c.trophy);
  if tr not in ('cup', 'ball') then raise exception 'bad trophy'; end if;
  update public.cups set name = nm, title = tt, starts_at = st, signup_until = st - interval '5 minutes', max_teams = mt, fee = fe, min_lv = lv, trophy = tr, about = ab,
    roster = ro, mode = md, team_fee = tf,
    score_to = coalesce((p->>'score_to')::int, score_to), best_of = coalesce((p->>'best_of')::int, best_of), min_humans = coalesce((p->>'min_humans')::int, min_humans)
    where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_edit(bigint, jsonb) from public, anon;
grant execute on function public.cup_edit(bigint, jsonb) to authenticated;

-- 個人加入：一隊上限改成 roster；球隊賽不能個人加入
create or replace function public.cup_join(p_id bigint, p_team integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; cur smallint; tester boolean; fee integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if c.mode = 'team' then raise exception 'team cup'; end if;
  if now() >= c.signup_until then raise exception 'signup over'; end if;
  if p_team is null or p_team < 0 or p_team >= c.max_teams then raise exception 'bad team'; end if;
  if not tester and public.cup_lv(uid) < c.min_lv then raise exception 'level too low'; end if;
  select team into cur from public.cup_entries where cup_id = p_id and user_id = uid;
  if cur = p_team then return public.cup_view(c, uid); end if;
  if (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) + (select count(*) from public.cup_fakes where cup_id = p_id and team = p_team) >= c.roster then raise exception 'team full'; end if;
  if not tester then perform public.cup_move(p_id, uid); end if;
  if cur is null then
    fee := case when tester then 0 else c.fee end;
    perform public.cup_pay(uid, fee);
    insert into public.cup_entries(cup_id, user_id, team, paid, checked_at)
      values (p_id, uid, p_team, fee, case when now() >= c.starts_at - make_interval(mins => c.checkin_min) then now() end);
  else
    update public.cup_entries set team = p_team, created_at = now() where cup_id = p_id and user_id = uid;   -- 換隊＝排到新隊伍的最後面（遞補照順序）
  end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_join(bigint, integer) from public, anon;
grant execute on function public.cup_join(bigint, integer) to authenticated;

-- 測試員的假人：上限改成 roster；球隊賽加在沒有球隊的隊伍上＝自動開一支「假球隊」（清掉假人、隊上又沒真人就收掉）
create or replace function public.cup_fake(p_id bigint, p_team integer, p_n integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; have integer; k integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.cup_is_tester(uid) then raise exception 'not tester'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() >= c.starts_at - interval '5 minutes' then raise exception 'checkin over'; end if;
  if p_team is null or p_team < 0 or p_team >= c.max_teams then raise exception 'bad team'; end if;
  if p_n is null or p_n < 0 or p_n > 8 then raise exception 'bad n'; end if;
  if p_n = 0 then
    delete from public.cup_fakes where cup_id = p_id and team = p_team;
    delete from public.cup_squads s where s.cup_id = p_id and s.slot = p_team and s.team_id is null and not exists (select 1 from public.cup_entries e where e.cup_id = p_id and e.team = p_team);
    return public.cup_view(c, uid);
  end if;
  have := (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) + (select count(*) from public.cup_fakes where cup_id = p_id and team = p_team);
  if have + p_n > c.roster then raise exception 'team full'; end if;
  if c.mode = 'team' and not exists (select 1 from public.cup_squads where cup_id = p_id and slot = p_team) then
    insert into public.cup_squads(cup_id, slot, team_id, name, captain, paid) values (p_id, p_team, null, '假球隊' || chr(65 + p_team), null, 0);
  end if;
  k := (select count(*) from public.cup_fakes where cup_id = p_id);
  insert into public.cup_fakes(cup_id, team, name) select p_id, p_team, '假人' || (k + g) from generate_series(1, p_n) g;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_fake(bigint, integer, integer) from public, anon;
grant execute on function public.cup_fake(bigint, integer, integer) to authenticated;

-- 球隊報名畫面：我的球隊（我要是隊長／副隊長）的隊員，pick＝已經勾在這場第幾個（null＝沒勾）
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
  return jsonb_build_object('team', (select name from public.teams where id = tid), 'slot', sl,
    'members', coalesce((select jsonb_agg(jsonb_build_object('u', m.user_id, 'name', coalesce(p.nickname, '球友'), 'lv', public.cup_lv(m.user_id), 'role', m.role,
      'pick', (select x.k from (select e.user_id, row_number() over (order by e.created_at) k from public.cup_entries e where e.cup_id = p_id and e.team = sl) x where x.user_id = m.user_id),
      'other', exists (select 1 from public.cup_entries e where e.cup_id = p_id and e.user_id = m.user_id and e.team is distinct from sl))
      order by (m.role = 'owner') desc, (m.role = 'vice') desc, m.joined_at) from public.team_members m left join public.profiles p on p.id = m.user_id where m.team_id = tid), '[]'::jsonb));
end; $$;
revoke all on function public.cup_team_pick(bigint) from public, anon;
grant execute on function public.cup_team_pick(bigint) to authenticated;

-- 球隊報名／改名單：隊長或副隊長勾自己球隊的隊員（p_users 照勾的順序＝遞補順序），1～roster 人；
--   第一次報名付球隊報名費（隊長一次付）、拿最前面的空隊伍；之後再送＝換名單（拿掉的人刪掉、順序重排；已經報到的保留報到）
create or replace function public.cup_team_join(p_id bigint, p_users uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tid uuid; r text; tn text; tester boolean; sl smallint; n integer := coalesce(cardinality(p_users), 0); fee integer; k integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select m.team_id, m.role into tid, r from public.team_members m where m.user_id = uid;
  if tid is null or r not in ('owner', 'vice') then raise exception 'not team manager'; end if;
  tester := public.cup_is_tester(uid);
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if c.mode <> 'team' then raise exception 'solo cup'; end if;
  if now() >= c.signup_until then raise exception 'signup over'; end if;
  if n < 1 or n > c.roster or (select count(distinct x) from unnest(p_users) x) <> n or array_position(p_users, null) is not null then raise exception 'bad roster'; end if;
  if exists (select 1 from unnest(p_users) x where not exists (select 1 from public.team_members m where m.user_id = x and m.team_id = tid)) then raise exception 'not team member'; end if;
  if not tester and exists (select 1 from unnest(p_users) x where public.cup_lv(x) < c.min_lv) then raise exception 'member level too low'; end if;
  select slot into sl from public.cup_squads where cup_id = p_id and team_id = tid for update;
  if exists (select 1 from public.cup_entries e where e.cup_id = p_id and e.user_id = any(p_users) and e.team is distinct from sl) then raise exception 'member in other team'; end if;
  if sl is not null and (select count(*) from public.cup_fakes where cup_id = p_id and team = sl) + n > c.roster then raise exception 'team full'; end if;
  if not tester then perform public.cup_move(p_id, uid); end if;
  select name into tn from public.teams where id = tid;
  if sl is null then
    select min(g) into sl from generate_series(0, c.max_teams - 1) g
      where not exists (select 1 from public.cup_squads q where q.cup_id = p_id and q.slot = g) and not exists (select 1 from public.cup_entries e where e.cup_id = p_id and e.team = g)
        and not exists (select 1 from public.cup_fakes f where f.cup_id = p_id and f.team = g);
    if sl is null then raise exception 'cup full'; end if;
    fee := case when tester then 0 else c.team_fee end;
    perform public.cup_pay(uid, fee);
    insert into public.cup_squads(cup_id, slot, team_id, name, captain, paid) values (p_id, sl, tid, left(tn, 12), uid, fee);
  else
    update public.cup_squads set name = left(tn, 12) where cup_id = p_id and slot = sl;
  end if;
  delete from public.cup_entries where cup_id = p_id and team = sl and not (user_id = any(p_users));
  for k in 1..n loop   -- 順序：報名時間差 1 毫秒（遞補照 created_at）
    insert into public.cup_entries(cup_id, user_id, team, paid, checked_at, created_at)
      values (p_id, p_users[k], sl, 0, null, now() + make_interval(secs => k * 0.001))
      on conflict (cup_id, user_id) do update set created_at = excluded.created_at;
  end loop;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_team_join(bigint, uuid[]) from public, anon;
grant execute on function public.cup_team_join(bigint, uuid[]) to authenticated;

-- 球隊退出（報到截止前）：名單刪掉、隊長拿回報名費
create or replace function public.cup_team_leave(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tid uuid; r text; sq public.cup_squads;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select m.team_id, m.role into tid, r from public.team_members m where m.user_id = uid;
  if tid is null or r not in ('owner', 'vice') then raise exception 'not team manager'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  select * into sq from public.cup_squads where cup_id = p_id and team_id = tid for update;
  if sq.slot is null then return public.cup_view(c, uid); end if;
  if not public.cup_is_tester(uid) then perform public.cup_move(p_id, uid); end if;
  delete from public.cup_entries where cup_id = p_id and team = sq.slot;
  delete from public.cup_fakes where cup_id = p_id and team = sq.slot;
  delete from public.cup_squads where cup_id = p_id and slot = sq.slot;
  if sq.paid > 0 and sq.captain is not null then update public.player_progress set coins = coins + sq.paid, updated_at = now() where user_id = sq.captain; end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_team_leave(bigint) from public, anon;
grant execute on function public.cup_team_leave(bigint) to authenticated;

-- 取消時全退：多退球隊報名費（給付錢的隊長）
create or replace function public.cup_refund_all(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.player_progress g set coins = g.coins + e.paid, updated_at = now() from public.cup_entries e where e.cup_id = p_id and e.paid > 0 and g.user_id = e.user_id;
  update public.cup_entries set paid = 0 where cup_id = p_id and paid > 0;
  update public.player_progress g set coins = g.coins + s.paid, updated_at = now() from public.cup_squads s where s.cup_id = p_id and s.paid > 0 and g.user_id = s.captain;
  update public.cup_squads set paid = 0 where cup_id = p_id and paid > 0;
  update public.player_progress g set coins = g.coins + h.paid, updated_at = now() from public.cup_hosts h where h.cup_id = p_id and h.paid > 0 and g.user_id = h.user_id;
  update public.cup_hosts set paid = 0 where cup_id = p_id and paid > 0;
end; $$;
revoke all on function public.cup_refund_all(bigint) from public, anon, authenticated;

-- 決賽打完：球隊報名費一樣算進「給主辦（最多 3000）、超過給冠軍隊」那筆
create or replace function public.cup_finish(p_id bigint, p_bracket jsonb, p_first uuid[], p_second uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer; pot integer; nh integer; to_host integer := 0; nf integer := coalesce(array_length(p_first, 1), 0);
begin
  select * into c from public.cups where id = p_id for update;
  if not found or c.status not in ('drawn', 'playing') then return 0; end if;
  update public.cups set status = 'done', bracket = coalesce(p_bracket, bracket) where id = p_id;
  insert into public.cup_trophies(cup_id, user_id, place)
    select p_id, e.user_id, case when e.user_id = any(p_first) then 1 else 2 end from public.cup_entries e
    where e.cup_id = p_id and (e.user_id = any(p_first) or e.user_id = any(p_second))
    on conflict do nothing;
  get diagnostics n = row_count;
  update public.player_progress g set achievements = g.achievements || array['cup' || p_id], updated_at = now()
    from public.cup_entries e
    where e.cup_id = p_id and e.user_id = any(p_first) and g.user_id = e.user_id and not ('cup' || p_id) = any(g.achievements);
  select coalesce(sum(paid), 0) + coalesce((select sum(s.paid) from public.cup_squads s where s.cup_id = p_id), 0) into pot from public.cup_entries where cup_id = p_id;
  select count(*) into nh from public.cup_hosts where cup_id = p_id and accepted_at is not null;
  if nh > 0 then
    to_host := least(pot, 3000);
    update public.player_progress g set coins = g.coins + to_host / nh, updated_at = now() from public.cup_hosts h
      where h.cup_id = p_id and h.accepted_at is not null and g.user_id = h.user_id;
  end if;
  if pot - to_host > 0 and nf > 0 then
    update public.player_progress g set coins = g.coins + (pot - to_host) / nf, updated_at = now() where g.user_id = any(p_first);
  end if;
  update public.cup_entries set paid = 0 where cup_id = p_id and paid > 0;
  update public.cup_squads set paid = 0 where cup_id = p_id and paid > 0;
  update public.cup_hosts set paid = 0 where cup_id = p_id and paid > 0;
  return n;
end; $$;
revoke all on function public.cup_finish(bigint, jsonb, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.cup_finish(bigint, jsonb, uuid[], uuid[]) to service_role;

commit;
