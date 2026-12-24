-- 12-24 使用者：「介面不能有 玩家要打字那些當然可以 名字不行」：球隊名字不能有表情符號（錯誤訊息 emoji name，網頁顯示「名字不能放表情符號」）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。
-- 範圍用 053 的 vb_emoji_name。暱稱（053）、盃賽名稱和冠軍稱號（071）本來就會擋；盃賽隊名是從球隊名字抄的，擋球隊就夠；房名在台北伺服器。
-- 已經取好的隊名不會被改，也不影響球隊其他功能；只有「建隊、換成新隊名」時檢查。
begin;
create or replace function public.vb_teams_emoji_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if (tg_op = 'INSERT' or new.name is distinct from old.name) and public.vb_emoji_name(new.name) then
    raise exception 'emoji name' using errcode = 'P0001';
  end if;
  return new;
end $fn$;

drop trigger if exists vb_teams_emoji_guard on public.teams;
create trigger vb_teams_emoji_guard before insert or update of name on public.teams
  for each row execute function public.vb_teams_emoji_guard();
commit;

-- 執行完下面會列出：以前取的名字裡，有表情符號的各有幾個（只數數量，不改任何人的名字）
select (select count(*) from public.profiles where public.vb_emoji_name(nickname)) as "暱稱有表情符號",
       (select count(*) from public.teams where public.vb_emoji_name(name)) as "隊名有表情符號",
       (select count(*) from public.cups where public.vb_emoji_name(name) or public.vb_emoji_name(title)) as "盃賽有表情符號";
