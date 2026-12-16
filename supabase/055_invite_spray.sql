-- 055（2026-12-17）：邀請好友送「我的我的」噴漆 mybad
--   使用者 12-16：「邀請好友來玩並且好友解完新手教學」才送；防刷照建議四條：
--     1. 只算點了連結以後才新建的帳號（帳號建立 3 天內才能記邀請人）
--     2. 同一台裝置登入過邀請人帳號的不算（邀請人開邀請信時記下裝置；被邀的人記邀請人、完成教學時都會比對）
--     3. 自己邀自己不算
--     4. 邀到 1 位就送（噴漆只會加一次）
--   邀請代碼＝帳號 id 去掉「-」的前 12 碼（不用另外存）。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 038（player_progress.sprays）。

create table if not exists public.invite_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device text not null,
  at timestamptz not null default now(),
  primary key (user_id, device)
);
create table if not exists public.invites (
  invitee uuid primary key references auth.users(id) on delete cascade,
  inviter uuid not null references auth.users(id) on delete cascade,
  device text,
  at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists invites_inviter on public.invites(inviter);
alter table public.invite_devices enable row level security;   -- 沒有任何 policy：只能透過下面的函式讀寫
alter table public.invites enable row level security;

-- 開邀請信：記下這台裝置是自己的，回傳自己的邀請代碼、幾個人用連結註冊、幾個人完成教學、拿到噴漆沒
create or replace function public.my_invite(p_device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_device ~ '^[a-z0-9]{8,40}$' then
    insert into public.invite_devices(user_id, device) values (uid, p_device) on conflict (user_id, device) do update set at = now();
  end if;
  return jsonb_build_object(
    'code', left(replace(uid::text, '-', ''), 12),
    'joined', (select count(*) from public.invites where inviter = uid),
    'done', (select count(*) from public.invites where inviter = uid and done_at is not null),
    'got', coalesce((select 'mybad' = any(sprays) from public.player_progress where user_id = uid), false));
end; $$;

-- 新帳號第一次登入：記下是誰邀的（只記一次）
create or replace function public.set_inviter(p_code text, p_device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inv uuid; born timestamptz;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_code is null or p_code !~ '^[0-9a-f]{12}$' then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if exists (select 1 from public.invites where invitee = uid) then return jsonb_build_object('ok', false, 'why', 'already'); end if;
  select created_at into born from auth.users where id = uid;
  if born is null or born < now() - interval '3 days' then return jsonb_build_object('ok', false, 'why', 'old'); end if;
  select id into inv from auth.users where left(replace(id::text, '-', ''), 12) = p_code limit 1;
  if inv is null then return jsonb_build_object('ok', false, 'why', 'none'); end if;
  if inv = uid then return jsonb_build_object('ok', false, 'why', 'self'); end if;
  if p_device is not null and exists (select 1 from public.invite_devices where user_id = inv and device = p_device) then
    return jsonb_build_object('ok', false, 'why', 'device');
  end if;
  insert into public.invites(invitee, inviter, device) values (uid, inv, p_device) on conflict (invitee) do nothing;
  return jsonb_build_object('ok', true);
end; $$;

-- 被邀的人玩完新手教學：邀請人拿到噴漆（同一台裝置後來登入過邀請人帳號的也不算）
create or replace function public.finish_invite() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.invites;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into r from public.invites where invitee = uid for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'none'); end if;
  if r.done_at is not null then return jsonb_build_object('ok', false, 'why', 'done'); end if;
  if r.device is not null and exists (select 1 from public.invite_devices where user_id = r.inviter and device = r.device) then
    return jsonb_build_object('ok', false, 'why', 'device');
  end if;
  update public.invites set done_at = now() where invitee = uid;
  insert into public.player_progress(user_id) values (r.inviter) on conflict (user_id) do nothing;
  update public.player_progress set sprays = array_append(sprays, 'mybad'), updated_at = now()
    where user_id = r.inviter and not ('mybad' = any(sprays));
  return jsonb_build_object('ok', true);
end; $$;

revoke all on function public.my_invite(text) from public, anon;
revoke all on function public.set_inviter(text, text) from public, anon;
revoke all on function public.finish_invite() from public, anon;
grant execute on function public.my_invite(text) to authenticated;
grant execute on function public.set_inviter(text, text) to authenticated;
grant execute on function public.finish_invite() to authenticated;
