'use strict';
// 12-29 使用者「為什麼他接球都飛超級高」「他接球也接超高是怎樣」：
//   第三下送過網：貼著網也不超過約 5 公尺（以前 5～14），一定過網、落在對面場內；第一下按住太久（手抬平）約 4 公尺、跟站著＋重球疊在一起不超過 4.3（以前 5.4），落點、品質、評分照舊
//   OLD=舊的 11-volley-control.js 可以看以前的高度
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), R = path.join(__dirname, '..');
const src = fs.readFileSync(process.env.OLD || path.join(R, 'src/gym/game/11-volley-control.js'), 'utf8').replace(/\r/g, ''), OLD = !!process.env.OLD;
const line = (n) => (src.match(new RegExp(`^const ${n} = .*$`, 'm')) || [''])[0], fn = (n) => { const i = src.indexOf(`function ${n}(`); if (i < 0) { assert(OLD, n); return ''; } const e = src.indexOf('\n', i), one = src.slice(i, e); return one.endsWith('}') && !one.endsWith('{') ? one : src.slice(i, src.indexOf('\n}', i) + 2); };
class V { constructor(x, y, z) { Object.assign(this, { x, y, z }); } }
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, S = { third: false, second: false, phone: true, f: [-1, 0], side: 1 }, H = 2.43, BR = 0.105;
const c = { console, THREE: { Vector3: V }, BALL_R: BR, NETS: { n: { h: H } }, state: { net: 'n', building: { H: 200 } }, BALL_OPEN: { on: true }, VB: { ts: 0.7 }, DIVE_PULL: 0.3, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), gameRandom: rnd, rkGauss: () => Math.sqrt(-2 * Math.log(1 - rnd() * 0.999999)) * Math.cos(2 * Math.PI * rnd()),
  VM: { on: true, phase: 'rally', c: {} }, walk: { x: 6, z: 1, yaw: 0, vel: [0, 0], crouch: false }, vmSide: () => S.side, vmTeamOf: () => 0, vmMe: () => 'me', toLocalOf: (q, x, z) => [x, z], toWorldOf: (q, x, z) => [x, z], vmL: (x, z) => [x, z], vmW: (x, z) => [x, z], vbPep: () => null, vmSecond: () => S.second, vmThird: () => S.third, vbExtMine: () => 0, vbSpot: () => ({ lx: 1.2, lz: -3.5, y: 3.1 }), window: {}, vbFwd: () => S.f };
c.vbCourt = () => ({ c: {}, lx: c.walk.x }); c.document = { body: { classList: { contains: () => S.phone } } }; c.globalThis = c;
c.vbPredict = (p, v, y) => { const d = v.y * v.y + 19.6 * (p.y - y); if (d < 0) return null; const t = (v.y + Math.sqrt(d)) / 9.8; return { t: t / 0.7, x: p.x + v.x * t, z: p.z + v.z * t }; };
vm.createContext(c); vm.runInContext('Math.random = gameRandom;' + ['RECV_ARM', 'RECV_PLAT', 'RECV_CROUCH', 'RECV_OFF', 'RECV_TOP', 'RECV_GR', 'SECOND_TOP', 'SECOND_PULL', 'OVER_TOP'].map(line).join('\n') + '\n' + ['vbSecondAcc', 'vbRecvOff', 'vbRecvTop', 'vbReceiveTarget', 'vbRecvGrade', 'vbNetArc', 'vbThirdOverVel', 'vbThirdCross', 'vbThirdSafe', 'vbOverVel', 'vbFacingOverVel'].map(fn).join('\n'), c);
const top = (p, v) => p.y + Math.max(0, v.y) ** 2 / 19.6, mid = (A, k) => A.sort((a, b) => a - b)[Math.floor(A.length * k)], r1 = (x) => x.toFixed(1), out = {};
// ---- 第三下：下手接（V）、上手舉（Q）、推過網、轉錯方向後改送的
const third = (nm, y, make) => { for (const gap of [13, 10, 5, 3.2, 2.2, 1.2, 0.7, 0.4, 0.2]) { const A = [], D = []; let bad = 0; S.third = true; for (let i = 0; i < 1500; i++) { S.side = i % 2 ? 1 : -1; c.walk.x = S.side * (gap + 0.8); c.walk.z = (rnd() - 0.5) * 7; const p = new V(S.side * gap, y + rnd() * 0.3, c.walk.z), v = make(p, rnd()), t = Math.abs(p.x / v.x), over = Math.sign(v.x) === -S.side && p.y + v.y * t - 4.9 * t * t > H + BR; const L = c.vbPredict(p, v, BR); A.push(top(p, v)); D.push(-L.x * S.side); if (!over || -L.x * S.side < 0.2 || -L.x * S.side > 9.1 || Math.abs(L.z) > 4.7) bad++; }
  const o = out[`${nm} 離網${gap}`] = { m: mid(A, 0.5), t: A[A.length - 1], bad }; console.log(`${nm} 離網 ${gap} 公尺：最高點 中間 ${r1(o.m)}、最高 ${r1(o.t)}｜落在對面 ${r1(mid(D, 0.1))}～${r1(D[Math.floor(D.length * 0.9)])} 公尺｜沒過或出界 ${bad}`); } S.third = false; };
third('接（V）', 0.6, (p, r) => c.vbThirdOverVel(p, c.vbCourt(), 0.4 + 0.6 * r));
third('舉（Q）', 1.9, (p, r) => { S.f = [-S.side, 0]; return c.vbThirdSafe(p, c.vbFacingOverVel(p, c.vbCourt(), true, 0.05)); });
third('背對時改送', 0.6, (p) => c.vbThirdSafe(p, new V(S.side * 3, 7, 0)));
// ---- 第一下
S.side = 1; const first = (nm, { arm = 20, vin = 9, dive = false, second = false, phone = true, q = 1, oh = null, x = 6 }) => { const A = [], G = [], D = [], Q = []; S.phone = phone; S.second = second; c.walk.x = x; c.walk.z = 1; for (let i = 0; i < 2500; i++) { const p = new V(x - 0.8, oh ? 2 : dive ? 0.3 : phone ? 0.7 : 1, 1), d = Math.hypot(1.8 - x, -2.2); S.f = [(1.8 - x) / d, -2.2 / d];
  const t = c.vbReceiveTarget({ b: {}, p, fx: S.f[0], fz: S.f[1], q, note: '', dive, vin, onLine: true, run: 0, armDeg: dive || oh ? null : arm, overhead: !!oh, overheadResult: oh }), v = new V((t.tx - p.x) / t.T, (t.ty - p.y) / t.T + 4.9 * t.T, (t.tz - p.z) / t.T), L = c.vbPredict(p, v, BR); if (!L) continue; A.push(top(p, v)); Q.push(t.q); D.push(Math.hypot(L.x - x, L.z - 1)); G.push(c.vbRecvGrade(c.vbCourt(), p, v, vin, { raw: t.raw })); }
  const av = (B) => B.reduce((a, b) => a + b, 0) / B.length, o = out[nm] = { m: mid(A, 0.5), t: mid(A, 0.99), g: av(G), q: av(Q), d: mid(D, 0.5) }; console.log(`${nm}：最高點 中間 ${r1(o.m)}、最高 ${r1(o.t)}｜落在離自己 ${r1(o.d)} 公尺｜品質 ${o.q.toFixed(2)} 評分 ${o.g.toFixed(2)}`); };
first('手機 剛好', {}); first('手機 抬平', { arm: 0 }); first('手機 剛好 90km', { vin: 25, q: 0.8 }); first('手機 抬平 90km', { arm: 0, vin: 25, q: 0.8 });
first('電腦 剛好', { phone: false }); first('電腦 抬平', { phone: false, arm: 0 }); first('電腦 剛好 65km', { phone: false, vin: 18, q: 0.85 }); first('電腦站著 抬平 65km', { phone: false, arm: 0, vin: 18, q: 0.85 }); first('電腦站著 抬平 90km', { phone: false, arm: 0, vin: 25, q: 0.8 });
first('太早 手還斜', { arm: 43 }); first('太早 手還斜 65km', { arm: 43, vin: 18, q: 0.85 }); first('撲救', { dive: true, q: 0.8 }); first('第二下', { second: true }); first('第二下 抬平', { second: true, arm: 0 });
first('上手 剛好', { oh: { kind: 'perfect' } }); first('上手 溜手', { oh: { kind: 'slip', back: 2, rise: 1.5 } });
if (OLD) return;
for (const [k, o] of Object.entries(out)) if (/離網/.test(k)) { assert.equal(o.bad, 0, k + ' 要過網、落在對面場內'); assert(o.t <= 5, k + ' 太高 ' + o.t); }
for (let x = 0.2; x <= 14; x += 0.4) for (const dep of [2.5, 4, 6.5, 8.4]) for (const y of [0.15, 0.4, 0.8, 1.5, 2.3]) { const o = c.vbNetArc(x, y, dep, H + BR + 0.6, 1.55), v = (BR - y) / o.T + 4.9 * o.T, t = o.T * x / (x + o.dep); assert(y + v * v / 19.6 <= 5 && o.dep > 0.79 && o.dep < 8.41 && y + v * t - 4.9 * t * t >= H + BR + 0.24, `離網 ${x.toFixed(1)}、想落 ${dep}、碰球高 ${y}`); }   // 電腦、玩家共用的球路：貼網到底線後面 5 公尺都要過網又不會太高
for (const k of ['手機 抬平', '電腦 抬平']) assert(out[k].m <= 4.15 && out[k].m > out[k.replace('抬平', '剛好')].m + 0.2, k + ' 約 4 公尺、比按得剛好高一點');
for (const [k, o] of Object.entries(out)) if (/抬平|溜手/.test(k) && !/第二/.test(k)) assert(o.t <= 4.35, k + ' ' + o.t);
assert(out['手機 抬平'].d < 2.1 && out['電腦 抬平'].d < 2.1, '抬平落在自己附近'); assert(out['電腦站著 抬平 65km'].d < 6.1 && out['上手 溜手'].d < 3.4, '壓低高度，落地的位置不能跑掉');
assert(out['電腦站著 抬平 65km'].g < out['電腦 剛好 65km'].g, '時機不準評分還是比較低');
assert(/G\.vbNetArc\(/.test(fs.readFileSync(path.join(R, 'engine/ai.js'), 'utf8')), '電腦第三下用同一套球路');
console.log('PASS 接球不會飛超高：第三下貼網 5 公尺以內而且一定過網，第一下 4.3 公尺以內');
