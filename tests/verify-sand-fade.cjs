'use strict';
// 12-26 沙灘的腳印、坑慢慢變平只算踩過的那一段（03-z-map-scene.js hfFlush）：跟整條都算的結果每一格都一樣，而且真的少算
//   腳印找腳的位置（07-z-fun-mode.js funFootTrack）：腳踝直接用算前腳掌時一起算好的，位置跟單獨算的一樣
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert'), { pathToFileURL } = require('node:url'), R = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(R, 'src/gym/game/03-z-map-scene.js'), 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '切不到 ' + a); return s.slice(i, j); };
const code = cut(src, 'const HF = {', '/* 12-17 使用者選') + cut(src, 'const HG_MAX', 'const hgTex') + cut(src, 'function hfAt', '// 挖一條溝') + cut(src, 'function hfInit', '// 高度圖外面整片沙灘') + cut(src, 'function hfFlush', 'function mapSandMat');
const sun = (() => { const l = Math.hypot(0.62, 0.3, 0.62); return { x: -0.62 / l, y: 0.3 / l, z: -0.62 / l }; })(), W = 480, H = 300;
function world(full) {
  let cells = 0, s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const THREE = { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } } }, renderer = { copyTextureToTexture: (p, t) => { cells += t.image.width * t.image.height; } };
  const g = new Function('MAPX', 'MAP_SUN', 'SNOW_SUN', 'MAP_LITE', 'THREE', 'renderer', 'rnd32', 'mapVN', 'hgTex', code + '; return { HF, hfInit, hfFoot, hfDrag, hfFlush };')({ kind: 'beach' }, sun, sun, false, THREE, renderer, () => r, () => 0.5, () => ({})), F = g.HF;
  Object.assign(F, { W, H, x0: -6, z0: -3.75 }); g.hfInit(); assert(F.d1.every((v) => v === -1), '剛建好＝沒人踩過'); if (full) { F.d0.fill(0); F.d1.fill(W - 1); }
  return { g, F, r, cells: () => { const c = cells; cells = 0; return c; } };
}
(async () => {
  const A = world(false), B = world(true);
  for (let i = 0; i < 9; i++) for (const w of [A, B]) w.g.hfFlush(); assert.equal(A.cells(), 0, '沒人踩過就不算'); assert(B.cells() > 0);
  for (let f = 0; f < 900; f++) for (const w of [A, B]) { if (f % 11 === 0 && f < 600) w.g.hfFoot(-3 + 5 * w.r(), -2 + 3 * w.r(), 6 * w.r(), w.r() < 0.5 ? 1 : -1, 0.03, false); if (f === 200) w.g.hfDrag(-5.9, 1, 1, 0); w.g.hfFlush(); }
  assert.deepEqual(A.F.h, B.F.h, '高度每一格都一樣'); assert.deepEqual(A.F.g8, B.F.g8, '畫面用的那張圖每一格都一樣'); const a = A.cells(), b = B.cells(); assert(a < b * 0.85, `${a} / ${b}`);
  const T = await import(pathToFileURL(path.join(R, 'js/vendor/three-0.160.0/build/three.module.js')).href), fun = cut(fs.readFileSync(path.join(R, 'src/gym/game/07-z-fun-mode.js'), 'utf8'), 'function funFootTrack', '// 魚躍的魚');
  const root = new T.Group(), hip = new T.Bone(), mk = (x) => { const c = new T.Bone(), k = new T.Bone(), o = new T.Bone(); c.position.set(x, -0.5, 0); k.position.set(0, -0.4, 0.05); o.position.set(0, -0.06, -0.14); hip.add(c); c.add(k); k.add(o); return [c, k, o]; }, L = mk(-0.1), Q = mk(0.1); hip.position.y = 1; root.add(hip);
  const run = (old) => { const STEPS = { a: new T.Vector3(), b: new T.Vector3(), track: new Map() }, out = [], f = new Function('STEPS', 'funStepAt', (old ? fun.replace(/B\['ball' \+ s\]\.parent === B\['foot' \+ s\]/, 'false') : fun) + '; return funFootTrack;')(STEPS, () => {}); const av = { real: { B: { foot_l: L[1], ball_l: L[2], foot_r: Q[1], ball_r: Q[2] } } }; for (let i = 0; i < 400; i++) { root.position.set(i * 0.05, 0, i * 0.02); root.rotation.y = i * 0.01; L[0].rotation.x = Math.sin(i / 6); Q[0].rotation.x = -Math.sin(i / 6); hip.position.y = 1 + 0.06 * Math.sin(i / 3); f(av, i * 16, (...x) => out.push(x)); } return out; };
  const n = run(false); assert(n.length > 5, `要有腳印（${n.length}）`); assert.deepEqual(n, run(true), '腳印位置、方向一樣');
  console.log(`PASS 沙灘變平只算踩過的：${(100 * a / b).toFixed(0)}% 的格子，結果每格一樣；腳印 ${n.length} 個位置一樣`);
})().catch((e) => { console.error(e); process.exit(1); });
