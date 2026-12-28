'use strict';
// 12-29 電腦起步煞車（src/gym/game/11-y-z-pc-run.js）：不開瀏覽器。第一格就動、跑到同一點停好慢不到 0.05 秒、放開滑多遠、開關關著完全不動
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-y-z-pc-run.js'), 'utf8').replaceAll('\r\n', '\n');
const make = (sample = true, coarse = false) => { const T = { t: 1e4, game: true }, walk = { x: 0, z: 0, recv: null }, VB = { rcv: null };
  const E = new Function('walk', 'VB', 'performance', 'matchMedia', 'staGame', `const VBSettings = { sample: ${sample} };\n${src}\nreturn { PCR, PCR_C, pcRun, pcRaw };`)(walk, VB, { now: () => T.t }, () => ({ matches: coarse }), () => T.game);
  const go = (vx, vz, dt = 1 / 60, wall = 1e9) => { T.t += dt * 1000; const v = E.pcRun(vx, vz, dt) || [vx, vz]; walk.x = Math.min(wall, walk.x + v[0] * dt); walk.z += v[1] * dt; return v; }; return { T, walk, VB, E, go }; };
let n = 0; const ok = (m) => { n++; console.log('過：' + m); };
for (const hz of [30, 60, 144]) for (const [nm, sp] of [['走', 2.6], ['衝刺', 4.9]]) {
  const dt = 1 / hz, D = 3; { const w = make(), v = w.go(sp, 0, dt); assert(v[0] >= sp * 0.5, '第一格就有一半速度'); }
  // 一路按到「放開剛好滑到 3 公尺」為止：找最好的放開時機
  let best = 9; for (let k = 1; k < 3 * hz; k++) { const w = make(); let i = 0; for (; i < k; i++) w.go(sp, 0, dt); const x0 = w.walk.x; if (x0 > D + 0.2) break; let j = 0, v; do { v = w.go(0, 0, dt); j++; } while (Math.hypot(...v) > 0.01 && j < 99); if (Math.abs(w.walk.x - D) <= sp * dt * 0.51) best = Math.min(best, (i + j - 1) * dt + (D - w.walk.x) / sp); }
  const late = best - D / sp; assert(late < 0.055 && late > -0.02, `${nm} ${hz} 張：慢 ${late}`);
  const w = make(); for (let i = 0; i < hz; i++) w.go(sp, 0, dt); const x0 = w.walk.x; for (let i = 0; i < hz; i++) w.go(0, 0, dt); const slide = (w.walk.x - x0) * 100;
  const u = make(); for (let i = 0; i < hz; i++) u.go(sp, 0, dt); let f = 0; while (u.go(-sp, 0, dt)[0] > -sp * 0.98) f++;
  assert(slide < (sp > 3 ? 20 : 7)); assert(f * dt < 0.12); ok(`${nm}、每秒 ${hz} 張：跑 3 公尺停好慢 ${Math.round(late * 1000)} 毫秒、放開滑 ${slide.toFixed(1)} 公分、反方向到全速 ${Math.round((f + 1) * dt * 1000)} 毫秒`);
}
for (const sp of [2.6, 4.9]) { const w = make(); for (let i = 0; i < 60; i++) w.go(sp, 0); const x0 = w.walk.x; let t = 0; while (w.walk.x > x0 - 2) { w.go(-sp, 0); t++; } const late = t / 60 - 2 / sp; assert(late < 0.066, `來回慢 ${late}`); ok(`全速跑到一半往回跑 2 公尺：慢 ${Math.round(late * 1000)} 毫秒（${sp} 公尺／秒）`); }
{ const w = make(); for (let i = 0; i < 60; i++) w.go(4.9, 0, 1 / 60, 1); w.go(0, 0, 1 / 60, 1); assert(Math.hypot(...w.E.PCR.v) < 0.1, '頂著牆放開：不會黏著'); const v = w.go(-4.9, 0); assert(v[0] < -2, '從網子邊往回：馬上走'); ok('被網子擋住：放開、往回走都不黏'); }
{ const w = make(); for (let i = 0; i < 30; i++) w.go(4.9, 0); w.walk.recv = {}; const x = w.walk.x; for (let i = 0; i < 30; i++) w.go(0, 0); assert(w.walk.x - x < 0.12); ok('按著接球放開方向鍵：站得更快'); }
{ const w = make(); for (let i = 0; i < 30; i++) w.go(4.9, 0); w.T.t += 700; w.walk.landT = w.T.t; const v = w.go(4.9, 0); assert.deepEqual(v, [4.9, 0]); ok('落地還按著方向：直接全速，不多一段起步'); }
{ const w = make(); for (let i = 0; i < 30; i++) w.go(4.9, 0); w.VB.rcv = { go: true, own: false }; assert.equal(w.E.pcRun(0, 0, 1 / 60), null); ok('接球輔助在幫忙走：不加煞車'); }
for (const [m, a] of [['開關關著', [false, false]], ['手機', [true, true]]]) { const w = make(...a); assert.equal(w.E.pcRun(4.9, 0, 1 / 60), null); assert.deepEqual(w.E.pcRaw(1, 2), [1, 2]); ok(m + '：完全不動'); }
{ const w = make(); w.T.game = false; assert.equal(w.E.pcRun(1, 0, 1 / 60), null); ok('不在打球（逛球館）：照舊'); }
console.log(`全部通過 ${n} 項`);
