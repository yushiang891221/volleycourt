// 頭髮甩動（2026-12-13 使用者：「轉動人物或是跳起來，他馬尾都不會跟著甩」）
// 做法：每個人算一顆（馬尾）或兩顆看不見的小球，用彈簧掛在頭上，頭轉、跳、跑的時候小球會慢半拍；
//   慢的角度交給顯示卡，把頭髮繞著綁點（馬尾）或頭中心（其他長頭髮）轉過去：越靠近髮尾轉越多，長度不變、不會拉長。
//   每個人每格只算幾個數字，頂點都在顯示卡上動，手機、12 人場也不會變慢。
// 頭髮座標：VRoid 頭朝 -Z，所以 +Z＝往後、+Y＝上。只動畫面
import * as THREE from 'three';
import { olMat, olShader } from './look-shade.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), rad = (d) => d * Math.PI / 180;
// k 彈力、c 跟著頭一起慢下來的阻力、air 空氣阻力（跑步時往後飄）；len 小球離綁點多遠（頭髮座標，公尺）
// side／back／fwd 最多甩幾度（往前很小：頭髮不可以甩進頭、脖子裡）、lift 往下掉時飄起來的程度、hang 頭歪的時候有多想垂直往下
const TUNE = {
  high: { k: 50, c: 3.6, air: 1.9, len: 0.24, side: 52, back: 58, fwd: 9, lift: 0.95, hang: 0.5 },
  low: { k: 50, c: 3.6, air: 1.9, len: 0.27, side: 40, back: 52, fwd: 3, lift: 0.85, hang: 0.5 },
  loose: { k: 62, c: 4.6, air: 1.6, len: 0.3, side: 15, back: 20, fwd: 2.5, lift: 0.6, hang: 0.35, yaw: 24 },
  // 12-22 聖誕帽垂下來的尖端（使用者「帽子尾巴不會甩」）：布比頭髮硬一點；尖端朝後，「往後」＝往上翹、「往前」＝往下掉（後腦在前面擋著，給比馬尾多）
  santa: { k: 40, c: 3.2, air: 1.7, len: 0.12, side: 36, back: 30, fwd: 22, lift: 0.3, hang: 0 },
};
const GLSL = `attribute float hw;
uniform vec3 uHp, uHr1, uHr2;
uniform float uHf;
vec3 hairR() {
  vec3 r = mix(uHr1, uHr2, hw) * hw, q = position - uHp, a = cross(q, vec3(0.0, 1.0, 0.0));
  return r + a * (uHf * hw / max(length(a), 1e-4));
}
vec3 hairTurn(vec3 v, vec3 r) {
  float a = length(r); if (a < 1e-4) return v;
  vec3 n = r / a; return v * cos(a) + cross(n, v) * sin(a) + n * dot(n, v) * (1.0 - cos(a));
}
`;
const uniforms = () => ({ uHp: { value: V(0, 0, 0) }, uHr1: { value: V(0, 0, 0) }, uHr2: { value: V(0, 0, 0) }, uHf: { value: 0 } });
const END = '\n transformed = uHp + hairTurn(transformed - uHp, hairR());';
function patchHair(m, U) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = GLSL + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = hairTurn(objectNormal, hairR());').replace('#include <begin_vertex>', '#include <begin_vertex>' + END);
  };
  m.customProgramCacheKey = () => 'hair'; return m;
}
// 外框線要跟著同樣甩：外框材質原本是大家共用的，會動的頭髮各自一份（著色程式還是共用同一個）
function outline(U, w) {
  const m = olMat(new THREE.MeshBasicMaterial({ color: 0x2A1E1C, side: THREE.BackSide }));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); olShader(sh, w, 'hairTurn(normal, hairR())', 0.03);
    sh.vertexShader = GLSL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + END);
  };
  m.customProgramCacheKey = () => 'hairOl'; return m;
}
// 每個點甩多少（0 不動～1 跟著甩到底）；同一個髮型的模型共用，只算一次。回傳最大值
function weights(geo, f) {
  if (!geo.attributes.hw) {
    const p = geo.attributes.position, a = new Float32Array(p.count); let top = 0;
    for (let i = 0; i < p.count; i++) top = Math.max(top, a[i] = f(i, p));
    geo.setAttribute('hw', new THREE.BufferAttribute(a, 1)); geo.userData.hwMax = top;
  }
  return geo.userData.hwMax;
}
const body = (kind, g, pivot, d0) => {
  const T = TUNE[kind], d = d0.clone().normalize(), side = V(1, 0, 0), bk = V(0, 0, 1).addScaledVector(d, -d.z).normalize();
  return { T, g, p: pivot.clone(), d, side, bk, axS: V(0, 0, 0).crossVectors(d, side), axB: V(0, 0, 0).crossVectors(d, bk), U: uniforms(), x: null, v: V(0, 0, 0), t: V(0, 0, 0), yaw: 0, yv: 0, f: null, r1: V(0, 0, 0), r2: V(0, 0, 0), rv: V(0, 0, 0) };
};
// parts＝[{ g 頭髮那一組, box 那顆頭臉皮的大小 }]；tail＝{ g, kind, pivot, dir }（程式做的馬尾才有）；
// hat＝{ g, kind, pivot, dir, meshes }（聖誕帽：meshes 的幾何已經帶 hw，外框線是 g 裡 userData.of 指向它的）
export function hairSwayInit(R, parts, tail, hat) {
  const list = [], tb = tail ? body(tail.kind, tail.g, tail.pivot, tail.dir) : null;
  if (tb) tb.U.uHp.value.copy(tail.pivot);
  for (const { g, box } of parts) {
    const S = (box.max.y - box.min.y) / 0.233, C = V(0, box.min.y + 0.145 * S, (box.min.z + box.max.z) / 2); let lb = null;
    for (const o of g.children) {
      if (!o.isMesh || !o.userData.hair || o.userData.still || o.userData.of) continue;
      let B;
      if (o.userData.tail) { if (!tb) continue; const uv = o.geometry.attributes.uv; weights(o.geometry, (i) => 1 - (1 - Math.min(1, uv.getY(i))) ** 2.2); B = tb; }
      else {   // 其他頭髮：離頭中心越遠甩越多；貼著頭的瀏海、頭皮不動，臉旁邊的只動一半（不會甩進脖子）
        const top = weights(o.geometry, (i, p) => { const x = p.getX(i), y = p.getY(i) - C.y, z = p.getZ(i) - C.z, w = Math.max(0, Math.min(1, (Math.hypot(x, y, z) / S - 0.125) / 0.2)); return w * (y > 0.02 * S ? 0.5 : 1) * (z < 0 ? 0.5 : 1); });
        if (top < 0.06) continue;
        if (!lb) { lb = body('loose', g, C, V(0, -1, 0)); lb.U.uHp.value.copy(C); list.push(lb); } B = lb;
      }
      patchHair(o.material, B.U);
      for (const q of g.children) if (q.userData.of === o) q.material = outline(B.U, o.userData.tail ? 0.0007 : q.userData.olw || 0.0016);
    }
  }
  if (tb) list.push(tb);
  if (hat && hat.meshes.length) {
    const hb = body(hat.kind, hat.g, hat.pivot, hat.dir); hb.U.uHp.value.copy(hat.pivot); list.push(hb);
    for (const o of hat.meshes) { patchHair(o.material, hb.U); for (const q of hat.g.children) if (q.userData.of === o) q.material = outline(hb.U, q.userData.olw || 0.0014); }
  }
  R.sway = list.length ? list : null;
}
const M = new THREE.Matrix4(), Mr = new THREE.Matrix3(), Mi = new THREE.Matrix3(), P = V(0, 0, 0), D = V(0, 0, 0), T0 = V(0, 0, 0), A = V(0, 0, 0), F = V(0, 0, 0), H = V(0, 0, 0), vt = V(0, 0, 0), up = V(0, 0, 0);
const soft = (a, m) => m * Math.tanh(a / m);
export function hairSwayStep(R, dt) {
  if (!R.sway || !(dt > 0)) return;
  const head = R.B.head; head.updateWorldMatrix(true, false);
  for (const S of R.sway) {
    const T = S.T; M.multiplyMatrices(head.matrixWorld, S.g.matrix); Mr.setFromMatrix4(M);
    const sc = Math.hypot(M.elements[4], M.elements[5], M.elements[6]), L = T.len * sc;
    P.copy(S.p).applyMatrix4(M); D.copy(S.d).applyMatrix3(Mr).normalize();
    // 頭歪著、趴著：髮尾往地面垂。原本就往後翹的角度留著（頭正正的時候剛好是做好的樣子）
    H.copy(S.bk).applyMatrix3(Mr).setY(0); if (H.lengthSq() > 1e-6) H.normalize();
    A.copy(H).multiplyScalar(Math.sqrt(Math.max(0, 1 - S.d.y * S.d.y))).setY(S.d.y); D.lerp(A, T.hang).normalize();
    T0.copy(P).addScaledVector(D, L);
    F.set(0, 0, -1).applyMatrix3(Mr).normalize(); up.set(0, 1, 0).applyMatrix3(Mr).normalize();
    if (!S.x || dt > 0.2 || S.t.distanceTo(T0) > 1.2) { S.x = T0.clone(); S.v.set(0, 0, 0); S.t.copy(T0); S.f = F.clone(); S.yaw = S.yv = 0; S.r2.set(0, 0, 0); S.rv.set(0, 0, 0); }
    vt.copy(T0).sub(S.t).divideScalar(dt); if (vt.length() > 12) vt.setLength(12);
    const dy = T.yaw ? Math.atan2(A.crossVectors(S.f, F).dot(up), S.f.dot(F)) : 0; S.f.copy(F); S.yaw -= Math.max(-0.6, Math.min(0.6, dy));
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 1; i <= n; i++) {   // 頭的位置在這一格裡平均移動；頭往下掉時重力一起算（差別就是飄起來）
      H.copy(S.t).lerp(T0, i / n);
      A.copy(H).sub(S.x).multiplyScalar(T.k).addScaledVector(S.v, -T.c - T.air).addScaledVector(vt, T.c);
      S.v.addScaledVector(A, h); S.x.addScaledVector(S.v, h);
      if (T.yaw) { S.yv += (-55 * S.yaw - 5 * S.yv) * h; S.yaw += S.yv * h; }
    }
    S.t.copy(T0);
    // 小球跟「頭正正時髮尾的位置」差多少 → 往旁邊、往後各轉幾度
    A.copy(S.x).sub(P); Mi.copy(Mr).invert(); A.applyMatrix3(Mi).divideScalar(T.len);   // 頭髮座標、以頭髮長度為 1
    const ax = A.dot(S.d), s = A.dot(S.side), b = A.dot(S.bk), lift = Math.max(0, 1 - ax) * T.lift;
    // 12-30 頭往前低（扣球、發球揮完手）：長頭髮本來就已經斜斜往後了，再往後飄加整圈撐開會變成一頂斗笠 → 頭越低，飄和撐開越少
    const tail = !T.yaw, low = tail ? 1 : 1 - 0.85 * Math.max(0, Math.min(1, -F.y / 0.35)), bm = rad(T.back) * low;
    const as = soft(s, rad(T.side)), b1 = b + (tail ? lift : 0), ab = b1 >= 0 ? soft(b1, bm) : soft(b1, rad(T.fwd));
    S.r1.copy(S.axS).multiplyScalar(as).addScaledVector(S.axB, ab); if (T.yaw) S.r1.y += soft(S.yaw, rad(T.yaw));
    for (let i = 0; i < n; i++) { A.copy(S.r1).sub(S.r2).multiplyScalar(150).addScaledVector(S.rv, -15); S.rv.addScaledVector(A, h); S.r2.addScaledVector(S.rv, h); }   // 髮尾再慢半拍：甩起來是彎的，不是一根棍子
    // 髮尾那份也不能往前甩過頭
    const bf = S.r2.dot(S.axB), lim = -rad(T.fwd); if (bf < lim) S.r2.addScaledVector(S.axB, lim - bf);
    S.U.uHr1.value.copy(S.r1); S.U.uHr2.value.copy(S.r2); S.U.uHf.value = tail ? 0 : soft(lift, rad(12) * low);
  }
}
// 開賽前先編譯：會甩的頭髮用得到的每一種畫法
export function hairWarm(map, toon) {
  const geo = new THREE.PlaneGeometry(0.1, 0.1), U = uniforms(), out = [];
  for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const o of [{}, { alphaTest: 0.5 }, { transparent: true, depthWrite: false, forceSinglePass: true }]) out.push(new THREE.Mesh(geo, patchHair(toon({ map, side, ...o }), U)));
  out.push(new THREE.Mesh(geo, patchHair(toon({}), U)));   // 聖誕帽（沒有貼圖）
  out.push(new THREE.Mesh(geo, outline(U, 0.0016))); return out;
}
