// 12-28 使用者「再想辦法壓」（要留在 Supabase 免費方案）：少叫資料庫。不開瀏覽器
//   1. 心跳：換頁、切回分頁時還沒到時間不多打；到時間照打、時數不會少；換帳號重新打
//   2. 試玩步驟一包一次（supabase/095）；沒貼照舊一步一次，步數一樣不漏不重複
//   3. 台北進大廳讀積分、讚數一次（095）；沒貼照舊分開讀；內容一樣
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), flush = () => new Promise((r) => setTimeout(r, 15));

{ // ---- 1. 心跳：假時間，一個分頁裡換好幾頁
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fewer-')), store = new Map(), realNow = Date.now; let now = 1e12, uid = 'u1', beats = [], n = 0, tick = null, show = null, w = 210;
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); fs.copyFileSync(path.join(root, 'js/online-time.js'), path.join(dir, 'online-time.js'));
  fs.writeFileSync(path.join(dir, 'auth.js'), "export const authMode = () => 'account'; export const getAccountService = async () => globalThis.__svc;");
  const real = globalThis.setInterval; Date.now = () => now;
  const doc = { visibilityState: 'visible', addEventListener: (k, f) => { show = f; } };
  Object.assign(globalThis, { document: doc, matchMedia: () => ({ matches: true }), screen: { width: 390, height: 844 }, dispatchEvent() {}, setInterval: (f) => { tick = f; return 1; },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }, __svc: { signedIn: async () => uid, onlinePing: async () => 1, rpc: async () => { beats.push(now); return { t: 1, s: 'x', w }; } } });
  const page = async () => { const M = await import(pathToFileURL(path.join(dir, 'online-time.js')).href + '?' + ++n); M.startOnlineTime(); await flush(); };
  const pass = async (sec) => { for (let i = 0; i < sec; i += 15) { now += 15000; tick(); await flush(); } };
  await page(); assert.equal(beats.length, 1, '開網頁打一次');
  now += 30000; await page(); now += 20000; await page(); show(); await flush(); assert.equal(beats.length, 1, '50 秒內換兩頁、切回分頁：不多打');
  await pass(300); for (let i = 1; i < beats.length; i++) assert.ok(beats[i] - beats[i - 1] <= 190000 && beats[i] - beats[i - 1] >= 175000, '間隔照舊 175～190 秒（資料庫隔 210 秒內都算時數）');
  assert.ok(beats.length >= 2); let c = beats.length; doc.visibilityState = 'hidden'; await pass(600); assert.equal(beats.length, c, '在背景不打'); doc.visibilityState = 'visible'; show(); await flush(); assert.equal(beats.length, c + 1, '離開很久切回來：馬上打');
  uid = 'u2'; await page(); assert.equal(beats.length, c + 2, '換帳號：重新打'); now -= 3600e3; await page(); assert.equal(beats.length, c + 3, '裝置時間被往回調：不會卡住不打');
  globalThis.setInterval = real; Date.now = realNow; delete globalThis.document; fs.rmSync(dir, { recursive: true, force: true });
  console.log('PASS 心跳：換頁不多打、間隔照舊、換帳號重打');
}
{ // ---- 2. 試玩步驟接口
  let calls = [], has = false, down = false; const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { const fn = String(u).split('/').pop(), a = JSON.parse(o.body); calls.push([fn, a]); if (down) return { ok: false, status: 500 }; return fn === 'trial_steps_add' && !has ? { ok: false, status: 404 } : { ok: true, status: 204 }; };
  const load = async (k) => (await import('../functions/api/trial.js?' + k)).onRequest, post = async (f, s) => (await f({ env: { SUPABASE_SERVICE_ROLE_KEY: 'k' }, request: new Request('https://playone.fyi/api/trial', { method: 'POST', headers: { origin: 'https://playone.fyi' }, body: JSON.stringify({ s, d: 'pc' }) }) })).status;
  let f = await load('a'); assert.equal(await post(f, ['start', 'move']), 204); assert.deepEqual(calls.map((x) => x[0]), ['trial_steps_add', 'trial_step', 'trial_step'], '沒貼 095：照舊一步一次');
  calls = []; await post(f, ['set', 'spike']); assert.deepEqual(calls.map((x) => x[1].p_step), ['set', 'spike'], '知道沒貼就先不再試');
  has = true; f = await load('b'); calls = []; assert.equal(await post(f, ['start', 'move', 'start']), 204); assert.deepEqual(calls, [['trial_steps_add', { p_steps: ['start', 'move'], p_dev: 'pc', p_env: 'prod' }]], '貼了：一包一次');
  calls = []; await post(f, 'open'); assert.deepEqual(calls, [['trial_step', { p_step: 'open', p_dev: 'pc', p_env: 'prod' }]], '只有一步照舊');
  down = true; calls = []; assert.equal(await post(f, ['start', 'move']), 502); assert.equal(calls.length, 1, '資料庫出錯：不能再一步一步補，會重複算'); globalThis.fetch = realFetch;
  console.log('PASS 試玩步驟：一包一次、沒貼照舊、不漏不重複');
}
{ // ---- 3. 台北 playerCard
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; const id = '11111111-2222-4333-8444-555555555555', realFetch = globalThis.fetch; let mode = 'missing', n = 0;
  globalThis.fetch = async () => { n++; if (mode === 'missing') return { ok: false, status: 404, text: async () => '{"code":"PGRST202"}' }; if (mode === 'down') throw new Error('斷線'); return { ok: true, text: async () => JSON.stringify({ '2v2': { player: id, rating: 812, games: 9, wins: 5, shields: 2, shield_floor: 700 }, '6v6': { player: id, rating: 500, games: 0, wins: 0, shields: 0, shield_floor: 0 }, likes: 7 }) }; };
  const load = async (k) => (await import('../server/shared/ranked-db.mjs?' + k)).playerCard;
  let f = await load('a'); assert.equal(await f(id), null); assert.equal(await f(id), null); assert.equal(n, 1, '沒貼 095：10 分鐘內不再試');
  mode = 'ok'; f = await load('b'); assert.deepEqual(await f(id), { ratings: { '2v2': { rating: 812, games: 9, wins: 5, shields: 2, floor: 700 }, '6v6': { rating: 500, games: 0, wins: 0, shields: 0, floor: 0 } }, likes: 7 }); assert.equal(await f('guest'), null);
  mode = 'down'; const warn = console.warn; console.warn = () => {}; const d = await f(id); console.warn = warn; assert.ok(d.failed && d.ratings['2v2'].rating === 500 && d.likes === undefined, '斷線：先當 500，標成失敗'); globalThis.fetch = realFetch;
  const srv = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8'); assert.match(srv, /const \[a, b\] = card \? \[card, card\]/); assert.match(srv, /if \(card && !card\.failed\) likeCacheSet\(p\.player, card\.likes\)/, '失敗的讚數不記');
  console.log('PASS 台北積分＋讚數一次讀：沒貼照舊、斷線不記進記憶');
}
{ // ---- 4. 資料庫（PGlite）
  const db = await createRequire(import.meta.url)('./supabase-db.cjs').makeDb();
  if (!db) console.log('SKIP 資料庫（沒有 PGlite）');
  else {
    const u = await db.player('小明'), v = await db.player('小華'), q = async (s, p = []) => (await db.query(s, p)).rows;
    await q("insert into public.ranked_ratings(player, mode, rating, games, wins, losses, peak, shields, shield_floor) values ($1, '2v2', 812, 9, 5, 4, 830, 2, 700)", [u]); await q('insert into public.player_like_totals(player, likes) values ($1, 7)', [u]);
    for (const p of [u, v]) { const c = (await q('select public.player_card($1) c', [p]))[0].c; for (const m of ['2v2', '6v6']) assert.deepEqual(c[m], (await q('select to_jsonb(r) c from public.ranked_ratings_of(array[$1::uuid], $2) r', [p, m]))[0].c, '跟分開讀一樣'); assert.equal(c.likes, p === u ? 7 : 0); }
    await q("select public.trial_steps_add(array['start','move','start'], 'pc', 'prod')"); await q("select public.trial_step('start', 'pc', 'prod')");
    assert.deepEqual((await q("select step, n from public.trial_steps where env = 'prod' order by step")).map((r) => [r.step, r.n]), [['move', 1], ['start', 2]], '一包一次加的跟一步一步加的一樣');
    await assert.rejects(q("select public.trial_steps_add(array['move','亂寫'], 'pc', 'prod')")); assert.equal((await q("select n from public.trial_steps where step = 'move'"))[0].n, 1, '有不認得的整包不算');
    for (const s of [`select public.player_card('${u}')`, "select public.trial_steps_add(array['open'], 'pc', 'prod')"]) await assert.rejects(db.as(u, s), /permission denied/, '玩家不能叫');
    await db.exec(fs.readFileSync(path.join(root, 'supabase/095_fewer_calls.sql'), 'utf8')); console.log('PASS 資料庫：內容一樣、只有伺服器能叫、可以重貼');
  }
}
process.exit(0);
