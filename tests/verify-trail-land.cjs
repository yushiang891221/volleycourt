'use strict';
// 12-29 使用者「球落地之後就沒有光圈跟軌跡了為什麼」：落地後，從打出去到落地那段軌跡停在原地 1 秒再淡掉，彈起來之後不接著畫；光圈跟著球彈到停
//   同時只留一條停著的；有人再碰到、球收走（下一球發球前）馬上收乾淨；淡出不能跳
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n'), src = rd('11-volley-control.js');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, a); return src.slice(i, j); };
class V { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { return Object.assign(this, { x, y, z }); } copy(o) { return this.set(o.x, o.y, o.z); } clone() { return new V(this.x, this.y, this.z); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; } lerpVectors(a, b, k) { return this.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); } }
const obj = () => ({ userData: {}, position: new V(), scale: { setScalar() {} }, material: { opacity: 1, dispose() {} }, geometry: { dispose() {} }, visible: false });
function world(fps = 60) {
  let now = 1000; const scene = new Set(), built = [];
  const c = vm.createContext({ Math, Infinity, performance: { now: () => now }, THREE: { Vector3: V }, BALL_R: 0.105, BALL_VIS: 1.1, clamp: (n, a, b) => Math.max(a, Math.min(b, n)), ballLift: () => 0, netPocket() {}, vmWireShown: (b, v) => v, HSTOP: { list: [] }, hsBack: () => 1, RP: { on: false }, balls: [], camera: { position: new V(0, 2, 12) }, scene: { remove: (o) => scene.delete(o) }, vbXrayDrop() {}, vbXrayBalls() {},
    vbTrailDress(T) { for (const k of ['glow', 'core', 'halo']) { T[k] = obj(); scene.add(T[k]); } }, vbTrailBuild(T, m, W, A, w, n) { if (m === T.glow) built.push([T.land, n]); } });
  vm.runInContext(cut('const TRAIL = {', 'function vbTrailColor(') + cut('function vbTrailStart(', '// 做出這條光帶要畫的東西') + cut('function vbTrailEnd(', 'function vbTrailBuild(') + '\nthis.TRAIL = TRAIL;', c);
  const w = { c, scene, built, T: () => c.TRAIL.list, ball() { const b = { m: { position: new V(0, 3, 0), parent: 1, userData: {} }, v: new V(12, -6, 0), rest: 0 }; c.balls.push(b); return b; },
    // 真的會彈的球；impact＝跟遊戲一樣，碰地那一刻叫 vbFloorImpact → vbTrailLand
    step(n, f) { for (let i = 0; i < n; i++) { now += 1000 / fps; const dt = 1 / fps; for (const b of c.balls) { const p = b.m.position; if (b.stop) continue; p.x += b.v.x * dt; p.y += b.v.y * dt; b.v.y -= 9.8 * dt; if (p.y < 0.105) { const vy = -b.v.y; p.y = 0.105; b.v.y = vy * 0.5; b.v.x *= 0.7; if (vy > 2.5) c.vbTrailLand(b, { ...p, clone: V.prototype.clone, distanceTo: V.prototype.distanceTo }); else if (vy < 0.4) { b.v.set(0, 0, 0); b.rest = 1; b.stop = true; } } } c.vbTrailStep(dt); f?.(i); } } };
  return w;
}
for (const fps of [20, 60, 144]) {
  const w = world(fps), b = w.ball(); w.c.vbTrailStart(b, 1, 'spike'); let land = 0, n0 = 0, end = null; const F = []; let lastF = 1, lastH = 1;
  w.step(Math.round(fps * 6), (i) => { const T = w.T()[0]; if (!T) { end ??= i / fps; return; } if (T.land && !land) { land = i / fps; n0 = T.pts.length; end = T.pts[n0 - 1].p; w.at = end; end = null; }
    if (land) { const t = i / fps - land; assert.equal(T.pts.length, n0, '彈起來之後不接著畫'); if (t < 0.95) assert.equal(T.fade, 1, '停著的時候不淡'); if (T.fade < 1 && w.fd === undefined) w.fd = t; assert(lastF - T.fade <= 2.3 / fps + 1e-6 && lastH - T.hf <= 2.3 / fps + 1e-6, '淡出不能跳'); lastF = T.fade; lastH = T.hf;
      if (b.v.lengthSq() > 0.25 && t < 4.9) { assert(T.halo.visible && T.hf === 1 && T.halo.position.distanceTo(b.m.position) < 1e-6, '光圈跟著球'); } if (T.fade <= 0) w.gone ??= t; } });
  assert(land > 0.2 && land < 0.6); assert(Math.abs(w.at.y - 0.105) < 1e-6, '停在碰地那一點'); assert(w.fd >= 0.95 && w.fd < 1.12, `${fps} 張：停約 1 秒 ${w.fd}`); assert(w.gone > 1.35 && w.gone < 1.65, `之後約半秒淡完 ${w.gone}`); assert(end, '球停了光圈也要收掉'); assert.equal(w.scene.size, 0, '不殘留');
  assert(w.built.filter(([l]) => l).every(([l, n]) => n === l), '停著的時候圖案不動');
}
{ const w = world(), b = w.ball(); w.c.vbTrailStart(b, 1, 'spike'); w.step(40); assert(w.T()[0].land); w.c.balls.length = 0; w.step(12); assert.equal(w.T().length + w.scene.size, 0, '球收走（準備發下一球）：0.2 秒內清乾淨'); }
{ const w = world(), b = w.ball(); w.c.vbTrailStart(b, 1, 'spike'); w.step(40); const old = w.T()[0]; b.v.set(0, 6, 0); w.c.vbTrailStart(b, 1, 'bump'); assert(!old.live && !old.hold && old.noHalo); w.step(20); assert(!w.T().includes(old), '救起來：停著的那條很快收掉'); assert(w.T()[0].halo.visible); }
{ const w = world(); for (let i = 0; i < 4; i++) { const b = w.ball(); b.m.position.set(0, 3, i); w.c.vbTrailStart(b, 1, 'spike'); w.step(8); } let most = 0; w.step(60, () => { most = Math.max(most, w.T().filter((T) => T.hold).length); }); assert.equal(most, 1, '同時最多停一條'); }
{ const w = world(), b = w.ball(); w.c.vbTrailStart(b, 1, 'spike'); w.step(40); w.c.vbTrailClear(); assert.equal(w.scene.size, 0, '擺發球時整個清掉'); }
assert(/function vbFloorImpact[^\n]*\n\s*if \(typeof vbTrailLand === 'function'\) vbTrailLand\(b, p\);/.test(src), '碰地那一刻要叫 vbTrailLand（自己、連線、裁判判的都走這裡）');
console.log('PASS 落地後：軌跡停 1 秒再淡掉、只留一條、光圈跟著球到停、再碰到或收走就清乾淨（20／60／144 張）');
