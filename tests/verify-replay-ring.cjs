'use strict';
// 12-30 使用者「是不是所有階段都要有落點圈」：重播也要有。有落地的用真正落地那一點；被人碰走的照最後的球路往下算；換人碰就換、落地後留 0.3 秒、設定關掉就不畫
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/09-replay.js'), 'utf8').replace(/\r/g, '');
const fn = (n) => { const i = src.indexOf('\nfunction ' + n + '('); assert(i >= 0, n); return src.slice(i, src.indexOf('\n}', i) + 2); };
const TS = 0.7, G = 9.8 * TS * TS, R = 0.105, G0 = {}, made = [];
class Mesh { constructor() { this.rotation = {}; this.position = { set: (x, y, z) => Object.assign(this.position, { x, y, z }) }; this.visible = true; made.push(this); } }
const c = { Math, Infinity, BALL_R: R, VB: { ts: TS, ringLand: { visible: true }, ringFar: { visible: true }, ringSet: { visible: true } }, VBSettings: { values: { landing: true } }, FLOOR_PO: {}, THREE: { Mesh, RingGeometry: class { }, MeshBasicMaterial: class { } }, RP: { t: 0, g: { add(m) { m.parent = this; } } } };
c.mapRingBase = (m) => m; c.mapRingLook = () => {};   /* 圈底下墊的深色（只有沙灘、雪地、稻田）：verify-ground-cut 真的畫出來看 */
vm.createContext(c); vm.runInContext(fn('rpLegLand') + fn('rpLandRing'), c);
// 一球兩段：發球被接走（還沒落地）→ 接起來飛到落地；一秒 30 格，位置四捨五入到公釐
const at = (o, v, s) => ({ x: o.x + v.x * s, y: o.y + v.y * s - G * s * s / 2, z: o.z + v.z * s }), fall = (o, v) => { const s = (v.y + Math.sqrt(v.y * v.y + 2 * G * (o.y - R))) / G; return { s, ...at(o, v, s) }; };
const A0 = { x: -9, y: 2.8, z: 1 }, V0 = { x: 11, y: 2.4, z: -1 }, L0 = fall(A0, V0), t1 = 1 + L0.s - 0.18, A1 = at(A0, V0, L0.s - 0.18), V1 = { x: -2, y: 4.2, z: 1 }, L1 = fall(A1, V1), tEnd = t1 + L1.s, T = [], q = (n) => +n.toFixed(3);
for (let t = 1.01; t < tEnd + 0.6; t += 1 / 30) { const p = t < t1 ? at(A0, V0, t - 1) : t < tEnd ? at(A1, V1, t - t1) : { x: L1.x, y: R, z: L1.z }; T.push({ t, x: q(p.x), y: q(p.y), z: q(p.z), r: [], held: false, cut: false }); }
T.st = [{ h: 1 }, { h: t1 }]; const A = { tracks: new Map([[1, T]]), bounces: [{ id: 1, t: tEnd, x: L1.x, z: L1.z }] }, show = (t) => { c.RP.t = t; c.rpLandRing(A, new Set([1])); const m = c.RP.landM; return m && m.visible ? m.position : null; };
assert.equal(show(0.9), null, '還沒打出去：沒有圈'); const near = (p, L, d) => p && Math.hypot(p.x - L.x, p.z - L.z) < d;
for (let t = 1.02; t < t1 - 0.01; t += 1 / 60) assert(near(show(t), L0, 0.15), '發球那段：圈在沒人接會掉的地方'); assert(!c.VB.ringLand.visible && !c.VB.ringFar.visible && !c.VB.ringSet.visible, '比賽當下的圈收起來');
for (let t = t1 + 0.001; t < tEnd + 0.29; t += 1 / 60) assert(near(show(t), L1, 1e-6), '接起來那段：馬上換到真正落地的地方，落地後多留一下'); assert.equal(show(tEnd + 0.32), null, '落地 0.3 秒後收掉');
c.VBSettings.values.landing = false; assert.equal(show(1.3), null, '設定關掉：不畫'); assert.equal(made.length, 1, '圈只做一個');
assert.match(src, /rpTrail\(A, id, RP\.ballsM\.get\(id\), cutTo\);\n  rpLandRing\(A, live\);/, '每一格都有更新');
console.log('PASS 重播落點圈：每一下都有，換人碰就換，落地 0.3 秒後收');
