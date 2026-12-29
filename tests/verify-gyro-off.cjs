'use strict';
// 12-27 玩家回報「陀螺儀關不了」：設定關掉後，按住「扣」畫面還是跟著手機轉。
//   把 17-touch.js 收感應器、按「扣」、「開啟陀螺儀」黃鈕那幾段原封不動拿出來跑：
//   關著＝什麼動作、什麼視角、什麼時候轉手機都不動，扣球改用手指拖；開著＝跟以前一樣
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b, n = 0) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return src.slice(i, j + n); };
const line = (a) => cut(a, '\n', 1);
const code = line('  const gyroLive = ') + line('  const gyroWant = ') + line('  const gyroBlk = ') + cut('  const gyroFree = ', ';\n', 2) + cut('  const gbtnStep = ', '\n  };', 5)
  + cut("  addEventListener('devicemotion', ", '\n  });', 6) + '\nconst ACT = {' + cut('    spike: {\n', '    dive: {') + '};\nreturn { ACT, gbtnStep };';

function phone({ look = true, pf = false, ok = false } = {}) {   // look＝設定；pf＝新版第三人稱；ok＝簡單操作
  const T = { t: 5000 }, E = { T, motion: null, okMoved: 0,
    GYRO: { ok: 0, on: false, t: 0, noHide: false, sy: 0, sp: 0, bx: 0, by: 0, still: 0, tap: -1e9 }, VBSettings: { values: { gyroLook: look, gyroSens: 1, sensitivity: 1 } },
    walk: { on: true, yaw: 1, pitch: 0, lookT: 0 }, VB: { aimDepth: 6 }, srvDrag() {}, TOUCH: { aim: null }, RP: {}, SETM: {}, EMO: {}, GP: { state: 'ok' }, gbtn: { hidden: true, textContent: '' },
    document: { body: { classList: { contains: () => false } }, querySelector: () => null }, screen: { orientation: { angle: 90 } }, window: {}, performance: { now: () => T.t },
    addEventListener: (k, f) => { if (k === 'devicemotion') E.motion = f; }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), uiT: (s) => s, setTimeout() {}, TAP_GAP: 100,
    okCam: () => ok, okAiming: () => ok, okAimAdd: () => { E.okMoved++; }, pfCam: () => pf, pfGyro: (y, p) => { E.walk.yaw += y; E.walk.pitch += p; }, touchAimOf: (dx, dy) => ({ dyaw: dx, pitch: dy }),
    vbAtServeLine: () => true, vbTossStart() {}, vbTossRelease: () => true, vbPrimaryDown() {}, vbJump() {}, vbChgHud() {}, vbAttack() {}, vbChargeRelease() {} };
  const k = Object.keys(E); Object.assign(E, new Function(...k, code)(...k.map((n) => E[n])));
  E.turn = (n = 20) => { const a = [E.walk.yaw, E.walk.pitch, E.okMoved]; for (let i = 0; i < n; i++) { T.t += 1000 / 60; E.motion({ rotationRate: { alpha: 60, beta: 40, gamma: 1 } }); } return Math.abs(E.walk.yaw - a[0]) + Math.abs(E.walk.pitch - a[1]) + (E.okMoved - a[2]); };
  E.turn(2); return E;
}
const DOING = { 平常: {}, 起跳扣球: { jumpPrep: { kind: 'attack' }, chargeArm: 'jump' }, 空中扣球: { air: {} }, 舉球: { setAim: { shot: false } }, 接球: { recv: { hold: true } }, 攔網起跳: { jumpPrep: { kind: 'block' } }, 攔網: { air: { block: true } }, 拿球發球: { hold: {} } };
const press = (E) => { const p = {}; E.ACT.spike.down(p); return p; };

for (const pf of [false, true]) for (const [name, s] of Object.entries(DOING)) for (const hold of [false, true]) {
  const E = phone({ look: false, pf }); Object.assign(E.walk, s); if (hold) press(E);
  assert.equal(E.turn(), 0, `關掉陀螺儀：${pf ? '新版' : '舊版'}${name}${hold ? '按住扣' : ''}，轉手機畫面不能動`);
}
{ const E = phone({ look: false, ok: true }); assert.equal(E.turn(), 0, '關掉：簡單操作的落點圈也不動'); assert(phone({ ok: true }).turn() > 0, '開著照舊'); }

// 關掉以後「扣」要能用手指拖著瞄，不能兩樣都沒有
{ const E = phone({ look: false }), p = press(E); assert.equal(p.gyro, false); assert.equal(E.GYRO.on, false); E.ACT.spike.move(p, 30, 12, { clientX: 30, clientY: 12 }); assert.deepEqual(E.TOUCH.aim, { dyaw: 30, pitch: 12 }, '舊版：拖曳瞄準'); }
{ const E = phone({ look: false, pf: true }), p = press(E); for (const x of [20, 80]) E.ACT.spike.move(p, x, 0, { clientX: x, clientY: 0 }); assert(E.walk.yaw < 1, '新版：拖曳瞄準'); }
{ const E = phone({ look: false }); E.walk.hold = {}; const p = press(E); E.ACT.spike.move(p, 40, 0, {}); assert(Math.abs(E.walk.yaw - 0.8) < 1e-9, '發球：左右拖＝方向'); }

// 比賽中途關掉（連「扣」還按著也算）馬上停，再打開馬上能用
{ const E = phone(), p = press(E); assert(E.turn() > 0.2); E.VBSettings.values.gyroLook = false; assert.equal(E.turn(), 0, '按著扣的時候關掉：馬上停'); E.ACT.spike.move(p, 30, 0, { clientX: 30, clientY: 0 }); assert.equal(E.TOUCH.aim.dyaw, 30, '這一下就能改用拖的'); E.VBSettings.values.gyroLook = true; assert(E.turn() > 0.2, '打開馬上能用'); }

// 開著的人一點都不變：按住「扣」轉 1 度＝畫面 2.2 度；手指滑動不算
{ const E = phone(), p = press(E); assert.equal(p.gyro, true); const y = E.walk.yaw; E.turn(30); assert(Math.abs(E.walk.yaw - y - 60 * 0.5 * 2.2 * Math.PI / 180) < 1e-6, '扣球靈敏度照舊 2.2 倍'); E.ACT.spike.move(p, 90, 90, { clientX: 90, clientY: 90 }); assert.deepEqual(E.TOUCH.aim, { view: true }); }
for (const s of [DOING.攔網, DOING.攔網起跳]) { const E = phone(); Object.assign(E.walk, s); assert.equal(E.turn(), 0, '攔網照舊鎖住'); }
assert(phone().turn() > 0.1, '平常照舊能轉');

// 「開啟陀螺儀」黃鈕：iPhone 沒允許過才出現；關掉後不管哪種狀態都不能跳出來
for (const st of ['ask', 'no', 'ok', 'busy']) { const E = phone({ look: false }); E.GP.state = st; E.T.t += 5000; E.gbtnStep(true); assert.equal(E.gbtn.hidden, true, '關掉後黃鈕不出現：' + st); }
{ const E = phone(); E.GP.state = 'ask'; E.T.t += 5000; E.gbtnStep(true); assert.equal(E.gbtn.hidden, false, '開著又還沒允許：照舊出現'); E.VBSettings.values.gyroLook = false; E.gbtnStep(true); assert.equal(E.gbtn.hidden, true, '一關掉就收起來'); }
console.log('PASS 陀螺儀關得掉：平常、扣、發、舉、接、攔，新版舊版操作轉手機都不動，扣球改用手指拖；比賽中關掉馬上有效；開著的靈敏度照舊');
