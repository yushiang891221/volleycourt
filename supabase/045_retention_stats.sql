-- 12-11 使用者「想知道留住多少玩家持續玩、多少玩一次就不玩；手機跟電腦留下來的比例」：
--   1. player_days：每個帳號每天用什麼裝置上線過（一天一種裝置一筆，大廳／比賽頁每 5 分鐘 touch_seen_dev 順便記）
--   2. ops_retention()：手機監控頁用的留存統計，在資料庫裡算好只回一小包（不把整張表傳出去，省流量）
-- 舊資料沒有裝置也沒有每天上線紀錄 → 來過幾天＝註冊那天＋有打比賽的日子＋最後上線那天（大約，偏少）；
--   從執行這份 SQL 那天起每天都有紀錄、也知道裝置。
begin;

create table if not exists public.player_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  d date not null,
  dev text not null check (dev in ('phone', 'pad', 'pc')),
  primary key (user_id, d, dev)
);
alter table public.player_days enable row level security;
revoke all on public.player_days from public, anon, authenticated;

-- 跟 touch_seen 一樣更新最後上線，另外記今天用的裝置（phone 手機／pad 平板／pc 電腦）
create or replace function public.touch_seen_dev(p_dev text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return; end if;
  update public.profiles set last_seen_at = now()
    where id = uid and (last_seen_at is null or last_seen_at <= now() - interval '60 seconds');
  if p_dev in ('phone', 'pad', 'pc') then
    insert into public.player_days(user_id, d, dev) values (uid, (now() at time zone 'Asia/Taipei')::date, p_dev)
      on conflict do nothing;
  end if;
end; $$;
revoke all on function public.touch_seen_dev(text) from public, anon, authenticated;
grant execute on function public.touch_seen_dev(text) to authenticated;

create or replace function public.ops_retention() returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select (now() at time zone 'Asia/Taipei')::date today,
                    (select min(d) from public.player_days) rec),
  p as (select id, (created_at at time zone 'Asia/Taipei')::date d0,
               (coalesce(last_seen_at, created_at) at time zone 'Asia/Taipei')::date dl
        from public.profiles where nickname is not null),
  days as (
    select id, d0 d from p
    union select id, dl from p
    union select m.user_id, (m.created_at at time zone 'Asia/Taipei')::date from public.match_records m join p on p.id = m.user_id
    union select x.user_id, x.d from public.player_days x join p on p.id = x.user_id),
  dv as (select user_id id, bool_or(dev <> 'pc') mob, bool_or(dev = 'pc') pc from public.player_days group by user_id),
  u as (select p.id, p.d0, p.dl, count(*) nd, bool_or(days.d = p.d0 + 1) d1,
               case when dv.id is null then null when dv.mob and dv.pc then 'both' when dv.mob then 'mobile' else 'pc' end dev
        from p join days using (id) left join dv using (id) group by p.id, p.d0, p.dl, dv.id, dv.mob, dv.pc),
  g as (select u.*, t.today, t.rec from u, t)
  select jsonb_build_object(
    'today', (select today from t), 'rec', (select rec from t),
    'unnamed', (select count(*) from public.profiles where nickname is null),
    'total', (select count(*) from g),
    'played', (select count(distinct user_id) from public.match_records m where exists (select 1 from p where p.id = m.user_id)),
    'act1', (select count(*) from g where dl >= today),
    'act7', (select count(*) from g where dl >= today - 6),
    'act30', (select count(*) from g where dl >= today - 29),
    -- 註冊滿 3 天的人：只來過一天／有回來
    'm3', (select count(*) from g where d0 <= today - 3),
    'once', (select count(*) from g where d0 <= today - 3 and nd = 1),
    -- 註冊滿 1 天：隔天有來
    'm1', (select count(*) from g where d0 <= today - 1),
    'd1', (select count(*) from g where d0 <= today - 1 and d1),
    -- 註冊滿 7 天：7 天後還有來／最近 7 天還有來
    'm7', (select count(*) from g where d0 <= today - 7),
    'stay7', (select count(*) from g where d0 <= today - 7 and dl >= d0 + 7),
    'loyal', (select count(*) from g where d0 <= today - 7 and dl >= today - 6),
    'buckets', (select jsonb_build_array(count(*) filter (where nd = 1), count(*) filter (where nd between 2 and 3),
                                         count(*) filter (where nd between 4 and 7), count(*) filter (where nd >= 8)) from g),
    -- 最近 14 天每天的新玩家：幾人、隔天有來、後來有回來（來過 2 天以上）、最近 3 天還有來
    'cohorts', (select coalesce(jsonb_agg(c order by c->>'d' desc), '[]'::jsonb) from (
       select jsonb_build_object('d', d0, 'n', count(*), 'd1', count(*) filter (where d1), 'back', count(*) filter (where nd >= 2),
                                 'now', count(*) filter (where dl >= today - 2)) c
       from g where d0 >= today - 13 group by d0, today) x),
    -- 裝置（有記錄以後才知道）：手機／平板、電腦、兩種都用
    'devs', (select coalesce(jsonb_object_agg(dev, v), '{}'::jsonb) from (
       select dev, jsonb_build_object('n', count(*), 'act7', count(*) filter (where dl >= today - 6),
         'newn', count(*) filter (where d0 >= rec and d0 <= today - 1), 'newd1', count(*) filter (where d0 >= rec and d0 <= today - 1 and d1),
         'newback', count(*) filter (where d0 >= rec and d0 <= today - 1 and nd >= 2)) v
       from g where dev is not null group by dev) y)
  );
$$;
revoke all on function public.ops_retention() from public, anon, authenticated;
grant execute on function public.ops_retention() to service_role;

commit;
