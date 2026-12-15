-- 12-16 使用者「結束後可以幫隊友或對手點讚，大家累積讚數看人氣」：只算積分賽（自訂房間不算）
--   誰按讚由台北伺服器判斷（同一場、真人、不是自己、一場對同一個人一次），伺服器用 service_role 寫進來；網頁不能直接寫
--   讀：個人檔案 public_likes(暱稱)；大廳名條由伺服器 likes_of() 讀好一起送
begin;
create table if not exists public.player_likes (
  match text not null,
  giver uuid not null references auth.users(id) on delete cascade,
  receiver uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (match, giver, receiver),
  check (giver <> receiver)
);
create table if not exists public.player_like_totals (
  player uuid primary key references auth.users(id) on delete cascade,
  likes integer not null default 0
);
alter table public.player_likes enable row level security;        -- 沒有任何 policy：只有 service_role 讀寫
alter table public.player_like_totals enable row level security;
revoke all on public.player_likes, public.player_like_totals from public, anon, authenticated;

-- 伺服器：記一個讚（同一場同一對只算一次），回傳收到的人現在總共幾個讚
create or replace function public.like_give(p_match text, p_giver uuid, p_receiver uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_giver = p_receiver or char_length(coalesce(p_match, '')) not between 1 and 80 then return null; end if;
  insert into public.player_likes(match, giver, receiver) values (p_match, p_giver, p_receiver) on conflict do nothing;
  if found then
    insert into public.player_like_totals(player, likes) values (p_receiver, 1)
      on conflict (player) do update set likes = public.player_like_totals.likes + 1;
  end if;
  select likes into n from public.player_like_totals where player = p_receiver;
  return coalesce(n, 0);
end; $$;
revoke all on function public.like_give(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.like_give(text, uuid, uuid) to service_role;

-- 伺服器：一次查好幾個帳號的讚數（進大廳時查自己的，名條給隊友看）
create or replace function public.likes_of(p_players uuid[]) returns table(player uuid, likes integer)
language sql stable security definer set search_path = '' as $$
  select t.player, t.likes from public.player_like_totals t where t.player = any(p_players);
$$;
revoke all on function public.likes_of(uuid[]) from public, anon, authenticated;
grant execute on function public.likes_of(uuid[]) to service_role;

-- 個人檔案：看某個暱稱的讚數（要登入）
create or replace function public.public_likes(p_nickname text) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return (select coalesce(t.likes, 0) from public.profiles p
    left join public.player_like_totals t on t.player = p.id where p.nickname = btrim(p_nickname));
end; $$;
revoke all on function public.public_likes(text) from public, anon;
grant execute on function public.public_likes(text) to authenticated;
commit;
