-- 094 進大廳的讀取合成一次（使用者 2026-12-28「開始做開大廳讀取合成一次」，資料庫硬碟額度一直超過）
--   以前開一次大廳要打資料庫十幾次；貼了這個，網頁把同一刻要讀的包成一包，一次讀回來。
--   只是「一次叫好幾個原本就有的函式」：原本的函式都不改，誰能讀什麼也不變（用玩家自己的身分叫）。
--   其中一個讀失敗：那一個不放進結果，網頁自己再單獨讀，其他照常。
--   沒貼會怎樣：網頁照舊一個一個讀，不會壞，只是省不到。
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行，不動任何資料）。
begin;

-- p：{ "函式名": { 參數 }, … }，只認下面這幾個；回 { "函式名": 結果 }
create or replace function public.lobby_open(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare k text; a jsonb; v jsonb; r jsonb := '{}'::jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'bad request'; end if;
  for k, a in select * from jsonb_each(p) loop
    begin
      case k
        when 'profile' then select to_jsonb(x) into v from (select id, nickname, appearance from public.profiles where id = auth.uid()) x;
        when 'my_looks' then v := public.my_looks();
        when 'my_team' then v := public.my_team();
        when 'my_team_wear' then v := to_jsonb(public.my_team_wear());
        when 'my_progress' then select to_jsonb(x) into v from public.my_progress() x;
        when 'my_missions' then v := public.my_missions(coalesce((a->>'p_dry')::boolean, false));
        when 'cup_list' then v := public.cup_list();
        when 'team_chat_since' then v := public.team_chat_since(coalesce((a->>'p_after')::bigint, 0));
        when 'heartbeat' then v := public.heartbeat(a->>'p_dev');
        else continue;
      end case;
      r := r || jsonb_build_object(k, v);
    exception when others then null;   -- 這一個讀不到：不放進結果
    end;
  end loop;
  return r;
end $$;
revoke all on function public.lobby_open(jsonb) from public, anon;
grant execute on function public.lobby_open(jsonb) to authenticated;

commit;
