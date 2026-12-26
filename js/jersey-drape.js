// 球衣不黏身體（2026-12-13 使用者：「我想要衣服不是黏在身上」「數字跟上面的字整個大變形」）
// 原本的球衣是照身體表面往外推一點，胸下、腰、背脊凹進去的地方布也跟著凹。真的布是撐在最凸的地方（胸口、肩胛、屁股）之間拉平垂下來的：
//   1. 每個高度繞一圈：凹的地方拉平（兩胸之間、背脊、屁股中間）
//   2. 每個方向從上到下：凹的地方拉平（胸下到下擺、腰）
// 裡外兩層布分開放，不會擠在一起破圖。每件球衣載入時算一次，遊戲進行中不花時間
import * as THREE from 'three';

const NA = 96, STEP = 0.01, GAP = 0.005;   // 一圈幾格、一格高幾公尺、裡層離外層幾公尺
const SIDE = 0.55;                         // 兩側腰身拉平幾成（全拉平會像一個桶子，手臂也會卡進去）
// 女生的腰身（12-14 使用者：「女生還是要有腰身」）：腰在下擺上面幾公尺、往上往下各多長慢慢收、兩側／前面／後面各收幾公尺。布照樣是平順的一片，不貼著身體
export const WAIST = { y: 0.155, up: 0.15, dn: 0.15, side: 0.021, front: 0.01, back: 0.014 };
const st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// g 球衣幾何（位置會改）、arm[i] 那一點有多少是袖子、cz 身體中心的 z、y0～yT 下擺到胸口上緣、yA 腋下高度、k 模型單位換公尺
export function drapeJersey(g, arm, { cz, y0, yT, yA, k, waist = null }) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, h = STEP / k, NY = Math.ceil((yT - y0) / h) + 1, T2 = Math.PI * 2;
  const r0 = new Float32Array(NA * NY), at = (a, j) => ((a % NA) + NA) % NA + j * NA;
  // 現在的表面：每個方向、每個高度最外面那一層有多遠
  const put = (x, y, z) => { const j = Math.round((y - y0) / h); if (j < 0 || j >= NY) return; const i = at(Math.round(Math.atan2(x, z - cz) / T2 * NA), j), r = Math.hypot(x, z - cz); if (r > r0[i]) r0[i] = r; };
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (Math.max(arm[a], arm[b], arm[c]) > 0.12 || Math.min(p.getY(a), p.getY(b), p.getY(c)) > yT + h) continue;
    for (let u = 0; u <= 3; u++) for (let v = 0; u + v <= 3; v++) { const A = u / 3, B = v / 3, C = 1 - A - B; put(p.getX(a) * A + p.getX(b) * B + p.getX(c) * C, p.getY(a) * A + p.getY(b) * B + p.getY(c) * C, p.getZ(a) * A + p.getZ(b) * B + p.getZ(c) * C); }
  }
  for (let j = 0; j < NY; j++) {   // 沒量到的格子（腋下那邊）：用左右補
    const ok = []; for (let a = 0; a < NA; a++) if (r0[at(a, j)] > 0) ok.push(a);
    if (!ok.length) { for (let a = 0; a < NA; a++) r0[at(a, j)] = j ? r0[at(a, j - 1)] : 0.12 / k; continue; }
    for (let q = 0; q < ok.length; q++) { const a = ok[q], b = q + 1 < ok.length ? ok[q + 1] : ok[0] + NA; for (let m = a + 1; m < b; m++) r0[at(m, j)] = r0[at(a, j)] + (r0[at(b, j)] - r0[at(a, j)]) * (m - a) / (b - a); }
  }
  // 1. 繞一圈拉平（平面上的凸包）
  const r1 = new Float32Array(r0.length);
  for (let j = 0; j < NY; j++) {
    const P = []; for (let a = 0; a < NA; a++) { const q = a / NA * T2, r = r0[at(a, j)]; P.push([Math.sin(q) * r, Math.cos(q) * r]); }
    const S = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (L) => { const H = []; for (const q of L) { while (H.length > 1 && cr(H[H.length - 2], H[H.length - 1], q) <= 0) H.pop(); H.push(q); } H.pop(); return H; };
    const H = [...half(S), ...half(S.reverse())];
    for (let a = 0; a < NA; a++) {
      const q = a / NA * T2, dx = Math.sin(q), dz = Math.cos(q); let best = r0[at(a, j)];
      for (let m = 0; m < H.length; m++) { const A = H[m], B = H[(m + 1) % H.length], ex = B[0] - A[0], ez = B[1] - A[1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue; const t = (A[0] * ez - A[1] * ex) / D, s = (A[0] * dz - A[1] * dx) / D; if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) best = Math.max(best, t); }
      r1[at(a, j)] = best;
    }
  }
  // 2. 從上到下拉平
  const R = new Float32Array(r0.length), top = new Float32Array(NA);
  for (let a = 0; a < NA; a++) {
    const s = Math.abs(Math.sin(a / NA * T2)) ** 6, jT = Math.max(4, Math.min(NY - 1, Math.round(((yT + (yA - yT) * s) - y0) / h))), amt = 1 - (1 - SIDE) * s, H = []; top[a] = y0 + jT * h;
    for (let j = 0; j <= jT; j++) { const r = r1[at(a, j)]; while (H.length > 1) { const A = H[H.length - 2], B = H[H.length - 1]; if ((B[1] - A[1]) * (j - A[0]) <= (r - A[1]) * (B[0] - A[0])) H.pop(); else break; } H.push([j, r]); }
    let m = 0; for (let j = 0; j < NY; j++) { if (j > jT) { R[at(a, j)] = r1[at(a, j)]; continue; } while (m + 1 < H.length - 1 && H[m + 1][0] < j) m++; const A = H[m], B = H[Math.min(m + 1, H.length - 1)], v = B[0] === A[0] ? A[1] : A[1] + (B[1] - A[1]) * (j - A[0]) / (B[0] - A[0]); R[at(a, j)] = r1[at(a, j)] + (v - r1[at(a, j)]) * amt; }
  }
  for (let it = 0; it < 3; it++) { const S = R.slice(); for (let j = 0; j < NY; j++) for (let a = 0; a < NA; a++) { let s = 0, w = 0; for (let dj = -1; dj <= 1; dj++) for (let da = -1; da <= 1; da++) { const jj = Math.max(0, Math.min(NY - 1, j + dj)), q = (2 - Math.abs(dj)) * (2 - Math.abs(da)); s += S[at(a + da, jj)] * q; w += q; } R[at(a, j)] = s / w; } }
  if (waist) for (let j = 0; j < NY; j++) {
    const d = j * STEP - waist.y, f = 1 - st(0, d > 0 ? waist.up : waist.dn, Math.abs(d)); if (f <= 0) continue;
    for (let a = 0; a < NA; a++) { const q = a / NA * T2, s = Math.sin(q) ** 2, c = Math.cos(q); R[at(a, j)] -= f * (waist.side * s + (c > 0 ? waist.front : waist.back) * (1 - s)) / k; }
  }
  const read = (A, q, y) => { const u = q / T2 * NA, a = Math.floor(u), f = u - a, v = Math.max(0, Math.min(NY - 1.001, (y - y0) / h)), j = Math.floor(v), e = v - j; return (A[at(a, j)] * (1 - f) + A[at(a + 1, j)] * f) * (1 - e) + (A[at(a, j + 1)] * (1 - f) + A[at(a + 1, j + 1)] * f) * e; };
  // 裡外兩層：模型是「外層的點＋同樣數量的裡層點」接在一起；不是這種排法時才看點的方向
  const half = p.count >> 1; let pair = 0; for (let i = 0; i < half; i += 7) if (n.getX(i) * n.getX(i + half) + n.getY(i) * n.getY(i + half) + n.getZ(i) * n.getZ(i + half) < -0.8) pair++;
  const twin = p.count % 2 === 0 && pair > half / 7 * 0.8, W = new Float32Array(p.count), inn = new Uint8Array(p.count);
  // 3. 放上去：外層貼著拉平後的形狀，裡層在裡面一點；越靠近領口、袖子越照原本
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i), z = p.getZ(i) - cz, q = Math.atan2(x, z), u = q / T2 * NA, a = Math.floor(u), tp = top[at(a, 0)] + (top[at(a + 1, 0)] - top[at(a, 0)]) * (u - a);
    const w = (1 - st(tp - 0.05 / k, tp, y)) * (1 - st(0.02, 0.3, arm[i])); W[i] = Math.max(0, w); if (w <= 0) continue;
    const r = Math.hypot(x, z) || 1e-6, sn = Math.sin(q), cs = Math.cos(q), out = n.getX(i) * sn + n.getZ(i) * cs, inner = inn[i] = (twin ? i >= half : out < 0) ? 1 : 0, to = read(R, q, y) - (inner ? GAP / k : 0), rn = r + (to - r) * w;
    p.setX(i, sn * rn); p.setZ(i, cz + cs * rn);
    if (Math.abs(out) < 0.35 && y < y0 + 0.02 / k) continue;   // 下擺那一圈朝下的邊：方向不變
    const dq = T2 / NA, ra = (read(R, q + dq, y) - read(R, q - dq, y)) / (2 * dq) / read(R, q, y), ry = (read(R, q, y + h) - read(R, q, y - h)) / (2 * h), sg = inner ? -1 : 1;
    let nx = (sn - cs * ra) * sg, ny = -ry * sg, nz = (cs + sn * ra) * sg, L = Math.hypot(nx, ny, nz);
    nx = n.getX(i) + (nx / L - n.getX(i)) * w; ny = n.getY(i) + (ny / L - n.getY(i)) * w; nz = n.getZ(i) + (nz / L - n.getZ(i)) * w; L = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / L, ny / L, nz / L);
  }
  p.needsUpdate = n.needsUpdate = true;
  // 4. 原本的摺子壓平之後，中間那片會翻面（看起來是一小條黑色）→ 拿掉，上下兩片本來就蓋住它
  const keep = [];
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2];
    if (W[a] > 0.6 && W[b] > 0.6 && W[c] > 0.6 && inn[a] === inn[b] && inn[b] === inn[c]) {
      const ux = p.getX(b) - p.getX(a), uy = p.getY(b) - p.getY(a), uz = p.getZ(b) - p.getZ(a), vx = p.getX(c) - p.getX(a), vy = p.getY(c) - p.getY(a), vz = p.getZ(c) - p.getZ(a);
      const f = (uy * vz - uz * vy) * (p.getX(a) + p.getX(b) + p.getX(c)) + (ux * vy - uy * vx) * (p.getZ(a) + p.getZ(b) + p.getZ(c) - 3 * cz); if (inn[a] ? f > 0 : f < 0) continue;
    }
    keep.push(a, b, c);
  }
  patchHoles(p, keep, arm, inn, cz, y0, k);
  g.setIndex(keep);
  softBend(g, W, cz, y0, k);
}
// 拿掉翻面的那幾片之後，有的地方底下沒有布（12-26 男生左側腋下到下擺一條 18 公分的縫，從背後看像破掉）→ 找出外層上的小洞補起來
function patchHoles(p, keep, arm, inn, cz, y0, k) {
  const id = new Map(), at = (i) => { const k = [0, 1, 2].map((c) => Math.round(p.getComponent(i, c) * 1e4)).join(); if (!id.has(k)) id.set(k, i); return id.get(k); }, E = new Map();
  for (let t = 0; t < keep.length; t += 3) { if (inn[keep[t]] || inn[keep[t + 1]] || inn[keep[t + 2]]) continue; const w = [at(keep[t]), at(keep[t + 1]), at(keep[t + 2])]; for (let c = 0; c < 3; c++) { const a = w[c], b = w[(c + 1) % 3]; if (a === b) continue; const q = a + '_' + b, r = b + '_' + a; if (E.has(r)) E.delete(r); else E.set(q, [a, b]); } }
  const next = new Map(); for (const [a, b] of E.values()) next.has(a) ? next.get(a).push(b) : next.set(a, [b]);
  for (const s of [...next.keys()]) {
    const L = [s]; let x = s; while (next.get(x)?.length) { x = next.get(x).pop(); if (x === s) break; L.push(x); if (L.length > 400) break; }
    if (x !== s || L.length < 3 || L.some((i) => arm[i] > 0.3)) continue;
    if (L.length <= 34) { fill(L); continue; }
    const n = L.length, mid = L.map((i) => p.getY(i)).sort((a, b) => a - b)[n >> 1]; if (mid > y0 + 0.1 / k) continue; const up = L.map((i) => p.getY(i) > mid + 0.01 / k);   // 領口不是洞；下擺那一圈：從下擺往上開的叉
    for (let q = 0; q < n; q++) if (up[q] && !up[(q + n - 1) % n]) { const run = [L[(q + n - 1) % n]]; let m = q; while (up[m % n]) run.push(L[m++ % n]); run.push(L[m % n]); fill(run); }
  }
  function fill(L) {
    const pts = L.map((i) => new THREE.Vector2(Math.atan2(p.getX(i), p.getZ(i) - cz), p.getY(i)));
    if (L.length < 3 || pts.some((q) => Math.abs(q.x - pts[0].x) > 1)) return;
    for (const f of THREE.ShapeUtils.triangulateShape(THREE.ShapeUtils.isClockWise(pts) ? (L.reverse(), pts.reverse()) : pts, [])) {
      const [a, b, c] = f.map((i) => L[i]), ux = p.getX(b) - p.getX(a), uy = p.getY(b) - p.getY(a), uz = p.getZ(b) - p.getZ(a), vx = p.getX(c) - p.getX(a), vy = p.getY(c) - p.getY(a), vz = p.getZ(c) - p.getZ(a);
      const out = (uy * vz - uz * vy) * p.getX(a) + (ux * vy - uy * vx) * (p.getZ(a) - cz); out < 0 ? keep.push(a, c, b) : keep.push(a, b, c);
    }
  }
}
// 彎腰、蹲下時布是一整片慢慢彎：原本胸口、肚子各跟一節脊椎，中間會折出一道溝（字的下緣被吃掉）→ 上下 ±12 公分的骨頭比重混勻。下擺那一段照原本（要跟著腿）
function softBend(g, W, cz, y0, k) {
  const p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, A = 24, H = 0.02 / k, N = 35, bones = [], id = new Map();
  for (let i = 0; i < p.count; i++) for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > 0 && !id.has(si.getComponent(i, c))) { id.set(si.getComponent(i, c), bones.length); bones.push(si.getComponent(i, c)); }
  const B = bones.length, G = new Float32Array(A * N * B), cell = (i) => [Math.round((Math.atan2(p.getX(i), p.getZ(i) - cz) / (Math.PI * 2) + 1) * A) % A, (p.getY(i) - y0) / H];
  for (let i = 0; i < p.count; i++) { if (W[i] < 0.3) continue; const [a, y] = cell(i), j = Math.max(0, Math.min(N - 1, Math.round(y))); for (let c = 0; c < 4; c++) { const v = sw.getComponent(i, c); if (v > 0) G[(j * A + a) * B + id.get(si.getComponent(i, c))] += v * W[i]; } }
  const acc = new Float32Array(B);
  for (let i = 0; i < p.count; i++) {
    const [a, y] = cell(i), w = W[i] * st(0.03 / k, 0.11 / k, y * H); if (w <= 0) continue;
    acc.fill(0); let sum = 0;
    for (let j = Math.max(0, Math.ceil(y - 7)); j <= Math.min(N - 1, y + 7); j++) for (let d = -2; d <= 2; d++) { const q = Math.exp(-((j - y) ** 2) / 18 - d * d / 2), o = (j * A + (a + d + A) % A) * B; for (let b = 0; b < B; b++) { const v = G[o + b] * q; acc[b] += v; sum += v; } }
    if (!sum) continue; for (let b = 0; b < B; b++) acc[b] = acc[b] / sum * w; for (let c = 0; c < 4; c++) { const v = sw.getComponent(i, c); if (v > 0) acc[id.get(si.getComponent(i, c))] += v * (1 - w); }
    const top = [...acc.keys()].sort((m, o) => acc[o] - acc[m]).slice(0, 4), t = top.reduce((m, b) => m + acc[b], 0) || 1; for (let c = 0; c < 4; c++) { si.setComponent(i, c, bones[top[c]] ?? 0); sw.setComponent(i, c, top[c] == null ? 0 : acc[top[c]] / t); }
  }
  si.needsUpdate = sw.needsUpdate = true;
}
// 字和號碼的上下位置改成照高度平平地貼（原本跟著身體曲面，胸口的字會被拉長）。回傳貼圖一整張高幾個模型單位
// ya～yb 以上（肩膀頂、領口）照原本
export function flatV(g, arm, ya, yb) {
  const p = g.attributes.position, uv = g.attributes.uv; let c = 0, sy = 0, sv = 0, yy = 0, yv = 0;
  for (let i = 0; i < p.count; i++) { if (arm[i] > 0.02 || p.getZ(i) > 0) continue; const y = p.getY(i), v = uv.getY(i); c++; sy += y; sv += v; yy += y * y; yv += y * v; }
  const m = (c * yv - sy * sv) / (c * yy - sy * sy), b = (sv - m * sy) / c;
  for (let i = 0; i < p.count; i++) { const w = (1 - st(0.02, 0.4, arm[i])) * (1 - st(ya, yb, p.getY(i))), v = uv.getY(i); if (w > 0) uv.setY(i, v + (p.getY(i) * m + b - v) * w); }
  uv.needsUpdate = true; return Math.abs(1 / m);
}
