-- 12-24 使用者：球隊徽章改成大家自己設計（用零件拼：外框、底紋、顏色、圖案、裝飾、要不要放隊名）。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。等正式站換成有「設計隊徽」的版本再貼：
--   測試站和正式站共用資料庫，太早貼的話，在測試站存的新隊徽，舊版正式站會顯示成一串代碼。
-- 隊徽存成一小段代碼（像 c1.shield.half.teal.navy.cream.eagle.own.none.0），放在原本的徽章欄位，不存圖片。
--   代碼只有小寫英文和數字，畫面只認得自己有的零件，所以放不進文字或圖片。隊名不存在代碼裡，改隊名隊徽會跟著換。
-- 規則：隊長、副隊長可以設計；球隊 2 級開放；每次存檔 1000 球隊資金；買過舊徽章的球隊第一次免費。
--   舊徽章照樣能用；最新一次設計的隊徽和舊徽章可以免費換來換去（用原本的 set_team_badge）。
begin;
create or replace function public.team_crest_ok(c text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(c ~ '^c1([.][a-z0-9]{1,10}){8}[.][01]$', false); $$;

create or replace function public.set_team_crest(p_crest text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me record; t public.teams; price integer := 1000;
begin
  select * into me from public.team_me();
  if me.my_role not in ('owner', 'vice') then raise exception 'not manager'; end if;
  if not public.team_crest_ok(p_crest) then raise exception 'bad crest'; end if;
  select * into t from public.teams where id = me.tid for update;
  if public.team_level(t.exp) < 2 then raise exception 'shop locked'; end if;
  if p_crest = any (t.badges) then raise exception 'same crest'; end if;   -- 沒改過就不扣錢
  if cardinality(t.badges) > 0 and not exists (select 1 from unnest(t.badges) b where public.team_crest_ok(b)) then price := 0; end if;
  if t.funds < price then raise exception 'funds'; end if;
  update public.teams set funds = funds - price, badge = p_crest,
    badges = array(select b from unnest(t.badges) with ordinality u(b, n) where not public.team_crest_ok(b) order by n) || p_crest
  where id = me.tid;
  perform public.team_log_add(me.tid, 'buy', auth.uid(), null, jsonb_build_object('item', 'crest', 'price', price));
  return jsonb_build_object('funds', t.funds - price, 'price', price);
end; $$;
revoke all on function public.set_team_crest(text) from public, anon;
grant execute on function public.set_team_crest(text) to authenticated;
commit;

-- 執行完應該看到：可以用 = true、擋得住 = true
select public.team_crest_ok('c1.shield.half.teal.navy.cream.eagle.own.none.0') as "可以用", not public.team_crest_ok('c1.<b>.half.teal.navy.cream.eagle.own.none.0') as "擋得住";
