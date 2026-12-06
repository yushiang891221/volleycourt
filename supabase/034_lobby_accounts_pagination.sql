-- WEB-034：大廳玩家名單分批載入，移除 500 個帳號的硬上限。
begin;

create or replace function public.lobby_accounts_page(
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (nickname text, last_seen_at timestamptz, total_count bigint)
language sql stable security definer set search_path = '' as $$
  with eligible as (
    select p.nickname, p.last_seen_at
    from public.profiles p
    where p.nickname is not null and auth.uid() is not null
  ),
  total as (
    select count(*)::bigint as total_count from eligible
  ),
  page_rows as (
    select e.nickname, e.last_seen_at
    from eligible e
    order by e.last_seen_at desc nulls last, e.nickname
    limit least(greatest(coalesce(p_limit, 100), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select page_rows.nickname, page_rows.last_seen_at, total.total_count
  from total left join page_rows on true
  order by page_rows.last_seen_at desc nulls last, page_rows.nickname;
$$;

revoke all on function public.lobby_accounts_page(integer, integer) from public, anon, authenticated;
grant execute on function public.lobby_accounts_page(integer, integer) to authenticated;

commit;
