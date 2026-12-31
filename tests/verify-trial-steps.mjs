// 12-23 使用者「要做」：訪客試玩走到哪一步。查網頁小工具（js/trial-steps.js）、接口（functions/api/trial.js）、資料庫（supabase/076）、隱私權頁有寫
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/api/trial.js';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---- 1. 網頁：假的瀏覽器，跨頁共用 localStorage
const src = read('js/trial-steps.js'); let page = 0;
const store = (o, broken) => ({ getItem: (k) => { if (broken) throw Error('x'); return k in o ? o[k] : null; }, setItem: (k, v) => { if (broken) throw Error('x'); o[k] = String(v); } });
async function open(ls, { host = 'playone.fyi', ua = 'Mozilla/5.0 (iPhone) Safari', coarse = true, w = 390, h = 844, ss = {}, broken = false, net = true } = {}) {
  const sent = [], set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('location', { hostname: host }); set('navigator', { userAgent: ua }); set('screen', { width: w, height: h }); set('matchMedia', () => ({ matches: coarse }));
  set('localStorage', store(ls, broken)); set('sessionStorage', store(ss)); set('fetch', async (url, o) => { sent.push([url, JSON.parse(o.body), o]); if (!net) throw Error('斷線'); });
  const m = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(src + '\n//' + ++page));
  return { go: (x) => { const r = m.trialStep(x); m.flushSteps(); return r; }, m, sent, steps: () => sent.map((x) => x[1].s).join() };
}
{ // 一路玩到登入：每步一次，換頁也不重複
  const ls = {}, a = await open(ls); for (const s of ['open', 'open', 'start', 'taught', 'login', 'real']) a.go(s);
  assert.equal(a.steps(), 'open,start,taught', '還沒體驗完：登入、真的比賽不算；同一步不重複');
  ls['vb.trial.done'] = '1'; a.go('done');
  const b = await open(ls); for (const s of ['open', 'done', 'real', 'login', 'real', 'login', 'real']) b.go(s);
  assert.equal(b.steps(), 'login,real', '換頁後只送新的；真的比賽要在登入之後');
  assert.deepEqual(b.sent[0][1], { s: 'login', d: 'phone' }, '只送哪一步和裝置'); assert.equal(b.sent[0][0], '/api/trial'); assert.equal(b.sent[0][2].credentials, 'omit');
}
{ const a = await open({ 'vb.account.owner': 'u1' }); a.go('login'); a.go('real'); assert.equal(a.steps(), '', '本來就有帳號、沒體驗過的人登入不算'); }
{ const a = await open({}); assert.equal(a.go('亂寫'), false); assert.equal(a.go(), false); assert.equal(a.sent.length, 0, '不認得的步驟不送'); }
for (const [n, o] of [['本機', { host: 'localhost' }], ['別的網域', { host: 'playone.fyi.evil.com' }], ['爬蟲', { ua: 'Googlebot/2.1' }], ['用訪客身分測試', { host: 'private-test.volleycourt-static.pages.dev', ss: { 'vb.guest.test': '{}' } }]]) { const a = await open({}, o); a.go('open'); assert.equal(a.sent.length, 0, n + '不送'); }
{ const a = await open({}, { host: 'private-test.volleycourt-static.pages.dev', coarse: false }); a.go('open'); assert.equal(a.sent[0][0], 'https://playone.fyi/api/trial'); assert.equal(a.sent[0][1].d, 'pc'); }
{ const a = await open({}, { w: 820, h: 1180 }); a.go('open'); assert.equal(a.sent[0][1].d, 'pad'); }
{ const a = await open({}, { broken: true }); a.go('open'); a.go('open'); a.go('done'); a.go('login'); assert.equal(a.steps(), 'open,done,login', '不能存檔的瀏覽器：不丟錯、這一頁不重複'); }
{ const a = await open({}, { net: false }); assert.equal(a.go('open'), true); await new Promise((r) => setTimeout(r, 5)); }   // 斷線：沒有沒接住的錯誤（有的話 Node 會直接失敗）
{ // 12-24 開場 3 分鐘：教學那段程式真的跑一次，看每種走法送哪幾步
  const teach = read('src/gym/game/13-z-trial-teach.js').replace(/\r/g, ''), cut = (n) => { const i = teach.indexOf('function ' + n + '('), j = teach.indexOf('\n', i), one = teach.slice(i, j); return one.endsWith('}') ? one : teach.slice(i, teach.indexOf('\n}', i) + 2); };
  const run = (play, raw = false) => { const got = [], T = { on: true, done: {}, lv: [], clock: { go() {} } }, F = new Function('trialStep', 'TEACH', 'T_RAW', `const VM = {}, vmMe = () => 'me', teachRing = () => {}, srvtStop = () => {}, spkStop = () => {}, settStop = () => {}, rectStop = () => {}, blktStop = () => {}, TRIAL_RULES = { taught: 3 }, teachUi = () => {}, setRawOn = () => T_RAW, document = { documentElement: { classList: { remove() {} } } }, TEACH_HIT = ['recv', 'set', 'spike', 'block'];\n${['teachEnd', 'teachSkip', 'teachFree', 'teachOver', 'teachDone'].map(cut).join('\n')}\nreturn { teachEnd, teachSkip, hit: (id, k) => VM.freeHit?.(id, k), teachOver, teachDone };`)((s) => got.push(s), T, raw); play(F, T); return got.join(); };
  for (const raw of [true, false]) run((F, T) => { F.teachDone('recv'); assert(!T.tip); F.teachDone('set'); assert.equal(!!T.tip, raw, '舉球教完、舉球輔助是關的：要說一次在哪裡打開'); }, raw);
  assert.equal(run((f) => { f.hit('me', 'bump'); for (const k of ['recv', 'set', 'spike', 'block']) f.teachDone(k); f.teachEnd(true); f.hit('me', 'serve'); f.hit('aiT', 'set'); f.hit('me', 'bump'); f.hit('me', 'set'); f.teachOver(); }), 'recv,set,spike,block,taught,free,doneT', '教完的人；教的時候碰球、發球都不算自己打');
  assert.equal(run((f) => { f.teachDone('recv'); f.teachSkip(); f.teachSkip(); f.hit('me', 'spike'); f.teachOver(); }), 'recv,skip,free,doneS', '按跳過的人');
  assert.equal(run((f) => { f.teachDone('recv'); f.teachEnd(false); f.hit('me', 'bump'); f.teachOver(); }), 'recv', '沒教完也沒按跳過就打完：不算哪一種');
  const m2 = read('src/gym/game/12-match-2v2.js'); assert.match(m2, /VM\.freeHit\?\.\(id, kind\);/); assert.match(m2, /markTrialDone\(\); teachOver\(\);/);
}
{ // 12-30 舉球剛好是最後一課：以前直接收尾，「覺得難…」那句沒出現（真的開瀏覽器跑才看到）
  const src = read('src/gym/game/13-z-trial-teach.js').replace(/\r/g, ''), L = src.split('\n').filter((x) => /^  if \(\(T\.endWait|^  if \(T\.tip /.test(x) || /^  if \(T\.tipT > /.test(x)); assert.equal(L.length, 3);
  const T = { tip: true, endWait: true, clock: { held: false } }, VM = { phase: 'rally', serveAt: 0, t: 0 }; let now = 0, ui = '', end = 0;
  const tick = new Function('T', 'VM', 'performance', 'teachRing', 'teachUi', 'teachEnd', L.join('\n')).bind(null, T, VM, { now: () => now }, () => {}, (k) => { ui = k; }, () => { end = now; });
  tick(); assert(!ui && !end, '球還在飛：都不說'); VM.phase = 'dead'; now = 1000; tick(); assert.equal(ui, 'tip'); VM.phase = 'serve'; now = 4000; tick(); assert(!end, '說完以前不收尾'); now = 4600; tick(); assert.equal(end, 4600, '說完就收尾');
}
{ // 12-27 使用者「教學裡面要教 不然這樣玩家學不會」：放手後隊友傳給你舉 → 看隊友在哪一邊講怎麼舉，最多三次；舊版、沒教完、不是你舉的不出現
  const teach = read('src/gym/game/13-z-trial-teach.js').replace(/\r/g, ''), i = teach.indexOf('function teachSet('), src = teach.slice(i, teach.indexOf('\n}', i) + 2);
  const make = () => { const E = { T: { learned: true, prompt: '' }, VM: { phase: 'rally', touch: null }, P: { me: { x: 2, z: 0 }, aiT: { x: 5, z: 2 } }, s: 1, pf: true, t: 0 }; E.go = new Function('E', `const TEACH = E.T, VM = E.VM, RP = { on: false }, vmMe = () => 'me', vmPos = (id) => E.P[id], vmSide = () => E.s, setHoldUse = () => E.pf, setHoldOld = () => !!E.old, setRawOn = () => !!E.raw, performance = { now: () => E.t }, teachUi = (k) => { TEACH.prompt = k; };\n${src}\nreturn teachSet;`)(E); E.pass = (o = {}) => { E.VM.touch = { team: 0, n: 1, last: 'aiT', ...o }; E.go(); const r = E.T.prompt; E.VM.touch = { team: 0, n: 2, last: 'me' }; E.go(); assert.equal(E.T.prompt, '', '舉出去就收'); return r; }; return E; };
  { const E = make(); assert.equal(E.pass(), 'setL'); E.P.aiT.z = -2; assert.equal(E.pass(), 'setR'); E.s = -1; assert.equal(E.pass(), 'setL', '換邊時左右也對'); assert.equal(E.pass(), '', '最多三次'); }
  { const E = make(); E.pf = false; assert.equal(E.pass(), '', '不是新的舉球操作（電腦版）不出現'); E.old = true; assert.equal(E.pass(), 'setL', '半輔助：也教（字是那一套）'); E.old = false; E.raw = true; E.T.setN = 0; assert.equal(E.pass(), 'setL', '輔助關（預設）：也教'); E.raw = false; E.pf = true; E.T.setN = 0; assert.equal(E.pass({ last: 'me' }), ''); assert.equal(E.pass({ team: 1 }), ''); assert.equal(E.pass({ serve: true }), ''); E.T.learned = false; assert.equal(E.pass(), ''); E.T.skip = true; assert.equal(E.pass(), 'setL', '按跳過的人也看得到'); }
  { const E = make(); E.T.prompt = 'end'; E.VM.touch = { team: 1, n: 1, last: 'x' }; E.go(); assert.equal(E.T.prompt, 'end', '別的提示不動'); }
}
{ // 12-28 省後台次數：open、start 馬上送（12-30 加 start），其他合成一包；當掉來不及送的下次補送；測試站（正式站接口可能還是舊的）照舊一步一包
  const ls = {}, a = await open(ls), T = globalThis.setTimeout; let t = []; globalThis.setTimeout = (fn, ms) => (t.push([fn, ms]), 1);
  a.m.trialStep('open'); a.m.trialStep('start'); assert.deepEqual(a.sent.map((x) => x[1].s), ['open', 'start'], 'open、start 馬上送'); assert.equal(t.length, 0); for (const x of ['move', 'recv', 'set']) a.m.trialStep(x);
  assert.equal(a.sent.length, 2); assert.deepEqual(t.map((x) => x[1]), [20000], '只排一個計時器'); t[0][0](); assert.deepEqual(a.sent[2][1], { s: ['move', 'recv', 'set'], d: 'phone' }); a.m.flushSteps(); assert.equal(a.sent.length, 3, '送過的不再送');
  a.m.trialStep('spike'); a.m.trialStep('block'); const b = await open(ls); b.m.flushSteps(); assert.deepEqual(b.sent.map((x) => x[1].s), [['spike', 'block']], '當掉的下次補送'); a.m.flushSteps(); assert.equal(a.sent.length, 3, '別頁送過的不重複');
  const c = await open({}); for (const x of ['move', 'recv', 'set', 'spike', 'block', 'taught', 'skip', 'free', 'done']) c.m.trialStep(x); c.m.flushSteps(); assert.deepEqual(c.sent.map((x) => [].concat(x[1].s).length), [8, 1], '一包最多 8 步'); assert.ok(c.sent.every((x) => x[2].body.length <= 200));
  { const ls2 = {}, q = await open(ls2); q.m.flushSteps(); assert.deepEqual(ls2, {}, '沒有東西要送就不能寫存檔（測試站「重新測」剛清空）'); }
  const e = await open({}, { host: 'private-test.volleycourt-static.pages.dev' }); e.m.trialStep('start'); e.m.trialStep('move'); e.m.flushSteps(); assert.equal(e.steps(), 'start,move');
  // 20 秒還沒到就走：切到背景、關掉分頁都要馬上送，而且只送一次
  for (const how of ['切到背景', '關掉分頁']) {
    const L = {}, on = (k, f) => { (L[k] ||= []).push(f); }; Object.assign(globalThis, { document: { visibilityState: 'visible', addEventListener: on }, addEventListener: on });
    const p = await open({}); p.m.trialStep('open'); p.m.trialStep('start'); p.m.trialStep('move'); p.m.trialStep('recv'); assert.equal(p.sent.length, 2, '後兩步還在等');
    if (how === '切到背景') { document.visibilityState = 'hidden'; L.visibilitychange.forEach((f) => f()); } L.pagehide.forEach((f) => f());
    assert.deepEqual(p.sent.map((x) => x[1].s), ['open', 'start', ['move', 'recv']], how + '：不能漏記'); assert.equal(p.sent[2][2].keepalive, true, '頁面關了也要送完'); delete globalThis.document; delete globalThis.addEventListener;
  }
  globalThis.setTimeout = T;
}
console.log('PASS 網頁：每台每步一次、沒體驗過的登入不算、測試和爬蟲不送、壞掉不影響遊戲');

// ---- 2. 接口
const env = { SUPABASE_SERVICE_ROLE_KEY: 'test-service' }; let rpc = [], dbOk = true;
Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: async (url, o) => { rpc.push([String(url), JSON.parse(o.body)]); return { ok: dbOk, status: dbOk ? 204 : 500 }; } });
const post = async (body, { origin = 'https://playone.fyi', method = 'POST', e = env } = {}) => (await onRequest({ env: e, request: new Request('https://playone.fyi/api/trial', { method, headers: { ...(origin ? { origin } : {}), 'cf-connecting-ip': '203.0.113.9', 'cf-ipcountry': 'TW' }, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }) })).status;
assert.equal(await post({ s: 'open', d: 'phone', env: 'test', who: 'abc' }), 204);
assert.ok(rpc[0][0].endsWith('/rpc/trial_step')); assert.deepEqual(rpc[0][1], { p_step: 'open', p_dev: 'phone', p_env: 'prod' }, '只存三樣，多送的（who、env）和 IP、國家都不存');
for (const s of ['move', 'recv', 'set', 'spike', 'block', 'free', 'doneT', 'doneS']) assert.equal(await post({ s, d: 'pc' }), 204, s + ' 要收'); rpc.splice(1);
assert.equal(await post({ s: ['set', 'spike', 'set'], d: 'pad' }), 204); assert.deepEqual(rpc.splice(1).map((x) => x[1].p_steps), [['set', 'spike']], '一包好幾步：一次送、重複的只算一次（沒貼 095 的退回在 verify-fewer-calls）');
assert.equal(await post({ s: 'open', d: 'pc' }, { origin: 'https://private-test.volleycourt-static.pages.dev' }), 204); assert.equal(rpc[1][1].p_env, 'test');
rpc = [];
for (const [want, ...a] of [[405, {}, { method: 'GET' }], [503, {}, { e: {} }], [403, { s: 'open', d: 'pc' }, { origin: '' }], [403, { s: 'open', d: 'pc' }, { origin: 'https://playone.fyi.evil.com' }], [403, { s: 'open', d: 'pc' }, { origin: 'null' }], [400, '壞掉'], [400, 'null'], [400, { s: 'x', d: 'pc' }], [400, { s: 'open', d: 'tv' }], [400, { s: ['亂寫'], d: 'pc' }], [413, { s: 'open', d: 'pc', x: 'a'.repeat(300) }]]) assert.equal(await post(...a), want, JSON.stringify(a).slice(0, 80));
for (const s of [[], ['open', '亂寫'], [['open']], ['open', 'start', 'move', 'recv', 'set', 'spike', 'block', 'taught', 'skip'], {}]) assert.equal(await post({ s, d: 'pc' }), 400, JSON.stringify(s));
assert.equal(rpc.length, 0, '不合格的都沒進資料庫'); dbOk = false; assert.equal(await post({ s: 'open', d: 'pc' }), 502);
console.log('PASS 接口：只收十五步、只收自己網站、只存三樣');

// ---- 3. 資料庫
const { makeDb } = createRequire(import.meta.url)('./supabase-db.cjs'), db = await makeDb();
if (!db) console.log('SKIP 資料庫（沒有 PGlite）');
else {
  const step = (...a) => db.query('select public.trial_step($1, $2, $3)', a), look = async (e) => (await db.query('select public.ops_trial_steps($1) s', [e])).rows[0].s;
  assert.deepEqual((await look('prod')).days, [], '沒有資料也不會壞');
  await step('open', 'phone', 'prod'); await step('open', 'phone', 'prod'); await step('open', 'pc', 'prod'); await step('done', 'phone', 'prod'); await step('open', 'phone', 'test');
  await db.exec("insert into public.trial_steps values ((now() at time zone 'Asia/Taipei')::date - 1, 'prod', 'open', 'pad', 20000)");
  const s = await look('prod'), today = (await db.query("select ((now() at time zone 'Asia/Taipei')::date)::text d")).rows[0].d;
  assert.equal(s.days.length, 2); assert.deepEqual(s.days[1], { d: today, open: 3, done: 1 }, '同一天加總，測試站不混進來'); assert.deepEqual(s.devs, { phone: { open: 2, done: 1 }, pc: { open: 1 }, pad: { open: 20000 } });
  assert.equal((await look('test')).days[0].open, 1);
  await db.exec("update public.trial_steps set n = 20000 where env = 'test'"); await step('open', 'phone', 'test'); assert.equal((await look('test')).days[0].open, 20000, '一天一格最多 20000');
  for (const x of ['move', 'recv', 'set', 'spike', 'block', 'free', 'doneT', 'doneS']) await step(x, 'pad', 'test');   // 085
  assert.deepEqual((await look('test')).devs.pad, { move: 1, recv: 1, set: 1, spike: 1, block: 1, free: 1, doneT: 1, doneS: 1 }, '新的八步存得進去');
  await db.exec(read('supabase/085_trial_steps_more.sql')); await step('free', 'pad', 'test'); assert.equal((await look('test')).devs.pad.free, 2, '085 重貼不會歸零');
  await assert.rejects(step('亂寫', 'pc', 'prod')); await assert.rejects(step('open', 'pc', 'dev'));
  const u = await db.player('小明');
  for (const q of ["select public.trial_step('open','pc','prod')", 'select public.ops_trial_steps()', 'select * from public.trial_steps']) await assert.rejects(db.as(u, q), /permission denied/, '玩家不能碰');
  await db.exec(read('supabase/076_trial_steps.sql')); assert.equal((await look('prod')).days[1].open, 3, '重貼不會歸零');
  assert.deepEqual((await db.query("select column_name c from information_schema.columns where table_name = 'trial_steps' order by ordinal_position")).rows.map((r) => r.c), ['d', 'env', 'step', 'dev', 'n'], '表裡沒有能認出是誰的欄位');
  console.log('PASS 資料庫：同一天加總、測試站分開、上限、權限、重貼不歸零');
}

// ---- 4. 隱私權頁要說清楚
const priv = read('privacy.html');
for (const w of ['試玩', '國家', '順暢度']) assert.ok(priv.includes(w), '隱私權頁沒寫：' + w);
console.log('PASS 隱私權頁有寫試玩步數、國家、順暢度紀錄'); process.exit(0);
