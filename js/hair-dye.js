// 頭髮第二個顏色（12-24）：1 漸層髮尾、2 臉旁挑染、3 瀏海換色、4 內層染（編號在 js/real-look.js 的 REAL_OPTIONS.dye）。
// 每個頂點先算好「染多少」（朝外那面、朝內那面各一個數），同一款髮型＋染法只算一次，大家共用；不加貼圖、不加畫圖次數。
// 沒染的人不會進來這裡，畫法跟以前完全一樣。
import * as THREE from 'three';

const clamp = (x) => Math.max(0, Math.min(1, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// 一撮一撮分開（相連的三角形算同一撮）：t＝從髮根到髮尾 0～1、rnd＝每撮一個亂數、front＝瀏海、side＝臉旁兩撮
const STRANDS = new WeakMap();
function strands(geo, box, tip) {
  if (STRANDS.has(geo)) return STRANDS.get(geo);
  const p = geo.attributes.position, uv = geo.attributes.uv, N = p.count, ix = geo.index ? geo.index.array : null, T = ix ? ix.length : N, I = (k) => (ix ? ix[k] : k);
  const par = new Int32Array(N).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, used = new Uint8Array(N), at = new Map();
  for (let i = 0; i < N; i++) { const k = Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4); if (at.has(k)) par[find(i)] = find(at.get(k)); else at.set(k, i); }
  for (let k = 0; k < T; k += 3) { const a = find(I(k)); par[find(I(k + 1))] = a; par[find(I(k + 2))] = find(a); used[I(k)] = used[I(k + 1)] = used[I(k + 2)] = 1; }
  const G = new Map(), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, H = box.max.y - box.min.y;
  for (let i = 0; i < N; i++) { if (!used[i]) continue; const a = find(i); let g = G.get(a); if (!g) G.set(a, g = { n: 0, x: 0, z: 0, y0: 1e9, y1: -1e9 }); g.n++; g.x += p.getX(i); g.z += p.getZ(i); g.y0 = Math.min(g.y0, p.getY(i)); g.y1 = Math.max(g.y1, p.getY(i)); }
  let q = 0;
  for (const g of G.values()) {
    const x = g.x / g.n - cx, z = g.z / g.n - cz, s = Math.sin((++q) * 127.1 + x * 9973) * 43758.5453, A = Math.abs(Math.atan2(x, -z) * 180 / Math.PI);
    g.rnd = s - Math.floor(s); g.front = g.y0 > box.min.y + H * 0.36 && A < 75; g.side = A > 30 && A < 100 && g.y0 < box.min.y + H * 0.3;
  }
  const S = { of: (i) => (used[i] ? G.get(find(i)) : null), t: (i, g) => (tip && uv ? uv.getY(i) : (g.y1 - p.getY(i)) / Math.max(1e-4, g.y1 - g.y0)), cx, cz, H };
  STRANDS.set(geo, S); return S;
}

const DYED = new WeakMap();   // 原本的幾何 → Map(染法 → 多一欄 hd 的幾何，其他欄共用同一份)
function dyed(geo, box, dye, tail, cap, lo, tied, tips) {
  let m = DYED.get(geo); if (!m) DYED.set(geo, m = new Map()); const key = `${dye}|${tail}|${lo.toFixed(4)}|${tied}|${tips}`; if (m.has(key)) return m.get(key);
  const p = geo.attributes.position, nm = geo.attributes.normal, S = strands(geo, box, tail !== undefined), H = S.H, a = new Float32Array(p.count * 2), y1 = box.min.y + H * 0.62, y0 = Math.min(lo + 0.01, y1 - H * 0.25), yIn = box.min.y + H * 0.42;
  for (let i = 0; i < p.count; i++) {
    const g = S.of(i); if (!g) continue; const y = p.getY(i); let o = 0, n = 0;
    if (dye === 1) o = n = tail ? sstep(0.25, 0.85, S.t(i, g)) : tips ? sstep(box.min.y + H * 0.58, box.min.y + H * 0.86, y) : g.front || tied ? 0 : 1 - sstep(y0, y1, y + (g.rnd - 0.5) * 0.02);
    else if (cap) o = n = 0;
    else if (dye === 2) o = n = g.side ? sstep(0.02, 0.2, S.t(i, g)) : 0;
    else if (dye === 3) o = n = tail || !g.front ? 0 : sstep(0.08, 0.45, S.t(i, g));
    else if (tail) o = n = g.rnd < 0.5 ? 1 : 0;
    else if (g.front) o = n = 0;
    else {
      const x = p.getX(i) - S.cx, z = p.getZ(i) - S.cz, r = Math.hypot(x, z) || 1, nl = Math.hypot(nm.getX(i), nm.getY(i), nm.getZ(i)) || 1, d = (nm.getX(i) * x + nm.getZ(i) * z) / r / nl, low = 1 - sstep(yIn + 0.01, yIn + 0.05, y);
      o = (1 - sstep(-0.25, 0.05, d)) * low; n = (1 - sstep(-0.25, 0.05, -d)) * low;
    }
    a[i * 2] = o; a[i * 2 + 1] = n;
  }
  const g2 = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) g2.setAttribute(k, geo.attributes[k]);
  g2.setAttribute('hd', new THREE.BufferAttribute(a, 2)); g2.setIndex(geo.index); g2.groups = geo.groups; g2.boundingBox = geo.boundingBox; g2.boundingSphere = geo.boundingSphere; g2.userData = geo.userData;
  m.set(key, g2); return g2;
}

function paint(mt, color) {
  const prev = mt.onBeforeCompile, key = mt.customProgramCacheKey(), U = { uDye: { value: new THREE.Color(color) } };
  mt.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mt, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec2 hd; varying vec2 vHd;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vHd = hd;');
    sh.fragmentShader = 'uniform vec3 uDye; varying vec2 vHd;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb / max(diffuse, vec3(1e-3)) * uDye, clamp(gl_FrontFacing ? vHd.x : vHd.y, 0.0, 1.0));');
  };
  mt.customProgramCacheKey = () => key + '+dye'; mt.needsUpdate = true;
}

// groups＝頭上每一組（userData.box＝那顆頭臉皮的大小）；形狀都改完（帽子、甩動）之後才叫
export function hairDye(groups, dye, color) {
  const list = []; let lo = 1e9;
  for (const g of groups) for (const o of g.children) if (o.isMesh && o.userData.hair && !o.userData.of && !o.userData.still && o.material.map) list.push([o, g.userData.box]);
  for (const [o] of list) { if (o.userData.tail) continue; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); lo = Math.min(lo, o.geometry.boundingBox.min.y); }
  const tied = list.some(([o]) => o.userData.tail);   // 綁起來的髮型：漸層只染馬尾那一束，脖子後面不染
  const tips = !tied && list.some(([o]) => o.userData.tail === false);   // 一撮一撮做的短髮沒有髮尾可以染：改成頭頂亮、往兩側慢慢變深
  for (const [o, box] of list) { o.geometry = dyed(o.geometry, box, dye, o.userData.tail, o.userData.cap, lo, tied, tips); paint(o.material, color); }
}
