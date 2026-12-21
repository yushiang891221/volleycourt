-- 12-21 盃賽主辦工具（主辦＝同意了的三位主辦；測試員也可以）
--   使用者「你現在來得及做一個可以讓測試帳號把沒報到的人踢掉的功能嗎」→ cup_kick_unchecked：報到時間內，把還沒報到的真人踢掉（退報名費），空出位子給別人
--   使用者「我要利馬開打的」（12-21 晚要貼 SQL 才能提早）→ cup_start_now：人到齊了按「現在開始」＝報到馬上截止、1 分鐘後開打（台北 15～60 秒內抽籤）
--   使用者「一個沒來現在大家都在那邊等」→ 比賽房「不等了，直接開打」是台北伺服器做（server.mjs cupGo），用 cup_can_run 查是不是這場的主辦
begin;

create or replace function public.cup_can_run(p_id bigint, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (public.cup_is_tester(p_user)
    or exists (select 1 from public.cup_hosts h where h.cup_id = p_id and h.user_id = p_user and h.accepted_at is not null));
$$;
revoke all on function public.cup_can_run(bigint, uuid) from public, anon, authenticated;
grant execute on function public.cup_can_run(bigint, uuid) to service_role;

create or replace function public.cup_kick_unchecked(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() < c.starts_at - make_interval(mins => c.checkin_min) then raise exception 'checkin not open'; end if;
  if now() >= c.starts_at - interval '5 minutes' then raise exception 'checkin over'; end if;
  update public.player_progress g set coins = g.coins + e.paid, updated_at = now()
    from public.cup_entries e where e.cup_id = p_id and e.checked_at is null and e.paid > 0 and g.user_id = e.user_id;
  delete from public.cup_entries where cup_id = p_id and checked_at is null;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_kick_unchecked(bigint) from public, anon;
grant execute on function public.cup_kick_unchecked(bigint) to authenticated;

create or replace function public.cup_start_now(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.cups; ok integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.cups where id = p_id for update;
  if not found then raise exception 'no cup'; end if;
  if not public.cup_can_run(p_id, uid) then raise exception 'not host'; end if;
  if c.status <> 'open' then raise exception 'cup closed'; end if;
  if now() < c.starts_at - make_interval(mins => c.checkin_min) then raise exception 'checkin not open'; end if;
  if now() >= c.starts_at - interval '5 minutes' then raise exception 'checkin over'; end if;
  -- 報到夠人的隊（真人已報到＋假人，跟台北伺服器抽籤時一樣算）不到兩隊：現在開始會被取消，先擋下來
  select count(*) into ok from (
    select team from (select e.team from public.cup_entries e where e.cup_id = p_id and e.checked_at is not null
                      union all select f.team from public.cup_fakes f where f.cup_id = p_id) x
    group by team having count(*) >= c.min_humans) y;
  if ok < 2 then raise exception 'not enough teams'; end if;
  update public.cups set starts_at = now() + interval '1 minute', signup_until = least(signup_until, now()) where id = p_id returning * into c;
  return public.cup_view(c, uid);
end; $$;
revoke all on function public.cup_start_now(bigint) from public, anon;
grant execute on function public.cup_start_now(bigint) to authenticated;

commit;
