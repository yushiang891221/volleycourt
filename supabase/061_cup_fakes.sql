-- 061 辦比賽：測試員可以在隊伍裡加「假人」（12-18 使用者「測試站要怎麼模擬加入人物」→「做加假人」）
--   假人不是真的帳號（cup_entries 只能放真的帳號），另外存一張表；一律算已報到。
--   名單、隊伍數、報到人數都算假人（湊得到「每隊至少報到」、抽得到籤）；開房時假人的位子由電腦補（台北 server/shared/cup.mjs），
--   兩隊都只有假人的那場不開房，直接隨機判一隊贏。只有測試員（059 cup_testers）能加、能清；報到截止（開賽前 5 分鐘）後不能改。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 058、059。
begin;

create table if not exists public.cup_fakes (
  id bigint generated always as identity primary key,
  cup_id bigint not null references public.cups(id) on delete cascade,
  team smallint not null check (team between 0 and 15),
  name text not null check (char_length(name) between 1 and 12),
  created_at timestamptz not null default now()
);
create index if not exists cup_fakes_cup on public.cup_fakes(cup_id);
alter table public.cup_fakes enable row level security;
revoke all on public.cup_fakes from public, anon, authenticated;
drop trigger if exists cup_ver on public.cup_fakes;
create trigger cup_ver after insert or update or delete on public.cup_fakes for each row execute function public.cup_ver_child();

-- 清單上的一行：報名人數、隊伍數也算假人（其他照 058）
create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'n', (select count(*) from public.cup_entries e where e.cup_id = c.id) + (select count(*) from public.cup_fakes f where f.cup_id = c.id),
    'nteams', (select count(distinct x.team) from (select e.team from public.cup_entries e where e.cup_id = c.id union select f.team from public.cup_fakes f where f.cup_id = c.id) x),
    'hosts', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.nickname, '球友'), 'ok', h.accepted_at is not null, 'lead', h.user_id = c.host) order by h.user_id is distinct from c.host, p.nickname)
      from public.cup_hosts h left join public.profiles p on p.id = h.user_id where h.cup_id = c.id), '[]'::jsonb),
    'host', (select case when h.accepted_at is null then 'ask' when h.user_id = c.host then 'lead' else 'co' end from public.cup_hosts h where h.cup_id = c.id and h.user_id = uid),
    'me', (select jsonb_build_object('team', e.team, 'checked', e.checked_at is not null) from public.cup_entries e where e.cup_id = c.id and e.user_id = uid)
  );
$$;
revoke all on function public.cup_card(public.cups, uuid) from public, anon, authenticated;

-- 點進一場：每一隊的人＝真人（照報名先後）＋假人（fake: true，一律已報到）
create or replace function public.cup_view(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.cup_card(c, uid) || jsonb_build_object('bracket', c.bracket,
    'teams', coalesce((select jsonb_agg(jsonb_build_object('t', x.team, 'names', x.names) order by x.team) from (
      select y.team, jsonb_agg(y.o order by y.k, y.at) names from (
        select e.team, 0 k, e.created_at at, jsonb_build_object('name', coalesce(p.nickname, '球友'), 'checked', e.checked_at is not null, 'me', e.user_id = uid) o
          from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = c.id
        union all
        select f.team, 1, f.created_at, jsonb_build_object('name', f.name, 'checked', true, 'me', false, 'fake', true)
          from public.cup_fakes f where f.cup_id = c.id) y group by y.team) x), '[]'::jsonb));
$$;
revoke all on function public.cup_view(public.cups, uuid) from public, anon, authenticated;

-- 台北用的名單：假人 u＝null、fake＝true、一律報到（抽籤算人數；開房時不放進名單，由電腦補）
create or replace function public.cup_server_entries(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.o order by x.k, x.at), '[]'::jsonb) from (
    select 0 k, e.created_at at, jsonb_build_object('u', e.user_id, 'name', coalesce(p.nickname, '球友'), 'team', e.team, 'at', e.created_at, 'checked', e.checked_at is not null) o
      from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = p_id
    union all
    select 1, f.created_at, jsonb_build_object('u', null, 'name', f.name, 'team', f.team, 'at', f.created_at, 'checked', true, 'fake', true)
      from public.cup_fakes f where f.cup_id = p_id) x;
$$;
revoke all on function public.cup_server_entries(bigint) from public, anon, authenticated;
grant execute on function public.cup_server_entries(bigint) to service_role;

-- 加／清假人：p_n＞0 在 p_team 加 p_n 個（一隊真人＋假人最多 6 個）；p_n＝0 清掉這隊的假人。回傳這場（跟 cup_get 一樣）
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
  if p_n is null or p_n < 0 or p_n > 6 then raise exception 'bad n'; end if;
  if p_n = 0 then delete from public.cup_fakes where cup_id = p_id and team = p_team; return public.cup_view(c, uid); end if;
  have := (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) + (select count(*) from public.cup_fakes where cup_id = p_id and team = p_team);
  if have + p_n > 6 then raise exception 'team full'; end if;
  k := (select count(*) from public.cup_fakes where cup_id = p_id);
  insert into public.cup_fakes(cup_id, team, name) select p_id, p_team, '假人' || (k + g) from generate_series(1, p_n) g;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_fake(bigint, integer, integer) from public, anon;
grant execute on function public.cup_fake(bigint, integer, integer) to authenticated;

commit;
