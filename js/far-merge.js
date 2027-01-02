// 12-25 使用者「繼續把安卓 6 對 6 拉到 50 張」：遠處的人身體、短褲、鞋（或赤腳）、護膝襪子各自一筆畫圖指令，手機處理器光是準備每一筆就很花時間
//   → 5.5 m 外（本來就換簡化模型的人）畫的那一下換成併好的一件，畫完馬上換回；點的位置、骨架、顏色、貼圖、打光都照原本的算，畫面不變
//   球衣（會飄、背號）、頭、頭髮不併。近處的人、第一人稱自己的身體不動
import * as THREE from 'three';
import { HIDE } from './far-hide.js';
const MAX = 8, WHITE = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })();
const NAMES = new Set(['Human', 'shorts', 'shoes', 'feet']);   // 其他只收 clipToon 做的護具、襪子（material.userData.clip）
export function mergedMat(ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, map: WHITE }), U = m.userData.mg = { pal: { value: new Float32Array(MAX * 3) }, kind: { value: new Float32Array(MAX * 3) }, mapB: { value: WHITE } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = U.pal; sh.uniforms.uKind = U.kind; sh.uniforms.uMapB = U.mapB;
    sh.vertexShader = `attribute float aP;\nattribute vec2 aC;\nuniform vec3 uPal[${MAX}], uKind[${MAX}];\nvarying vec3 vCol, vK;\nvarying vec2 vC;\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { int mp = int(aP + 0.5); vCol = uPal[mp]; vK = uKind[mp]; vC = aC; }');
    // 12-29 只畫正面：以前正反都送去算、再把看不到的背面丟掉；兩面都要的零件（短褲內側）併的時候多放一份反過來的（mergeGeo 的 ds）
    // vK：用第一張貼圖、用第二張、兩面都畫（短褲）；vC：離護具上下邊界多遠，超出去的不畫
    sh.fragmentShader = 'uniform sampler2D uMapB;\nvarying vec3 vCol, vK;\nvarying vec2 vC;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (min(vC.x, vC.y) < 0.0) discard;')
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
  if (!a.isInterleavedBufferAttribute && !a.normalized) { const s = a.array, n = a.itemSize; return k === 4 ? (i, out, o) => { i *= n; out[o] = s[i]; out[o + 1] = s[i + 1]; out[o + 2] = s[i + 2]; out[o + 3] = s[i + 3]; } : (i, out, o) => { i *= n; out[o] = s[i]; out[o + 1] = s[i + 1]; if (k > 2) out[o + 2] = s[i + 2]; }; }
  const f = ['getX', 'getY', 'getZ', 'getW']; return (i, out, o) => { for (let c = 0; c < k; c++) out[o + c] = a[f[c]](i); };
};
// parts：[{ geo, clip }]，照順序是第幾件。只留三角形用到的點；整個落在護具邊界外的三角形不要
//   分步做：每 yield 一次就可以停到下一張畫面再繼續
export function mergeGeo(parts) { const j = steps(parts); for (;;) { const x = j.next(); if (x.done) return x.value; } }
function* steps(parts) {
  const maps = [], idx = []; let n = 0, ni = 0;
  // 12-30 遠處的身體和護具各自簡化，膝蓋彎起來時皮膚會從護膝冒出來 → 護膝、襪子蓋著的那段腿不畫（邊緣留 1 公分半），護具再往外推半公分
  const nh = HIDE.on ? parts[0].geo.attributes.position.count : 0, under = new Uint8Array(nh); let cover = 0;
  if (nh) for (const { geo, clip } of parts) if (clip && geo.attributes.position.count === nh) { const ix = geo.index.array, gy = geo.attributes.gy.array; for (let i = 0; i < ix.length; i++) if (gy[ix[i]] > clip.lo + 0.015 && gy[ix[i]] < clip.hi - 0.015) { under[ix[i]] = 1; cover = 1; } }
  for (const { geo, clip, ds } of parts) { const hide = cover && geo === parts[0].geo;   // 第一次用到要當場併，慢手機會停一下 → 只用固定大小的陣列，不產生一堆小東西
    const ia = geo.index && geo.index.array, nv = geo.attributes.position.count, cnt = ia ? geo.index.count : nv, at = new Int32Array(nv).fill(-1), used = new Uint32Array(Math.min(nv, cnt)), tri = new Uint32Array(cnt), gy = clip ? geo.attributes.gy.array : null, lo = clip ? clip.lo : 0, hi = clip ? clip.hi : 0; let u = 0, m = 0;
    for (let i = 0; i + 2 < cnt; i += 3) {
      const a = ia ? ia[i] : i, b = ia ? ia[i + 1] : i + 1, c = ia ? ia[i + 2] : i + 2;
      if (gy) { const x = gy[a], y = gy[b], z = gy[c]; if ((x < lo && y < lo && z < lo) || (x > hi && y > hi && z > hi)) continue; }
      if (hide && under[a] && under[b] && under[c]) continue;
      if (at[a] < 0) { at[a] = n + u; used[u++] = a; } if (at[b] < 0) { at[b] = n + u; used[u++] = b; } if (at[c] < 0) { at[c] = n + u; used[u++] = c; }
      tri[m++] = at[a]; tri[m++] = at[b]; tri[m++] = at[c];
    }
    maps.push(used.subarray(0, u)); idx.push(tri.subarray(0, m)); n += u * (ds ? 2 : 1); ni += m * (ds ? 2 : 1); yield;
  }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), A = new Float32Array(n) /* 27-01-01 以前一個位元組：iPhone 的顯示晶片要 4 的倍數才能直接讀，會多轉一次；而且跟先備的分身不一樣，開打後第一次畫又重新準備 */, C = new Float32Array(n * 2).fill(1), I = n < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  let o = 0, q = 0;
  for (let k = 0; k < parts.length; k++) { const { geo, clip, ds } = parts[k], o0 = o;
    const g = geo.attributes, rp = reader(g.position, 3), rn = reader(g.normal, 3), ru = g.uv && reader(g.uv, 2), ri = reader(g.skinIndex, 4), rw = reader(g.skinWeight, 4);
    for (const v of maps[k]) { rp(v, P, o * 3); rn(v, N, o * 3); if (ru) ru(v, UV, o * 2); ri(v, SI, o * 4); rw(v, SW, o * 4); A[o] = k; if (clip) { if (HIDE.on) for (let q = 0; q < 3; q++) P[o * 3 + q] += N[o * 3 + q] * 0.005; const y = g.gy.array[v]; C[o * 2] = y - clip.lo; C[o * 2 + 1] = clip.hi - y; } o++; }
    I.set(idx[k], q); q += idx[k].length;
    if (ds) {   // 反面那一份：同樣的點、法線反過來、三角形反著排（跟「兩面都畫」算出來一樣）
      const c = o - o0, t = idx[k]; for (const [a, z] of [[P, 3], [UV, 2], [SI, 4], [SW, 4], [A, 1], [C, 2]]) a.copyWithin(o * z, o0 * z, o * z);
      for (let i = 0; i < c * 3; i++) N[o * 3 + i] = -N[o0 * 3 + i];
      for (let i = 0; i < t.length; i += 3) { I[q++] = t[i] + c; I[q++] = t[i + 2] + c; I[q++] = t[i + 1] + c; } o += c;
    }
    yield;
  }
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
    K[i * 3] = ka; K[i * 3 + 1] = kb; K[i * 3 + 2] = (list[i].name === 'Human' || list[i].name === 'feet' ? 0.25 : 0);   /* 小數 .25＝皮膚（look-shade.js 用） */
  }
  m.map = a || WHITE; U.mapB.value = b || WHITE; return true;
}
const GEO = new Map(); let JOB = null;   // 同樣的身體、褲子、護具大家共用一份
const ST = new WeakMap();
const twoSide = (o) => o.material.side === THREE.DoubleSide && !(HIDE.on && o.geometry.userData.twin);   // 12-30 球褲本來就有裡外兩層，不用再多放一份反面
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
  let key = '', nv = 0; for (const o of S.all) { if (!o.visible) continue; const g = lodOf(o); if (!g) return null; key += g.id + (twoSide(o) ? 'd' : '') + (o.material.userData.clip ? 'c' + o.material.userData.clip.lo + ',' + o.material.userData.clip.hi : '') + '|'; nv++; }
  if (nv < 2 || nv > MAX || !H.visible) return null;
  let E = GEO.get(key);
  if (!E) {
    // 還沒併過：一張畫面只做一小步（約 8～12 張做完），做好之前照舊分開畫，不會停一下
    if (JOB && JOB.at === frame) return null;
    JOB ||= { key, it: steps(S.all.filter((o) => o.visible).map((o) => ({ geo: lodOf(o), clip: o.material.userData.clip, ds: twoSide(o) }))) };
    JOB.at = frame; const x = JOB.it.next(); if (!x.done) return null;
    E = { geo: x.value, at: frame }; const k0 = JOB.key; GEO.set(k0, E); JOB = null;
    if (GEO.size > 48) for (const [k, x] of GEO) if (frame - x.at > 1800) { x.geo.dispose(); GEO.delete(k); }
    if (k0 !== key) return null;   // 做好的是別人那份
  }
  E.at = frame;
  if (S.sig !== key) { S.list = S.all.filter((o) => o.visible); S.mat ||= mk(); if (!fillMat(S.mat, S.list)) { S.all = []; return null; } S.sig = key; }
  S.E = E; S.was = S.all.map((o) => (o.visible ? lodOf(o) : null)); return (S.res = { list: S.list, geo: E.geo, mat: S.mat });
}

// ---------- 臉 ----------
// 12-28 使用者「繼續把這些做好」（安卓慢手機 6 對 6）：每張臉是 8 小片（臉皮、嘴、眼白、眼珠、反光、兩片睫毛線、眉），各自一筆 → 遠處的人併成一筆
//   一次讀 8 張小貼圖、照這一點屬於哪一片挑；半透明的片照原本的順序疊上去。遠處的臉很小，多讀幾張沒差，省的是處理器準備每一筆的時間
export function faceMat(ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, map: WHITE, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });   // 照「不透明」的順序畫（網子才不會被臉蓋掉），但疊的時候會混色
  const U = m.userData.mf = { col: { value: new Float32Array(MAX * 3) }, k: { value: new Float32Array(MAX * 4) }, t: Array.from({ length: MAX - 1 }, () => ({ value: WHITE })) };   // k：透明度低於多少不畫、兩面都畫、貼著臉皮、半透明 1／臉皮 2
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFc = U.col; sh.uniforms.uFk = U.k; U.t.forEach((x, i) => { sh.uniforms['uF' + (i + 1)] = x; });
    sh.vertexShader = `attribute float aP;\nuniform vec4 uFk[${MAX}];\nflat out int vP;\n` + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vP = int(aP + 0.5); if (uFk[vP].z > 0.5) gl_Position.z -= gl_Position.w * 5e-7;');   // 跟原本的 polygonOffset 一樣只差一點點：推太多，嘴巴裡的牙齒會穿出來
    sh.fragmentShader = `uniform vec3 uFc[${MAX}];\nuniform vec4 uFk[${MAX}];\nuniform sampler2D ${U.t.map((_, i) => 'uF' + (i + 1)).join(', ')};\nflat in int vP;\n` + sh.fragmentShader.replace('void main() {', 'void main() {\n if (!gl_FrontFacing && uFk[vP].y < 0.5) discard;')
      .replace('#include <map_fragment>', `vec4 fT = texture2D(map, vMapUv);\n${U.t.map((_, i) => `{ vec4 q = texture2D(uF${i + 1}, vMapUv); if (vP == ${i + 1}) fT = q; }`).join('\n')}
 diffuseColor.rgb *= uFc[vP]; diffuseColor *= fT; if (diffuseColor.a < uFk[vP].x) discard; if (uFk[vP].w != 1.0) diffuseColor.a = 1.0;`);
  };
  m.customProgramCacheKey = () => 'farFace'; return m;
}
const faceOk = (o) => { const m = o.material; return o.isMesh && !!o.userData.kind && !o.userData.of && m.isMeshToonMaterial && !!m.map && plainMap(m.map) && !m.vertexColors && !m.userData.fpcOrig && !/\+mk/.test(m.customProgramCacheKey()); };   // 臉上有特徵的（face-mark.js）臉皮照舊自己畫
const FGEO = new Map(), FST = new WeakMap(); let fAt = -1;
const SLIM = new WeakMap();   // 臉上每一片簡化好的三角形清單；同一種臉、眉、眼大家共用
// 還有沒簡化的就做一片、回傳 true（12-30 八片一次做，慢手機打球中會多 10 毫秒）
function slimOne(list, slim) {
  const o = list.find((x) => x.geometry.index && !SLIM.has(x.geometry)); if (!o) return false;
  let ix; try { ix = slim(o); } catch (e) { ix = o.geometry.index.array; } SLIM.set(o.geometry, ix); return true;
}
function faceGeo(list, slim) {
  const IX = list.map((o) => slim && SLIM.get(o.geometry) || o.geometry.index && o.geometry.index.array);   // 12-30 每一片先簡化（far-hide.js）
  let n = 0, ni = 0; for (const o of list) { const g = o.geometry; n += g.attributes.position.count; ni += IX[list.indexOf(o)] ? IX[list.indexOf(o)].length : g.attributes.position.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), A = new Float32Array(n) /* 同上面身體那份 */, I = new Uint16Array(ni); let o = 0, q = 0;
  list.forEach((m, k) => { const g = m.geometry, a = g.attributes, rp = reader(a.position, 3), rn = reader(a.normal, 3), ru = reader(a.uv, 2), c = a.position.count, ix = IX[k], cnt = ix ? ix.length : c;
    for (let i = 0; i < cnt; i++) I[q++] = o + (ix ? ix[i] : i);
    for (let v = 0; v < c; v++) { rp(v, P, o * 3); rn(v, N, o * 3); ru(v, UV, o * 2); A[o++] = k; } });
  const g = new THREE.BufferGeometry(), B = THREE.BufferAttribute; g.setAttribute('position', new B(P, 3)); g.setAttribute('normal', new B(N, 3)); g.setAttribute('uv', new B(UV, 2)); g.setAttribute('aP', new B(A, 1)); g.setIndex(new B(I, 1)); return g;
}
// 每張畫面、每個遠處的人叫一次。gf＝臉那一組；mk＝做材質。回傳 { list, geo, mat }（list[0] 換上去、其他藏起來），還沒準備好或不能併回傳 null
export function faceMerge(gf, mk, frame, slim = null) {
  let S = FST.get(gf); if (!S) FST.set(gf, S = { all: [], n: -1, at: 0, mat: null, sig: '' });
  if (S.n !== gf.children.length || frame - S.at > 60) { S.all = gf.children.filter(faceOk).sort((a, b) => a.renderOrder - b.renderOrder); S.n = gf.children.length; S.at = frame; S.sig = ''; }
  if (S.sig && S.slim === slim) {   // 27-01-02 跟上一張一樣（同樣幾片、同樣的模型）：直接用，不用每張拼一長串編號來比
    let same = true; for (let i = 0; i < S.all.length; i++) { const o = S.all[i]; if ((o.visible ? o.geometry : null) !== S.was[i]) { same = false; break; } }
    if (same) { S.E.at = frame; return S.res; }
  }
  let sig = slim ? 's' : '', c = 0; for (const o of S.all) if (o.visible) { sig += o.geometry.id + '|'; c++; }
  if (c < 2 || c > MAX) return null; if (sig === S.sig) { S.E.at = frame; return S.res; }
  let E = FGEO.get(sig);
  if (!E) { if (fAt === frame) return null; fAt = frame; const now = S.all.filter((o) => o.visible); if (slim && slimOne(now, slim)) return null; E = { geo: faceGeo(now, slim), at: frame }; FGEO.set(sig, E);   // 一張畫面最多做一張臉
    if (FGEO.size > 48) for (const [k, x] of FGEO) if (frame - x.at > 1800) { x.geo.dispose(); FGEO.delete(k); } }
  E.at = frame; S.mat ||= mk(); const L = S.all.filter((o) => o.visible), U = S.mat.userData.mf;
  L.forEach((o, i) => { const s = o.material; U.col.value.set([s.color.r, s.color.g, s.color.b], i * 3); U.k.value.set([s.transparent ? 0.004 : s.alphaTest || 0, s.side === THREE.DoubleSide ? 1 : 0, s.polygonOffset ? 1 : 0, s.transparent ? 1 : o.userData.kind === 'skin' ? 2 : 0], i * 4); if (i) U.t[i - 1].value = s.map; else S.mat.map = s.map; });
  for (let i = L.length; i < MAX; i++) U.t[i - 1].value = WHITE;
  S.E = E; S.sig = sig; S.slim = slim; S.was = S.all.map((o) => (o.visible ? o.geometry : null)); return (S.res = { list: L, geo: E.geo, mat: S.mat });
}
