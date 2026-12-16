-- 12-16 使用者「好友介面照草圖做」：右邊好友卡片要的資料，一次讀完
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。依賴：004 進度／球隊、026 天梯、052 默契值（都已執行）。
-- 只有已經是好友才讀得到；一起打的比賽＝兩人都有正式戰績（伺服器記的、不是中途離開）的同一場。
begin;

create index if not exists match_records_match_id on public.match_records (match_id);

create or replace function public.friend_detail(p_friend uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); f public.friendships; r jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into f from public.friendships where a = least(uid, p_friend) and b = greatest(uid, p_friend) and status = 'accepted';
  if not found then raise exception 'not friend'; end if;
  with g as (
    select m.won, m.n, m.sc, m.at, (m.won = o.won and m.sc is not distinct from o.sc) as same
    from (select x.match_id, (x.payload->>'won')::boolean as won, (x.payload #>> '{perf,n}')::int as n, x.payload #> '{perf,sc}' as sc, x.created_at as at
            from public.match_records x where x.user_id = uid and x.payload ? 'won' and not coalesce((x.payload->>'partial')::boolean, false)) m
    join (select y.match_id, (y.payload->>'won')::boolean as won, y.payload #> '{perf,sc}' as sc
            from public.match_records y where y.user_id = p_friend and y.payload ? 'won' and not coalesce((y.payload->>'partial')::boolean, false)) o
      on o.match_id = m.match_id
  )
  select jsonb_build_object(
    'id', p_friend,
    'name', coalesce(p.nickname, '球友'), 'look', p.appearance,
    'level', coalesce(pp.exp, 0) / 500 + 1,
    'r2', (select rating from public.ranked_ratings where player = p_friend and mode = '2v2'),
    'r6', (select rating from public.ranked_ratings where player = p_friend and mode = '6v6'),
    'team', (select t.name from public.team_members tm join public.teams t on t.id = tm.team_id where tm.user_id = p_friend),
    'aff', f.affinity,
    'games', (select count(*) from g),
    'same', (select count(*) from g where same),
    'sameWins', (select count(*) from g where same and won),
    'mode', (select n from g where n is not null group by n order by count(*) desc, n limit 1),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('won', won, 'same', same, 'n', n, 'sc', sc, 'at', at) order by at desc)
                        from (select * from g order by at desc limit 5) z), '[]'::jsonb))
  into r
  from public.profiles p left join public.player_progress pp on pp.user_id = p.id
  where p.id = p_friend;
  return r;
end; $$;
revoke all on function public.friend_detail(uuid) from public, anon;
grant execute on function public.friend_detail(uuid) to authenticated;

commit;
