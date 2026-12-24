-- 088（2026-12-25）：同一場只算一次。自訂房中途離開、又回來打完，以前中途那筆（比賽代碼＋:left）和整場那筆都會加，
--   離開前的扣球、攔網、發球、助攻…次數、遊玩時間、週發球榜就算了兩次，成就會提早拿到。金幣、經驗、勝敗、每日和七天任務本來就只算一次。
--   現在：記整場時，先把同一場中途那筆退掉再記（同一次交易，記不成就都不動）；整場記過之後，再來的中途離開不收。
--   只離開沒回來的照舊（已經做到的次數照算）。以前多算的不扣回，拿到的成就不收回。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 027、035。台北伺服器不用換。
begin;

create or replace function public.record_match_for(p_player uuid, p_match text, p_level integer, p_human boolean, p_won boolean,
  p_sets integer, p_points integer, p_seconds integer, p_perf jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb;
  -- 兩筆都有的那一段（座位還給本人時，整場的次數已經包含離開前的）；換了座位重新算的，就留比較多的那筆。上限跟 record_partial_for 一樣
  both_n jsonb;
begin
  if p_player is null then raise exception 'bad player'; end if;
  perform 1 from public.player_progress where user_id = p_player for update;
  if not exists (select 1 from public.match_records where user_id = p_player and match_id = p_match) then
    delete from public.match_records where user_id = p_player and match_id = right(p_match || ':left', 64) and match_id <> p_match and coalesce((payload->>'partial')::boolean, false)
      returning payload into was;
    if was is not null then
      select jsonb_object_agg(x.k, least(greatest(coalesce((was->'perf'->>x.k)::int, 0), 0), greatest(coalesce((p_perf->>x.k)::int, 0), 0), x.m)) into both_n
        from (values ('k', 150), ('b', 80), ('a', 80), ('kc', 150), ('kl', 150), ('ks', 150), ('fs', 60), ('md', 60), ('qk', 100), ('ss', 60), ('as', 150)) x(k, m);
      update public.player_progress g set
        kills = greatest(0, g.kills - (both_n->>'k')::int), blocks = greatest(0, g.blocks - (both_n->>'b')::int), aces = greatest(0, g.aces - (both_n->>'a')::int),
        cannon_kills = greatest(0, g.cannon_kills - (both_n->>'kc')::int), kills_line = greatest(0, g.kills_line - (both_n->>'kl')::int), kills_steep = greatest(0, g.kills_steep - (both_n->>'ks')::int),
        saves_far = greatest(0, g.saves_far - (both_n->>'fs')::int), dumps = greatest(0, g.dumps - (both_n->>'md')::int), quicks = greatest(0, g.quicks - (both_n->>'qk')::int),
        self_spikes = greatest(0, g.self_spikes - (both_n->>'ss')::int), assists = greatest(0, g.assists - (both_n->>'as')::int),
        play_seconds = greatest(0, g.play_seconds - least(greatest(coalesce((was->>'sec')::int, 0), 0), 4 * 3600, greatest(coalesce(p_seconds, 0), 0)))
        where g.user_id = p_player;
    end if;
  end if;
  -- auth.uid() 讀的是這兩個設定：只在這次呼叫（這個交易）裡生效
  perform set_config('request.jwt.claim.sub', p_player::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_player::text, 'role', 'authenticated')::text, true);
  -- 伺服器記的不帶只有玩家電腦才知道的三項（由 record_match_extra 補）
  return public.record_match(p_match, p_level, p_human, p_won, p_sets, p_points, p_seconds, coalesce(p_perf, '{}'::jsonb) - 'p' - 'clean' - 'lk');
end; $$;
revoke all on function public.record_match_for(uuid,text,integer,boolean,boolean,integer,integer,integer,jsonb) from public, anon, authenticated;
grant execute on function public.record_match_for(uuid,text,integer,boolean,boolean,integer,integer,integer,jsonb) to service_role;

-- 整場已經記過：中途離開那筆不收（record_partial_for 會回 dup，次數不加）
create or replace function public.partial_after_full() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((new.payload->>'partial')::boolean, false) and exists (select 1 from public.match_records r
      where r.user_id = new.user_id and r.match_id <> new.match_id and right(r.match_id || ':left', 64) = new.match_id) then return null; end if;
  return new;
end; $$;
revoke all on function public.partial_after_full() from public, anon, authenticated;
drop trigger if exists partial_after_full on public.match_records;
create trigger partial_after_full before insert on public.match_records for each row execute function public.partial_after_full();
commit;

-- 只看總數：以前真的重複算過幾場、幾個人（每人只留最近 50 場，更早的看不到）
select count(*) as "以前重複算過幾場", count(distinct f.user_id) as "幾個人", coalesce(sum((p.payload #>> '{perf,k}')::int), 0) as "多算的扣球得分"
from public.match_records p join public.match_records f on f.user_id = p.user_id and f.match_id <> p.match_id and right(f.match_id || ':left', 64) = p.match_id
where coalesce((p.payload->>'partial')::boolean, false);
