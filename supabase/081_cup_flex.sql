-- 081 盃賽彈性安排（12-24 使用者「一場接一場 但是如果沒辦法在一天打完呢 又或著中間需要休息呢」
--   「依照現在有的機制下去 併考慮各種比賽的可能性 且考慮到主辦方須顧慮的多種面向 來把盃賽系統完善」）
--   比賽方式：單淘汰（原本的）、循環賽（最多 6 隊）、分組循環＋淘汰；季軍戰、決賽局數另外設、照隊伍順序當種子
--   時間：場間休息、某一輪起改天打（plan）、同時最多幾場、開房後等人幾分鐘；開賽最晚可以排到 30 天後（以前 7 天）
--   報名：報名提早截止、報到提早開放、等級上限、邀請碼；同一人 2 小時內開賽的盃賽只能報一場
--   主辦：比賽中也能改休息／改天／同時場數／公告（cup_plan）、取消整場（cup_stop）；報到截止前移人、請出去（cup_put）、讓整隊退出（cup_drop_team）
--   暫停、重打、改判、判退賽、現在開打：台北伺服器做（server/shared/cup.mjs run），不用資料庫
--   先後：台北要先換好（舊的台北看不懂改天，開賽 5 小時就會取消）才貼這份；網頁先上沒關係，沒貼之前表單不會出現這些設定。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 071、079。
begin;

alter table public.cups add column if not exists format text not null default 'ko';
alter table public.cups add column if not exists third boolean not null default false;
alter table public.cups add column if not exists best_final integer;                     -- 決賽局數（null＝跟其他場一樣）
alter table public.cups add column if not exists draw text not null default 'rand';      -- rand 抽籤、order 照隊伍順序當種子
alter table public.cups add column if not exists courts integer not null default 0;      -- 同時最多幾場（0＝不限）
alter table public.cups add column if not exists rest_min integer not null default 1;    -- 兩場之間至少休息幾分鐘
alter table public.cups add column if not exists wait_min integer not null default 10;   -- 開房後等人幾分鐘（到了整隊沒來＝棄賽）
alter table public.cups add column if not exists plan jsonb not null default '{}'::jsonb;   -- 哪一輪起改到什麼時候：{"k1":"2026-12-26T12:00:00Z"}，代號見 js/cup-rules.js PLAN_KEYS
alter table public.cups add column if not exists notice text not null default '';        -- 主辦公告
alter table public.cups add column if not exists max_lv integer;                         -- 等級上限（新手盃）
alter table public.cups add column if not exists code text;                              -- 邀請碼（null＝公開）
alter table public.cups add column if not exists ended_at timestamptz;                   -- 打完／取消的時間（分好幾天打的，結束後照樣留在清單 7 天）
do $$ declare x text[]; begin
  foreach x slice 1 in array array[
    ['cups_format_check', $c$format in ('ko', 'rr', 'gko')$c$], ['cups_best_final_check', 'best_final in (1, 3, 5)'], ['cups_draw_check', $c$draw in ('rand', 'order')$c$],
    ['cups_courts_check', 'courts between 0 and 8'], ['cups_rest_check', 'rest_min between 1 and 60'], ['cups_wait_check', 'wait_min between 3 and 20'],
    ['cups_notice_check', 'char_length(notice) <= 100'], ['cups_max_lv_check', 'max_lv between 1 and 100'], ['cups_code_check', $c$code ~ '^[A-Z0-9]{4,12}$'$c$]] loop
    if not exists (select 1 from pg_constraint where conname = x[1]) then execute format('alter table public.cups add constraint %I check (%s)', x[1], x[2]); end if;
  end loop;
end $$;
alter table public.cup_trophies drop constraint if exists cup_trophies_place_check;
alter table public.cup_trophies add constraint cup_trophies_place_check check (place in (1, 2, 3));   -- 3＝季軍（季軍戰、循環賽才有）

-- 版本號加一；結束（打完、取消）時順便記時間
create or replace function public.cup_ver_self() returns trigger language plpgsql set search_path = '' as $$
begin
  new.ver := old.ver + 1;
  if new.status in ('done', 'cancelled') and old.status not in ('done', 'cancelled') then new.ended_at := now(); end if;
  return new;
end; $$;

-- 網頁看到 sched 才畫新的設定（沒貼這份就不出現）
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', public.cup_is_tester(auth.uid()), 'sched', true);
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'trophy', c.trophy, 'about', c.about, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'roster', c.roster, 'mode', c.mode, 'team_fee', c.team_fee,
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

-- 改天的時間表：只收認得的代號；都要在開賽之後、30 天內，後面的輪不能比前面早
create or replace function public.cup_plan_ok(p_plan jsonb, p_start timestamptz) returns boolean
language plpgsql immutable set search_path = '' as $$
declare k text; v timestamptz; last timestamptz := p_start;
begin
  if jsonb_typeof(p_plan) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(p_plan) x where x not in ('p2', 'p3', 'p4', 'p5', 'ko', 'k2', 'k1', 'k0')) then return false; end if;
  foreach k in array array['p2', 'p3', 'p4', 'p5', 'ko', 'k2', 'k1', 'k0'] loop
    if p_plan ? k then
      -- 只收完整的時間（年-月-日T時:分…＋時區）：「261226」這種資料庫看得懂、網頁和台北會算成別的年份
      if jsonb_typeof(p_plan->k) <> 'string' or (p_plan->>k) !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]{1,6})?)?(Z|[+-][0-9]{2}:[0-9]{2})$' then return false; end if;
      v := (p_plan->>k)::timestamptz;
      if v is null or v <= last or v > p_start + interval '30 days' then return false; end if;
      last := v;
    end if;
  end loop;
  return true;
exception when others then return false;
end; $$;
revoke all on function public.cup_plan_ok(jsonb, timestamptz) from public, anon, authenticated;

-- 辦比賽、修改比賽共用：081 的新設定（有送的才改），改完整場再檢查一次
create or replace function public.cup_extra(p_id bigint, p jsonb) returns public.cups
language plpgsql security definer set search_path = '' as $$
declare c public.cups; old public.cups; su timestamptz; cd text;
begin
  select * into c from public.cups where id = p_id for update; old := c;
  c.format := coalesce(nullif(p->>'format', ''), c.format);
  c.third := coalesce((p->>'third')::boolean, c.third);
  c.best_final := case when p ? 'best_final' then nullif(p->>'best_final', '')::int else c.best_final end;
  c.draw := coalesce(nullif(p->>'draw', ''), c.draw);
  c.courts := coalesce((p->>'courts')::int, c.courts);
  c.rest_min := coalesce((p->>'rest_min')::int, c.rest_min);
  c.wait_min := coalesce((p->>'wait_min')::int, c.wait_min);
  c.plan := coalesce(p->'plan', c.plan);
  c.max_lv := case when p ? 'max_lv' then nullif(p->>'max_lv', '')::int else c.max_lv end;
  c.checkin_min := coalesce((p->>'checkin_min')::int, c.checkin_min);
  if p ? 'code' then cd := upper(btrim(coalesce(p->>'code', ''))); c.code := nullif(cd, ''); end if;
  if c.format not in ('ko', 'rr', 'gko') or c.draw not in ('rand', 'order') or c.best_final not in (1, 3, 5) then raise exception 'bad format'; end if;
  if c.format = 'rr' and c.max_teams > 6 then raise exception 'too many for round robin'; end if;
  if c.courts not between 0 and 8 or c.rest_min not between 1 and 60 or c.wait_min not between 3 and 20 then raise exception 'bad schedule'; end if;
  if c.checkin_min not between 10 and 180 then raise exception 'bad checkin'; end if;
  if c.max_lv not between 1 and 100 or c.max_lv < c.min_lv then raise exception 'bad level'; end if;
  if c.code !~ '^[A-Z0-9]{4,12}$' then raise exception 'bad code'; end if;
  if not public.cup_plan_ok(c.plan, c.starts_at) then raise exception 'bad plan'; end if;
  if p ? 'close_min' then
    if (p->>'close_min')::int not between 5 and 10080 then raise exception 'bad signup'; end if;
    su := c.starts_at - make_interval(mins => (p->>'close_min')::int);
    if su <> c.signup_until and su <= now() then raise exception 'bad signup'; end if;
    c.signup_until := su;
  elsif c.signup_until <= now() and c.starts_at > now() + interval '5 minutes' and old.status = 'draft' then raise exception 'bad signup';
  end if;
  update public.cups set format = c.format, third = c.third, best_final = c.best_final, draw = c.draw, courts = c.courts, rest_min = c.rest_min, wait_min = c.wait_min, plan = c.plan,
    max_lv = c.max_lv, code = c.code, checkin_min = c.checkin_min, signup_until = c.signup_until where id = p_id returning * into c;
  return c;
end; $$;
revoke all on function public.cup_extra(bigint, jsonb) from public, anon, authenticated;

-- 辦比賽（照 071，多：最晚 30 天後、cup_extra）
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
  insert into public.cups(name, starts_at, signup_until, score_to, best_of, max_teams, min_humans, fee, title, host, status, min_lv, trophy, about, roster, mode, team_fee)
    values (nm, st, st - interval '5 minutes', coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3), coalesce((p->>'max_teams')::int, 8),
      coalesce((p->>'min_humans')::int, 3), case when md = 'team' then 0 else coalesce((p->>'fee')::int, 0) end, tt, uid, case when cardinality(co) = 0 then 'open' else 'draft' end, lv, tr, ab,
      ro, md, case when md = 'team' then tf else 0 end)
    returning * into c;
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values (c.id, uid, now(), case when tester then 0 else 334 end);
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) select c.id, x, null, 0 from unnest(co) x;
  c := public.cup_extra(c.id, p);
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host(jsonb) from public, anon;
grant execute on function public.cup_host(jsonb) to authenticated;

-- 改設定（照 071，多：最晚 30 天後、開賽改了報名截止跟著移、cup_extra）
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
  if st <> c.starts_at and (st < now() + (case when tester then interval '6 minutes' else interval '15 minutes' end) or st > now() + interval '30 days') then raise exception 'bad start'; end if;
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
  update public.cups set name = nm, title = tt, starts_at = st, signup_until = st - greatest(c.starts_at - c.signup_until, interval '5 minutes'), max_teams = mt, fee = fe, min_lv = lv, trophy = tr, about = ab,
    roster = ro, mode = md, team_fee = tf,
    score_to = coalesce((p->>'score_to')::int, score_to), best_of = coalesce((p->>'best_of')::int, best_of), min_humans = coalesce((p->>'min_humans')::int, min_humans)
    where id = p_id;
  c := public.cup_extra(p_id, p);
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_edit(bigint, jsonb) from public, anon;
grant execute on function public.cup_edit(bigint, jsonb) to authenticated;

-- 邀請碼：10 分鐘內猜錯 5 次就先擋住（算帳號，不分哪一場）。猜錯要記下來，所以回 false、不丟錯誤（丟錯誤會連次數一起退掉）；沒填不算
create table if not exists public.cup_code_tries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  n integer not null default 0,
  last_at timestamptz not null default now()
);
alter table public.cup_code_tries enable row level security;
revoke all on public.cup_code_tries from public, anon, authenticated;
create or replace function public.cup_code_ok(uid uuid, p_want text, p_got text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m public.cup_code_tries; g text := upper(btrim(coalesce(p_got, '')));
begin
  if p_want is null then return true; end if;
  if g = '' then raise exception 'wrong code'; end if;
  insert into public.cup_code_tries(user_id) values (uid) on conflict (user_id) do nothing;
  select * into m from public.cup_code_tries where user_id = uid for update;
  if m.last_at <= now() - interval '10 minutes' then m.n := 0; end if;
  if m.n >= 5 then raise exception 'too many tries'; end if;
  if g = p_want then return true; end if;
  update public.cup_code_tries set n = m.n + 1, last_at = now() where user_id = uid;
  return false;
end; $$;
revoke all on function public.cup_code_ok(uuid, text, text) from public, anon, authenticated;

-- 個人加入（照 071，多：邀請碼、等級上限、撞期）
drop function if exists public.cup_join(bigint, integer);
create or replace function public.cup_join(p_id bigint, p_team integer, p_code text default null) returns jsonb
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
  if not tester and public.cup_lv(uid) > c.max_lv then raise exception 'level too high'; end if;
  select team into cur from public.cup_entries where cup_id = p_id and user_id = uid;
  if cur = p_team then return public.cup_view(c, uid); end if;
  if (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) + (select count(*) from public.cup_fakes where cup_id = p_id and team = p_team) >= c.roster then raise exception 'team full'; end if;
  if cur is null then
    if not public.cup_code_ok(uid, c.code, p_code) then return public.cup_view(c, uid) || jsonb_build_object('err', 'wrong code'); end if;
    if not tester and exists (select 1 from public.cup_entries e join public.cups x on x.id = e.cup_id where e.user_id = uid and e.cup_id <> p_id and x.status in ('open', 'drawn', 'playing')
      and x.starts_at between c.starts_at - interval '2 hours' and c.starts_at + interval '2 hours') then raise exception 'cup clash'; end if;
    if not tester then perform public.cup_move(p_id, uid); end if;
    fee := case when tester then 0 else c.fee end;
    perform public.cup_pay(uid, fee);
    insert into public.cup_entries(cup_id, user_id, team, paid, checked_at)
      values (p_id, uid, p_team, fee, case when now() >= c.starts_at - make_interval(mins => c.checkin_min) then now() end);
  else
    if not tester then perform public.cup_move(p_id, uid); end if;
    update public.cup_entries set team = p_team, created_at = now() where cup_id = p_id and user_id = uid;   -- 換隊＝排到新隊伍的最後面（遞補照順序）
  end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_join(bigint, integer, text) from public, anon;
grant execute on function public.cup_join(bigint, integer, text) to authenticated;

-- 球隊報名（照 071，多：邀請碼、等級上限、撞期）
drop function if exists public.cup_team_join(bigint, uuid[]);
create or replace function public.cup_team_join(p_id bigint, p_users uuid[], p_code text default null) returns jsonb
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
  if not tester and exists (select 1 from unnest(p_users) x where public.cup_lv(x) > c.max_lv) then raise exception 'member level too high'; end if;
  select slot into sl from public.cup_squads where cup_id = p_id and team_id = tid for update;
  if exists (select 1 from public.cup_entries e where e.cup_id = p_id and e.user_id = any(p_users) and e.team is distinct from sl) then raise exception 'member in other team'; end if;
  if sl is null and not public.cup_code_ok(uid, c.code, p_code) then return public.cup_view(c, uid) || jsonb_build_object('err', 'wrong code'); end if;
  if not tester and exists (select 1 from public.cup_entries e join public.cups x on x.id = e.cup_id where e.user_id = any(p_users) and e.cup_id <> p_id and x.status in ('open', 'drawn', 'playing')
    and x.starts_at between c.starts_at - interval '2 hours' and c.starts_at + interval '2 hours') then raise exception 'member clash'; end if;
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
revoke all on function public.cup_team_join(bigint, uuid[], text) from public, anon;
grant execute on function public.cup_team_join(bigint, uuid[], text) to authenticated;

-- ---------- 主辦工具（主辦、測試員：cup_can_run） ----------
-- 比賽開始前後都能改：場間休息、同時場數、等人幾分鐘、改天、公告。已經開打的場不受影響；改天的新時間要在現在之後
create or replace function public.cup_plan(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; pl jsonb; nt text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status not in ('draft', 'open', 'drawn', 'playing') then raise exception 'cup closed'; end if;
  pl := coalesce(p->'plan', c.plan); nt := btrim(coalesce(p->>'notice', c.notice));
  if not public.cup_plan_ok(pl, c.starts_at) then raise exception 'bad plan'; end if;
  if exists (select 1 from jsonb_each_text(pl) x where x.value is distinct from c.plan->>x.key and x.value::timestamptz <= now()) then raise exception 'bad plan'; end if;
  if char_length(nt) > 100 then raise exception 'bad notice'; end if;
  if public.vb_bad_name(nt) or public.vb_emoji_name(nt) then raise exception 'bad words'; end if;
  if coalesce((p->>'courts')::int, c.courts) not between 0 and 8 or coalesce((p->>'rest_min')::int, c.rest_min) not between 1 and 60 or coalesce((p->>'wait_min')::int, c.wait_min) not between 3 and 20 then raise exception 'bad schedule'; end if;
  update public.cups set plan = pl, notice = nt, courts = coalesce((p->>'courts')::int, courts), rest_min = coalesce((p->>'rest_min')::int, rest_min), wait_min = coalesce((p->>'wait_min')::int, wait_min)
    where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_plan(bigint, jsonb) from public, anon;
grant execute on function public.cup_plan(bigint, jsonb) to authenticated;

-- 取消整場（報名中到比賽中都可以）：報名費、開辦費全退；比賽中的房間由台北請大家回大廳
create or replace function public.cup_stop(p_id bigint, p_why text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; w text := left(btrim(coalesce(p_why, '')), 30);
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status not in ('open', 'drawn', 'playing') then raise exception 'cup closed'; end if;
  if public.vb_bad_name(w) or public.vb_emoji_name(w) then raise exception 'bad words'; end if;
  perform public.cup_cancel(p_id, case when w = '' then '主辦取消' else '主辦取消：' || w end);
  select * into c from public.cups where id = p_id;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_stop(bigint, text) from public, anon;
grant execute on function public.cup_stop(bigint, text) to authenticated;

-- 報到截止前：把一個人移到別隊（個人賽），或請出去（p_team＝null，退報名費、這場不能再報）
create or replace function public.cup_put(p_id bigint, p_name text, p_team integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; e public.cup_entries;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status <> 'open' or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  select x.* into e from public.cup_entries x join public.profiles p on p.id = x.user_id where x.cup_id = p_id and p.nickname = p_name limit 1;
  if e.user_id is null then raise exception 'not joined'; end if;
  if p_team is null then
    if e.paid > 0 then update public.player_progress set coins = coins + e.paid, updated_at = now() where user_id = e.user_id; end if;
    delete from public.cup_entries where cup_id = p_id and user_id = e.user_id;
    insert into public.cup_moves(cup_id, user_id, n, last_at) values (p_id, e.user_id, 12, now()) on conflict (cup_id, user_id) do update set n = 12, last_at = now();
  else
    if c.mode = 'team' then raise exception 'team cup'; end if;
    if p_team < 0 or p_team >= c.max_teams then raise exception 'bad team'; end if;
    if e.team <> p_team then
      if (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) + (select count(*) from public.cup_fakes where cup_id = p_id and team = p_team) >= c.roster then raise exception 'team full'; end if;
      update public.cup_entries set team = p_team, created_at = now() where cup_id = p_id and user_id = e.user_id;
    end if;
  end if;
  select * into c from public.cups where id = p_id;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_put(bigint, text, integer) from public, anon;
grant execute on function public.cup_put(bigint, text, integer) to authenticated;

-- 報到截止前：讓整隊退出（報名費、球隊報名費都退）
create or replace function public.cup_drop_team(p_id bigint, p_team integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status <> 'open' or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  update public.player_progress g set coins = g.coins + e.paid, updated_at = now() from public.cup_entries e where e.cup_id = p_id and e.team = p_team and e.paid > 0 and g.user_id = e.user_id;
  update public.player_progress g set coins = g.coins + s.paid, updated_at = now() from public.cup_squads s where s.cup_id = p_id and s.slot = p_team and s.paid > 0 and g.user_id = s.captain;
  delete from public.cup_entries where cup_id = p_id and team = p_team;
  delete from public.cup_fakes where cup_id = p_id and team = p_team;
  delete from public.cup_squads where cup_id = p_id and slot = p_team;
  select * into c from public.cups where id = p_id;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_drop_team(bigint, integer) from public, anon;
grant execute on function public.cup_drop_team(bigint, integer) to authenticated;

-- ---------- 清單 ----------
-- 比賽分頁：還沒結束的都列（分好幾天打的也在）＋結束 7 天內的，最多 16 場，還沒結束的優先
create or replace function public.cup_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(public.cup_card(c, uid) order by c.starts_at desc) from (
    select * from public.cups c where (c.status in ('draft', 'open', 'drawn', 'playing') or coalesce(c.ended_at, c.starts_at) > now() - interval '7 days') and public.cup_can_see(c, uid)
    order by (c.status in ('draft', 'open', 'drawn', 'playing')) desc, c.starts_at desc limit 16) c), '[]'::jsonb);
end; $$;
revoke all on function public.cup_list() from public, anon;
grant execute on function public.cup_list() to authenticated;

-- 台北定時讀：已經抽籤、比賽中的一直列到結束（以前開賽 6 小時後就不列，分好幾天打的會不見）
create or replace function public.cup_server_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) - 'created_at' - 'why' - 'code' - 'about' - 'notice' || jsonb_build_object('now', now()) order by c.starts_at), '[]'::jsonb)
  from public.cups c where c.status in ('drawn', 'playing') or (c.status in ('draft', 'open') and c.starts_at > now() - interval '6 hours');
$$;
revoke all on function public.cup_server_list() from public, anon, authenticated;
grant execute on function public.cup_server_list() to service_role;

-- 打完（照 071，多：季軍獎盃 p_third；舊的台北不送也可以）
drop function if exists public.cup_finish(bigint, jsonb, uuid[], uuid[]);
create or replace function public.cup_finish(p_id bigint, p_bracket jsonb, p_first uuid[], p_second uuid[], p_third uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer; pot integer; nh integer; to_host integer := 0; nf integer := coalesce(array_length(p_first, 1), 0);
begin
  select * into c from public.cups where id = p_id for update;
  if not found or c.status not in ('drawn', 'playing') then return 0; end if;
  update public.cups set status = 'done', bracket = coalesce(p_bracket, bracket) where id = p_id;
  insert into public.cup_trophies(cup_id, user_id, place)
    select p_id, e.user_id, case when e.user_id = any(p_first) then 1 when e.user_id = any(p_second) then 2 else 3 end from public.cup_entries e
    where e.cup_id = p_id and (e.user_id = any(p_first) or e.user_id = any(p_second) or e.user_id = any(p_third))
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
revoke all on function public.cup_finish(bigint, jsonb, uuid[], uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.cup_finish(bigint, jsonb, uuid[], uuid[], uuid[]) to service_role;

commit;
