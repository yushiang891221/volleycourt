-- 068 辦比賽：比賽說明（12-21 使用者「加一個舉辦項目說明(例如可以說這個比賽是為了什麼目的之類)」）
--   cups 多一欄 about（選填、200 字內、擋髒話）；cup_host（照 067）、cup_edit（照 067）收 about；cup_card（照 065）回傳 about。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 067。
begin;

alter table public.cups add column if not exists about text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cups_about_check') then
    alter table public.cups add constraint cups_about_check check (char_length(about) <= 200);
  end if;
end $$;

create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'trophy', c.trophy, 'about', c.about, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'n', (select count(*) from public.cup_entries e where e.cup_id = c.id) + (select count(*) from public.cup_fakes f where f.cup_id = c.id),
    'nteams', (select count(distinct x.team) from (select e.team from public.cup_entries e where e.cup_id = c.id union select f.team from public.cup_fakes f where f.cup_id = c.id) x),
    'hosts', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.nickname, '球友'), 'ok', h.accepted_at is not null, 'lead', h.user_id = c.host) order by h.user_id is distinct from c.host, p.nickname)
      from public.cup_hosts h left join public.profiles p on p.id = h.user_id where h.cup_id = c.id), '[]'::jsonb),
    'host', (select case when h.accepted_at is null then 'ask' when h.user_id = c.host then 'lead' else 'co' end from public.cup_hosts h where h.cup_id = c.id and h.user_id = uid),
    'me', (select jsonb_build_object('team', e.team, 'checked', e.checked_at is not null) from public.cup_entries e where e.cup_id = c.id and e.user_id = uid)
  );
$$;
revoke all on function public.cup_card(public.cups, uuid) from public, anon, authenticated;

create or replace function public.cup_host(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; ab text := btrim(coalesce(p->>'about', '')); st timestamptz := (p->>'starts_at')::timestamptz; nm text := btrim(coalesce(p->>'name', ''));
  tt text := btrim(coalesce(nullif(btrim(p->>'title'), ''), btrim(coalesce(p->>'name', '')) || '冠軍')); co uuid[] := '{}'; n text; who uuid; me text;
  tester boolean; lv integer := coalesce((p->>'min_lv')::int, 5); tr text := coalesce(nullif(p->>'trophy', ''), 'cup');
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  if not tester then raise exception 'testers only'; end if;   -- 063：目前只有測試帳號可以辦比賽（下面一般玩家的規則留著，之後開放時拿掉這行）
  if not tester and public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if lv not between 1 and 100 then raise exception 'bad level'; end if;   -- 065：主辦選參加的最低等級（067：1～100）
  if tr not in ('cup', 'ball') then raise exception 'bad trophy'; end if;   -- 065：獎盃 cup 大獎盃／ball 金色排球
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  if char_length(ab) > 200 then raise exception 'bad about'; end if;   -- 068：比賽說明（選填，200 字內）
  if public.vb_bad_name(ab) then raise exception 'bad words'; end if;
  if st is null or st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '7 days' then raise exception 'bad start'; end if;
  if not tester and exists (select 1 from public.cup_hosts h join public.cups x on x.id = h.cup_id where h.user_id = uid and x.status in ('draft', 'open', 'drawn', 'playing')) then raise exception 'already hosting'; end if;
  if jsonb_typeof(coalesce(p->'co', '[]'::jsonb)) <> 'array' or (not tester and jsonb_array_length(p->'co') <> 2) then raise exception 'need two co-hosts'; end if;
  select nickname into me from public.profiles where id = uid;
  for n in select btrim(x) from jsonb_array_elements_text(coalesce(p->'co', '[]'::jsonb)) x loop
    if tester and (n = '' or n = me) then continue; end if;   -- 測試員：留空或填自己＝自己當
    select p2.id into who from public.profiles p2 where p2.nickname = n and p2.id <> uid and not (p2.id = any(co)) limit 1;
    if who is null then raise exception 'co-host not found: %', n; end if;
    if public.cup_lv(who) < 10 and not public.cup_is_tester(who) then raise exception 'co-host level too low: %', n; end if;
    co := co || who;
  end loop;
  if not tester then perform public.cup_pay(uid, 334); end if;
  insert into public.cups(name, starts_at, signup_until, score_to, best_of, max_teams, min_humans, fee, title, host, status, min_lv, trophy, about)
    values (nm, st, st - interval '5 minutes', coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3), coalesce((p->>'max_teams')::int, 8),
      coalesce((p->>'min_humans')::int, 3), coalesce((p->>'fee')::int, 0), tt, uid, case when cardinality(co) = 0 then 'open' else 'draft' end, lv, tr, ab)
    returning * into c;
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values (c.id, uid, now(), case when tester then 0 else 334 end);
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) select c.id, x, null, 0 from unnest(co) x;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host(jsonb) from public, anon;
grant execute on function public.cup_host(jsonb) to authenticated;

create or replace function public.cup_edit(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tester boolean; ab text;
  nm text; tt text; st timestamptz; mt integer; fe integer; lv integer; tr text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or not exists (select 1 from public.cup_hosts where cup_id = p_id and user_id = uid and accepted_at is not null) then raise exception 'not host'; end if;
  if c.status not in ('draft', 'open') or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  tester := public.cup_is_tester(uid);
  nm := coalesce(btrim(p->>'name'), c.name);
  tt := case when p ? 'title' then coalesce(nullif(btrim(p->>'title'), ''), nm || '冠軍') else c.title end;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  ab := case when p ? 'about' then btrim(coalesce(p->>'about', '')) else c.about end;   -- 068：比賽說明（沒送就不動）
  if char_length(ab) > 200 then raise exception 'bad about'; end if;
  if public.vb_bad_name(ab) then raise exception 'bad words'; end if;
  st := coalesce((p->>'starts_at')::timestamptz, c.starts_at);
  if st <> c.starts_at and (st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '7 days') then raise exception 'bad start'; end if;
  mt := coalesce((p->>'max_teams')::int, c.max_teams);
  if mt not between 2 and 16 then raise exception 'bad teams'; end if;
  if exists (select 1 from public.cup_entries where cup_id = p_id and team >= mt) then raise exception 'teams in use'; end if;
  fe := coalesce((p->>'fee')::int, c.fee);
  if fe not between 0 and 500 then raise exception 'bad fee'; end if;
  if fe <> c.fee and exists (select 1 from public.cup_entries where cup_id = p_id) then raise exception 'fee locked'; end if;
  lv := coalesce((p->>'min_lv')::int, c.min_lv);   -- 065：參加等級（一般主辦：已經有人報名就不能改，不讓報名的人被擋掉）
  if lv not between 1 and 100 then raise exception 'bad level'; end if;
  if lv <> c.min_lv and not tester and exists (select 1 from public.cup_entries where cup_id = p_id) then raise exception 'level locked'; end if;   -- 066：測試帳號有人報名也能改
  tr := coalesce(nullif(p->>'trophy', ''), c.trophy);   -- 065：獎盃種類（隨時可以改）
  if tr not in ('cup', 'ball') then raise exception 'bad trophy'; end if;
  update public.cups set name = nm, title = tt, starts_at = st, signup_until = st - interval '5 minutes', max_teams = mt, fee = fe, min_lv = lv, trophy = tr, about = ab,
    score_to = coalesce((p->>'score_to')::int, score_to), best_of = coalesce((p->>'best_of')::int, best_of), min_humans = coalesce((p->>'min_humans')::int, min_humans)
    where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_edit(bigint, jsonb) from public, anon;
grant execute on function public.cup_edit(bigint, jsonb) to authenticated;

commit;
