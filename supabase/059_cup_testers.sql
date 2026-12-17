-- 059 辦比賽測試員（2026-12-17）
-- 使用者 12-17「可以上正式站 但是要小標寫尚未開放(所有人不管幾等都沒辦法點進去)」
--   「然後我測試站就是可以暢通無阻進去試用各種功能也可以加很多個自己當主辦」
-- → 測試員（只有使用者的兩個帳號：管理員「場館NPC」26abb975…、自己玩的 c2dfac0a…）：
--   辦比賽不限等級、不收開辦費、可以同時辦好幾場、另外兩位主辦可以留空或填自己（＝自己一個人當主辦、直接公開報名）、
--   開賽時間最快 6 分鐘後；加入隊伍不限等級、不收報名費、換隊不限次數。
--   正式站畫面整個關著（js/cup.js），這些只在測試站用得到；資料庫兩站共用，所以放寬只認帳號，不認網址。
-- 要在 058 之後貼。重貼不會壞。

create table if not exists public.cup_testers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.cup_testers enable row level security;
revoke all on public.cup_testers from public, anon, authenticated;
insert into public.cup_testers(user_id)
  select id from auth.users where id = '26abb975-d3c8-438e-b6fc-837e094481d5' or id::text like 'c2dfac0a-%'
  on conflict do nothing;

create or replace function public.cup_is_tester(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cup_testers where user_id = uid);
$$;
revoke all on function public.cup_is_tester(uuid) from public, anon, authenticated;

-- 畫面用：我是不是測試員（測試站的辦比賽表單看這個決定要不要放寬）
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', public.cup_is_tester(auth.uid()));
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

create or replace function public.cup_host(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; st timestamptz := (p->>'starts_at')::timestamptz; nm text := btrim(coalesce(p->>'name', ''));
  tt text := btrim(coalesce(nullif(btrim(p->>'title'), ''), btrim(coalesce(p->>'name', '')) || '冠軍')); co uuid[] := '{}'; n text; who uuid; me text;
  tester boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  if not tester and public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
  if char_length(nm) not between 1 and 20 or char_length(tt) > 12 then raise exception 'bad name'; end if;
  if public.vb_bad_name(nm) or public.vb_bad_name(tt) or public.vb_emoji_name(nm) or public.vb_emoji_name(tt) then raise exception 'bad words'; end if;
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
  insert into public.cups(name, starts_at, signup_until, score_to, best_of, max_teams, min_humans, fee, title, host, status)
    values (nm, st, st - interval '5 minutes', coalesce((p->>'score_to')::int, 25), coalesce((p->>'best_of')::int, 3), coalesce((p->>'max_teams')::int, 8),
      coalesce((p->>'min_humans')::int, 3), coalesce((p->>'fee')::int, 0), tt, uid, case when cardinality(co) = 0 then 'open' else 'draft' end)
    returning * into c;
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values (c.id, uid, now(), case when tester then 0 else 334 end);
  insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) select c.id, x, null, 0 from unnest(co) x;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host(jsonb) from public, anon;
grant execute on function public.cup_host(jsonb) to authenticated;

create or replace function public.cup_host_answer(p_id bigint, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; tester boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'draft' or not exists (select 1 from public.cup_hosts where cup_id = p_id and user_id = uid and accepted_at is null) then raise exception 'cup locked'; end if;
  if not p_yes then
    update public.cups set status = 'cancelled', why = '有主辦拒絕' where id = p_id;
    perform public.cup_refund_all(p_id);
  else
    if not tester and public.cup_lv(uid) < 10 then raise exception 'host level too low'; end if;
    if not tester and exists (select 1 from public.cup_hosts h join public.cups x on x.id = h.cup_id where h.user_id = uid and h.cup_id <> p_id and h.accepted_at is not null and x.status in ('draft', 'open', 'drawn', 'playing')) then raise exception 'already hosting'; end if;
    if not tester then perform public.cup_pay(uid, 333); end if;
    update public.cup_hosts set accepted_at = now(), paid = case when tester then 0 else 333 end where cup_id = p_id and user_id = uid;
    if not exists (select 1 from public.cup_hosts where cup_id = p_id and accepted_at is null) then update public.cups set status = 'open' where id = p_id; end if;
  end if;
  select * into c from public.cups where id = p_id;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_host_answer(bigint, boolean) from public, anon;
grant execute on function public.cup_host_answer(bigint, boolean) to authenticated;

create or replace function public.cup_join(p_id bigint, p_team integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; cur smallint; tester boolean; fee integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() >= c.signup_until then raise exception 'signup over'; end if;
  if p_team is null or p_team < 0 or p_team >= c.max_teams then raise exception 'bad team'; end if;
  if not tester and public.cup_lv(uid) < c.min_lv then raise exception 'level too low'; end if;
  select team into cur from public.cup_entries where cup_id = p_id and user_id = uid;
  if cur = p_team then return public.cup_view(c, uid); end if;
  if (select count(*) from public.cup_entries where cup_id = p_id and team = p_team) >= 6 then raise exception 'team full'; end if;
  if not tester then perform public.cup_move(p_id, uid); end if;
  if cur is null then
    fee := case when tester then 0 else c.fee end;
    perform public.cup_pay(uid, fee);
    insert into public.cup_entries(cup_id, user_id, team, paid, checked_at)
      values (p_id, uid, p_team, fee, case when now() >= c.starts_at - make_interval(mins => c.checkin_min) then now() end);
  else
    update public.cup_entries set team = p_team where cup_id = p_id and user_id = uid;
  end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_join(bigint, integer) from public, anon;
grant execute on function public.cup_join(bigint, integer) to authenticated;

create or replace function public.cup_leave(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; amt integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'open' or now() >= c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  if not exists (select 1 from public.cup_entries where cup_id = p_id and user_id = uid) then return public.cup_view(c, uid); end if;
  if not public.cup_is_tester(uid) then perform public.cup_move(p_id, uid); end if;
  delete from public.cup_entries where cup_id = p_id and user_id = uid returning paid into amt;
  if coalesce(amt, 0) > 0 then update public.player_progress set coins = coins + amt, updated_at = now() where user_id = uid; end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_leave(bigint) from public, anon;
grant execute on function public.cup_leave(bigint) to authenticated;
