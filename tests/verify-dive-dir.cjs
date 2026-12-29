'use strict';
// 12-29 使用者「撲救反應感覺不夠即時 而且我不知道為什麼我常常要往前撲 結果方向加撲救變成往側滾」
//   1. 往前、斜前推一定魚躍（不管身體朝哪）；真的往左右、往後推照舊　2. 接得到的範圍：原本就是魚躍的一模一樣，其他方向不變難
//   3. 撲多遠、多快不變　4. 側倒時身體轉到撲的方向在正側面　5. 按下去下一格就換成撲的動作，碰球、落地、起身的時間不變
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { engine, source, Vector } = require('./tutorial-engine.cjs'), D = Math.PI / 180, ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const e = engine(), { c, walk } = e; c.staUse = () => true; for (const n of ['vbDivePush', 'vbRecvZone']) vm.runInContext(source(n), c);
const NEW = c.vbDive, zone = c.vbRecvZone; let old = false; c.vbRecvZone = (r) => { const d = walk.dive, ax = d && d.ax; if (old && d) d.ax = null; const z = zone(r); if (old && d) d.ax = ax; return z; };   // old＝以前：手永遠往身體朝的方向伸
const catches = (yaw, dir, L, T, hv) => { const t = T * c.VB.ts; c.balls.length = 0; Object.assign(walk, { x: 12, z: 2, yaw, dive: null, recv: null, down: 0, bodyYaw: null });
  const b = { m: new c.THREE.Mesh(), v: new Vector(0, -3, hv), rest: 0 }; b.m.position.set(L[0], 0.3 + 3 * t + 4.9 * t * t, L[1] - hv * t); b.m.userData = { ball: b }; c.balls.push(b); let hit = false; const dr = c.vbDoReceive; c.vbDoReceive = () => { hit = true; walk.recv = null; };
  assert(NEW(dir)); const f = walk.diveFish, s = Math.hypot(walk.dive.vx, walk.dive.vz), by = walk.dive.by, va = Math.atan2(-walk.dive.vx, -walk.dive.vz), dd = walk.diveDir; for (let i = 0; i < 40 && !hit && walk.dive; i++) e.tick(1 / 60); c.vbDoReceive = dr; return { hit, f, s, by, va, dd }; };
let n = 0, A = 0, B = 0; const cell = {};
for (const body of [0, 40, -40, 90, -90, 180]) for (let k = 0; k < 8; k++) for (const dd of [1.2, 2.1, 3.1]) for (const off of [-30, 0, 30]) for (const T of [0.2, 0.3, 0.4]) {
  const p = -k * 45 * D, dir = [-Math.sin(p), -Math.cos(p), Math.cos(p)], la = p + off * D, L = [12 - Math.sin(la) * dd, 2 - Math.cos(la) * dd], y = body * D; old = false; const a = catches(y, dir, L, T, 6); old = true; const o = catches(y, dir, L, T, 6); n++; A += a.hit; B += o.hit;
  const front = k === 0 || k === 1 || k === 7, r = Math.abs(ang(la - y)); if (front) assert(a.f === true, `往前推（第 ${k} 個方向、身體 ${body} 度、球偏 ${off} 度）要魚躍`); else assert.equal(a.f, r <= 0.7 || (dd >= 3 && r <= 2.1), '往左右、往後推照舊');
  assert(Math.abs(a.s - Math.min(7.5, Math.max(3.5, dd / 0.4))) < 1e-6 && Math.abs(ang(a.va - la)) < 1e-6, '撲多快、往哪撲不變');
  if (r <= 0.7) assert.equal(a.hit, o.hit, '原本就往前撲的球：接得到的範圍一模一樣'); if (!a.f) { assert.equal(a.hit, o.hit); assert(Math.abs(ang(a.by + a.dd - a.va)) < 1e-6, '側倒：撲的方向要在身體正側面'); }
  const q = cell[body + ',' + k] || (cell[body + ',' + k] = [0, 0]); q[0] += a.hit; q[1] += o.hit; }
for (const [k, [a, o]] of Object.entries(cell)) assert(a >= o, `身體、方向 ${k} 變難接了 ${o} → ${a}`); assert(A > B * 1.1, `斜著魚躍要更接得到 ${B} → ${A}`);
{ walk.joy = { x: 0, y: 0 }; walk.keys = new Set(['w', 'd']); const at = (y) => { old = false; return catches(y, null, [12 + 1.4, 2 - 1.4], 0.3, 6).f; }; assert.equal(at(0), true, '電腦按 W＋D 往斜前撲：魚躍'); walk.keys = new Set(['d']); assert.equal(at(0), false, '電腦按 D：側倒'); walk.keys = new Set(); assert.equal(at(0), false, '沒推：照舊'); walk.keys = new Set(['w']); assert.equal(catches(0, null, [12, 4], 0.3, 6).f, false, '往前跑、球在正後方：照舊往後側倒'); }
console.log(`PASS 八個方向、身體六種朝向 ${n} 球：往前推都魚躍；接到 ${B} → ${A}，沒有一個方向變難接`);
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'), net = rd('src/gym/game/07-net.js'), ctl = rd('src/gym/game/11-volley-control.js');
{ const [side, fwd] = new Function(net.match(/^const diveT = .*$/m)[0] + '\nreturn [diveT, diveTF];')();
  for (const [f, mx, same] of [[side, 0.0401, [0.2, 0.45, 1.2]], [fwd, 0.1101, [0.45, 0.6, 1.2]]]) { for (let t = 0; t < 1.3; t += 0.005) assert(f(t + 0.005) > f(t) && f(t) >= t - 1e-9 && f(t) <= t + mx, '動作時間只能往前、不能慢半拍'); for (const t of same) assert(Math.abs(f(t) - t) < 1e-9, '落地、起身的時間不變'); }
  assert(fwd(0.1) >= 0.2, '12-29「還要再更即時」：魚躍 0.1 秒內要做完起手、開始離地（以前 0.2 秒）'); }
{ const mo = rd('js/avatar-mocap.js'), fix = mo.match(/\{ const k = j\.seq && j\.seq\.fwd[^\n]*?q\[1\] = Math\.min\(q\[1\], 0\.28\); \} \}/)[0], j = JSON.parse(rd('assets/anim/act.json')); new Function('j', fix)(j);
  const d = j.seq.fwd.d; assert(d.find((q) => q[0] === 0.2)[1] >= 0.15, '起手時人要在遊戲位置前面，不能落後'); for (let i = 1; i < d.length; i++) assert(d[i][0] > d[i - 1][0], '時間要照順序'); assert(Math.max(...d.map((q) => q[1])) <= 0.281, '最遠不變');
  assert(!/run\(tf/.test(mo), '遊戲位置要照真的時間算，不是照播快的動作時間'); }
assert(/if \(walk\.dive \|\| walk\.down > 0\) \{ const dp = avDivePose/.test(ctl) && /av\.fall = walk\.dive \|\| walk\.down > 0 \?/.test(ctl), '姿勢和倒地要同一格換，而且按下去下一格就換'); assert(/av\._fw = F\.fish === 'slip' \? null :/.test(net) && /av\._ft = av\._fw \? av\._fw\(av\._fr\) : av\._fr/.test(net), '踩到香蕉照舊');
{ const w = { dive: { t: 0.1, by: 1.2 }, down: 0, bodyYaw: 0, yaw: 0 }, m = rd('src/gym/game/05-walk.js').match(/  if \(walk\.dive \|\| walk\.down > 0\) \{ if \(walk\.bodyYaw == null\)[^\n]*/)[0], f = new Function('walk', 'dt', 'clamp', m); let big = 0; for (let i = 0; i < 9; i++) { const a = w.bodyYaw; f(w, 1 / 60, c.clamp); big = Math.max(big, w.bodyYaw - a); } assert(Math.abs(w.bodyYaw - 1.2) < 1e-6 && big < 0.2, '身體 0.15 秒內轉過去、不是一格跳過去'); }
console.log('PASS 按下去下一格就開始、碰球落地起身時間不變；側倒時身體慢慢轉過去');
