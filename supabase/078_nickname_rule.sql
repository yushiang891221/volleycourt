-- 12-24 使用者：「名字都要限制在8個字不能用符號不能髒話這樣」。
-- 取名：取好就不能再改（12-24 使用者「取好就不准再改」；錯誤訊息 locked nickname）。管理員在 SQL Editor 裡還是能改。
-- 新名字：2～8 個字（錯誤訊息 long nickname）、只能用文字和數字（symbol nickname）。髒話 046、表情符號 053 已經有擋。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
-- 能用的字跟 js/profanity.js 的 NICK_CHARS 同一份範圍（中文、注音、英文、數字、日文、韓文、泰文、俄文…）；
--   _ . ~ - *、【】「」、全形標點、箭頭、方塊、空格、看不見的空白字都不行（12-24 使用者「不行有空格」）。
-- 已經取好的名字不會被改，也不會擋住他改外觀；只有「換成新名字」時檢查。
begin;
create or replace function public.vb_symbol_name(t text) returns boolean
language sql immutable parallel safe set search_path = '' as $fn$
  select t is not null and t !~ U&'^[\0030-\0039\0041-\005A\0061-\007A\00C0-\00D6\00D8-\00F6\00F8-\01BF\01C4-\024F\1E00-\1EFF\0386-\0386\0388-\03CE\0400-\0481\048A-\052F\0E01-\0E3A\0E40-\0E4E\0E50-\0E59\3005-\3005\3007-\3007\3041-\3096\309D-\309E\30A1-\30FA\30FC-\30FE\3105-\312F\31A0-\31BF\3131-\3163\AC00-\D7A3\3400-\4DBF\4E00-\9FFF\F900-\FAFF\+020000-\+0323AF\FF10-\FF19\FF21-\FF3A\FF41-\FF5A\FF66-\FF9F]+$'
$fn$;

create or replace function public.vb_profiles_rule_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if tg_op = 'UPDATE' and old.nickname is not null and new.nickname is distinct from old.nickname
     and current_user in ('authenticated', 'anon') then raise exception 'locked nickname' using errcode = 'P0001'; end if;
  if new.nickname is not null and (tg_op = 'INSERT' or new.nickname is distinct from old.nickname) then
    if char_length(new.nickname) not between 2 and 8 then raise exception 'long nickname' using errcode = 'P0001'; end if;
    if public.vb_symbol_name(new.nickname) then raise exception 'symbol nickname' using errcode = 'P0001'; end if;
  end if;
  return new;
end $fn$;

drop trigger if exists vb_profiles_rule_guard on public.profiles;
create trigger vb_profiles_rule_guard before insert or update of nickname on public.profiles
  for each row execute function public.vb_profiles_rule_guard();
commit;

-- 想看現在有哪些人的名字不合新規則（不會改他們的名字，只是列出來）：
-- select nickname from public.profiles where char_length(nickname) > 8 or public.vb_symbol_name(nickname) or public.vb_bad_name(nickname);
