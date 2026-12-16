-- 056（2026-12-17）：邀請信顯示名字（使用者 12-17「都要」）
--   1. 邀請人：列出用自己連結加入的朋友暱稱，標「已加入／已完成教學」（最多 30 位，先加入的排前面）
--   2. 被邀的朋友：看得到自己是誰邀來的
--   只換 055 的 my_invite（多回傳 friends、by），其他不變。要先執行過 055。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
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
    'got', coalesce((select 'mybad' = any(sprays) from public.player_progress where user_id = uid), false),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('name', f.name, 'done', f.done) order by f.at)
      from (select coalesce(p.nickname, '') as name, i.done_at is not null as done, i.at
            from public.invites i left join public.profiles p on p.id = i.invitee
            where i.inviter = uid order by i.at limit 30) f), '[]'::jsonb),
    'by', (select coalesce(p.nickname, '') from public.invites i left join public.profiles p on p.id = i.inviter where i.invitee = uid));
end; $$;
revoke all on function public.my_invite(text) from public, anon;
grant execute on function public.my_invite(text) to authenticated;
