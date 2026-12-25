-- 089 盃賽：報到人數不夠時由主辦決定（使用者 12-25「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」）
--   報到截止後還沒抽籤（台北在等主辦按）：主辦可以延長報到，選手也還能報到。可以重複貼，不動任何報名和金幣
begin;

-- 網頁看到 late 才畫「報到延長」、才讓截止後的人按報到
create or replace function public.cup_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tester', public.cup_is_tester(auth.uid()), 'sched', true, 'late', true);
$$;
revoke all on function public.cup_me() from public, anon;
grant execute on function public.cup_me() to authenticated;

-- 報到（照 058，多：有主辦的比賽，截止後只要還沒抽籤就能報到）
create or replace function public.cup_checkin(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;   -- 跟抽籤排隊：抽好了就不能再報到；很多人同時報到就一個一個來（報到會更新這一列的 ver，用 share 會互卡）
  if not found or c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() < c.starts_at - make_interval(mins => c.checkin_min) then raise exception 'checkin not open'; end if;
  if c.host is null and now() >= c.starts_at - interval '5 minutes' then raise exception 'checkin over'; end if;
  update public.cup_entries set checked_at = coalesce(checked_at, now()) where cup_id = p_id and user_id = uid;
  if not found then raise exception 'not joined'; end if;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_checkin(bigint) from public, anon;
grant execute on function public.cup_checkin(bigint) to authenticated;

-- 主辦：報到截止後還沒抽籤 → 從現在起再報到 p_min 分鐘，之後 5 分鐘開賽（報名、移人、修改設定也一起重新開放到那時候）
create or replace function public.cup_delay(p_id bigint, p_min integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; st timestamptz;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status <> 'open' or now() < c.starts_at - interval '5 minutes' then raise exception 'cup locked'; end if;
  if p_min is null or p_min not between 5 and 60 then raise exception 'bad schedule'; end if;
  st := now() + make_interval(mins => p_min + 5);
  if not public.cup_plan_ok(c.plan, st) then raise exception 'bad plan'; end if;
  update public.cups set starts_at = st, signup_until = st - interval '5 minutes' where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_delay(bigint, integer) from public, anon;
grant execute on function public.cup_delay(bigint, integer) to authenticated;
commit;
