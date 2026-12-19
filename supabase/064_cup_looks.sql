-- 064 辦比賽：名單帶角色外觀（12-20 使用者「想要真的放他們的角色的頒獎台 然後後面就算比賽時間已過了再點進這個比賽也還是能看到這個畫面」）
--   cup_view（點進一場）每個真人多 look＝帳號外觀（profiles.appearance，排行榜本來就公開）→ 大廳結束的盃賽畫角色頒獎台；
--   cup_server_entries（台北用）也多 look → 決賽打完，比賽頁的頒獎畫面用。假人沒有 look（照名字給固定的電腦臉）。
--   在 Supabase → SQL Editor 貼上整段執行一次（可重複執行）。要先執行過 061。
begin;

create or replace function public.cup_view(c public.cups, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.cup_card(c, uid) || jsonb_build_object('bracket', c.bracket,
    'teams', coalesce((select jsonb_agg(jsonb_build_object('t', x.team, 'names', x.names) order by x.team) from (
      select y.team, jsonb_agg(y.o order by y.k, y.at) names from (
        select e.team, 0 k, e.created_at at, jsonb_build_object('name', coalesce(p.nickname, '球友'), 'checked', e.checked_at is not null, 'me', e.user_id = uid, 'look', p.appearance) o
          from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = c.id
        union all
        select f.team, 1, f.created_at, jsonb_build_object('name', f.name, 'checked', true, 'me', false, 'fake', true)
          from public.cup_fakes f where f.cup_id = c.id) y group by y.team) x), '[]'::jsonb));
$$;
revoke all on function public.cup_view(public.cups, uuid) from public, anon, authenticated;

create or replace function public.cup_server_entries(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.o order by x.k, x.at), '[]'::jsonb) from (
    select 0 k, e.created_at at, jsonb_build_object('u', e.user_id, 'name', coalesce(p.nickname, '球友'), 'team', e.team, 'at', e.created_at, 'checked', e.checked_at is not null, 'look', p.appearance) o
      from public.cup_entries e left join public.profiles p on p.id = e.user_id where e.cup_id = p_id
    union all
    select 1, f.created_at, jsonb_build_object('u', null, 'name', f.name, 'team', f.team, 'at', f.created_at, 'checked', true, 'fake', true)
      from public.cup_fakes f where f.cup_id = p_id) x;
$$;
revoke all on function public.cup_server_entries(bigint) from public, anon, authenticated;
grant execute on function public.cup_server_entries(bigint) to service_role;

commit;
