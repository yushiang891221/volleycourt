// 12-25 金幣商店（supabase/087）：不重複扣、不會變負、已經有的不扣、價格對不上不扣、只賣這週的、換掉的會回來、沒買的不能存也讀不到、玩家不能自己改
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP shop-db（沒有 PGlite）'); return; }
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/087_shop.sql'), 'utf8');
  const day = (d) => db.exec(`create or replace function public.team_today() returns date language sql stable set search_path = '' as $$ select date '${d}' $$`);
  await day('2026-12-28');   // 週一
  const me = await db.player('小明', { coins: 1000 }), poor = await db.player('小華', { coins: 99 });
  const shop = async (u = me) => (await db.as(u, 'select public.my_shop() r'))[0].r, buy = async (id, price, u = me) => (await db.as(u, 'select public.shop_buy($1, $2) r', [id, price]))[0].r;
  const coins = async (u = me) => (await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins, owned = async (u = me) => (await db.query('select count(*)::int n from public.shop_owned where user_id = $1', [u])).rows[0].n;
  const all = (await db.query('select * from public.shop_items')).rows, by = Object.fromEntries(all.map((x) => [x.id, x]));

  // 位置、編號跟網頁的配件順序一樣（js/avatar-toy.js EQUIP；第 1 個字是 e）
  const toy = fs.readFileSync(path.join(__dirname, '../js/avatar-toy.js'), 'utf8'), block = toy.slice(toy.indexOf('export const EQUIP = {'), toy.indexOf('const EQ_KEYS')), slots = [...block.matchAll(/^  ([a-z]+): \{ name:/gm)].map((m) => m[1]); assert.equal(slots.length, 11);
  for (const x of all) assert.equal(x.id, x.kind === 'eq' ? slots[x.pos - 2] + parseInt(x.code, 36) : 'spray' + x.spray, '商品代號、位置、編號對不上');

  // 網頁的商店編號清單跟資料庫一樣；沒買不能戴、買了能戴、別的帳號買的不算、免費的照樣能戴
  const store = new Map(), src = fs.readFileSync(path.join(__dirname, '../js/shop-own.js'), 'utf8').replace(/export /g, ''); let fired = 0;
  const O = new Function('localStorage', 'dispatchEvent', 'Event', src + '; return { SHOP_EQ, canWear, ownsShop, saveShopOwned, shopOwned };')({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, () => { fired++; }, class {});
  assert.deepEqual(Object.entries(O.SHOP_EQ).flatMap(([s, l]) => l.map((n) => s + n)).sort(), all.filter((x) => x.kind === 'eq').map((x) => x.id).sort());
  store.set('vb.account.owner', '甲'); assert.ok(O.canWear('band', 1) && O.canWear('hat', 1) && O.canWear('band', 0) && !O.canWear('band', 6)); O.saveShopOwned(['band6']); O.saveShopOwned(['band6']); assert.equal(fired, 1, '一樣就不再通知'); assert.ok(O.canWear('band', 6) && !O.canWear('band', 5) && O.ownsShop('band6'));
  store.set('vb.account.owner', '乙'); assert.equal(O.canWear('band', 6), false, '別的帳號買的不算'); store.delete('vb.account.owner'); assert.deepEqual(O.shopOwned(), [], '沒登入＝沒買過');

  // 每週換：每批都有便宜和貴的，換掉的會回來，週一才換
  const weeks = {}; for (const [d, next] of [['2026-12-28', '2027-01-04'], ['2027-01-03', '2027-01-04'], ['2027-01-04', '2027-01-11'], ['2027-01-11', '2027-01-18'], ['2026-12-20', '2026-12-21']]) { await day(d); const s = await shop(); assert.equal(s.next, next); weeks[d] = s.items.map((x) => x.id).join(); assert.ok(s.items.length >= 4); assert.ok(s.items.some((x) => x.price <= 100) && s.items.some((x) => x.price >= 400), d); }
  assert.equal(weeks['2026-12-28'], weeks['2027-01-03'], '同一週不變'); assert.notEqual(weeks['2026-12-28'], weeks['2027-01-04'], '下週換一批'); assert.equal(weeks['2026-12-28'], weeks['2027-01-11'], '換掉的會回來');
  assert.deepEqual(new Set((weeks['2026-12-28'] + ',' + weeks['2027-01-04']).split(',')).size, all.length, '每一件都輪得到');
  await day('2026-12-28'); let s = await shop(); assert.equal(s.coins, 1000); assert.deepEqual(s.own, []);
  const eq = s.items.find((x) => by[x.id].kind === 'eq'), sp = s.items.find((x) => by[x.id].kind === 'spray'), off = all.find((x) => !s.items.some((y) => y.id === x.id) && x.kind === 'eq');

  // 買
  let r = await buy(eq.id, eq.price); assert.equal(r.ok, true); assert.equal(r.coins, 1000 - eq.price); assert.deepEqual(r.own, [eq.id]);
  r = await buy(eq.id, eq.price); assert.equal(r.dup, true); assert.equal(await coins(), 1000 - eq.price, '已經有的不扣'); assert.equal(await owned(), 1);
  const two = await Promise.all([buy(sp.id, sp.price), buy(sp.id, sp.price)]); assert.equal(two.filter((x) => x.ok).length, 1, '連按兩下只扣一次'); const left = 1000 - eq.price - sp.price; assert.equal(await coins(), left); assert.equal(await owned(), 2);
  assert.ok((await shop()).items.find((x) => x.id === sp.id).own);
  const k = 'sp' + by[sp.id].spray; await db.as(me, 'select public.set_wheel($1)', [[k]]); await assert.rejects(db.as(poor, 'select public.set_wheel($1)', [[k]]), /locked emote/, '沒買的噴漆不能放輪盤');
  const more = s.items.find((x) => x.id !== eq.id && x.id !== sp.id);
  for (const [id, p, why] of [[more.id, more.price - 1, /price changed/], [more.id, 0, /price changed/], [more.id, -100, /price changed/], [more.id, null, /price changed/], [off.id, off.price, /not on sale/], ['nothing', 1, /not on sale/], [null, 1, /not on sale/]]) await assert.rejects(buy(id, p), why, `${id} ${p}`);
  await assert.rejects(buy(s.items[0].id, s.items[0].price, poor), /not enough coins/); assert.equal(await coins(poor), 99, '不夠錢不扣'); assert.equal(await owned(poor), 0); assert.equal(await coins(), left, '失敗都沒扣');
  await db.query('update public.player_progress set coins = 100 where user_id = $1', [poor]); const cheap = s.items.find((x) => x.price === 100); assert.equal((await buy(cheap.id, 100, poor)).coins, 0, '剛好夠'); 
  await assert.rejects(db.as('', 'select public.my_shop()')); await assert.rejects(buy(eq.id, eq.price, ''));

  // 沒買的配件：存不進去、讀不到；買過的換批之後照樣能戴；原本免費的不受影響
  const code = (o) => { const a = ['e', ...'00000000000']; for (const [p, c] of Object.entries(o)) a[p - 1] = c; return a.join(''); };
  const mineIt = by[eq.id], save = (u, e, j = null) => db.as(u, 'select public.save_my_looks(null, null, $1, $2::jsonb)', [e, j && JSON.stringify(j)]), get = async (u = me) => (await db.as(u, 'select public.my_looks() r'))[0].r;
  const M = 'r20' + '0'.repeat(11) + '08', free = { 2: '1', 10: '2' }, both = code({ ...free, [mineIt.pos]: mineIt.code, [off.pos === mineIt.pos ? 11 : off.pos]: off.pos === mineIt.pos ? '1' : off.code }), only = code({ ...free, [mineIt.pos]: mineIt.code, ...(off.pos === mineIt.pos ? { 11: '1' } : {}) });
  await save(me, both, [{ l: M, e: both, k: { t: 'orange' } }, null, null]); r = await get(); assert.equal(r.equip, only); assert.equal(r.mine[0].e, only, '3 格也濾'); assert.equal(r.mine[1], null); assert.equal(r.mine.length, 3); assert.deepEqual(r.own, [eq.id, sp.id].sort());
  await day('2027-01-04'); assert.equal((await get()).equip, only, '下架了，買過的照樣能戴');
  for (const it of all.filter((x) => x.kind === 'eq')) { await save(poor, code({ ...free, [it.pos]: it.code })); assert.equal((await get(poor)).equip, by[cheap.id].id === it.id ? code({ ...free, [it.pos]: it.code }) : code(free), `沒買 ${it.id} 要拿掉`); }
  await save(poor, ''); assert.equal((await get(poor)).equip, ''); await save(poor, 'e1200'); assert.equal((await get(poor)).equip, 'e1200', '舊的短代碼照舊');

  // 玩家不能自己改
  for (const q of [`insert into public.shop_owned values ('${poor}', '${off.id}', 0, now())`, 'update public.shop_items set price = 1', 'select * from public.shop_owned', "select public.shop_locked(null)", "select public.ops_shop_stats()", `update public.player_progress set coins = 9999 where user_id = '${poor}'`]) await assert.rejects(db.as(poor, q), /permission denied/, q);
  // 合計、可重複貼、刪帳號
  const st = (await db.query('select public.ops_shop_stats() r')).rows[0].r; assert.equal(st.days.reduce((a, x) => a + x.sold, 0), 3); assert.equal(st.days.reduce((a, x) => a + x.coins, 0), eq.price + sp.price + 100); assert.equal(st.days[0].people, 2);
  await db.exec(sql); assert.equal(await owned(), 2, '重貼不會弄丟買過的'); assert.equal((await get()).equip, only);
  await db.query('delete from auth.users where id = $1', [poor]); assert.equal(await owned(poor), 0);
  console.log(`PASS 金幣商店資料庫：${all.length} 件、每週換一批會回來、不重複扣、不變負、沒買的不能戴、不能自己改`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
