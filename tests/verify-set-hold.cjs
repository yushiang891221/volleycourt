'use strict';
// 手機舉球試用版（11-y-z-set-hold.js，12-29 使用者「按下去的順序越久 點一下a 按一下下b 繼續壓著左邊平快 繼續壓著左邊高球 然後往哪個方向拉就是面向哪邊舉」）
//   按多久＝哪種球、拉哪裡球就到哪裡、放開就記住、壓到底自動舉、其他模式不受影響
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { engine, source, constSource } = require('./tutorial-engine.cjs');
const SRC = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-y-z-set-hold.js'), 'utf8'), G = 9.8;
const at = (host, search) => vm.runInNewContext(`${SRC.match(/^const SH_LIVE.*$/m)[0]}\n${SRC.match(/^const SH_ON.*$/m)[0]}; SH_ON`, { location: { hostname: host, search } });
{ // 12-30 新舊舉球切換：只有測試站的手機能選；正式站就算以前存過「舊」也一律新的；換了馬上算、存得住
  const st = require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/settings.js'), 'utf8');
  const open = (hostname, coarse = true, search = '', raw = '{"setOld":true}') => { const store = { 'vb.settings': raw }, w = {}, c = { window: w, location: { hostname, search }, matchMedia: () => ({ matches: coarse }), localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, document: { addEventListener() {}, body: { classList: { toggle() {} } } }, navigator: {}, innerWidth: 852, innerHeight: 393, addEventListener() {}, dispatchEvent() {}, Event: class {}, CustomEvent: class {}, console, setTimeout, clearTimeout }; vm.runInNewContext(st, c); return { S: w.VBSettings, store }; };
  const T = 'private-test.volleycourt-static.pages.dev', a = open(T, true, '', '{}'); assert.equal(a.S.setPick, true); assert.equal(a.S.setOld, false, '測試站預設新的');
  a.S.update({ setOld: true }); assert.equal(a.S.setOld, true, '換了馬上算'); assert(Object.values(a.store).some((v) => /"setOld":true/.test(v)), '要存起來'); a.S.update({ setOld: false }); assert.equal(a.S.setOld, false, '換得回來');
  for (const [h, co] of [['playone.fyi', true], ['volleycourt-static.pages.dev', true], [T, false], ['localhost', true]]) { const { S } = open(h, co); S.update({ setOld: true }); assert.equal(S.setPick, false, h); assert.equal(S.setOld, false, h + '：一律新的'); }
}
assert.equal(at('playone.fyi', ''), true, '12-29 正式站也開'); assert.equal(at('playone.fyi', '?sethold=0'), true, '正式站加網址不會變'); assert.equal(at('private-test.volleycourt-static.pages.dev', ''), true); assert.equal(at('private-test.volleycourt-static.pages.dev', '?sethold=0'), false, '測試站可以看舊的');
function game({ sg = 1, x = 1.8, z = 0, six = true, mb = true, mates = { a: [3, 3, 'OH'], b: [2.5, 0, 'MB'], c: [3, -3, 'OPP'] }, second = true, cam = true, feel = true, on = true, teach = null, third = false } = {}) {
  const f = engine(), c = f.c, W = c.walk; let now = 5000; f.setTime(now); const court = c.state.items[0], put = (l, w) => c.toWorldOf(court, sg * l, sg * w), el = {};
  c.location = { hostname: 'private-test.volleycourt-static.pages.dev', search: '' }; c.$ = () => Object.assign(el, { hidden: false, style: {}, dataset: {} }); c.TRIAL = !!teach; c.TEACH = teach; c.LOBBY_MODE = false; c.roomSpectator = () => false; c.vbCourt = () => { const [lx, lz] = c.toLocalOf(court, W.x, W.z); return { c: court, lx, lz }; };
  c.okAng = (a) => Math.atan2(Math.sin(a), Math.cos(a)); c.pfCam = () => cam; c.TOUCH = { on: false }; c.vmMe = () => 'me'; c.vmTeamOf = () => 0; c.vmSmallCount = () => 0; c.vmThird = () => third; c.vmSecond = () => second; c.vm6Front = () => true; c.vbQuickBOk = () => six && mb; c.vbTightUp = () => 0; c.vbManualSetIsRecv = () => false; c.gameRandom = () => 0.99; c.PHONE_VIEW = true; c.VBSettings.values.sensitivity = 1;
  for (const n of ['vbManualSetHud', 'setMenuClose', 'vbChgHud', 'toast']) c[n] = () => {}; c.vmW = (a, b) => c.toWorldOf(court, a, b); c.vmPos = (id) => (mates[id] ? { x: sg * mates[id][0], z: sg * mates[id][1] } : null);
  Object.assign(c.VM, { on, six, phase: 'rally', c: court, team: [['me', ...Object.keys(mates)], []], role: six ? { me: 'S', ...Object.fromEntries(Object.entries(mates).map(([k, v]) => [k, v[2]])) } : {}, ai: new Map() });
  [W.x, W.z] = put(x, z); c.camera.position.set(W.x, 1.6, W.z); const [nx, nz] = put(0, z), net = Math.atan2(W.x - nx, W.z - nz); W.yaw = net; c.PF = { on: feel, yaw: net, net }; c.pfMatch = () => true;
  let J = null, n = { b: { v: { y: -1 } }, t: 0.9, dmin: 0.1, dist: 1 }, rel = 0; c.vbManualSetBall = () => n; c.vbManualSetTap = () => J; c.vbManualSetRelease = () => { rel++; }; c.vbSetReach = () => 0.9; c.vbManualSetHand = () => new c.THREE.Vector3(W.x, 1.9, W.z);
  vm.runInContext(source('vbManualSetPhase'), c); vm.runInContext(SRC, c);
  const a = W.setAim = { back: false, chargingAt: now, shot: false, snap: 0 }, step = (dt = 1 / 60) => { f.setTime(now += dt * 1000); c.setHoldStep(dt); }, C = vm.runInContext('SH_C', c), p = { x: 100, y: 100 };
  c.setHoldStep(0);   // 按下那一刻（vbManualSetPrepare 會叫）
  return { c, W, a, C, net, put, step, sec: (s) => { while (now - a.chargingAt < s * 1000 - 1) step(); }, pull: (dx, dy) => c.setHoldPull(p, { clientX: 100 + dx, clientY: 100 + dy }), shot: () => c.setHoldShot(a, (now - a.chargingAt) / 1000), L: (t) => { const [lx, lz] = c.toLocalOf(court, t.x, t.z); return [lx * sg, lz * sg]; }, jump: (q) => { J = q; }, ball: (o) => { n = o; }, rel: () => rel, mates, release: () => { W.setQ = { manual: c.setHoldShot(a, (now - a.chargingAt) / 1000) }; a.shot = true; } };
}
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m} ${a} / ${b}`);
function land(g, s) {   // 真的飛一次，掉到攻擊高度時在哪
  const H = g.c.vbManualSetHand(), F = g.c.setHoldFix(H, s), vy = F.speed * Math.sin(F.angle), vh = F.speed * Math.cos(F.angle), t = (vy + Math.sqrt(vy * vy - 2 * G * (s.to.y - H.y))) / G; return { L: g.L({ x: H.x - Math.sin(F.yaw) * vh * t, z: H.z - Math.cos(F.yaw) * vh * t }), t, speed: F.speed };
}
for (const sg of [1, -1]) {
  { const g = game({ sg }), seen = []; for (const s of [0.1, 0.33, 0.6, 0.9, 2.5]) { g.sec(s); seen.push([g.a.hold.k, !!g.a.qb, g.shot().tap, g.c.setHoldSeg()]); } assert.deepEqual(seen, [[0, false, true, 1], [1, true, true, 2], [2, false, false, 3], [3, false, false, 4], [3, false, false, 4]], '按多久＝A 快、B 快、平快、高球，壓到最後停在高球'); }
  const flat = game({ sg }); flat.sec(0.6); const hi = game({ sg }); hi.sec(0.9); const F = land(flat, flat.shot()), H = land(hi, hi.shot());
  for (const q of [F, H]) { near(q.L[0], 1, 0.02, '不拉＝4 號位'); near(q.L[1], 3.3, 0.02, '不拉＝4 號位'); } assert(H.t > F.t + 0.4, '高球要比平快飛得久');
  for (const [x, z] of sg > 0 ? [[1.8, 0], [1.2, 2.4], [3.5, -2], [5, 1]] : [[1.6, -1]]) for (const s of sg > 0 && x === 1.8 ? [0.6, 0.9] : [0.9]) for (const [dx, dy, want] of [[-50, 0, 'L'], [50, 0, 'R'], [0, 50, 'back'], [-300, 0, 'L'], [300, 10, 'R'], [40, 0, 'R'], [-30, -30, 'front'], [30, 30, 'back']]) {
    const g = game({ sg, x, z }), say = JSON.stringify({ sg, x, z, s, dx, dy }); g.pull(dx, dy); g.sec(s); const t = g.shot(), l = land(g, t); assert(!t.tap && !g.a.qb, '按得久就不是快攻 ' + say); near(l.L[0], g.L(t.to)[0], 0.02, say); near(l.L[1], g.L(t.to)[1], 0.02, say); assert(l.speed < 11.5, '不能飛太快 ' + say);
    if (want === 'L') assert(l.L[1] > z, '往左拉球要往畫面左邊 ' + say); if (want === 'R') assert(l.L[1] < z && t.back, '往右拉＝往右邊、背舉 ' + say); if (want === 'back' && x < 3) assert(l.L[0] > 2.9, '往下拉＝後排 ' + say); if (want === 'front' && x < 3) assert(l.L[0] < 1.1, '往左上＝前排 ' + say); }
  { const stop = new Set(); for (let d = 0; d < 180; d += 9) { const g = game({ sg }); g.pull(-50 * Math.cos(d * Math.PI / 180), -50 * Math.sin(d * Math.PI / 180)); g.sec(0.9); stop.add(g.L(g.shot().to)[1].toFixed(2)); } assert(stop.size >= 11, '哪裡都停得住，不會跳到人身上 ' + stop.size); }
  { const g = game({ sg }); g.pull(8, 10); g.sec(0.33); assert(g.a.qb && g.shot().tap, '手指抖一下不算拉'); g.pull(40, 0); g.step(); assert(!g.a.qb && g.a.qw === 'C', '往右滑＝背後的快攻'); g.pull(0, 0); g.step(); assert(g.a.qb && g.a.qw === 'B', '拉回來又是 B 快'); }
  { const g = game({ sg }); g.pull(300, 0); g.pull(260, 0); g.pull(230, 0); g.sec(0.6); assert(g.L(g.shot().to)[1] > 0, '拉很遠要換邊，不用整段拉回來'); }
  { const g = game({ sg }); g.sec(0.9); const y = g.c.okAng(g.W.yaw - g.net); assert(y > 1.2 && y < 2.1, '身體沿著網子面向左邊 ' + y); g.pull(50, 0); for (let i = 0; i < 40; i++) g.step(); assert(Math.abs(g.c.okAng(g.W.yaw - g.net) - y) < 0.6, '往右＝背舉，身體不轉過去（只微調對準背後那個點）'); assert.equal(g.c.PF.yaw, g.net, '畫面不跟著轉'); }
  { const g = game({ sg }); assert(g.c.setHoldBack()); g.sec(0.9); assert(g.shot().back && g.L(g.shot().to)[1] < -3, '點背舉＝往右'); g.c.setHoldBack(); g.step(); assert(!g.shot().back, '再點一次取消'); }
  { const g = game({ sg }); for (let i = 0; i < 20; i++) g.c.setHoldGyro(-0.03); g.sec(0.6); assert(g.shot().back, '轉手機往右＝往右拉'); }
}
// 12-29 使用者「我只點一下而已還是沒有舉出A B 直接是高球」：點一下、按一下下，不管幾個人、隊友在哪、有沒有跳，球都不能超過 3.6 公尺、1 秒內到，而且落在隊友跑得到的地方
const TEAM = { 6: { six: true, mb: true }, 4: { six: true, mb: false }, 2: { six: false, mb: false } }; let n = 0;
for (const k in TEAM) for (const sg of [1, -1]) for (const [x, z] of [[1.8, 0], [1.2, 2.6], [3.4, -2.5]]) for (const [l, w] of [[2.5, 0], [4, -2], [6, 3], [5, -3.4], [1.5, 0.2]]) for (const s of [0.05, 0.15, 0.33]) for (const [dx, dy, qw] of [[0, 0, s < 0.2 ? 'A' : 'B'], [-16, 0, 'B'], [16, 0, 'C'], [2, -16, s < 0.2 ? 'A' : 'B']]) {
  const g = game({ sg, x, z, ...TEAM[k], mates: k === '6' ? { b: [l, w, 'MB'], a: [3, 3.3, 'OH'], c: [3, -3.3, 'OPP'] } : k === '4' ? { a: [l, w, 'OH'] } : { a: [l, w] } }), say = JSON.stringify({ k, sg, x, z, l, w, s, dx, dy });
  g.pull(dx, dy); g.sec(s); const t = g.shot(); assert(t.tap && t.qw === qw && g.a.qw === qw, '要是快攻 ' + qw + ' ' + say); const H = g.c.vbManualSetHand(), F = g.c.setHoldFix(H, t), top = H.y + (F.speed * Math.sin(F.angle)) ** 2 / 19.6, q = land(g, t); n++;
  assert(top <= 3.31, `不能變高球 ${top.toFixed(2)} ` + say); assert(q.t <= 1, '太慢 ' + say); assert(F.speed < 11.5 && F.spot.id, '要送給隊友 ' + say); const m = g.L({ x: g.c.toWorldOf(g.c.state.items[0], sg * (g.mates[F.spot.id][0] - 0.5), sg * g.mates[F.spot.id][1])[0], z: g.c.toWorldOf(g.c.state.items[0], sg * (g.mates[F.spot.id][0] - 0.5), sg * g.mates[F.spot.id][1])[1] }); assert(Math.hypot(q.L[0] - m[0], q.L[1] - m[1]) < 2.2, '隊友跑不到 ' + say);
}
{ const g = game({}); g.pull(7, 4); g.sec(0.1); assert.equal(g.a.qw, 'A', '點的時候手指抖 8 點以內不算滑'); }
{ const g = game({}); g.sec(0.1); g.release(); const q = g.W.setQ.manual; assert.equal(g.c.setHoldNow(), 'A 快'); assert(!g.c.setHoldSwipe(6, 0)); assert(g.c.setHoldSwipe(20, 0)); g.step(); assert(q.qw === 'C' && q.back && g.c.setHoldNow() === '背快', '放開後再往右滑＝背後'); g.c.setHoldSwipe(-20, 0); g.step(); assert(q.qw === 'B' && q.qb && !q.back && g.c.setHoldNow() === 'B 快' && g.c.setHoldSeg() === 1, '再往左滑＝換過去'); }
{ const g = game({}); g.sec(0.9); g.release(); assert.equal(g.c.setHoldNow(), '高球'); g.c.setHoldSwipe(30, 0); assert(g.L(g.W.setQ.manual.to)[1] < -2 && g.W.setQ.manual.to.k === 3, '高球放開後再滑：換方向，還是高球'); g.W.setQ = g.W.setAim = null; assert(!g.c.setHoldSwipe(30, 0) && g.c.setHoldNow() === '', '球出手就收掉'); }
{ const far = game({ six: false, mates: { a: [6, -3] } }); far.sec(0.6); const nr = game({ six: false, mates: { a: [2, 3] } }); nr.sec(0.6); assert(land(far, far.shot()).t > land(nr, nr.shot()).t + 0.2, '兩個人：隊友遠就飛久一點'); }
{ const g = game({}); g.sec(0.9); g.ball({ b: { v: { y: -1 } }, t: 0.01, dmin: 0.2, dist: 0.2 }); g.step(); assert.equal(g.rel(), 1, '一直按著：球到手上自動舉'); assert(g.shot().still); const h = game({}); h.sec(0.9); h.ball({ b: { v: { y: -1 } }, t: 0.01, dmin: 1.1, dist: 1.1 }); h.step(); assert.equal(h.rel(), 0, '碰不到就不自動舉'); }
for (const o of [{ feel: false }, { second: false }]) { const g = game(o); g.step(); assert(!g.a.hold && !g.pull(50, 0) && !g.c.setHoldBack() && !g.shot(), '照舊 ' + JSON.stringify(o)); }
// 12-29 第一人稱也是同一套：畫面（身體）不自己轉，往畫面的哪邊滑就往哪去；點在畫面後面＝背舉的手勢；「背舉」鍵＝往 2 號位
for (const turn of [0, 0.6, -0.6]) { const mk = () => { const g = game({ cam: false }); g.W.yaw = g.net + turn; return g; }, y0 = (g) => g.net + turn;
  { const g = mk(); g.sec(0.9); near(g.W.yaw, y0(g), 1e-9, '第一人稱：畫面不自己轉'); const l = land(g, g.shot()); near(l.L[0], 1, 0.02, '第一人稱不拉＝4 號位'); near(l.L[1], 3.3, 0.02, '第一人稱不拉＝4 號位'); assert.equal(g.shot().k, 3); }
  { const g = mk(); g.sec(0.1); assert(g.shot().tap && g.shot().qw === 'A', '第一人稱點一下＝快攻'); }
  { const g = mk(); g.pull(-50, 0); g.sec(0.9); assert(land(g, g.shot()).L[1] > 1, '往左滑往左去'); near(g.W.yaw, y0(g), 1e-9, '滑也不轉畫面'); const h = mk(); h.pull(50, 0); h.sec(0.9); assert(land(h, h.shot()).L[1] < -1, '往右滑往右去'); }
  { const g = mk(); g.sec(0.1); assert(g.c.setHoldBack()); g.sec(0.9); assert(land(g, g.shot()).L[1] < -1, '「背舉」鍵往 2 號位'); g.c.setHoldBack(); g.step(); near(land(g, g.shot()).L[1], 3.3, 0.02, '再點一次取消'); } }
{ const g = game({ cam: false }); g.W.yaw = g.net + Math.PI; g.sec(0.9); assert(!g.shot() || Math.abs(land(g, g.shot()).L[1] - 3.3) < 0.02, '背對網子也到得了 4 號位'); }
// 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：正在教、練習場（沒有比賽、沒有隊友）都跟比賽一樣
for (const teach of [{ on: true }, { on: false }]) { const g = game({ teach }); g.sec(0.1); assert(g.shot()?.hold && g.shot().tap, '體驗場教的時候、教完都一樣'); }
{ const prac = (o = {}) => { const g = game({ on: false, mates: {}, second: false, six: false, mb: false }); g.c.VM.team = [[], []]; g.c.vmTeamOf = () => -1; Object.assign(vm.runInContext('TUT_COACH', g.c), { id: null, drill: null, chSetSpot: () => null, ...o.coach }); if (o.pep) { const [x, z] = g.put(...o.pep); g.c.vbPep = () => ({ x, z }); } return g; };
  const seen = []; for (const s of [0.1, 0.33, 0.6, 0.9]) { const g = prac(); g.sec(s); const t = g.shot(), l = land(g, t); seen.push([t.k, !!t.tap]); if (t.tap) { const F = g.c.setHoldFix(g.c.vbManualSetHand(), t), top = 1.9 + (F.speed * Math.sin(F.angle)) ** 2 / 19.6; assert(top <= 3.31, '練習點一下也是低快 ' + top); } else { near(l.L[0], 1, 0.02, '練習不拉＝4 號位'); near(l.L[1], 3.3, 0.02, '練習不拉＝4 號位'); } } assert.deepEqual(seen, [[0, true], [1, true], [2, false], [3, false]], '練習跟比賽一樣四種');
  { const g = prac(); g.pull(50, 0); g.sec(0.9); assert(g.shot().back && land(g, g.shot()).L[1] < -3, '練習往右滑＝背舉'); g.c.setHoldFix(g.c.vbManualSetHand(), g.shot()); const d = g.c.setHoldDid(); assert(d.k === 3 && d.dir === 'R' && !d.qw); }
  { const g = prac(); g.pull(-50, 0); g.sec(0.1); g.c.setHoldFix(g.c.vbManualSetHand(), g.shot()); const d = g.c.setHoldDid(); assert(d.qw && d.dir === 'L', '舉球課看得到往左滑'); }
  for (const s of [0.1, 0.33, 0.6, 0.9]) { const g = prac({ pep: [6, -2] }); g.sec(s); const l = land(g, g.shot()); near(l.L[0], 6, 0.02, '對碰不拉＝舉給他'); near(l.L[1], -2, 0.02, '對碰不拉＝舉給他'); assert(!g.shot().back && l.speed < 11.5); }
  { const g = prac({ pep: [6, -2] }); g.pull(-50, 0); g.sec(0.9); near(land(g, g.shot()).L[1], 3.3, 0.6, '對碰有拉＝照拉的'); }
  { const [x, z] = game({}).put(1.3, -2.6), o = { coach: { drill: { mode: 'set' }, chSetSpot: () => ({ name: '籃框', x, z, y: 3 }) } }, a = prac(o); a.pull(50, 0); a.sec(0.9); const l = land(a, a.shot()); near(l.L[0], 1.3, 0.02, '往籃框滑就對準籃框'); near(l.L[1], -2.6, 0.02, '往籃框滑就對準籃框'); const b = prac(o); b.pull(-50, 0); b.sec(0.9); assert(land(b, b.shot()).L[1] > 2, '滑錯邊不會自己進'); }
}
// 12-29 站到邊線外很遠（vbCourt() 是空的）：按著、放開、放開後球還沒到手，每一格都不能出錯，球照樣往自己這邊的 4 號位去；兩邊半場、比賽和練習都要
for (const sg of [1, -1]) for (const on of [true, false]) for (const last of [true, false]) {
  const o = { sg, on, x: 5, z: 9.5, ...(on ? {} : { mates: {}, second: false, six: false, mb: false }) }, g = game(o), far = () => { g.c.vbCourt = () => null; g.c.pfCt = () => (last ? { c: g.c.state.items[0], sg } : null); }, say = JSON.stringify({ sg, on, last });
  if (!on) g.c.VM.c = null; far(); for (const s of [0.1, 0.33, 0.6, 0.9]) { g.sec(s); assert(g.shot()?.hold, '離場太遠也舉得出去 ' + say); } g.pull(-50, 0); g.step(); g.pull(50, 0); g.step(); g.pull(0, 0); g.step();
  if (last) { const l = land(g, g.shot()); near(l.L[0], 1, 0.02, '站太遠還是舉到 4 號位 ' + say); near(l.L[1], 3.3, 0.02, '站太遠還是舉到 4 號位 ' + say); }
  g.release(); for (let i = 0; i < 20; i++) g.step(); g.c.setHoldSwipe(30, 0); g.step(); assert(Number.isFinite(g.W.yaw) && Number.isFinite(g.W.setQ.manual.to.x), '放開後球還沒到手也不出錯 ' + say);
}
{ const ctl = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8'); for (const k of ['setHoldStep(0)', 'setHoldShot(a, secs)', 'setHoldFix(p, shot)', 'manual.hold ? SH_C.wait']) assert(ctl.includes(k), '沒接上 ' + k); }
{ const t = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8'); for (const k of ['setHoldSwipe(', 'setHoldNow()', 'setHoldPull(p, { clientX: p.x + dx']) assert(t.includes(k), '沒接上 ' + k); }
console.log(`點一下 ${n} 種（6／4／2 對、隊友位置、滑的方向）都是 3.3 公尺以下的快球`);
console.log('PASS 舉球試用版：按多久選球、拉哪裡到哪裡、背舉一樣準、放開記住、練習、教學、體驗場都一樣');
