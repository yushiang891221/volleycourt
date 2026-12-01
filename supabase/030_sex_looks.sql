-- 男生、女生各存一套外觀（2026-11-30）：換性別時原本那套不會不見，換電腦也在。
-- 現在正在用的那套還是 profiles.appearance（其他玩家看到的）；這張表多存兩套，只有自己讀得到。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。還沒執行時，兩套只存在玩家自己的電腦，不會出錯。
begin;

create table if not exists public.player_looks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  look_m text,
  look_f text,
  updated_at timestamptz not null default now()
);
alter table public.player_looks enable row level security;
revoke all on public.player_looks from public, anon, authenticated;

-- 代碼格式同 profiles.appearance（r1／r2），第 3 個字是性別（0 男、1 女）
create or replace function public.look_code_ok(c text, sex text) returns boolean
language sql immutable set search_path = '' as $$
  select c is null or (c ~ '^(r1[0-9a-z]{9}|r2[0-9a-z]{12})[0-9]{2}$' and substr(c, 3, 1) = sex);
$$;

create or replace function public.my_looks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_looks;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into r from public.player_looks where user_id = uid;
  return jsonb_build_object('m', r.look_m, 'f', r.look_f);
end; $$;

create or replace function public.set_my_looks(p_m text, p_f text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.look_code_ok(p_m, '0') or not public.look_code_ok(p_f, '1') then raise exception 'bad look'; end if;
  insert into public.player_looks(user_id, look_m, look_f) values (uid, p_m, p_f)
  on conflict (user_id) do update set look_m = excluded.look_m, look_f = excluded.look_f, updated_at = now();
end; $$;

revoke all on function public.look_code_ok(text, text) from public, anon;
revoke all on function public.my_looks() from public, anon;
revoke all on function public.set_my_looks(text, text) from public, anon;
grant execute on function public.my_looks() to authenticated;
grant execute on function public.set_my_looks(text, text) to authenticated;

commit;
