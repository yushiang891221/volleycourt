-- 12-16 使用者「好友默契值：有點像親密度，一起玩就可以累積」
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。依賴：005 好友、014／035 比賽紀錄（都已執行）。
-- 規則：好友一起打完一場（官方伺服器記戰績時），同隊 +3、對手 +1；中途離開（partial）不算。一場只算一次。
-- 等級：門檻 10／30／60／100／150／210／280／360／450（Lv1～Lv10），網頁照分數自己算等級。
begin;

alter table public.friendships add column if not exists affinity integer not null default 0;

create or replace function public.friend_affinity_on_match() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((new.payload->>'partial')::boolean, false) or not (new.payload ? 'won') then return new; end if;
  update public.friendships f set affinity = f.affinity + case
      when (o.payload->>'won') = (new.payload->>'won') and (o.payload #> '{perf,sc}') is not distinct from (new.payload #> '{perf,sc}') then 3 else 1 end
    from public.match_records o
    where o.match_id = new.match_id and o.user_id <> new.user_id
      and not coalesce((o.payload->>'partial')::boolean, false) and o.payload ? 'won'
      and f.a = least(o.user_id, new.user_id) and f.b = greatest(o.user_id, new.user_id) and f.status = 'accepted';
  return new;
end; $$;
revoke all on function public.friend_affinity_on_match() from public, anon, authenticated;
drop trigger if exists friend_affinity_on_match on public.match_records;
create trigger friend_affinity_on_match after insert on public.match_records for each row execute function public.friend_affinity_on_match();

-- 好友清單多一個 aff（默契值）
create or replace function public.friend_list() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id, 'nickname', coalesce(p.nickname, '球友'), 'appearance', p.appearance,
      'state', case when f.status = 'accepted' then 'friend' when f.requester = uid then 'outgoing' else 'incoming' end,
      'aff', case when f.status = 'accepted' then f.affinity else 0 end,
      'unread', (select count(*) from public.direct_messages m where m.from_id = o.id and m.to_id = uid and m.read_at is null))
      order by f.status, p.nickname)
    from public.friendships f
    cross join lateral (select case when f.a = uid then f.b else f.a end as id) o
    left join public.profiles p on p.id = o.id
    where f.a = uid or f.b = uid), '[]'::jsonb);
end; $$;

-- 打完比賽的成績面板用：只回好友暱稱＋默契值（不帶外觀，省流量）
create or replace function public.friend_names() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('n', coalesce(p.nickname, ''), 'aff', f.affinity))
    from public.friendships f
    cross join lateral (select case when f.a = uid then f.b else f.a end as id) o
    left join public.profiles p on p.id = o.id
    where (f.a = uid or f.b = uid) and f.status = 'accepted'), '[]'::jsonb);
end; $$;
revoke all on function public.friend_names() from public, anon;
grant execute on function public.friend_names() to authenticated;

commit;
