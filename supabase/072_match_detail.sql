-- 072（12-22 使用者）詳細對戰紀錄：每一場的全場計分板＋每一分怎麼得分（站位版）、好友可以看、可以隱藏
--   使用者原話：「把對戰紀錄做得更詳細像是特戰英豪那種可以看每一局的對戰紀錄 然後再不耗多於流量用量的情況下顯示出來
--   讓玩家可以看自己的對戰紀錄及好友的對戰紀錄 也可以選擇隱藏個人的對戰紀錄」；之後定：站位版、點開才下載、對戰紀錄只到 20 場。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。依賴：004／014／035 比賽紀錄、005 好友、026 積分賽（都已執行）。
--
-- 怎麼存（省流量、省容量）：
--   1. match_boards：一場只存一份（全場計分板＋壓縮過的逐分紀錄，一場約 1～6 KB），同一場的人共用；只有台北伺服器能寫。
--   2. 每個人的 match_records（原本就有、每人 50 筆，七天任務／排行榜／好友默契要用）不動，只用 match_id 對到計分板。
--   3. 對戰紀錄只看最近 20 場：一個計分板只要「沒有任何人的最近 20 場裡有它」就自動刪掉（新紀錄寫入時順便清）。
--   4. 列表一次 10 場、只回摘要；點開那一場才讀計分板（match_board_get），網頁讀過存在裝置不再下載。
--   5. 隱藏：match_privacy.hidden＝true 時好友看不到（自己照樣看得到）；預設給好友看。
begin;

-- ---------- 資料表 ----------
create table if not exists public.match_boards (
  match_id text primary key check (char_length(match_id) between 8 and 64),
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists match_boards_created_at on public.match_boards (created_at);
alter table public.match_boards enable row level security;
revoke all on public.match_boards from public, anon, authenticated;

create table if not exists public.match_privacy (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.match_privacy enable row level security;
revoke all on public.match_privacy from public, anon, authenticated;

-- 列表照時間倒序讀某個人的紀錄
create index if not exists match_records_user_time on public.match_records (user_id, created_at desc);

-- ---------- 誰能看誰：自己；或好友而且對方沒隱藏 ----------
create or replace function public.match_can_view(p_viewer uuid, p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_viewer is not null and p_target is not null and (
    p_viewer = p_target
    or (exists (select 1 from public.friendships f where f.a = least(p_viewer, p_target) and f.b = greatest(p_viewer, p_target) and f.status = 'accepted')
        and not coalesce((select m.hidden from public.match_privacy m where m.user_id = p_target), false)));
$$;
revoke all on function public.match_can_view(uuid, uuid) from public, anon, authenticated;

-- 看誰的紀錄：暱稱空白＝自己；找不到這個暱稱＝錯誤 no user（個人檔案是用暱稱開的）
create or replace function public.match_target(p_nick text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare t uuid;
begin
  if p_nick is null or btrim(p_nick) = '' then return auth.uid(); end if;
  select p.id into t from public.profiles p where p.nickname = btrim(p_nick);
  if t is null then raise exception 'no user' using errcode = 'P0002'; end if;
  return t;
end; $$;
revoke all on function public.match_target(text) from public, anon, authenticated;

-- ---------- 台北伺服器存一場的計分板（同一場只存第一次） ----------
create or replace function public.match_board_save(p_match text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_match is null or char_length(p_match) not between 8 and 64 or jsonb_typeof(p_data) <> 'object' then raise exception 'bad board'; end if;
  if octet_length(p_data::text) > 40000 then raise exception 'board too big'; end if;
  insert into public.match_boards(match_id, data) values (p_match, p_data) on conflict (match_id) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end; $$;
revoke all on function public.match_board_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.match_board_save(text, jsonb) to service_role;

-- ---------- 清掉沒人看得到的計分板 ----------
-- 這個人第 21 場以後的比賽：如果同一場的其他人也都已經不在他們自己的最近 20 場裡，就刪掉那一場的計分板
create or replace function public.match_board_prune(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.match_boards b
   where b.match_id in (select r.match_id from public.match_records r where r.user_id = p_user order by r.created_at desc offset 20)
     and not exists (
       select 1 from public.match_records o
        where o.match_id = b.match_id and o.user_id <> p_user
          and (select count(*) from public.match_records x where x.user_id = o.user_id and x.created_at > o.created_at) < 20);
  -- 偶爾（約 2%）順便清掉一天以上完全沒有人引用的計分板（例如帳號刪了、或那場沒有任何真人戰績寫成功）
  if random() < 0.02 then
    delete from public.match_boards b
     where b.match_id in (select b2.match_id from public.match_boards b2
                           where b2.created_at < now() - interval '1 day'
                             and not exists (select 1 from public.match_records r where r.match_id = b2.match_id)
                           limit 200);
  end if;
end; $$;
revoke all on function public.match_board_prune(uuid) from public, anon, authenticated;

create or replace function public.match_board_on_record() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.match_board_prune(new.user_id);
  return new;
end; $$;
revoke all on function public.match_board_on_record() from public, anon, authenticated;
drop trigger if exists match_board_on_record on public.match_records;
create trigger match_board_on_record after insert on public.match_records for each row execute function public.match_board_on_record();

-- ---------- 列表：最近 20 場裡，一次 10 場（p_nick＝看誰的，空＝自己；p_before＝上一批最後一場的時間，往下捲時帶） ----------
-- 回傳 { rows: [...], more: 還有沒有下一批, stats: {...}（只有第一批帶）, hidden: 自己有沒有隱藏（只有看自己時帶） }
-- 看好友但對方隱藏 → { hidden: true, rows: [] }；不是好友 → 錯誤 not friend
drop function if exists public.match_list(uuid, timestamptz);
create or replace function public.match_list(p_nick text default null, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid := public.match_target(p_nick); self boolean; v_rows jsonb; v_st jsonb; v_more boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  self := target = uid;
  if not public.match_can_view(uid, target) then
    if exists (select 1 from public.friendships f where f.a = least(uid, target) and f.b = greatest(uid, target) and f.status = 'accepted')
      then return jsonb_build_object('hidden', true, 'rows', '[]'::jsonb, 'more', false); end if;
    raise exception 'not friend' using errcode = '42501';
  end if;

  with last20 as (
    select r.match_id, r.payload, r.exp_gain, r.coin_gain, r.created_at
      from public.match_records r where r.user_id = target order by r.created_at desc limit 20),
  shown as (select * from last20 where jsonb_typeof(payload #> '{perf,sc}') = 'array'),   -- 12-10 以前的舊紀錄沒有比分，不列
  page as (select * from shown where p_before is null or created_at < p_before order by created_at desc limit 10)
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.match_id, 'at', p.created_at, 'p', p.payload,
           'exp', case when self then p.exp_gain end, 'coin', case when self then p.coin_gain end,
           'b', b.match_id is not null,
           'map', b.data->>'map',
           'rd', (select (c->>'delta')::int from public.ranked_matches rm, jsonb_array_elements(rm.data->'changes') c
                   where rm.id = b.data->>'rk' and c->>'player' = target::text
                     and rm.created_at between p.created_at - interval '1 hour' and p.created_at + interval '1 hour' limit 1)
         ) order by p.created_at desc), '[]'::jsonb),
         exists (select 1 from shown s where s.created_at < (select min(pg.created_at) from page pg))
    into v_rows, v_more
    from page p left join public.match_boards b on b.match_id = p.match_id;

  if p_before is null then
    select jsonb_build_object(
             'n', count(*),
             'w', count(*) filter (where (payload->>'won')::boolean and not coalesce((payload->>'partial')::boolean, false)),
             'l', count(*) filter (where not coalesce((payload->>'won')::boolean, false) and not coalesce((payload->>'partial')::boolean, false)),
             'mvp', count(*) filter (where coalesce((payload #>> '{perf,mvp}')::boolean, false)),
             'rt', round(avg((payload #>> '{perf,rt}')::numeric) filter (where not coalesce((payload->>'partial')::boolean, false))))
      into v_st
      from (select r.payload from public.match_records r where r.user_id = target order by r.created_at desc limit 20) x
     where jsonb_typeof(payload #> '{perf,sc}') = 'array';
  end if;

  return jsonb_build_object('rows', v_rows, 'more', v_more)
         || case when v_st is not null then jsonb_build_object('stats', v_st) else '{}'::jsonb end
         || case when self then jsonb_build_object('hidden', coalesce((select m.hidden from public.match_privacy m where m.user_id = uid), false)) else '{}'::jsonb end;
end; $$;
revoke all on function public.match_list(text, timestamptz) from public, anon;
grant execute on function public.match_list(text, timestamptz) to authenticated;

-- ---------- 點開一場：那場的全場計分板＋逐分紀錄（只限那個人最近 20 場裡的比賽） ----------
drop function if exists public.match_board_get(text, uuid);
create or replace function public.match_board_get(p_match text, p_nick text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid := public.match_target(p_nick);
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.match_can_view(uid, target) then raise exception 'not friend' using errcode = '42501'; end if;
  if not exists (select 1 from (select r.match_id from public.match_records r where r.user_id = target order by r.created_at desc limit 20) x
                  where x.match_id = p_match) then return null; end if;
  return (select b.data from public.match_boards b where b.match_id = p_match);
end; $$;
revoke all on function public.match_board_get(text, text) from public, anon;
grant execute on function public.match_board_get(text, text) to authenticated;

-- ---------- 設定：對戰紀錄給好友看（hidden＝true 是不給看） ----------
create or replace function public.match_privacy_set(p_hidden boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.match_privacy(user_id, hidden, updated_at) values (uid, coalesce(p_hidden, false), now())
    on conflict (user_id) do update set hidden = excluded.hidden, updated_at = now();
  return coalesce(p_hidden, false);
end; $$;
revoke all on function public.match_privacy_set(boolean) from public, anon;
grant execute on function public.match_privacy_set(boolean) to authenticated;

commit;
