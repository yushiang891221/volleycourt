// 12-27 使用者「為什麼第三球碰到卻沒有把球就回去」→ 更正「第三下只要碰到 只能用v吧 除非有時間用q 不然照你說 我用打的或是籃網隨便一個方向碰都飛回去 怎麼可能」
//   第三下用接（V）、舉（Q）：人站哪裡、面向哪裡，球都要從兩根標誌桿中間過網、落在對面場內附近。扣、吊不保證；撲救、背舉照舊
//   用遊戲真的那幾段程式出手，再用真的球物理和球網飛到落地。MEASURE=1 只列數字不判過不過（比舊版用）
require('./engine-for-tests.cjs').installAi(require('node:vm'));
const vm = require('node:vm'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const H = require('./tutorial-engine.cjs'), { engine, source, constSource } = H;
H.Vector.prototype.toArray = function () { return [this.x, this.y, this.z]; };
const gym = fs.readFileSync(path.join(__dirname, '../gym.html'), 'utf8').replaceAll('\r\n', '\n'), MEASURE = !!process.env.MEASURE, R = 0.105;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd() * 0.999999)) * Math.cos(2 * Math.PI * rnd());
const has = (n) => gym.includes('function ' + n + '(');
const F = engine(), c = F.c, W = F.walk;
for (const n of ['vmThird', 'vmSecond', 'vbThirdOverVel', 'vbThirdCross', 'vbThirdSafe', 'vbOverVel', 'vbFacingOverVel', 'vmFreeBall', 'vbDoOverheadReceive', 'vbOverheadTiming', 'vbOverheadIsAttack', 'vbOverheadClosest', 'vbManualSetPhase', 'vbManualSetOver', 'vbManualSetCancel', 'vbManualSetShot', 'vbManualSetHand', 'vbManualSetNeed', 'vbManualSetSpots', 'vbManualSetAssist', 'vbManualSetAim', 'vbManualSetJumpers', 'vbManualSetSteep', 'vbManualSetName', 'vbManualSetVel', 'vbManualSetIsRecv', 'vbManualSetQuality', 'vbSetTight', 'vbTightUp', 'vbTightCap', 'vbTightLean', 'vbDoManualSet', 'vbMarkSet']) if (has(n)) vm.runInContext(source(n), c);
for (const n of ['OH_ATK_PERFECT', 'RECV_GR']) if (gym.includes('\nconst ' + n + ' = ')) vm.runInContext(constSource(n), c);
const crossed = [], C = { faults: [] };
Object.assign(c, { gameRandom: rnd, rkGauss: gauss, vmTeamOf: () => 0, vmSide: (t) => (t === 0 ? 1 : -1) * C.side, vmMe: () => 'me', vmL: (x, z) => c.toLocalOf(c.VM.c, x, z), vmW: (x, z) => c.toWorldOf(c.VM.c, x, z), vmPos: () => null, vmSimMate: () => false, roomSpectator: () => false, LOBBY_MODE: false, TOUCH: {}, vmPoint() {}, MREC: { local: { p: 0, sets: {} } }, vbOwnSide: () => true, vbNext: () => c.VM.ball, vbChgHud() {}, vm6Front: () => true, vmRoleOf: () => null, vbVibrate() {}, vbRecvOff: undefined, vbRecvGrade: undefined, vbAntenna: () => { C.bad = '打到標誌桿'; }, netFxHit: () => { C.bad = '撞網'; }, vmCrossCheck: (b, ct, from, yc, lz, top, bot) => { C.cross = [yc, lz]; if (yc <= bot - R) C.bad = '從網子下面過'; else if (Math.abs(lz) > 4.5 + R) C.bad = '從標誌桿外面過'; } });
vm.runInContext('Math.random = gameRandom', c);
c.VM.on = true; Object.assign(c.VM, { host: true, phase: 'rally', team: [['me', 'ai'], ['x']], ai: new Map(), c: c.state.items[0], poss: {}, sg: 1 });
c.MREC.spk = { k: 0, h: 0 };
// 出手一次、飛到落地。at＝人在球場的位置、face＝面向（0＝正對對面、90＝側面、180＝背對）、off＝球在人的哪裡（前、右）
function shoot(act, { lx, lz, face, fore = 0.3, right = 0, y, vin = 5, n = 2, side = 1, phone = true }) {
  C.side = side; C.bad = C.cross = null; c.VM.touch = { team: 0, n, last: 'ai' }; c.VM.tc = [0, n, 'ai'];
  const [x, z] = c.toWorldOf(c.VM.c, lx * side, lz * side), [nx, nz] = c.toWorldOf(c.VM.c, lx * side - side, lz * side), yaw = Math.atan2(-(nx - x), -(nz - z)) + face * Math.PI / 180;
  Object.assign(W, { x, z, yaw, pitch: act.pitch ?? 0.4, air: act.air ? { y: 0.62, vy: 0, hs: 2.5, camT: 0.38 * 2, x0: x, z0: z, g: 8.4 } : null, dive: null, down: 0, recvTilt: 0, crouch: false, vel: [0, 0], touchAim: null, setAim: null, setQ: null, hold: null, recv: null, flash: 0, turn: null, backLook: null });
  c.camera.position.set(x, 1.62 + (W.air ? W.air.y : 0), z);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), b = { m: c.newBallMesh(), v: new H.Vector(0, -vin, 0), rest: 0, lk: act.hot ? 'spike' : 'bump' };
  const by = y ?? act.y; b.m.position.set(x + fx * fore - fz * right, by, z + fz * fore + fx * right);
  if (act.air) { const h = c.vbHand(); b.m.position.set(h.x + fx * (fore - 0.3), h.y + (y ?? 0), h.z + fz * (fore - 0.3)); }
  c.balls = [b]; c.VM.ball = b; act.go(b, { fx, fz, fore, right });
  const v0 = b.v.clone(), p0 = b.m.position.clone();
  for (let i = 0; i < 900 && !b.floorHit; i++) c.updateBalls(1 / 60);
  const L = b.floorHit ? c.vmL(...b.floorHit) : [99 * side, 99], X = -L[0] * side, Z = Math.abs(L[1]);
  const why = C.bad || (!b.floorHit ? '沒落地' : X <= 0 ? '沒過網' : X > 9 + 2.6 || Z > 4.5 + 2.6 ? '飛太遠' : '');
  return { ok: !why, why, inside: X > 0 && X <= 9.105 && Z <= 4.605, v0, p0, L };
}
const recv = (dive) => (b, o) => c.vbDoReceive({ b, dx: b.m.position.x - W.x, dz: b.m.position.z - W.z }, dive);
const manual = (back, sec) => (b) => c.vbDoManualSet(b, { ...c.vbManualSetShot(back, sec), err: 0.02 });
const atk = (tip, chg) => (b) => c.vbHitAttack(b, b.m.position.distanceTo(c.vbHand()), tip, chg);
const ACT = {
  下手接: { y: 0.8, go: recv(false) }, 撲救: { y: 0.3, go: recv(true) },
  舉: { y: 1.95, go: manual(false, 0.4) }, 輕輕舉: { y: 1.95, go: manual(false, 0.1) }, 背舉: { y: 1.95, go: manual(true, 0.4) }, 手機一鍵背向舉: { y: 1.95, go: (b) => c.vbDoManualSet(b, { ...c.vbManualSetShot(true, 0.4), err: 0.02, auto: true }) }, 跳舉: { air: true, go: manual(false, 0.4) }, 上手接重球: { y: 1.95, hot: true, go: manual(false, 0.3) },
  舊式舉球: { y: 1.95, go: (b) => c.vbSendSet(b, W.x, W.z, 3, 1.4, 1, '', b.m.position.clone(), 0.9) }, 推球: { y: 1.6, go: () => c.vmFreeBall() },
  扣球平視: { air: true, pitch: 0, go: atk(false, 0.8) }, 扣球往下: { air: true, pitch: -0.6, go: atk(false, 0.8) }, 用力過猛: { air: true, pitch: -0.2, go: atk(false, 1.2) }, 輕扣: { air: true, pitch: -0.1, go: atk(false, 0.1) },
  站著打: { y: 1.95, pitch: -0.05, go: atk(false) }, 跳吊: { air: true, pitch: 0, go: atk(true) }, 站著吊: { y: 1.95, pitch: 0, go: atk(true) },
};
const SPOT = { 網前: [0.7, 1], 三米線: [3, -2], 後場: [6.5, 2], 底線後面: [11.5, 0], 很後面: [14.5, 3], 邊線外: [5, 6.5], 很外面: [6, 9.5] }, FACE = { 正面: 0, 斜的: 50, 側面: 90, 背對: 180 };
const SURE = new Set(['下手接', '舉', '輕輕舉', '跳舉', '上手接重球', '舊式舉球', '手機一鍵背向舉']);   // 保證的；其他只列數字
const table = {}; let total = 0, bad = 0; const spots = {}, faces = {}, whys = {}; const ex = [];
for (const [an, a] of Object.entries(ACT)) for (const [sn, [lx, lz]] of Object.entries(SPOT)) for (const [fn, face] of Object.entries(FACE)) for (const side of [1, -1]) for (const [fore, right] of [[0.3, 0], [-0.25, 0], [0.1, 0.35]]) {
  const r = shoot(a, { lx, lz, face, side, fore, right }), t = table[an] ||= { n: 0, bad: 0, out: 0 }; t.n++; if (SURE.has(an)) total++;
  if (r.ok && !r.inside) t.out++;
  if (!r.ok) t.bad++; if (!r.ok && SURE.has(an)) { bad++; (spots[sn] ||= 0); spots[sn]++; (faces[fn] ||= 0); faces[fn]++; whys[r.why] = (whys[r.why] || 0) + 1; if (ex.length < 12) ex.push([an, sn, fn, side, fore, r.why, r.L.map((q) => +q.toFixed(1)).join(',')].join(' ')); }
}
for (const [k, t] of Object.entries(table)) console.log(`${SURE.has(k) ? '保證' : '不保證'} ${k}：${t.n} 次，沒過 ${t.bad}（${Math.round(t.bad / t.n * 100)}%）${t.out ? '，過網但出界一點 ' + t.out : ''}`);
console.log('合計', total, '沒過', bad, JSON.stringify({ 位置: spots, 面向: faces, 原因: whys }));
if (MEASURE) process.exit(0);
assert.equal(bad, 0, '第三下碰到要過網：\n' + ex.join('\n'));
// 亂數 6000 種：站哪裡、面向、球在哪、多高、來球多快都隨機
const names = [...SURE]; let far = 0; const N = 6000;
for (let i = 0; i < N; i++) {
  const a = names[i % names.length], lx = 0.35 + rnd() * 13.5, lz = (rnd() - 0.5) * 2 * (lx < 1.5 ? 4 : 9), o = { lx, lz, face: rnd() * 360, side: rnd() < 0.5 ? 1 : -1, fore: rnd() * 0.7 - 0.3, right: rnd() * 0.7 - 0.35, vin: rnd() * 18, y: ACT[a].air ? rnd() * 0.6 - 0.4 : Math.max(0.15, ACT[a].y + rnd() * 0.5 - 0.3) };
  const r = shoot(ACT[a], o); assert(r.ok, `${a} ${r.why} ${JSON.stringify(o)} 出手 ${JSON.stringify(r.v0)} 落點 ${r.L}`); if (!r.inside) far++;
}
console.log(`過：隨機 ${N} 次全部過網，落在場內 ${Math.round((1 - far / N) * 100)}%`);
// 過得去的球路原封不動；第一下、第二下、發球、練習、對面的球都不管
const V = H.Vector, P = new V(...(() => { const [x, z] = c.toWorldOf(c.VM.c, 4, 1); return [x, 2.9, z]; })()), to = (lx, lz, T) => { const [x, z] = c.toWorldOf(c.VM.c, lx, lz); return new V((x - P.x) / T, (R - P.y) / T + 4.9 * T, (z - P.z) / T); };
C.side = 1; c.VM.touch = { team: 0, n: 2 }; const good = to(-6, 2, 1.6), net = to(3, 1, 0.8), safe = (v) => c.vbThirdSafe(P, v);
assert.equal(safe(good), good, '過得去的不改'); assert.notEqual(safe(net), net);
for (const T of [{ team: 0, n: 1 }, { team: 0, n: 0 }, { team: 1, n: 2 }, { team: 0, n: 2, serve: true }]) { c.VM.touch = T; assert.equal(safe(net), net, JSON.stringify(T)); }
c.VM.touch = { team: 0, n: 2 }; for (const [k, v] of [['on', false], ['phase', 'dead'], ['ext', { team: 0 }]]) { const old = c.VM[k]; c.VM[k] = v; assert.equal(safe(net), net, k); c.VM[k] = old; }
c.VM.host = false; c.VM.touch = null; c.VM.tc = [0, 2, 'ai']; assert.notEqual(safe(net), net, '連線的加入者看同步來的第幾下'); c.VM.tc = [0, 1, 'ai']; assert.equal(safe(net), net);
// 扣、吊、站著打、背舉、撲救不會走到這道保證（電腦也一樣：engine/ai.js 沒有用到）
c.VM.host = true; { const real = c.vbThirdSafe; let n = 0; c.vbThirdSafe = (p, v) => (n++, v);
  for (const [k, a] of Object.entries(ACT)) { n = 0; shoot(a, { lx: 5, lz: 1, face: 90 }); assert.equal(n, SURE.has(k) ? 1 : 0, k); } c.vbThirdSafe = real; }
assert(!/thirdOver|vbThirdSafe/.test(fs.readFileSync(path.join(__dirname, '../engine/ai.js'), 'utf8')));
console.log('PASS 第三下用接、舉一定過網');
