-- 057（2026-12-17）：每個人只能邀 1 位（使用者 12-17「只能邀1位」）
--   第 1 位朋友用了你的連結以後，連結就失效，別人再點也不算。只換 055 的 set_inviter，其他不變。要先執行過 055。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
-- 新帳號第一次登入：記下是誰邀的（只記一次）；057：邀請人已經邀過 1 位就不收（why＝full）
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
  perform pg_advisory_xact_lock(hashtext('invite:' || inv::text));   -- 兩個朋友同時點：一個一個來
  if exists (select 1 from public.invites where inviter = inv) then return jsonb_build_object('ok', false, 'why', 'full'); end if;
  insert into public.invites(invitee, inviter, device) values (uid, inv, p_device) on conflict (invitee) do nothing;
  return jsonb_build_object('ok', true);
end; $$;

revoke all on function public.set_inviter(text, text) from public, anon;
grant execute on function public.set_inviter(text, text) to authenticated;
