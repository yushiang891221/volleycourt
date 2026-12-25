// 12-25 使用者「繼續把安卓 6 對 6 拉到 50 張」：遠處的人身體、短褲、鞋（或赤腳）、護膝襪子各自一筆畫圖指令，手機處理器光是準備每一筆就很花時間
//   → 5.5 m 外（本來就換簡化模型的人）畫的那一下換成併好的一件，畫完馬上換回；點的位置、骨架、顏色、貼圖、打光都照原本的算，畫面不變
//   球衣（會飄、背號）、頭、頭髮不併。近處的人、第一人稱自己的身體不動
import * as THREE from 'three';
const MAX = 8, WHITE = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })();
const NAMES = new Set(['Human', 'shorts', 'shoes', 'feet']);   // 其他只收 clipToon 做的護具、襪子（material.userData.clip）
export function mergedMat(ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, map: WHITE, side: THREE.DoubleSide }), U = m.userData.mg = { pal: { value: new Float32Array(MAX * 3) }, kind: { value: new Float32Array(MAX * 3) }, mapB: { value: WHITE } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = U.pal; sh.uniforms.uKind = U.kind; sh.uniforms.uMapB = U.mapB;
    sh.vertexShader = `attribute float aP;\nattribute vec2 aC;\nuniform vec3 uPal[${MAX}], uKind[${MAX}];\nvarying vec3 vCol, vK;\nvarying vec2 vC;\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { int mp = int(aP + 0.5); vCol = uPal[mp]; vK = uKind[mp]; vC = aC; }');
    // vK：用第一張貼圖、用第二張、兩面都畫（短褲）；vC：離護具上下邊界多遠，超出去的不畫
    sh.fragmentShader = 'uniform sampler2D uMapB;\nvarying vec3 vCol, vK;\nvarying vec2 vC;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (min(vC.x, vC.y) < 0.0 || (!gl_FrontFacing && vK.z < 0.5)) discard;')
      .replace('#include <map_fragment>', 'vec4 mA = texture2D(map, vMapUv), mB = texture2D(uMapB, vMapUv); diffuseColor.rgb *= vCol; diffuseColor *= vK.x > 0.5 ? mA : vK.y > 0.5 ? mB : vec4(1.0);');
  };
  m.customProgramCacheKey = () => 'farMerge'; return m;
}
const plainMap = (t) => !t || (t.channel === 0 && t.offset.x === 0 && t.offset.y === 0 && t.repeat.x === 1 && t.repeat.y === 1 && t.rotation === 0);
// 這個人身上可以併的零件（身體一定排第一）；第一人稱換過材質的人整個不併
export function mergeList(H) {
  const out = [];
  for (const o of H.parent.children) {
    const m = o.material; if (!o.isSkinnedMesh || o.userData.of || o.userData.kind || Array.isArray(m)) continue; if (m.userData.fpcOrig) return [];
    if (!m.isMeshToonMaterial || m.transparent || m.alphaTest > 0 || m.vertexColors || o.skeleton !== H.skeleton || !o.bindMatrix.equals(H.bindMatrix) || !plainMap(m.map)) continue;
    if (!NAMES.has(o.name) && !m.userData.clip) continue; if (o === H) out.unshift(o); else out.push(o);
  }
  return out[0] === H ? out : [];
}
const reader = (a, k) => {   // 一次拿一個點的 k 個數字（壓縮過的格式也還原）
  if (!a.isInterleavedBufferAttribute && !a.normalized) { const s = a.array, n = a.itemSize; return (i, out, o) => { for (let c = 0; c < k; c++) out[o + c] = s[i * n + c]; }; }
  const f = ['getX', 'getY', 'getZ', 'getW']; return (i, out, o) => { for (let c = 0; c < k; c++) out[o + c] = a[f[c]](i); };
};
// parts：[{ geo, clip }]，照順序是第幾件。只留三角形用到的點；整個落在護具邊界外的三角形不要
export function mergeGeo(parts) {
  const maps = [], idx = []; let n = 0, ni = 0;
  for (const { geo, clip } of parts) {
    const ix = geo.index, cnt = ix ? ix.count : geo.attributes.position.count, at = new Int32Array(geo.attributes.position.count).fill(-1), used = [], tri = [], gy = clip && geo.attributes.gy, get = ix ? (i) => ix.array[i] : (i) => i;
    for (let i = 0; i + 2 < cnt; i += 3) {
      const t = [get(i), get(i + 1), get(i + 2)];
      if (gy) { const y = t.map((v) => gy.array[v]); if (Math.max(...y) < clip.lo || Math.min(...y) > clip.hi) continue; }
      for (const v of t) { if (at[v] < 0) { at[v] = n + used.length; used.push(v); } tri.push(at[v]); }
    }
    maps.push(used); idx.push(tri); n += used.length; ni += tri.length;
  }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), A = new Uint8Array(n), C = new Float32Array(n * 2).fill(1), I = n < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  let o = 0, q = 0;
  parts.forEach(({ geo, clip }, k) => {
    const g = geo.attributes, rp = reader(g.position, 3), rn = reader(g.normal, 3), ru = g.uv && reader(g.uv, 2), ri = reader(g.skinIndex, 4), rw = reader(g.skinWeight, 4);
    for (const v of maps[k]) { rp(v, P, o * 3); rn(v, N, o * 3); if (ru) ru(v, UV, o * 2); ri(v, SI, o * 4); rw(v, SW, o * 4); A[o] = k; if (clip) { const y = g.gy.array[v]; C[o * 2] = y - clip.lo; C[o * 2 + 1] = clip.hi - y; } o++; }
    I.set(idx[k], q); q += idx[k].length;
  });
  const out = new THREE.BufferGeometry(), B = THREE.BufferAttribute;
  out.setAttribute('position', new B(P, 3)); out.setAttribute('normal', new B(N, 3)); out.setAttribute('uv', new B(UV, 2)); out.setAttribute('skinIndex', new B(SI, 4)); out.setAttribute('skinWeight', new B(SW, 4)); out.setAttribute('aP', new B(A, 1)); out.setAttribute('aC', new B(C, 2)); out.setIndex(new B(I, 1));
  return out;
}
// 顏色、貼圖照這個人的零件填；貼圖超過兩張（不會發生）回傳 false＝不併
export function fillMat(m, list) {
  const U = m.userData.mg, P = U.pal.value, K = U.kind.value; let a = null, b = null;
  for (let i = 0; i < list.length; i++) {
    const s = list[i].material, t = s.map; P[i * 3] = s.color.r; P[i * 3 + 1] = s.color.g; P[i * 3 + 2] = s.color.b;
    let ka = 0, kb = 0; if (t) { if (!a || a === t) { a = t; ka = 1; } else if (!b || b === t) { b = t; kb = 1; } else return false; }
    K[i * 3] = ka; K[i * 3 + 1] = kb; K[i * 3 + 2] = s.side === THREE.DoubleSide ? 1 : 0;
  }
  m.map = a || WHITE; U.mapB.value = b || WHITE; return true;
}
const GEO = new Map(); let tick = 0, lastBuild = -99;   // 同樣的身體、褲子、護具大家共用一份
const ST = new WeakMap();
export const mergeStats = { builds: 0, ms: 0 };
// 每張畫面、每個遠處的人叫一次。lodOf(零件)＝這個距離該用的模型（還沒算好回傳 null）；mk＝做材質。回傳 { list, geo, mat }，還沒準備好回傳 null
export function farMerge(H, lodOf, mk, frame) {
  let S = ST.get(H); const kids = H.parent.children.length;
  if (!S) ST.set(H, S = { all: [], n: -1, at: 0, mat: null, sig: '' });
  if (S.n !== kids || frame - S.at > 60) { S.all = mergeList(H); S.n = kids; S.at = frame; S.sig = ''; S.res = null; }   // 零件有加減、每 60 張重新認一次（換材質）
  if (S.all.length < 2) return null;
  if (S.res && S.sig) {   // 跟上一張一樣（同樣的零件、同樣的簡化模型）：直接用
    let same = true; for (let i = 0; i < S.all.length; i++) { const o = S.all[i], g = o.visible ? lodOf(o) : null; if (g !== S.was[i]) { same = false; break; } }
    if (same) { S.E.at = frame; return S.res; }
  }
  let key = '', nv = 0; for (const o of S.all) { if (!o.visible) continue; const g = lodOf(o); if (!g) return null; key += g.id + (o.material.userData.clip ? 'c' + o.material.userData.clip.lo + ',' + o.material.userData.clip.hi : '') + '|'; nv++; }
  if (nv < 2 || nv > MAX || !H.visible) return null;
  let E = GEO.get(key);
  if (!E) {
    if (frame - lastBuild < 6) return null; lastBuild = frame;   // 一次只併一份、隔幾張再下一份，不會擠在同一張
    const t0 = performance.now(), L = S.all.filter((o) => o.visible); E = { geo: mergeGeo(L.map((o) => ({ geo: lodOf(o), clip: o.material.userData.clip }))), at: frame }; GEO.set(key, E); mergeStats.builds++; mergeStats.ms = Math.max(mergeStats.ms, performance.now() - t0);
    if (GEO.size > 48) for (const [k, x] of GEO) if (frame - x.at > 1800) { x.geo.dispose(); GEO.delete(k); }
  }
  E.at = frame;
  if (S.sig !== key) { S.list = S.all.filter((o) => o.visible); S.mat ||= mk(); if (!fillMat(S.mat, S.list)) { S.all = []; return null; } S.sig = key; }
  S.E = E; S.was = S.all.map((o) => (o.visible ? lodOf(o) : null)); return (S.res = { list: S.list, geo: E.geo, mat: S.mat });
}
