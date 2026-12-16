-- 12-16 使用者截圖「emoji 名稱要擋」：暱稱不能用表情符號（錯誤訊息 emoji nickname，網頁顯示「暱稱不能用表情符號」）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。範圍跟 js/auth.js 的 EMOJI_NAME 一樣：
--   圖形符號（😱⚽⭐★♡）、國旗、變體選擇字元、零寬連接字、鍵帽。
-- 跟 046 髒話一樣：已經取好的名字不會被改，只有「新取／換成新名字」時檢查。
begin;
create or replace function public.vb_emoji_name(t text) returns boolean
language sql immutable parallel safe set search_path = '' as $fn$
  select t is not null and t ~ U&'[\+01F000-\+01FAFF\2300-\23FF\2600-\27BF\2B00-\2BFF\+0E0000-\+0E007F\FE00-\FE0F\200D\20E3]'
$fn$;

create or replace function public.vb_profiles_emoji_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if new.nickname is not null and (tg_op = 'INSERT' or new.nickname is distinct from old.nickname)
     and public.vb_emoji_name(new.nickname) then
    raise exception 'emoji nickname' using errcode = 'P0001';
  end if;
  return new;
end $fn$;

drop trigger if exists vb_profiles_emoji_guard on public.profiles;
create trigger vb_profiles_emoji_guard before insert or update of nickname on public.profiles
  for each row execute function public.vb_profiles_emoji_guard();
commit;

-- 想看現在有哪些人的名字有表情符號（不會改他們的名字，只是列出來）：
-- select id, nickname from public.profiles where public.vb_emoji_name(nickname);
