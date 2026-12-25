-- 087（2026-12-25，使用者選好 4 件）：金幣商店。
--   只用金幣買外觀，不抽獎、不收真錢、不影響強弱；原本免費的照樣免費。
--   現在只有一批（4 件），所以一直都賣。以後加第 2 批（batch 2），就會變成每週一（台灣時間）輪流換，換掉的會再回來。
--   買過就一直是你的，不在架上也能戴。
--   配件（kind=eq）＝配件代碼第 pos 個字是 code（js/avatar-toy.js encodeEquip；e 算第 1 個）；噴漆（kind=spray）買了就加進 player_progress.sprays，輪盤照舊能用。
--   沒買的配件，存外觀和讀外觀都會拿掉（跟耳機一樣）。
--   染髮（kind=dye，使用者 12-25）：髮尾免費；臉旁挑染、瀏海換色、內層染買了才能存，買一種＝那種的顏色都能用。造型間隨時會賣，所以不跟著每週換。
--     沒買的染法從外觀拿掉（只拿掉染髮，其他一個字都不變）：player_looks、3 格造型、還有大家看得到的 profiles.appearance（網頁直接改那張表，所以用觸發器擋）。
--   要先執行過 038、084、086。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。注意：貼過 087 之後不要再貼 086，會把「沒買的拿掉」蓋回去。
begin;

create table if not exists public.shop_items (
  id text primary key check (id ~ '^[a-z0-9]{3,16}$'),
  kind text not null,   -- eq 配件、spray 噴漆、dye 染髮（code＝第幾種染法 2～4）
  pos smallint check (pos between 2 and 12), code text check (code ~ '^[1-9a-z]$'), spray text check (spray ~ '^[a-z0-9]{2,10}$'),
  price integer not null check (price > 0),
  batch smallint not null check (batch >= 0),   -- 第幾批；0＝先不賣（買過的照樣能戴）
  sort smallint not null default 0
);
-- 先貼過沒有染髮的舊版 087：換成收得下染髮的規則
alter table public.shop_items drop constraint if exists shop_items_kind_check, drop constraint if exists shop_items_check;
alter table public.shop_items add constraint shop_items_kind_check check (kind in ('eq', 'spray', 'dye')),
  add constraint shop_items_check check ((kind = 'eq' and pos is not null and code is not null and spray is null) or (kind = 'spray' and spray is not null and pos is null and code is null)
    or (kind = 'dye' and code is not null and code in ('2', '3', '4') and pos is null and spray is null));
create unique index if not exists shop_items_eq on public.shop_items(pos, code) where kind = 'eq';

create table if not exists public.shop_owned (
  user_id uuid not null references auth.users(id) on delete cascade,
  item text not null references public.shop_items(id),
  price integer not null check (price >= 0),   -- 當時花了多少
  at timestamptz not null default now(),
  primary key (user_id, item)
);
create index if not exists shop_owned_at on public.shop_owned(at);
alter table public.shop_items enable row level security;
alter table public.shop_owned enable row level security;
revoke all on public.shop_items, public.shop_owned from public, anon, authenticated;

-- 商品：改價格、換批、加新的只改這裡
insert into public.shop_items(id, kind, pos, code, spray, price, batch, sort) values
  ('band6',    'eq', 7,  '6', null, 200, 1, 1),   -- 閃電頭帶
  ('glasses4', 'eq', 3,  '4', null, 200, 1, 2),   -- 藍鏡面墨鏡
  ('shoe11',   'eq', 12, 'b', null, 200, 1, 3),   -- 櫻花粉球鞋
  ('shoe12',   'eq', 12, 'c', null, 400, 1, 4),   -- 夜光球鞋
  ('dye2', 'dye', null, '2', null, 200, 1, 11),   -- 臉旁挑染
  ('dye3', 'dye', null, '3', null, 200, 1, 12),   -- 瀏海換色
  ('dye4', 'dye', null, '4', null, 200, 1, 13)    -- 內層染
on conflict (id) do update set kind = excluded.kind, pos = excluded.pos, code = excluded.code, spray = excluded.spray, price = excluded.price, batch = excluded.batch, sort = excluded.sort;

-- 某一天賣第幾批（週一換；染髮不算在批裡）。2026-12-21 是週一
create or replace function public.shop_batch(p_day date) returns smallint
language sql stable set search_path = '' as $$
  with b as (select batch, row_number() over (order by batch) - 1 i, count(*) over () n from (select distinct batch from public.shop_items where batch > 0 and kind <> 'dye') z)
  select batch from b where i = mod(mod(floor((p_day - date '2026-12-21') / 7.0)::int, n::int) + n::int, n::int)
$$;

-- 這件今天賣不賣：染髮一直賣（batch 0＝先不賣），其他看這週輪到哪一批
create or replace function public.shop_on_sale(it public.shop_items) returns boolean
language sql stable set search_path = '' as $$ select coalesce(case when it.kind = 'dye' then it.batch > 0 else it.batch = public.shop_batch(public.team_today()) end, false) $$;

-- 我有哪些（商品代號）
create or replace function public.shop_mine(uid uuid) returns text[]
language sql stable set search_path = '' as $$ select coalesce(array_agg(item order by item), '{}') from public.shop_owned where user_id = uid $$;

-- 打開商店：現在賣的商品、我有的、我的金幣、下次換的日子（只有一批時沒有）
create or replace function public.my_shop() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today date := public.team_today(); own text[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  own := public.shop_mine(uid);
  return jsonb_build_object('today', today, 'next', case when (select count(distinct batch) from public.shop_items where batch > 0 and kind <> 'dye') > 1 then today + 8 - extract(isodow from today)::int end, 'coins', coalesce((select coins from public.player_progress where user_id = uid), 0), 'own', to_jsonb(own),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'price', price, 'own', id = any(own)) order by sort, id) from public.shop_items i where public.shop_on_sale(i)), '[]'::jsonb));
end; $$;

-- 買一件。先鎖自己那列：連按兩下、開兩個分頁都只扣一次；已經有的不扣。p_price＝玩家畫面上看到的價格，不一樣就不扣
create or replace function public.shop_buy(p_item text, p_price integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); it public.shop_items; c integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.player_progress(user_id) values (uid) on conflict (user_id) do nothing;
  select coins into c from public.player_progress where user_id = uid for update;
  if exists (select 1 from public.shop_owned where user_id = uid and item = p_item) then return jsonb_build_object('dup', true, 'coins', c, 'own', to_jsonb(public.shop_mine(uid))); end if;
  select * into it from public.shop_items where id = p_item;
  if not found or not public.shop_on_sale(it) then raise exception 'not on sale'; end if;
  if p_price is distinct from it.price then raise exception 'price changed'; end if;
  if c < it.price then raise exception 'not enough coins'; end if;
  insert into public.shop_owned(user_id, item, price) values (uid, it.id, it.price);
  update public.player_progress set coins = coins - it.price, updated_at = now(),
    sprays = case when it.kind = 'spray' and not it.spray = any(sprays) then array_append(sprays, it.spray) else sprays end
    where user_id = uid returning coins into c;
  return jsonb_build_object('ok', true, 'coins', c, 'own', to_jsonb(public.shop_mine(uid)));
end; $$;

-- ---- 沒買的配件和染法拿掉（接 086）----
-- 還沒買的：配件寫「位置:代碼」、染法寫「dye:第幾種」
create or replace function public.shop_locked(uid uuid) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(case when i.kind = 'dye' then 'dye' else i.pos::text end || ':' || i.code), '{}') from public.shop_items i where i.kind in ('eq', 'dye') and not exists (select 1 from public.shop_owned o where o.user_id = uid and o.item = i.id)
$$;
create or replace function public.look_equip_shop(c text, locked text[]) returns text
language sql immutable set search_path = '' as $$
  select case when c is null or c = '' then c else (select string_agg(case when i || ':' || substr(c, i, 1) = any(locked) then '0' else substr(c, i, 1) end, '' order by i) from generate_series(1, char_length(c)) i) end
$$;
-- 外觀代碼（js/real-look.js encodeReal）：染髮塞在瞳孔色（第 8 碼，＋9×0～3）、眉毛色（第 12 碼，＋12×0～2）、膚色（第 4 碼，＋9×0～3）的空位。
--   三份合起來是 0＝沒染、1～40＝（染法−1）×10＋顏色＋1。只有 r2 開頭才有；其他代碼、沒染的、買過的都原樣還回去
create or replace function public.look_dye_shop(c text, locked text[]) returns text
language plpgsql immutable set search_path = '' as $$
declare z constant text := '0123456789abcdefghijklmnopqrstuvwxyz'; eye integer; brow integer; skin integer; d integer;
begin
  if c is null or c !~ '^r2[0-9a-z]{12}' then return c; end if;
  eye := strpos(z, substr(c, 8, 1)) - 1; brow := strpos(z, substr(c, 12, 1)) - 1; skin := strpos(z, substr(c, 4, 1)) - 1;
  d := eye / 9 + 4 * (brow / 12) + 12 * (skin / 9);
  if d < 1 or d > 40 or not coalesce('dye:' || ((d - 1) / 10 + 1) = any(locked), false) then return c; end if;
  c := overlay(c placing substr(z, eye % 9 + 1, 1) from 8 for 1); c := overlay(c placing substr(z, brow % 12 + 1, 1) from 12 for 1);
  return overlay(c placing substr(z, skin % 9 + 1, 1) from 4 for 1);
end; $$;
create or replace function public.look_mine_shop(j jsonb, locked text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case when j is null then null else (select jsonb_agg(case when jsonb_typeof(s) = 'null' then s else s || jsonb_build_object('e', public.look_equip_shop(s->>'e', locked), 'l', public.look_dye_shop(s->>'l', locked)) end order by o) from jsonb_array_elements(j) with ordinality x(s, o)) end
$$;

create or replace function public.my_looks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.player_looks; ph boolean; tee integer; lk text[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into r from public.player_looks where user_id = uid;
  select 1 = any(p.week_claimed), p.week_tee into ph, tee from public.player_progress p where p.user_id = uid;
  lk := public.shop_locked(uid);
  return jsonb_build_object('m', public.look_dye_shop(r.look_m, lk), 'f', public.look_dye_shop(r.look_f, lk), 'equip', public.look_equip_shop(public.look_equip_fit(r.equip, coalesce(ph, false)), lk),
    'mine', public.look_mine_shop(public.look_mine_fit(r.mine, coalesce(ph, false), tee), lk), 'own', to_jsonb(public.shop_mine(uid)));
end; $$;

create or replace function public.save_my_looks(p_m text default null, p_f text default null, p_equip text default null, p_mine jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); ph boolean; tee integer; lk text[]; e text; j jsonb := nullif(p_mine, 'null'::jsonb);
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.look_code_ok(p_m, '0') or not public.look_code_ok(p_f, '1') then raise exception 'bad look'; end if;
  if not public.look_equip_ok(p_equip) then raise exception 'bad equip'; end if;
  if not public.look_mine_ok(j) then raise exception 'bad mine'; end if;
  select 1 = any(p.week_claimed), p.week_tee into ph, tee from public.player_progress p where p.user_id = uid;
  lk := public.shop_locked(uid);
  e := public.look_equip_shop(public.look_equip_fit(p_equip, coalesce(ph, false)), lk); j := public.look_mine_shop(public.look_mine_fit(j, coalesce(ph, false), tee), lk);
  insert into public.player_looks as t (user_id, look_m, look_f, equip, mine) values (uid, public.look_dye_shop(p_m, lk), public.look_dye_shop(p_f, lk), e, j)
  on conflict (user_id) do update set look_m = coalesce(excluded.look_m, t.look_m), look_f = coalesce(excluded.look_f, t.look_f),
    equip = coalesce(excluded.equip, t.equip), mine = coalesce(excluded.mine, t.mine), updated_at = now();
end; $$;

-- 現在穿的那套（profiles.appearance，別人看得到）：網頁直接改那張表，存之前先拿掉沒買的染法
create or replace function public.shop_profile_look() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.appearance ~ '^r2' then new.appearance := public.look_dye_shop(new.appearance, public.shop_locked(new.id)); end if;
  return new;
end; $$;
drop trigger if exists shop_profile_look on public.profiles;
create trigger shop_profile_look before insert or update of appearance on public.profiles for each row execute function public.shop_profile_look();
-- 開賣前在測試站試染、已經存進帳號的：沒買的拿掉一次（買過的不動，重貼也不會掉）
update public.profiles p set appearance = public.look_dye_shop(p.appearance, public.shop_locked(p.id))
  where p.appearance ~ '^r2' and p.appearance <> public.look_dye_shop(p.appearance, array['dye:2', 'dye:3', 'dye:4']) and p.appearance <> public.look_dye_shop(p.appearance, public.shop_locked(p.id));

-- 監控頁：每天幾人買、賣幾件、花掉多少金幣；每件賣幾個（只有合計；測試員不算）
create or replace function public.ops_shop_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  with o as (select s.*, (s.at at time zone 'Asia/Taipei')::date d from public.shop_owned s where not exists (select 1 from public.cup_testers t where t.user_id = s.user_id))
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'people', p, 'sold', n, 'coins', c) order by d) from (select d, count(distinct user_id) p, count(*) n, sum(price) c from o where d > public.team_today() - 60 group by d) z), '[]'::jsonb),
    'items', coalesce((select jsonb_object_agg(item, n) from (select item, count(*) n from o group by item) z), '{}'::jsonb))
$$;

revoke all on function public.shop_batch(date), public.shop_mine(uuid), public.shop_locked(uuid), public.look_equip_shop(text, text[]), public.look_mine_shop(jsonb, text[]), public.look_dye_shop(text, text[]), public.shop_on_sale(public.shop_items), public.shop_profile_look() from public, anon, authenticated;
revoke all on function public.my_shop(), public.shop_buy(text, integer), public.my_looks(), public.save_my_looks(text, text, text, jsonb) from public, anon;
grant execute on function public.my_shop(), public.shop_buy(text, integer), public.my_looks(), public.save_my_looks(text, text, text, jsonb) to authenticated;
revoke all on function public.ops_shop_stats() from public, anon, authenticated;
grant execute on function public.ops_shop_stats() to service_role;
commit;

-- 執行完應該看到：全部商品 7、現在在賣 7
select count(*) as "全部商品", count(*) filter (where public.shop_on_sale(i)) as "現在在賣" from public.shop_items i;
