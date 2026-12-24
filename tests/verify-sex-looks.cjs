// 外觀：髮型分男女、舊代碼換成相近款、改一項只動一項；男女各一套（本機、帳號同步、030 SQL）
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const strip = (s) => s.replace(/^import .*;.*$/gm, '').replace(/export /g, '');
const store = new Map();
const ctx = vm.createContext({ console, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } });
vm.runInContext(strip(read('js/real-look.js')) + strip(read('js/avatar-toy.js').split('// ---------- 材質')[0]) + strip(read('js/jersey.js')) + strip(read('js/appearance.js')), ctx);
const run = (s) => vm.runInContext(s, ctx);

(async () => {
  // 每個性別、每個舊髮型編號：讀進來一定是選單上有的款式，而且存檔再讀不變
  for (const sex of [0, 1]) {
    const shown = new Set(run(`JSON.stringify(hairList(${sex}).map((x) => x[1]))`).match(/\d+/g).map(Number));
    for (let h = 0; h < 36; h++) {
      const R = run(`normReal({ sex: ${sex}, hair: ${h} })`);
      assert.ok(shown.has(R.hair), `性別 ${sex} 髮型 ${h} → ${R.hair} 不在選單`);
      assert.equal(run(`decodeReal(encodeReal({ sex: ${sex}, hair: ${h} })).hair`), R.hair);
    }
  }
  // 舊代碼的「跟臉型」（0）每張臉都換成真的有的眼型、眉型；r1 舊代碼也能讀
  for (const sex of [0, 1]) for (const [, f] of run(`faceList(${sex})`)) { const R = run(`normReal({ sex: ${sex}, face: ${f}, eye: 0, brow: 0 })`); assert.ok(R.eye > 0 && R.brow > 0); }
  assert.ok(run("decodeReal('r101152411189')").eye > 0);
  // 換臉型不會動到其他項目
  { const a = run('normReal({ ...REAL_DEFAULT, face: 0 })'), b = run('normReal({ ...normReal({ ...REAL_DEFAULT, face: 0 }), face: 5 })'); assert.deepEqual(Object.keys(a).filter((k) => a[k] !== b[k]), ['face']); }
  for (let s = 1; s < 300; s++) assert.equal(run(`randomReal(${s}, ${s % 2}).sex`), s % 2);
  console.log('PASS 髮型分男女、舊代碼、單項修改、隨機不換性別');

  // 本機：男女各一套
  const M = run('saveLook(lookFromReal({ ...REAL_DEFAULTS[0], hair: 2, num: 89 }))');
  const F = run('saveLook(lookFromReal({ ...REAL_DEFAULTS[1], hair: 25, num: 89 }))');
  assert.deepEqual([...run('readSexLooks()')], [M, F]);
  assert.equal(run('readLook()'), F);
  store.set('vb.settings.looks', '{壞掉'); assert.deepEqual([...run('readSexLooks()')], [null, F]);
  store.set('vb.settings.looks', JSON.stringify({ m: F, f: M })); assert.deepEqual([...run('readSexLooks()')], [null, F]);   // 放錯性別的不收
  console.log('PASS 本機男女各一套');

  // 帳號同步：帳號有就用帳號的；帳號沒有就上傳；功能沒開（030 還沒執行）或斷線都不會出錯
  const src = read('js/account-flow.js'), a = src.indexOf('export async function loadSexLooks'), b = src.indexOf('// ---- 個人球衣 J3');
  vm.runInContext(strip(read('js/shop-own.js')).replace('const read =', 'const readShop =').replaceAll('read(SHOP', 'readShop(SHOP').replace('const owner =', 'var owner =') + '\nlet service = null;\n' + strip(src.slice(a, b)), ctx);
  ctx.sent = []; ctx.M = M; store.delete('vb.settings.looks');
  await run('loadSexLooks({ myLooks: async () => ({ m: M, f: null }), setMyLooks: async (...x) => { sent.push(x); } })');
  assert.deepEqual([...run('readSexLooks()')], [M, F]); assert.equal(ctx.sent.length, 0); assert.equal(run('readLook()'), F);
  await run('loadSexLooks({ myLooks: async () => ({}), setMyLooks: async (...x) => { sent.push(x); } })');
  assert.deepEqual([...ctx.sent[0]], [M, F, null, null], '086 還沒貼、沒戴配件：另外兩樣不動');
  await run("loadSexLooks({ myLooks: async () => { throw Object.assign(new Error('x'), { notReady: true }); } })");
  assert.equal(await run("uploadSexLooks({ setMyLooks: async () => { throw Object.assign(new Error('x'), { notReady: true }); } })"), false);
  console.log('PASS 帳號同步');

  // 12-24 配件、我的 3 格造型（086）：假帳號伺服器，照資料庫的規則存（null＝不動）
  const cloud = () => { const c = { m: M, f: F, equip: null, mine: null, n: 0, on: true }; c.svc = { myLooks: async () => (c.on ? JSON.parse(JSON.stringify({ m: c.m, f: c.f, equip: c.equip, mine: c.mine })) : { m: c.m, f: c.f }), setMyLooks: async (m, f, e, j) => { c.n++; if (!c.on) return false; if (e != null) c.equip = e; if (j != null) c.mine = JSON.parse(JSON.stringify(j)); return true; } }; return c; };
  const device = (uid, eq = '', list = null) => { const d = { 'vb.settings.look': F, 'vb.settings.looks': JSON.stringify({ m: M, f: F }), 'vb.account.owner': uid }; if (eq) d['vb.settings.equip'] = eq; if (list) d['vb.look.mine'] = JSON.stringify({ owner: uid, list }); return d; };
  const on = (d) => { store.clear(); for (const k in d) store.set(k, d[k]); }, off = () => Object.fromEntries(store), login = async (c, foreign = '') => { ctx.svc = c.svc; await run(`loadSexLooks(svc, '${foreign}')`); }, eqNow = () => store.get('vb.settings.equip') || '', listNow = () => JSON.parse(store.get('vb.look.mine') || '{}').list || null;
  const slot = { l: F, e: 'e1000', k: { t: 'team', i: 2, c: 'x' } }, three = [slot, null, { l: M, e: '', k: { t: 'tee', n: 1 } }];
  { const c = cloud(); on(device('甲'));   // 手機先登入、沒戴東西：不能存成「什麼都沒戴」
    await login(c); assert.equal(c.equip, null); let phone = off();
    on(device('甲', 'e1200', three)); await login(c); assert.equal(c.equip, 'e1200', '電腦上戴的補上去'); assert.deepEqual(c.mine, three); let pc = off();
    c.mine = [{ e: 'e1000', k: { c: 'x', i: 2, t: 'team' }, l: F }, null, { e: '', k: { n: 1, t: 'tee' }, l: M }];   // 資料庫回來的欄位順序不一樣
    on(phone); await login(c); assert.equal(eqNow(), 'e1200', '手機拿到電腦的配件'); assert.equal(JSON.stringify(listNow()), JSON.stringify(three), '順序排回來，比較才會準'); let n = c.n; await login(c); assert.equal(c.n, n, '一樣就不再存');
    run('saveEquip({})'); assert.equal(run('extrasDirty()'), true); await login(c); assert.equal(c.equip, '', '全部脫掉也要存得到'); assert.equal(run('extrasDirty()'), false);
    on(pc); await login(c); assert.equal(eqNow(), '', '電腦跟著脫掉'); run("saveEquip({ glasses: 1 })"); await login(c); assert.equal(c.equip, 'e0100', '這台後來改的存上去，不被舊的蓋掉');
    on({ ...off(), 'vb.account.owner': '乙' }); const c2 = cloud(); await login(c2, '甲'); assert.equal(eqNow(), '', '別的帳號戴的不帶進來'); assert.equal(c2.equip, null); assert.equal(c2.mine, null, '別人的 3 格不帶進來'); }
  { const c1 = cloud(), c2 = cloud(); on(device('甲', 'e1200')); store.set('vb.account.owner', '乙'); await login(c2, '甲'); assert.equal(eqNow(), '');   // 共用一台：甲還沒用新版登入過，乙就先登入
    run("saveEquip({ glasses: 1 })"); await login(c2); assert.equal(c2.equip, 'e0100'); store.set('vb.account.owner', '甲'); await login(c1, '乙'); assert.equal(eqNow(), 'e1200', '換回甲：他戴的還給他'); assert.equal(c1.equip, 'e1200');
    store.set('vb.account.owner', '乙'); await login(c2, '甲'); assert.equal(eqNow(), 'e0100'); c1.equip = ''; store.set('vb.account.owner', '甲'); await login(c1, '乙'); assert.equal(eqNow(), '', '帳號裡有存過就用帳號的，不拿舊的蓋掉'); }
  { const c = cloud(); c.on = false; on(device('丙', 'e1200', three)); await login(c); assert.equal(eqNow(), 'e1200'); assert.equal(store.has('vb.looks.synced'), false, '沒貼 086：照舊只存這台'); c.on = true; await login(c); assert.equal(c.equip, 'e1200', '貼好之後自動補上去'); assert.deepEqual(c.mine, three); }
  { // 12-25 商店（087）：讀回來先記買過哪些；測試站假裝買的戴在這台、不存進帳號；真的買了才存
    const c = cloud(), svc = c.svc, my = svc.myLooks; svc.myLooks = async () => ({ ...(await my()), own: ['band6'] }); on(device('甲', 'e0100')); await login(c); assert.equal(run('shopOpen()'), true); assert.equal(run("ownsShop('band6')"), true);
    run("var B0 = EQUIP.band.items.slice(), S0 = EQUIP.shoe.items.slice(); for (let i = B0.length; i < 7; i++) EQUIP.band.items[i] = 'x'; for (let i = S0.length; i < 13; i++) EQUIP.shoe.items[i] = 'x'; saveTestShop(['shoe12'], 400); saveEquip({ glasses: 1, band: 6, shoe: 12 })");
    assert.equal(run("canWear('shoe', 12)"), true); await login(c); assert.equal(c.equip, 'e010006', '買過的存、假裝買的不存'); const n = c.n; assert.equal(run('extrasDirty()'), false, '不會一直重存'); await login(c); assert.equal(c.n, n); assert.equal(eqNow(), 'e0100060000c', '這台還戴著');
    run('EQUIP.band.items = B0; EQUIP.shoe.items = S0'); }
  { // 造型間第一次打開會自動先塞格子（js/look-draft.js firstMine，saveMine 第二個參數 false）：那份不能蓋掉別台存好的
    const ld = read('js/look-draft.js'); run("var MINE_KEY2 = 'vb.look.mine';" + ld.match(/^export function saveMine.*$/m)[0].replace('export ', '').replace('MINE_KEY', 'MINE_KEY2') + '\n' + ld.match(/^const owner = .*$/m)[0].replace('const owner', 'var owner'));
    const auto = [{ l: M, e: '', k: { t: 'orange' } }, null, null], fill = (tell) => { ctx.list = auto; run(`saveMine(list, ${tell})`); assert.ok(listNow()); };
    const c = cloud(); on(device('甲')); await login(c); fill(false); const phone = off(); c.mine = JSON.parse(JSON.stringify(three));   // 手機打開過造型間；之後電腦存了 3 格
    on(phone); assert.equal(run('extrasDirty()'), false); run("saveEquip({ glasses: 1 })"); await run('uploadSexLooks(svc)'); assert.deepEqual(c.mine, three, '手機換配件，不可以順便把自動塞的存上去'); await login(c); assert.deepEqual(c.mine, three, '自動塞的蓋掉電腦存的'); assert.equal(JSON.stringify(listNow()), JSON.stringify(three));
    fill(true); assert.equal(run('extrasDirty()'), true, '自己按存的要存上去'); await login(c); assert.deepEqual(c.mine, auto); }
  { // js/auth.js：086 沒貼或格子壞掉，男女外觀還是要存進去
    const a2 = read('js/auth.js'), i = a2.indexOf('async setMyLooks('), body = a2.slice(i, a2.indexOf('\n    },', i) + 6), mk = (errs) => { const got = []; return [new Function('client', 'userId', 'console', `return ({ ${body} })`)({ rpc: async (n) => { got.push(n); return { error: errs[n] || null }; } }, async () => {}, { warn() {} }), got]; };
    let [o, got] = mk({}); assert.equal(await o.setMyLooks(M, F, '', null), true); assert.deepEqual(got, ['save_my_looks']);
    for (const e of [{ code: 'PGRST202' }, { code: 'P0001', message: 'bad mine' }]) { [o, got] = mk({ save_my_looks: e }); assert.equal(await o.setMyLooks(M, F, '', null), false); assert.deepEqual(got, ['save_my_looks', 'set_my_looks']); }
    [o, got] = mk({ save_my_looks: { code: '', message: 'Failed to fetch' } }); await assert.rejects(o.setMyLooks(M, F)); assert.equal(got.length, 1, '斷線不要再多送一次'); }
  console.log('PASS 配件、3 格造型：換裝置、換帳號、全部脫掉、這台改過、086 還沒貼');

  const db = await require('./supabase-db.cjs').makeDb();
  if (!db) { console.log('略過 030 SQL（沒裝 PGlite：cd server && npm install）'); return; }
  const sql = read('supabase/030_sex_looks.sql'); await db.exec(sql); await db.exec(read('supabase/086_look_slots.sql')); await db.exec(read('supabase/086_look_slots.sql'));   // 可重複執行
  const u1 = await db.player('外觀甲'), u2 = await db.player('外觀乙');
  const get = async (u) => (await db.as(u, 'select public.my_looks() as r'))[0].r, set = (u, m, f) => db.as(u, 'select public.set_my_looks($1, $2)', [m, f]);
  const none = { equip: null, mine: null }; assert.deepEqual(await get(u1), { m: null, f: null, ...none });
  await set(u1, M, null); await set(u1, M, F);
  assert.deepEqual(await get(u1), { m: M, f: F, ...none });
  assert.deepEqual(await get(u2), { m: null, f: null, ...none });   // 看不到別人的
  await assert.rejects(set(u1, F, M), /bad look/); await assert.rejects(set(u1, 'abc', null), /bad look/);
  await assert.rejects(set('', M, F)); await assert.rejects(db.as(u1, 'select * from public.player_looks'), /permission denied/);
  { // 086
    const save = (u, m, f, e = null, j = null) => db.as(u, 'select public.save_my_looks($1, $2, $3, $4::jsonb)', [m, f, e, j == null ? null : JSON.stringify(j)]), J = 'j100000000000~~', team = { t: 'team', i: 0, c: J };
    assert.equal((await db.query('select public.jersey_code_ok($1) ok', [J])).rows[0].ok, true);
    const g = (e, k, more) => ({ l: M, e, k, ...more }), mine = [g('e120012', { t: 'tee', n: 2 }, { hack: 1 }), null, g('', team)];
    await save(u1, null, null, 'e120031', mine); let r = await get(u1);
    assert.deepEqual([r.m, r.f], [M, F], '沒給的不動'); assert.equal(r.equip, 'e120001', '沒領過耳機：拿掉，其他照留'); assert.deepEqual(r.mine, [g('e120002', { t: 'orange' }), null, g('', team)], '沒領的 T 恤換橘色、多的欄位丟掉');
    await db.query("insert into public.player_progress(user_id, week_claimed, week_tee) values ($1, '{1,7}', 2) on conflict (user_id) do update set week_claimed = '{1,7}', week_tee = 2", [u1]);
    await save(u1, M, F, 'e120031', mine); r = await get(u1); assert.equal(r.equip, 'e120031'); assert.deepEqual(r.mine, [g('e120012', { t: 'tee', n: 2 }), null, g('', team)]);
    await save(u1, M, F, null, [g('', { t: 'tee', n: 1 }), null, null]); assert.deepEqual((await get(u1)).mine[0].k, { t: 'orange' }, '不是他領的那款'); assert.equal((await get(u1)).equip, 'e120031');
    await db.query("update public.player_progress set week_claimed = '{}' where user_id = $1", [u1]); assert.equal((await get(u1)).equip, 'e120001', '讀的時候也濾');
    await set(u1, M, F); assert.equal((await get(u1)).equip, 'e120001', '舊網頁存外觀不會洗掉配件'); await save(u1, M, F, ''); assert.equal((await get(u1)).equip, '', '什麼都沒戴');
    for (const e of ['e12', 'x1200', 'e12 0', 'e' + '1'.repeat(17)]) await assert.rejects(save(u1, M, F, e), /bad equip/);
    for (const j of [{}, 'a', [], [null, null], [null, null, null, null], [1, null, null], [{}, null, null], [g(1, { t: 'orange' }), null, null], [g('', null), null, null], [g('', { t: 'gold' }), null, null], [g('', { t: 'team', i: 5, c: J }), null, null], [g('', { t: 'team', i: 0, c: 'x' }), null, null], [g('', { t: 'team', i: 0 }), null, null], [g('', { t: 'tee', n: '2' }), null, null], [g('', { t: 'tee', n: 9 }), null, null], [{ ...g('', { t: 'blue' }), l: 'r1' }, null, null], [g('', { t: 'blue' }, { x: 'a'.repeat(1600) }), null, null]]) await assert.rejects(save(u1, M, F, null, j), /bad mine/, JSON.stringify(j).slice(0, 80));
    await assert.rejects(save(u1, F, M), /bad look/); await assert.rejects(save('', M, F)); assert.deepEqual(await get(u2), { m: null, f: null, ...none });
    for (const q of ["select public.look_mine_fit('[]', true, 1)", "select public.look_equip_fit('e1', true)"]) await assert.rejects(db.as(u1, q), /permission denied/);
    console.log('PASS 086 SQL：配件、3 格造型，沒領的拿掉、格式不對不收、舊網頁不會洗掉');
  }
  await db.query('delete from auth.users where id = $1', [u1]);
  assert.equal((await db.query('select count(*)::int as n from public.player_looks where user_id = $1', [u1])).rows[0].n, 0);
  console.log('PASS 030 SQL：存取、權限、格式、重複執行、刪除帳號');
})().catch((e) => { console.error(e); process.exit(1); });
