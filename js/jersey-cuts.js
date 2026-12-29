// 新角色的袖型（2026-12-02 補回：11-24 換新角色時只做了短袖）：無袖、短袖、長袖、短版
//   assets/models/real_<性別>_cuts.glb（art/mpfb/build_real.py cuts 做的）：under＝被衣服蓋住而刪掉的皮膚、jerseyLong＝長袖球衣
//   無袖、短版＝把原本的短袖球衣裁整齊；露出來的肩膀、腰用 under 補。每個性別算一次，之後每個人物共用幾何。
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const CROP_HEM = 0.173;      // 短版：下擺比一般球衣高幾公尺（肚臍上方；12-26 一般球衣加長 5.8 公分，這裡跟著加，短版長度不變）
const HOLE = { at: 0.2, r: { m: 0.116, f: 0.1 }, down: 0.02 };   // 無袖：袖洞＝從上臂 at（幾成的位置）往外的圓柱＋圓頭，r＝半徑、down＝往下移多少（公尺）：下緣要低過腋窩，凹進去的腋窩布貼不住，舉手時皮膚會蓋到滾邊外面
const TRIM = 0.012;          // 袖洞滾邊寬（公尺）

// 骨頭編號照名字換成 to 的順序（兩個檔的骨架是同一套，順序萬一不同也不會錯）
export function remapSkin(g, from, to) {
  const at = Object.fromEntries(to.bones.map((b, i) => [b.name, i])), map = from.bones.map((b) => at[b.name] ?? 0), si = g.attributes.skinIndex;
  const A = new Uint16Array(si.count * 4); for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) A[i * 4 + k] = map[si.getComponent(i, k)];
  g.setAttribute('skinIndex', new THREE.BufferAttribute(A, 4));
}
// under 接到身體的點後面（平常不畫；要露出來時才把它的三角形加進去）。接縫上兩邊的法線取平均，看不出接縫
export function mergeUnder(Human, under) {
  remapSkin(under.geometry, under.skeleton, Human.skeleton);
  const a = Human.geometry, b = under.geometry, n = a.attributes.position.count, m = b.attributes.position.count, g = new THREE.BufferGeometry();
  for (const [k, A] of Object.entries(a.attributes)) {
    const s = A.itemSize, B = b.attributes[k], out = k === 'skinIndex' ? new Uint16Array((n + m) * s) : new Float32Array((n + m) * s);
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) out[i * s + c] = A.getComponent(i, c);
    if (B) for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) out[(n + i) * s + c] = B.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, s));
  }
  const P = g.attributes.position, N = g.attributes.normal, groups = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(P.getComponent(i, c) * 2e4)).join(',');
  for (let i = n; i < n + m; i++) { const k = key(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
  for (let i = 0; i < n; i++) groups.get(key(i))?.push(i);
  for (const ids of groups.values()) { if (ids.length < 2) continue; const v = V(0, 0, 0); for (const i of ids) v.add(V(N.getX(i), N.getY(i), N.getZ(i))); v.normalize(); for (const i of ids) N.setXYZ(i, v.x, v.y, v.z); }
  g.setIndex([...a.index.array]);
  g.userData.under = { from: n, idx: [...b.index.array].map((i) => i + n) };
  Human.geometry = g;
}
// 長袖球衣：掛在短袖球衣旁邊，先一起做完貼合、晃動、髖關節的處理，buildCuts 再把幾何拿走
export function addLong(T, mesh) {
  const J = T.parts.jersey; remapSkin(mesh.geometry, mesh.skeleton, J.skeleton);
  const o = new THREE.SkinnedMesh(mesh.geometry, J.material); o.name = 'jerseyLong'; o.bindMode = J.bindMode;
  o.position.copy(J.position); o.quaternion.copy(J.quaternion); o.scale.copy(J.scale); J.parent.add(o); o.bind(J.skeleton, J.bindMatrix); o.updateMatrixWorld(true);
  T.parts.jerseyLong = o;
}

// 沿著 f＝0 把三角形裁開，留下 f ≥ 0 的部分（新的點每個屬性照比例算）→ 邊緣是整齊的
function clipGeo(g, f) {
  const names = Object.keys(g.attributes), src = names.map((k) => g.attributes[k]), n = g.attributes.position.count, out = src.map(() => []), idx = [], made = new Map();
  const push = (get) => { src.forEach((A, j) => { const v = get(names[j], A); for (let c = 0; c < A.itemSize; c++) out[j].push(v[c]); }); return out[0].length / src[0].itemSize - 1; };
  const keep = (i) => { if (!made.has(i)) made.set(i, push((k, A) => Array.from({ length: A.itemSize }, (_, c) => A.getComponent(i, c)))); return made.get(i); };
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const mid = (a, b) => {
    const key = a < b ? a * n + b : b * n + a; if (made.has('e' + key)) return made.get('e' + key);
    if (a > b) [a, b] = [b, a];
    const t = f[a] / (f[a] - f[b]), w = new Map();
    for (const [i, q] of [[a, 1 - t], [b, t]]) for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k) * q; if (x > 0) w.set(si.getComponent(i, k), (w.get(si.getComponent(i, k)) || 0) + x); }
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0) || 1; while (top.length < 4) top.push([0, 0]);
    const v = push((k, A) => k === 'skinIndex' ? top.map((e) => e[0]) : k === 'skinWeight' ? top.map((e) => e[1] / sum) : Array.from({ length: A.itemSize }, (_, c) => A.getComponent(a, c) * (1 - t) + A.getComponent(b, c) * t));
    made.set('e' + key, v); return v;
  };
  for (let t = 0; t < g.index.count; t += 3) {
    const tri = [0, 1, 2].map((k) => g.index.getX(t + k)), poly = [];
    for (let k = 0; k < 3; k++) { const a = tri[k], b = tri[(k + 1) % 3]; if (f[a] >= 0) poly.push(keep(a)); if ((f[a] >= 0) !== (f[b] >= 0)) poly.push(mid(a, b)); }
    for (let k = 1; k + 1 < poly.length; k++) idx.push(poly[0], poly[k], poly[k + 1]);
  }
  const ng = new THREE.BufferGeometry();
  names.forEach((k, j) => ng.setAttribute(k, new THREE.BufferAttribute(k === 'skinIndex' ? new Uint16Array(out[j]) : new Float32Array(out[j]), src[j].itemSize)));
  ng.setIndex(idx); return ng;
}
const withEdge = (g, f) => { const n = g.attributes.position.count, e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = f ? f[i] : 1; g.setAttribute('edge', new THREE.BufferAttribute(e, 1)); return g; };

// 全部處理完（貼合、髖關節）之後：做出四種袖型的 { jersey, human, shorts }。T.cuts[袖型]（0 無袖、1 短袖、2 長袖、3 短版）
export async function buildCuts(T, rest = () => {}) {   // rest＝做到一半讓畫面動一下
  const { Human, jersey, shorts, jerseyLong } = T.parts, H = Human.geometry, J = jersey.geometry, k = T.k, under = H.userData.under;
  withEdge(J);
  const base = { jersey: J, human: H, shorts: shorts.geometry }; T.cuts = { 0: base, 1: base, 2: base, 3: base };
  if (!under || !jerseyLong) return;
  withEdge(jerseyLong.geometry); jerseyLong.parent.remove(jerseyLong); delete T.parts.jerseyLong;
  const pos = H.attributes.position, nor = H.attributes.normal, nH = pos.count, bones = Human.skeleton.bones.map((b) => b.name);
  const joint = (n) => V(0, 0, 0).setFromMatrixPosition(Human.skeleton.boneInverses[bones.indexOf(n)].clone().invert()).applyMatrix4(Human.bindMatrix.clone().invert());
  // 腰和背（褲頭往上 24 公分）：平常被球衣蓋住，可是下擺寬鬆，跳起來、撲球從下面看得到裡面 → 一直畫著（12-26 使用者「看衣服裡面 是不是會看到破圖 空空的 沒有身體」）
  const belly = new Uint8Array(nH), tuckIn = new Float32Array(nH); { const sp = shorts.geometry.attributes.position, si = H.attributes.skinIndex, sw = H.attributes.skinWeight; let top = -Infinity; for (let i = 0; i < sp.count; i++) top = Math.max(top, sp.getY(i));
    for (let i = under.from; i < nH; i++) { const y = (pos.getY(i) - top) * k; if (y < -0.035 || y > 0.24) continue; let w = 0; for (let c = 0; c < 4; c++) if (/^(upperarm|lowerarm|hand)/.test(bones[si.getComponent(i, c)])) w += sw.getComponent(i, c); belly[i] = w < 0.05 ? 1 : 0;
      if (belly[i]) tuckIn[i] = (0.027 + 0.018 * Math.min(1, Math.max(0, pos.getZ(i) * k / 0.05))) * (1 - sstep(0, 0.09, y)); } }   // 褲頭在球衣底下往裡縮了 2～3.6 公分（avatar-real.js clothFit）：這一圈皮膚也要跟著縮，不然會刺穿褲頭
  // 露出皮膚：depth(i)＝那一點在布底下多深（公尺，負的＝露在外面）；蓋在布底下的往裡縮，動的時候才不會刺出來
  const skin = (depth, reach, deep = 0.009, from = 0.006, to = 0.03, tuck = true) => {
    const g = new THREE.BufferGeometry(); for (const [a, A] of Object.entries(H.attributes)) g.setAttribute(a, a === 'position' ? A.clone() : A);
    const P = g.attributes.position, d = new Float32Array(nH); for (let i = under.from; i < nH; i++) { d[i] = depth(i); const s = Math.max(deep * sstep(from, to, d[i]), tuck ? tuckIn[i] : 0) / k; P.setXYZ(i, P.getX(i) - nor.getX(i) * s, P.getY(i) - nor.getY(i) * s, P.getZ(i) - nor.getZ(i) * s); }
    const idx = [...H.index.array]; for (let t = 0; t < under.idx.length; t += 3) { const q = under.idx.slice(t, t + 3); if (q.some((i) => d[i] < reach) || q.every((i) => belly[i])) idx.push(...q); }
    g.setIndex(idx); return g;
  };

  // 短袖袖子裡面的上臂：袖口往上 1 公分開始慢慢收細（最多 SLIM 成），接球兩手併攏、手臂往中間夾的時候才不會從袖子裡面刺到胸口外面（12-27）
  const SLIM = 0.36, arm = ['l', 'r'].map((s) => { const S = joint('upperarm_' + s), ax = joint('lowerarm_' + s).sub(S), L = ax.length(); ax.divideScalar(L); return { S, ax, sx: Math.sign(S.x) }; });
  const side = (x) => arm[0].sx === Math.sign(x) ? arm[0] : arm[1], armW = (A, i) => { let w = 0; for (let c = 0; c < 4; c++) if (/^(upperarm|lowerarm)/.test(bones[A.skinIndex.getComponent(i, c)])) w += A.skinWeight.getComponent(i, c); return w; };
  { const jp = J.attributes.position; for (const a of arm) a.cuff = 0; for (let i = 0; i < jp.count; i++) if (armW(J.attributes, i) > 0.5) { const p = V(jp.getX(i), jp.getY(i), jp.getZ(i)), a = side(p.x); a.cuff = Math.max(a.cuff, p.sub(a.S).dot(a.ax)); } }
  const slim = (g) => { const P = g.attributes.position; for (let i = 0; i < nH; i++) { const w = armW(H.attributes, i); if (w < 0.3) continue; const p = V(P.getX(i), P.getY(i), P.getZ(i)), a = side(p.x), q = p.clone().sub(a.S), t = q.dot(a.ax), n = SLIM * sstep(0.01, 0.045, (a.cuff - t) * k) * sstep(0.3, 0.8, w); if (n <= 0) continue; q.addScaledVector(a.ax, -t); p.addScaledVector(q, -n); P.setXYZ(i, p.x, p.y, p.z); } return g; };

  const full = slim(skin(() => 1, 0)); T.cuts[1] = { jersey: J, human: full, shorts: shorts.geometry };   // 短袖
  await rest();
  // 無袖：袖洞
  const arms = ['l', 'r'].map((s) => { const S = joint('upperarm_' + s), E = joint('lowerarm_' + s), ax = E.clone().sub(S), L = ax.length(); ax.normalize(); return { C: S.clone().addScaledVector(ax, L * HOLE.at).add(V(0, -HOLE.down / k, 0)), ax, r: HOLE.r[T.s], sx: Math.sign(S.x) }; });
  const hole = (A, i) => {   // 離袖洞邊緣幾公尺（負的＝洞裡面，要裁掉）
    const p = V(A.getX(i), A.getY(i), A.getZ(i)), a = arms[0].sx === Math.sign(p.x) ? arms[0] : arms[1], q = p.sub(a.C), t = Math.max(0, q.dot(a.ax));
    return q.addScaledVector(a.ax, -t).length() * k - a.r;
  };
  { const f = new Float32Array(J.attributes.position.count); for (let i = 0; i < f.length; i++) f[i] = hole(J.attributes.position, i);
    J.setAttribute('edge', new THREE.BufferAttribute(f, 1)); const g = clipGeo(J, f); withEdge(J);
    T.cuts[0] = { jersey: g, human: skin((i) => hole(pos, i), 0.016, 0.014, -0.004, 0.014), shorts: shorts.geometry }; }

  await rest();
  // 短版：下擺往上；褲頭原本為了收在球衣底下往裡縮，露出來時要還原
  { const jp = J.attributes.position, f = new Float32Array(jp.count); let low = Infinity; for (let i = 0; i < jp.count; i++) low = Math.min(low, jp.getY(i));
    const hem = low + CROP_HEM / k, mainArm = (i) => { let w = 0; for (let c = 0; c < 4; c++) if (/^(upperarm|lowerarm)/.test(bones[J.attributes.skinIndex.getComponent(i, c)])) w += J.attributes.skinWeight.getComponent(i, c); return w > 0.5; };
    for (let i = 0; i < jp.count; i++) f[i] = mainArm(i) ? 1 : (jp.getY(i) - hem) * k;
    const sg = shorts.geometry.clone(), sp = sg.attributes.position, back = shorts.geometry.userData.shrunk;
    if (back) for (let i = 0; i < sp.count; i++) sp.setXYZ(i, sp.getX(i) + back[i * 3], sp.getY(i) + back[i * 3 + 1], sp.getZ(i) + back[i * 3 + 2]);
    const cg = clipGeo(J, f), cl = cg.attributes.cl; if (cl) for (let i = 0; i < cl.count; i++) cl.setZ(i, cl.getZ(i) - CROP_HEM);   // 離下擺多遠：下擺變高了（車線才畫得對）
    T.cuts[3] = { jersey: cg, human: slim(skin((i) => (pos.getY(i) - hem) * k, 0.05, 0.009, 0.006, 0.03, false)), shorts: sg }; }

  await rest();
  // 長袖：蓋在袖子底下的手臂不畫（手肘彎的時候才不會刺出來）
  { const si = H.attributes.skinIndex, sw = H.attributes.skinWeight, seg = Object.fromEntries(['l', 'r'].map((s) => { const E = joint('lowerarm_' + s), d = joint('hand_' + s).sub(E); return [s, { E, d: d.clone().divideScalar(d.lengthSq()) }]; }));
    const hid = new Uint8Array(nH); for (let i = 0; i < nH; i++) {
      let b = '', w = -1; for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > w) { w = sw.getComponent(i, c); b = bones[si.getComponent(i, c)]; }
      if (/^upperarm/.test(b)) hid[i] = 1;
      else if (/^lowerarm/.test(b)) { const q = seg[b.slice(-1)]; hid[i] = V(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(q.E).dot(q.d) < 0.84 ? 1 : 0; }
    }
    const g = new THREE.BufferGeometry(); for (const [a, A] of Object.entries(full.attributes)) g.setAttribute(a, A);
    const idx = []; for (let t = 0; t < full.index.count; t += 3) { const q = [0, 1, 2].map((c) => full.index.getX(t + c)); if (!q.every((i) => hid[i])) idx.push(...q); }
    g.setIndex(idx); T.cuts[2] = { jersey: jerseyLong.geometry, human: g, shorts: shorts.geometry }; }
}
export const TRIM_W = TRIM;
