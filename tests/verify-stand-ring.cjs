'use strict';
// 12-26 使用者選「圈移到要站的地方」：平常圈在球落地的地方；接球、舉球輔助開始帶人，圈滑到人要站的位置，人剛好跑進圈裡；自己推方向、放開就滑回落點；地上只有一個圈
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); const L = src.slice(i).split('\n'); for (let n = 1; n < L.length; n++) { const b = L.slice(0, n).join('\n'); try { new vm.Script(b); return b; } catch { } } throw name; };
const line = (s) => { const i = src.indexOf(s); assert(i >= 0, s); return src.slice(i, src.indexOf('\n', i)); };
const HELP = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-y-z-run-help.js'), 'utf8');   // 手機自動跑時搖桿怎麼算（12-30）
function world({ phone = false, set = false, hold = true, x = 3, M = 5, landing = true, vx = 0 } = {}) {
  let now = 10000; const ring = { visible: false, position: { x: 0, z: 0, set(a, b, c) { Object.assign(this, { x: a, y: b, z: c }); } }, scale: { setScalar() { } } };
  const ball = { rest: 0, lk: set ? 'bump' : 'spike', oppT: now, m: { position: { x: 7 - vx * 0.9, y: 4, z: 1 } }, v: { x: vx, y: 0, z: 0, length: () => vx } };
  const c = { Math, Number, performance: { now: () => now }, TUT_COACH: {}, vbFeedRecv: () => false, VM: { on: false }, LOBBY_MODE: false, RP: { on: false }, window: {}, PHONE_VIEW: phone, STA: { v: 1 }, staSprint: (w) => w, balls: [ball], BALL_R: 0.105, RECV_PLAT: { fwd: 0.8 }, NETS: { n: { h: 2.43 } }, state: { net: 'n' },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), VBSettings: { values: { landing } }, camera: { position: { y: 1.62 } }, walk: { on: true, x, z: 0, recv: !set && hold ? { hold: true } : null, setAim: set && hold ? {} : null },
    VB: { ts: 0.8, assist: true, assistM: M, dt: 1 / 60, ringLand: ring, ringPass: {}, ringHot: {}, ringSet: { position: { set() { } }, scale: { setScalar() { } } } },
    vbCourt: () => ({ c: {}, lx: 1, lz: 0 }), toLocalOf: (_, a, b) => [a, b], toWorldOf: (_, a, b) => [a, b], vbFwd: () => [1, 0], vbRecvHy: () => (phone ? 0.7 : 1.08), vbSetPhone: () => phone, vbTightUp: () => 0, vmSecond: () => false, vbIsSetter: () => true, roomSpectator: () => false,
    THREE: { Vector3: class { constructor(a, b, d) { Object.assign(this, { x: a, y: b, z: d }); } } } };
  vm.createContext(c); vm.runInContext(line('const RCV_RUN') + '\n' + line('const SET_RUN_M') + '\n' + HELP, c);
  for (const n of ['vbTruePos', 'vbPredict', 'vbNetStop', 'vbRcvHold', 'vbRcvRun', 'vbAssist', 'vbManualSetOn', 'vbManualSetHand', 'vbManualSetLanding', 'vbSetRun', 'vbManualSetMove', 'vbRingKey', 'vbRingStay', 'vbFlying', 'vbDropAt', 'vbFlyRing', 'vbSetRing', 'vbRings']) vm.runInContext(fn(n), c);
  for (const n of ['vbTouchKey', 'vbDown']) vm.runInContext(line('const ' + n + ' = ').replace('const', 'var'), c);
  const land = c.vbPredict(ball.m.position, ball.v, 0.105);
  return { c, ring, land, ball, step(mag = 0) { c.walk.vel = [mag * 2.6, 0]; const v = c.vbManualSetMove(mag * 2.6, 0) || c.vbAssist(Math.abs(mag), 1 / 60); if (v && v.only) mag = 0; if (v) { c.walk.x += v[0] / 60; c.walk.z += v[1] / 60; } if (mag) c.walk.x += mag * 2.6 / 60; now += 1000 / 60; ball.oppT = now; c.vbRings(); return Math.hypot(ring.position.x - c.walk.x, ring.position.z - c.walk.z); }, off: () => Math.hypot(ring.position.x - land.x, ring.position.z - land.z) };
}
for (const phone of [true, false]) {
  { const w = world({ phone, hold: false, x: 5, vx: 5 }); for (let i = 0; i < 40; i++) w.step(); assert(w.ring.visible && w.off() < 1e-6, '沒帶你：圈在球落地的地方'); }
  { const w = world({ phone, vx: 5 }); w.step(); let last = { ...w.ring.position }, jump = 0, d = 9; for (let i = 0; i < 240; i++) { d = w.step(); jump = Math.max(jump, Math.hypot(w.ring.position.x - last.x, w.ring.position.z - last.z)); last = { ...w.ring.position }; }
    assert(w.off() > 0.4, '球平的時候落點和要站的地方不一樣：' + w.off()); assert(d < 0.08, '接球：人剛好在圈裡 ' + d); assert(jump < 0.35, '圈是滑過去的，不是跳過去：' + jump);
    w.c.walk.recv = null; for (let i = 0; i < 30; i++) w.step(); assert(w.off() < 1e-6, '放開：圈回到落點'); }
  { const w = world({ phone, vx: 5 }); for (let i = 0; i < 20; i++) w.step(); if (phone) for (let i = 0; i < 30; i++) w.step(-0.8); else { w.step(0.8); for (let i = 0; i < 30; i++) w.step(); } assert(w.off() < 1e-6, '自己推方向（手機往別處推）：聽你的，圈回到落點'); if (phone) { for (let i = 0; i < 40; i++) w.step(); assert(w.off() > 0.2, '手機放開：再幫你跑，圈又滑過去'); } }
  { const w = world({ phone, set: true, x: phone ? 3 : 5.5, vx: 2 }); let d = 9; for (let i = 0; i < 240; i++) d = w.step(); assert(w.ring.visible && d < 0.08, (phone ? '手機' : '電腦') + '舉球：人剛好在圈裡 ' + d); }
}
{ const w = world({ M: 0, x: 5, vx: 5 }); for (let i = 0; i < 40; i++) w.step(); assert(w.off() < 1e-6, '接球輔助關著：圈一直在落點'); }
{ const w = world({ x: 5, landing: false }); w.step(); assert(!w.ring.visible, '設定關掉落點圈就不畫'); }
{ const w = world({ vx: 5 }); for (let i = 0; i < 20; i++) w.step(); w.c.balls.length = 0; w.step(); assert(!w.ring.visible && !w.c.VB.ringGo, '球沒了圈就收掉'); }
// 12-29 使用者「跟企聯打 球速太快了 沒有出現落點圈」：掉完最後那段圈都留著、落地後再留 0.3 秒；有人碰到、球沒了就馬上收；跳起來、跑遠了才收的不留
{ const fast = (o = {}) => { const w = world({ hold: false, x: 6, vx: 5, ...o }), b = w.ball, p = b.m.position; Object.assign(p, { x: 0, y: 3.4 }); b.v = { x: 16, y: -5, z: 0, length: () => 17 }; w.go = (n, f) => { let k = 0; for (let i = 0; i < n; i++) { if (!b.floorHit) { const h = 0.8 / 60; p.x += b.v.x * h; p.y += b.v.y * h - 4.9 * h * h; b.v.y -= 9.8 * h; if (p.y <= 0.105) { b.floorHit = [p.x, p.z]; w.at = i; } } f?.(i); w.step(); if (w.ring.visible) k++; } return k; }; return w; };
  { const w = fast(); let gone = 0, lag = 0; w.go(80, (i) => { if (!b0(w) && !w.ring.visible && i) gone++; }); assert.equal(gone, 0, '球落地前圈不能先不見'); assert(!w.ring.visible, '最後要收掉'); }
  { const w = fast(); let after = 0; w.go(80, () => { }); const v = fast(); v.go(w.at + 1); after = v.go(40); assert(after >= 15 && after <= 20, '落地後留約 0.3 秒：' + after + ' 格'); assert(Math.hypot(v.ring.position.x - v.ball.floorHit[0], v.ring.position.z - 1) < 0.35, '圈停在球落地的地方'); }
  { const w = fast(); w.go(80); const v = fast(); v.go(w.at - 1); assert(v.ring.visible); v.ball.lk = 'bump'; v.ball.v.y = 6; v.ball.mine = true; const x0 = v.ring.position.x; v.step(); assert(v.ring.visible && Math.abs(v.ring.position.x - x0) > 3, '接到了：圈馬上換到新的落點（12-30 每一下都要有圈）'); assert.equal(v.go(20), 20, '自己接起來的也一直有圈'); }
  { const w = fast(); w.go(80); const v = fast(); v.go(w.at + 2); assert(v.ring.visible); v.ball.lk = 'bump'; const n = v.go(40); assert(n >= 13, '已經落地：連線判得分時紀錄會換人，圈照樣留滿 ' + n); }
  { const w = fast(); w.go(3); assert(w.ring.visible); w.c.walk.air = {}; assert.equal(w.go(3), 3, '跳起來也照樣有圈'); assert(!w.c.VB.target && !w.c.VB.land, '只是多畫：跳在空中時不當成要接的球'); }
  { const w = fast({ landing: false }); assert.equal(w.go(80), 0, '設定關掉：一格都不畫'); }
  { const w = fast(); w.go(80); const v = fast(); v.go(w.at + 3); assert(v.ring.visible); v.c.balls.length = 0; v.step(); assert(!v.ring.visible, '球收走圈也收'); }
}
function b0(w) { return w.ball.floorHit; }
console.log('PASS 落點圈：輔助帶你跑時滑到要站的地方（接球、舉球、手機、電腦）、放開或自己走就回落點、不會跳');
