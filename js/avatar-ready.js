// 12-29 樣板一球第一段：旁邊的人準備好（真人動捕的預備姿勢、頭跟著球）、落地會沉一下再撐起來
//   只有樣板開關開著才會載入、才會套（js/settings.js sample）；只動畫面，判定、跳多高、速度、連線資料都不變
//   誰要準備、壓多低、看哪裡、什麼時候落地：src/gym/game/07-z-ready.js 每格寫在 av._rd
//   做法：上半身照動捕，腿不照（腳踩的地方照原本的腳步程式，髖往下時用 IK 把膝蓋彎起來，腳不會滑）
import * as THREE from 'three';

let DATA = null, LOADING = null;
export function loadReady() {
  if (!LOADING) LOADING = fetch(new URL('../assets/anim/ready.json?v=1', import.meta.url).href).then(r => r.json()).then(j => {
    for (const c of Object.values(j.clips)) { c.Q = Float32Array.from(c.q, v => v / 10000); c.H = Float32Array.from(c.h, v => v / 1000); delete c.q; delete c.h; }
    return (DATA = j);
  }).catch(e => { console.warn('[ready] 預備動作載入失敗，照舊', e); return null; });
  return LOADING;
}
export const READY = { fall: 2.5,   /* 27-01-02 落地往下沉每秒最多幾公尺：跳舉落地時手還撐得高高的，以前一格就把整個人拉低 21 公分 */ sink: 0.12,   /* 27-01-02 以前 0.3＝膝蓋彎到 100 度，真人攔網約 63、扣球約 72 */ land: [[0, 0.1], [0.07, 0.6], [0.15, 1], [0.24, 0.9], [0.42, 0.4], [0.62, 0]] };   // sink：落地最低時髖降多少（站直髖高的幾成）；land：落地後幾秒、沉到幾成
const NB = 11, clamp01 = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => x * x * (3 - 2 * x);
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), Q5 = new THREE.Quaternion(), GQ = new THREE.Quaternion(), PQ = new THREE.Quaternion(), V3 = new THREE.Vector3(), LAT = new THREE.Vector3();
const [A0, H0, K0, T0, N0, U0, W0] = Array.from({ length: 7 }, () => new THREE.Vector3()), HP = [0, 0];
const HEAD = { yaw: 1.05, up: 0.62, down: 0.4, neck: 0.45 };   // 頭最多轉幾度（弧度）：左右 60 度、抬頭 35 度、低頭 23 度；脖子分到幾成
const pos = (b, v) => v.setFromMatrixPosition(b.matrixWorld);

function add(c, f, w, acc) {   // 第 f 格（可以有小數）× w 累加到 acc；HP＝髖左右、上下
  const n = c.n; if (c.loop) f = ((f % n) + n) % n; else f = Math.min(n - 1.001, Math.max(0, f));
  const i = Math.floor(f), j = c.loop ? (i + 1) % n : i + 1, a = f - i, Q = c.Q;
  for (let b = 0; b < NB; b++) {
    const p = (i * NB + b) * 4, q = (j * NB + b) * 4, k = b * 4, s = Q[p] * Q[q] + Q[p + 1] * Q[q + 1] + Q[p + 2] * Q[q + 2] + Q[p + 3] * Q[q + 3] < 0 ? -1 : 1;
    let d = 0; for (let m = 0; m < 4; m++) d += acc[k + m] * Q[p + m];
    const g = d < 0 ? -w : w; for (let m = 0; m < 4; m++) acc[k + m] += (Q[p + m] * (1 - a) + Q[q + m] * a * s) * g;
  }
  HP[0] += (c.H[i * 2] * (1 - a) + c.H[j * 2] * a) * w; HP[1] += (c.H[i * 2 + 1] * (1 - a) + c.H[j * 2 + 1] * a) * w;
}
function landK(t) { const K = READY.land; if (!(t < K[K.length - 1][0])) return 0; let i = 0; while (t >= K[i + 1][0]) i++; const [a, x] = K[i], [b, y] = K[i + 1]; return x + (y - x) * smooth((t - a) / (b - a)); }

// 一條腿：髖挪了 D 之後，腳留在 T（世界方向不變）。全部用乘的算，不更新骨架（以前一條腿要更新六次）
function leg(B, s, D, T, pq) {
  const th = B['thigh_' + s], ca = B['calf_' + s], fo = B['foot_' + s];
  pos(th, H0).add(D); pos(ca, K0).add(D); pos(fo, A0).add(D);
  const a = K0.distanceTo(H0), b = A0.distanceTo(K0), c = A0.distanceTo(H0), d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, T.distanceTo(H0)));
  const ang = (x) => Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - x * x) / (2 * a * b))));
  N0.crossVectors(U0.copy(K0).sub(H0), W0.copy(A0).sub(K0)); if (N0.lengthSq() < 1e-8 || N0.dot(LAT) < 0) N0.copy(LAT); N0.normalize();
  const tq = Q1.copy(pq).multiply(th.quaternion), cq = Q2.copy(tq).multiply(ca.quaternion), fq = Q3.copy(cq).multiply(fo.quaternion);
  Q4.setFromAxisAngle(N0, ang(c) - ang(d)); cq.premultiply(Q4); W0.applyQuaternion(Q4).add(K0).sub(H0).normalize();   // 膝蓋多彎
  Q4.setFromUnitVectors(W0, U0.copy(T).sub(H0).normalize()); cq.premultiply(Q4); tq.premultiply(Q4);                    // 整條腿轉到腳在 T
  fo.quaternion.copy(Q5.copy(cq).invert().multiply(fq)); ca.quaternion.copy(Q5.copy(tq).invert().multiply(cq)); th.quaternion.copy(Q5.copy(pq).invert().multiply(tq));
}
const DV = new THREE.Vector3(), EU = new THREE.Euler(), PL = new THREE.Quaternion();
// 12-29 使用者「等改輕一點再上正式站」：動捕一秒 15 格，等球的上半身只跟時間有關 → 每格動捕算好一次（身體座標的方向，已含校正 C），中間直線補，每張不用重新混合兩段動作
//   每個人的兩格存在 st.a0、st.a1（11 根 × 4 個數），st.h＝髖左右、上下；手臂那幾根貼滿時直接用乘的，不用先算原本的方向再轉過去
function keyA(o, h, X, i, C, N) {
  const K = DATA.clips, m = 0.35 + 0.5 * X.r; o.fill(0); HP[0] = HP[1] = 0; add(K.a, i, m, o); add(K.b, i + Math.round(3 * X.r * K.b.fps), 1 - m, o); h[0] = HP[0]; h[1] = HP[1];
  for (let b = 0; b < NB; b++) { const k = b * 4; Q1.set(o[k], o[k + 1], o[k + 2], o[k + 3]).normalize().multiply(C[N[b]]); o[k] = Q1.x; o[k + 1] = Q1.y; o[k + 2] = Q1.z; o[k + 3] = Q1.w; }
}
function poseA(st, X, C, N) {   // 現在這一刻的上半身 → st.a
  const u = st.t * DATA.clips.a.fps, i = Math.floor(u), f = u - i;
  if (st.i !== i) { if (st.i === i - 1) { const o = st.a0, h = st.h0; st.a0 = st.a1; st.h0 = st.h1; st.a1 = o; st.h1 = h; } else keyA(st.a0, st.h0, X, i, C, N); keyA(st.a1, st.h1, X, i + 1, C, N); st.i = i; }
  const p = st.a0, q = st.a1, a = st.a;
  for (let k = 0; k < NB * 4; k += 4) {
    const g = p[k] * q[k] + p[k + 1] * q[k + 1] + p[k + 2] * q[k + 2] + p[k + 3] * q[k + 3] < 0 ? -f : f, e = 1 - f, x = p[k] * e + q[k] * g, y = p[k + 1] * e + q[k + 1] * g, z = p[k + 2] * e + q[k + 2] * g, w = p[k + 3] * e + q[k + 3] * g, n = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
    a[k] = x * n; a[k + 1] = y * n; a[k + 2] = z * n; a[k + 3] = w * n;
  }
  HP[0] = st.h0[0] * (1 - f) + st.h1[0] * f; HP[1] = st.h0[1] * (1 - f) + st.h1[1] * f;
}

// 27-01-02 使用者「所有動作都要更寫實一點」：死球、還沒輪到時以前每個人都兩腳併攏、手垂直、一模一樣地站著
//   → 幾種真人站法：重心放在一隻腳（髖往那邊挪、骨盆往另一邊斜、另一邊膝蓋自然彎）、單手扠腰、雙手扠腰、兩手撐膝；踩地的腳不動
//   誰、哪一種、重心在哪隻腳、什麼時候放掉：07-z-ready.js 寫在 av._rd.sd＝{ k 哪一種, s 重心 1 左 −1 右, n 第幾次換 }，av._rd.dn＝放掉多快
//   每種：髖往旁邊挪、骨盆斜、骨盆轉、骨盆前傾、上身再前傾、髖降低、髖往後（公尺、弧度）；兩隻手（重心那邊、另一邊）：0 自然垂、1 扠腰、2 撐膝
export const STAND = [[0.05, 0.075, 0.07, 0, 0.03, 0.012, 0, 0, 0], [0.055, 0.085, 0.05, 0, 0, 0.012, 0, 1, 0], [0.03, 0.05, 0.04, -0.02, -0.02, 0.01, 0, 1, 1], [0.02, 0.02, 0, 0.5, 0.42, 0.11, 0.12, 2, 2]];
const SPN = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'], SPK = [0.4, 0.75, 1, 0.45, 0.15], ARM3 = ['upperarm_', 'lowerarm_', 'hand_'], EP = new THREE.Quaternion(), EW = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion(), OF = new THREE.Vector3(), ZERO = new THREE.Vector3(), DN = new THREE.Vector3(0, -1, 0);
function stand(av, R, dt, X, st, go, kit) {
  const S = X.sd, tw = S && go ? 1 : 0, a = R.std || (R.std = { w: 0, n: -1, u: 1, p: null, f: null, t: X.r * 9, A: {} });
  a.w += (tw - a.w) * Math.min(1, dt * (tw ? 3.2 : X.dn || 14)); if (a.w < 0.004) { a.w = tw ? a.w : 0; if (!tw) a.n = -1; if (!tw) return; }
  const B = R.B, ds = R.ds || 1, root = R.root;
  if (S && S.n !== a.n) {   // 換站法：0.9 秒慢慢換過去；剛站定就直接用
    a.f = a.n < 0 || !a.p ? null : a.p.slice(); for (const x of ['l', 'r']) { const o = a.A[x]; if (o && a.f) o.f.forEach((q, i) => q.copy(o.c[i])); } a.u = a.f ? 0 : 1; a.n = S.n; a.k = S.k; a.s = S.s;
  }
  a.u = Math.min(1, a.u + dt / 0.9); a.t += dt; const K = STAND[a.k], u = smooth(a.u), w = a.w, to = (i) => K[i] * (i < 3 ? a.s : 1) * (i < 3 ? 0.8 + 0.4 * X.r : 1), p = a.p || (a.p = []);
  for (let i = 0; i < 7; i++) { const v = to(i); p[i] = a.f ? a.f[i] + (v - a.f[i]) * u : v; }
  const br = Math.sin(a.t * 1.7) * 0.012;
  // 骨盆、上身、脖子：都在身體座標裡轉，不用每根去讀世界方向
  const pel = B.pelvis, E = (k, o) => o.setFromEuler(EU.set((p[3] + (p[4] + br) * k) * w, p[2] * (1 - k) * w, p[1] * (1 - 1.35 * k) * w)), G = av.g.getWorldQuaternion(GQ);
  const old = QA.copy(pel.quaternion); E(0, EP); const nw = QB.copy(EP).multiply(old);   // old、nw＝上一節改之前、改之後（身體座標）
  const o0 = a.o0 || (a.o0 = new THREE.Quaternion()), n0 = a.n0 || (a.n0 = new THREE.Quaternion()); o0.copy(old); n0.copy(nw);
  for (let i = 0; i < 5; i++) { const q = B[SPN[i]].quaternion, o = QC.copy(old).multiply(q); if (i < 3) E(SPK[i], EW); else EW.setFromEuler(EU.set((p[3] + p[4]) * SPK[i] * w, 0, 0)); old.copy(o); EW.multiply(o); q.copy(nw.invert()).multiply(EW); nw.copy(EW); }
  for (const s of ['l', 'r']) { const q = B['thigh_' + s].quaternion; q.premultiply(o0).premultiply(QC.copy(n0).invert()); }   // 大腿先維持原本的方向，再用 IK 對腳
  // 髖挪過去、腳留在原地
  OF.set((p[0] + Math.sin(a.t * 0.9) * 0.006) * ds * w, -p[5] * ds * w, -p[6] * ds * w).applyQuaternion(G); LAT.set(1, 0, 0).applyQuaternion(G); pos(pel, V3); PQ.copy(G).multiply(n0); EW.copy(G).multiply(EP).multiply(QC.copy(G).invert());
  for (const s of ['l', 'r']) { pos(B['foot_' + s], T0); pos(B['thigh_' + s], H0).sub(V3); DV.copy(H0).applyQuaternion(EW).sub(H0).add(OF); leg(B, s, DV, T0, PQ); }
  pel.quaternion.copy(n0); const e = av.g.matrixWorld.elements; root.position.addScaledVector(OF.applyQuaternion(QC.copy(G).invert()), 1 / Math.hypot(e[0], e[1], e[2]));
  // 手：第一次站好時用 IK 算，同一種站法、同一種身材之後直接用（撐膝要跟著膝蓋，每張算）
  const C = R.T.stA || (R.T.stA = {}); let fresh = false;   // fresh＝骨頭位置已經照身體更新過（只有要重新量手的時候才需要，平常全部改完更新一次就好）
  for (const s of ['l', 'r']) {
    const sx = s === 'l' ? 1 : -1, m = K[sx === a.s ? 7 : 8], key = a.k + s + a.s, bs = ARM3.map((n) => B[n + s]), A = a.A[s] || (a.A[s] = { c: [0, 1, 2].map(() => new THREE.Quaternion()), f: [0, 1, 2].map(() => new THREE.Quaternion()) }); let q = C[key];
    if (!q) {
      if (!fresh) { root.updateMatrixWorld(true); fresh = true; }
      const P3 = (b) => pos(b, new THREE.Vector3()), b0 = bs.map((b) => b.quaternion.clone()), c = kit(av, R, ds, 1, {}), { cu, ci, cf } = c.axes(s), S0 = P3(bs[0]), at = (o, x, y, z) => o.clone().addScaledVector(ci, x).addScaledVector(cf, y).addScaledVector(cu, z), dr = (x, y, z) => at(ZERO, x, y, z), E0 = P3(bs[1]), L = E0.distanceTo(S0) + E0.distanceTo(P3(bs[2]));
      if (m === 1) c.arm(s, at(P3(pel), 0.2 * ds, -0.02 * ds, 0.1 * ds), at(S0, 0.6, -0.2, -0.1), dr(-0.15, 0.75, -0.55), dr(-1, 0, 0));
      else if (m === 2) { const kn = P3(B['calf_' + s]), th = P3(B['thigh_' + s]).sub(kn).normalize(), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(G); kn.addScaledVector(th, 0.1 * ds).addScaledVector(fw, 0.06 * ds).addScaledVector(ci, 0.02 * ds).y += 0.05 * ds; c.arm(s, kn, at(S0, 0.5, -0.1, -0.2), dr(-0.35, 0, 0).addScaledVector(th, -0.9), fw.multiplyScalar(-0.5).addScaledVector(DN, 1)); }
      else { c.arm(s, at(S0, 0.085 * ds, 0.055 * ds, 0).addScaledVector(DN, 0.955 * L), at(S0, 0.25, -0.6, -0.3), dr(0, 0.22, 0).add(DN), dr(-0.9, -0.35, 0)); }
      q = bs.map((b) => b.quaternion.clone()); bs.forEach((b, i) => b.quaternion.copy(b0[i])); if (m !== 2 && w > 0.985 && a.u === 1 && st.w < 0.01) C[key] = q;
    }
    for (let i = 0; i < 3; i++) { A.c[i].copy(a.f ? Q1.copy(A.f[i]).slerp(q[i], u) : q[i]); bs[i].quaternion.slerp(A.c[i], w); }
  }
  root.updateMatrixWorld(true);
}

// driveReal 裡 mocapStep 之後呼叫（後面接球、舉球、扣球、攔網的手會再蓋過去，所以碰球的手不受影響）
export function readyStep(av, R, dt, kit) {
  const X = av._rd; if (!X || !DATA || !R.T.C.ball_l) return;
  const B = R.B, C = R.T.C, g = av.g, root = R.root, ds = R.ds || 1, d = dt * X.s;
  const st = R.rdy || (R.rdy = { w: 0, hw: 0, lt: 9, lk: 0, lw: 0, n: X.n, t: X.r * 9, acc: new Float32Array(NB * 4), cur: Array.from({ length: NB }, () => new THREE.Quaternion()), nw: Array.from({ length: NB }, () => new THREE.Quaternion()), y: 0, p: 0, i: -9, a: new Float64Array(NB * 4), a0: new Float64Array(NB * 4), a1: new Float64Array(NB * 4), h0: [0, 0], h1: [0, 0] });
  st.t += d * (0.85 + 0.3 * X.r);   // 每個人快慢、起點不一樣
  if (st.n !== X.n) { st.n = X.n; st.lt = 0; st.sink = 0; st.lk = X.k; } else st.lt += d;
  const busy = av._tk || av._db || av._emo || av._ges || R.bumpW > 0.05, go = av._step && !busy;
  if (kit && (X.sd || R.std && R.std.w > 0)) stand(av, R, d, X, st, go && !av._hi5 && !av._bonk && !av._bonkd, kit);
  const tw = go ? X.w : 0; st.w += (tw - st.w) * Math.min(1, dt * (tw > st.w ? 7 : 18)); if (Math.abs(tw - st.w) < 0.002) st.w = tw;
  const tl = av._step ? (X.sp > 1.2 ? 0.45 : 1) : 0; st.lw += (tl - st.lw) * Math.min(1, dt * (tl > st.lw ? st.lt < 0.06 ? 40 : 8 : 12)); if (st.lt === 0) st.lw = tl;   // 27-01-01 別人的空中姿勢比高度晚收到，落地 0.15 秒後才輪到沉：以前一格直接掉到最低（31 公分）→ 慢慢沉　// 一落地就跑：沉少一點；又跳起來：馬上放掉
  // 頭要看哪（身體座標的左右、上下）：慢慢轉過去；球在正後面就不硬轉
  const e = g.matrixWorld.elements, gy = e[13]; let hw = 0;
  g.getWorldQuaternion(GQ);
  if (X.look && go) { V3.set(X.look.x - e[12], X.look.y - gy - 1.62 * ds, X.look.z - e[14]).applyQuaternion(Q1.copy(GQ).invert());
    const y = Math.atan2(V3.x, V3.z), p = Math.atan2(V3.y, Math.hypot(V3.x, V3.z)); hw = 0.9 * clamp01((2.5 - Math.abs(y)) / 0.6);
    if (hw > 0) { const k = st.hw < 0.02 ? 1 : 1 - Math.exp(-11 * d); st.y += (Math.max(-HEAD.yaw, Math.min(HEAD.yaw, y)) - st.y) * k; st.p += (Math.max(-HEAD.down, Math.min(HEAD.up, p)) - st.p) * k; } }
  st.hw += (hw - st.hw) * Math.min(1, dt * (hw > st.hw ? 6 : 12));
  const land = landK(st.lt) * st.lk * st.lw, wl = busy ? 0 : land * 0.55, w = Math.max(st.w * (1 - wl), 0), sum = Math.min(1, w + wl), acc = st.acc; HP[0] = HP[1] = 0; let hx = 0, hy = 0;
  if (sum < 0.01 && st.hw < 0.02 && land < 0.001) return;   // 沒事：什麼都不算
  // 上半身：世界方向一根根往下乘（跟 mocapStep 一樣，不用每根更新整副骨架）
  const N = DATA.bones, par = R.rdPar || (R.rdPar = N.map(n => N.indexOf(B[n].parent && B[n].parent.name)));
  const pel = B.pelvis.getWorldQuaternion(PL); PQ.copy(pel); const only = sum >= 0.01 && wl <= 0.005 && w > 0.005, full = only && sum === 1;   // only＝沒有落地姿勢混在裡面；full＝整個照動捕
  if (only) { poseA(st, X, C, N); hx = HP[0] * w; hy = HP[1] * w; }
  else if (sum >= 0.01) {
    const K = DATA.clips, m = 0.35 + 0.5 * X.r; acc.fill(0);
    if (w > 0.005) { add(K.a, st.t * K.a.fps, w * m, acc); add(K.b, (st.t + 3 * X.r) * K.b.fps, w * (1 - m), acc); hx = HP[0]; hy = HP[1]; }
    if (wl > 0.005) add(K.l, st.lt * 1.35 * K.l.fps, wl, acc);
  }
  const A = st.a;
  if (full) for (let b = 0; b < NB; b++) {   // 上一節也照動捕：兩個身體座標的方向相減就是這一節
    const q = B[N[b]].quaternion, p = par[b], k = b * 4;
    if (b < 3) { st.cur[b].copy(p < 0 ? PQ : st.cur[p]).multiply(q); st.nw[b].copy(GQ).multiply(Q1.set(A[k], A[k + 1], A[k + 2], A[k + 3])); }   // 脖子、頭要用的
    if (p < 0) { q.copy(Q1.copy(PQ).invert().multiply(st.nw[b])); continue; }
    const j = p * 4, ax = -A[j], ay = -A[j + 1], az = -A[j + 2], aw = A[j + 3], bx = A[k], by = A[k + 1], bz = A[k + 2], bw = A[k + 3];
    q.set(ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz);
  } else for (let b = 0; b < NB; b++) {
    const q = B[N[b]].quaternion, W = st.nw[b], P1 = par[b] < 0 ? PQ : st.nw[par[b]]; if (sum < 0.01 && b > 2) break;   // 只轉頭：算到上背就好
    st.cur[b].copy(par[b] < 0 ? PQ : st.cur[par[b]]).multiply(q); W.copy(st.cur[b]); if (sum < 0.01) continue;
    const k = b * 4; Q2.copy(GQ); if (only) Q2.multiply(Q1.set(A[k], A[k + 1], A[k + 2], A[k + 3])); else Q2.multiply(Q1.set(acc[k], acc[k + 1], acc[k + 2], acc[k + 3]).normalize()).multiply(C[N[b]]);
    W.slerp(Q2, sum); q.copy(Q1.copy(P1).invert()).multiply(W);
  }
  if (C.neck_01 && C.head) {   // 脖子、頭：身體換姿勢時頭不跟著低，再照 hw 轉去看球
    const nk = B.neck_01, hd = B.head, n0 = Q1.copy(st.cur[2]).multiply(nk.quaternion), h0 = Q2.copy(n0).multiply(hd.quaternion);
    if (st.hw > 0.02) { Q4.copy(GQ).multiply(Q3.setFromEuler(EU.set(-st.p, st.y, 0, 'YXZ'))); n0.slerp(Q3.copy(Q4).multiply(C.neck_01), HEAD.neck * st.hw); h0.slerp(Q3.copy(Q4).multiply(C.head), st.hw); }
    hd.quaternion.copy(Q3.copy(n0).invert()).multiply(h0); nk.quaternion.copy(Q3.copy(st.nw[2]).invert()).multiply(n0);
  }
  // 髖：等球時跟著動捕左右換重心、微微起伏；落地往下沉（只往下、不往上抬）
  if (av._step) {
    const H = R.T.hip0 * ds, hip = (B.thigh_l.matrixWorld.elements[13] + B.thigh_r.matrixWorld.elements[13]) / 2 - gy;
    const still = clamp01(1 - (X.sp - 0.3) / 0.5), sink = land > 0.001 ? Math.min((st.sink || 0) + READY.fall * d, Math.max(0, hip - Math.max(0, av.body.position.y) /* 腳還沒到地就先不沉 */ - H * (1 - READY.sink * land))) : 0, dy = hy * H * still - sink, dx = hx * H * still; st.sink = sink;
    if (Math.abs(dy) > 0.002 || Math.abs(dx) > 0.002) {
      LAT.set(1, 0, 0).applyQuaternion(GQ); DV.copy(LAT).multiplyScalar(dx); DV.y += dy;
      for (const s of ['l', 'r']) {   // 落地時腳還抬在後面：放下來讓腳尖踩到地
        pos(B['foot_' + s], T0); const lo = Math.min(T0.y - (R.T.footR['foot_' + s] || 0) * ds, B['ball_' + s].matrixWorld.elements[13] - (R.T.footR['ball_' + s] || 0) * ds) - gy - 0.022;
        if (lo > 0.01 && land > 0.001) T0.y -= lo * Math.min(1, land * 1.4) * clamp01(1 - (X.sp - 0.8) / 1.2); leg(B, s, DV, T0, pel);
      }
      root.position.addScaledVector(DV.applyQuaternion(Q1.copy(GQ).invert()), 1 / Math.hypot(e[0], e[1], e[2]));   // 只是一段位移：轉回身體方向、除以大小就好，不用算兩次反矩陣
    }
  }
  root.updateMatrixWorld(true);   // 後面的步驟會直接讀骨頭位置：全部改完更新一次
}
