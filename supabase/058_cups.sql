-- 12-17 使用者「想要做一個招開比賽的介面…可以個人報名…要通知玩家在該時間上限若無該隊棄權…先試辦一個6打6真人的一場比賽」
--   第一版（試辦）：管理員開一場 6 打 6 盃賽 → 玩家個人報名 → 開賽前報到 → 報到截止（開賽前 5 分鐘）由台北伺服器把報到的人照積分分成兩隊
--   → 開賽時伺服器自己開房、帶人進場、當裁判（缺人電腦補、回來接回）→ 打完伺服器記結果、冠軍拿這場的稱號＋獎盃，亞軍拿獎盃；不算天梯積分
--   誰能開比賽：只有管理員（手機監控頁 → 網站函式用 service_role 呼叫 cup_save）。玩家只能報名、退出、報到、看名單。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。
begin;

create table if not exists public.cups (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 20),
  starts_at timestamptz not null,                                   -- 開賽時間
  signup_until timestamptz not null,                                -- 報名截止（最晚＝開賽前 5 分鐘）
  checkin_min integer not null default 30 check (checkin_min between 10 and 180),   -- 開賽前幾分鐘開放報到（報到截止固定開賽前 5 分鐘）
  score_to integer not null default 25 check (score_to in (15, 21, 25)),
  best_of integer not null default 3 check (best_of in (1, 3, 5)),
  min_lv integer not null default 5 check (min_lv between 1 and 100),
  max_entries integer not null default 16 check (max_entries between 2 and 64),
  min_humans integer not null default 4 check (min_humans between 2 and 12),     -- 報到少於這個人數就取消
  title text not null check (char_length(title) between 1 and 12),               -- 冠軍稱號
  status text not null default 'open' check (status in ('open', 'teams', 'playing', 'done', 'cancelled')),
  teams jsonb,                                                      -- {"a":[帳號…],"b":[帳號…]}：報到截止時伺服器分好
  result jsonb,                                                     -- {"win":0|1,"sets":[2,1],"sc":[25,20]}
  room text,
  why text,                                                         -- 取消原因（給玩家看的一句）
  created_at timestamptz not null default now()
);
create table if not exists public.cup_entries (
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  checked_at timestamptz,                                           -- 報到時間（null＝還沒報到）
  side smallint check (side in (0, 1)),                             -- 分到哪一隊（null＝沒分到：沒報到或候補）
  primary key (cup_id, user_id)
);
create table if not exists public.cup_trophies (
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  place smallint not null check (place in (1, 2)),                  -- 1 冠軍、2 亞軍
  created_at timestamptz not null default now(),
  primary key (cup_id, user_id)
);
alter table public.cups enable row level security;               -- 沒有 policy：玩家只能透過下面的函式
alter table public.cup_entries enable row level security;
alter table public.cup_trophies enable row level security;
revoke all on public.cups, public.cup_entries, public.cup_trophies from public, anon, authenticated;

-- 一場盃賽給玩家看的樣子（大廳比賽卡）：規則、人數、自己的狀態、名單（分隊後照隊伍）
create or replace function public.cup_view(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_entries', c.max_entries, 'title', c.title,
    'status', c.status, 'result', c.result, 'why', c.why, 'now', now(),
    'n', (select count(*) from public.cup_entries e where e.cup_id = c.id),
    'checked', (select count(*) from public.cup_entries e where e.cup_id = c.id and e.checked_at is not null),
    'me', (select jsonb_build_object('checked', e.checked_at is not null, 'side', e.side) from public.cup_entries e where e.cup_id = c.id and e.user_id = uid),
    'list', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.nickname, '球友'), 'checked', e.checked_at is not null, 'side', e.side) order by e.side nulls last, e.created_at)
      from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = c.id), '[]'::jsonb)
  );
$$;
revoke all on function public.cup_view(public.cups, uuid) from public, anon, authenticated;

-- 大廳：還沒結束的盃賽＋3 天內結束的（最多 3 場）
create or replace function public.cup_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(public.cup_view(c, uid) order by c.starts_at) from (
    select * from public.cups c where c.status in ('open', 'teams', 'playing') or c.starts_at > now() - interval '3 days'
    order by c.starts_at desc limit 3) c), '[]'::jsonb);
end; $$;
revoke all on function public.cup_list() from public, anon;
grant execute on function public.cup_list() to authenticated;

-- 報名：報名期間、等級夠、還有名額；報到時間內報名就直接算報到
create or replace function public.cup_join(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; lv integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() >= c.signup_until then raise exception 'signup over'; end if;
  select floor(coalesce(max(exp), 0) / 500)::int + 1 into lv from public.player_progress where user_id = uid;
  if lv < c.min_lv then raise exception 'level too low'; end if;
  if exists (select 1 from public.cup_entries where cup_id = p_id and user_id = uid) then return public.cup_view(c, uid); end if;
  if (select count(*) from public.cup_entries where cup_id = p_id) >= c.max_entries then raise exception 'cup full'; end if;
  insert into public.cup_entries(cup_id, user_id, checked_at)
    values (p_id, uid, case when now() >= c.starts_at - make_interval(mins => c.checkin_min) then now() end);
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_join(bigint) from public, anon;
grant execute on function public.cup_join(bigint) to authenticated;

-- 退出：報到截止（開賽前 5 分鐘）前都可以
create or replace function public.cup_leave(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id;
  if not found or c.status <> 'open' or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  delete from public.cup_entries where cup_id = p_id and user_id = uid;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_leave(bigint) from public, anon;
grant execute on function public.cup_leave(bigint) to authenticated;

-- 報到：開賽前 checkin_min 分鐘到開賽前 5 分鐘
create or replace function public.cup_checkin(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() < c.starts_at - make_interval(mins => c.checkin_min) then raise exception 'checkin not open'; end if;
  if now() >= c.starts_at - interval '5 minutes' then raise exception 'checkin over'; end if;
  update public.cup_entries set checked_at = coalesce(checked_at, now()) where cup_id = p_id and user_id = uid;
  if not found then raise exception 'not joined'; end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_checkin(bigint) from public, anon;
grant execute on function public.cup_checkin(bigint) to authenticated;

-- ---------- 以下只有伺服器（service_role）能用 ----------
-- 管理員開比賽／改比賽（還沒分隊前才能改）。回傳盃賽編號
create or replace function public.cup_save(p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c public.cups; st timestamptz := (p->>'starts_at')::timestamptz; su timestamptz := coalesce((p->>'signup_until')::timestamptz, st - interval '5 minutes'); nid bigint;
begin
  if st is null or st < now() then raise exception 'bad start'; end if;
  if su > st - interval '5 minutes' then su := st - interval '5 minutes'; end if;
  if nullif(p->>'id', '') is not null then
    select * into c from public.cups where id = (p->>'id')::bigint for update;
    if not found or c.status <> 'open' then raise exception 'cup locked'; end if;
    update public.cups set name = btrim(p->>'name'), starts_at = st, signup_until = su,
      checkin_min = coalesce((p->>'checkin_min')::int, checkin_min), score_to = coalesce((p->>'score_to')::int, score_to),
      best_of = coalesce((p->>'best_of')::int, best_of), min_lv = coalesce((p->>'min_lv')::int, min_lv),
      max_entries = coalesce((p->>'max_entries')::int, max_entries), min_humans = coalesce((p->>'min_humans')::int, min_humans),
      title = btrim(coalesce(p->>'title', title))
      where id = c.id;
    return c.id;
  end if;
  insert into public.cups(name, starts_at, signup_until, checkin_min, score_to, best_of, min_lv, max_entries, min_humans, title)
    values (btrim(p->>'name'), st, su, coalesce((p->>'checkin_min')::int, 30), coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3),
      coalesce((p->>'min_lv')::int, 5), coalesce((p->>'max_entries')::int, 16), coalesce((p->>'min_humans')::int, 4),
      btrim(coalesce(nullif(p->>'title', ''), p->>'name' || '冠軍')))
    returning id into nid;
  return nid;
end; $$;

-- 取消（還沒打完的才能取消）
create or replace function public.cup_cancel(p_id bigint, p_why text) returns void
language sql security definer set search_path = '' as $$
  update public.cups set status = 'cancelled', why = left(btrim(coalesce(p_why, '')), 40) where id = p_id and status in ('open', 'teams', 'playing');
$$;

-- 台北伺服器每分鐘讀一次：還沒結束的盃賽＋報名的人（帳號、暱稱、報名時間、有沒有報到、分到哪隊）
create or replace function public.cup_server_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('now', now(), 'entries', coalesce((
    select jsonb_agg(jsonb_build_object('u', e.user_id, 'name', coalesce(p.nickname, '球友'), 'at', e.created_at, 'checked', e.checked_at is not null, 'side', e.side) order by e.created_at)
    from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = c.id), '[]'::jsonb)) order by c.starts_at), '[]'::jsonb)
  from public.cups c where c.status in ('open', 'teams', 'playing') and c.starts_at > now() - interval '6 hours';
$$;

-- 報到截止：伺服器分好兩隊（a、b 各最多 6 人；其他報到的人是候補）
create or replace function public.cup_set_teams(p_id bigint, p_a uuid[], p_b uuid[]) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.cups set status = 'teams', teams = jsonb_build_object('a', to_jsonb(p_a), 'b', to_jsonb(p_b)) where id = p_id and status = 'open';
  if not found then return false; end if;
  update public.cup_entries set side = case when user_id = any(p_a) then 0 when user_id = any(p_b) then 1 end where cup_id = p_id;
  return true;
end; $$;

create or replace function public.cup_set_playing(p_id bigint, p_room text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.cups set status = 'playing', room = left(p_room, 64) where id = p_id and status = 'teams';
  return found;
end; $$;

-- 打完：記結果；有上場的人（p_played）冠軍隊拿獎盃＋稱號（成就代碼 cup編號，可以在稱號裡套用）、亞軍隊拿獎盃。同一場只記一次
create or replace function public.cup_finish(p_id bigint, p_win smallint, p_result jsonb, p_played uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer;
begin
  select * into c from public.cups where id = p_id for update;
  if not found or c.status not in ('teams', 'playing') or p_win not in (0, 1) then return 0; end if;
  update public.cups set status = 'done', result = coalesce(p_result, '{}'::jsonb) || jsonb_build_object('win', p_win) where id = p_id;
  insert into public.cup_trophies(cup_id, user_id, place)
    select p_id, e.user_id, case when e.side = p_win then 1 else 2 end from public.cup_entries e
    where e.cup_id = p_id and e.side is not null and e.user_id = any(p_played)
    on conflict do nothing;
  get diagnostics n = row_count;
  update public.player_progress g set achievements = g.achievements || array['cup' || p_id], updated_at = now()
    from public.cup_entries e
    where e.cup_id = p_id and e.side = p_win and e.user_id = any(p_played) and g.user_id = e.user_id and not ('cup' || p_id) = any(g.achievements);
  return n;
end; $$;

-- 手機監控頁：最近 10 場（含取消的）
create or replace function public.cup_admin_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.cup_view(c, null) || jsonb_build_object('min_humans', c.min_humans, 'room', c.room) order by c.starts_at desc), '[]'::jsonb)
  from (select * from public.cups order by starts_at desc limit 10) c;
$$;

do $$ declare f text; begin
  foreach f in array array['cup_save(jsonb)', 'cup_cancel(bigint,text)', 'cup_server_list()', 'cup_set_teams(bigint,uuid[],uuid[])', 'cup_set_playing(bigint,text)',
    'cup_finish(bigint,smallint,jsonb,uuid[])', 'cup_admin_list()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ---------- 稱號、獎盃（要登入） ----------
-- 稱號代碼 cup編號 → 盃賽名、稱號字（網頁的成就表沒有這些代碼，用這個補）
create or replace function public.cup_titles(p_codes text[]) returns table(code text, name text, title text)
language sql stable security definer set search_path = '' as $$
  select 'cup' || c.id, c.name, c.title from public.cups c
  where c.status = 'done' and ('cup' || c.id) = any((coalesce(p_codes, '{}'::text[]))[1:50]);
$$;
revoke all on function public.cup_titles(text[]) from public, anon;
grant execute on function public.cup_titles(text[]) to authenticated;

-- 個人檔案：某個暱稱拿過的獎盃（最新的在前，最多 20 個）
create or replace function public.cup_trophies_of(p_nickname text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'place', t.place, 'at', c.starts_at) order by c.starts_at desc)
    from (select t.* from public.cup_trophies t join public.profiles p on p.id = t.user_id where p.nickname = btrim(p_nickname) order by t.created_at desc limit 20) t
    join public.cups c on c.id = t.cup_id), '[]'::jsonb);
end; $$;
revoke all on function public.cup_trophies_of(text) from public, anon;
grant execute on function public.cup_trophies_of(text) to authenticated;
commit;
