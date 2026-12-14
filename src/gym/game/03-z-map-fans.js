// ---------------------------------------------------------------- 沙灘的觀眾（2026-12-15 使用者：「沙灘好像也需要觀眾？在觀賽台上的，還有一點點站在靠海那側沙灘上的人，這邊一點點就好不然會擋到海的風景」）
// 立體的小人（不是貼圖：玩家會跑到看台前面，貼圖會穿幫），全部併成一件、只多畫 1 次；平常輕輕晃，得分時舉手歡呼（頂點程式算，不用每格改資料）
// 靠海那側只有 5 個人，都在 |x| 9 公尺以外：從球場中間、從看台往海看都不會擋到
const FANS = { u: { uFanT: { value: 0 }, uFanC: { value: 0 } }, sum: 0, t: 9 };
const FAN_SKIN = ['#F0C7A2', '#E3B088', '#CF9A70', '#B37B52', '#8A5A3B'], FAN_HAIR = ['#1B1512', '#2A1D16', '#4A3020', '#7A5230', '#C79A55'];
const FAN_TOP = ['#F7F3EA', '#F7F3EA', '#F2B632', '#EE6A4A', '#1FA597', '#3E86C8', '#27406F', '#E88FA2', '#8CC9B4', '#F3D9A6'], FAN_LOW = ['#2B3B5E', '#E9DFC8', '#4C7FA8', '#C9653F', '#3B3F46', '#F4F1EA'];
// 一個人：list＝收零件的地方；m＝放哪裡（原點＝坐的地方／站的地面，面向 -z）；o.sit 坐著、o.squat 蹲著、o.s 身高倍數、o.r 亂數
function fanPerson(list, m, o) {
  const r = o.r, pick = (a) => a[Math.floor(r() * a.length)], seg = MAP_LITE ? 5 : 7, ph = r(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const skin = pick(FAN_SKIN), hair = pick(FAN_HAIR), top = o.top || pick(FAN_TOP), low = pick(FAN_LOW), fem = o.fem ?? r() < 0.48, hat = r();
  const M = m.clone().multiply(new THREE.Matrix4().makeScale(o.s, o.s, o.s)), hip = o.sit ? 0.1 : o.squat ? 0.34 : 0.9, L = new THREE.Matrix3().setFromMatrix4(M);
  // g＝平常的樣子、g2＝歡呼時的樣子（頂點順序一樣，差多少存在 aFan，顯示卡自己補中間）
  const add = (g, col, g2 = null) => {
    g = g.index ? g.toNonIndexed() : g; g2 = g2 && g2.index ? g2.toNonIndexed() : g2;
    const p = g.attributes.position, n = p.count, A = new Float32Array(n * 4), H = new Float32Array(n);
    for (let i = 0; i < n; i++) { if (g2) v.fromBufferAttribute(g2.attributes.position, i).sub(new THREE.Vector3().fromBufferAttribute(p, i)).applyMatrix3(L); else v.set(0, 0, 0); A.set([v.x, v.y, v.z, ph], i * 4); H[i] = Math.max(0, p.getY(i) - hip); }
    g = mapCol(g, col, M); g.setAttribute('aFan', new THREE.BufferAttribute(A, 4)); g.setAttribute('aFanH', new THREE.BufferAttribute(H, 1)); list.push(g);
  };
  const limb = (a, b, rad) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(), g = new THREE.CapsuleGeometry(rad, len, 1, seg); return g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const ball = (x, y, z, a, b, c, w = seg + 2, h = seg) => new THREE.SphereGeometry(1, w, h).scale(a, b, c).translate(x, y, z);
  // 腿：短褲蓋到大腿一半，下面光腳丫或拖鞋
  for (const s of [-1, 1]) {
    const w = 0.02 * r(), h = [s * 0.085, hip - (o.sit ? 0.02 : 0.02), 0], k = o.sit ? [s * (0.11 + w * 2), 0.07, -0.47] : o.squat ? [s * 0.17, 0.4, -0.34] : [s * (0.1 + w), 0.47, -0.03 * (s > 0 ? 1 : 0)], f = o.sit ? [s * (0.11 + w), -0.5, -0.5 + w * 3] : o.squat ? [s * 0.14, 0.07, -0.12] : [s * (0.11 + w * 2), 0.07, 0.02];
    add(limb(h, k, 0.062), skin); add(limb(k, f, 0.047), skin); add(ball(f[0], f[1] - 0.035, f[2] - 0.05, 0.05, 0.035, 0.115, seg, 4), r() < 0.6 ? '#F4EFE6' : skin);
    const t = fem && !o.squat ? 0.42 : 0.6; add(limb(h, [h[0] + (k[0] - h[0]) * t, h[1] + (k[1] - h[1]) * t, h[2] + (k[2] - h[2]) * t], 0.084), low);
  }
  const lean = o.squat ? -0.2 : o.sit ? -0.05 - 0.1 * r() : 0, cy = hip + 0.43, cz = lean, sh = fem ? 0.165 : 0.195;
  // 身體：上寬下窄，前後扁；肩膀圓圓的
  { const g = new THREE.CylinderGeometry(sh * 0.86, fem ? 0.125 : 0.145, 0.42, seg + 2, 1, true); g.scale(1, 1, 0.64); g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, lean / 0.42, 0, 0)); g.translate(0, hip + 0.21, lean / 2); add(g, top); }
  add(ball(0, cy - 0.015, cz, sh, 0.085, 0.105), top); add(ball(0, hip + 0.01, 0, 0.15, 0.09, 0.115), low);
  add(limb([0, cy + 0.03, cz], [0, cy + 0.13, cz - 0.015], 0.045), skin);
  // 頭：臉、頭髮（女生多一束長髮）、草帽或鴨舌帽、眼睛
  const hy = cy + 0.245, hz = cz - 0.025;
  add(ball(0, hy, hz, 0.102, 0.126, 0.112), skin);
  { const g = new THREE.SphereGeometry(1, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(0.116, 0.137, 0.126); g.rotateX(0.5); g.translate(0, hy + 0.012, hz + 0.014); add(g, hair); }
  if (fem) add(ball(0, hy - 0.11, hz + 0.085, 0.085, 0.17, 0.045), hair);
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(0.02, 0.032).rotateY(Math.PI).translate(s * 0.038, hy - 0.002, hz - 0.112), '#241C1A');
  if (hat < 0.2) { add(new THREE.CylinderGeometry(0.21, 0.22, 0.012, seg + 5).translate(0, hy + 0.07, hz), '#E3C58B'); add(new THREE.CylinderGeometry(0.095, 0.122, 0.1, seg + 3).translate(0, hy + 0.12, hz), '#E3C58B'); }
  else if (hat < 0.4) { const c = pick(['#EE6A4A', '#1FA597', '#F7F3EA', '#27406F']); const g = new THREE.SphereGeometry(1, seg + 2, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.121, 0.115, 0.131); add(g.translate(0, hy + 0.03, hz + 0.008), c); add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, seg + 3).scale(0.95, 1, 0.8).translate(0, hy + 0.045, hz - 0.14), c); }
  // 手：平常放腿上／垂著／拿東西；歡呼時舉起來
  const arm = (s, e, h, e2, h2) => {
    const S = [s * (sh + 0.012), cy - 0.02, cz], q = (a) => [a[0] * s, hip + a[1], cz + a[2]], E = q(e), Hh = q(h), E2 = q(e2), H2 = q(h2);
    const mid = (a, b) => [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55, a[2] + (b[2] - a[2]) * 0.55];
    add(limb(S, E, 0.04), skin, limb(S, E2, 0.04)); add(limb(E, Hh, 0.034), skin, limb(E2, H2, 0.034)); add(limb(S, mid(S, E), 0.056), top, limb(S, mid(S, E2), 0.056));
    return [Hh, H2];
  };
  const a = o.sit ? r() * 0.8 : o.arm ?? 1, j = () => (r() - 0.5) * 0.05;
  for (const s of [-1, 1]) {
    const e2 = [0.3 + j(), 0.56 + j(), -0.06], h2 = [0.2 + j() * 2, 0.86 + j(), -0.08 + j()];
    const [e, h] = a < 0.5 ? [[0.25 + j(), 0.2, -0.06], [0.12 + j(), 0.07, -0.3 + j()]]   // 手放大腿
      : a < 0.65 ? [[0.22, 0.2, -0.12], [0.05, 0.3 + j(), -0.3]]   // 拍手
      : a < 0.8 ? [[0.23, 0.19, -0.16], [0.1, 0.5, -0.28]]   // 托著下巴、拿手機
      : a === 2 && s > 0 ? [[0.24, 0.34, -0.2], [0.1, 0.62, -0.28]]   // 站著的人用手遮太陽看球
      : [[0.23 + j(), 0.18, 0.03], [0.2 + j(), -0.06, -0.06]];   // 站著垂下來
    const [p1, p2] = arm(s, e, h, e2, h2);
    if (o.stick) { const st = (p, d) => limb(p, [p[0] + d[0], p[1] + d[1], p[2] + d[2]], 0.035); add(st(p1, [-0.04 * s, 0.3, -0.14]), o.stick, st(p2, [0.1 * s, 0.36, -0.05])); }
  }
}
// 整群：看台坐七成左右（中間坐得比較滿），靠海那側 5 個人
function mapBuildFans(hd) {
  const P = [], r = rnd32(215), full = MAP_LITE ? 0.42 : 0.74;
  for (let s = 0; s < 6; s++) for (let i = 0; i < 26; i++) {
    const x = -10.6 + i * 0.85, n = r(), k = full * (1.12 - 0.35 * Math.pow(Math.abs(x) / 10.6, 2)) * (s === 5 ? 0.8 : 1); if (n > k) continue;
    const kid = r() < 0.12; fanPerson(P, mapM4(x + (r() - 0.5) * 0.08, s * 0.45 + 0.6 - 0.02, hd + 1.2 + s * 0.85 + 0.08, (r() - 0.5) * 0.4 + x * 0.018), { r, sit: true, s: kid ? 0.78 : 0.94 + r() * 0.12, stick: r() < 0.14 ? (r() < 0.5 ? '#FF8A2A' : '#17B3A3') : null });
  }
  for (const [x, z, o] of [[12.1, -12.9, { s: 1.04, fem: false, arm: 2 }], [12.75, -13.1, { s: 0.96, fem: true, top: '#F7F3EA' }], [-9.2, -12.9, { s: 1.0, fem: true, top: '#F2B632' }], [-11.5, -12.5, { s: 0.66, squat: true, top: '#3E86C8' }], [-16.4, -13.0, { s: 1.03, fem: false, arm: 1 }]]) {
    const ry = o.squat ? Math.atan2(-1, -0.45) : Math.atan2(x * 0.75, z - 1);   // 看向場上；小朋友看著沙堡
    fanPerson(P, mapM4(x, mapGroundY(x, z) - 0.02, z, ry), { r, ...o });
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.5, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'mapFans1';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FANS.u);
    sh.vertexShader = 'attribute vec4 aFan; attribute float aFanH; uniform float uFanT, uFanC;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { float p = aFan.w * 6.2832, late = fract(aFan.w * 7.3);   // 每個人晚一點點才舉手、有人不舉
    float c = late > 0.88 ? 0.0 : smoothstep(late * 0.35, late * 0.35 + 0.4, uFanC);
    transformed += aFan.xyz * c * (0.9 + 0.1 * sin(uFanT * 11.0 + p));
    transformed.x += aFanH * (0.02 * sin(uFanT * 0.9 + p) + 0.05 * c * sin(uFanT * 5.5 + p));
    transformed.y += c * 0.09 * abs(sin(uFanT * 6.5 + p)); }`);
  };
  const m = new THREE.Mesh(mergeGeometries(P, false), mat); m.castShadow = !MAP_LITE; m.receiveShadow = true; m.raycast = () => {}; m.userData.fans = true; FANS.mesh = m; FANS.sum = fanScore(); FANS.t = 9;
  return [m];
}
const fanScore = () => VM.on && VM.sc ? VM.sc[0] + VM.sc[1] : 0;
function mapFansTick(dt) {   // 有人得分 → 歡呼 2.4 秒
  const s = fanScore(); if (s !== FANS.sum) { if (s > FANS.sum) FANS.t = 0; FANS.sum = s; }
  FANS.t += dt; FANS.u.uFanT.value += dt; FANS.u.uFanC.value = clamp(FANS.t * 3, 0, 1) * clamp((2.4 - FANS.t) * 1.6, 0, 1);
}
