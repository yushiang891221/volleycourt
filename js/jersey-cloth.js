// 球衣的布（12-26 使用者：「預設穿的兩件球衣 做得不夠好 不夠寫實」「整個衣服改版」「顏色可以維持但是花樣還有領口那些色塊都可以重做」）
//   1. 皺摺：一張大家共用的圖（程式畫，不用下載），記每個地方布的斜度和深淺。腋下、背中間、腰、下擺，手機上從背後就看得出來
//   2. 縫線、領口、袖口：照「離布邊幾公分」畫，不會跟著貼圖歪掉
//   3. 橘隊、白隊的花樣（使用者 12-26 從三種裡選「1」深色肩膀）：drawKit（球衣）、drawKitShorts（球褲）
import * as THREE from 'three';
import { onShade } from './look-shade.js';
const SMALL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const WM = 1.0, HM = 0.5, SLV = 0.62, TORSO = 0.75;   // 身體那塊一圈幾公尺、多高；袖子多長；身體佔圖的上面幾成

// ---------- 皺摺圖 ----------
// 一條皺摺：三個控制點（公尺）、半寬、高度、sk＝一邊比另一邊陡多少
const lerp = (a, b, t) => a + (b - a) * t, st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function ridge(F, W, H, sx, sy, [x0, y0, x1, y1, x2, y2], w, amp, sk = 0.5, both = false) {
  const N = 9, P = []; for (let i = 0; i <= N; i++) { const t = i / N, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; P.push([a * x0 + b * x1 + c * x2, a * y0 + b * y1 + c * y2]); }
  const m = w * 2.6, X0 = Math.floor((Math.min(...P.map((p) => p[0])) - m) * sx), X1 = Math.ceil((Math.max(...P.map((p) => p[0])) + m) * sx), Y0 = Math.max(0, Math.floor((Math.min(...P.map((p) => p[1])) - m) * sy)), Y1 = Math.min(H - 1, Math.ceil((Math.max(...P.map((p) => p[1])) + m) * sy));
  for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) {
    const px = i / sx + 0.004 * Math.sin(j / sy * 61 + i / sx * 23), py = j / sy + 0.004 * Math.sin(i / sx * 47 + 1); let bd = 1e9, bt = 0, bs = 1;
    for (let k = 0; k < N; k++) { const ax = P[k][0], ay = P[k][1], ex = P[k + 1][0] - ax, ey = P[k + 1][1] - ay, q = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey))), dx = px - ax - ex * q, dy = py - ay - ey * q, d = dx * dx + dy * dy; if (d < bd) { bd = d; bt = (k + q) / N; bs = ex * dy - ey * dx < 0 ? -1 : 1; } }
    const e = both ? st(0, 0.3, bt) * st(0, 0.3, 1 - bt) : st(0, 0.1, bt) * (1 - bt) ** 0.7, ww = w * lerp(0.75, 1.25, bt) * (bs > 0 ? 1 : 1 - sk), d = Math.sqrt(bd) / ww; if (d > 3 || e <= 0) continue;
    F[j * W + ((i % W) + W) % W] += 1.3 * amp * e * (Math.exp(-d * d) - (bs < 0 ? 0.55 * Math.exp(-((d - 1.7) ** 2) * 1.6) : 0));   // 陡的那邊旁邊有一道凹下去的
  }
}
function torso(F, W, H) {
  const sx = W / WM, sy = H / HM, R = rng(77), j = (a) => (R() - 0.5) * 2 * a, fold = (c, s, p, w, a, sk, b) => ridge(F, W, H, sx, sy, p.map((v, i) => (i % 2 ? v + j(0.006) : c + s * v + j(0.006))), w, a, sk, b);
  for (const [c, back] of [[0.25, 1], [0.75, 0]]) for (const s of [-1, 1]) {
    const q = s > 0 ? 1 : 0.86;   // 左右不要一模一樣
    // 腋下往裡、往下拉出去的長皺摺
    fold(c, s, [0.20, 0.165, 0.14, 0.19, 0.075, 0.25 + (s > 0 ? 0.02 : 0)], 0.013, 0.0075 * q);
    fold(c, s, [0.205, 0.20, 0.15, 0.245, 0.075, 0.355], 0.014, 0.0085);
    fold(c, s, [0.21, 0.235, 0.175, 0.30, 0.125, 0.41 + (s > 0 ? 0 : 0.03)], 0.012, 0.007 * q);
    // 腰：兩側擠在一起的短皺摺
    fold(c, s, [0.225, 0.315, 0.18, 0.33, 0.125, 0.318 + j(0.01)], 0.011, 0.0065, 0.55);
    fold(c, s, [0.23, 0.365, 0.17, 0.395, 0.095, 0.372], 0.013, 0.0075 * q, 0.55);
    fold(c, s, [0.225, 0.42, 0.18, 0.435, 0.13, 0.425], 0.010, 0.005, 0.55);
    if (back) fold(c, s, [0.10, 0.14, 0.085, 0.28, 0.105, 0.47], 0.016, 0.004 * q);   // 肩胛骨往下垂的長皺摺（淡）
    else fold(c, s, [0.09, 0.22, 0.075, 0.33, 0.095, 0.48], 0.015, 0.0035 * q);   // 胸口往下（淡）
  }
  // 背中間、肚子：各只留一條淡淡的（12-26 使用者「皺褶會不會太多」→ 減三分之一）
  const one = (p, w, a, b) => ridge(F, W, H, sx, sy, p, w, a, 0.5, b);
  one([0.335, 0.31, 0.285, 0.385, 0.185, 0.415], 0.018, 0.0036, true); one([0.665, 0.33, 0.72, 0.395, 0.81, 0.42], 0.017, 0.0034, true);
  // 下擺：一波一波，越往下越明顯
  for (let y = 0; y < H; y++) { const f = st(0.30, 0.5, y / sy); if (!f) continue; for (let x = 0; x < W; x++) { const a = x / W * Math.PI * 2; F[y * W + x] += f * (0.0028 * Math.sin(a * 9 + 0.8 * Math.sin(a * 2 + 1)) + 0.0018 * Math.sin(a * 17 + 2 + 1.3 * Math.sin(a * 3))); } }
}
function sleeve(F, W, H) {   // 橫的一圈（接縫在腋下）、直的從肩膀到袖口
  const sx = W, sy = H / SLV, R = rng(5), f = (p, w, a, b) => ridge(F, W, H, sx, sy * 1, p.map((v, i) => v + (i % 2 ? (R() - 0.5) * 0.008 : (R() - 0.5) * 0.03)), w, a, 0.5, b);
  for (const s of [0, 1]) { const m = (x) => (s ? 1 - x : x);
    f([m(0.02), 0.075, m(0.12), 0.07, m(0.30), 0.045], 0.014, 0.006); f([m(0.0), 0.105, m(0.14), 0.115, m(0.36), 0.095], 0.015, 0.007); f([m(0.03), 0.14, m(0.13), 0.155, m(0.27), 0.15], 0.012, 0.005);
    f([m(0.42), 0.03, m(0.40), 0.09, m(0.44), 0.17], 0.02, 0.004);
    for (let i = 0; i < 7; i++) { const y = 0.21 + i * 0.056; f([m(0.05 + R() * 0.1), y, m(0.2), y + 0.03 * (R() - 0.3), m(0.34 + R() * 0.12), y + 0.02], 0.013, 0.005 + (Math.abs(y - 0.31) < 0.06 ? 0.003 : 0)); }
  }
}
let TEX = null;
export function foldTex() {
  if (TEX) return TEX; const N = SMALL ? 384 : 512, HT = N * TORSO, HS = N - HT, D = new Uint8Array(N * N * 4), box = (A, W, H, r) => {
    const B = new Float32Array(A.length), n = 2 * r + 1;
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += A[y * W + ((x + W) % W)]; for (let x = 0; x < W; x++) { B[y * W + x] = s / n; s += A[y * W + ((x + r + 1) % W)] - A[y * W + ((x - r + W) % W)]; } }
    for (let x = 0; x < W; x++) { let s = 0; const g = (y) => B[Math.max(0, Math.min(H - 1, y)) * W + x]; for (let y = -r; y <= r; y++) s += g(y); for (let y = 0; y < H; y++) { A[y * W + x] = s / n; s += g(y + r + 1) - g(y - r); } } return A; };
  for (const [fn, H, at, mx, my] of [[torso, HT, 0, N / WM, HT / HM], [sleeve, HS, HT, N / 0.42, HS / SLV]]) {
    const F = new Float32Array(N * H); fn(F, N, H); box(F, N, H, 1); const B = box(box(F.slice(), N, H, Math.round(0.014 * N)), N, H, Math.round(0.014 * N));
    const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
    for (let y = 0; y < H; y++) for (let x = 0; x < N; x++) { const i = y * N + x, o = (i + at * N) * 4, gx = (F[y * N + (x + 1) % N] - F[y * N + (x + N - 1) % N]) * mx / 2, gy = (F[Math.min(H - 1, y + 1) * N + x] - F[Math.max(0, y - 1) * N + x]) * my / 2;
      D[o] = c(128 + gx * 100); D[o + 1] = c(128 + gy * 100); D[o + 2] = c(128 + (F[i] - B[i]) * 21000); D[o + 3] = 255; }
  }
  TEX = new THREE.DataTexture(D, N, N); TEX.wrapS = THREE.RepeatWrapping; TEX.magFilter = THREE.LinearFilter; TEX.minFilter = THREE.LinearMipmapLinearFilter; TEX.generateMipmaps = true; TEX.anisotropy = 4; TEX.needsUpdate = true; return TEX;
}

// ---------- 每件球衣的幾何：每個點離領口、袖口、下擺多遠（公尺） ----------
export function clothAttrs(T, g, shoulder, cz) {
  const p = g.attributes.position, ix = g.index.array, half = p.count >> 1, id = new Map(), at = (i) => { const k = [0, 1, 2].map((c) => Math.round(p.getComponent(i, c) * 1e4)).join(); if (!id.has(k)) id.set(k, i); return id.get(k); }, E = new Map(), k = T.k;
  for (let t = 0; t < ix.length; t += 3) { if (ix[t] >= half || ix[t + 1] >= half || ix[t + 2] >= half) continue; const w = [at(ix[t]), at(ix[t + 1]), at(ix[t + 2])]; for (let c = 0; c < 3; c++) { const a = w[c], b = w[(c + 1) % 3]; if (a !== b) { const q = Math.min(a, b) * 65536 + Math.max(a, b); E.set(q, (E.get(q) || 0) + 1); } } }
  const S = { neck: [], cuff: [], hem: [] }; let top = -1e9, xm = 0; for (let i = 0; i < p.count; i++) { top = Math.max(top, p.getY(i)); xm = Math.max(xm, Math.abs(p.getX(i))); }
  for (const [q, n] of E) { if (n !== 1) continue; const a = Math.floor(q / 65536), b = q % 65536, y = p.getY(a), x = Math.abs(p.getX(a)); (y > top - 0.09 / k ? S.neck : x > Math.abs(shoulder.x) + 0.03 / k ? S.cuff : S.hem).push([a, b]); }
  { // 領口那一圈修順（女生前面兩邊各有一個缺角）：先把圈修平滑，附近 3 公分的布跟著移
    const nb = new Map(), M = new Map(); for (const [a, b] of S.neck) for (const [x, y] of [[a, b], [b, a]]) nb.has(x) ? nb.get(x).push(y) : nb.set(x, [y]);
    for (const a of nb.keys()) M.set(a, [p.getX(a), p.getY(a), p.getZ(a)]); const O = new Map(M);
    for (let it = 0; it < 14; it++) { const Q = new Map(); for (const [a, L] of nb) { const v = M.get(a), m = [0, 1, 2].map((c) => L.reduce((t, b) => t + M.get(b)[c], 0) / L.length), w = L.length === 2 ? 0.5 : 0; Q.set(a, v.map((x, c) => x + (m[c] - x) * w)); } for (const [a, v] of Q) M.set(a, v); }
    const D = [...nb.keys()].map((a) => [O.get(a), M.get(a).map((x, c) => x - O.get(a)[c])]);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let w = 0, dx = 0, dy = 0, dz = 0, m = 1e9; for (const [q, d] of D) { const r2 = ((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) * k * k; m = Math.min(m, r2); const e = 1 / (r2 + 4e-6) ** 1.5; w += e; dx += d[0] * e; dy += d[1] * e; dz += d[2] * e; } const f = 1 - st(0.004, 0.035, Math.sqrt(m)); if (f > 0) p.setXYZ(i, x + dx / w * f, y + dy / w * f, z + dz / w * f); }
    p.needsUpdate = true; }
  const low = Math.min(...S.hem.map(([a]) => p.getY(a))), P = (i) => [p.getX(i), p.getY(i), p.getZ(i)], segs = (L) => L.map(([a, b]) => [...P(a), ...P(b)]), N = segs(S.neck), C = segs(S.cuff), o = new Float32Array(p.count * 3);
  const near = (L, x, y, z) => { let m = 1e9; for (const [ax, ay, az, bx, by, bz] of L) { const ex = bx - ax, ey = by - ay, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / (ex * ex + ey * ey + ez * ez || 1))), dx = x - ax - ex * t, dy = y - ay - ey * t, dz = z - az - ez * t; m = Math.min(m, dx * dx + dy * dy + dz * dz); } return Math.sqrt(m) * k; };
  for (let i = 0; i < p.count; i++) { const [x, y, z] = P(i); o[i * 3] = near(N, x, y, z); o[i * 3 + 1] = near(C, x, y, z); o[i * 3 + 2] = (y - low) * k; }
  g.setAttribute('cl', new THREE.BufferAttribute(o, 3)); T.neckNear ||= (x, y, z) => near(N, x, y, z);
  if (!T.cloth) { // 肩膀、袖子的方向、領口邊、腋下（模型座標，x 都算正的那邊）
    const c = new THREE.Vector3(); let n = 0; for (const [a] of S.cuff) if (p.getX(a) * shoulder.x > 0) { c.add(new THREE.Vector3(Math.abs(p.getX(a)), p.getY(a), p.getZ(a))); n++; } c.divideScalar(Math.max(1, n));
    c.z -= cz; const s = shoulder.clone(); s.x = Math.abs(s.x); s.z -= cz; const nx = Math.max(...S.neck.map(([a]) => p.getX(a))); let ny = -1e9; for (const [a] of S.neck) ny = Math.max(ny, p.getY(a));
    T.cloth = { sh: s, ax: c.sub(s).normalize(), neck: new THREE.Vector2(nx, ny), pit: new THREE.Vector2(s.x + 0.005 / k, s.y - 0.105 / k) };
  }
}
// 版型：短袖放寬放長一點、下擺有起伏；球褲不再貼著腿（只往外，不會刺穿）
export function looseTop(T, g, arm, shoulder, y0) {
  const p = g.attributes.position, k = T.k, sx = Math.abs(shoulder.x); let xm = 0; for (let i = 0; i < p.count; i++) xm = Math.max(xm, Math.abs(p.getX(i))); const L = (xm - sx) * k; if (L > 0.3) return;   // 長袖不動
  const A = new THREE.Vector3(0.62, -0.78, 0.02).normalize(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const s = Math.sign(p.getX(i)) || 1, w = st(0.15, 0.7, arm[i]); if (w > 0) { q.set(Math.abs(p.getX(i)) - sx, p.getY(i) - shoulder.y, p.getZ(i) - shoulder.z); const al = q.dot(A) * k, t = st(0.0, 0.15, al) * w; if (t > 0) { const c = q.clone().addScaledVector(A, -q.dot(A)), r = c.length() || 1; c.divideScalar(r); const out = 0.012 * t * (c.y < -0.3 ? 0.35 : 1) / k; p.setXYZ(i, p.getX(i) + s * (A.x * 0.03 * t / k + c.x * out), p.getY(i) + A.y * 0.03 * t / k + c.y * out, p.getZ(i) + c.z * out); } } }
  p.needsUpdate = true;
}
export function looseHem(T, g, arm, y0, cz) {   // 布拉平之後才做
  const p = g.attributes.position, k = T.k;
  for (let i = 0; i < p.count; i++) { const f = (1 - st(0, 0.17, (p.getY(i) - y0) * k)) * (1 - st(0.02, 0.3, arm[i])); if (f <= 0) continue; const x = p.getX(i), z = p.getZ(i) - cz, a = Math.atan2(x, z), r = Math.hypot(x, z) || 1, d = f * (0.007 + 0.006 * Math.sin(a * 5 + 0.7) + 0.003 * Math.sin(a * 9 + 2)) / k; p.setXYZ(i, x + x / r * d, p.getY(i) - f * f * (0.010 + 0.006 * Math.cos(a * 2 + 2.6) + 0.004 * Math.sin(a * 5 + 0.7)) / k, z + z / r * d + cz); }
  p.needsUpdate = true;
}
// 領口附近的脖子皮膚往裡縮一點，才不會從領子刺出來（女生兩邊鎖骨那裡）
export function neckIn(T, o) {
  const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, k = T.k; if (!T.neckNear) return;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(x) > 0.2 / k) continue; const d = T.neckNear(x, y, z); if (d > 0.06) continue; const s = 0.007 * (1 - st(0.025, 0.06, d)) / k; p.setXYZ(i, x - n.getX(i) * s, y - n.getY(i) * s, z - n.getZ(i) * s); }
  p.needsUpdate = true;
}
export function looseShorts(T, o) {
  const g = o.geometry, p = g.attributes.position, k = T.k; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
  let lx = 0, lz = 0, n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < y0 + 0.04 / k) { lx += Math.abs(p.getX(i)); lz += p.getZ(i); n++; } lx /= n; lz /= n;
  for (let i = 0; i < p.count; i++) { const f = 1 - st(0, 0.21, (p.getY(i) - y0) * k); if (f <= 0) continue; const s = Math.sign(p.getX(i)) || 1, x = Math.abs(p.getX(i)) - lx, z = p.getZ(i) - lz, r = Math.hypot(x, z) || 1, a = Math.atan2(x, z), inn = x < 0 ? Math.max(0.12, 1 + x / r) : 1, d = f * inn * (0.016 + 0.004 * Math.sin(a * 4 + 1)) / k; p.setXYZ(i, p.getX(i) + s * x / r * d, p.getY(i) - f * f * (0.028 + 0.004 * Math.sin(a * 3)) / k, p.getZ(i) + z / r * d); }
  p.needsUpdate = true;
}
// 球褲的皺摺直接畫進貼圖（一種顏色共用一張，遠處併成一件也看得到）：黑的疊深、白的疊亮
let SHADE = null;
function shortsShade() {
  if (SHADE) return SHADE; const W = 512, H = 256, F = new Float32Array(W * H), sx = 512, sy = 256 / 0.34, f = (p, w, a, b) => ridge(F, W, H, sx, sy, p, w, a, 0.5, b);
  for (const s of [-1, 1]) { const q = s > 0 ? 1 : 0.85, X = (c, d) => c + s * d;
    f([X(.75, .215), .05, X(.75, .165), .15, X(.75, .125), .32], .02, .0046); f([X(.75, .235), .14, X(.75, .215), .22, X(.75, .20), .335], .016, .0042 * q); f([X(.75, .09), .125, X(.75, .15), .15, X(.75, .22), .125], .02, .0036);   // 前面：從腰側往下垂的長皺摺，中間留平的
    f([X(.25, .20), .05, X(.25, .13), .10, X(.25, .06), .115], .016, .0045 * q); f([X(.25, .07), .23, X(.25, .13), .235, X(.25, .20), .215], .015, .0045); f([X(.25, .13), .15, X(.25, .14), .24, X(.25, .125), .335], .016, .0055 * q); f([X(.25, .19), .10, X(.25, .165), .2, X(.25, .185), .32], .014, .006 * q); f([X(.25, .05), .24, X(.25, .065), .28, X(.25, .05), .33], .012, .005); }
  for (let y = 0; y < 34; y++) for (let x = 0; x < W; x++) F[y * W + x] += 0.0016 * (1 - y / 34) * Math.sin(x * 0.42 + 1.5 * Math.sin(x * 0.05));   // 褲頭鬆緊帶收出來的細摺
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = g.createImageData(W, H), A = d.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, u = F[Math.max(0, y - 2) * W + x], w = F[Math.min(H - 1, y + 2) * W + x], l = F[y * W + (x + W - 2) % W], r = F[y * W + (x + 2) % W], v = (w - u) * sy / 4 * 0.75 + (r - l) * sx / 4 * 0.35; A[o] = A[o + 1] = A[o + 2] = v > 0 ? 255 : 0; A[o + 3] = v > 0 ? Math.min(38, v * 55) : Math.min(150, -v * 300); }
  g.putImageData(d, 0, 0); return (SHADE = c);
}
// ---------- 材質 ----------
// 沒有顯示卡（用處理器畫圖）的電腦：布料細紋一直關著，遊戲才跑得動（12-26 自動檢查也是這樣跑，加了細紋以後卡鍵檢查從 100 秒變超過 240 秒）。?cloth=1 照樣畫
let SOFT = null;
export function foldSoft(r) {
  if (SOFT != null || !r) return;
  try { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); SOFT = !/[?&]cloth=1/.test(location.search) && /swiftshader|llvmpipe|softpipe|basic render/i.test(String(x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL))); } catch (_) { SOFT = false; }
  if (SOFT) ON.value = 0;
}
const ON = { value: 1 }; onShade((on) => { ON.value = on && !SOFT ? 1 : 0; });   // 皺摺：跟著新受光一起開關（手機太慢降到第 2 階、關燈模式就不讀這張圖）
// 每個人的皺摺不一樣（12-26）：同一張圖左右翻、上下左右挪一點、深淺差一點；seed 照這個人的號碼和長相，不會每次變
export function foldVary(U, seed) { let h = 7; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const f = (n) => ((h >>> n) & 15) / 15; U.uFoldV.value.set(h & 1 ? 1 : -1, (f(3) - 0.5) * 0.03, (f(8) - 0.5) * 0.05, 0.85 + 0.25 * f(13)); }
export function clothUniforms(T) {
  const C = T.cloth; return { uFoldT: { value: foldTex() }, uFold: ON, uFoldV: { value: new THREE.Vector4(1, 0, 0, 1) }, uSh: { value: C.sh }, uAx: { value: C.ax }, uPit: { value: new THREE.Vector4(C.pit.x, C.pit.y, C.neck.x, C.neck.y) }, uCk: { value: T.k },
    uKit: { value: new THREE.Vector4(0, 0, 0, 0) }, uCuffC: { value: new THREE.Color() } };   // uKit：x 0 照舊／1 新花樣、y 1＝連肩袖、z 領口前面 V 多深、w 袖口多寬
}
export const CLOTH_HEAD = `uniform sampler2D uFoldT; uniform float uFold, uCk; uniform vec3 uSh, uAx, uCuffC; uniform vec4 uPit, uKit, uFoldV; varying vec3 vCl;
vec2 gFx, gFy; vec3 gFold; float gRib = 0.0;
vec2 seamD(vec2 p, vec2 a, vec2 b) { vec2 e = normalize(b - a); return vec2(dot(p - a, vec2(e.y, -e.x)), dot(p - a, e)); }
float ln(float d, float w) { float f = fwidth(d) * 0.75; return (1.0 - smoothstep(w - f, w + f, abs(d))) * min(1.0, w / max(f, 1e-5) * 1.2); }
`;
// ---------- 護膝、襪子、袖套（12-26 第二步） ----------
// 同一個著色程式、同一張皺摺圖，照種類畫：0 護膝（前面一塊軟墊、上下鬆緊帶、膝蓋後面擠出來的摺）、1 襪子（直的羅紋、襪口）、2 袖套／護肘／護踝（上下收邊、內側一條車線）、3 不畫（雪靴、膠帶）
//   顏色都照原本的，只多明暗；4～5.3 公尺慢慢淡掉（再遠的人換成併好的模型，本來就沒有這些）；省電時跟皺摺一起關
export const gearUniforms = (k, m) => ({ uGk: { value: k }, uGm: { value: m }, uFold: ON, uFoldT: { value: foldTex() } });
export const GEAR_HEAD = 'uniform float uGk, uGm, uFold; uniform sampler2D uFoldT; varying vec2 vGd; vec2 gDH = vec2(0.0);\nfloat gLn(float d, float w) { float f = fwidth(d) * 0.75; return (1.0 - smoothstep(w - f, w + f, abs(d))) * min(1.0, w / max(f, 1e-5) * 1.2); }\n';
export const GEAR_COLOR = `
  float gFar = uFold > 0.5 && uGk < 2.5 ? 1.0 - smoothstep(4.0, 5.3, vViewPosition.z) : 0.0;
  if (gFar > 0.0) {
    float a = atan(vGd.x, vGd.y), y0 = (vGy - uLo) * uGm, y1 = (uHi - vGy) * uGm, e = min(y0, y1), H = y0 + y1, dk = 0.0, lt = 0.0;
    vec2 da = vec2(dFdx(a), dFdy(a)), dy = vec2(dFdx(y0), dFdy(y0)); da -= floor(da / 6.283185 + 0.5) * 6.283185;
    float ph = uGk > 0.5 && uGk < 1.5 ? a * 40.0 : y0 * 1500.0, amt = 0.0; vec2 dp = uGk > 0.5 && uGk < 1.5 ? da * 40.0 : dy * 1500.0;   /* 織紋：襪子直的、護膝橫的 */
    float fold = 0.0;
    if (uGk < 0.5) { vec2 q2 = vec2(a / 0.98, (y0 / H - 0.5) / 0.35); float q = length(q2), pad = 1.0 - smoothstep(0.95, 1.0, q);
      dk += 0.42 * gLn((q - 1.0) * H * 0.35, 0.0016); lt += 0.10 * pad * (1.0 - q * q); vec2 dq = (q2.x * da / 0.98 + q2.y * dy / (H * 0.35)) / max(q, 0.05); gDH -= pad * 0.012 * smoothstep(0.35, 1.0, q) * dq;
      amt = (1.0 - pad) * 0.6; fold = (1.0 - pad) * smoothstep(0.8, 1.9, abs(a)); dk += 0.35 * gLn(e - 0.013, 0.0010); }
    else if (uGk < 1.5) { amt = 1.0; fold = 0.32 * smoothstep(0.02, 0.05, y1); dk += 0.32 * gLn(y1 - 0.026, 0.0011); lt += 0.05 * (1.0 - smoothstep(0.024, 0.026, y1)); }
    else { fold = 0.6 * smoothstep(0.012, 0.03, e); dk += 0.36 * gLn(e - 0.011, 0.0010) + 0.26 * gLn((3.14159 - abs(a)) * 0.045, 0.0009); }
    amt *= 1.0 - smoothstep(0.8, 2.2, length(dp)); dk += amt * 0.07 * (0.5 - 0.5 * cos(ph)); gDH += amt * 0.00045 * sin(ph) * dp;
    if (fold > 0.0) { vec2 sc = vec2(0.159155, ${((1 - TORSO) / SLV).toFixed(4)}); vec3 f = textureGrad(uFoldT, vec2(a * sc.x + 0.5, ${TORSO} + 0.055 + clamp(y0, 0.0, 0.42) * sc.y), vec2(da.x * sc.x, dy.x * sc.y), vec2(da.y * sc.x, dy.y * sc.y)).xyz;
      vec2 g2 = (f.xy - 0.50196) * 2.55 * fold; gDH += g2.x * da * 0.06 + g2.y * dy; float s = (f.z - 0.50196) * 2.3 * fold; dk += clamp(-s, 0.0, 0.6) * 0.8; lt += clamp(s, 0.0, 0.4) * 0.3; }
    diffuseColor.rgb = diffuseColor.rgb * (1.0 - min(0.75, dk) * gFar) + lt * gFar * (0.10 + 0.25 * diffuseColor.rgb); gDH *= gFar;
  }
`;
export const GEAR_NORMAL = `
  if (gFar > 0.0) { vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), rX = cross(sY, normal), rY = cross(normal, sX); float dt = dot(sX, rX);
    normal = normalize(abs(dt) * normal - sign(dt) * (gDH.x * rX + gDH.y * rY)); }
`;
// 在貼圖顏色算完之後：dUv、gx、gy（身體那塊的貼圖位置）已經有了
export const CLOTH_COLOR = `
  vec3 cP = vec3(abs(vTp.x), vTp.y, vTp.z); vec2 cX = cP.xy, cA = uPit.xy, cN = uPit.zw;
  vec2 cSet = seamD(cX, cA, vec2(uSh.x + 0.012 / uCk, cN.y)) * uCk, cRag = seamD(cX, cA, cN - vec2(0.0, 0.0)) * uCk;
  if (vTt > 0.9 && (cA.y - cP.y) * uCk > 0.06) { cSet.x = -1.0; cRag.x = -1.0; }   /* 腋下以下、不是手臂的布：不是袖子（女生的下擺比肩線寬，以前腰側會多一條弧線） */
  float cS = smoothstep(-0.012, 0.012, cSet.x), cE = uKit.y > 0.5 ? cRag.x : cSet.x;
  { vec3 q = cP - uSh; float al = dot(q, uAx); q -= uAx * al; vec3 e1 = normalize(vec3(0.0, 0.0, 1.0) - uAx * uAx.z), e2 = cross(e1, uAx);
    if (e2.y < 0.0) e2 = -e2;
    vec2 sUv = vec2(atan(dot(q, e1) * sign(vTp.x), dot(q, e2)) / 6.283185 + 0.5, clamp((al * uCk + 0.05) / ${SLV}, 0.004, 0.99)), sx2 = dFdx(sUv), sy2 = dFdy(sUv); sx2.x -= floor(sx2.x + 0.5); sy2.x -= floor(sy2.x + 0.5);
    bool isS = cS > 0.5; vec2 fp = isS ? sUv : vec2(dUv.x, clamp(dUv.y + uFoldV.z, 0.002, 0.994)), fx = isS ? sx2 : gx, fy = isS ? sy2 : gy, sc = vec2(1.0, isS ? ${(1 - TORSO).toFixed(4)} : ${TORSO});
    if (uFoldV.x < 0.0) { fp.x = (isS ? 1.0 : 0.5) - fp.x; fx.x = -fx.x; fy.x = -fy.x; } fp.x += uFoldV.y;
    gFold = vec3(0.0); if (uFold > 0.5) { gFold = textureGrad(uFoldT, isS ? vec2(fp.x, ${TORSO} + 0.002 + fp.y * ${(1 - TORSO - 0.004).toFixed(4)}) : vec2(fp.x, fp.y * ${TORSO}), fx * sc, fy * sc).xyz; gFold.xy = (gFold.xy - 0.50196) * 2.55; gFold.z -= 0.50196; }
    float fade = (0.25 + 0.75 * smoothstep(0.0, 0.025, abs(cSet.x))) * smoothstep(0.004, 0.03, vCl.x) * uFoldV.w; gFold *= fade;
    vec2 mt = isS ? vec2(0.42, ${SLV}) : vec2(${WM.toFixed(2)}, ${HM.toFixed(2)}); gFx = fx * mt; gFy = fy * mt; }
  if (uKit.x > 0.5) {
    float isArm = smoothstep(-0.0012, 0.0012, cE); diffuseColor.rgb = mix(diffuseColor.rgb, uSlv, isArm);   /* 袖子單色，花紋和字不會畫到袖子上 */
    float cuff = 1.0 - smoothstep(uKit.w - 0.001, uKit.w + 0.001, vCl.y); diffuseColor.rgb = mix(diffuseColor.rgb, uCuffC, cuff);
    float cw = 0.021 + (vTp.z > 0.0 ? uKit.z * max(0.0, 1.0 - abs(vTp.x) * uCk / 0.055) : 0.0), neck = 1.0 - smoothstep(cw - 0.0008, cw + 0.0008, vCl.x); diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, neck);
    if (uFold > 0.5) { gRib = neck;   /* 車線、虛線、羅紋：省電的時候不算 */
    float sm = max(ln(cE, 0.0011) * (1.0 - neck), max(ln(vCl.x - cw, 0.0011), ln(vCl.y - uKit.w, 0.0011)));
    diffuseColor.rgb *= 1.0 - 0.5 * sm;
    float dash = step(0.35, fract((abs(vTp.x) + abs(vTp.z)) * uCk / 0.0055)), sh2 = max(ln(vCl.z - 0.019, 0.0009), ln(vCl.z - 0.024, 0.0009)) * (1.0 - isArm) + ln(cE + 0.006, 0.0008) * step(cw + 0.004, vCl.x);
    diffuseColor.rgb *= 1.0 - 0.34 * min(1.0, sh2) * dash;
    diffuseColor.rgb *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.007, abs(cE))) * (1.0 - neck) - 0.18 * (1.0 - smoothstep(0.0, 0.006, abs(vCl.x - cw))); }
  }
  if (uFold > 0.5) { float fs = clamp(gFold.z * 2.3, -0.85, 0.5); diffuseColor.rgb *= fs < 0.0 ? mix(vec3(1.0), vec3(0.46, 0.45, 0.52), -fs) : vec3(1.0) + fs * 0.32; }
`;
// 布的斜度 → 改受光的方向（跟 three 的凹凸貼圖同一個算法，只讀一次圖）
export const CLOTH_NORMAL = `
  if (uFold > 0.5 && gl_FrontFacing) { vec2 dH = vec2(dot(gFold.xy, gFx), dot(gFold.xy, gFy)) * 0.95;
    if (gRib > 0.0) { float rb = atan(vTp.x, vTp.z) * 95.0, rw = fwidth(rb); dH += vec2(dFdx(rb), dFdy(rb)) * cos(rb) * 0.0006 * gRib * (1.0 - smoothstep(0.8, 2.0, rw)); }
    vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), rX = cross(sY, normal), rY = cross(normal, sX); float dt = dot(sX, rX);
    normal = normalize(abs(dt) * normal - sign(dt) * (dH.x * rX + dH.y * rY)); }
`;

// ---------- 號碼：自己畫的粗體方角數字（不用字型，每支手機都一樣） ----------
const DG = { 0: [[.18, 0, .82, 0, 1, .16, 1, .84, .82, 1, .18, 1, 0, .84, 0, .16, 'z']], 1: [[.16, .2, .56, 0, .56, 1.0], [.16, 1, .96, 1]], 2: [[0, .2, 0, .16, .18, 0, .82, 0, 1, .16, 1, .4, 0, 1, 1.09, 1]],
  3: [[0, .18, .18, 0, .82, 0, 1, .15, 1, .37, .84, .49, .4, .49], [.84, .49, 1, .61, 1, .85, .82, 1, .18, 1, 0, .82]], 4: [[.72, 1.07, .72, 0, 0, .72, 1.1, .72]], 5: [[1.02, 0, .06, 0, .06, .45, .8, .45, 1, .6, 1, .84, .82, 1, .18, 1, 0, .84]],
  6: [[1, .17, .82, 0, .18, 0, 0, .16, 0, .84, .18, 1, .82, 1, 1, .84, 1, .6, .82, .45, .02, .45]], 7: [[-.08, 0, 1, 0, 1, .1, .4, 1.07]], 8: [[.18, 0, .82, 0, .96, .14, .96, .36, .82, .48, .18, .48, .04, .36, .04, .14, 'z'], [.18, .48, .82, .48, 1, .62, 1, .85, .82, 1, .18, 1, 0, .85, 0, .62, 'z']],
  9: [[0, .83, .18, 1, .82, 1, 1, .84, 1, .16, .82, 0, .18, 0, 0, .16, 0, .4, .18, .55, .98, .55]] };
export function drawNo(g, no, cx, cy, h, fill, edge) {
  const s = String(no), tk = h * 0.2, w = h * 0.4, gap = h * 0.28, tot = s.length * w + (s.length - 1) * gap, y0 = cy - h / 2 + tk / 2, hh = h - tk;
  g.save(); g.lineJoin = 'bevel'; g.lineCap = 'butt'; g.miterLimit = 2;
  for (const [c, lw] of [[edge, tk * 1.5], [fill, tk]]) { if (!c) continue; g.strokeStyle = c; g.lineWidth = lw; const ex = (lw - tk) / 2;
    [...s].forEach((d, i) => { const x0 = cx - tot / 2 + i * (w + gap); for (const L of DG[d] || []) { const z = L[L.length - 1] === 'z', n = z ? L.length - 1 : L.length; const P = []; for (let k = 0; k < n; k += 2) P.push([x0 + L[k] * w, y0 + L[k + 1] * hh]); if (!z && ex) for (const [a, b] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) { const dx = a[0] - b[0], dy = a[1] - b[1], q = ex / Math.hypot(dx, dy); a[0] += dx * q; a[1] += dy * q; }
      g.beginPath(); P.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](x, y)); if (z) g.closePath(); g.stroke(); } }); }
  g.restore();
}
// ---------- 花樣 ----------
const C = { orange: { body: '#F07C24', dark: '#1C1C21', num: '#1C1C21', edge: '#FFFFFF' }, blue: { body: '#F3F5F8', dark: '#2F6DB5', num: '#1F55A0', edge: '#FFFFFF' } };
const poly = (g, W, H, c, p) => { g.fillStyle = c; for (const o of [-1, 0, 1]) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo']((p[i] + o) * W, p[i + 1] * H); g.closePath(); g.fill(); } };
let HOLES = null;
const mesh = (g, W, H, p) => { // 透氣網布：小洞（畫一小塊、整片重複貼）
  if (!HOLES) { HOLES = document.createElement('canvas'); HOLES.width = 24; HOLES.height = 42; const h = HOLES.getContext('2d'); h.fillStyle = 'rgba(255,255,255,.13)'; for (const [x, y] of [[6, 10], [18, 31]]) { h.beginPath(); h.arc(x, y, 5.5, 0, 7); h.fill(); } }
  g.save(); const k = W / 170 / 24, f = g.createPattern(HOLES, 'repeat'); g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i] * W, p[i + 1] * H); g.closePath(); g.scale(k, k); g.fillStyle = f; g.fill(); g.restore(); };
export function drawKit(g, W, H, L) {
  const K = C[L.kit]; g.fillStyle = K.body; g.fillRect(0, 0, W, H);
  for (const c of [0, 0.5, 1]) { const p = [c - 0.03, 0.2, c + 0.03, 0.2, c + 0.046, 0.62, c + 0.085, 1.02, c - 0.085, 1.02, c - 0.046, 0.62]; poly(g, W, H, K.dark, p); mesh(g, W, H, p); }
  drawNo(g, L.no, W * 0.25, H * 0.45, H * 0.40, K.num, K.edge); drawNo(g, L.no, W * 0.75, H * 0.40, H * 0.23, K.num, K.edge);
}
// 球褲的布：褲頭鬆緊帶、褲口兩道車線、皺摺（每一件球褲都疊這一層，底下的顏色和線條不變）
export function shortsCloth(g, W, H) {
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, H * 0.115, W, H * 0.012); for (const v of [0.925, 0.95]) for (let x = 0; x < W; x += W / 170) g.fillRect(x, H * v, W / 280, Math.max(1, H * 0.006));
  g.drawImage(shortsShade(), 0, 0, W, H);
}
export function drawKitShorts(g, W, H, L) {
  const K = C[L.kit], o = L.kit === 'orange', acc = o ? K.body : '#F3F5F8'; g.fillStyle = L.shorts; g.fillRect(0, 0, W, H);
  for (const c of [0, 0.5, 1]) poly(g, W, H, acc, [c - 0.022, 0.0, c + 0.022, 0.0, c + 0.026, 0.55, c + 0.046, 1.1, c - 0.046, 1.1, c - 0.026, 0.55]);
  shortsCloth(g, W, H);
  g.save(); g.scale(W / 1.0, H / 0.34); g.globalAlpha = 0.93; drawNo(g, L.no, 0.638, 0.245, 0.064, '#F5F3EE', null); g.restore();   // 號碼在左腿前面，疊在皺摺上面才看得清楚
}
// 布料參數：橘隊、白隊是連肩的深色袖子；其他（自己設計的、買的、球隊的）袖子、領口照原本的顏色，只是接縫、領口畫整齊
export function setKitUniforms(U, L) {
  const K = C[L.kit]; U.uKit.value.set(1, K ? 1 : 0, 0, 0.02); foldVary(U, [L.no, L.sx, L.skin, L.vhair, L.hairC].join());
  if (K) { U.uSlv.value.set(K.dark); U.uCuffC.value.set(K.body); U.uTrim.value.set(K.dark); U.uSide.value = -1; } else U.uCuffC.value.copy(U.uSlv.value);
  
}
