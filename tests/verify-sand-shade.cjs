'use strict';
// 12-24 沙地、雪地的坑影／斜度／高度先算好存一張圖（03-z-map-scene.js hgFill）：
//   1. 跟以前「每個點往太陽方向找 8 次」算的坑影比  2. 只重算改過的範圍＝整張重算  3. 可以無縫重複鋪的那張，邊界接得起來
const fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/03-z-map-scene.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('切不到 ' + a); return src.slice(i, j); };
const V = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
const code = cut('const HF = {', '/* 12-17 使用者選') + cut('const HG_MAX', 'const hgTex');
let bad = 0; const ok = (n, c, x = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '：' + x : '')); if (!c) bad++; };
for (const kind of ['beach', 'snow']) {
  const MAPX = { kind }, MAP_SUN = V(-0.62, 0.3, -0.62), SNOW_SUN = { x: -26, y: 40, z: -34 };
  const { hgFill, hfEnc, HG_REACH } = new Function('MAPX', 'MAP_SUN', 'SNOW_SUN', code + '; return { hgFill, hfEnc, HG_REACH };')(MAPX, MAP_SUN, SNOW_SUN);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const W = 160, H = 120, res = 0.025, make = (wrap) => { const A = new Float32Array(W * H); for (let n = 0; n < 90; n++) { const cx = r() * W, cy = r() * H, R = 3 + r() * 6, D = 0.015 + r() * 0.05; for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) { let x = Math.round(cx) + i, y = Math.round(cy) + j; if (wrap) { x = (x + W) % W; y = (y + H) % H; } else if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = Math.hypot(i, j) / R; if (q < 1) A[y * W + x] = Math.min(A[y * W + x], -D * (1 - q * q)); else if (q < 1.7) A[y * W + x] += D * 0.28 * Math.sin(Math.PI * (q - 1) / 0.7) ** 2; } } return A; };
  const A = make(false), G = new Uint8Array(W * H * 4); hgFill(A, W, H, res, G, 0, 0, W - 1, H - 1, false);
  // 以前的算法（著色程式那段照抄）：在格子中心，沿太陽方向 8 個距離，內插讀高度
  const sun = kind === 'snow' ? V(-26, 40, -34) : MAP_SUN, h = Math.hypot(sun.x, sun.z), at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, g = (a, b) => A[Math.min(H - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  let diff = 0, n = 0, dark = 0; for (let j = 8; j < H - 8; j++) for (let i = 8; i < W - 8; i++) { let o = 0; for (let k = 1; k <= 8; k++) { const d = k * 0.006 + k * k * 0.0015, t = Math.min(1, Math.max(0, (at(i + sun.x / h * d / res, j + sun.z / h * d / res) - A[j * W + i] - d * sun.y / h) / 0.005)); o = Math.max(o, t * t * (3 - 2 * t)); } diff += Math.abs(o - G[(j * W + i) * 4 + 2] / 255); n++; if (o > 0.5) dark++; }
  ok(kind + ' 坑影跟以前每點找 8 次的一樣', diff / n < 0.03 && (kind === 'snow' || dark / n > 0.02), `平均差 ${(100 * diff / n).toFixed(1)}%，影子占 ${(100 * dark / n).toFixed(0)}%`);
  ok(kind + ' 高度照原本的格式', A.every((v, i) => G[i * 4 + 3] === hfEnc(v)));
  for (let j = 40; j < 60; j++) for (let i = 50; i < 80; i++) A[j * W + i] -= 0.04;   // 踩一個坑，只重算那一塊
  hgFill(A, W, H, res, G, 50 - HG_REACH, 40 - HG_REACH, 79 + HG_REACH, 59 + HG_REACH, false); const F = new Uint8Array(W * H * 4); hgFill(A, W, H, res, F, 0, 0, W - 1, H - 1, false);
  ok(kind + ' 只重算改過的範圍＝整張重算', G.every((v, i) => v === F[i]));
  const B = make(true), T1 = new Uint8Array(W * H * 4), T2 = new Uint8Array(W * H * 4), C = new Float32Array(W * H), dx = 37, dy = 23; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) C[((j + dy) % H) * W + (i + dx) % W] = B[j * W + i];
  hgFill(B, W, H, res, T1, 0, 0, W - 1, H - 1, true, 0.6); hgFill(C, W, H, res, T2, 0, 0, W - 1, H - 1, true, 0.6); let same = true; for (let j = 0; j < H && same; j++) for (let i = 0; i < W; i++) for (let c = 0; c < 4; c++) if (T1[(j * W + i) * 4 + c] !== T2[(((j + dy) % H) * W + (i + dx) % W) * 4 + c]) same = false;
  ok(kind + ' 重複鋪的那張接得起來', same);
}
console.log(bad ? 'FAIL verify-sand-shade' : 'PASS verify-sand-shade'); process.exit(bad ? 1 : 0);
