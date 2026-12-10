-- 12-10 錯誤紀錄：玩家畫面、台北伺服器出錯時自動回報，管理平台「錯誤紀錄」分頁看；新錯誤／突然變多寄信提醒
--   只收 Cloudflare 的 /api/log（service_role）寫入；玩家、匿名都不能直接讀寫。
--   不存帳號、Email：「幾個人遇到」用每台裝置自己產生的隨機代號。
--   整份在 Supabase SQL Editor 執行（可以重複執行）。
begin;

-- 同一種錯誤合併成一筆（fp＝指紋：種類＋訊息＋出錯的函式）
create table if not exists public.error_groups (
  fp text primary key,
  src text not null,                       -- web（玩家畫面）／server（台北伺服器）
  kind text not null,                      -- js、promise、res（檔案載不到）、load、net（斷線）、game、gl、server、crash
  msg text not null,
  stack text,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  hits integer not null default 0,
  users integer not null default 0,
  last_ver text,
  vers jsonb not null default '{}'::jsonb,  -- 版本 → 次數
  devs jsonb not null default '{}'::jsonb,  -- 手機／電腦 → 次數
  envs jsonb not null default '{}'::jsonb,  -- 正式站／測試站 → 次數
  hour_at timestamptz not null default now(),
  hour_hits integer not null default 0,     -- 這一小時的次數（判斷突然變多）
  status text not null default 'new' check (status in ('new', 'seen', 'fixed', 'ignored')),
  reopened boolean not null default false,  -- 標成已修好之後，新版本又出現
  note text,
  fixed_vers jsonb,                         -- 標成已修好那時看過的版本（之後別的版本又出現＝復發）
  mailed_at timestamptz
);
create index if not exists error_groups_last on public.error_groups (last_at desc);

create table if not exists public.error_users (
  fp text not null references public.error_groups(fp) on delete cascade,
  who text not null,
  primary key (fp, who)
);

-- 每一次的詳細內容（只留 14 天；同一種錯誤每小時最多留 30 筆）
create table if not exists public.error_events (
  id bigserial primary key,
  fp text not null references public.error_groups(fp) on delete cascade,
  at timestamptz not null default now(),
  ver text, dev text, env text, page text,
  msg text, stack text,
  ctx jsonb
);
create index if not exists error_events_fp on public.error_events (fp, at desc);
create index if not exists error_events_at on public.error_events (at);

create table if not exists public.error_mail_days (
  day date primary key,
  n integer not null default 0
);

alter table public.error_groups enable row level security;
alter table public.error_users enable row level security;
alter table public.error_events enable row level security;
alter table public.error_mail_days enable row level security;
revoke all on public.error_groups, public.error_users, public.error_events, public.error_mail_days from public, anon, authenticated;
grant select, update, delete on public.error_groups to service_role;
grant select, delete on public.error_events to service_role;
grant select on public.error_users to service_role;

-- 寫入一批（最多 30 筆）：[{fp, src, kind, msg, stack, ver, dev, env, page, who, n, ctx}]
--   回傳要寄信的錯誤：第一次出現（斷線類不寄）、已修好又復發、一小時內超過 30 次（6 小時內寄過不再寄）；台灣時間每天最多寄 6 封
create or replace function public.log_errors(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e jsonb;
  g public.error_groups%rowtype;
  isnew boolean;
  cnt integer;
  ver text; dev text; env text;
  mail jsonb := '[]'::jsonb;
  why text;
  today date := (now() at time zone 'Asia/Taipei')::date;
  sent integer;
  newgroups integer;
begin
  if jsonb_typeof(p) <> 'array' then raise exception 'bad batch'; end if;
  select count(*) into newgroups from public.error_groups where first_at > now() - interval '1 hour';
  for e in select * from jsonb_array_elements(p) limit 30 loop
    if coalesce(e->>'fp', '') !~ '^[0-9a-f]{16}$' then continue; end if;
    cnt := least(greatest(coalesce((e->>'n')::integer, 1), 1), 1000);
    ver := left(coalesce(e->>'ver', '?'), 40); dev := left(coalesce(e->>'dev', '?'), 20); env := left(coalesce(e->>'env', '?'), 10);
    select * into g from public.error_groups where fp = e->>'fp' for update;
    isnew := not found;
    if isnew then
      if newgroups >= 100 then continue; end if;   -- 防灌：一小時最多 100 種新錯誤
      newgroups := newgroups + 1;
      insert into public.error_groups (fp, src, kind, msg, stack, last_ver)
      values (e->>'fp', left(coalesce(e->>'src', 'web'), 10), left(coalesce(e->>'kind', 'js'), 10), left(coalesce(e->>'msg', '?'), 500), left(e->>'stack', 2000), ver)
      returning * into g;
    end if;
    why := null;
    if isnew and g.kind <> 'net' then why := 'new'; end if;
    if g.status = 'fixed' and not coalesce(g.fixed_vers ? ver, false) then
      why := 'again';
      update public.error_groups set status = 'new', reopened = true where fp = g.fp;
    end if;
    if now() - g.hour_at > interval '1 hour' then
      update public.error_groups set hour_at = now(), hour_hits = cnt where fp = g.fp;
      g.hour_hits := cnt;
    else
      update public.error_groups set hour_hits = hour_hits + cnt where fp = g.fp;
      g.hour_hits := g.hour_hits + cnt;
    end if;
    if why is null and g.hour_hits >= 30 and g.hour_hits - cnt < 30 then why := 'spike'; end if;
    update public.error_groups set
      hits = hits + cnt, last_at = now(), last_ver = ver,
      vers = jsonb_set(vers, array[ver], to_jsonb(coalesce((vers->>ver)::integer, 0) + cnt)),
      devs = jsonb_set(devs, array[dev], to_jsonb(coalesce((devs->>dev)::integer, 0) + cnt)),
      envs = jsonb_set(envs, array[env], to_jsonb(coalesce((envs->>env)::integer, 0) + cnt))
    where fp = g.fp;
    if coalesce(e->>'who', '') ~ '^[A-Za-z0-9_-]{6,40}$' then
      insert into public.error_users (fp, who) values (g.fp, e->>'who') on conflict do nothing;
      if found then update public.error_groups set users = users + 1 where fp = g.fp; end if;
    end if;
    if (select count(*) from public.error_events where fp = g.fp and at > now() - interval '1 hour') < 30 then
      insert into public.error_events (fp, ver, dev, env, page, msg, stack, ctx)
      values (g.fp, ver, dev, env, left(e->>'page', 60), left(e->>'msg', 500), left(e->>'stack', 2000),
              case when jsonb_typeof(e->'ctx') = 'object' and length((e->'ctx')::text) <= 3000 then e->'ctx' else null end);
    end if;
    if why is not null and g.status <> 'ignored' and (g.mailed_at is null or g.mailed_at < now() - interval '6 hours' or why = 'again') then
      insert into public.error_mail_days (day, n) values (today, 0) on conflict do nothing;
      update public.error_mail_days set n = n + 1 where day = today and n < 6 returning n into sent;
      if sent is not null then
        update public.error_groups set mailed_at = now() where fp = g.fp;
        mail := mail || jsonb_build_object('fp', g.fp, 'why', why, 'kind', g.kind, 'src', g.src, 'msg', g.msg, 'ver', ver, 'dev', dev, 'env', env,
          'hits', g.hits + cnt, 'hour', g.hour_hits);
        sent := null;
      end if;
    end if;
  end loop;
  -- 偶爾清掉 14 天前的詳細內容
  if random() < 0.02 then delete from public.error_events where at < now() - interval '14 days'; end if;
  return jsonb_build_object('mail', mail);
end $$;

-- 管理平台按「已修好」：記下當時看過的版本
create or replace function public.error_set_status(p_fp text, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('new', 'seen', 'fixed', 'ignored') then raise exception 'bad status'; end if;
  update public.error_groups set status = p_status,
    reopened = case when p_status = 'new' then reopened else false end,
    fixed_vers = case when p_status = 'fixed' then vers else fixed_vers end,
    note = coalesce(p_note, note)
  where fp = p_fp;
end $$;

revoke all on function public.log_errors(jsonb), public.error_set_status(text, text, text) from public, anon, authenticated;
grant execute on function public.log_errors(jsonb), public.error_set_status(text, text, text) to service_role;
commit;
