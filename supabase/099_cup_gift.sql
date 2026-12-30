-- 099 盃賽獎品球衣（12-31 使用者「獎品是球衣」「遊戲裡的球衣」「前4名有」「設計一件20(0是排球)27的白色球衣」）
--   主辦在辦比賽／編輯選「前 4 名獎品」；打完自動發給前 4 名的隊裡有報到的人（替補也有）。發過的一直是他的，造型間就能穿。
--   網頁和台北先後都沒關係：沒貼之前表單不會出現這一格。發獎不用換台北；大廳隊友要看得到這件，台北才要換（server/shared/party.mjs）。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 087、097。
--   以後改 cup_card、cup_me 要從這份改起；貼過這份之後不要再貼 087、097（會把獎品蓋掉）。
begin;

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

-- 網頁看到 gift 才畫「前 4 名獎品」（照 097）
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', t.on, 'sched', true, 'late', true, 'size', true, 'gift', true, 'need', r.need, 'credit', case when t.on or auth.uid() is null then null else public.credit_score(auth.uid()) end)
  from public.credit_rules() r, (select public.cup_is_tester(auth.uid()) as on) t;
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

-- 卡片（照 097，多 gift）
create or replace function public.cup_card(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'starts_at', c.starts_at, 'signup_until', c.signup_until, 'checkin_min', c.checkin_min,
    'score_to', c.score_to, 'best_of', c.best_of, 'min_lv', c.min_lv, 'max_teams', c.max_teams, 'min_humans', c.min_humans, 'title', c.title,
    'fee', c.fee, 'trophy', c.trophy, 'about', c.about, 'status', c.status, 'why', c.why, 'ver', c.ver, 'now', now(),
    'size', c.size, 'gift', c.gift, 'roster', c.roster, 'mode', c.mode, 'team_fee', c.team_fee,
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

commit;
