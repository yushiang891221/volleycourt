// 雪地遠山的山形：地面慢慢隆起、水往低處流把山谷切出來（河流越大切越深），太陡的地方會垮 → 山脊、山溝一層一層分岔，跟真的山一樣
// 用法：node tools/map-art/snow_mountains_erode.mjs <輸出.f32>　（28 公里見方、2400×2400，約一分鐘；單執行緒）
import fs from 'node:fs';
const EXT = 14000, out = process.argv[2], T0 = Date.now(); let sd = 20261226; const rnd = () => ((sd = Math.imul(sd ^ (sd >>> 15), 1 | sd), sd ^= sd + Math.imul(sd ^ (sd >>> 7), 61 | sd)) ^ (sd >>> 14)) >>> 0;
const V = Float32Array.from({ length: 65536 }, () => rnd() / 4294967296), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), g = (p, q) => V[((q & 255) << 8) | (p & 255)]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
const fb = (x, y, n) => { let s = 0, a = 1, t = 0; for (let k = 0; k < n; k++) { s += a * vn(x + k * 17.3, y + k * 9.1); t += a; a *= 0.5; x *= 2.03; y *= 2.03; } return s / t; };
function uplift(x, y) {   // 哪裡長高：球場四周平、前面一圈矮坡、中間主峰（有的方向高、有的方向是缺口）、後面還有遠山
  const d = Math.hypot(x, y), c = x / (d || 1), s = y / (d || 1), an = fb(c * 1.9 + 40, s * 1.9 + 23, 2), wob = 700 * (fb(x / 2600 + 3, y / 2600 + 8, 3) - 0.5), e = d + wob;
  const main = sm(2100, 4600, e) * (1 - sm(8200, 10500, e)) * (0.12 + 1.35 * sm(0.28, 0.72, an)), back = sm(9000, 11000, e) * (1 - sm(12600, 13800, d)) * 0.75, fore = sm(1000, 1800, e) * (1 - sm(2400, 3400, e)) * 0.13;
  return Math.max(main, fore, back) * (0.55 + 0.9 * fb(x / 1900 + 11, y / 1900 + 31, 3));
}
let N = 600, h = null;
for (const [n, it, dt] of [[600, 130, 1], [1200, 40, 0.6], [2400, 10, 0.3]]) {
  const M = n * n, dx = 2 * EXT / n, H = new Float32Array(M), U = new Float32Array(M), S = new Float32Array(M);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = (i + 0.5) * dx - EXT, y = (j + 0.5) * dx - EXT; U[k] = uplift(x, y); S[k] = 0.62 + 0.75 * fb(x / 520 + 60, y / 520 + 5, 3);   // 岩石硬不硬：硬的地方站得比較陡
    if (h) { const p = Math.min(N - 1.001, Math.max(0, (i + 0.5) * N / n - 0.5)), q = Math.min(N - 1.001, Math.max(0, (j + 0.5) * N / n - 0.5)), a = p | 0, b = q | 0, f = p - a, g = q - b, o = b * N + a; H[k] = (h[o] * (1 - f) + h[o + 1] * f) * (1 - g) + (h[o + N] * (1 - f) + h[o + N + 1] * f) * g; }
    H[k] += rnd() / 4294967296 * dx * 0.12;
  }
  const R = new Int32Array(M), D = new Float32Array(M), A = new Float32Array(M), cnt = new Int32Array(M + 1), don = new Int32Array(M), st = new Int32Array(M), K = 0.055, UP = 30;
  const nb = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) nb.push([b * n + a, dx * Math.hypot(a, b)]);
  for (let t = 0; t < it; t++) {
    for (let k = 0; k < M; k++) { R[k] = k; D[k] = dx; }
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (U[k] < 0.004) continue; let b = 0; for (const [o, l] of nb) { const s = (H[k] - H[k + o]) / l; if (s > b) { b = s; R[k] = k + o; D[k] = l; } } }
    cnt.fill(0); for (let k = 0; k < M; k++) cnt[R[k] + 1]++; for (let k = 0; k < M; k++) cnt[k + 1] += cnt[k];
    const w = cnt.slice(0, M); for (let k = 0; k < M; k++) don[w[R[k]]++] = k;
    let e = 0; for (let k = 0; k < M; k++) if (R[k] === k) { st[e++] = k; for (let q = e - 1; q < e; q++) { const c = st[q]; for (let z = cnt[c]; z < cnt[c + 1]; z++) if (don[z] !== c) st[e++] = don[z]; } }   // 從低到高的順序
    A.fill(dx * dx); for (let q = M - 1; q >= 0; q--) { const k = st[q]; if (R[k] !== k) A[R[k]] += A[k]; }
    for (let q = 0; q < M; q++) { const k = st[q], r = R[k]; if (U[k] < 0.004) { H[k] = Math.max(0, H[k] * 0.9); continue; } let v = H[k] + UP * dt * U[k]; if (r !== k) { const F = K * dt * Math.pow(A[k], 0.45) / D[k] * 5; v = Math.min((v + F * H[r]) / (1 + F), H[r] + S[k] * 1.0 * D[k]); } H[k] = v; }
  }
  for (let p = 0; p < (n > 2000 ? 1 : 2); p++) { const G = H.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; H[k] = G[k] * 0.4 + 0.1 * (G[k - 1] + G[k + 1] + G[k - n] + G[k + n]) + 0.05 * (G[k - n - 1] + G[k - n + 1] + G[k + n - 1] + G[k + n + 1]); } }   // 積雪把太細的溝填平
  let mx = 0; for (let k = 0; k < M; k++) mx = Math.max(mx, H[k]); console.log(n, '最高', Math.round(mx), ((Date.now() - T0) / 1000).toFixed(1) + ' 秒'); h = H; N = n;
}
fs.writeFileSync(out, Buffer.from(h.buffer));
