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
  vm.runInContext('let service = null;\n' + strip(src.slice(a, b)), ctx);
  ctx.sent = []; ctx.M = M; store.delete('vb.settings.looks');
  await run('loadSexLooks({ myLooks: async () => ({ m: M, f: null }), setMyLooks: async (...x) => { sent.push(x); } })');
  assert.deepEqual([...run('readSexLooks()')], [M, F]); assert.equal(ctx.sent.length, 0); assert.equal(run('readLook()'), F);
  await run('loadSexLooks({ myLooks: async () => ({}), setMyLooks: async (...x) => { sent.push(x); } })');
  assert.deepEqual([...ctx.sent[0]], [M, F]);
  await run("loadSexLooks({ myLooks: async () => { throw Object.assign(new Error('x'), { notReady: true }); } })");
  assert.equal(await run("uploadSexLooks({ setMyLooks: async () => { throw Object.assign(new Error('x'), { notReady: true }); } })"), false);
  console.log('PASS 帳號同步');

  const db = await require('./supabase-db.cjs').makeDb();
  if (!db) { console.log('略過 030 SQL（沒裝 PGlite：cd server && npm install）'); return; }
  const sql = read('supabase/030_sex_looks.sql'); await db.exec(sql);   // 可重複執行
  const u1 = await db.player('外觀甲'), u2 = await db.player('外觀乙');
  const get = async (u) => (await db.as(u, 'select public.my_looks() as r'))[0].r, set = (u, m, f) => db.as(u, 'select public.set_my_looks($1, $2)', [m, f]);
  assert.deepEqual(await get(u1), { m: null, f: null });
  await set(u1, M, null); await set(u1, M, F);
  assert.deepEqual(await get(u1), { m: M, f: F });
  assert.deepEqual(await get(u2), { m: null, f: null });   // 看不到別人的
  await assert.rejects(set(u1, F, M), /bad look/); await assert.rejects(set(u1, 'abc', null), /bad look/);
  await assert.rejects(set('', M, F)); await assert.rejects(db.as(u1, 'select * from public.player_looks'), /permission denied/);
  await db.query('delete from auth.users where id = $1', [u1]);
  assert.equal((await db.query('select count(*)::int as n from public.player_looks where user_id = $1', [u1])).rows[0].n, 0);
  console.log('PASS 030 SQL：存取、權限、格式、重複執行、刪除帳號');
})().catch((e) => { console.error(e); process.exit(1); });
