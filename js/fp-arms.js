// 第一人稱的手（2026-11-30 使用者：第一人稱要用新角色的手；2026-12-01 重寫：手型、立體感、袖子、貼網破圖、扣球依序甩出、接球一長一短、被球撞到會反彈）
// 從新角色身上只拿手臂、手掌、手指和袖子；位置照遊戲的姿勢表（src/gym/game/06-interact.js 的 POSE），這裡只管畫面，判定不看這裡。
// 座標都是「鏡頭座標」：x 右、y 上、z 往後（鏡頭看 -z），單位公尺。
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { ARM_KIT as K, realLookOf } from './avatar-real.js';
import { olShader } from './look-shade.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
// 畫風：動漫風（預設，使用者 2026-12-02 看過對照圖後選的）；網址加 fphand=soft＝半寫實（只給比較用）
const SOFT = typeof location !== 'undefined' && /[?&]fphand=soft\b/.test(location.search);
const PIV = V(0, -0.27, 0.06);   // 兩肩中間（跟 06-interact 的 FP_PIV 一樣）

const BUMP_OFF = V(0, 0.03, 0.12);
const BUMP_WRIST = 0.3;   // 接球時手掌往下壓幾弧度（繞兩肩連線轉）   // 接球時整組往後（靠近眼睛）：低頭看得到兩根大拇指、握法和整片前臂，不會縮成遠遠的一個尖角

// ---------- 網格：只留手臂；袖子靠肩膀那一端修齊、封起來（不然會看到參差不齊的邊和空空的裡面） ----------
const GEO = new WeakMap();
function armGeo(o, sleeve) {
  if (GEO.has(o.geometry)) return GEO.get(o.geometry);
  const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = o.skeleton.bones.map(b => b.name), arm = names.map(n => /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/.test(n));
  const ok = new Uint8Array(si.count), min = sleeve ? 0.35 : 0.5;
  for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (arm[si.getComponent(i, k)]) w += sw.getComponent(i, k); ok[i] = w > min ? 1 : 0; }
  const idx = [], at = (i) => (g.index ? g.index.getX(i) : i), n = g.index ? g.index.count : si.count;
  for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (ok[a] && ok[b] && ok[c]) idx.push(a, b, c); }
  // 每個屬性多留 2 個位置：封口的中心點（左右各一個）
  const extra = sleeve ? 2 : 0, ng = new THREE.BufferGeometry();
  for (const [k, v] of Object.entries(g.attributes)) {
    const A = new v.array.constructor((v.count + extra) * v.itemSize); A.set(v.array.length === v.count * v.itemSize ? v.array : v.array.slice(0, v.count * v.itemSize));
    const nv = new THREE.BufferAttribute(A, v.itemSize, v.normalized);
    if (v.isInterleavedBufferAttribute) for (let i = 0; i < v.count; i++) for (let c = 0; c < v.itemSize; c++) nv.setComponent(i, c, v.getComponent(i, c));
    ng.setAttribute(k, nv);
  }
  // 靠近肩膀的點有一部分跟著鎖骨、上身（第一人稱只動手臂，那些骨頭留在原地會把袖子拉成長條）→ 改跟同一側的上臂
  const I = ng.attributes.skinIndex, W = ng.attributes.skinWeight, upper = { l: names.indexOf('upperarm_l'), r: names.indexOf('upperarm_r') }, sideOf = new Map();
  for (const i of new Set(idx)) {
    let side = 'l', best = 0; for (let k = 0; k < 4; k++) { const b = I.getComponent(i, k), w = W.getComponent(i, k); if (arm[b] && w > best) { best = w; side = names[b].slice(-1); } }
    sideOf.set(i, side); for (let k = 0; k < 4; k++) if (!arm[I.getComponent(i, k)]) I.setComponent(i, k, upper[side]);
  }
  if (sleeve) {
    const pos = ng.attributes.position, key = (i) => [0, 1, 2].map(c => Math.round(pos.getComponent(i, c) * 5000)).join(',');   // 同一個位置的點（貼圖接縫會重複）當成同一點
    const keys = new Map(); for (const i of sideOf.keys()) keys.set(i, key(i));
    const edges = new Map(); for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const ka = keys.get(a), kb = keys.get(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka, e = edges.get(k); if (e) e.n++; else edges.set(k, { n: 1, a, b }); }
    const joint = (name) => V(0, 0, 0).setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(name)].clone().invert()).applyMatrix4(o.bindMatrix.clone().invert());   // 不能用 bindMatrixInverse：它會跟著模型現在的位置變
    for (const [s, side] of ['l', 'r'].entries()) {
      const S = joint('upperarm_' + side), ax = joint('lowerarm_' + side).sub(S), L = ax.length(); ax.normalize();
      const along = (i) => V(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(S).dot(ax);
      const loop = [...edges.values()].filter(e => e.n === 1 && sideOf.get(e.a) === side && (along(e.a) + along(e.b)) / 2 < L * 0.25); if (loop.length < 3) continue;   // 靠肩膀那一圈（另一圈是袖口）
      const ring = new Set(loop.flatMap(e => [keys.get(e.a), keys.get(e.b)])), same = [...sideOf.keys()].filter(i => sideOf.get(i) === side && ring.has(keys.get(i)));
      const mean = same.reduce((a, i) => a + along(i), 0) / same.length, mid = V(0, 0, 0);
      for (const i of same) { const d = mean - along(i); pos.setXYZ(i, pos.getX(i) + ax.x * d, pos.getY(i) + ax.y * d, pos.getZ(i) + ax.z * d); mid.add(V(pos.getX(i), pos.getY(i), pos.getZ(i))); }
      mid.multiplyScalar(1 / same.length).addScaledVector(ax, -L * 0.12);   // 中心往外凸一點，像肩膀的圓弧
      const c = g.attributes.position.count + s, from = same[0];
      for (const A of Object.values(ng.attributes)) for (let k = 0; k < A.itemSize; k++) A.setComponent(c, k, A.getComponent(from, k));
      pos.setXYZ(c, mid.x, mid.y, mid.z); ng.attributes.normal?.setXYZ(c, -ax.x, -ax.y, -ax.z);
      for (let k = 0; k < 4; k++) { I.setComponent(c, k, upper[side]); W.setComponent(c, k, k ? 0 : 1); }
      for (const e of loop) idx.push(e.b, e.a, c);
    }
  }
  ng.setIndex(idx); GEO.set(g, ng); return ng;
}

// ---------- 指甲和指節（2026-12-01 使用者：手形怪怪的——手背光溜溜像手套） ----------
// 在原本的模型上，從手背方向往皮膚打點，貼一層很薄的小片：指甲、指節的短弧線、拳頭關節的弧線。
// 每個點照打到的那塊皮膚一起動（同樣的骨頭比重），整雙手只多畫一次；男女各算一次就好。
const FINGERS = ['index', 'middle', 'ring', 'pinky'], DETAIL = new WeakMap();
function detailGeo(o) {
  if (DETAIL.has(o.geometry)) return DETAIL.get(o.geometry);
  const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = o.skeleton.bones.map(b => b.name), inv = o.bindMatrix.clone().invert();
  const joint = (n) => V(0, 0, 0).setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(n)].clone().invert()).applyMatrix4(inv), at = (i) => V(pos.getX(i), pos.getY(i), pos.getZ(i));
  const main = new Int16Array(pos.count); for (let i = 0; i < pos.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); b = si.getComponent(i, k); } main[i] = b; }
  const P = [], N = [], C = [], SI = [], SW = [], IX = [];
  // 從 up 方向往下打到皮膚最外面那一層
  const hit = (tris, p, up) => {
    const dir = up.clone().negate(), org = p.clone().addScaledVector(up, 0.05), ray = new THREE.Ray(org, dir), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), q = V(0, 0, 0); let best = null;
    for (const t of tris) {
      a.fromBufferAttribute(pos, t[0]); b.fromBufferAttribute(pos, t[1]); c.fromBufferAttribute(pos, t[2]);
      if (!ray.intersectTriangle(a, b, c, true, q)) continue;
      const d = q.distanceTo(org); if (!best || d < best.d) best = { d, p: q.clone(), t, bc: THREE.Triangle.getBarycoord(q, a, b, c, V(0, 0, 0)) };
    }
    return best;
  };
  const vert = (h, lift, col) => {
    const n = V(0, 0, 0), W = new Map(); h.t.forEach((i, j) => { const w = h.bc.getComponent(j); n.addScaledVector(V(nor.getX(i), nor.getY(i), nor.getZ(i)), w); for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k); W.set(b, (W.get(b) || 0) + w * sw.getComponent(i, k)); } });
    n.normalize(); const top = [...W].filter(e => e[1] > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0), p = h.p.clone().addScaledVector(n, lift);
    P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(...col); for (let k = 0; k < 4; k++) { SI.push(top[k] ? top[k][0] : 0); SW.push(top[k] ? top[k][1] / sum : 0); }
    return P.length / 3 - 1;
  };
  const face = (a, b, c) => { if (a != null && b != null && c != null) IX.push(a, b, c); };
  // 一片橢圓（指甲）：中心、沿手指方向、左右方向
  const nail = (tris, c, d, w, up, hl, hw, lift, col) => {
    const ring = [], put = (a, b) => { const h = hit(tris, c.clone().addScaledVector(d, a).addScaledVector(w, b), up); return h ? vert(h, lift, SOFT && col === NAIL && a > hl * 0.78 ? [1.16, 1.08, 1.04] : col) : null; }, mid = put(0, 0), n = 16;
    for (const r of [0.5, 1]) ring.push(Array.from({ length: n }, (_, k) => { const t = (k / n) * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), q = r / Math.pow(Math.abs(x) ** 3 + Math.abs(y) ** 3, 1 / 3); return put(x * q * hl, y * q * hw); }));   // 圓角的長方形，比較像指甲
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; face(mid, ring[0][k], ring[0][j]); face(ring[0][k], ring[1][k], ring[1][j]); face(ring[0][k], ring[1][j], ring[0][j]); }
  };
  // 一條中間粗、兩頭尖的短弧線：bow＝中間往手指方向凸多少
  const line = (tris, c, d, w, up, half, bow, thick, col) => {
    const n = 9, rows = []; for (let k = 0; k < n; k++) { const u = (k / (n - 1)) * 2 - 1, a = bow * (1 - u * u), t = thick * (1 - u * u) * 0.5 + 1e-5; rows.push([a - t, a + t].map(x => { const h = hit(tris, c.clone().addScaledVector(d, x).addScaledVector(w, u * half), up); return h ? vert(h, 0.00035, col) : null; })); }
    for (let k = 0; k < n - 1; k++) { face(rows[k][0], rows[k][1], rows[k + 1][1]); face(rows[k][0], rows[k + 1][1], rows[k + 1][0]); }
  };
  const EDGE = SOFT ? [0.93, 0.80, 0.76] : [0.50, 0.36, 0.33], NAIL = SOFT ? [1.08, 0.95, 0.93] : [1.04, 0.84, 0.80], CREASE = [0.70, 0.56, 0.49], KNUCKLE = [0.76, 0.62, 0.55];
  const all = []; for (let i = 0; i < g.index.count; i += 3) all.push([g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)]);
  for (const s of ['l', 'r']) {
    const H = joint('hand_' + s), fd = joint('middle_01_' + s).sub(H).normalize(), across = joint('index_01_' + s).sub(joint('pinky_01_' + s)).normalize(), palm = V(0, 0, 0).crossVectors(fd, across).normalize();
    if (palm.dot(joint('thumb_02_' + s).sub(H)) < 0) palm.negate();
    for (const f of [...FINGERS, 'thumb']) {
      const J = [1, 2, 3].map(i => joint(`${f}_0${i}_${s}`)), ids = [1, 2, 3].map(i => names.indexOf(`${f}_0${i}_${s}`)), hand = names.indexOf('hand_' + s);
      const own = all.filter(t => t.every(i => ids.includes(main[i]))), withHand = all.filter(t => t.every(i => ids.includes(main[i]) || main[i] === hand || names[main[i]].endsWith(`_01_${s}`)));
      // 指甲朝哪邊：四指＝手背；大拇指的指甲斜斜朝手背和手腕那一側（大拇指的指腹對著食指）
      let back = f === 'thumb' ? palm.clone().multiplyScalar(-0.75).addScaledVector(fd, -0.5).addScaledVector(across, 0.35) : palm.clone().negate();
      const bend = V(0, 0, 0).crossVectors(J[1].clone().sub(J[0]).normalize(), J[2].clone().sub(J[1]).normalize());   // 手指彎曲的軸（原本的姿勢就微彎）：指甲在彎曲方向的反面，比用手掌方向猜準
      if (bend.length() > 0.06) { const b = V(0, 0, 0).crossVectors(bend.normalize(), J[2].clone().sub(J[1]).normalize()); if (b.dot(back) < 0) b.negate(); if (f !== 'thumb' || b.dot(back) > 0.5) back = b; }
      const frame = (d) => { const up = back.clone().addScaledVector(d, -back.dot(d)).normalize(); return [up, V(0, 0, 0).crossVectors(up, d).normalize()]; };
      const d3 = J[2].clone().sub(J[1]).normalize(), [u3, w3] = frame(d3);
      let tip = 0; const tipV = []; for (let i = 0; i < pos.count; i++) if (main[i] === ids[2]) { const q = at(i).sub(J[2]); tipV.push(q); tip = Math.max(tip, q.dot(d3)); }
      const wide = (a) => { const near = tipV.filter(q => Math.abs(q.dot(d3) - a) < tip * 0.25).map(q => q.dot(w3)); return near.length ? [Math.min(...near), Math.max(...near)] : [0, 0]; };
      const a0 = tip * 0.6, [lo, hi] = wide(a0), half = (hi - lo) / 2, c = J[2].clone().addScaledVector(d3, a0).addScaledVector(w3, (lo + hi) / 2);
      nail(own, c, d3, w3, u3, tip * 0.33, half * 0.74, 0.0004, EDGE); nail(own, c, d3, w3, u3, tip * 0.30, half * 0.65, 0.0011, NAIL);
      if (SOFT) continue;   // 半寫實：指節的皺褶由皮膚的起伏畫（skinInfo），不貼線
      // 指節的短弧線：第二、第三節關節
      for (const j of [1, 2]) { const d = J[Math.min(2, j + 1)].clone().sub(J[j === 2 ? 1 : j - 1]).normalize(), [up, w] = frame(d); for (const [off, bow, k] of [[-0.0016, -0.0007, 0.55], [0.0016, 0.0007, 0.48]]) line(own, J[j].clone().addScaledVector(d, off), d, w, up, half * k, bow, 0.0008, CREASE); }
      if (f !== 'thumb') { const d = J[1].clone().sub(J[0]).normalize(), [up, w] = frame(d); line(withHand, J[0].clone().addScaledVector(d, 0.001), d, w, up, half * 0.8, 0.0042, 0.0011, KNUCKLE); }   // 拳頭關節：一小段彎彎的陰影
    }
  }
  const ng = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['skinWeight', SW, 4]]) ng.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  ng.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); ng.setIndex(IX); DETAIL.set(o.geometry, ng); return ng;
}

// ---------- 上色：手離鏡頭很近，球館的燈照過去幾乎只有一個顏色，看起來扁扁的 ----------
// 固定一盞「從左上方照」的光做三階動漫明暗，輪廓附近再暗一點；uFront＝1 時永遠畫在最前面（貼著球網時手不會被網子或鏡頭切開）
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.needsUpdate = true;
function fpMat(m, front, shade, back) {   // back＝外框：往後移 5 公釐，指尖、手肘彎折的地方才不會從皮膚裡透出黑線（輪廓不受影響）
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  if (shade) m.gradientMap = WHITE;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uFront = front;
    sh.vertexShader = 'uniform float uFront;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      ${back ? 'mvPosition.xyz *= 1.0 + 0.005 / max(0.05, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;' : ''}
      if (uFront > 0.5) gl_Position.z = (-0.998 + 0.06 * clamp(-mvPosition.z * 0.5, 0.0, 1.0)) * gl_Position.w;`);
    if (shade) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 fN = normalize(normal), fV = normalize(vViewPosition);
        float kd = dot(fN, normalize(vec3(-0.42, 0.78, 0.46))) * 0.5 + 0.5;
        float tone = mix(0.56, 0.80, smoothstep(0.33, 0.40, kd)); tone = mix(tone, 1.0, smoothstep(0.60, 0.68, kd));
        tone *= 1.0 - 0.20 * smoothstep(0.45, 0.95, 1.0 - abs(dot(fN, fV)));
        outgoingLight *= tone * mix(vec3(1.0, 0.86, 0.79), vec3(1.0), smoothstep(0.55, 0.95, tone)); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + '+fp' + (shade ? 1 : 0) + (back ? 'b' : ''); m.needsUpdate = true;
}

// ---------- 半寫實的皮膚（2026-12-02） ----------
// 模型附的皮膚貼圖裡，一隻手只有約 150 像素寬，離鏡頭這麼近會糊 → 照關節位置逐點算：
//   手背的肌腱、指節的皺褶、毛孔是真的起伏（改法線，跟著光影變化）；指節、指尖、掌緣偏紅。左右手對稱，只存左手、右手用 |x|
const INFO = new WeakMap();
function skinInfo(o) {
  if (INFO.has(o.geometry)) return INFO.get(o.geometry);
  const names = o.skeleton.bones.map(b => b.name), inv = o.bindMatrix.clone().invert();
  const joint = (n) => V(0, 0, 0).setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(n)].clone().invert()).applyMatrix4(inv);
  const J = (n) => { const v = joint(n + '_l'); v.x = Math.abs(v.x); return v; };
  const W = J('hand'), fd = J('middle_01').sub(W).normalize(), across = J('index_01').sub(J('pinky_01')).normalize(), palm = V(0, 0, 0).crossVectors(fd, across).normalize();
  if (palm.dot(J('thumb_02').sub(W)) < 0) palm.negate();
  const K1 = FINGERS.map(f => J(f + '_01')), PJ = [], PD = [], TIP = [];
  for (const f of [...FINGERS, 'thumb']) { const a = [1, 2, 3].map(k => J(`${f}_0${k}`)), d = a[2].clone().sub(a[1]).normalize(); PJ.push(a[1], a[2]); PD.push(a[1].clone().sub(a[0]).normalize().add(d).normalize(), d); TIP.push(a[2].clone().addScaledVector(d, a[2].distanceTo(a[1]) * 0.75)); }
  const u = { uWr: { value: W }, uBack: { value: palm.clone().negate() }, uKn: { value: K1 }, uPJ: { value: PJ }, uPD: { value: PD }, uTip: { value: TIP }, uEdge: { value: J('pinky_01').lerp(W, 0.45) } };
  INFO.set(o.geometry, u); return u;
}
const SKIN_GLSL = /* glsl */`
uniform vec3 uWr, uBack, uEdge, uKn[4], uPJ[10], uPD[10], uTip[5];
varying vec3 vBp, vBn;
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float g1(float x, float r) { return exp(-x * x / (r * r)); }
// 回傳：x 起伏（公尺）、y 偏紅、z 皺褶深淺
vec3 skinAt(vec3 p0, vec3 n0) {
  vec3 p = vec3(abs(p0.x), p0.yz), n = vec3(n0.x * (p0.x < 0.0 ? -1.0 : 1.0), n0.yz);
  float back = smoothstep(0.1, 0.65, dot(n, uBack)), h = 0.0, red = 0.0, crease = 0.0, w = (vn(p * 420.0) - 0.5) * 0.0011;
  for (int i = 0; i < 4; i++) {
    vec3 a = mix(uWr, uKn[i], 0.22), ab = uKn[i] - a, q = p - a; q -= uBack * dot(q, uBack);
    float L = length(ab); vec3 d = ab / L; float t = dot(q, d), side = length(q - d * t);
    h += 0.00062 * back * g1(side, 0.0040) * smoothstep(0.0, L * 0.4, t) * (1.0 - smoothstep(L * 0.82, L * 1.05, t));
    float kn = g1(length(p - uKn[i]), 0.015) * back; red += kn * 0.85; h += 0.0004 * kn;
  }
  for (int i = 0; i < 10; i++) {
    vec3 q = p - uPJ[i]; float t = dot(q, uPD[i]), near = 1.0 - smoothstep(0.011, 0.017, length(q - uPD[i] * t));
    float c = g1(t - 0.0023 + w, 0.00055) + g1(t + w, 0.0006) * 0.8 + g1(t + 0.0025 + w, 0.00055);
    crease += near * c * 0.7; red += near * g1(t, 0.0065) * 0.6;
  }
  for (int i = 0; i < 5; i++) red += g1(length(p - uTip[i]), 0.0115) * 0.75;
  red += g1(length(p - uEdge), 0.030) * 0.45 * (1.0 - back);
  h -= 0.00026 * crease;
  h += (vn(p * 900.0) - 0.5) * 0.00007 + (vn(p * 260.0) - 0.5) * 0.00010;
  return vec3(h, clamp(red, 0.0, 1.0), clamp(crease, 0.0, 1.0));
}
`;
// kind：skin 皮膚、nail 指甲、cloth 袖子和護腕。燈光從球館上方打下來（照世界座標，抬頭低頭時明暗會跟著變），再加鏡頭旁邊一點補光
function softMat(m, front, kind, info) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), skin = kind === 'skin';
  m.gradientMap = WHITE;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uFront = front; if (skin) Object.assign(sh.uniforms, info);
    sh.vertexShader = 'uniform float uFront;\n' + (skin ? 'varying vec3 vBp, vBn;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      ${skin ? 'vBp = position; vBn = normal;' : ''}
      if (uFront > 0.5) gl_Position.z = (-0.998 + 0.06 * clamp(-mvPosition.z * 0.5, 0.0, 1.0)) * gl_Position.w;`);
    sh.fragmentShader = (skin ? SKIN_GLSL : '') + sh.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 fN = normalize(normal), fV = normalize(vViewPosition), alb = vec3(1.0);
        ${skin ? `vec3 sk = skinAt(vBp, normalize(vBn));
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, fN), r2 = cross(fN, px); float det = dot(px, r1);
        vec3 gr = sign(det) * (dFdx(sk.x) * r1 + dFdy(sk.x) * r2);
        fN = normalize(abs(det) * fN - gr);
        float blot = vn(vBp * 55.0) * 0.6 + vn(vBp * 140.0) * 0.4;
        alb *= mix(vec3(0.95, 0.94, 0.94), vec3(1.04, 1.03, 1.02), blot);
        alb *= mix(vec3(1.0), vec3(1.02, 0.74, 0.71), sk.y * 0.85);
        alb *= mix(vec3(1.0), vec3(0.72, 0.58, 0.54), sk.z * 0.6);` : ''}
        vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), L = normalize(up * 0.85 + vec3(-0.38, 0.05, 0.42));
        float nl = dot(fN, L), sky = dot(fN, up) * 0.5 + 0.5, face = max(dot(fN, fV), 0.0);
        // 皮膚會透光：紅光散得比較遠，明暗交界是柔柔的暖色，不是一條線
        vec3 wrap = ${kind === 'cloth' ? 'vec3(0.30)' : 'vec3(0.55, 0.36, 0.30)'};
        vec3 dif = clamp((vec3(nl) + wrap) / (1.0 + wrap), 0.0, 1.0);
        vec3 lit = dif * vec3(0.66, 0.645, 0.62) + mix(vec3(0.15, 0.125, 0.115), vec3(0.25, 0.255, 0.26), sky) + 0.05 * face;
        lit *= mix(vec3(0.80, 0.74, 0.72), vec3(1.0), smoothstep(0.0, 0.55, face));
        vec3 H = normalize(L + fV); float nh = max(dot(fN, H), 0.0), fres = 0.04 + 0.5 * pow(1.0 - face, 4.0);
        float spec = ${kind === 'nail' ? '0.30 * pow(nh, 60.0) + 0.06 * pow(nh, 12.0)' : skin ? '(0.085 * pow(nh, 26.0) + 0.045 * pow(nh, 7.0)) * (0.75 + 0.5 * blot) + 0.10 * fres * sky * smoothstep(-0.2, 0.5, nl)' : '0.02 * pow(nh, 8.0)'};
        vec3 base = outgoingLight;
        outgoingLight = base * alb * lit;
        outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), outgoingLight, ${kind === 'cloth' ? '1.0' : 'mix(0.74, 0.96, smoothstep(0.12, 0.65, dot(base, vec3(0.299, 0.587, 0.114))))'});   // 深膚色不要偏橘
        outgoingLight += vec3(1.0, 0.97, 0.93) * spec * 0.55 * mix(0.45, 1.0, smoothstep(0.1, 0.6, dot(base, vec3(0.299, 0.587, 0.114)))); }   // 深膚色的反光看起來比較亮，調低才不會像塑膠
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + '+fpsoft' + kind; m.needsUpdate = true;
}

export function makeRealArms(look, kitArg) {
  const L = realLookOf(look, kitArg), T = K.TPL[L.sx]; if (!T) return null;
  const root = cloneSkeleton(T.root), parts = {}; let skel = null;
  root.traverse(o => { if (o.isMesh) { parts[o.name] = o; if (o.skeleton) skel = o.skeleton; } });
  for (const n of ['shorts', 'shoes']) parts[n].parent.remove(parts[n]);
  const R = { T, root, parts, skel, B: K.boneMap(skel), look: L, jer: K.canvasTex(1024, 512), front: { value: 0 }, len: [], w: 0, f: {}, cur: {}, tt: -0.13, kind: '' };
  for (const b of skel.bones) b.userData.rest = T.B[b.name].userData.rest.clone();
  const bare = L.top === 0 && T.cuts[0] !== T.cuts[1];   // 無袖：沒有袖子，上臂的皮膚一直到肩膀，肩膀那端照袖子的做法封起來
  K.wearCut(T, parts, L.top);
  parts.Human.geometry = armGeo(parts.Human, bare); parts.jersey.geometry = armGeo(parts.jersey, true); if (bare) parts.jersey.parent.remove(parts.jersey);
  parts.Human.material = K.toon({ color: L.skin });
  const J = K.jerseyMats(R); parts.jersey.material = J.m; R.jU.uTrim.value.set(L.trim); K.paintJersey(R, L);
  K.bodyAcc(R, { wrist: L.top !== 2 && L.eq && L.eq.wrist });   // 長袖蓋住護腕
  for (const sd of ['l', 'r']) for (const f of FINGERS) for (const i of [2, 3]) R.len.push([R.B[`${f}_0${i}_${sd}`], R.B[`${f}_0${i}_${sd}`].position.clone()]);   // 四根手指：手背看過去比較短（指蹼擋住一截），poseRealArms 會加長一成；接球握拳時照原本的長度
  { const H = parts.Human, d = new THREE.SkinnedMesh(detailGeo(H), K.toon({ color: L.skin, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); d.name = 'detail'; d.bindMode = H.bindMode; d.bind(skel, H.bindMatrix); d.position.copy(H.position); d.quaternion.copy(H.quaternion); d.scale.copy(H.scale); H.parent.add(d); parts.detail = d; }
  // 護腕的材質跟場上的人物共用、左右兩個也是同一份：一定要複製再改（2026-12-02：以前直接改，改到第二次顯示程式出錯，護腕就不見了）
  R.own = []; root.traverse(o => { if (!o.isMesh || Object.values(parts).includes(o)) return; o.material = o.material.clone(); delete o.material.userData.lit; R.own.push(o.material); });
  root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (SOFT && m.isMeshToonMaterial) softMat(m, R.front, o === parts.Human ? 'skin' : o === parts.detail ? 'nail' : 'cloth', o === parts.Human ? skinInfo(o) : null); else fpMat(m, R.front, m.isMeshToonMaterial); });
  // 邊框：皮膚和袖子一樣粗
  const ink = new THREE.MeshBasicMaterial({ color: 0x2A1E1C, side: THREE.BackSide });
  ink.customProgramCacheKey = () => 'fpInk'; fpMat(ink, R.front, false, true); R.ink = ink;
  { const f = ink.onBeforeCompile; ink.onBeforeCompile = (sh, r) => { f.call(ink, sh, r); olShader(sh, 0.0021, 'objectNormal'); sh.uniforms.uOlK = { value: 1 }; }; }   // 12-29 粗細照舊，但至少一個多像素（手機畫面小，指尖的線才不會斷）；要排在 fpMat 後面套，撐開之後才往後移
  if (!SOFT) for (const n of bare ? ['Human'] : ['Human', 'jersey']) K.makeOutline(parts[n], 0, ink);
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } o.userData.noPick = true; });
  K.patchLit(root, (R.sandy = { value: 0 }));
  root.position.set(0, 0, 0); root.rotation.set(0, Math.PI, 0); root.scale.setScalar(T.k);   // 角色面向 +z，鏡頭看 -z
  return R;
}
// 12-17 第一人稱改畫自己的身體（src/gym/game/11-z-fp-body.js）：自己的人手上也加指甲、指節（跟上面第一人稱手同一套），近看才不會像戴手套
//   幾何每種身體算一次就好（WeakMap 快取）；跟著同一副骨架動；只加在自己身上
export function addHandDetail(R) {
  if (!R || R.handDetail !== undefined) return R && R.handDetail; R.handDetail = null;
  const H = R.parts && R.parts.Human; if (!H || !H.skeleton || !H.geometry.index) return null;
  const d = new THREE.SkinnedMesh(detailGeo(H), K.toon({ color: R.look.skin, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  d.name = 'handDetail'; d.bindMode = H.bindMode; d.bind(H.skeleton, H.bindMatrix); d.position.copy(H.position); d.quaternion.copy(H.quaternion); d.scale.copy(H.scale);
  d.frustumCulled = false; d.castShadow = d.receiveShadow = false; d.userData.noPick = true; H.parent.add(d);
  K.patchLit(d, R.sandy); R.handDetail = d; return d;
}
export function disposeRealArms(R) {   // 幾何跟角色共用，只清自己的材質和球衣貼圖
  if (!R) return; R.dead = true; R.root.parent?.remove(R.root); R.jer.t.dispose(); R.ink.dispose(); R.parts.Human.material.dispose(); R.parts.jersey.material.dispose(); R.parts.detail.material.dispose(); for (const m of R.own) m.dispose();
}

// ---------- 扣球：手肘先帶 → 前臂甩出去碰球 → 手腕下壓 → 收到身體左側（時間以碰到球那一刻為 0） ----------
// [秒, 手腕, 手肘往哪邊, 手指方向, 掌心方向]
const SWING = {
  r: [[-0.13, [0.31, 0.10, 0.06], [0.48, -0.08, 0.02], [0.1, 0.8, 0.6], [-0.2, -0.6, 0.8]],
    [-0.03, [0.31, 0.17, -0.02], [0.44, 0.02, -0.36], [0.05, 0.55, 0.83], [-0.1, -0.8, 0.55]],
    [0, [0.15, 0.20, -0.32], [0.42, 0.0, -0.2], [0, 0.88, -0.47], [0, -0.47, -0.88]],
    [0.05, [0.11, 0.10, -0.41], [0.40, -0.02, -0.2], [-0.08, 0.02, -1], [-0.05, -1, -0.02]],
    [0.11, [0.04, -0.07, -0.44], [0.38, -0.08, -0.16], [-0.18, -0.72, -0.67], [0.05, -0.67, 0.74]],
    [0.20, [-0.08, -0.28, -0.34], [0.34, -0.2, -0.1], [-0.36, -0.84, -0.4], [0.4, -0.5, 0.76]],
    [0.34, [-0.16, -0.46, -0.16], [0.3, -0.3, 0], [-0.4, -0.88, -0.2], [0.6, -0.4, 0.68]]],
  l: [[-0.13, [-0.12, 0.06, -0.38], [-0.36, -0.25, -0.1], [0.1, 0.78, -0.62], [0.35, -0.5, -0.8]],
    [-0.03, [-0.14, 0.01, -0.37], [-0.36, -0.28, -0.1], [0.12, 0.66, -0.74], [0.4, -0.55, -0.7]],
    [0.05, [-0.19, -0.16, -0.30], [-0.36, -0.36, -0.04], [0.18, 0.2, -0.96], [0.6, -0.7, 0.1]],
    [0.16, [-0.21, -0.34, -0.16], [-0.36, -0.46, 0.04], [0.15, -0.3, -0.94], [0.8, -0.5, 0.2]],
    [0.34, [-0.22, -0.46, -0.06], [-0.34, -0.5, 0.1], [0.1, -0.6, -0.8], [0.9, -0.3, 0.1]]],
};
export function swingAt(side, t) {
  const A = SWING[side], n = A.length; t = Math.max(A[0][0], Math.min(A[n - 1][0], t));
  let i = 0; while (i < n - 2 && t > A[i + 1][0]) i++;
  const p1 = A[i], p2 = A[i + 1], p0 = A[Math.max(0, i - 1)], p3 = A[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], u = (t - p1[0]) / h;
  const mix = (k) => V(...[0, 1, 2].map(c => {   // 照時間間隔的平滑曲線：甩的時候不會一頓一頓
    const m1 = (p2[k][c] - p0[k][c]) / Math.max(1e-3, p2[0] - p0[0]) * h, m2 = (p3[k][c] - p1[k][c]) / Math.max(1e-3, p3[0] - p1[0]) * h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1[k][c] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[k][c] + (u3 - u2) * m2;
  }));
  return { W: mix(1), E: mix(2), F: mix(3).normalize(), N: mix(4).normalize() };
}

// ---------- 舉球包球（2026-12-02 使用者：手穿模球；照宣傳片的做法） ----------
// 包球的手型：宣傳片 volleygame/宣傳片/full/v2/grip.js 照使用者的第一人稱實體照片算出來的（皮膚表面貼著球，手指離球面 1 公釐內）。
//   x 手指角度（0～15 四指［張開, 指根, 中間, 指尖］、16～20 拇指）；w 手腕、f 手指方向、n 掌心方向（左手；球心為原點、z 朝眼睛、單位公尺）。[男, 女]
const GRIP = [{"x": [0.0139, 0.2443, 0.2528, 0.0869, -0.32, 0.265, 0.0813, 0.1841, -0.32, 0.3, 0.0651, 0.14, -0.4386, -0.0208, 0.5986, 0.1287, 0.6, 0.261, 0.595, 0.1425, 0.0444], "w": [-0.132, -0.1052, 0.0254], "f": [0.078, 0.8834, 0.4621], "n": [0.8961, 0.1411, -0.4209]}, {"x": [0.2901, -0.169, 0.0937, 0.1013, -0.2975, 0.2353, 0.1103, 0.1852, -0.1272, 0.4928, 0.0611, 0.1034, 0.4377, 0.9474, 0.1513, 0.14, 0.5997, -0.1568, 0.6, 0.0185, -0.0439], "w": [-0.1486, -0.086, 0.0554], "f": [0.3348, 0.8669, 0.3693], "n": [0.5242, 0.1543, -0.8375]}];
const F4 = ['index', 'middle', 'ring', 'pinky'];
function setFingers(R, s, x) {   // 手指照 x 擺（以手骨頭現在的方向為準）
  const B = R.B, { wpos, rotWorld } = K;
  for (const f of [...F4, 'thumb']) for (const j of [1, 2, 3]) B[`${f}_0${j}_${s}`].quaternion.copy(B[`${f}_0${j}_${s}`].userData.rest);
  B['hand_' + s].updateMatrixWorld(true);
  const h = wpos(B['hand_' + s]), fd = wpos(B['middle_01_' + s]).sub(h).normalize(), ac = wpos(B['index_01_' + s]).sub(wpos(B['pinky_01_' + s])), n = V(0, 0, 0).crossVectors(fd, ac).normalize();
  if (n.dot(wpos(B['thumb_02_' + s]).sub(h)) < 0) n.negate();
  ac.addScaledVector(fd, -ac.dot(fd)).normalize(); const k = Math.sign(V(0, 0, 0).crossVectors(n, fd).dot(ac)) || 1;
  F4.forEach((f, i) => {
    const [sp, a, b, c] = x.slice(i * 4, i * 4 + 4), J = [1, 2, 3].map((j) => B[`${f}_0${j}_${s}`]);
    rotWorld(J[0], n, k * sp); J[0].updateMatrixWorld(true);
    const ax = V(0, 0, 0).crossVectors(wpos(J[1]).sub(wpos(J[0])).normalize(), n).normalize();
    [a, b, c].forEach((g, j) => { rotWorld(J[j], ax, g); J[j].updateMatrixWorld(true); });
  });
  const [tn, tf, ti, t2, t3] = x.slice(16, 21), T = [1, 2, 3].map((j) => B[`thumb_0${j}_${s}`]);
  rotWorld(T[0], n, k * tn); rotWorld(T[0], fd, k * tf); rotWorld(T[0], V(0, 0, 0).crossVectors(fd, n).normalize(), ti); T[0].updateMatrixWorld(true);
  const bend = V(0, 0, 0).crossVectors(wpos(T[1]).sub(wpos(T[0])).normalize(), n).normalize();
  rotWorld(T[1], bend, t2); T[1].updateMatrixWorld(true); rotWorld(T[2], bend, t3); T[2].updateMatrixWorld(true);
}
// 球心 c（鏡頭座標）→ 這隻手包球時的手腕、手肘提示、手指方向、掌心方向
function gripArm(sex, c, sd) {
  const G = GRIP[sex], m = sd === 'l' ? 1 : -1, z = c.clone().negate().normalize(), x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
  const M = (v) => V(0, 0, 0).addScaledVector(x, v[0] * m).addScaledVector(y, v[1]).addScaledVector(z, v[2]);
  return { W: M(G.w).add(c), E: V(0.62 * -m, -0.72, -0.22), F: M(G.f).normalize(), N: M(G.n).normalize() };
}
// 手指不能插進球裡：每根手指從指根到指尖一節一節檢查，指節、指尖進到球面裡就把那一節往外打開，打開到剛好貼著球面
//   （手搆不太到球、男女手長不同，套好的手型都會差一點，靠這一步保證不穿模）。cW＝球心（世界座標）、rMin＝球半徑＋手指的厚度
function unclip(R, sd, cW, rMin) {
  const B = R.B, { wpos, rotWorld } = K, h = wpos(B['hand_' + sd]), fd = wpos(B['middle_01_' + sd]).sub(h).normalize(), ac = wpos(B['index_01_' + sd]).sub(wpos(B['pinky_01_' + sd])), n = V(0, 0, 0).crossVectors(fd, ac).normalize();
  if (n.dot(wpos(B['thumb_02_' + sd]).sub(h)) < 0) n.negate();
  for (const f of [...F4, 'thumb']) {
    const J = [1, 2, 3].map((j) => B[`${f}_0${j}_${sd}`]);
    for (let j = 0; j < 3; j++) {
      const worst = () => { const p = J.map((b) => wpos(b)), tip = p[2].clone().add(p[2].clone().sub(p[1]).multiplyScalar(0.75)); return Math.min(...[...p.slice(j + 1), tip].map((q) => q.distanceTo(cW))) - rMin; };
      if (worst() >= 0) continue;
      const ax = V(0, 0, 0).crossVectors(wpos(J[Math.min(j + 1, 2)]).sub(wpos(J[j])).normalize(), n).normalize(), q0 = J[j].quaternion.clone();
      const at = (a) => { J[j].quaternion.copy(q0); rotWorld(J[j], ax, a); J[j].updateMatrixWorld(true); return worst(); };
      const sg = at(-0.12) > at(0.12) ? -1 : 1; let a0 = 0, a1 = sg * 1.1;
      if (at(a1) < 0) continue;   // 打開到底還是碰到（手掌本身就貼著球）：就停在打最開的地方
      for (let it = 0; it < 10; it++) { const m = (a0 + a1) / 2; if (at(m) < 0) a0 = m; else a1 = m; }
      at(a1);
    }
  }
}
// open＝球還沒進手裡：手指先張開一點（球到手上才收成包球的樣子）
const gripX = (sex, open) => GRIP[sex].x.map((v, i) => (i < 16 ? (i % 4 === 0 ? v + open * [0.06, 0, -0.06, -0.14][i / 4] : v - open * [0, 0.2, 0.24, 0.12][i % 4] * (i >= 12 ? 2 : 1)) : v - (i > 18 ? open * 0.2 : 0)));

const HAND = { hi5: 'hi5', toss: 'fpopen', toss2: 'fpopen', set: 'fpset', setPush: 'fpopen', setBack: 'fpblock', setBackOut: 'fpopen', hold: 'set', bump: 'bump', block: 'fpblock', cock: 'relax', swing: 'fpspike', jumpUp: 'fpopen', panHold: 'grip', panBlock: 'grip' };
const LIMIT = { swing: 1.15, set: 1.3, setPush: 1.15, setBack: 1.15, setBackOut: 1.15, block: 1.1, jumpUp: 1, panHold: 1.7, panBlock: 1.7 };   // 手腕最多折幾弧度（舉球、攔網真人也會往後折 60～70 度）
// 攔網、舉球推出去：手臂打直，從肩膀到手腕朝這個方向（左手；右手 x 相反）。肩膀在畫面外，往後下方移到這條線上，手的位置和手臂長度不變
//   2026-12-02 使用者：攔網的手有不自然的扭轉——以前手肘朝下、掌心朝前，差了 97 度全擠在前臂和手腕；現在手肘朝外（姿勢表的 e），前臂跟手掌成一直線
const STRAIGHT = { block: [-0.06, 0.8, -0.6], setPush: [0.02, 0.8, -0.6] };
const TWIST = { set: 0.85, setPush: 0.85, block: 0.85 };   // 掌心轉向的量分給前臂幾成（其他動作 6 成）；這幾個動作手肘在畫面外，多分一點給前臂，手腕才不會像擰毛巾
const IN_FRONT = new Set(['block', 'cock', 'swing', 'jumpUp', 'jumpBack', 'panBlock']);
// arms＝{ l, r }：S 肩膀、E 手肘往哪邊彎的提示、W 手腕、F 手指方向、N 掌心方向（都是 root 上一層＝鏡頭座標）
// kind＝姿勢名稱；tilt＝接球時轉平台的角度；opt：lead＝按下揮臂還沒碰到球、stop＝手停在球上的那一瞬間、kick＝{ p 位移, r 手腕往後折 }（被球撞到）、snap＝手剛出現
// 12-10 使用者「第一人稱接球，球在拳頭前面、不是前臂」：手是照鏡頭擺的固定位置，沒對球 → 身邊有球往下掉過來時（opt.bball＝{ p 球心（世界座標）, r 畫面上的半徑, vy }），
//   整組接球手繞兩肩中間轉、肩膀往下放（第一人稱的手為了看得到，擺得比真的身體高、近，差最多約 0.6 m），讓球的表皮剛好貼在前臂中段上面；球往上飛走（碰完）就停在那一格、0.3 秒慢慢放開。只動畫面
function fpBumpOnBall(R, BP, bb, dt) {
  const M = BP.l.p.clone().add(BP.r.p).multiplyScalar(0.5);
  let q = null, sh = null;
  if (bb && bb.vy <= 0.5) {
    const E = BP.l.E.clone().add(BP.r.E).multiplyScalar(0.5), W = BP.l.W.clone().add(BP.r.W).multiplyScalar(0.5), F = E.clone().lerp(W, 0.6), u = W.clone().sub(E).normalize();
    const ax = BP.l.p.clone().sub(BP.r.p).normalize(), n = V(0, 0, 0).crossVectors(u, ax).normalize(); if (n.y < 0) n.negate();
    const Pd = bb.p.clone().addScaledVector(n, -(bb.r + 0.035)), a0 = F.clone().sub(M), a1 = Pd.clone().sub(M), dist = a1.length();
    const k = Math.max(0, Math.min(1, (1.45 - dist) / 0.3)); if (k > 0.01) {
      //   肩膀不往前推（推太多肩膀、袖子跑進畫面，前臂看起來縮成一團）：往前最多 15 cm，其餘往下放（肩膀在鏡頭下方看不到），手臂伸直從下面搆到球
      const fw = a1.clone().setY(0), L0 = a0.length(); if (fw.lengthSq() > 1e-6) fw.normalize();
      let best = null; for (let f = 0; f <= 0.151; f += 0.05) for (let dy = 0; dy <= 0.601; dy += 0.03) { const Mp = M.clone().addScaledVector(fw, f); Mp.y -= dy; const e = Math.abs(Pd.distanceTo(Mp) - L0) + dy * 0.05 + f * 0.1; if (!best || e < best.e) best = { e, s: Mp.sub(M) }; }
      sh = best.s.multiplyScalar(k); const a2 = Pd.clone().sub(M).sub(sh);
      q = Q().setFromUnitVectors(a0.clone().normalize(), a2.normalize()); const ang = 2 * Math.acos(Math.min(1, Math.abs(q.w))); if (ang > 1.2) q = Q().slerp(q, 1.2 / ang); q = Q().slerp(q, k);
      R.bbQ = q.clone(); R.bbS = sh.clone(); R.bbT = 0;
    }
  }
  if (!q && R.bbQ) { R.bbT = (R.bbT || 0) + dt; const f = Math.max(0, 1 - R.bbT / 0.3); if (f <= 0) { R.bbQ = null; return; } q = Q().slerp(R.bbQ, f); sh = R.bbS.clone().multiplyScalar(f); }
  if (!q) return;
  for (const sd of ['l', 'r']) { const t = BP[sd]; t.p = M.clone().add(t.p.clone().sub(M).applyQuaternion(q)).add(sh); t.qu = q.clone().multiply(t.qu); t.ql = q.clone().multiply(t.ql); t.qh = q.clone().multiply(t.qh); }
}
export function poseRealArms(R, arms, kind, tilt, dt, opt = {}) {   // eslint-disable-line no-param-reassign
  const { T, B } = R, P = R.root.parent; if (!P) return;
  const { wpos, setWorldQ, rotWorld, FINGER_BONES, BUMP_POSE } = K, kick = opt.kick || { p: V(0, 0, 0), r: 0 };
  if (opt.snap) { R.cur = {}; R.f = {}; R.w = kind === 'bump' ? 1 : 0; }   // 手剛出現：直接擺好，不從上一次的位置飄過來
  P.updateWorldMatrix(true, false);
  for (const b of R.skel.bones) b.quaternion.copy(b.userData.rest);
  for (const sd of ['l', 'r']) { const u = B['upperarm_' + sd]; if (!u.userData.p0) u.userData.p0 = u.position.clone(); u.position.copy(u.userData.p0); }
  R.root.updateMatrixWorld(true);
  R.front.value = IN_FRONT.has(kind) ? 1 : 0;
  const pq = P.getWorldQuaternion(Q()), toW = (v) => v.clone().applyMatrix4(P.matrixWorld), dirW = (v) => v.clone().applyQuaternion(pq);
  const frame = (Y, Z) => { const X = V(0, 0, 0).crossVectors(Y, Z).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V(0, 0, 0).crossVectors(X, Y))); };
  const twist = (q, from, to) => Q().setFromUnitVectors(from, to).multiply(q);

  // 扣球的時間：按下揮臂＝手肘先帶出來，停在「手肘在前、前臂還在後面」等球；碰到球才甩出去
  const swinging = kind === 'swing' || kind === 'cock';
  if (kind === 'swing') { if (R.kind !== 'swing') R.tt = opt.stop ? -0.008 : -0.03; if (!opt.stop || R.tt < 0) R.tt = Math.min(0.34, R.tt + dt); else R.tt = Math.min(R.tt + dt * 0.12, 0.02); }
  else if (kind === 'cock' && opt.lead) R.tt = Math.min(-0.03, (R.lead ? R.tt : -0.13) + dt);
  else R.tt = -0.13;
  R.lead = kind === 'cock' && !!opt.lead; R.kind = kind;

  // ---- 舉球包球：opt.grip＝{ w 程度, c 球心（鏡頭座標）, open 手指張開 }；手腕、手掌照包球的手型，球到哪手就到哪
  const gr = opt.grip && opt.grip.w > 0.01 && (kind === 'set' || kind === 'setPush' || kind === 'setBackOut') ? opt.grip : null, sexI = T.s === 'f' ? 1 : 0;
  if (gr) { const mix = (a, b) => ({ S: a.S, E: a.E.clone().lerp(b.E, gr.w), W: a.W.clone().lerp(b.W, gr.w), F: a.F.clone().lerp(b.F, gr.w).normalize(), N: a.N.clone().lerp(b.N, gr.w).normalize() }); arms = { l: mix(arms.l, gripArm(sexI, gr.c, 'l')), r: mix(arms.r, gripArm(sexI, gr.c, 'r')) }; }
  // ---- 接球：兩手照定案的握法。身體轉一半、手再往那一側擺 → 靠近那側的手肘彎一點（短），另一隻伸直、肩膀往前（長）
  const bp = BUMP_POSE[T.s], bump = kind === 'bump' && bp, k = 1 - Math.exp(-dt * 16);
  R.w += ((bump ? 1 : 0) - R.w) * k; if (Math.abs((bump ? 1 : 0) - R.w) < 0.01) R.w = bump ? 1 : 0;
  for (const [b, p] of R.len) b.position.copy(p).multiplyScalar(1.1 - 0.1 * R.w);
  let BP = null;
  if (bp && R.w > 0) {
    for (const n of Object.keys(bp)) B[n].quaternion.copy(bp[n]); R.root.updateMatrixWorld(true);
    const G = {}; for (const sd of ['l', 'r']) { const u = B['upperarm_' + sd], l = B['lowerarm_' + sd], h = B['hand_' + sd]; G[sd] = { S: wpos(u).clone(), E: wpos(l).clone(), W: wpos(h).clone(), qu: u.getWorldQuaternion(Q()), ql: l.getWorldQuaternion(Q()), qh: h.getWorldQuaternion(Q()) }; }
    const M0 = G.l.S.clone().add(G.r.S).multiplyScalar(0.5), H0 = G.l.W.clone().add(G.r.W).multiplyScalar(0.5), axis = G.l.S.clone().sub(G.r.S).normalize(), reach = H0.distanceTo(M0);
    const inv = tilt.clone().invert(), hb = arms.l.W.clone().add(arms.r.W).multiplyScalar(0.5).sub(PIV).applyQuaternion(inv).add(V(0, opt.bumpLift ?? 0.04, 0)).normalize();   // 沒轉的時候手在哪個方向（2026-12-06 使用者：+0.15 太高、整隻手臂抬到肩膀以上；-0.16 太低看不到握法；-0.05 還是低 → +0.04，手臂大約平平往前、稍微往下）
    const tw = pq.clone().multiply(tilt).multiply(pq.clone().invert()), half = Q().slerp(tilt, 0.45);
    const C = H0.clone().sub(M0), D = dirW(hb); C.addScaledVector(axis, -C.dot(axis)).normalize(); D.addScaledVector(axis, -D.dot(axis)).normalize();
    const ang = Math.atan2(V(0, 0, 0).crossVectors(C, D).dot(axis), C.dot(D)) - kick.r * 0.5, rot = tw.clone().multiply(Q().setFromAxisAngle(axis, ang));
    const Ht = toW(PIV.clone().add(BUMP_OFF).add(hb.clone().multiplyScalar(reach + 0.03).applyQuaternion(tilt)).add(kick.p));
    const turn = 2 * Math.acos(Math.min(1, Math.abs(tilt.w))), open = Math.min(1, turn / 0.4), apart = (T.s === 'f' ? 0.115 : 0.13) + 0.018 * open;   // 正中間：前臂貼最近；一往旁邊擺就稍微分開，兩隻手臂才不會互相穿過去。被球撞到時肩膀跟著手一起動：整隻手臂往下壓、前臂還是夾緊（只推手的話手肘會突然往外張開）
    BP = {};
    for (const sd of ['l', 'r']) {
      const g = G[sd], sx = sd === 'l' ? -1 : 1, L1 = g.S.distanceTo(g.E), L2 = g.E.distanceTo(g.W), max = (L1 + L2) * 0.995;
      const S = toW(PIV.clone().add(BUMP_OFF).add(V(sx * apart, 0, 0).applyQuaternion(half)).add(kick.p)), W = g.W.clone().sub(H0).applyQuaternion(rot).add(Ht);
      const d = W.clone().sub(S); let len = d.length(); d.normalize(); if (len > max) { S.addScaledVector(d, len - max); len = max; }
      const c = Math.max(-1, Math.min(1, (L1 * L1 + len * len - L2 * L2) / (2 * L1 * len))), bent = Math.min(1, Math.max(0, (max - len) / 0.05)), pole = dirW(V(sx * (bent * 1.6 - (1 - bent) * (1 - 0.95 * open)), -0.35 - 0.4 * open, 0.15)); pole.addScaledVector(d, -pole.dot(d)).normalize();   // 手臂打直時手肘往內夾（兩隻前臂貼在一起）；往旁邊擺、彎起來的那隻才往外彎，不會撞到另一隻
      const u = d.clone().multiplyScalar(c).addScaledVector(pole, Math.sqrt(1 - c * c)), l = W.clone().sub(S).addScaledVector(u, -L1).normalize();
      const u0 = g.E.clone().sub(g.S).normalize().applyQuaternion(rot), l0 = g.W.clone().sub(g.E).normalize().applyQuaternion(rot);
      BP[sd] = { E: S.clone().addScaledVector(u, L1), W: W.clone(), p: S, qu: twist(rot.clone().multiply(g.qu), u0, u), ql: twist(rot.clone().multiply(g.ql), l0, l), qh: Q().setFromAxisAngle(axis, BUMP_WRIST).multiply(rot.clone().multiply(g.qh)) };   // 2026-12-06 使用者：手掌看起來往上翹（超過 180 度）→ 手腕往下壓一點
    }
    for (const n of Object.keys(bp)) B[n].quaternion.copy(B[n].userData.rest); R.root.updateMatrixWorld(true);
    fpBumpOnBall(R, BP, opt.bball, dt);
  }

  if (STRAIGHT[kind]) R.sd = STRAIGHT[kind];
  R.st = opt.snap ? +!!STRAIGHT[kind] : (R.st || 0) + (!!STRAIGHT[kind] - (R.st || 0)) * k;   // 打直的程度 0～1（慢慢變，手肘不會突然跳一下）
  const hk = kind === 'swing' && R.tt > 0.1 ? 'relax' : kind === 'cock' && R.lead && R.tt > -0.08 ? 'fpspike' : HAND[kind] || 'natural';   // 揮出去之前手掌就張開、打完才放鬆
  // 12-10 使用者「扣球手有沒有真的碰到球」：揮臂照固定時間表，碰球那一格常常只有指尖碰到球底。球進到手附近：右手手掌移到球的後面（掌心朝前下方、手指順著手臂），只動畫面
  let SPK = null;
  { const sb = swinging && opt.sball ? opt.sball : null; let kw = 0;
    if (sb) { const Sr = toW(V(0.19, -0.27, 0.06)), hd = dirW(V(0, -0.45, -1)).normalize(), Pc = sb.p.clone().addScaledVector(hd, -(sb.r + 0.015)), fd = Pc.clone().sub(Sr).normalize();
      SPK = { W: Pc.clone().addScaledVector(fd, -0.085), f: fd, n: hd }; kw = Math.max(0, Math.min(1, Math.max(1.6 - sb.p.distanceTo(Sr), 1.75 - sb.p.distanceTo(toW(V(0.2, 0.12, 0.2)))) / 0.3)); }   // 12-10：球在頭上方（比手高）也算近：從抬起來的肩膀量
    R.spW = opt.srvNow && kw > (R.spW || 0) ? kw : (R.spW || 0) + (kw - (R.spW || 0)) * Math.min(1, dt * (kw > (R.spW || 0) ? 30 : 10)); if (SPK) SPK.k = R.spW; }   // 12-10 發球：揮臂跟碰球是同一格開始，手直接到球上（以前只有指尖碰到、手掌差 16～27 cm）
  for (const sd of ['l', 'r']) {
    const sx = sd === 'l' ? -1 : 1, up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd];
    // 目標：扣球照時間表，其他照姿勢表；平滑靠過去（甩的時候幾乎不平滑，才有速度）
    const tr = opt.track || 0, src = swinging ? { S: V(sx * 0.19, -0.27, 0.06), ...swingAt(sd, R.tt) } : arms[sd], rate = kind === 'swing' || gr ? 1 : Math.max(tr, 1 - Math.exp(-dt * (R.lead ? 40 : 24)));   /* 包球時手直接到位（包的程度由 gr.w 慢慢加），手和手指才不會一個先到一個慢到 */   // tr＝舉球包著球：手直接跟著球
    const cur = R.cur[sd] || (R.cur[sd] = { S: src.S.clone(), E: src.E.clone(), W: src.W.clone(), F: src.F.clone(), N: src.N.clone() });
    for (const n of ['S', 'E', 'W', 'F', 'N']) cur[n].lerp(src[n], rate); cur.F.normalize(); cur.N.normalize();
    const own = kind !== 'swing' || sd === 'r' ? 1 : 0.25, S = toW(cur.S), W = toW(cur.W.clone().addScaledVector(kick.p, own)), hint = toW(cur.E.clone().addScaledVector(kick.p, own * 0.5));
    if (gr) S.lerp(toW(V(sx * 0.2, -0.07, 0.16)), gr.w);   // 12-10 舉球包球：肩膀往上、往後藏在鏡頭旁邊，兩手才都搆得到額頭上方的球
    if (SPK && sd === 'r' && SPK.k > 0.01) { W.lerp(SPK.W, SPK.k); S.lerp(toW(V(0.2, 0.12, 0.2)), SPK.k); }   /* 扣球碰球前後：肩膀往上、往後藏在鏡頭旁邊（往前會連袖子一起進畫面），手才伸得到球後面 */
    const ln = R['len_' + sd] || (R['len_' + sd] = [wpos(up).distanceTo(wpos(lo)), wpos(lo).distanceTo(wpos(ha))]), L1 = ln[0], L2 = ln[1];
    if (R.sd && R.st > 0.001) S.lerp(W.clone().addScaledVector(dirW(V(-sx * R.sd[0], R.sd[1], R.sd[2])).normalize(), -(L1 + L2) * 0.984), R.st * (gr ? 1 - gr.w : 1));   /* 手還包著球往上送：肩膀先不拉直（不然肩膀、袖子跟著上來跑進畫面） */
    if (SPK && sd === 'r' && SPK.k > 0.01) { const ex = W.distanceTo(S) - (L1 + L2) * 0.97; if (ex > 0) S.addScaledVector(W.clone().sub(S).normalize(), Math.min(0.45, ex) * SPK.k); }   /* 12-10 使用者「四個動作都要用正確部位接觸」：球比手高 20 cm 以上時（判定照舊收），肩膀再往球那邊（上方、鏡頭後面，看不到）送最多 45 cm，手掌才搆得到球 */
    const d = W.clone().sub(S); let len = d.length(); d.normalize();
    const max = (L1 + L2) * 0.985; if (len > max) { const push = Math.min(len - max, 0.06 + (SPK && sd === 'r' ? 0.15 * SPK.k : 0)); S.addScaledVector(d, push); len = Math.min(len - push, max); }   // 搆不到：肩膀最多往前送 6 公分，再遠手就停在伸直的地方（以前整個肩膀推到畫面裡，袖子佔半個畫面）
    len = Math.max(len, Math.abs(L1 - L2) + 0.02);
    const c = Math.max(-1, Math.min(1, (L1 * L1 + len * len - L2 * L2) / (2 * L1 * len))), pole = hint.sub(S); pole.addScaledVector(d, -pole.dot(d)); if (pole.lengthSq() < 1e-6) pole.copy(dirW(V(sx, -1, 0.2))).addScaledVector(d, -dirW(V(sx, -1, 0.2)).dot(d)); pole.normalize();
    const u = d.clone().multiplyScalar(c).addScaledVector(pole, Math.sqrt(1 - c * c)), l = d.clone().multiplyScalar(len).addScaledVector(u, -L1).normalize();
    const Zu = pole.clone().negate().addScaledVector(u, pole.dot(u)).normalize(), qu = frame(u.clone().negate(), Zu), X = V(1, 0, 0).applyQuaternion(qu), ql = frame(l.clone().negate(), V(0, 0, 0).crossVectors(X, l.clone().negate()));
    up.position.copy(up.parent.worldToLocal(S.clone())); up.updateMatrixWorld(true);
    setWorldQ(up, qu.clone().multiply(T.C['upperarm_' + sd])); setWorldQ(lo, ql.clone().multiply(T.C['lowerarm_' + sd]));
    // 手掌：手指朝 F、掌心朝 N；手指和前臂的夾角不超過人折得到的角度（約 48°，扣球下壓放寬），再加上被球撞到往後折
    let f = dirW(cur.F).normalize(); const n = dirW(cur.N);
    if (SPK && sd === 'r' && SPK.k > 0.01) { f.lerp(SPK.f, SPK.k).normalize(); n.lerp(SPK.n, SPK.k); }
    const lim = gr ? 3 : LIMIT[kind] ?? 0.84, bend = f.angleTo(l);   /* 包球：手腕照手型擺，不限制（限制了左右會差一點，手指就插進球裡） */
    if (bend > lim) f = l.clone().lerp(f, 0).applyQuaternion(Q().setFromAxisAngle(V(0, 0, 0).crossVectors(l, f).normalize(), lim));
    if (kick.r && own === 1) { const ax = V(0, 0, 0).crossVectors(n, f).normalize(), q = Q().setFromAxisAngle(ax, kick.r); f.applyQuaternion(q); n.applyQuaternion(q); }
    n.addScaledVector(f, -n.dot(f)).normalize();
    const rest = T.handRest[sd], mL = new THREE.Matrix4().makeBasis(rest.fl, rest.nl, V(0, 0, 0).crossVectors(rest.fl, rest.nl)), mT = new THREE.Matrix4().makeBasis(f, n, V(0, 0, 0).crossVectors(f, n));
    const qh = Q().setFromRotationMatrix(mT.multiply(mL.transpose())), dq = qh.clone().multiply(ql.clone().multiply(T.C['hand_' + sd]).invert());
    let tw = 2 * Math.atan2(dq.x * l.x + dq.y * l.y + dq.z * l.z, dq.w); tw = Math.atan2(Math.sin(tw), Math.cos(tw));
    rotWorld(lo, l, tw * (TWIST[kind] || 0.6)); setWorldQ(ha, qh);   // 手腕轉動的量大部分給前臂（真人的前臂會跟著轉，手腕才不會像擰毛巾）
    const names = FINGER_BONES(sd), want = T.hands[sd === 'l' && swinging ? 'fpopen' : hk][sd], fc = R.f[sd] || (R.f[sd] = want.map(q => q.clone()));
    names.forEach((nm, j) => B[nm].quaternion.copy(fc[j].slerp(want[j], kind === 'swing' ? 1 - Math.exp(-dt * 40) : k)));
    if (gr) { const a = names.map((nm) => B[nm].quaternion.clone()); setFingers(R, sd, gripX(sexI, gr.open || 0)); names.forEach((nm, j) => B[nm].quaternion.copy(a[j]).slerp(B[nm].quaternion.clone(), gr.w)); }
    if (BP) {   // 跟接球的手混合（按下 V、放開時平滑切換）
      const w = R.w, t = BP[sd], pos = wpos(up).clone().lerp(t.p, w), q1 = up.getWorldQuaternion(Q()).slerp(t.qu, w), q2 = lo.getWorldQuaternion(Q()).slerp(t.ql, w), q3 = ha.getWorldQuaternion(Q()).slerp(t.qh, w);
      up.position.copy(up.parent.worldToLocal(pos)); up.updateMatrixWorld(true); setWorldQ(up, q1); setWorldQ(lo, q2); setWorldQ(ha, q3);
      for (const nm of names) if (bp[nm]) B[nm].quaternion.slerp(bp[nm], w);
    }
    up.updateMatrixWorld(true);
  }
  if (gr) for (const sd of ['l', 'r']) { const u = B['upperarm_' + sd], m = toW(arms[sd].W.clone().addScaledVector(kick.p, 1)).sub(wpos(B['hand_' + sd])).multiplyScalar(gr.w); if (m.length() > 0.04) m.setLength(0.04);   /* 最多挪 4 公分：肩膀不會被拉進畫面 */ u.position.copy(u.parent.worldToLocal(wpos(u).add(m))); u.updateMatrixWorld(true); }
  if (gr) { const cW = toW(gr.c); for (const sd of ['l', 'r']) unclip(R, sd, cW, 0.118 + (T.s === 'f' ? 0.0068 : 0.0075)); }
}
