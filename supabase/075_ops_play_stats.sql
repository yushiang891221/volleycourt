-- 075 玩家統計（使用者 12-23「把統計加上去 玩家回頭率之類的」）：每天幾人打比賽、新玩家、回頭率、只打一場的比例
--   ops_play_stats()：在資料庫裡算好只回一小包合計（沒有名字、帳號編號）；只有我們自己的伺服器金鑰能叫，玩家叫不到。只讀，不改任何資料。
--   一天的界線＝台灣時間；測試員（059 cup_testers＝管理員和使用者自己的帳號）不算。
--   比賽紀錄每人只留最近 50 場（014）→ 常玩的人舊紀錄已經刪掉：
--     打過的日子另外用積分賽紀錄補（那張不刪）；滿 50 場的人，第一次打的日子改用建立帳號那天；總場數用累計勝敗（不會刪）。
--     補不回來的：滿 50 場的人以前打的一般比賽 → 越早的日子「幾人、幾場」越偏少。capped／lost＝有幾人、少了幾場。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。依賴：014、026、045、059（都已執行）。
begin;

create or replace function public.ops_play_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select (now() at time zone 'Asia/Taipei')::date today),
  who as (select id, (created_at at time zone 'Asia/Taipei')::date made from public.profiles
          where not exists (select 1 from public.cup_testers c where c.user_id = profiles.id)),
  rec as materialized (   -- 中途離開的那筆代碼後面多 :left，跟整場的算同一場
    select user_id id, (min(created_at) at time zone 'Asia/Taipei')::date d, regexp_replace(match_id, ':left$', '') m, bool_and(match_id like '%:left') quit
    from public.match_records where user_id in (select id from who) group by user_id, regexp_replace(match_id, ':left$', '')),
  rk as materialized (
    select w.id, (r.created_at at time zone 'Asia/Taipei')::date d, count(*) n
    from public.ranked_matches r cross join lateral jsonb_array_elements(case when jsonb_typeof(r.data->'changes') = 'array' then r.data->'changes' else '[]'::jsonb end) c
    join who w on w.id::text = c->>'player' group by 1, 2),
  -- 每人每天幾場：兩張表記的是同一批比賽，取多的那個，不相加
  day as materialized (
    select id, d, greatest(coalesce(a.n, 0), coalesce(b.n, 0)) n
    from (select id, d, count(*) n from rec group by id, d) a full join (select id, d, n from rk) b using (id, d)),
  tot as (
    select w.id, w.made, x.first_d, coalesce(r.n, 0) kept, coalesce(r.quit, false) quit,
           greatest(coalesce(r.n, 0), coalesce(k.n, 0),
             (select coalesce(sum(v.value::integer), 0) from public.player_progress p, lateral jsonb_each(p.stats) s, lateral jsonb_each_text(case when jsonb_typeof(s.value) = 'object' then s.value else '{}'::jsonb end) v
               where p.user_id = w.id and s.key in ('w', 'l') and v.value ~ '^\d{1,6}$')) n
    from who w join (select id, min(d) first_d from day group by id) x using (id)
    left join (select id, count(*) n, bool_and(rec.quit) quit from rec group by id) r using (id)
    left join (select id, sum(n) n from rk group by id) k using (id)),
  u as materialized (select id, kept, quit, n, case when kept >= 50 then least(first_d, made) else first_d end f from tot),
  -- 回頭：第 k 天整天過完才算得出來，還沒過完＝null（還不知道）
  back as materialized (
    select u.id, u.f,
      bool_or(day.d = u.f + 1) d1, bool_or(day.d = u.f + 3) d3, bool_or(day.d = u.f + 7) d7, bool_or(day.d >= u.f + 7) later
    from u join day using (id) group by u.id, u.f),
  coh as materialized (
    select b.f d, count(*) n,
      case when b.f + 1 < t.today then count(*) filter (where d1) end d1,
      case when b.f + 3 < t.today then count(*) filter (where d3) end d3,
      case when b.f + 7 < t.today then count(*) filter (where d7) end d7,
      case when b.f + 7 < t.today then count(*) filter (where later) end later
    from back b, t group by b.f, t.today),
  span as (select generate_series((select min(d) from day), (select today from t), interval '1 day')::date d),
  daily as (
    select s.d, count(day.id) people, coalesce(sum(day.n), 0) plays, coalesce((select n from coh where coh.d = s.d), 0) fresh
    from span s left join day on day.d = s.d group by s.d)
  select jsonb_build_object(
    'at', now(), 'today', (select today from t),
    'skip', (select count(*) from public.cup_testers),
    'players', (select count(*) from u),
    'capped', (select count(*) from u where kept >= 50), 'lost', (select coalesce(sum(n - kept), 0) from u where kept >= 50),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'people', people, 'plays', plays, 'new', fresh) order by d), '[]'::jsonb) from daily),
    'back', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n, 'd1', d1, 'd3', d3, 'd7', d7, 'd7plus', later) order by d), '[]'::jsonb) from coh),
    -- 合計只算已經滿天數的人：[回來幾人, 總共幾人]；two＝最近兩週第一次打的人、all＝全部
    'sum', (select jsonb_object_agg(k, v) from (
      select x.k, jsonb_build_object(
        'd1', jsonb_build_array(coalesce(sum(d1), 0), coalesce(sum(n) filter (where d1 is not null), 0)),
        'd3', jsonb_build_array(coalesce(sum(d3), 0), coalesce(sum(n) filter (where d3 is not null), 0)),
        'd7', jsonb_build_array(coalesce(sum(d7), 0), coalesce(sum(n) filter (where d7 is not null), 0)),
        'd7plus', jsonb_build_array(coalesce(sum(later), 0), coalesce(sum(n) filter (where later is not null), 0))) v
      from t cross join (values ('two', 14), ('all', 100000)) x(k, days) left join coh on coh.d >= t.today - x.days group by x.k) y),
    -- 第一次打滿 3 天的人裡：只打過 1 場；其中那一場還沒打完就離開
    'm3', (select count(*) from u, t where f <= today - 3),
    'once', (select count(*) from u, t where f <= today - 3 and n = 1),
    'once_quit', (select count(*) from u, t where f <= today - 3 and n = 1 and quit),
    'ten', (select count(*) from u where n >= 10),
    -- 最近 14 天打過比賽的人，打的那天用什麼上線（045 起才有記）
    'devs', (select jsonb_build_object('mobile', count(*) filter (where mob and not pc), 'pc', count(*) filter (where pc and not mob), 'both', count(*) filter (where mob and pc))
      from (select p.user_id, bool_or(p.dev <> 'pc') mob, bool_or(p.dev = 'pc') pc from public.player_days p join day on day.id = p.user_id and day.d = p.d, t where p.d > t.today - 14 group by p.user_id) z)
  );
$$;
revoke all on function public.ops_play_stats() from public, anon, authenticated;
grant execute on function public.ops_play_stats() to service_role;

commit;
