'use strict';
// 2026-12-02：房主規定比賽視角（自由／只能第一人稱／只能第三人稱）
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const root = path.resolve(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('gym.html').replace(/\r\n/g, '\n');

// ---- 房間設定：三個人用假時鐘連線
function network() {
  let now = 1000, seq = 0; const timers = new Map(), queue = [], rooms = new Map();
  const window = {}, ctx = { window, Date: class extends Date { static now() { return now; } },
    setTimeout: (f, ms) => (timers.set(++seq, { f, at: now + ms }), seq), clearTimeout: (k) => timers.delete(k),
    setInterval: (f, ms) => (timers.set(++seq, { f, at: now + ms, every: ms }), seq), clearInterval: (k) => timers.delete(k), JSON, Math, Map, Set, Number, Array, Infinity };
  vm.runInNewContext(read('js/room-settings.js'), ctx);
  const flush = () => { while (queue.length) { const [d, from] = queue.shift(); for (const [id, r] of rooms) if (id !== from) r.receive(JSON.parse(JSON.stringify(d)), from); } };
  const tick = (ms) => { const end = now + ms; for (;;) { const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; const [k, t] = next; now = t.at; if (t.every) t.at += t.every; else timers.delete(k); t.f(); flush(); } now = end; flush(); };
  const add = (id, creator = false) => { const r = window.createRoomSettings({ id, creator, send: (d) => queue.push([d, id]), changed() {}, count: 2, courtOf: () => 'court' }); for (const o of rooms.values()) o.join(id); rooms.set(id, r); r.start(); flush(); return r; };
  const leave = (id) => { rooms.get(id).close(); rooms.delete(id); for (const r of rooms.values()) r.leave(id); flush(); };
  return { add, leave, tick, flush, queue };
}
{
  const n = network(), host = n.add('host', true), guest = n.add('guest'); n.tick(1500);
  assert(host.isHost && !guest.isHost); assert.equal(host.snapshot.view, 'free', '預設自由');
  assert(!guest.setView('third'), '不是房主不能改'); assert(!host.setView('second') && !host.setView(undefined), '亂填不收');
  assert(host.setView('third')); n.flush(); assert.equal(guest.snapshot.view, 'third', '同步給大家');
  const late = n.add('late'); n.tick(400); assert.equal(late.snapshot.view, 'third', '後來加入的人也拿得到');
  // 亂填的資料整包不收
  guest.receive({ e: 'state', order: ['host', 'guest', 'late'], speed: 0.7, count: 2, view: 'top', revision: 999 }, 'host'); assert.equal(guest.snapshot.view, 'third');
  // 選位、比賽中都不能改；打完可以改
  host.toggleReady(); n.flush(); assert(host.begin()); n.flush(); assert.equal(host.snapshot.flow.phase, 'pick'); assert(!host.setView('first'), '選位中不能改');
  host.pick(0); n.flush(); n.tick(16000); assert.equal(host.snapshot.flow.phase, 'playing'); assert(!host.setView('first'), '比賽中不能改'); assert.equal(late.snapshot.view, 'third');
  host.end(); n.flush(); assert(host.setView('first')); n.flush(); assert.equal(late.snapshot.view, 'first');
  // 換房主：設定留著，新房主可以改
  n.leave('host'); assert(guest.isHost); assert.equal(guest.snapshot.view, 'first'); assert(guest.setView('free')); n.flush(); assert.equal(late.snapshot.view, 'free');
  // 舊版網頁的房主不會送 view：當作自由
  guest.setView('third'); n.flush(); const rev = 5000;
  late.receive({ e: 'state', order: ['guest', 'late'], speed: 0.7, count: 2, revision: rev }, 'guest'); assert.equal(late.snapshot.view, 'free', '舊版房主＝自由');
}
{ // 積分賽：就算之前設過，也一律自由
  for (const start of ['startPlanned', 'startPlannedPick']) {
    const n = network(), host = n.add('host', true); n.add('guest'); n.tick(1500); assert(host.setView('first'));
    const base = { court: 'court', count: 2, lv: 3, to: 15, bestOf: 1 };
    assert(host[start](start === 'startPlanned' ? { ...base, picks: ['host', null, 'guest', null] } : { ...base, lock: { host: 0, guest: 1 } })); assert.equal(host.snapshot.view, 'free', start);
  }
}

// ---- 遊戲：什麼時候鎖、按 P 有沒有用
const cut = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert(a >= 0 && b > a, '找不到 ' + from); return html.slice(a, b); };
function game({ ranked = false, team = 0, third = true } = {}) {
  const toasts = [], timers = [], listeners = {};
  const c = { VM: { on: false }, walk: { on: true, keys: new Set(), paused: false, sit: null }, RP: { on: false }, LOBBY_MODE: false, VB: { npc: null }, TUT_COACH: {}, TP: { manual: null }, SETM: {}, ROOM: null,
    window: { __rkOn: false }, netRanked: () => ranked, vmMe: () => 'me', vmTeamOf: () => team, coarse: () => false, toast: (t) => toasts.push(t), setTimeout: (f) => timers.push(f), roomSpectator: () => team < 0, funModeChanged: () => {}, performance: { now: () => 0 },
    VBSettings: { values: { third }, isOpen: false, key: (e) => e.key }, addEventListener: (n, f) => (listeners[n] ??= []).push(f), $: () => ({ hidden: true }), document: {} };
  vm.createContext(c);
  vm.runInContext(cut('const ROOM_VIEW = {', 'function isRoomHost()') + cut('function tpActive()', '\n') + cut("addEventListener('keydown', (e) => {\n  if (!walk.on", "addEventListener('blur', () => walk.keys.clear());") + ';globalThis.ROOM_VIEW=ROOM_VIEW;', c);
  const rules = (phase, view, round = 1, picks = ['me', null, null, null]) => { const r = { view, flow: { phase, round, picks } }; c.ROOM = { snapshot: r }; c.VM.on = phase === 'playing'; c.roomViewChanged(r); };
  const P = () => { for (const f of listeners.keydown) f({ key: 'p', code: 'KeyP', target: { tagName: 'CANVAS' }, preventDefault() {} }); };
  return { c, toasts, timers, rules, P };
}
for (const [view, want, name] of [['first', false, '第一人稱'], ['third', true, '第三人稱']]) {
  const { c, toasts, timers, rules, P } = game({ third: !want });   // 玩家自己的設定剛好相反
  rules('waiting', view); const own = c.tpActive(); P(); assert.equal(c.tpActive(), !own, '準備時可以自由切換'); P(); assert.equal(c.tpActive(), own);
  c.TP.manual = !want; const before = c.TP.manual; toasts.length = 0;
  rules('playing', view); assert.equal(c.tpActive(), want, `${view}：開始後照規定`);
  timers.shift()(); assert(toasts.at(-1).includes('只能用' + name), '開場會提示'); rules('playing', view); assert.equal(timers.length, 0, '同一場只提示一次');
  toasts.length = 0; for (let i = 0; i < 3; i++) P(); assert.equal(c.tpActive(), want, '按 P 不能換'); assert.equal(c.TP.manual, before, '不能動到玩家自己的視角'); assert(toasts.length === 3 && toasts[0].includes(name));
  c.RP.on = true; assert.equal(c.tpActive(), false, '回放鏡頭不受影響'); c.RP.on = false;
  rules('waiting', view); assert.equal(c.tpActive(), before, '比賽結束換回自己原本的視角'); P(); assert.equal(c.tpActive(), !before);
  rules('playing', view, 2); assert.equal(c.tpActive(), want, '下一場照樣有效'); assert.equal(timers.length, 1, '下一場會再提示');
}
{ const { c, rules, timers, P } = game(); rules('playing', 'free'); assert.equal(c.roomViewLock(), ''); assert.equal(timers.length, 0); const v = c.tpActive(); P(); assert.equal(c.tpActive(), !v, '自由：照樣可以換'); }
{ const { c, rules, timers, P } = game({ team: -1 }); rules('playing', 'first', 1, ['a', null, 'b', null]); assert.equal(c.roomViewLock(), '', '觀眾不限'); assert.equal(timers.length, 0); const v = c.tpActive(); P(); assert.equal(c.tpActive(), !v); }
{ const { c, rules } = game({ ranked: true }); rules('playing', 'first'); assert.equal(c.roomViewLock(), '', '積分賽自由'); }
{ const { c, rules } = game(); rules('playing', undefined); assert.equal(c.roomViewLock(), '', '沒有這項設定＝自由'); }

// ---- 接線、介面、不動伺服器
assert.equal((html.match(/roomViewChanged\(r\); ?roomRulesChanged\(r\)/g) || []).length, 2, '連線房間和練習模式都要接上');
assert(/ROOM = null; \} ROOM_VIEW\.rule = 'free';/.test(html), '離開房間要解除');
assert(!/ROOM_VIEW|roomViewLock/.test(read('server/match/game-core.mjs')), '只是畫面規則，不進伺服器核心');
const ui = read('js/room-flow-ui.js');
for (const [v, t] of [['free', '自由選擇'], ['first', '只能第一人稱'], ['third', '只能第三人稱']]) assert(ui.includes(`<option value="${v}">${t}</option>`));
assert(/setView\(e\.target\.value\)/.test(ui) && /'room-best','room-view','room-fun'\]/.test(ui), '不是房主、開始之後要鎖住');
assert(/#room-panel\{[^}]*max-height:calc\(100% - 88px\)[^}]*overflow-y:auto/.test(read('css/room-flow.css')), '手機橫放時設定面板要能捲動，才按得到最下面的選項');
console.log('PASS 房主規定視角：同步、權限、換房主、舊版相容、積分賽、鎖定與還原');

// ---- 2026-12-07 娛樂模式（一般／關燈）：跟視角一樣只有房主、等待中能改；同步給大家；看不懂的值當一般；積分賽一律一般
{
  const n = network(), host = n.add('host', true), guest = n.add('guest'); n.tick(1500);
  assert.equal(host.snapshot.fun, 'none', '預設一般');
  assert(!guest.setFun('dark'), '不是房主不能改'); assert(!host.setFun('disco'), '亂填不收');
  assert(host.setFun('dark')); n.flush(); assert.equal(guest.snapshot.fun, 'dark', '同步給大家');
  const late = n.add('late'); n.tick(400); assert.equal(late.snapshot.fun, 'dark', '後來加入的人也拿得到');
  host.toggleReady(); n.flush(); host.begin(); n.flush(); assert(!host.setFun('none'), '選位中不能改');
  host.pick(0); n.flush(); n.tick(16000); assert.equal(guest.snapshot.flow.phase, 'playing'); assert.equal(guest.snapshot.fun, 'dark');
  host.end(); n.flush(); assert(host.setFun('none')); n.flush(); assert.equal(late.snapshot.fun, 'none');
  assert(host.setFun('cloth')); n.flush(); assert.equal(late.snapshot.fun, 'cloth', '黑布'); assert(host.setFun('none')); n.flush();
  assert(host.setFun('items')); n.flush(); assert.equal(late.snapshot.fun, 'items', '道具'); assert(host.setFun('none')); n.flush();
  late.receive({ e: 'state', order: ['host', 'guest', 'late'], speed: 0.7, count: 2, fun: 'future-mode', revision: 9999 }, 'host'); assert.equal(late.snapshot.fun, 'none', '新版房主送不認得的模式：當一般、整包照收');
}
{
  const n = network(), host = n.add('host', true); n.add('guest'); n.tick(1500); assert(host.setFun('dark'));
  assert(host.startPlanned({ picks: ['host', null, 'guest', null], court: 'c', count: 2, lv: 3, to: 15, bestOf: 1 })); assert.equal(host.snapshot.fun, 'none', '積分賽沒有娛樂模式');
}
{ // 遊戲端：比賽中才關燈、離開房間恢復
  const g = read('src/gym/game/07-z-fun-mode.js'), net = read('src/gym/game/07-net.js');
  assert(net.includes('function roomViewChanged(rules) {\n  funModeChanged(rules);'),'房間規則一變就通知娛樂模式');
  assert(net.includes("ROOM_VIEW.rule = 'free'; funModeChanged(null);"), '離開房間恢復燈光');
  assert(g.includes("f.phase === 'playing' && !netRanked()"), '只有比賽中、非積分賽');
  assert(html.includes('function funDark(on)'), 'gym.html 要重新 build');
  assert(html.includes('function funCloth(on)') && html.includes('function tmapTick()') && html.includes('funLandLines(inside);'), '黑布、小地圖、界內出界線色都要在 gym.html');
  assert(g.includes('const CLOTH_LOW = 0.8') && g.includes('if (cx * tx < 0) hide = true;'), '黑布從 0.8 m 蓋到網子上緣，對面名條一律藏');
  assert(net.includes("view = rules.fun === 'cloth' ? 'first' : rules.view"), '黑布模式一律第一人稱');
  const it = read('src/gym/game/07-z-fun-items.js');
  assert(g.includes("if (mode === 'items') funItems(true);") && html.includes('function funItems(on)') && html.includes('function itArc(S, T)'), '道具模式要接上、gym.html 要重新 build');
  const it2 = read('src/gym/game/07-z-fun-items2.js');
  assert(it.includes('const IT_MAX = 1,') && it.includes('IT_CLEAR = 0.7') && it.includes('NETS[state.net].h + IT_CLEAR'), '每球 1 個、只能用一次、拋物線一定高過網子');
  assert(it2.includes('function itTossed()') && it2.includes('IT2.q = itOn() && itMyTeam() >= 0') && !it2.includes('itBoxSpawn'), '死球變問號箱、拋球才拉霸轉（不用跑去拿箱子）');
  assert(it.includes('function itTeamShield(team') && it.includes('if (itTeamShield(itMyTeam())) {'), '護盾保護全隊');
  assert(read('src/gym/game/11-volley-control.js').includes('const BLOCK_HALF = funPanK() > 1 ? 0.45 * funPanK() : BLK_HW;'), '平底鍋攔網變寬');   // 12-10 平常改用 BLK_HW，有平底鍋才乘 funPanK
}
console.log('verify-room-view fun-mode ok');
