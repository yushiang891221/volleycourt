-- 12-17 使用者「想要做一個招開比賽的介面 然後就是可以個人報名…要通知玩家在該時間上限若無該隊棄權…先試辦一個6打6真人的一場比賽 成功後就可以有預賽 複賽 決賽」
--   12-17 使用者「主要盃賽裡面會有類似春高這種賽程表 依據報名隊伍數量 然後每個隊伍可以點進去看參賽人員
--   如果是個人報名就以英文代號abcd 然後個人可以點進去加入隊伍 然後比賽主要介面上會可以選擇各個盃賽名稱,舉辦時間,報名隊伍數」
--   12-17 使用者「辦比賽的人可以收金幣 但同時他也要花金幣 然後會有辦比賽面板 要10等以上才可以辦比賽 5等才可以參加」
--   「就是要報名比賽要交報名費的意思」；開辦費 1000；個人報名費 0～500（團體報名 1000～3000 等球隊報名做了再加）「但主辦能收的也是有限」；
--   沒辦成全退（報名費、開辦費）；比賽打完才給主辦。
--   12-17 使用者「辦比賽至少要三個人一起附屬才可以辦 所以主辦人會有三個」「主辦人如果有人退出 就全部費用還回去取消比賽」
--
--   流程：發起人（Lv10）填好比賽＋另外兩位 Lv10 主辦的暱稱 → 籌備中（只有三位主辦看得到）→ 兩位都同意 → 公開報名
--     開辦費 1000 三人分攤（發起人 334、另外兩人各 333），誰同意誰付；
--     有人拒絕、任何一位主辦退出（報到截止前）、報到開放時還沒湊齊三人 → 整場取消、報名費開辦費全退
--   → 玩家（Lv5）點 A、B、C… 隊加入，加入時付報名費（換隊不用再付、截止前退出全退）
--   → 報到截止（開賽前 5 分鐘）台北伺服器：每隊報到少於 min_humans 的棄權（有報到的人退報名費、沒報到的不退），其他隊抽籤排單淘汰賽程表
--   → 一場一場打 → 決賽打完：冠軍隊稱號＋獎盃、亞軍隊獎盃（不算天梯積分）；報名費三位主辦平分，最多 3000，超過的分給有上場的冠軍隊員
--   官方比賽（手機監控頁開的）沒有主辦、不收開辦費。
--   12-17 使用者「這感覺會是一個很大的資料量 要盡量壓低…如果有人一直反覆報名 又棄權 又報名感覺 流量會報爆掉」
--     → 每場有版本號 ver（報名、報到、抽籤…有變才加一）：畫面定時檢查帶著舊版本，沒變只回一行；
--       同一場每人加入／換隊／退出間隔至少 3 秒、最多 12 次；台北伺服器平常只讀清單（不含名單），要用名單時才讀 cup_server_entries。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。
begin;

create table if not exists public.cups (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 20),
  starts_at timestamptz not null,                                   -- 開賽時間（第一輪）
  signup_until timestamptz not null,                                -- 報名截止（最晚＝開賽前 5 分鐘）
  checkin_min integer not null default 30 check (checkin_min between 10 and 180),   -- 開賽前幾分鐘開放報到（報到截止固定開賽前 5 分鐘）
  score_to integer not null default 25 check (score_to in (15, 21, 25)),
  best_of integer not null default 3 check (best_of in (1, 3, 5)),
  min_lv integer not null default 5 check (min_lv between 5 and 100),
  max_teams integer not null default 8 check (max_teams between 2 and 16),        -- 最多幾隊（A～P）
  min_humans integer not null default 3 check (min_humans between 1 and 6),       -- 一隊至少幾人報到，不夠就棄權
  fee integer not null default 0 check (fee between 0 and 500),                   -- 個人報名費
  host uuid references auth.users(id) on delete set null,          -- 發起人（null＝官方）
  title text not null check (char_length(title) between 1 and 12),               -- 冠軍稱號
  status text not null default 'open' check (status in ('draft', 'open', 'drawn', 'playing', 'done', 'cancelled')),
  bracket jsonb,                                                    -- 賽程表（伺服器寫）：{"size":8,"out":[棄權的隊],"rounds":[[{"a":隊,"b":隊,"w":贏的隊,"st":"wait|play|done|bye","sets":[2,1],"room":…}]]}
  why text,                                                         -- 取消原因（給玩家看的一句）
  ver bigint not null default 1,                                    -- 版本號：這場有任何變化就加一（畫面沒變就不重傳）
  created_at timestamptz not null default now()
);
create table if not exists public.cup_hosts (                       -- 三位主辦（發起人＋兩位）
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  accepted_at timestamptz,                                          -- null＝還沒同意
  paid integer not null default 0,                                  -- 付了多少開辦費（取消時退這個）
  primary key (cup_id, user_id)
);
create table if not exists public.cup_entries (
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  team smallint not null check (team between 0 and 15),             -- 0＝A 隊、1＝B 隊…
  created_at timestamptz not null default now(),
  checked_at timestamptz,                                           -- 報到時間（null＝還沒報到）
  paid integer not null default 0,                                  -- 付了多少報名費（退費、給主辦都看這個）
  primary key (cup_id, user_id)
);
create table if not exists public.cup_moves (                       -- 防反覆報名：每人每場加入／換隊／退出幾次、最後一次什麼時候
  cup_id bigint not null references public.cups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  n integer not null default 0,
  last_at timestamptz not null default now(),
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
alter table public.cup_hosts enable row level security;
alter table public.cup_entries enable row level security;
alter table public.cup_trophies enable row level security;
alter table public.cup_moves enable row level security;
revoke all on public.cups, public.cup_hosts, public.cup_entries, public.cup_trophies, public.cup_moves from public, anon, authenticated;

-- 版本號：這場本身改了、報名表或主辦表改了都加一
create or replace function public.cup_ver_self() returns trigger language plpgsql set search_path = '' as $$
begin new.ver := old.ver + 1; return new; end; $$;
create or replace function public.cup_ver_child() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.cups set ver = ver + 1 where id = coalesce(new.cup_id, old.cup_id); return null; end; $$;
drop trigger if exists cup_ver on public.cups;
create trigger cup_ver before update on public.cups for each row execute function public.cup_ver_self();
drop trigger if exists cup_ver on public.cup_entries;
create trigger cup_ver after insert or update or delete on public.cup_entries for each row execute function public.cup_ver_child();
drop trigger if exists cup_ver on public.cup_hosts;
create trigger cup_ver after insert or update or delete on public.cup_hosts for each row execute function public.cup_ver_child();

-- 防反覆報名：間隔至少 3 秒、每場最多 12 次
create or replace function public.cup_move(p_id bigint, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.cup_moves;
begin
  select * into m from public.cup_moves where cup_id = p_id and user_id = uid for update;
  if found and m.last_at > now() - interval '3 seconds' then raise exception 'too fast'; end if;
  if found and m.n >= 12 then raise exception 'too many changes'; end if;
  insert into public.cup_moves(cup_id, user_id, n, last_at) values (p_id, uid, 1, now())
    on conflict (cup_id, user_id) do update set n = public.cup_moves.n + 1, last_at = now();
end; $$;
revoke all on function public.cup_move(bigint, uuid) from public, anon, authenticated;
create index if not exists cup_hosts_user on public.cup_hosts(user_id);

create or replace function public.cup_lv(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select floor(coalesce(max(exp), 0) / 500)::int + 1 from public.player_progress where user_id = uid;
$$;
revoke all on function public.cup_lv(uuid) from public, anon, authenticated;

-- 比賽清單上的一行：名稱、時間、狀態、報名隊伍數、報名費、主辦、自己在哪隊／是不是主辦
create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'n', (select count(*) from public.cup_entries e where e.cup_id = c.id),
    'nteams', (select count(distinct e.team) from public.cup_entries e where e.cup_id = c.id),
    'hosts', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.nickname, '球友'), 'ok', h.accepted_at is not null, 'lead', h.user_id = c.host) order by h.user_id is distinct from c.host, p.nickname)
      from public.cup_hosts h left join public.profiles p on p.id = h.user_id where h.cup_id = c.id), '[]'::jsonb),
    'host', (select case when h.accepted_at is null then 'ask' when h.user_id = c.host then 'lead' else 'co' end from public.cup_hosts h where h.cup_id = c.id and h.user_id = uid),
    'me', (select jsonb_build_object('team', e.team, 'checked', e.checked_at is not null) from public.cup_entries e where e.cup_id = c.id and e.user_id = uid)
  );
$$;
revoke all on function public.cup_card(public.cups, uuid) from public, anon, authenticated;

-- 點進一場盃賽：上面那些＋賽程表＋每一隊的人（暱稱、有沒有報到）
create or replace function public.cup_view(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.cup_card(c, uid) || jsonb_build_object('bracket', c.bracket,
    'teams', coalesce((select jsonb_agg(jsonb_build_object('t', x.team, 'names', x.names) order by x.team) from (
      select e.team, jsonb_agg(jsonb_build_object('name', coalesce(p.nickname, '球友'), 'checked', e.checked_at is not null, 'me', e.user_id = uid) order by e.created_at) names
      from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = c.id group by e.team) x), '[]'::jsonb));
$$;
revoke all on function public.cup_view(public.cups, uuid) from public, anon, authenticated;

-- 一場能不能給這個人看：公開的（不是籌備中）或他是主辦
create or replace function public.cup_can_see(c public.cups, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select c.status <> 'draft' or exists (select 1 from public.cup_hosts h where h.cup_id = c.id and h.user_id = uid);
$$;
revoke all on function public.cup_can_see(public.cups, uuid) from public, anon, authenticated;

-- 比賽分頁：還沒結束的盃賽＋7 天內結束的（最多 12 場；籌備中的只有主辦看得到）
create or replace function public.cup_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(public.cup_card(c, uid) order by c.starts_at desc) from (
    select * from public.cups c where (c.status in ('draft', 'open', 'drawn', 'playing') or c.starts_at > now() - interval '7 days') and public.cup_can_see(c, uid)
    order by c.starts_at desc limit 12) c), '[]'::jsonb);
end; $$;
revoke all on function public.cup_list() from public, anon;
grant execute on function public.cup_list() to authenticated;

-- 點進一場：p_ver＝畫面上那份的版本號，一樣就只回 { same: true }（不重傳名單）
create or replace function public.cup_get(p_id bigint, p_ver bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id;
  if not found or not public.cup_can_see(c, uid) then raise exception 'no cup'; end if;
  if p_ver is not null and p_ver = c.ver then return jsonb_build_object('id', c.id, 'ver', c.ver, 'same', true, 'now', now()); end if;
  return public.cup_view(c, uid);
end; $$;
drop function if exists public.cup_get(bigint);
revoke all on function public.cup_get(bigint, bigint) from public, anon;
grant execute on function public.cup_get(bigint, bigint) to authenticated;

-- 退費（取消時）：報名費、開辦費全部退回
create or replace function public.cup_refund_all(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.player_progress g set coins = g.coins + e.paid, updated_at = now() from public.cup_entries e where e.cup_id = p_id and e.paid > 0 and g.user_id = e.user_id;
  update public.cup_entries set paid = 0 where cup_id = p_id and paid > 0;
  update public.player_progress g set coins = g.coins + h.paid, updated_at = now() from public.cup_hosts h where h.cup_id = p_id and h.paid > 0 and g.user_id = h.user_id;
  update public.cup_hosts set paid = 0 where cup_id = p_id and paid > 0;
end; $$;
revoke all on function public.cup_refund_all(bigint) from public, anon, authenticated;

-- 付錢：金幣夠才扣（不夠丟 not enough coins）
create or replace function public.cup_pay(uid uuid, amt integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if amt <= 0 then return; end if;
  update public.player_progress set coins = coins - amt, updated_at = now() where user_id = uid and coins >= amt;
  if not found then raise exception 'not enough coins'; end if;
end; $$;
revoke all on function public.cup_pay(uuid, integer) from public, anon, authenticated;

-- ---------- 玩家辦比賽（Lv10、三位主辦） ----------
-- 發起：p＝{ name, starts_at, score_to, best_of, max_teams, min_humans, fee, title, co: [暱稱, 暱稱] }。回傳這場（籌備中）
create or replace function public.cup_host(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; st timestamptz := (p->>'starts_at')::timestamptz; nm text := btrim(coalesce(p->>'name', ''));
  tt text := btrim(coalesce(nullif(btrim(p->>'title'), ''), btrim(coalesce(p->>'name', '')) || '冠軍')); co uuid[] := '{}'; n text; who uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
  if st is null or st < now() + interval '15 minutes' or st > now() + interval '7 days' then raise exception 'bad start'; end if;
  if exists (select 1 from public.cup_hosts h join public.cups x on x.id = h.cup_id where h.user_id = uid and x.status in ('draft', 'open', 'drawn', 'playing')) then raise exception 'already hosting'; end if;
  if jsonb_typeof(p->'co') is distinct from 'array' or jsonb_array_length(p->'co') <> 2 then raise exception 'need two co-hosts'; end if;
  for n in select btrim(x) from jsonb_array_elements_text(p->'co') x loop
    select p2.id into who from public.profiles p2 where p2.nickname = n and p2.id <> uid and not (p2.id = any(co)) limit 1;
    if who is null then raise exception 'co-host not found: %', n; end if;
    if public.cup_lv(who) < 10 then raise exception 'co-host level too low: %', n; end if;
    co := co || who;
  end loop;
  perform public.cup_pay(uid, 334);
  insert into public.cups(name, starts_at, signup_until, score_to, best_of, max_teams, min_humans, fee, title, host, status)
    values (nm, st, st - interval '5 minutes', coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3), coalesce((p->>'max_teams')::int, 8),
      coalesce((p->>'min_humans')::int, 3), coalesce((p->>'fee')::int, 0), tt, uid, 'draft')
    returning * into c;
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values (c.id, uid, now(), 334), (c.id, co[1], null, 0), (c.id, co[2], null, 0);
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host(jsonb) from public, anon;
grant execute on function public.cup_host(jsonb) to authenticated;

-- 被邀請的主辦：同意（付 333）或拒絕（整場取消、全退）。兩位都同意就公開報名
create or replace function public.cup_host_answer(p_id bigint, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'draft' or not exists (select 1 from public.cup_hosts where cup_id = p_id and user_id = uid and accepted_at is null) then raise exception 'cup locked'; end if;
  if not p_yes then
    update public.cups set status = 'cancelled', why = '有主辦拒絕' where id = p_id;
    perform public.cup_refund_all(p_id);
  else
    if public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
    if exists (select 1 from public.cup_hosts h join public.cups x on x.id = h.cup_id where h.user_id = uid and h.cup_id <> p_id and h.accepted_at is not null and x.status in ('draft', 'open', 'drawn', 'playing')) then raise exception 'already hosting'; end if;
    perform public.cup_pay(uid, 333);
    update public.cup_hosts set accepted_at = now(), paid = 333 where cup_id = p_id and user_id = uid;
    if not exists (select 1 from public.cup_hosts where cup_id = p_id and accepted_at is null) then update public.cups set status = 'open' where id = p_id; end if;
  end if;
  select * into c from public.cups where id = p_id;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host_answer(bigint, boolean) from public, anon;
grant execute on function public.cup_host_answer(bigint, boolean) to authenticated;

-- 主辦退出（三位任何一位；籌備中，或報名中、報到截止前）：整場取消、全退
create or replace function public.cup_host_quit(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status not in ('draft', 'open') or now() >= c.starts_at - interval '5 minutes'
    or not exists (select 1 from public.cup_hosts where cup_id = p_id and user_id = uid and accepted_at is not null) then raise exception 'cup locked'; end if;
  update public.cups set status = 'cancelled', why = '有主辦退出' where id = p_id;
  perform public.cup_refund_all(p_id);
  select * into c from public.cups where id = p_id;
  return public.cup_view(c, uid);
end; $$;
drop function if exists public.cup_host_cancel(bigint);
revoke all on function public.cup_host_quit(bigint) from public, anon;
grant execute on function public.cup_host_quit(bigint) to authenticated;

-- ---------- 玩家報名 ----------
-- 加入（或換到）某一隊：報名期間、等級夠、那隊不滿 6 人；第一次加入付報名費、換隊不用；報到時間內加入就直接算報到，換隊保留報到
create or replace function public.cup_join(p_id bigint, p_team integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; cur smallint;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() >= c.signup_until then raise exception 'signup over'; end if;
  if p_team is null or p_team < 0 or p_team >= c.max_teams then raise exception 'bad team'; end if;
  if public.cup_lv(uid) < c.min_lv then raise exception 'level too low'; end if;
  select team into cur from public.cup_entries where cup_id = p_id and user_id = uid;
  if cur = p_team then return public.cup_view(c, uid); end if;
  if (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) >= 6 then raise exception 'team full'; end if;
  perform public.cup_move(p_id, uid);
  if cur is null then
    perform public.cup_pay(uid, c.fee);
    insert into public.cup_entries(cup_id, user_id, team, paid, checked_at)
      values (p_id, uid, p_team, c.fee, case when now() >= c.starts_at - make_interval(mins => c.checkin_min) then now() end);
  else
    update public.cup_entries set team = p_team where cup_id = p_id and user_id = uid;
  end if;
  return public.cup_view(c, uid);
end; $$;
drop function if exists public.cup_join(bigint);
revoke all on function public.cup_join(bigint, integer) from public, anon;
grant execute on function public.cup_join(bigint, integer) to authenticated;

-- 退出：報到截止（開賽前 5 分鐘）前都可以，報名費全退
create or replace function public.cup_leave(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; amt integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  if not exists (select 1 from public.cup_entries where cup_id = p_id and user_id = uid) then return public.cup_view(c, uid); end if;
  perform public.cup_move(p_id, uid);
  delete from public.cup_entries where cup_id = p_id and user_id = uid returning paid into amt;
  if coalesce(amt, 0) > 0 then update public.player_progress set coins = coins + amt, updated_at = now() where user_id = uid; end if;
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
-- 管理員開官方比賽／改比賽（還在報名才能改；已經有人報名的隊伍代號超過新的最多隊數就不給改小）。回傳盃賽編號
create or replace function public.cup_save(p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c public.cups; st timestamptz := (p->>'starts_at')::timestamptz; su timestamptz := coalesce((p->>'signup_until')::timestamptz, st - interval '5 minutes'); nid bigint;
begin
  if st is null or st < now() then raise exception 'bad start'; end if;
  if su > st - interval '5 minutes' then su := st - interval '5 minutes'; end if;
  if nullif(p->>'id', '') is not null then
    select * into c from public.cups where id = (p->>'id')::bigint for update;
    if not found or c.status <> 'open' or c.host is not null then raise exception 'cup locked'; end if;
    if exists (select 1 from public.cup_entries where cup_id = c.id and team >= coalesce((p->>'max_teams')::int, c.max_teams)) then raise exception 'teams in use'; end if;
    update public.cups set name = btrim(p->>'name'), starts_at = st, signup_until = su,
      checkin_min = coalesce((p->>'checkin_min')::int, checkin_min), score_to = coalesce((p->>'score_to')::int, score_to),
      best_of = coalesce((p->>'best_of')::int, best_of), min_lv = coalesce((p->>'min_lv')::int, min_lv),
      max_teams = coalesce((p->>'max_teams')::int, max_teams), min_humans = coalesce((p->>'min_humans')::int, min_humans),
      title = btrim(coalesce(p->>'title', title))
      where id = c.id;
    return c.id;
  end if;
  insert into public.cups(name, starts_at, signup_until, checkin_min, score_to, best_of, min_lv, max_teams, min_humans, title)
    values (btrim(p->>'name'), st, su, coalesce((p->>'checkin_min')::int, 30), coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3),
      coalesce((p->>'min_lv')::int, 5), coalesce((p->>'max_teams')::int, 8), coalesce((p->>'min_humans')::int, 3),
      btrim(coalesce(nullif(p->>'title', ''), p->>'name' || '冠軍')))
    returning id into nid;
  return nid;
end; $$;

-- 取消（還沒打完的才能取消）：報名費、開辦費全退
create or replace function public.cup_cancel(p_id bigint, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.cups set status = 'cancelled', why = left(btrim(coalesce(p_why, '')), 40) where id = p_id and status in ('draft', 'open', 'drawn', 'playing');
  if found then perform public.cup_refund_all(p_id); end if;
end; $$;

-- 台北伺服器定時讀：還沒結束的盃賽（不含名單，省流量；賽程表只有抽籤後才有）
create or replace function public.cup_server_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) - 'created_at' - 'why' || jsonb_build_object('now', now()) order by c.starts_at), '[]'::jsonb)
  from public.cups c where c.status in ('draft', 'open', 'drawn', 'playing') and c.starts_at > now() - interval '6 hours';
$$;
-- 要用名單時才讀（提醒報到、抽籤、開房）：帳號、暱稱、隊伍、報名時間、有沒有報到
create or replace function public.cup_server_entries(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('u', e.user_id, 'name', coalesce(p.nickname, '球友'), 'team', e.team, 'at', e.created_at, 'checked', e.checked_at is not null) order by e.created_at), '[]'::jsonb)
  from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = p_id;
$$;

-- 抽籤後、每場開打／打完：伺服器把整張賽程表寫回來（drawn＝抽好籤等開賽、playing＝比賽中）
--   抽籤那一次：棄權的隊（bracket.out）裡有報到的人退報名費（他有來，是隊友沒來）
create or replace function public.cup_set_bracket(p_id bigint, p_status text, p_bracket jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare old text; outs int[];
begin
  if p_status not in ('drawn', 'playing') or p_bracket is null then return false; end if;
  select status into old from public.cups where id = p_id for update;
  if old is null or old not in ('open', 'drawn', 'playing') or (old = 'playing' and p_status = 'drawn') then return false; end if;
  update public.cups set status = p_status, bracket = p_bracket where id = p_id;
  if old = 'open' then
    select coalesce(array_agg(x::int), '{}') into outs from jsonb_array_elements_text(coalesce(p_bracket->'out', '[]'::jsonb)) x;
    update public.player_progress g set coins = g.coins + e.paid, updated_at = now() from public.cup_entries e
      where e.cup_id = p_id and e.paid > 0 and e.checked_at is not null and e.team = any(outs) and g.user_id = e.user_id;
    update public.cup_entries set paid = 0 where cup_id = p_id and paid > 0 and checked_at is not null and team = any(outs);
  end if;
  return true;
end; $$;

-- 決賽打完：記賽程表；有上場的冠軍隊（p_first）拿獎盃＋稱號（成就代碼 cup編號，可以在稱號裡套用）、亞軍隊（p_second）拿獎盃。
--   報名費：三位主辦平分（合計最多 3000），超過的分給 p_first；官方比賽（沒有主辦）全部分給 p_first。同一場只記一次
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
  -- 報名費分出去
  select coalesce(sum(paid), 0) into pot from public.cup_entries where cup_id = p_id;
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
  update public.cup_hosts set paid = 0 where cup_id = p_id and paid > 0;   -- 開辦費花掉了（不退）
  return n;
end; $$;

-- 手機監控頁：最近 10 場（含取消、籌備中的）
create or replace function public.cup_admin_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.cup_card(c, null) order by c.starts_at desc), '[]'::jsonb)
  from (select * from public.cups order by starts_at desc limit 10) c;
$$;

do $$ declare f text; begin
  foreach f in array array['cup_save(jsonb)', 'cup_cancel(bigint,text)', 'cup_server_list()', 'cup_server_entries(bigint)', 'cup_set_bracket(bigint,text,jsonb)',
    'cup_finish(bigint,jsonb,uuid[],uuid[])', 'cup_admin_list()'] loop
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
