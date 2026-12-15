-- 好友私訊省流量（2026-12-16 使用者「大量玩家互相聊天會不會導致超大用量」）
-- 以前聊天視窗每 8 秒讀一次「最近 50 則」，沒新訊息也整包回來；改成只讀比上次新的（平常回 []）
-- 網頁先叫 dm_since，還沒貼這份時自動退回舊的 dm_history，不會壞
begin;
create or replace function public.dm_since(p_with uuid, p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.from_id = uid, 'body', m.body, 'at', m.created_at) order by m.id), '[]'::jsonb) into r
    from (select * from public.direct_messages
           where ((from_id = uid and to_id = p_with) or (from_id = p_with and to_id = uid)) and id > coalesce(p_after, 0)
           order by id desc limit 50) m;
  if r <> '[]'::jsonb then
    update public.direct_messages set read_at = now() where from_id = p_with and to_id = uid and read_at is null;
  end if;
  return r;
end; $$;
revoke all on function public.dm_since(uuid, bigint) from public, anon;
grant execute on function public.dm_since(uuid, bigint) to authenticated;
commit;
