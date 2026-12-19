-- 063 辦比賽：目前只有測試帳號可以辦（12-19 使用者「目前都先只能給測試帳號開比賽」）＋清掉卡住的盃賽
--   1. cup_host 先擋：不是測試員（cup_testers）→ testers only（網頁顯示「目前只有測試帳號可以辦比賽」）。其他跟 059 一樣。
--   2. 已抽籤／比賽中、開賽超過 6 小時還沒打完的盃賽（台北清單只看 6 小時內，永遠卡在「已抽籤」）→ 取消並全退報名費（cup_cancel）。
--      之後台北自己會在開賽 5 小時取消（server/shared/cup.mjs STALE）。
--   可以重貼。

create or replace function public.cup_host(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; st timestamptz := (p->>'starts_at')::timestamptz; nm text := btrim(coalesce(p->>'name', ''));
  tt text := btrim(coalesce(nullif(btrim(p->>'title'), ''), btrim(coalesce(p->>'name', '')) || '冠軍')); co uuid[] := '{}'; n text; who uuid; me text;
  tester boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  tester := public.cup_is_tester(uid);
  if not tester then raise exception 'testers only'; end if;   -- 063：目前只有測試帳號可以辦比賽（下面一般玩家的規則留著，之後開放時拿掉這行）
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

select public.cup_cancel(c.id, '比賽中斷') from public.cups c
 where c.status in ('drawn', 'playing') and c.starts_at < now() - interval '6 hours';
