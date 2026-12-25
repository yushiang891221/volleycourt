'use strict';
// 12-26 使用者選「圈移到要站的地方」：平常圈在球落地的地方；接球、舉球輔助開始帶人，圈滑到人要站的位置，人剛好跑進圈裡；自己推方向、放開就滑回落點；地上只有一個圈
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); const L = src.slice(i).split('\n'); for (let n = 1; n < L.length; n++) { const b = L.slice(0, n).join('\n'); try { new vm.Script(b); return b; } catch { } } throw name; };
const line = (s) => { const i = src.indexOf(s); assert(i >= 0, s); return src.slice(i, src.indexOf('\n', i)); };
function world({ phone = false, set = false, hold = true, x = 3, M = 5, landing = true, vx = 0 } = {}) {
  let now = 10000; const ring = { visible: false, position: { x: 0, z: 0, set(a, b, c) { Object.assign(this, { x: a, y: b, z: c }); } }, scale: { setScalar() { } } };
  const ball = { rest: 0, lk: set ? 'bump' : 'spike', oppT: now, m: { position: { x: 7 - vx * 0.9, y: 4, z: 1 } }, v: { x: vx, y: 0, z: 0, length: () => vx } };
  const c = { Math, Number, performance: { now: () => now }, TUT_COACH: {}, VM: { on: false }, LOBBY_MODE: false, window: {}, PHONE_VIEW: phone, balls: [ball], BALL_R: 0.105, RECV_PLAT: { fwd: 0.8 }, NETS: { n: { h: 2.43 } }, state: { net: 'n' },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), VBSettings: { values: { landing } }, camera: { position: { y: 1.62 } }, walk: { on: true, x, z: 0, recv: !set && hold ? { hold: true } : null, setAim: set && hold ? {} : null },
    VB: { ts: 0.8, assist: true, assistM: M, dt: 1 / 60, ringLand: ring, ringPass: {}, ringHot: {}, ringSet: { position: { set() { } }, scale: { setScalar() { } } } },
    vbCourt: () => ({ c: {}, lx: 1, lz: 0 }), toLocalOf: (_, a, b) => [a, b], vbFwd: () => [1, 0], vbRecvHy: () => (phone ? 0.7 : 1.08), vbSetPhone: () => phone, vbTightUp: () => 0, vmSecond: () => false, vbIsSetter: () => true, roomSpectator: () => false,
    THREE: { Vector3: class { constructor(a, b, d) { Object.assign(this, { x: a, y: b, z: d }); } } } };
  vm.createContext(c); vm.runInContext(line('const RCV_RUN') + '\n' + line('const SET_RUN_M'), c);
  for (const n of ['vbTruePos', 'vbPredict', 'vbNetStop', 'vbRcvHold', 'vbRcvRun', 'vbAssist', 'vbManualSetOn', 'vbManualSetHand', 'vbManualSetLanding', 'vbSetRun', 'vbManualSetMove', 'vbRings']) vm.runInContext(fn(n), c);
  const land = c.vbPredict(ball.m.position, ball.v, 0.105);
  return { c, ring, land, ball, step(mag = 0) { const v = c.vbManualSetMove(mag * 2.6, 0) || c.vbAssist(mag, 1 / 60); if (v) { c.walk.x += v[0] / 60; c.walk.z += v[1] / 60; } if (mag) c.walk.x += mag * 2.6 / 60; now += 1000 / 60; ball.oppT = now; c.vbRings(); return Math.hypot(ring.position.x - c.walk.x, ring.position.z - c.walk.z); }, off: () => Math.hypot(ring.position.x - land.x, ring.position.z - land.z) };
}
for (const phone of [true, false]) {
  { const w = world({ phone, hold: false, x: 5, vx: 5 }); for (let i = 0; i < 40; i++) w.step(); assert(w.ring.visible && w.off() < 1e-6, '沒帶你：圈在球落地的地方'); }
  { const w = world({ phone, vx: 5 }); w.step(); let last = { ...w.ring.position }, jump = 0, d = 9; for (let i = 0; i < 240; i++) { d = w.step(); jump = Math.max(jump, Math.hypot(w.ring.position.x - last.x, w.ring.position.z - last.z)); last = { ...w.ring.position }; }
    assert(w.off() > 0.4, '球平的時候落點和要站的地方不一樣：' + w.off()); assert(d < 0.08, '接球：人剛好在圈裡 ' + d); assert(jump < 0.35, '圈是滑過去的，不是跳過去：' + jump);
    w.c.walk.recv = null; for (let i = 0; i < 30; i++) w.step(); assert(w.off() < 1e-6, '放開：圈回到落點'); }
  { const w = world({ phone, vx: 5 }); for (let i = 0; i < 20; i++) w.step(); w.step(0.8); for (let i = 0; i < 30; i++) w.step(); assert(w.off() < 1e-6, '自己推方向：這一球聽你的，圈回到落點'); }
  { const w = world({ phone, set: true, x: phone ? 3 : 5.5, vx: 2 }); let d = 9; for (let i = 0; i < 240; i++) d = w.step(); assert(w.ring.visible && d < 0.08, (phone ? '手機' : '電腦') + '舉球：人剛好在圈裡 ' + d); }
}
{ const w = world({ M: 0, x: 5, vx: 5 }); for (let i = 0; i < 40; i++) w.step(); assert(w.off() < 1e-6, '接球輔助關著：圈一直在落點'); }
{ const w = world({ x: 5, landing: false }); w.step(); assert(!w.ring.visible, '設定關掉落點圈就不畫'); }
{ const w = world({ vx: 5 }); for (let i = 0; i < 20; i++) w.step(); w.c.balls.length = 0; w.step(); assert(!w.ring.visible && !w.c.VB.ringGo, '球沒了圈就收掉'); }
console.log('PASS 落點圈：輔助帶你跑時滑到要站的地方（接球、舉球、手機、電腦）、放開或自己走就回落點、不會跳');
