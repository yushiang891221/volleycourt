'use strict';
// 12-26 使用者（144 張的螢幕）：「人做動作前都會抖 舉球 扣球 接球 都會不自然瘋狂抖動」
//   接、舉、扣、攔都先猜「球再幾秒、在哪裡碰到」，手照猜的點擺。以前猜的點每格跳 4～30 公分，人就跟著抖，60 張的檢查又看不出來
//   → 直接抽 07-net.js、11-z-fp-body.js 猜點的程式，用每秒 60／144／240 張、每格時間有一兩毫秒誤差來跑：猜的點每格最多只能動一點點，也不能來回跳
// 用法：node tests/verify-aim-smooth.cjs   （SRC=資料夾 可以查別的版本）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = process.env.SRC || path.join(__dirname, '../src/gym/game'), net = fs.readFileSync(path.join(dir, '07-net.js'), 'utf8'), fpb = fs.readFileSync(path.join(dir, '11-z-fp-body.js'), 'utf8');
const pick = (src) => (n) => { const i = src.indexOf(`function ${n}(`); if (i < 0) return ''; const line = src.slice(i, src.indexOf('\n', i)); return line.trimEnd().match(/\}(\s*\/\/.*)?$/) ? line : src.slice(i, src.indexOf('\n}', i) + 2); };
const line = (src, re) => (src.match(re) || [''])[0];
class V3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(o) { return this.set(o.x, o.y, o.z); } clone() { return new V3(this.x, this.y, this.z); }
  length() { return Math.hypot(this.x, this.y, this.z); } lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; } multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); } normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
  add(o) { return this.addScaledVector(o, 1); } sub(o) { return this.addScaledVector(o, -1); } addScaledVector(o, k) { return this.set(this.x + o.x * k, this.y + o.y * k, this.z + o.z * k); } lerp(o, k) { return this.set(this.x + (o.x - this.x) * k, this.y + (o.y - this.y) * k, this.z + (o.z - this.z) * k); } setFromMatrixPosition(m) { return this.copy(m); }
}
const N = pick(net), F = pick(fpb);
const code = `const RCV_LEAD = 0.45, RCV_P = new THREE.Vector3(), RB_P = new THREE.Vector3(), FPB_RP = new THREE.Vector3(), FPB_RV = new THREE.Vector3(), FPB_RA = new THREE.Vector3(), FPB_RF = new THREE.Vector3(); const rcvClock = () => performance.now();
${line(net, /^const AIM_WIN.*$/m)}
${line(net, /^const aimSame.*$/m)}
${line(net, /^const aimNear.*$/m)}
${line(net, /^const blkState.*$/m)}
${['aimClock', 'aimVel', 'aimScan', 'aimSoft', 'rcvFix', 'rcvRpHit', 'rcvStay', 'sndStay', 'realRecvAim', 'realSetAim', 'realHitAim', 'realBlkAim'].map(N).join('\n')}
${['fpbFine', 'fpbRecvAt', 'fpbSetAt'].map(F).join('\n')}
return { vel: typeof aimVel === 'function' ? aimVel : () => {}, recv: realRecvAim, set: realSetAim, hit: realHitAim, blk: realBlkAim, fset: fpbSetAt };`;
const G = 9.8, KEY = { recv: '_rcv', set: '_snd', hit: '_spk', blk: '_blk' };
// at＝碰球點、vel＝碰球那一刻的球速：往回推 0.6 秒開始飛；人站在 0,0 面向 +z（walk.yaw＝π）
function run({ act, who, at, vel, hz, jump = 0, move = 0, seed = 5, ts = 1 }) {
  let sd = seed; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const own = who === 'own', T = 0.6, P0 = new V3(...at), V0 = new V3(...vel), pos = new V3(), v = new V3(), g = new V3(), eye = new V3(0, 1.65 + jump, 0); let now = 1e5, last = 1e5;
  const state = (s) => { const d = (s - T) * ts; pos.set(P0.x + V0.x * d, P0.y + V0.y * d - G * d * d / 2, P0.z + V0.z * d); v.set(V0.x, V0.y - G * d, V0.z); }, ud = {}, mesh = { parent: {}, position: pos, matrixWorld: pos, updateWorldMatrix() {}, userData: ud }, ball = { m: mesh, v, rest: 0, float: false };
  const tk = { recv: 'bump', set: 'set', hit: 'spike', blk: 'block' }[act], av = { arms: [], real: { step: null, bumpW: 1 }, _tk: tk, g: { position: g, rotation: { y: 0 } }, body: { position: new V3(0, jump, 0) } };
  if (act === 'blk') av._blk = { st: 1, up: -1e9, dn: -1e9, at: -1e9, hit: -1e9, push: -1, p: new V3(), t: 9, on: false, lk: null, s0: null, fly: true, y: jump };
  const env = { THREE: { Vector3: V3 }, performance: { now: () => now }, vmWireNow: () => last, SHARE_CLK: null, RP: { on: false, speed: 1 }, TP: own ? { av } : {}, FPBODY: {}, VB: { ts, assist: false }, VB_REACH: { set: 0.75 }, VM: { on: false, ai: new Map(who === 'ai' ? [['a', { av }]] : []) }, frameT: 0, camera: { position: eye }, balls: [ball], LIVE_BALLS: new Set([mesh]), ballShown: () => true, vbOwnSide: () => true, courtAt: () => null,
    walk: { on: true, x: 0, z: 0, recv: {}, setQ: {}, swing: {} }, vbFwd: () => [0, 1], vbRecvZone: () => ({ cx: g.x, cz: g.z + 0.45, R: 0.5, top: 1.45, low: 0.2, hy: 0.85 }), clamp: (a, b, c) => Math.max(b, Math.min(c, a)), get stepT() { return last; } };
  const names = Object.keys(env).filter((k) => k !== 'stepT'), f = new Function('clock', ...names, code.replace(/\bstepT\b/g, 'clock()'))(() => last, ...names.map((k) => env[k]));
  const out = []; let hp = null, ht = 0;
  for (let i = 0; i / hz < T - 0.012; i++) {
    last = 1e5 + i * 1000 / hz; now = last + rnd() * 1.5; state(i / hz); g.x = move * i / hz; env.walk.x = g.x; eye.x = g.x; av.real.step = move ? { v: new V3(move, 0, 0) } : null;
    if (hp) { const d = (now - ht) / 1000; ud.hv = pos.clone().sub(hp).multiplyScalar(1 / d); }   // 跟 touchPass 一樣：這一格的位移除以這一格的時間
    hp = pos.clone(); ht = now; f.vel(ud, pos);
    let p, on, t; if (act === 'fset') { p = f.fset(); on = !!p; t = 1; } else { const A = f[act](av); p = A.p; on = A.on; t = A.t; if (A.hit > 0) break; }
    if (on && t < 0.02) break; if (on) out.push([p.x, p.y, p.z]);
  }
  let max = 0, back = 0; for (let i = Math.max(2, Math.ceil(hz * 0.05)); i < out.length; i++) { const a = out[i - 1].map((q, k) => q - out[i - 2][k]), b = out[i].map((q, k) => q - out[i - 1][k]); max = Math.max(max, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); if (Math.hypot(...a) > 0.003 && Math.hypot(...b) > 0.003 && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0) back++; }
  // 前 0.05 秒不看：剛認到球，手還沒動；球到手上那一刻也不看
  return { n: out.length, max: max * 1000, back };
}
const CASES = [];
for (const who of ['ai', 'other', 'own']) {
  for (const [nm, vel] of [['發球', [1, -4, -11]], ['重扣', [2, -9, -15]], ['高球', [0.5, -8, -2]]]) CASES.push([`接${nm}`, { act: 'recv', who, at: [0.05, 0.9, 0.55], vel }]);
  CASES.push(['跑著接', { act: 'recv', who, at: [1.2, 0.9, 0.5], vel: [-1, -6, -6], move: 2 }]);
  for (const [nm, vel] of [['一傳', [1, -5, -3]], ['高球', [0, -7, -1]]]) CASES.push([`舉${nm}`, { act: 'set', who, at: [0, 1.95, 0.3], vel }]);
  CASES.push(['扣高球', { act: 'hit', who, at: [0.1, 2.9, 0.4], vel: [1.5, -5, 0.5], jump: 0.6 }], ['扣快攻', { act: 'hit', who, at: [0.1, 2.9, 0.4], vel: [4, 1, 0], jump: 0.6 }]);
}
CASES.push(['攔重扣', { act: 'blk', who: 'other', at: [0.1, 2.7, 0.43], vel: [1, -4, -16], jump: 0.6 }], ['第一人稱舉球', { act: 'fset', who: 'own', at: [0, 1.95, 0.3], vel: [1, -5, -3] }]);
let n = 0, worst = {}, bad = [];
for (const [nm, o] of CASES) for (const hz of [60, 144, 240]) for (const ts of [1, 0.8]) for (const seed of [5, 77, 901]) {
  const r = run({ ...o, hz, ts, seed }), what = `${nm}（${{ ai: '電腦', other: '別人', own: '自己' }[o.who]}，${hz} 張）`; n++;
  if (r.n < 3) { bad.push(`${what}：沒有猜到碰球點，這一項等於沒檢查`); continue; }
  const lim = 10 + 600 / hz; if (!worst[nm] || worst[nm][0] < r.max) worst[nm] = [r.max, what, r.back];   // 這一格跟上一格的移動最多差 1～2 公分（舊版 5 公分～4 公尺）
  if (r.max > lim) bad.push(`${what}：猜的碰球點一格跳了 ${r.max.toFixed(0)} 毫米（最多 ${lim.toFixed(0)}）`); if (r.back > 2) bad.push(`${what}：來回跳了 ${r.back} 次`);
}
if (process.env.SHOW) for (const [k, v] of Object.entries(worst)) console.log(k, v[0].toFixed(1) + ' 毫米', v[1], '來回', v[2]);
assert.equal(bad.length, 0, `${bad.length} 項會抖：\n` + [...new Set(bad)].slice(0, 25).join('\n'));
console.log(`PASS 接、舉、扣、攔猜的碰球點都不會跳，60／144／240 張都一樣順（${n} 種情況）`);
