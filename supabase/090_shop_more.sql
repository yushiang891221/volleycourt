-- 090（2026-12-25，使用者選好第 2 批造型，16 樣全部要）：商店多 12 件、多一格「頭飾」、球衣多 4 款花紋。
--   12 件全部放第 1 批：使用者說商店「一直都賣」，不每週換。以後加新的也放 1，放 2 就會變成每週輪流。
--   頭飾（deco）是新的配件格，接在球鞋後面＝配件代碼第 13 個字。長度檢查（086 look_equip_ok）本來就收得下，不用改；
--     「頭上只能戴一樣」是網頁在擋（js/appearance.js HEAD_ONE），資料庫沒有這條，也不用改。
--   球衣花紋從 18 款變 22 款（代碼 0～9、a～l），新的 4 款免費，不進商店。
--   要先執行過 087。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。買過的、金幣、身上戴的都不會動。
--   貼過之後不要再貼 018，會把新花紋擋掉；再貼 087 沒關係。
begin;

alter table public.shop_items drop constraint if exists shop_items_pos_check;
alter table public.shop_items add constraint shop_items_pos_check check (pos between 2 and 13);

insert into public.shop_items(id, kind, pos, code, spray, price, batch, sort) values
  ('band7',    'eq', 7,  '7', null, 200, 1, 21),   -- 火焰頭帶
  ('band8',    'eq', 7,  '8', null, 200, 1, 22),   -- 櫻花頭帶
  ('glasses5', 'eq', 3,  '5', null, 200, 1, 23),   -- 粉鏡墨鏡
  ('glasses6', 'eq', 3,  '6', null, 200, 1, 24),   -- 極光墨鏡
  ('glasses7', 'eq', 3,  '7', null, 200, 1, 25),   -- 白框墨鏡
  ('shoe13',   'eq', 12, 'd', null, 200, 1, 26),   -- 冰晶藍
  ('shoe14',   'eq', 12, 'e', null, 200, 1, 27),   -- 熔岩
  ('shoe15',   'eq', 12, 'f', null, 200, 1, 28),   -- 香檳金
  ('shoe16',   'eq', 12, 'g', null, 200, 1, 29),   -- 薄荷
  ('deco1',    'eq', 13, '1', null, 200, 1, 30),   -- 蝴蝶結
  ('deco2',    'eq', 13, '2', null, 200, 1, 31),   -- 星星髮夾
  ('deco3',    'eq', 13, '3', null, 400, 1, 32)    -- 小皇冠
on conflict (id) do update set kind = excluded.kind, pos = excluded.pos, code = excluded.code, spray = excluded.spray, price = excluded.price, batch = excluded.batch, sort = excluded.sort;

-- 球衣格式檢查（018）：只把花紋那一碼從 0～h 放寬到 0～l，其他一個字都不變
create or replace function public.jersey_code_ok(c text) returns boolean
language sql immutable set search_path = '' as $$
  select c ~ '^j1[0-3][01][0-9a-l][0-9a-r]{5}[0-3][0-7][0-3]~[^~]{0,8}~[^~]{0,8}$'
    and c !~ '[[:cntrl:]]' and c !~ U&'[\0080-\009F\2028\2029]'
    and split_part(c, '~', 2) = btrim(split_part(c, '~', 2)) and split_part(c, '~', 3) = btrim(split_part(c, '~', 3))
    and not public.jersey_text_bad(split_part(c, '~', 2)) and not public.jersey_text_bad(split_part(c, '~', 3));
$$;
revoke all on function public.jersey_code_ok(text) from public, anon;
commit;

-- 執行完應該看到：全部商品 19、現在在賣 19、新花紋可以存 true
select count(*) as "全部商品", count(*) filter (where public.shop_on_sale(i)) as "現在在賣", public.jersey_code_ok('j100l00000000~~') as "新花紋可以存" from public.shop_items i;
