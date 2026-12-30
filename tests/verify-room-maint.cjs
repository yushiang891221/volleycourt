// 12-25 使用者「測試站現在我準備好之後按開始 不會開始欸會被斷掉比賽」：維修前打不完 → 自訂房間的「開始」先按不下去、寫明幾點能開
//   網頁的算法（js/room-settings.js VBMaintLock）要跟台北伺服器的鎖（server/shared/maint.mjs）一樣：每種分數、局數、剩幾分鐘都比對
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), MIN = 60e3;
(async () => {
  const { createMaint } = await import(pathToFileURL(path.join(root, 'server/shared/maint.mjs')).href);
  const AT = Date.parse('2026-12-25T14:00:00+08:00'); let now = AT - 60 * MIN;
  const srv = createMaint({ now: () => now, read: () => JSON.stringify({ at: AT }).replace(String(AT), '"2026-12-25T14:00:00+08:00"'), every: 0 });
  let timers = [], ticks = [];
  const FakeDate = class extends Date { static now() { return now; } };
  const base = extra => vm.createContext({ window: {}, Date: FakeDate, JSON, Math, Number, Object, Array, Set, Map, Intl, setTimeout: f => { timers.push(f); return 1; }, clearTimeout() {}, setInterval: f => { ticks.push(f); return 2; }, clearInterval() {}, ...extra });
  const ctx = base(); vm.runInContext(read('js/room-settings.js'), ctx); const W = ctx.window;

  // 1. 跟伺服器的鎖一樣
  W.VB_MAINT = { at: AT, lock: AT - 20 * MIN }; let n = 0, locks = 0;
  for (const to of [15, 20, 25]) for (const bestOf of [1, 3, 5]) for (let left = 150; left >= -2; left -= 0.5) {
    now = AT - left * MIN; const why = srv.roomLock({ to, bestOf }), m = W.VBMaintLock({ to, bestOf });
    assert.equal(!!m, !!why, `${to} 分 ${bestOf} 局、剩 ${left} 分鐘：網頁和伺服器要一樣`);
    if (m) { locks++; assert.equal(m.less, /請改少一點/.test(why), `${to} 分 ${bestOf} 局、剩 ${left} 分鐘：改少打不打得完也要一樣`); }
    n++;
  }
  assert.ok(locks > 50 && locks < n - 50);
  now = AT - 5 * MIN; W.VB_MAINT = null; assert.equal(W.VBMaintLock({ to: 25, bestOf: 5 }), null, '沒有維修不擋');

  // 2. 房間：按開始、選位倒數到了自動開始，兩條路都擋；積分賽和盃賽（有 lock）不擋
  const room = () => { timers = []; const R = W.createRoomSettings({ id: 'h', creator: true, count: 1, courtOf: () => 'c1', mainCourt: () => 'c1', sideOf: () => null, send() {}, changed() {} }); R.start(); timers.forEach(f => f()); return R; };
  const M = { at: AT, lock: AT - 20 * MIN };
  let R = room(); assert.ok(R.toggleReady()); W.VB_MAINT = M;
  assert.equal(R.begin(), false, '打不完：開始不了'); assert.equal(R.snapshot.flow.phase, 'waiting'); assert.equal(R.snapshot.flow.ready.length, 1, '準備還在，不用重按');
  now = AT - 25 * MIN; assert.equal(R.begin(), true, '25 分鐘前 25 分一局打得完'); assert.ok(R.pick(0)); assert.ok(R.snapshot.flow.deadline);
  now = AT - 5 * MIN; R.pick(1); assert.equal(R.snapshot.flow.phase, 'waiting', '選位選太久：回到準備，不進球場');
  W.VB_MAINT = null; assert.ok(R.toggleReady()); assert.ok(R.begin()); R.pick(0); now += 6000; R.pick(1); assert.equal(R.snapshot.flow.phase, 'playing', '沒有維修照常自動開始');
  now = AT - 5 * MIN; W.VB_MAINT = M; R = room();
  assert.ok(R.startPlannedPick({ lock: { h: 0 }, court: 'c1', count: 1, lv: 3, to: 15, bestOf: 1 })); R.pick(0); assert.equal(R.snapshot.flow.phase, 'playing', '積分賽、盃賽不擋（伺服器另外管）');

  // 3. 按鈕和那句話：改設定、時間往前走、維修結束都會自己變
  const els = new Map(), mk = id => { const cls = new Set(), o = { id, textContent: '', value: '', disabled: false, hidden: false, dataset: {}, style: {}, children: [], options: [], classList: { toggle(c, on) { on ? cls.add(c) : cls.delete(c); }, add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) },
    addEventListener() {}, setAttribute() {}, append() {}, prepend() {}, before() {}, after() {}, closest: () => mk('x'), querySelector: () => mk('q'), querySelectorAll: () => [], dispatchEvent() {}, close() {}, showModal() {} }; Object.defineProperty(o, 'lastChild', { get: () => o._l || (o._l = mk('l')) }); return o; };
  const $ = id => { if (!els.has(id)) els.set(id, mk(id)); return els.get(id); };
  const doc = { getElementById: $, createElement: () => mk('new'), body: mk('body'), head: mk('head') };
  let snap = { isHost: true, count: 2, to: 25, bestOf: 1, lv: 3, tactics: 'roles', view: 'free', fun: 'none', map: '', order: ['h'], flow: { phase: 'waiting', ready: ['h'], picks: [], round: 0, deadline: 0 } };
  const make = search => { ticks = []; const c = base({ document: doc, location: { search }, URLSearchParams, String, sessionStorage: { getItem: () => null, removeItem() {} }, CourtFormations: { get: () => null, home: () => [0, 0] } }); c.window = W; vm.runInContext(read('js/room-flow-ui.js'), c);
    return W.createRoomFlowUI({ getRoom: () => ({ snapshot: snap, setLevel() {} }), me: () => 'h', name: x => x, release() {}, ready() {}, start() {} }); };
  W.VB_MAINT = null; const UI = make(''); const sec = () => ticks.forEach(f => f());
  const start = $('room-start'), note = $('room-flow-note'), flow = $('room-flow');
  UI.render(); assert.equal(start.disabled, false); assert.equal(note.textContent, '');
  now = AT - 23 * MIN; W.VB_MAINT = M; sec(); assert.equal(start.disabled, false, '還打得完');
  now = AT - 20 * MIN; sec(); assert.equal(start.disabled, true, '時間往前走，自己變灰'); assert.equal(note.textContent, '14:00 維修前打不完，請改少分數或局數'); assert.ok(flow.classList.contains('rf-maint'));
  snap = { ...snap, to: 15 }; sec(); assert.equal(start.disabled, false, '改少分數就能開'); assert.equal(note.textContent, '');
  now = AT - 10 * MIN; sec(); assert.equal(start.disabled, true); assert.equal(note.textContent, '14:00 維修後再開');
  now = AT + 1000; sec(); assert.equal(start.disabled, false, '維修結束恢復'); assert.ok(!flow.classList.contains('rf-maint'));

  // 4. 接線和翻譯
  assert.match(read('src/gym/game/07-net.js'), /rf-maint #room-flow-note/, '用快捷鍵開始：跳同一句話');
  for (const f of ['js/i18n/en.js', 'js/i18n/ja.js']) for (const t of ['{} 維修後再開', '{} 維修前打不完，請改少分數或局數']) assert.ok(read(f).includes(`"${t}"`), `${f} 少了 ${t}`);
  console.log(`PASS 維修前打不完：開始鈕變灰、寫明幾點能開，跟伺服器的鎖一致（比對 ${n} 種）`);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
