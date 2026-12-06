-- 2026-12-07 保段盾牌（使用者定）：新手以上每升到一個新段位拿 2 個；在段位底分再輸、會掉段時用掉 1 個、分數停在底分；
--   分數往上不補；用完再輸到底分以下就掉段。怎麼算由台北伺服器決定（js/ranks.js applyShields），這裡只存結果。
-- shields：剩幾個；shield_floor：盾牌屬於哪個段位（那個段位的底分，例如 新手＝1001）。換了段位、底分對不上就當 0 個
begin;

alter table public.ranked_ratings add column if not exists shields integer not null default 0;
alter table public.ranked_ratings add column if not exists shield_floor integer not null default 0;

-- 已經定級、在新手以上的人：先送目前段位 2 個（上線那一刻當作剛升上來）
update public.ranked_ratings set shields = 2,
  shield_floor = case when rating >= 10000 then 10000 when rating >= 9001 then 9001 when rating >= 8001 then 8001
    when rating >= 6001 then 6001 when rating >= 5001 then 5001 when rating >= 3001 then 3001
    when rating >= 2001 then 2001 else 1001 end
  where games >= 10 and rating >= 1001;

-- 查分數多回傳盾牌（回傳欄位變了要先刪再建）
drop function if exists public.ranked_ratings_of(uuid[], text);
create function public.ranked_ratings_of(p_players uuid[], p_mode text)
returns table (player uuid, rating integer, games integer, wins integer, losses integer, shields integer, shield_floor integer)
language sql stable security definer set search_path = '' as $$
  select u.id, coalesce(r.rating, 1000), coalesce(r.games, 0), coalesce(r.wins, 0), coalesce(r.losses, 0), coalesce(r.shields, 0), coalesce(r.shield_floor, 0)
  from unnest(p_players[1:12]) as u(id)
  left join public.ranked_ratings r on r.player = u.id and r.mode = p_mode
$$;
revoke all on function public.ranked_ratings_of(uuid[], text) from public, anon;
grant execute on function public.ranked_ratings_of(uuid[], text) to authenticated, service_role;

-- 伺服器回報一場：p_changes 每筆可以多帶 "shields"、"floor"（伺服器算好的盾牌）；沒帶就不動
create or replace function public.ranked_report(p_match text, p_mode text, p_changes jsonb, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c jsonb; pid uuid; d integer; w boolean; s integer; f integer; out jsonb := '{}'::jsonb; nr integer;
begin
  if p_mode not in ('2v2', '6v6') then raise exception 'bad mode'; end if;
  if p_match is null or length(p_match) < 8 or length(p_match) > 80 then raise exception 'bad match'; end if;
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) < 1 or jsonb_array_length(p_changes) > 12 then raise exception 'bad changes'; end if;
  insert into public.ranked_matches(id, mode, data) values (p_match, p_mode, coalesce(p_data, '{}'::jsonb) || jsonb_build_object('changes', p_changes))
    on conflict (id) do nothing;
  if not found then return jsonb_build_object('dup', true); end if;
  for c in select * from jsonb_array_elements(p_changes) loop
    pid := (c->>'player')::uuid; d := greatest(-100, least(100, coalesce((c->>'delta')::integer, 0))); w := coalesce((c->>'won')::boolean, false);
    s := case when c ? 'shields' then greatest(0, least(2, (c->>'shields')::integer)) end;   -- greatest/least 會略過空值，沒帶要另外判斷
    f := case when c ? 'floor' then greatest(0, least(10000, (c->>'floor')::integer)) end;
    insert into public.ranked_ratings as r (player, mode, rating, games, wins, losses, peak, last_played, shields, shield_floor)
      values (pid, p_mode, greatest(0, 1000 + d), 1, case when w then 1 else 0 end, case when w then 0 else 1 end, greatest(1000, 1000 + d), now(), coalesce(s, 0), coalesce(f, 0))
      on conflict (player, mode) do update set
        rating = greatest(0, r.rating + d), games = r.games + 1,
        wins = r.wins + case when w then 1 else 0 end, losses = r.losses + case when w then 0 else 1 end,
        peak = greatest(r.peak, r.rating + d), last_played = now(),
        shields = coalesce(s, r.shields), shield_floor = coalesce(f, r.shield_floor)
      returning rating into nr;
    out := out || jsonb_build_object(pid::text, nr);
  end loop;
  return jsonb_build_object('ratings', out);
end $$;
revoke all on function public.ranked_report(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.ranked_report(text, text, jsonb, jsonb) to service_role;

commit;
