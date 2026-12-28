-- 096（2026-12-28，使用者挑第 3 批造型「4不要 其他要」，15 樣）：商店多 12 件、球衣多 3 款花紋。
--   12 件每件 200 金幣，全部放第 1 批：使用者說商店「一直都賣」，不每週換。以後加新的也放 1，放 2 就會變成每週輪流。
--   球衣花紋從 22 款變 25 款（代碼 0～9、a～o），新的 3 款免費，不進商店。
--   要先執行過 090。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。買過的、金幣、身上戴的都不會動。
--   貼過之後不要再貼 018、090，會把新花紋擋掉；再貼 087 沒關係。
begin;

insert into public.shop_items(id, kind, pos, code, spray, price, batch, sort) values
  ('deco4',     'eq', 13, '4', null, 200, 1, 41),   -- 惡魔角
  ('deco5',     'eq', 13, '5', null, 200, 1, 42),   -- 天使光環
  ('deco6',     'eq', 13, '6', null, 200, 1, 43),   -- 兔耳
  ('deco7',     'eq', 13, '7', null, 200, 1, 44),   -- 扶桑花
  ('deco8',     'eq', 13, '8', null, 200, 1, 45),   -- 黃色小鴨
  ('glasses8',  'eq', 3,  '8', null, 200, 1, 46),   -- 愛心墨鏡
  ('glasses9',  'eq', 3,  '9', null, 200, 1, 47),   -- 星星墨鏡
  ('glasses10', 'eq', 3,  'a', null, 200, 1, 48),   -- 像素墨鏡
  ('glasses11', 'eq', 3,  'b', null, 200, 1, 49),   -- 夕陽風鏡
  ('shoe17',    'eq', 12, 'h', null, 200, 1, 50),   -- 潑漆
  ('shoe18',    'eq', 12, 'i', null, 200, 1, 51),   -- 豹紋
  ('shoe19',    'eq', 12, 'j', null, 200, 1, 52)    -- 鯊魚
on conflict (id) do update set kind = excluded.kind, pos = excluded.pos, code = excluded.code, spray = excluded.spray, price = excluded.price, batch = excluded.batch, sort = excluded.sort;

-- 球衣格式檢查（090）：只把花紋那一碼從 0～l 放寬到 0～o，其他一個字都不變
create or replace function public.jersey_code_ok(c text) returns boolean
language sql immutable set search_path = '' as $$
  select c ~ '^j1[0-3][01][0-9a-o][0-9a-r]{5}[0-3][0-7][0-3]~[^~]{0,8}~[^~]{0,8}$'
    and c !~ '[[:cntrl:]]' and c !~ U&'[\0080-\009F\2028\2029]'
    and split_part(c, '~', 2) = btrim(split_part(c, '~', 2)) and split_part(c, '~', 3) = btrim(split_part(c, '~', 3))
    and not public.jersey_text_bad(split_part(c, '~', 2)) and not public.jersey_text_bad(split_part(c, '~', 3));
$$;
revoke all on function public.jersey_code_ok(text) from public, anon;
commit;

-- 執行完應該看到：全部商品 31、現在在賣 31、新花紋可以存 true
select count(*) as "全部商品", count(*) filter (where public.shop_on_sale(i)) as "現在在賣", public.jersey_code_ok('j100o00000000~~') as "新花紋可以存" from public.shop_items i;
