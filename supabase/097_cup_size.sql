-- 097 盃賽可以選幾人制：2 對 2、4 對 4、6 對 6（12-30 使用者「盃賽是不是要可以選2vs2 4vs4 6vs6」「想要在元旦辦一個4vs4的比賽」）
--   size＝上場幾人；每隊最多 size～size+2 人（多的是替補）；每隊至少報到 1～size 人；有人報名後不能改幾人制。以前辦的都是 6 對 6，照舊
--   先後：台北先換好（舊的台北不認得 size，會照 6 對 6 開）才貼這份；網頁先上沒關係，沒貼之前表單不會出現「幾人制」
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 081、091。
--   以後改 cup_host、cup_edit、cup_card、cup_me 要從這份改起
begin;

alter table public.cups add column if not exists size smallint not null default 6;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cups_size_check') then alter table public.cups add constraint cups_size_check check (size in (2, 4, 6)); end if;
end $$;
alter table public.cups drop constraint if exists cups_roster_check;
alter table public.cups add constraint cups_roster_check check (roster between size and size + 2);

-- 網頁看到 size 才畫「幾人制」（照 091）
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', t.on, 'sched', true, 'late', true, 'size', true, 'need', r.need, 'credit', case when t.on or auth.uid() is null then null else public.credit_score(auth.uid()) end)
  from public.credit_rules() r, (select public.cup_is_tester(auth.uid()) as on) t;
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

-- 卡片（照 081，多 size）
create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'trophy', c.trophy, 'about', c.about, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'size', c.size, 'roster', c.roster, 'mode', c.mode, 'team_fee', c.team_fee,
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

-- 辦比賽（照 081，多 size）
create or replace function public.cup_host(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; ab text := btrim(coalesce(p->>'about', '')); st timestamptz := (p->>'starts_at')::timestamptz; nm text := btrim(coalesce(p->>'name', ''));
  tt text := btrim(coalesce(nullif(btrim(p->>'title'), ''), btrim(coalesce(p->>'name', '')) || '冠軍')); co uuid[] := '{}'; n text; who uuid; me text;
  tester boolean; lv integer := coalesce((p->>'min_lv')::int, 5); tr text := coalesce(nullif(p->>'trophy', ''), 'cup');
  sz integer := coalesce((p->>'size')::int, 6); ro integer := coalesce((p->>'roster')::int, coalesce((p->>'size')::int, 6) + 2); md text := coalesce(nullif(p->>'mode', ''), 'solo'); tf integer := coalesce((p->>'team_fee')::int, 0);
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  if not tester then raise exception 'testers only'; end if;   -- 063：目前只有測試帳號可以辦比賽（下面一般玩家的規則留著，之後開放時拿掉這行）
  if not tester and public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if lv not between 1 and 100 then raise exception 'bad level'; end if;
  if tr not in ('cup', 'ball') then raise exception 'bad trophy'; end if;
  if sz not in (2, 4, 6) then raise exception 'bad size'; end if;
  if ro not between sz and sz + 2 then raise exception 'bad roster'; end if;
  if coalesce((p->>'min_humans')::int, least(3, sz)) not between 1 and sz then raise exception 'bad min'; end if;
  if md not in ('solo', 'team') then raise exception 'bad mode'; end if;
  if tf not between 0 and 3000 then raise exception 'bad fee'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  if char_length(ab) > 200 then raise exception 'bad about'; end if;
  if public.vb_bad_name(ab) then raise exception 'bad words'; end if;
  if st is null or st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '30 days' then raise exception 'bad start'; end if;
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
  insert into public.cups(name, starts_at, signup_until, score_to, best_of, max_teams, min_humans, fee, title, host, status, min_lv, trophy, about, roster, mode, team_fee, size)
    values (nm, st, st - interval '5 minutes', coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3), coalesce((p->>'max_teams')::int, 8),
      coalesce((p->>'min_humans')::int, least(3, sz)), case when md = 'team' then 0 else coalesce((p->>'fee')::int, 0) end, tt, uid, case when cardinality(co) = 0 then 'open' else 'draft' end, lv, tr, ab,
      ro, md, case when md = 'team' then tf else 0 end, sz)
    returning * into c;
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values (c.id, uid, now(), case when tester then 0 else 334 end);
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) select c.id, x, null, 0 from unnest(co) x;
  c := public.cup_extra(c.id, p);
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host(jsonb) from public, anon;
grant execute on function public.cup_host(jsonb) to authenticated;

-- 改設定（照 081，多 size）
create or replace function public.cup_edit(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tester boolean; ab text;
  nm text; tt text; st timestamptz; mt integer; fe integer; lv integer; tr text; ro integer; sz integer; mh integer; md text; tf integer; any_in boolean;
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
  if st <> c.starts_at and (st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '30 days') then raise exception 'bad start'; end if;
  mt := coalesce((p->>'max_teams')::int, c.max_teams);
  if mt not between 2 and 16 then raise exception 'bad teams'; end if;
  if exists (select 1 from public.cup_entries where cup_id = p_id and team >= mt) or exists (select 1 from public.cup_squads where cup_id = p_id and slot >= mt)
    or exists (select 1 from public.cup_fakes where cup_id = p_id and team >= mt) then raise exception 'teams in use'; end if;
  md := coalesce(nullif(p->>'mode', ''), c.mode);
  if md not in ('solo', 'team') then raise exception 'bad mode'; end if;
  if md <> c.mode and any_in then raise exception 'mode locked'; end if;
  sz := coalesce((p->>'size')::int, c.size);
  if sz not in (2, 4, 6) then raise exception 'bad size'; end if;
  if sz <> c.size and any_in then raise exception 'size locked'; end if;   -- 有人報名後不能改幾人制
  ro := coalesce((p->>'roster')::int, sz + c.roster - c.size);
  if ro not between sz and sz + 2 then raise exception 'bad roster'; end if;
  if ro < c.roster and exists (select 1 from (select e.team from public.cup_entries e where e.cup_id = p_id union all select f.team from public.cup_fakes f where f.cup_id = p_id) x
    group by x.team having count(*) > ro) then raise exception 'roster in use'; end if;
  mh := coalesce((p->>'min_humans')::int, least(c.min_humans, sz));
  if mh not between 1 and sz then raise exception 'bad min'; end if;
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
  update public.cups set name = nm, title = tt, starts_at = st, signup_until = st - greatest(c.starts_at - c.signup_until, interval '5 minutes'), max_teams = mt, fee = fe, min_lv = lv, trophy = tr, about = ab,
    size = sz, roster = ro, mode = md, team_fee = tf,
    score_to = coalesce((p->>'score_to')::int, score_to), best_of = coalesce((p->>'best_of')::int, best_of), min_humans = mh
    where id = p_id;
  c := public.cup_extra(p_id, p);
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_edit(bigint, jsonb) from public, anon;
grant execute on function public.cup_edit(bigint, jsonb) to authenticated;

commit;
