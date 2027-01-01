-- 101 盃賽獎金和球衣：真的進場打過的人才發（2027-01-01 使用者選「真的進場打過的人才發：不然報到後人走掉，也能拿獎金和球衣」）
--   以前只看有沒有報到；現在跟獎盃同一份名單（賽程表的 came：台北記的，那隊名單第幾個人真的進場）。
--   一、球衣：前 4 名的隊裡，進場打過的人才有（替補有上場也算）。
--   二、獎金：一個名次的整隊總額，由那隊進場打過的人平分，零頭捨去。例：第 1 名 6000，4 個人報到、3 個人進場＝每人 2000。整隊都沒進場＝那一份不發。
--   三、只管以後的盃賽：編號 9（元旦盃）和更早的照舊「有報到就發」，發過的不會改、不會重發。
--   信譽、報名、主辦設定都沒動。在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 100。
--   貼過這份之後，不要再貼 099、100（會把這裡改的蓋掉）。以後改 cup_give、cup_prize_pay 要從這份改起。
begin;

-- 這場誰領得到獎品：帳號、隊伍。名單順序跟台北讀的是同一支函式（cup_server_entries），第幾個人才對得起來
create or replace function public.cup_came(p_id bigint) returns table (user_id uuid, team integer)
language sql stable security definer set search_path = '' as $$
  with e as (select (x.o->>'u')::uuid as u, (x.o->>'team')::int as t, (x.o->>'checked')::boolean as checked, row_number() over (partition by x.o->>'team' order by x.n) - 1 as k
    from jsonb_array_elements(public.cup_server_entries(p_id)) with ordinality x(o, n) where x.o->>'u' is not null)
  select e.u, e.t from e join public.cups c on c.id = p_id
    where case when c.id <= 9 then e.checked else coalesce(c.bracket->'came'->(e.t::text), '[]'::jsonb) @> to_jsonb(e.k) end;
$$;
revoke all on function public.cup_came(bigint) from public, anon, authenticated;

-- 發球衣（照 100，只換成上面那份名單）。可以重複執行，有的人不會再發
create or replace function public.cup_give(p_id bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer;
begin
  select * into c from public.cups where id = p_id;
  if not found or c.status <> 'done' or c.gift is null or c.bracket is null then return 0; end if;
  insert into public.cup_gifts(user_id, gift, cup_id) select w.user_id, c.gift, c.id from public.cup_came(p_id) w
    where w.team = any(public.cup_top4(c.bracket)) on conflict do nothing;
  get diagnostics n = row_count; return n;
end; $$;
revoke all on function public.cup_give(bigint) from public, anon, authenticated;

-- 發獎金（照 100，只換成上面那份名單）。可以重複執行，發過的人不會再發
create or replace function public.cup_prize_pay(p_id bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare c public.cups; n integer;
begin
  select * into c from public.cups where id = p_id for update;
  if not found or c.status <> 'done' or c.prize is null or c.bracket is null then return 0; end if;
  insert into public.player_progress(user_id) select w.user_id from public.cup_came(p_id) w on conflict (user_id) do nothing;   -- 沒有存檔那一列的人先補一列，不然加不進去又被記成領過
  with who as (select w.user_id, w.team, count(*) over (partition by w.team) as cnt from public.cup_came(p_id) w),
  share as (select w.user_id, p.lo, (select sum(c.prize[i]) from generate_series(p.lo, p.hi) i) / (p.hi - p.lo + 1) / w.cnt as amt from public.cup_places(c.bracket) p join who w on w.team = p.team),
  paid as (insert into public.cup_prizes(cup_id, user_id, place, coins) select p_id, s.user_id, s.lo, s.amt from share s where s.amt > 0 on conflict do nothing returning user_id, coins)
  update public.player_progress g set coins = g.coins + paid.coins, updated_at = now() from paid where g.user_id = paid.user_id;
  get diagnostics n = row_count; return n;
end; $$;
revoke all on function public.cup_prize_pay(bigint) from public, anon, authenticated;

commit;
