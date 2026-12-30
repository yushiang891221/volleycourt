// 球衣的布（12-26 使用者：「預設穿的兩件球衣 做得不夠好 不夠寫實」「整個衣服改版」「顏色可以維持但是花樣還有領口那些色塊都可以重做」）
//   1. 版型寬鬆：下擺、袖口、褲管離開身體，從開口看進去是暗的（js/jersey-drape.js 的 LOOSE、這裡的 looseTop／looseShorts）；晃動在 js/cloth-move.js
//   2. 縫線、領口、袖口：照「離布邊幾公分」畫，不會跟著貼圖歪掉
//   3. 橘隊、白隊的花樣（使用者 12-26 從三種裡選「1」深色肩膀）：drawKit（球衣）、drawKitShorts（球褲）
import * as THREE from 'three';
import { onShade } from './look-shade.js';
const SMALL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// ---------- 皺摺 ----------
// 12-26 使用者「衣服看起來皺著還是太多 感覺有點刻意」→ 畫上去的皺摺全部拿掉（以前有一張大家共用的皺摺圖），布的形狀靠寬鬆的版型和晃動；球褲的也拿掉（「褲子皺褶還是很多啊」）
const lerp = (a, b, t) => a + (b - a) * t, st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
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
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let w = 0, dx = 0, dy = 0, dz = 0, m = 1e9; for (const [q] of D) m = Math.min(m, ((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) * k * k); if (!(1 - st(0.004, 0.035, Math.sqrt(m)) > 0)) continue;   /* 離領口遠的不會動：不用算要移多少 */
      for (const [q, d] of D) { const r2 = ((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) * k * k; const e = 1 / (r2 + 4e-6) ** 1.5; w += e; dx += d[0] * e; dy += d[1] * e; dz += d[2] * e; } const f = 1 - st(0.004, 0.035, Math.sqrt(m)); if (f > 0) p.setXYZ(i, x + dx / w * f, y + dy / w * f, z + dz / w * f); }
    p.needsUpdate = true; }
  const low = Math.min(...S.hem.map(([a]) => p.getY(a))), P = (i) => [p.getX(i), p.getY(i), p.getZ(i)], segs = (L) => Float64Array.from(L.flatMap(([a, b]) => { const u = P(a), v = P(b), e = v.map((x, c) => x - u[c]); return [...u, ...e, e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1]; })), N = segs(S.neck), C = segs(S.cuff), o = new Float32Array(p.count * 4);
  const near = (L, x, y, z) => { let m = 1e9; for (let q = 0; q < L.length; q += 7) { const ax = L[q], ay = L[q + 1], az = L[q + 2], ex = L[q + 3], ey = L[q + 4], ez = L[q + 5], t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / L[q + 6])), dx = x - ax - ex * t, dy = y - ay - ey * t, dz = z - az - ez * t; m = Math.min(m, dx * dx + dy * dy + dz * dz); } return Math.sqrt(m) * k; };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); o[i * 4] = near(N, x, y, z); o[i * 4 + 1] = near(C, x, y, z); o[i * 4 + 2] = (y - low) * k; o[i * 4 + 3] = i >= half ? 1 : 0; }   // 第四個：1＝裡層（從下擺、袖口看進去的那一面，畫暗）
  g.setAttribute('cl', new THREE.BufferAttribute(o, 4)); T.neckNear ||= (x, y, z) => near(N, x, y, z);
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
  for (let i = 0; i < p.count; i++) { const s = Math.sign(p.getX(i)) || 1, w = st(0.15, 0.7, arm[i]); if (w > 0) { q.set(Math.abs(p.getX(i)) - sx, p.getY(i) - shoulder.y, p.getZ(i) - shoulder.z); const al = q.dot(A) * k, t = st(0.0, 0.15, al) * w; if (t > 0) { const c = q.clone().addScaledVector(A, -q.dot(A)), r = c.length() || 1; c.divideScalar(r); const out = (0.021 + 0.006 * Math.sin(Math.atan2(c.z, c.y) * 3 + 0.8 * s)) * t * (0.45 + 0.55 * st(-0.9, -0.1, c.y)) / k; p.setXYZ(i, p.getX(i) + s * (A.x * 0.035 * t / k + c.x * out), p.getY(i) + A.y * 0.035 * t / k + c.y * out, p.getZ(i) + c.z * out); } } }
  p.needsUpdate = true; reNormal(g, (i) => st(0.6, 0.95, arm[i]));
}
export const HEM_LONG = 0.08;   // 衣服加長幾公尺（12-26 晚使用者「衣長不夠」；原本 0.022）
export function looseHem(T, g, arm, y0, cz) {   // 布拉平之後才做：下擺長一點、一圈一樣高（往外張開在 jersey-drape.js）
  const p = g.attributes.position, k = T.k;
  for (let i = 0; i < p.count; i++) { const f = (1 - st(0, 0.26, (p.getY(i) - y0) * k)) * (1 - st(0.02, 0.3, arm[i])); if (f <= 0) continue; p.setY(i, p.getY(i) - f * HEM_LONG / k); }
  // 12-27 使用者「下擺很鋸齒」「不能做的平順嗎」：一圈每個方向的最低點拉到同一個高度（不再故意高高低低），往上 12 公分慢慢放回原樣
  const NA = 48, A = Math.PI * 2, low = new Float32Array(NA).fill(1e9), at = (i) => Math.atan2(p.getX(i), p.getZ(i) - cz) / A * NA + NA;
  for (let i = 0; i < p.count; i++) if (arm[i] < 0.05) { const u = at(i), b = Math.floor(u); for (const q of [b % NA, (b + 1) % NA]) low[q] = Math.min(low[q], p.getY(i)); }
  const lv = [...low].filter((v) => v < 1e8).sort((a, b) => a - b)[NA >> 2]; g.userData.hemWave = [Math.round((Math.max(...low.filter((v) => v < 1e8)) - Math.min(...low)) * k * 1000)];
  for (let i = 0; i < p.count; i++) { const u = at(i), b = Math.floor(u), t = u - b, l = low[b % NA] * (1 - t) + low[(b + 1) % NA] * t; if (l > 1e8) continue; p.setY(i, p.getY(i) + (lv - l) * (1 - st(0, 0.12, (p.getY(i) - l) * k)) * (1 - st(0.02, 0.2, arm[i]))); }
  p.needsUpdate = true;
}
// 球衣加長後蓋到骨盆：每個方向量褲子比球衣凸多少，從胸口下面慢慢放寬到剛好蓋過去（12-26 使用者「骨盆的位置怎麼被切掉了」：不能反過來削褲子）
export function coverHips(shirts, shorts, k) {   // shirts[0]＝短袖那件：量它就好，長袖照同樣的寬度和長度
  const armOf = (o) => { const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, nm = o.skeleton.bones.map((b) => /^(upperarm|lowerarm|hand)/.test(b.name)), n = si.count, r = new Float32Array(n); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) if (nm[si.getComponent(i, c)]) r[i] += sw.getComponent(i, c); return r; };
  const g = shirts[0].geometry, arm = armOf(shirts[0]), bodyLow = (p, r) => { let y = 1e9; for (let i = 0; i < p.count; i++) if (r[i] < 0.05) y = Math.min(y, p.getY(i)); return y; };
  const p = g.attributes.position, q = shorts.attributes.position, NA = 48, A = Math.PI * 2, H = 0.012 / k, NY = 12, y0 = bodyLow(p, arm); let za = 1e9, zb = -1e9;
  for (let i = 0; i < q.count; i++) { za = Math.min(za, q.getZ(i)); zb = Math.max(zb, q.getZ(i)); }
  const cz = (za + zb) / 2, grid = (at, ix, r) => { const R = new Float32Array(NA * NY), put = (x, y, z) => { const j = Math.floor((y - y0) / H); if (j < 0 || j >= NY) return; const o = ((Math.round(Math.atan2(x, z - cz) / A * NA) + NA) % NA) + j * NA; R[o] = Math.max(R[o], Math.hypot(x, z - cz)); };
    for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (Math.min(at.getY(a), at.getY(b), at.getY(c)) > y0 + NY * H || (r && Math.max(r[a], r[b], r[c]) > 0.3)) continue;
      for (let u = 0; u <= 4; u++) for (let v = 0; u + v <= 4; v++) { const e = 4 - u - v; put((at.getX(a) * u + at.getX(b) * v + at.getX(c) * e) / 4, (at.getY(a) * u + at.getY(b) * v + at.getY(c) * e) / 4, (at.getZ(a) * u + at.getZ(b) * v + at.getZ(c) * e) / 4); } } return R; };
  const J = grid(p, g.index.array, arm), W = grid(q, shorts.index.array); let D = new Float32Array(NA);
  for (let a = 0; a < NA; a++) for (let j = 0; j < NY; j++) { const o = a + j * NA; if (J[o] > 0 && W[o] > 0) D[a] = Math.max(D[a], Math.min(0.04 / k, W[o] + 0.007 / k - J[o])); }
  D = D.map((v, a) => Math.max(v, D[(a + 1) % NA], D[(a + NA - 1) % NA])); for (let it = 0; it < 3; it++) D = D.map((v, a) => (v * 2 + D[(a + 1) % NA] + D[(a + NA - 1) % NA]) / 4);
  g.userData.hips = Array.from(D, (v) => Math.round(v * k * 1000));   // 每個方向放寬幾公釐（檢查用）
  for (const o of shirts) { const p = o.geometry.attributes.position, R = armOf(o), low = bodyLow(p, R), dy = Math.max(0, low - y0);
   for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - cz, r = Math.hypot(x, z), f = (1 - st(0, 0.3, (p.getY(i) - low) * k)) * (1 - st(0.02, 0.3, R[i])); if (f <= 0 || r < 1e-6) continue;
    const u = Math.atan2(x, z) / A * NA + NA, a = Math.floor(u), t = u - a, d = (D[a % NA] * (1 - t) + D[(a + 1) % NA] * t) * f; p.setXYZ(i, x * (1 + d / r), p.getY(i) - dy * f * f, z * (1 + d / r) + cz); }
   p.needsUpdate = true; o.geometry.userData.hipDy = Math.round(dy * k * 1000); }
}
// 領口附近的脖子皮膚往裡縮一點，才不會從領子刺出來（女生兩邊鎖骨那裡）
export function neckIn(T, o) {
  const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, k = T.k; if (!T.neckNear) return;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(x) > 0.2 / k) continue; const d = T.neckNear(x, y, z); if (d > 0.06) continue; const s = 0.007 * (1 - st(0.025, 0.06, d)) / k; p.setXYZ(i, x - n.getX(i) * s, y - n.getY(i) * s, z - n.getZ(i) * s); }
  p.needsUpdate = true;
}
// 改過形狀之後重算布的方向（同一個位置拆成好幾點的算在一起；裡外兩層分開），亮面、暗面才會照新的形狀
export function reNormal(g, want) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, half = p.count >> 1, id = new Map(), rep = new Int32Array(p.count), S = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let pair = 0, all = 0; for (let i = 0; i < half; i += 7) { all++; if (n.getX(i) * n.getX(i + half) + n.getY(i) * n.getY(i + half) + n.getZ(i) * n.getZ(i + half) < -0.8) pair++; } const twin = p.count % 2 === 0 && pair > all * 0.8, wt = new Float32Array(p.count);   /* 只整理要改的點，其他的不花時間 */
  for (let i = 0; i < p.count; i++) { wt[i] = want(i); if (wt[i] <= 0) continue; const q = (twin && i >= half ? 'i' : 'o') + [0, 1, 2].map((e) => Math.round(p.getComponent(i, e) * 1e4)).join(); if (!id.has(q)) id.set(q, i); rep[i] = id.get(q); }
  for (let t = 0; t < ix.length; t += 3) { const v = [ix[t], ix[t + 1], ix[t + 2]]; if (wt[v[0]] <= 0 && wt[v[1]] <= 0 && wt[v[2]] <= 0) continue; if (twin && (v[0] < half) !== (v[1] < half) || twin && (v[1] < half) !== (v[2] < half)) continue; a.fromBufferAttribute(p, v[0]); b.fromBufferAttribute(p, v[1]).sub(a); c.fromBufferAttribute(p, v[2]).sub(a); b.cross(c); for (const e of v) { if (wt[e] <= 0) continue; const r = rep[e] * 3; S[r] += b.x; S[r + 1] += b.y; S[r + 2] += b.z; } }
  for (let i = 0; i < p.count; i++) { const w = wt[i]; if (w <= 0) continue; const r = rep[i] * 3; a.set(S[r], S[r + 1], S[r + 2]); const L = a.length(); if (L < 1e-12) continue; a.divideScalar(L); b.fromBufferAttribute(n, i); if (a.dot(b) < 0) continue; b.lerp(a, w).normalize(); n.setXYZ(i, b.x, b.y, b.z); }
  n.needsUpdate = true; return twin;
}
// 手放下來時的肩膀和腋下（12-27 使用者看大廳卡片：「這個角度看胸的地方看起來好怪」）：
//   模型是手張開的樣子做的，手放下來腋下前面的布會折進去、下面的衣身又往外撐，看起來像胸部往兩邊擠；肩膀的布又高又寬，像墊肩
//   → 在「手放下」的樣子裡把腋下前後的折痕抹平、肩膀順著斜下去，再換算回模型原本的樣子。每個性別載入時算一次，之後不花時間
export const REST = { drop: { m: 0.02, f: 0.014 }, tuck: 0.012, side: { m: 0.015, f: 0.004 }, ball: 0.3 };
export async function settleRest(T, pose, rest = () => {}) {   // rest＝做到一半讓畫面動一下
  pose(); const S = {}, vA = new THREE.Vector3(); for (const s of ['l', 'r']) { const w = T.B['upperarm_' + s].getWorldPosition(new THREE.Vector3()); S[w.x < 0 ? -1 : 1] = w; }
  const drop = REST.drop[T.s], sx = Math.abs(S[1].x), M = new THREE.Matrix4(), acc = new Float32Array(16);
  for (const o of [T.parts.jersey, T.parts.jerseyLong, T.parts.Human]) { if (!o) continue; await rest();
    const g = o.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = p.count, cloth = o !== T.parts.Human, half = n >> 1, nm = o.skeleton.bones.map((b) => /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(b.name));
    o.skeleton.update(); const bm = o.skeleton.boneMatrices, P = new Float32Array(n * 3), D = new Float32Array(n * 3), arm = new Float32Array(n), m3 = new THREE.Matrix3(), post = new THREE.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse), e13 = o.matrixWorld.elements[13], ky = o.matrixWorld.elements[5];
    const mat = (i) => {   // 手放下時這一點從模型搬到畫面的方法
      acc.fill(0); for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c), b = si.getComponent(i, c); if (!w) continue; for (let e = 0; e < 16; e++) acc[e] += bm[b * 16 + e] * w; }
      return M.fromArray(acc).multiply(o.bindMatrix).premultiply(post); };
    for (let i = 0; i < n; i++) {
      if (!cloth && p.getY(i) * ky + e13 < S[1].y - 0.22) { P[i * 3 + 1] = -9; continue; }   // 身體：肩膀以下不用算
      vA.fromBufferAttribute(p, i).applyMatrix4(mat(i)); for (let c = 0; c < 4; c++) if (nm[si.getComponent(i, c)]) arm[i] += sw.getComponent(i, c); P[i * 3] = vA.x; P[i * 3 + 1] = vA.y; P[i * 3 + 2] = vA.z;
    }
    const Q = P.slice();
    for (let i = 0; i < n; i++) {   // 肩膀：越靠外越往下斜；袖子上半往身體收一點；腋下以下的衣身兩側不往外撐
      const s = P[i * 3] < 0 ? -1 : 1, u = Math.abs(P[i * 3]), h = P[i * 3 + 1] - S[s].y;
      Q[i * 3 + 1] -= cloth ? drop * st(0.4 * sx, 1.05 * sx, u) * st(-0.09, 0.03, h) : drop * 0.6 * st(0.4 * sx, 1.05 * sx, u) * st(-0.16, 0.05, h);   /* 皮膚少降一點、範圍長一點：無袖舉手時肩頭才不會折一個角 */
      if (cloth) { Q[i * 3] -= s * REST.tuck * st(sx * 0.9, sx + 0.05, u) * (0.5 + 0.5 * st(-0.2, -0.05, h)) * arm[i]; Q[i * 3] -= s * REST.side[T.s] * st(0.6, 0.95, u / sx) * Math.max(0, Math.min(1, (h + 0.47) / 0.3)) * (1 - st(-0.13, -0.05, h)) * (1 - arm[i]); }
    }
    if (cloth) {   // 腋下前後的折痕：從正面（背面）看，每一格量布最前面在哪，凹下去的地方往前補平；左右上下都不移，袖口和字不會歪
      const ix = g.index.array, C = 0.01, NX = 72, NY = 46, bx = -NX * C / 2, by = S[1].y - 0.36, info = [];
      for (const f of [1, -1]) {
        const Z = new Float32Array(NX * NY).fill(-9), put = (x, y, z) => { const a = Math.round((x - bx) / C), b = Math.round((y - by) / C); if (a >= 0 && a < NX && b >= 0 && b < NY) Z[b * NX + a] = Math.max(Z[b * NX + a], z); };
        for (let t = 0; t < ix.length; t += 3) { if (ix[t] >= half) continue; const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3; for (let u = 0; u <= 5; u++) for (let v = 0; u + v <= 5; v++) { const e = 5 - u - v; put((Q[a] * u + Q[b] * v + Q[c] * e) / 5, (Q[a + 1] * u + Q[b + 1] * v + Q[c + 1] * e) / 5, f * (Q[a + 2] * u + Q[b + 2] * v + Q[c + 2] * e) / 5); } }
        const blur = (A) => { const O = A.slice(); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { if (Z[y * NX + x] < -8) continue; let q = 0, w = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= NX || Y >= NY || Z[Y * NX + X] < -8) continue; const k = (2 - Math.abs(i)) * (2 - Math.abs(j)); q += A[Y * NX + X] * k; w += k; } O[y * NX + x] = q / w; } return O; };
        const pass = (A, g, sx1, sy1) => { const O = new Float32Array(A.length); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { let m = g * 9; for (let j = -7; j <= 7; j++) { const X = x + j * sx1, Y = y + j * sy1; if (X < 0 || Y < 0 || X >= NX || Y >= NY) continue; const v = A[Y * NX + X] + g * j * j * C * C / (2 * REST.ball); if (g < 0 ? v > m : v < m) m = v; } O[y * NX + x] = m; } return O; }, roll = (A, g) => pass(pass(A, g, 1, 0), g, 0, 1);
        const F = roll(roll(Z, -1), 1);   // 像一顆球在布上面滾：球碰不到的凹處補到球面，外緣和凸的地方不變
        const E = blur(blur(F.map((v, k) => Z[k] < -8 ? 0 : Math.min(f > 0 ? 0.035 : 0.012, Math.max(0, v - Z[k]))))), rd = (A, x, y) => { const u = Math.max(0, Math.min(NX - 1.01, (x - bx) / C)), v = Math.max(0, Math.min(NY - 1.01, (y - by) / C)), a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, k = b * NX + a; let q = 0, w = 0; for (const [m, e] of [[k, (1 - s) * (1 - t)], [k + 1, s * (1 - t)], [k + NX, (1 - s) * t], [k + NX + 1, s * t]]) if (Z[m] > -8) { q += A[m] * e; w += e; } return w > 0 ? q / w : -9; };
        info.push(Math.round(Math.max(...E) * 1000));
        for (let i = 0; i < n; i++) { const s = P[i * 3] < 0 ? -1 : 1, dx = Math.abs(Q[i * 3]) - (sx - 0.02), dy = Q[i * 3 + 1] - (S[s].y - 0.1), w = 1 - st(0.6, 1, Math.hypot(dx / 0.13, dy / 0.2)); if (w <= 0) continue; const z = rd(Z, Q[i * 3], Q[i * 3 + 1]); if (z < -8) continue; Q[i * 3 + 2] += f * rd(E, Q[i * 3], Q[i * 3 + 1]) * w * (1 - st(0.01, 0.07, z - f * Q[i * 3 + 2])); }
      }
      g.userData.rest = info;
    }
    for (let i = 0; i < n; i++) { const x = Q[i * 3] - P[i * 3], y = Q[i * 3 + 1] - P[i * 3 + 1], z = Q[i * 3 + 2] - P[i * 3 + 2]; if (!x && !y && !z) continue; vA.set(x, y, z).applyMatrix3(m3.setFromMatrix4(mat(i)).invert()); D[i] = st(0.001, 0.008, Math.hypot(x, y, z)); p.setXYZ(i, p.getX(i) + vA.x, p.getY(i) + vA.y, p.getZ(i) + vA.z); }
    p.needsUpdate = true; if (cloth) reNormal(g, (i) => D[i]); g.computeBoundingSphere();
  }
}
// 是不是裡外兩層的殼（前一半外層、後一半裡層，方向相反）
function twinShell(g) { const n = g.attributes.normal, h = n.count >> 1; let two = 0, all = 0; if (n.count % 2) return false; for (let i = 0; i < h; i += 7) { all++; if (n.getX(i) * n.getX(i + h) + n.getY(i) * n.getY(i + h) + n.getZ(i) * n.getZ(i + h) < -0.8) two++; } return two > all * 0.7; }
// 兩腿內側的貼圖位置本來是繞身體一圈算的，會對到側邊的條紋和前面的號碼，從後面的縫看得到碎片
//   → 那幾面另外用一份點（位置一樣），貼圖都對到正後面的素色。外層、裡層一起多，還是前一半外層、後一半裡層
function innerPlain(g, k) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, h = p.count >> 1; if (!twinShell(g)) return;
  let yc = 1e9; for (let i = 0; i < h; i++) if (Math.abs(p.getX(i)) * k < 0.008) yc = Math.min(yc, p.getY(i));
  const add = new Map(), pick = new Set(), side = (i) => i % h;
  for (let t = 0; t < ix.length; t += 3) { const v = [ix[t], ix[t + 1], ix[t + 2]].map(side); let x = 0, y = 0, a = 0, b = 0; for (const i of v) { x += p.getX(i) / 3; y += p.getY(i) / 3; a += n.getX(i) / 3; b += n.getY(i) / 3; }
    if (y > yc + 0.03 / k || Math.abs(x) * k > 0.06 || !(a * Math.sign(x) < -0.6 || b < -0.6)) continue; pick.add(t); for (const i of v) if (!add.has(i)) add.set(i, h + add.size); }
  if (!add.size) return; const H = h + add.size, from = [...add.keys()], to = new Uint32Array(ix.length);
  for (let t = 0; t < ix.length; t++) { const i = ix[t], inn = i >= h; to[t] = (pick.has(t - t % 3) ? add.get(side(i)) : side(i)) + (inn ? H : 0); }
  for (const [name, at] of Object.entries(g.attributes)) { const c = at.itemSize, B = new THREE.BufferAttribute(new at.array.constructor(H * 2 * c), c, at.normalized), put = (d, i) => { for (let q = 0; q < c; q++) B.setComponent(d, q, at.getComponent(i, q)); };
    for (let i = 0; i < h; i++) { put(i, i); put(H + i, h + i); } from.forEach((i, d) => { put(h + d, i); put(H + h + d, h + i); if (name === 'uv') { B.setX(h + d, 0.25); B.setX(H + h + d, 0.25); } });
    g.setAttribute(name, B); }
  g.setIndex(new THREE.BufferAttribute(to, 1));
}
export function looseShorts(T, o) {
  const g = o.geometry, k = T.k; innerPlain(g, k); const p = g.attributes.position; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
  let lx = 0, lz = 0, n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < y0 + 0.04 / k) { lx += Math.abs(p.getX(i)); lz += p.getZ(i); n++; } lx /= n; lz /= n;
  const P0 = p.array.slice(), H = p.count >> 1, tw = twinShell(g); g.userData.twin = tw;   // 遠處併件時用（far-merge.js）
  for (let i = 0; i < p.count; i++) { const f = Math.max(0, 1 - (p.getY(i) - y0) * k / 0.25) ** 0.8; if (f <= 0) continue; const s = Math.sign(p.getX(i)) || 1, x = Math.abs(p.getX(i)) - lx, z = p.getZ(i) - lz, r = Math.hypot(x, z) || 1, a = Math.atan2(x, z), inn = x < 0 ? Math.max(0.2, 1 + x / r * 0.85) : 1, d = f * inn * (0.036 + 0.008 * Math.sin(a * 3 + 1)) / k; const ax = Math.abs(p.getX(i)); p.setXYZ(i, s * Math.max(ax * 0.6, ax + x / r * d), p.getY(i) - f * f * (0.032 + 0.005 * Math.sin(a * 3)) / k, p.getZ(i) + z / r * d); }   // 靠正中間的點不能越過中線（左右會交叉，後面多一條縫）
  if (tw) for (let i = 0; i < H; i++) p.setXYZ(i + H, P0[(i + H) * 3] + p.getX(i) - P0[i * 3], P0[(i + H) * 3 + 1] + p.getY(i) - P0[i * 3 + 1], P0[(i + H) * 3 + 2] + p.getZ(i) - P0[i * 3 + 2]);   // 裡層跟外層移一樣多，才不會穿到外面
  const { w, seat } = hangShorts(g, k); p.needsUpdate = true; reNormal(g, (i) => Math.max(w[i], Math.min(1, Math.max(0, 1 - (p.getY(i) - y0) * k / 0.25) * 3)));
  const N = g.attributes.normal; for (let i = 0; i < p.count; i++) if (seat[i] > 0) { const q = 1 - 0.8 * seat[i], x = N.getX(i) * q, y = N.getY(i) * q, z = N.getZ(i), L = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / L, y / L, z / L); }   // 褲襠上面擠在一起的小面：明暗當成平的，不會有一塊黑
}
// 褲子不照著屁股（12-26 使用者「我不想要貼著身體的感覺 現在這樣完全就是身體怎麼做衣服就會完全照著」）：
//   只看後面：每個高度左右拉平（中間的溝補滿），再從最凸的地方直直垂到褲口。裡層跟著外層移一樣多。回傳每點動了幾成
function hangShorts(g, k) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, N = p.count, h = N >> 1, C = 0.01 / k, w = new Float32Array(N), dz = new Float32Array(N);
  const M = twinShell(g) ? h : N;
  let x1 = 0, y0 = 1e9, y1 = -1e9, za = 1e9, zb = -1e9; for (let i = 0; i < N; i++) { x1 = Math.max(x1, Math.abs(p.getX(i))); y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); za = Math.min(za, p.getZ(i)); zb = Math.max(zb, p.getZ(i)); }
  let yc = 1e9; for (let i = 0; i < M; i++) if (Math.abs(p.getX(i)) * k < 0.008) yc = Math.min(yc, p.getY(i));   // 胯下的高度
  const cz = (za + zb) / 2, HX = Math.ceil(x1 / C) + 1, NX = HX * 2 + 1, NY = Math.ceil((y1 - y0) / C) + 2;
  { const s = -1;   // 只有後面：前面也往外的話，蹲下時褲頭會頂穿球衣
    const D = new Float32Array(NX * NY).fill(-1), put = (x, y, z) => { const o = Math.round((y - y0) / C) * NX + Math.round(x / C) + HX, d = (z - cz) * s; if (d > D[o]) D[o] = d; };
    for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (a >= M || b >= M || c >= M) continue; for (let u = 0; u <= 4; u++) for (let v = 0; u + v <= 4; v++) { const A = u / 4, B = v / 4, E = 1 - A - B; put(p.getX(a) * A + p.getX(b) * B + p.getX(c) * E, p.getY(a) * A + p.getY(b) * B + p.getY(c) * E, p.getZ(a) * A + p.getZ(b) * B + p.getZ(c) * E); } }
    for (let j = 0; j < NY; j++) {   // 左右拉平
      const H = []; for (let i = 0; i < NX; i++) { const d = D[j * NX + i]; if (d < 0) continue; while (H.length > 1) { const A = H[H.length - 2], B = H[H.length - 1]; if ((B[1] - A[1]) * (i - A[0]) <= (d - A[1]) * (B[0] - A[0])) H.pop(); else break; } H.push([i, d]); }
      for (let m = 0; m + 1 < H.length; m++) for (let i = H[m][0]; i <= H[m + 1][0]; i++) D[j * NX + i] = lerp(H[m][1], H[m + 1][1], (i - H[m][0]) / (H[m + 1][0] - H[m][0]));
    }
    for (let j = NY - 2; j >= 0; j--) for (let i = 0; i < NX; i++) if (D[j * NX + i] >= 0) D[j * NX + i] = Math.max(D[j * NX + i], D[(j + 1) * NX + i]);   // 從上往下垂
    for (let it = 0; it < 3; it++) { const S = D.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { if (S[j * NX + i] < 0) continue; let a = 0, b = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const J = j + v, I = i + u; if (J < 0 || J >= NY || I < 0 || I >= NX || S[J * NX + I] < 0) continue; const q = (2 - Math.abs(u)) * (2 - Math.abs(v)); a += S[J * NX + I] * q; b += q; } D[j * NX + i] = a / b; } }
    const read = (x, y) => { const u = x / C + HX, v = (y - y0) / C, i = Math.floor(u), j = Math.floor(v); let a = 0, b = 0; for (const [I, J, q] of [[i, j, (1 - u + i) * (1 - v + j)], [i + 1, j, (u - i) * (1 - v + j)], [i, j + 1, (1 - u + i) * (v - j)], [i + 1, j + 1, (u - i) * (v - j)]]) { const d = J < NY && I < NX && I >= 0 ? D[J * NX + I] : -1; if (d >= 0) { a += d * q; b += q; } } return b > 0.05 ? a / b : -1; };
    for (let i = 0; i < M; i++) { const d = (p.getZ(i) - cz) * s; if (d <= 0) continue; const to = read(p.getX(i), p.getY(i)); if (to <= d) continue; const m = st(0.01, 0.035, (p.getY(i) - yc) * k) * (1 - st(0.04, 0.07, Math.abs(p.getX(i)) * k)), q = Math.max(m, st(0.25, 0.75, d / to)); w[i] = q;   /* m：胯下以上、中間那條溝整條拉到外面 */ dz[i] = (to - d) * q * s; }
  }
  const seat = new Float32Array(N); for (let i = 0; i < N; i++) { const x = Math.abs(p.getX(i)) * k, y = (p.getY(i) - yc) * k, m = 1 - st(0.015, p.getZ(i) * k > 0.06 ? 0.035 : 0.07, x) /* 前面只動正中間，才不會拉到號碼 */; seat[i] = m * st(-0.018, 0.002, y) * (1 - st(0.05, 0.1, y));
    p.setY(i, p.getY(i) - 0.032 / k * m * (1 - st(0.02, 0.12, y)) * st(0, 0.07, (p.getY(i) - y0) * k)); }   // 褲襠放低一點
  { let y = 1e9; for (let i = 0; i < M; i++) if (Math.abs(p.getX(i)) * k < 0.008) y = Math.min(y, p.getY(i)); g.userData.drop = (yc - y) * k; }   // 給 hipPrep
  for (let i = 0; i < M; i++) { p.setZ(i, p.getZ(i) + dz[i]); if (M === h) { p.setZ(i + h, p.getZ(i + h) + dz[i]); w[i + h] = w[i]; } }
  {   // 褲襠那裡溝拉平後多出來的布擠成一小撮：每點慢慢移到鄰居中間，攤開
    const id = new Map(), rep = new Int32Array(M), nb = new Map(); for (let i = 0; i < M; i++) { const q = [0, 1, 2].map((c) => Math.round(p.getComponent(i, c) * 1e4)).join(); if (!id.has(q)) id.set(q, i); rep[i] = id.get(q); }
    for (let t = 0; t < ix.length; t += 3) { if (ix[t] >= M || ix[t + 1] >= M || ix[t + 2] >= M) continue; for (let c = 0; c < 3; c++) { const a = rep[ix[t + c]], b = rep[ix[t + (c + 1) % 3]]; if (a === b) continue; for (const [u, v] of [[a, b], [b, a]]) { if (!nb.has(u)) nb.set(u, new Set()); nb.get(u).add(v); } } }
    const L = [...nb.keys()].filter((a) => seat[a] > 0), P = new Float32Array(M * 3), d = [0, 0, 0]; for (let i = 0; i < M; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = p.getComponent(i, c);
    for (let it = 0; it < 14; it++) { const S = P.slice(); for (const a of L) { d.fill(0); for (const b of nb.get(a)) for (let c = 0; c < 3; c++) d[c] += S[b * 3 + c]; for (let c = 0; c < 3; c++) P[a * 3 + c] += (d[c] / nb.get(a).size - S[a * 3 + c]) * 0.6 * seat[a]; } }
    for (let i = 0; i < M; i++) { const r = rep[i]; if (!(seat[r] > 0)) continue; for (let c = 0; c < 3; c++) { const e = P[r * 3 + c] - p.getComponent(i, c); p.setComponent(i, c, P[r * 3 + c]); if (M === h) p.setComponent(i + h, c, p.getComponent(i + h, c) + e); } }
  }
  if (M === h) for (let i = 0; i < h; i++) if (w[i] > 0) p.setZ(i + h, Math.max(p.getZ(i + h), p.getZ(i) + 0.005 / k * Math.min(1, w[i] * 3)));   // 溝拉平後裡外兩層會疊在一起，中間露出細縫 → 裡層往內退 5 公釐
  return { w: w.map((v) => st(0, 0.3, v)), seat };
}
// ---------- 材質 ----------
// 沒有顯示卡（用處理器畫圖）的電腦：布料細紋一直關著，遊戲才跑得動（12-26 自動檢查也是這樣跑，加了細紋以後卡鍵檢查從 100 秒變超過 240 秒）。?cloth=1 照樣畫
let SOFT = null;
export function foldSoft(r) {
  if (SOFT != null || !r) return;
  try { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); SOFT = !/[?&]cloth=1/.test(location.search) && /swiftshader|llvmpipe|softpipe|basic render/i.test(String(x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL))); } catch (_) { SOFT = false; }
  if (SOFT) ON.value = 0;
}
const ON = { value: 1 }; onShade((on) => { ON.value = on && !SOFT ? 1 : 0; });   // 車線、羅紋、織紋：跟著新受光一起開關（手機太慢降到第 2 階、關燈模式就不畫）
export function clothUniforms(T) {
  const C = T.cloth;
  const seam = (x) => new THREE.Vector2(C.neck.y - C.pit.y, C.pit.x - x).normalize().multiplyScalar(T.k), a = seam(C.sh.x + 0.012 / T.k), b = seam(C.neck.x);   // 袖子接縫：a＝一般、b＝連肩袖
  return { uSeam: { value: new THREE.Vector4(a.x, a.y, b.x, b.y) }, uFold: ON, uPit: { value: new THREE.Vector4(C.pit.x, C.pit.y, C.neck.x, C.neck.y) }, uCk: { value: T.k },
    uKit: { value: new THREE.Vector4(0, 0, 0, 0) }, uCuffC: { value: new THREE.Color() } };   // uKit：x 0 照舊／1 新花樣、y 1＝連肩袖、z 領口前面 V 多深、w 袖口多寬
}
export const CLOTH_HEAD = `uniform float uFold, uCk; uniform vec3 uCuffC; uniform vec4 uSeam; uniform vec4 uPit, uKit; varying vec4 vCl;
float gRib = 0.0;
float ln(float d, float w) { float f = fwidth(d) * 0.75; return (1.0 - smoothstep(w - f, w + f, abs(d))) * min(1.0, w / max(f, 1e-5) * 1.2); }
`;
// ---------- 護膝、襪子、袖套（12-26 第二步） ----------
// 同一個著色程式，照種類畫：0 護膝（前面一塊軟墊、上下鬆緊帶）、1 襪子（直的羅紋、襪口）、2 袖套／護肘／護踝（上下收邊、內側一條車線）、3 不畫（雪靴、膠帶）
//   顏色都照原本的，只多明暗；4～5.3 公尺慢慢淡掉（再遠的人換成併好的模型，本來就沒有這些）；省電時跟車線一起關
export const gearUniforms = (k, m) => ({ uGk: { value: k }, uGm: { value: m }, uFold: ON });
export const GEAR_HEAD = 'uniform float uGk, uGm, uFold; varying vec2 vGd; vec2 gDH = vec2(0.0);\nfloat gLn(float d, float w) { float f = fwidth(d) * 0.75; return (1.0 - smoothstep(w - f, w + f, abs(d))) * min(1.0, w / max(f, 1e-5) * 1.2); }\n';
export const GEAR_COLOR = `
  float gFar = uFold > 0.5 && uGk < 2.5 ? 1.0 - smoothstep(4.0, 5.3, vViewPosition.z) : 0.0;
  if (gFar > 0.0) {
    float a = atan(vGd.x, vGd.y), y0 = (vGy - uLo) * uGm, y1 = (uHi - vGy) * uGm, e = min(y0, y1), H = y0 + y1, dk = 0.0, lt = 0.0;
    vec2 da = vec2(dFdx(a), dFdy(a)), dy = vec2(dFdx(y0), dFdy(y0)); da -= floor(da / 6.283185 + 0.5) * 6.283185;
    float ph = uGk > 0.5 && uGk < 1.5 ? a * 40.0 : y0 * 1500.0, amt = 0.0; vec2 dp = uGk > 0.5 && uGk < 1.5 ? da * 40.0 : dy * 1500.0;   /* 織紋：襪子直的、護膝橫的 */
    if (uGk < 0.5) { vec2 q2 = vec2(a / 0.98, (y0 / H - 0.5) / 0.35); float q = length(q2), pad = 1.0 - smoothstep(0.95, 1.0, q);
      dk += 0.42 * gLn((q - 1.0) * H * 0.35, 0.0016); lt += 0.10 * pad * (1.0 - q * q); vec2 dq = (q2.x * da / 0.98 + q2.y * dy / (H * 0.35)) / max(q, 0.05); gDH -= pad * 0.012 * smoothstep(0.35, 1.0, q) * dq;
      amt = (1.0 - pad) * 0.6; dk += 0.35 * gLn(e - 0.013, 0.0010); }
    else if (uGk < 1.5) { amt = 1.0; dk += 0.32 * gLn(y1 - 0.026, 0.0011); lt += 0.05 * (1.0 - smoothstep(0.024, 0.026, y1)); }
    else { dk += 0.36 * gLn(e - 0.011, 0.0010) + 0.26 * gLn((3.14159 - abs(a)) * 0.045, 0.0009); }
    amt *= 1.0 - smoothstep(0.8, 2.2, length(dp)); dk += amt * 0.07 * (0.5 - 0.5 * cos(ph)); gDH += amt * 0.00045 * sin(ph) * dp;
    diffuseColor.rgb = diffuseColor.rgb * (1.0 - min(0.75, dk) * gFar) + lt * gFar * (0.10 + 0.25 * diffuseColor.rgb); gDH *= gFar;
  }
`;
export const GEAR_NORMAL = `
  if (gFar > 0.0) { vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), rX = cross(sY, normal), rY = cross(normal, sX); float dt = dot(sX, rX);
    normal = normalize(abs(dt) * normal - sign(dt) * (gDH.x * rX + gDH.y * rY)); }
`;
// 在貼圖顏色算完之後：dUv、gx、gy（身體那塊的貼圖位置）已經有了
export const CLOTH_COLOR = `
  vec3 cP = vec3(abs(vTp.x), vTp.yz); vec2 cX = cP.xy - uPit.xy; float cE = dot(cX, uKit.y > 0.5 ? uSeam.zw : uSeam.xy);   /* 離袖子接縫幾公尺（正的＝袖子） */
  if (vTt > 0.9 && cX.y * uCk < -0.06) cE = -1.0;   /* 腋下以下、不是手臂的布：不是袖子（女生的下擺比肩線寬，以前腰側會多一條弧線） */
  if (uKit.x > 0.5) {
    float isArm = smoothstep(-0.0012, 0.0012, cE); diffuseColor.rgb = mix(diffuseColor.rgb, uSlv, isArm);   /* 袖子單色，花紋和字不會畫到袖子上 */
    float cuff = 1.0 - smoothstep(uKit.w - 0.001, uKit.w + 0.001, vCl.y); diffuseColor.rgb = mix(diffuseColor.rgb, uCuffC, cuff);
    float cw = 0.021 + (vTp.z > 0.0 ? uKit.z * max(0.0, 1.0 - abs(vTp.x) * uCk / 0.055) : 0.0), neck = 1.0 - smoothstep(cw - 0.0008, cw + 0.0008, vCl.x); diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, neck);
    { float fine = uFold * (1.0 - smoothstep(5.5, 7.0, vViewPosition.z)); gRib = neck * fine;   /* 車線、虛線、羅紋 */
    float sm = fine * max(ln(cE, 0.0011) * (1.0 - neck), max(ln(vCl.x - cw, 0.0011), ln(vCl.y - uKit.w, 0.0011)));
    diffuseColor.rgb *= 1.0 - 0.5 * sm;
    float dash = fine * step(0.35, fract((abs(vTp.x) + abs(vTp.z)) * uCk / 0.0055)), sh2 = max(ln(vCl.z - 0.019, 0.0009), ln(vCl.z - 0.024, 0.0009)) * (1.0 - isArm) + ln(cE + 0.006, 0.0008) * step(cw + 0.004, vCl.x);
    diffuseColor.rgb *= 1.0 - 0.34 * min(1.0, sh2) * dash;
    diffuseColor.rgb *= 1.0 - fine * 0.22 * (1.0 - smoothstep(0.0, 0.007, abs(cE))) * (1.0 - neck) - fine * 0.18 * (1.0 - smoothstep(0.0, 0.006, abs(vCl.x - cw))); }
  }
  if (vCl.w > 0.5) diffuseColor.rgb *= vec3(0.30, 0.29, 0.34);   /* 衣服裡面 */
`;
// 領口的羅紋：改受光的方向（跟 three 的凹凸貼圖同一個算法）
export const CLOTH_NORMAL = `
  { float rb = atan(vTp.x, vTp.z) * 95.0, rw = fwidth(rb); vec2 dH = vec2(dFdx(rb), dFdy(rb)); vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);   /* 斜度要在「條件」外面算，不然領口邊上會有黑點 */
    if (gRib > 0.0) { dH *= cos(rb) * 0.0006 * gRib * (1.0 - smoothstep(0.8, 2.0, rw)); vec3 rX = cross(sY, normal), rY = cross(normal, sX); float dt = dot(sX, rX); if (abs(dt) > 1e-12) normal = normalize(abs(dt) * normal - sign(dt) * (dH.x * rX + dH.y * rY)); } }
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
// 球褲的布：褲頭鬆緊帶、褲口兩道車線；皺摺不畫（使用者 12-26「褲子皺褶還是很多啊」）（每一件球褲都疊這一層，底下的顏色和線條不變）
export function shortsCloth(g, W, H) {
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, H * 0.115, W, H * 0.012); for (const v of [0.925, 0.95]) for (let x = 0; x < W; x += W / 170) g.fillRect(x, H * v, W / 280, Math.max(1, H * 0.006));
}
export function shortsNo(g, W, H, no, col) { g.save(); g.scale(W / 1.0, H / 0.34); g.globalAlpha = 0.93; drawNo(g, no, 0.626, 0.245, 0.057, col, null); g.restore(); }   // 號碼在左腿前面
export function drawKitShorts(g, W, H, L) {
  const K = C[L.kit], o = L.kit === 'orange', acc = o ? K.body : '#F3F5F8'; g.fillStyle = L.shorts; g.fillRect(0, 0, W, H);
  for (const c of [0, 0.5, 1]) poly(g, W, H, acc, [c - 0.022, 0.0, c + 0.022, 0.0, c + 0.026, 0.55, c + 0.046, 1.1, c - 0.046, 1.1, c - 0.026, 0.55]);
  shortsCloth(g, W, H);
  shortsNo(g, W, H, L.no, '#F5F3EE');
}
// 布料參數：橘隊、白隊是連肩的深色袖子；其他（自己設計的、買的、球隊的）袖子、領口照原本的顏色，只是接縫、領口畫整齊
export function setKitUniforms(U, L) {
  const K = C[L.kit]; U.uKit.value.set(1, K ? 1 : 0, 0, 0.02);
  if (K) { U.uSlv.value.set(K.dark); U.uCuffC.value.set(K.body); U.uTrim.value.set(K.dark); U.uSide.value = -1; } else U.uCuffC.value.copy(U.uSlv.value);
  
}
