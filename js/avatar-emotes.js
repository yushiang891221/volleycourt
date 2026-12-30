// 12-30 使用者挑的八個炫技：搖手指、噓、拍肩膀灰塵、指隊友、抱歉、擦地板（口袋掏毛巾、擦完放回去）、躺平、撞胸
//   這裡只管手指、手腕、上身的細節，由 avatar-real.js gesOnHand（av._ges）和 driveReal（av._cb）呼叫；腿、蹲、倒地的姿勢在 07-net.js 的 AVP、EMO_KEYS
//   撞胸是兩個人的時間對好的動作：07-z-chest.js 每格給 av._cb。都只動畫面，判定、位置不變
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const s01 = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, ramp = (t, a, b) => s01((t - a) / (b - a));
const wave = (t, a, b, n) => (t <= a || t >= b ? 0 : Math.sin(2 * Math.PI * n * (t - a) / (b - a)));   // a～b 秒之間來回 n 趟
export const TOWEL = { grab: 0.34, out: 0.74, down: 1.08, up: 2.42, back: 2.98, end: 3.3, n: 3 };   // 擦地板：抓到毛巾、拿出來、蹲到地上、擦完起身、塞回口袋、做完（秒）；n＝擦幾趟
const at = (o, X, a, b, c, ds) => o.clone().addScaledVector(X.ci, a * ds).addScaledVector(X.cf, b * ds).addScaledVector(X.cu, c * ds);
// 站好之後再把某一節骨頭對準一點（手腕整個移過去）
function pin(c, x, bone, want, W, pole, f, n) { const d = want.clone().sub(c.wpos(c.B[bone + '_' + x])); if (d.length() < 0.2) c.arm(x, W.clone().add(d), pole, f, n); }
const akimbo = (c, y) => {   // 插腰：手掌貼在腰側、手肘往外（跟掛電話一樣）
  const { ci, cf, cu } = c.axes(y), P = c.wpos(c.B.pelvis), S = c.wpos(c.B['upperarm_' + y]);
  c.arm(y, at(P, { ci, cf, cu }, 0.2, -0.02, 0.1, c.ds), at(S, { ci, cf, cu }, 0.6, -0.2, -0.1, 1), cf.clone().multiplyScalar(0.75).addScaledVector(cu, -0.55).addScaledVector(ci, -0.15), ci.clone().negate()); c.fing(y, 'natural'); c.B['hand_' + y].updateMatrixWorld(true);
};
const oneFinger = (c, x) => { c.fing(x, 'fist'); c.fing(x, 'block', /^index/); c.B['hand_' + x].updateMatrixWorld(true); };
const lean = (c, list, axis, k) => { for (const [n, a] of list) if (c.B[n]) c.rotWorld(c.B[n], axis, a * k); c.R.root.updateMatrixWorld(true); };

export const MORE = {
  // 搖手指：食指朝上，手腕左右搖三下，頭跟著輕輕搖，另一手插腰
  nono(c) {
    const { x, y, t, ds, w, fp } = c, q = wave(t, 0.2, 1.3, 3), X = c.axes(x);
    if (!fp) { c.rotWorld(c.B.head, V(0, 1, 0), -0.13 * q * w); lean(c, [['spine_02', 0.03], ['spine_03', 0.03]], X.cf, q * w); }
    const S = c.wpos(c.B['upperarm_' + x]), W = at(S, X, 0.13 + 0.035 * q, fp ? 0.36 : 0.32, fp ? 0.0 : -0.03, ds);
    c.arm(x, W, at(S, X, 0.35, -0.1, -0.6, 1), X.cu.clone().addScaledVector(X.ci, 0.48 * q).addScaledVector(X.cf, 0.12), X.cf.clone());
    oneFinger(c, x); akimbo(c, y);
  },
  // 噓：食指直直貼在嘴巴前面，身體微微往前湊
  shh(c) {
    const { x, t, ds, w, fp } = c, X0 = c.axes(x), fx = V(0, 0, 0).crossVectors(X0.cu, X0.cf).normalize(), go = ramp(t, 0.05, 0.3), sg = x === 'r' ? 1 : -1;
    if (!fp) { lean(c, [['spine_02', 0.07], ['spine_03', 0.08], ['neck_01', 0.05]], fx, go * w); c.rotWorld(c.B.head, X0.cf, 0.09 * sg * go * w); c.B.head.updateMatrixWorld(true); }
    const X = c.axes(x), S = c.wpos(c.B['upperarm_' + x]), H = c.wpos(c.B.head), fw = X.cf.clone().setY(0).normalize();
    const M = H.clone().addScaledVector(fw, (fp ? 0.3 : 0.148) * ds).add(V(0, (fp ? -0.16 : -0.05) * ds, 0)), f = X.cu.clone().addScaledVector(X.ci, -0.12), n = X.ci.clone().multiplyScalar(-1).addScaledVector(X.cf, -0.25), pole = at(S, X, 0.35, 0.15, -0.6, 1);
    const W = M.clone().addScaledVector(X.cu, -0.13 * ds).addScaledVector(X.ci, 0.02 * ds); c.arm(x, W, pole, f, n); oneFinger(c, x); pin(c, x, 'index_02', M, W, pole, f, n); oneFinger(c, x);
  },
  // 拍肩膀灰塵：慣用手在另一邊肩膀上往外撥三下，頭偏過去看著
  dust(c) {
    const { x, y, t, ds, w, fp } = c, X0 = c.axes(x), sg = x === 'r' ? 1 : -1, look = ramp(t, 0.05, 0.3) * (1 - ramp(t, 1.15, 1.45));
    if (!fp) { c.rotWorld(c.B.neck_01, V(0, 1, 0), 0.25 * sg * look * w); c.rotWorld(c.B.head, V(0, 1, 0), 0.3 * sg * look * w); c.rotWorld(c.B.head, X0.cf, -0.1 * sg * look * w); c.rotWorld(c.B['clavicle_' + y], X0.cf, -0.1 * sg * look * w); c.R.root.updateMatrixWorld(true); }
    const X = c.axes(x), S = c.wpos(c.B['upperarm_' + x]), O = c.wpos(c.B['upperarm_' + y]), T = 0.34, u = Math.max(0, t - 0.2) / T, k = u - Math.floor(u), out = t < 0.2 ? 0 : k < 0.45 ? s01(k / 0.45) : 1 - s01((k - 0.45) / 0.55), lift = t < 0.2 ? 0.03 : k < 0.45 ? 0 : 0.055 * Math.sin(Math.PI * (k - 0.45) / 0.55);
    const f = X.ci.clone().negate().addScaledVector(X.cu, 0.1 - 0.35 * out).addScaledVector(X.cf, -0.1), P = at(O, X, 0.075 - 0.1 * out, fp ? 0.36 : 0.035, (fp ? -0.1 : 0.085) + lift, ds);   // P＝手指要掃到的地方
    c.arm(x, P.addScaledVector(f.clone().normalize(), -0.1 * ds), at(S, X, 0.1, 0.5, -0.35, 1), f, X.cu.clone().negate().addScaledVector(X.cf, -0.25)); c.fing(x, 'spike'); c.B['hand_' + x].updateMatrixWorld(true);
  },
  // 指隊友：靠近他那邊的手直直指過去、點兩下，頭轉向他；他在背後就側身往後指
  point(c) {
    const { t, ds, w, fp, av, B } = c; let x = c.x; const X0 = c.axes('l'), C = c.wpos(B.upperarm_l).add(c.wpos(B.upperarm_r)).multiplyScalar(0.5), fw = X0.cf.clone().setY(0).normalize(), lf = V(fw.z, 0, -fw.x);   // lf＝自己的左邊
    let a = 0, dn = 0; if (av._ptAt) { const d = av._ptAt.clone().sub(C); a = Math.atan2(d.dot(lf), d.dot(fw)); dn = Math.max(-0.35, Math.min(0.25, d.y / Math.max(0.6, Math.hypot(d.x, d.z)))); }
    const G = c.G; if (!G.sd) G.sd = Math.abs(a) < 0.25 ? x : a > 0 ? 'l' : 'r'; x = G.sd; const lim = fp ? 0.55 : 1.95;   /* 第一人稱指太旁邊就看不到自己的手 */ a = Math.max(-lim, Math.min(lim, a));
    if (!fp) { const tw = a * 0.34 * w; for (const n of ['spine_01', 'spine_02', 'spine_03']) c.rotWorld(B[n], V(0, 1, 0), tw / 3); c.rotWorld(B.neck_01, V(0, 1, 0), a * 0.18 * w); c.rotWorld(B.head, V(0, 1, 0), a * 0.2 * w); c.R.root.updateMatrixWorld(true); }
    const D = fw.clone().multiplyScalar(Math.cos(a)).addScaledVector(lf, Math.sin(a)).add(V(0, dn + (fp ? 0.02 : 0), 0)).normalize(), X = c.axes(x), S = c.wpos(B['upperarm_' + x]), L = S.distanceTo(c.wpos(B['lowerarm_' + x])) + c.wpos(B['lowerarm_' + x]).distanceTo(c.wpos(B['hand_' + x]));
    const go = ramp(t, 0.08, 0.26) - 0.2 * Math.max(0, wave(t, 0.42, 0.92, 1)) , r = L * (0.55 + 0.42 * go);
    c.arm(x, S.clone().addScaledVector(D, r), at(S, X, 0.35, 0, -0.5, 1), D, V(0, -1, 0).addScaledVector(X.ci, -0.35)); oneFinger(c, x);
    if (x !== c.x) { const Y = c.axes(c.x), S2 = c.wpos(B['upperarm_' + c.x]); c.arm(c.x, at(S2, { ci: Y.ci, cf: Y.cf, cu: V(0, 1, 0) }, 0.09, 0.05, -0.5, ds), at(S2, Y, 0.35, -0.5, -0.2, 1), V(0, -1, 0).addScaledVector(Y.cf, 0.15), Y.ci.clone().negate()); c.fing(c.x, 'natural'); B['hand_' + c.x].updateMatrixWorld(true); }   // 用另一隻手指的時候，慣用手垂在身體旁邊
  },
  // 抱歉：雙手合十在臉前面，微微鞠躬、低頭
  sorry(c) {
    const { t, ds, w, fp, B } = c, X0 = c.axes('l'), fx = V(0, 0, 0).crossVectors(X0.cu, X0.cf).normalize(), bow = ramp(t, 0.12, 0.45) * (1 - ramp(t, 1.15, 1.5));
    if (!fp) lean(c, [['spine_01', 0.12], ['spine_02', 0.14], ['spine_03', 0.1], ['neck_01', 0.1], ['head', 0.12]], fx, bow * w);
    const X = c.axes('l'), C = c.wpos(B.upperarm_l).add(c.wpos(B.upperarm_r)).multiplyScalar(0.5), f = X.cu.clone().multiplyScalar(0.95).addScaledVector(X.cf, 0.3).normalize(), P = C.clone().addScaledVector(X.cf, 0.27 * ds).addScaledVector(X.cu, (fp ? 0.1 : 0.05) * ds);
    for (const [x, o] of [['l', 1], ['r', -1]]) { const S = c.wpos(B['upperarm_' + x]); c.arm(x, P.clone().addScaledVector(X.ci, o * 0.026 * ds).addScaledVector(f, -0.085 * ds), S.addScaledVector(X.ci, o * 0.55).addScaledVector(X.cu, -0.35), f.clone().addScaledVector(X.ci, -o * 0.12), X.ci.clone().multiplyScalar(-o)); c.fing(x, 'hi5'); B['hand_' + x].updateMatrixWorld(true); }
  },
  // 擦地板：從褲子口袋掏毛巾 → 蹲下去左右擦三趟 → 站起來塞回口袋。av._lkY 不用，地板高度＝人站的高度
  towel(c) {
    const { x, y, t, ds, fp, B, av } = c, K = TOWEL, X = c.axes(x), S = c.wpos(B['upperarm_' + x]), PW = new THREE.Vector3(), P = c.wpos(B.pelvis), up = V(0, 1, 0), fw = X.cf.clone().setY(0).normalize(), sd = V(0, 0, 0).crossVectors(up, fw).multiplyScalar(x === 'l' ? 1 : -1), H = { ci: sd, cf: fw, cu: up };
    const pocket = at(P, H, 0.19, 0.0, -0.045, ds), show = at(S, H, 0.03, 0.34, -0.16, ds), gy = av.g.getWorldPosition(V(0, 0, 0)).y, q = wave(t, K.down, K.up - 0.06, K.n);
    const wipe = at(V(P.x, gy + 0.045 * ds, P.z), H, -0.1 + 0.23 * q, 0.5 + 0.04 * Math.cos(2 * Math.PI * K.n * 2 * (t - K.down) / (K.up - K.down)), 0, ds);
    const o = ramp(t, K.grab, K.out), d = ramp(t, K.out, K.down), u = ramp(t, K.up, K.up + 0.3), b = ramp(t, K.up + 0.26, K.back), e = ramp(t, K.back + 0.04, K.end);
    const W = pocket.clone().lerp(show, o * (1 - b)), flat = d * (1 - u); W.lerp(wipe.clone().addScaledVector(up, 0.035 * ds).addScaledVector(fw, -0.07 * ds), flat);
    W.addScaledVector(sd, 0.07 * ds * Math.sin(Math.PI * Math.min(1, o + b)) * (1 - flat));   // 拿出來、放回去時手繞一點弧，不貼著肚子
    const f = up.clone().multiplyScalar(-1).addScaledVector(fw, 0.25).lerp(fw.clone().addScaledVector(up, -0.35), Math.max(o * (1 - b), flat)).normalize(), n = sd.clone().negate().lerp(up.clone().negate(), Math.max(flat, 0.55 * o * (1 - b))).normalize();
    if (flat > 0.01) {   // 手要真的壓在地上：搆不到就上身再往前壓（最多約 45 度），看搆得到為止
      const ax = V(0, 0, 0).crossVectors(up, fw).normalize(), L = 0.97 * (S.distanceTo(c.wpos(B['lowerarm_' + x])) + c.wpos(B['lowerarm_' + x]).distanceTo(c.wpos(B['hand_' + x]))), goal = PW.copy(wipe).addScaledVector(up, 0.035 * ds).addScaledVector(fw, -0.07 * ds); let k = 0;
      const mid = at(V(P.x, goal.y, P.z), H, 0, 0.44, 0, ds);   // 用中間那一點算，左右擦的時候上身才不會跟著晃
      while (k < 0.8 && c.wpos(B['upperarm_' + x]).distanceTo(mid) > L) { lean(c, [['spine_01', 0.04], ['spine_02', 0.04]], ax, 1); k += 0.08; }
      if (flat < 0.99 && k) lean(c, [['spine_01', -0.5], ['spine_02', -0.5]], ax, k * (1 - flat)); c.rotWorld(B.head, ax, -0.35 * k * flat); S.copy(c.wpos(B['upperarm_' + x]));
    }
    const w0 = ramp(t, 0, 0.26) * (1 - e); c.arm(x, W, at(S, H, 0.4, -0.35, -0.45, 1), f, n, w0); c.fing(x, flat > 0.5 ? 'natural' : 'grip'); B['hand_' + x].updateMatrixWorld(true);
    { const k = c.wpos(B['calf_' + y]), S2 = c.wpos(B['upperarm_' + y]), Y = { ci: sd.clone().negate(), cf: fw, cu: up };   // 另一手撐在膝蓋上
      c.arm(y, at(k, Y, 0.0, 0.0, 0.085, ds), at(S2, Y, 0.45, -0.1, -0.4, 1), fw.clone().addScaledVector(up, -0.35).addScaledVector(sd, 0.3), up.clone().negate(), flat); if (flat > 0.4) { c.fing(y, 'natural'); B['hand_' + y].updateMatrixWorld(true); } }
    if (!fp) c.rotWorld(B.head, V(0, 0, 0).crossVectors(up, fw).normalize(), 0.22 * Math.max(flat, ramp(t, 0.05, 0.25) * (1 - o)) * c.w);
    towelPut(av, c, x, { t, flat, q, gy, fw, sd, grow: ramp(t, K.grab, K.grab + 0.2) * (1 - ramp(t, K.back - 0.16, K.back)), on: t > K.grab && t < K.back });
  },
  chest(c) {   // 大廳、一個人做：自己跳起來挺胸撞一下（比賽裡兩個人的在 chestOnHand）
    const t = c.t - 0.62, X = c.axes('l'); chestPose(c, t, X.cf.clone().setY(0).normalize(), 0.16, 0);
  },
};

// ---- 毛巾：一塊 7×5 格的布，手上時垂著、擦地時攤平跟著手拖。每個人自己的一塊，掛在人物底下（人不見它也跟著不見）
let towelMat = null; const TW = 6, TH = 4, TV = V(0, 0, 0), TI = new THREE.Matrix4();
function towelMesh() {
  towelMat ||= new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const g = new THREE.PlaneGeometry(1, 1, TW, TH), n = g.attributes.position.count, col = new Float32Array(n * 3), a = new THREE.Color('#F6F1E6'), b = new THREE.Color('#2FA79B');
  for (let i = 0; i < n; i++) { const q = i % (TW + 1), c = q === 1 || q === TW - 1 ? b : a; c.toArray(col, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, towelMat); m.name = 'towel'; m.frustumCulled = false; m.castShadow = true; m.raycast = () => {}; m.matrixAutoUpdate = false; return m;
}
function towelPut(av, c, x, o) {
  let m = av._towel; if (!o.on) { if (m) m.visible = false; return; }
  if (!m) { m = av._towel = towelMesh(); av.g.add(m); } m.visible = c.w > 0.3;
  const B = c.B, ds = c.ds, A = c.wpos(B['middle_01_' + x]), up = V(0, 1, 0), p = m.geometry.attributes.position, lag = 0.05 * o.q, k = Math.max(0.12, o.grow);
  for (let i = 0; i < p.count; i++) {
    const u = (i % (TW + 1)) / TW - 0.5, v = Math.floor(i / (TW + 1)) / TH, e = Math.abs(u) * 2;
    // 垂著：抓在上緣中間，往下散開、左右有褶；攤平：手壓在中間偏後，前緣在地上
    const hx = u * (0.06 + 0.24 * v), hy = -0.4 * v * (1 - 0.12 * e) + 0.02, hz = 0.03 * Math.sin(u * 13) * (0.3 + v) + 0.015 * Math.sin(o.t * 9 + v * 3) * v;
    const fx = u * 0.46 - lag * e, fz = (v - 0.42) * 0.34 + 0.012 * Math.sin(u * 9 + o.t * 14 * Math.abs(o.q)), fy = 0.008 + 0.012 * Math.max(0, 1 - e * 1.4) * (1 - Math.abs(v - 0.42) * 1.5);
    TV.copy(A).addScaledVector(o.sd, hx * k * ds).addScaledVector(up, hy * k * ds).addScaledVector(o.fw, hz * k * ds); if (o.flat < 0.99 && TV.y < o.gy + 0.012) TV.y = o.gy + 0.012;
    const F = TI.elements; F[0] = A.x + (o.sd.x * fx + o.fw.x * fz) * ds; F[1] = o.gy + 0.012 + fy * ds; F[2] = A.z + (o.sd.z * fx + o.fw.z * fz) * ds;
    p.setXYZ(i, TV.x + (F[0] - TV.x) * o.flat, TV.y + (F[1] - TV.y) * o.flat, TV.z + (F[2] - TV.z) * o.flat);
  }
  p.needsUpdate = true; m.geometry.computeVertexNormals(); m.matrix.copy(av.g.matrixWorld).invert(); m.matrixWorld.identity(); m.matrixWorldNeedsUpdate = false;
}
export function towelOff(av) { if (av._towel) av._towel.visible = false; }

// ---- 撞胸：t＝離撞到還有幾秒（負＝之前）。蹲一下 → 朝對方跳 → 胸口碰在一起 → 彈回原地、膝蓋緩一下
export const CHEST = { dip: 0.46, off: 0.25, h: 0.26, land: 0.27, end: 0.62 };
export function chestMove(t) {   // up 離地（公尺）、fw 往對方移多少 0～1、dip 蹲多少 0～1、th 挺胸 0～1
  const K = CHEST, air = t > -K.off && t < K.land, u = t < 0 ? 1 + t / K.off : 1 - t / K.land;
  return { up: air ? K.h * (1 - (1 - u) ** 2) : 0, fw: t < 0 ? s01((t + K.off + 0.05) / (K.off + 0.05)) : 1 - s01(t / (K.land + 0.06)), dip: t < -K.off ? s01((t + K.dip) / 0.16) * (1 - 0.35 * s01((t + K.off + 0.05) / 0.05)) : t > K.land ? 0.75 * Math.sin(Math.PI * Math.min(1, (t - K.land) / (K.end - K.land))) ** 0.8 : 0, th: s01((t + K.off) / 0.18) * (1 - s01((t - 0.05) / 0.25)) };
}
function chestPose(c, t, d, F, wait) {
  const { B, R, ds, w, fp } = c, M = chestMove(t), side = V(d.z, 0, -d.x);   // side＝面向 d 時自己的左邊
  if (!fp) {
    if (M.dip > 0.01) c.plantMove(R, V(0, -0.17 * M.dip * w * ds, 0).addScaledVector(d, -0.03 * M.dip * w * ds), null, null, 0);
    const ax = V(0, 0, 0).crossVectors(V(0, 1, 0), d).normalize();
    if (M.up > 0.004 || M.fw > 0.004) { const o = V(0, M.up * w * ds, 0).addScaledVector(d, F * M.fw * w); R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(V(0, 0, 0)).add(o))); R.root.updateMatrixWorld(true); }
    if (M.up > 0.02) { const k = Math.min(1, M.up / 0.12) * w; for (const x of ['l', 'r']) { c.rotWorld(B['thigh_' + x], ax, 0.12 * k); c.rotWorld(B['calf_' + x], ax, (x === 'l' ? 0.75 : 0.95) * k); c.rotWorld(B['foot_' + x], ax, 0.35 * k); } }   // 離地：小腿往後收，不會踢到對方
    lean(c, [['spine_01', -0.1], ['spine_02', -0.12], ['spine_03', -0.08], ['neck_01', 0.02], ['head', -0.02]], ax, M.th * w); lean(c, [['spine_01', 0.1], ['spine_02', 0.12], ['head', -0.18]], ax, M.dip * w);
  }
  const X = c.axes('l'), sw = s01((t + CHEST.dip) / 0.2), th = M.th;   // 手：蹲的時候往後擺、撞的時候往兩側後面張開
  for (const [x, o] of [['l', 1], ['r', -1]]) {
    const S = c.wpos(B['upperarm_' + x]), Y = { ci: side.clone().multiplyScalar(o), cf: d, cu: V(0, 1, 0) };
    const open = at(S, Y, 0.34, 0.12 + 0.05 * wait * Math.sin(7 * c.t), -0.2 + 0.05 * wait * Math.sin(7 * c.t), ds), back = at(S, Y, 0.2, -0.24, -0.4, ds), hit = at(S, Y, 0.42, -0.2, -0.02, ds), rest = at(S, Y, 0.24, 0.06, -0.42, ds);
    const W = (wait ? open : rest).clone().lerp(back, sw * (1 - th)).lerp(hit, th); if (t > 0.2) W.lerp(rest, s01((t - 0.2) / 0.25));
    const f = V(0, -1, 0).multiplyScalar(1 - 0.75 * Math.max(th, wait ? 0.9 : 0)).addScaledVector(Y.ci, 0.5).addScaledVector(d, wait ? 0.5 : 0.1); c.arm(x, W, at(S, Y, 0.25, -0.5, -0.4, 1), f, d.clone().multiplyScalar(wait || th > 0.5 ? 1 : 0.2).addScaledVector(Y.ci, -0.6)); c.fing(x, 'natural'); B['hand_' + x].updateMatrixWorld(true);
  }
}
// 比賽裡的撞胸：av._cb＝{ t 離撞到幾秒（還在等人＝null）, w 0～1, at 對方身體的位置, T 等了幾秒 }
export function chestOnHand(av, R, ds, mk) {
  const K = av._cb; if (!K || !(K.w > 0.01) || !R.B.hand_l) return;
  const c = mk(K.w), me = av.g.getWorldPosition(V(0, 0, 0)), X = c.axes('l'), d = K.at ? K.at.clone().sub(me).setY(0) : X.cf.clone().setY(0), len = d.length(); if (len < 0.05) d.copy(X.cf).setY(0); d.normalize();
  c.t = K.T || 0; c.w = K.w; chestPose(c, K.t == null ? -9 : K.t, d, K.at && K.t != null ? Math.max(0, Math.min(0.6, (len - K.gap) / 2)) : 0, K.t == null ? 1 : 0);
}
