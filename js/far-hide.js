// 12-30 使用者「不想變不清楚又想要不會燙」：手機上 5.5 公尺外的人，只拿掉看不到的三角形，看得到的一片都不少
//   球衣裡層、藏在別的髮片底下的頭髮、被頭髮蓋住的頭皮。都是手機自己算一次、大家共用，不用多下載
import * as THREE from 'three';

// 球衣有裡外兩層：裡層只有從下擺、袖口、領口、無袖的袖洞看進去才看得到。離下擺 20 公分有一片擋著（hemPlug），再上面從哪裡都看不到
export function hideCloth(geo, src) {
  const a = geo.attributes, cl = a.cl, eg = a.edge; if (!cl) return src;
  const hid = (i) => cl.getW(i) > 0.5 && cl.getZ(i) > 0.22 && cl.getY(i) > 0.09 && cl.getX(i) > 0.07 && !(eg && eg.getX(i) < 0.09);
  const out = new Uint32Array(src.length); let n = 0;
  for (let t = 0; t < src.length; t += 3) { const x = src[t], y = src[t + 1], z = src[t + 2]; if (hid(x) && hid(y) && hid(z)) continue; out[n++] = x; out[n++] = y; out[n++] = z; }
  return out.slice(0, n);
}

// 簡化時一起看：形狀、現在這個姿勢的形狀（彎手彎腳的地方才不會少掉）、貼圖位置（花紋、號碼不歪）、明暗的方向
//   5.5 公尺外手機上一個點大約 1 公分，中距離差 6 公釐、8.5 公尺外差 1 公分，都不到一個點
export function farAttrs(S, geo, o, src) {
  const a = geo.attributes, n = a.position.count, pos = new Float32Array(n * 3), use = new Uint8Array(n); for (let i = 0; i < src.length; i++) use[src[i]] = 1;
  for (let i = 0; i < n; i++) if (use[i]) { pos[i * 3] = a.position.getX(i); pos[i * 3 + 1] = a.position.getY(i); pos[i * 3 + 2] = a.position.getZ(i); } else { const j = src[0]; pos[i * 3] = a.position.getX(j); pos[i * 3 + 1] = a.position.getY(j); pos[i * 3 + 2] = a.position.getZ(j); }
  const m = S.getScale(pos, 3) * Math.cbrt(Math.abs(o.matrixWorld.determinant()) || 1), sk = o.isSkinnedMesh && a.skinIndex && o.skeleton, cl = a.cl, K = (sk ? 8 : 5) + (cl ? 4 : 0), A = new Float32Array(n * K), w = 1 / m, W = [0.015 * w, 0.015 * w, 0.015 * w, 0.6 * w, 0.6 * w];
  if (sk) W.push(w, w, w); if (cl) W.push(0.7 * w, 0.7 * w, 0.7 * w, 0.1 * w);   // 球衣：離領口、袖口、下擺多遠（滾邊、車線照這個畫），和裡層還是外層（混在一起會冒出灰的、黑的一塊）
  const B = sk && sk.boneMatrices, v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { if (!use[i]) continue; const k = i * K; A[k] = a.normal.getX(i); A[k + 1] = a.normal.getY(i); A[k + 2] = a.normal.getZ(i); if (a.uv) { A[k + 3] = a.uv.getX(i); A[k + 4] = a.uv.getY(i); }
    if (cl) for (let q = 0; q < 4; q++) A[k + K - 4 + q] = cl.getComponent(i, q);
    if (sk) { v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(o.bindMatrix); let x = 0, y = 0, z = 0; for (let q = 0; q < 4; q++) { const s = a.skinWeight.getComponent(i, q); if (!s) continue; const b = a.skinIndex.getComponent(i, q) * 16; x += s * (B[b] * v.x + B[b + 4] * v.y + B[b + 8] * v.z + B[b + 12]); y += s * (B[b + 1] * v.x + B[b + 5] * v.y + B[b + 9] * v.z + B[b + 13]); z += s * (B[b + 2] * v.x + B[b + 6] * v.y + B[b + 10] * v.z + B[b + 14]); } A[k + 5] = x; A[k + 6] = y; A[k + 7] = z; } }
  if (sk) { const j = src[0] * K; for (let i = 0; i < n; i++) if (!use[i]) for (let q = 5; q < 8; q++) A[i * K + q] = A[j + q]; }
  return { pos, A, K, W, m };
}
export const farSlim = (S, f, ix, err) => { S.useExperimentalFeatures = true; return S.simplifyWithAttributes(ix, f.pos, 3, f.A, f.K, f.W, null, 0, err / f.m, ['Sparse']); };

// 頭：從 34 個方向各看一次，哪個方向都被擋住（而且離最外面那層超過 EPS）的三角形不要
const N = 112, EPS = 0.004, DIR = [];
for (const [el, n, o] of [[-28, 10, 0], [8, 12, 0.5], [42, 9, 0], [80, 3, 0.5]]) for (let i = 0; i < n; i++) { const a = (i + o) / n * Math.PI * 2, e = el * Math.PI / 180; DIR.push([Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]); }
// parts：[{ geo, m 位置換到頭的座標, ds 兩面都畫, occ 擋得住別人, keep 不能刪 }]；k＝一公尺是幾單位。回傳每件留下來的三角形清單
export function* headSteps(parts, k = 1) {
  let nv = 0; for (const p of parts) { p.n = p.geo.attributes.position.count; p.at = nv; nv += p.n; }
  const P = new Float32Array(nv * 3), v = new THREE.Vector3(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let work = 0;
  for (const p of parts) { const a = p.geo.attributes.position, ix = p.geo.index.array, use = new Uint8Array(p.n); for (let i = 0; i < p.geo.index.count; i++) use[ix[i]] = 1; p.see = new Uint8Array(p.geo.index.count / 3); p.flip = p.m.determinant() < 0;
    for (let i = 0; i < p.n; i++) { if (!use[i]) continue; v.fromBufferAttribute(a, i).applyMatrix4(p.m); P[(p.at + i) * 3] = v.x; P[(p.at + i) * 3 + 1] = v.y; P[(p.at + i) * 3 + 2] = v.z; if (p.occ) { const q = [v.x, v.y, v.z]; for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], q[c]); hi[c] = Math.max(hi[c], q[c]); } } } yield; }
  const C = lo.map((x, i) => (x + hi[i]) / 2), rad = Math.hypot(...lo.map((x, i) => hi[i] - x)) / 2 * 1.01, S = N / 2 / rad, Z = new Float32Array(N * N), Q = new Float32Array(nv * 3), eps = EPS * k;
  for (const d of DIR) {
    const h = Math.hypot(d[0], d[2]), rx = d[2] / h, rz = -d[0] / h, ux = -d[1] * d[0] / h, uy = h, uz = -d[1] * d[2] / h;   // 右、上、看過去的方向
    for (let i = 0; i < nv; i++) { const x = P[i * 3] - C[0], y = P[i * 3 + 1] - C[1], z = P[i * 3 + 2] - C[2]; Q[i * 3] = (x * rx + z * rz) * S + N / 2; Q[i * 3 + 1] = (x * ux + y * uy + z * uz) * S + N / 2; Q[i * 3 + 2] = x * d[0] + y * d[1] + z * d[2]; }   // 第三個：越大離眼睛越近
    Z.fill(-1e9);
    for (let pass = 0; pass < 2; pass++) for (const p of parts) {
      if (!pass && !p.occ) continue; const ix = p.geo.index.array, m = p.geo.index.count;
      for (let t = 0; t < m; t += 3) {
        if (pass && p.see[t / 3]) continue;
        const a = (p.at + ix[t]) * 3, b = (p.at + ix[t + 1]) * 3, c = (p.at + ix[t + 2]) * 3, ax = Q[a], ay = Q[a + 1], bx = Q[b], by = Q[b + 1], cx = Q[c], cy = Q[c + 1], ar = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (!p.ds && (p.flip ? -ar : ar) <= 0) continue; const az = Q[a + 2], bz = Q[b + 2], cz = Q[c + 2];
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(N - 1, Math.floor(Math.max(ay, by, cy) - 0.5)), iv = 1 / ar; let hit = 0;
        if (Math.abs(ar) > 1e-9) for (let y = y0; y <= y1 && !hit; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5, w1 = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) * iv, w2 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) * iv; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
          const z = az + (bz - az) * w1 + (cz - az) * w2, q = y * N + x; if (!pass) { if (z > Z[q]) Z[q] = z; } else if (z > Z[q] - eps) { hit = 1; break; }
        }
        if (pass && !hit) for (const o of [a, b, c]) { const x = Q[o] | 0, y = Q[o + 1] | 0; if (x >= 0 && y >= 0 && x < N && y < N && Q[o + 2] > Z[y * N + x] - eps) { hit = 1; break; } }   // 比一格還小的：看三個角
        if (pass && hit) p.see[t / 3] = 1;
        if ((++work & 511) === 0) yield;
      }
    }
  }
  return parts.map((p) => { const ix = p.geo.index.array, m = p.geo.index.count; let n = 0; const out = new Uint32Array(m); for (let t = 0; t < m; t += 3) if (p.keep || p.see[t / 3]) { out[n++] = ix[t]; out[n++] = ix[t + 1]; out[n++] = ix[t + 2]; } return out.slice(0, n); });
}

// 同一份點、換一份三角形清單
export function sameVerts(geo, ix) {
  const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  for (const k in geo.morphAttributes) g.morphAttributes[k] = geo.morphAttributes[k]; g.morphTargetsRelative = geo.morphTargetsRelative;
  g.setIndex(new THREE.BufferAttribute(geo.attributes.position.count < 65536 ? new Uint16Array(ix) : ix, 1)); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; g.userData = geo.userData; return g;
}

// 每張畫面、每個遠處的人叫一次。hair＝[頭髮網格]、skin＝臉皮網格；lodOf＝這個距離該用的模型（還沒算好回傳 null）
//   還沒算好回傳 null（照舊畫）；算好回傳 Map(網格 → 模型)。一張畫面最多花 ms 毫秒，全隊一次只算一個人的
const DONE = new Map(), WHO = new WeakMap(); let JOB = null, jAt = -1, jUse = -1;
const QS = new URLSearchParams(typeof location !== 'undefined' ? location.search : ''), TEST = QS.get('farhide') === 'test', Q0 = (k, d) => +(TEST && QS.get(k) || d);   // 只有量測時才看網址
// e2、e3：中距離、遠距離可以差幾公尺；far：幾公尺外用遠的那份
export const HIDE = { on: true, ms: 1.2, idle: false, e2: Q0('e2', 0.006), e3: Q0('e3', 0.010), far: Q0('fd', 8.5), test: TEST, n: 0, t: 0, was: 0, now: 0 };   // ms＝一張畫面最多算幾毫秒（0＝先不算）、idle＝現在有空（載入中、死球、等發球），兩個都由 02-render-setup 每張設定；test＝量測用：新舊兩份都做，同一瞬間可以切；n 算過幾種頭、t 共花幾毫秒、was／now 三角形前後
// pre＝先算起來放（有空時把別的距離要用的也算好）：算好回傳 true，不動這個人現在畫的
export function headHide(root, hair, skin, lodOf, frame, pre = false) {
  if (!HIDE.on || !hair.length) return null;
  const W = pre ? null : WHO.get(root);   // 27-01-02 跟上一張一樣（同樣的頭髮、同樣的簡化模型）：直接用，不用每張拼一長串編號來比
  if (W && W.hair === hair && W.skin === skin && DONE.get(W.key) === W.E) { let same = !skin || skin.geometry === W.g[hair.length]; for (let i = 0; same && i < hair.length; i++) same = lodOf(hair[i]) === W.g[i]; if (same) { W.E.at = frame; return W.map; } }
  let key = '', geos = []; for (const o of skin ? [...hair, skin] : hair) { const g = o === skin ? o.geometry : lodOf(o); if (!g || !g.index) return null; geos.push(g); key += g.id + '|'; }
  const E = DONE.get(key); if (E) { E.at = frame; if (pre) return true; let w = WHO.get(root); if (!w || w.E !== E || w.hair !== hair || w.skin !== skin) { w = { E, hair, skin, key, g: geos, map: new Map([...hair, ...(skin ? [skin] : [])].map((o, i) => [o, E.geos[i]])) }; WHO.set(root, w); } return w.map; }
  if (!(HIDE.ms > 0)) { if (JOB) jAt = frame; return null; }   // 來回球中不算，做到一半的留著，死球再接著做
  if (jUse === frame) return null; if (JOB && frame - jAt > 60) JOB = null;   // 在算的那個人走掉了
  if (!JOB) { const L = skin ? [...hair, skin] : hair, base = skin || L[0], I = new THREE.Matrix4().copy(base.matrixWorld).invert(), k = 1 / Math.cbrt(Math.abs(base.matrixWorld.determinant()) || 1);
    JOB = { key, geos, it: headSteps(L.map((o, i) => ({ geo: geos[i], m: new THREE.Matrix4().multiplyMatrices(I, o.matrixWorld), ds: o.material.side === THREE.DoubleSide, occ: !o.material.transparent && !o.userData.tail, keep: o.material.transparent || !!o.userData.tail })), k) }; }
  if (JOB.key !== key) return null; jAt = jUse = frame; const t0 = performance.now(); let x; do x = JOB.it.next(); while (!x.done && performance.now() - t0 < HIDE.ms); HIDE.t += performance.now() - t0;
  if (!x.done) return null; HIDE.n++; x.value.forEach((ix, i) => { HIDE.was += JOB.geos[i].index.count / 3; HIDE.now += ix.length / 3; });
  DONE.set(key, { at: frame, geos: JOB.geos.map((g, i) => (x.value[i].length === g.index.count ? g : sameVerts(g, x.value[i]))), src: JOB.geos }); JOB = null;
  if (DONE.size > 40) for (const [q, e] of DONE) if (frame - e.at > 1800) { e.geos.forEach((g, i) => { if (g !== e.src[i]) g.dispose(); }); DONE.delete(q); }
  return null;
}
