// 12-29 樣板一球第一段：旁邊的人準備好（真人動捕的預備姿勢、頭跟著球）、落地會沉一下再撐起來
//   只有樣板開關開著才會載入、才會套（js/settings.js sample）；只動畫面，判定、跳多高、速度、連線資料都不變
//   誰要準備、壓多低、看哪裡、什麼時候落地：src/gym/game/07-z-ready.js 每格寫在 av._rd
//   做法：上半身照動捕，腿不照（腳踩的地方照原本的腳步程式，髖往下時用 IK 把膝蓋彎起來，腳不會滑）
import * as THREE from 'three';
import { headLook, legIK } from './avatar-mocap.js';

let DATA = null, LOADING = null;
export function loadReady() {
  if (!LOADING) LOADING = fetch(new URL('../assets/anim/ready.json?v=1', import.meta.url).href).then(r => r.json()).then(j => {
    for (const c of Object.values(j.clips)) { c.Q = Float32Array.from(c.q, v => v / 10000); c.H = Float32Array.from(c.h, v => v / 1000); delete c.q; delete c.h; }
    return (DATA = j);
  }).catch(e => { console.warn('[ready] 預備動作載入失敗，照舊', e); return null; });
  return LOADING;
}
export const READY = { sink: 0.3, land: [[0, 0.1], [0.07, 0.6], [0.15, 1], [0.24, 0.9], [0.42, 0.4], [0.62, 0]] };   // sink：落地最低時髖降多少（站直髖高的幾成）；land：落地後幾秒、沉到幾成
const NB = 11, clamp01 = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => x * x * (3 - 2 * x);
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), GQ = new THREE.Quaternion(), PQ = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), LAT = new THREE.Vector3();
const FT = [new THREE.Vector3(), new THREE.Vector3()], HP = [0, 0];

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

// driveReal 裡 mocapStep 之後呼叫（後面接球、舉球、扣球、攔網的手會再蓋過去，所以碰球的手不受影響）
export function readyStep(av, R, dt) {
  const X = av._rd; if (!X || !DATA || !R.T.C.ball_l) return;
  const B = R.B, C = R.T.C, g = av.g, root = R.root, ds = R.ds || 1, d = dt * X.s;
  const st = R.rdy || (R.rdy = { w: 0, hw: 0, lt: 9, lk: 0, lw: 0, n: X.n, t: X.r * 9, acc: new Float32Array(NB * 4), cur: [], nw: [], look: new THREE.Vector3(), lat: 0 });
  st.t += d * (0.85 + 0.3 * X.r);   // 每個人快慢、起點不一樣
  if (st.n !== X.n) { st.n = X.n; st.lt = 0; st.lk = X.k; } else st.lt += d;
  const busy = av._tk || av._db || av._emo || av._ges || R.bumpW > 0.05, go = av._step && !busy;
  const tw = go ? X.w : 0; st.w += (tw - st.w) * Math.min(1, dt * (tw > st.w ? 7 : 18));
  const tl = av._step ? (X.sp > 1.2 ? 0.45 : 1) : 0; st.lw += (tl - st.lw) * Math.min(1, dt * (tl > st.lw ? 40 : 12)); if (st.lt === 0) st.lw = tl;   // 一落地就跑：沉少一點；又跳起來：馬上放掉
  const land = landK(st.lt) * st.lk * st.lw, wl = busy ? 0 : land * 0.55, w = Math.max(st.w * (1 - wl), 0), sum = w + wl;
  if (sum > 0.01) {
    const acc = st.acc.fill(0), K = DATA.clips, m = 0.25 + 0.5 * X.r; HP[0] = HP[1] = 0;
    if (w > 0.005) { add(K.a, st.t * K.a.fps, w * m, acc); add(K.b, (st.t + 3 * X.r) * K.b.fps, w * (1 - m), acc); }
    const hx = HP[0], hy = HP[1]; if (wl > 0.005) add(K.l, st.lt * 1.35 * K.l.fps, wl, acc);
    // 世界方向一根根往下乘（跟 mocapStep 一樣，不用每根更新整副骨架）
    const N = DATA.bones, par = R.rdPar || (R.rdPar = N.map(n => N.indexOf(B[n].parent && B[n].parent.name)));
    g.getWorldQuaternion(GQ); B[N[0]].parent.getWorldQuaternion(PQ);
    for (let b = 0; b < NB; b++) (st.cur[b] || (st.cur[b] = new THREE.Quaternion(), st.nw[b] = new THREE.Quaternion(), st.cur[b])).copy(par[b] < 0 ? PQ : st.cur[par[b]]).multiply(B[N[b]].quaternion);
    for (let b = 0; b < NB; b++) {
      const k = b * 4; Q1.set(acc[k], acc[k + 1], acc[k + 2], acc[k + 3]).normalize(); Q2.copy(GQ).multiply(Q1).multiply(C[N[b]]);
      st.nw[b].copy(st.cur[b]).slerp(Q2, Math.min(1, sum)); B[N[b]].quaternion.copy(par[b] < 0 ? PQ : st.nw[par[b]]).invert().multiply(st.nw[b]);
    }
    st.lat = hx; st.up = hy;
  } else st.lat = st.up = 0;
  // 髖：等球時跟著動捕左右換重心、微微起伏；落地往下沉（只往下、不往上抬）
  const gy = g.getWorldPosition(V1).y, H = R.T.hip0 * ds; root.updateMatrixWorld(true);
  const hip = (B.thigh_l.getWorldPosition(V2).y + B.thigh_r.getWorldPosition(V3).y) / 2 - gy;
  const still = clamp01(1 - (X.sp - 0.3) / 0.5), sink = Math.max(0, hip - H * (1 - READY.sink * land)) * (land > 0.001 ? 1 : 0), dy = (st.up || 0) * H * still - sink, dx = st.lat * H * still;
  if (av._step && (Math.abs(dy) > 0.001 || Math.abs(dx) > 0.001)) {
    B.foot_l.getWorldPosition(FT[0]); B.foot_r.getWorldPosition(FT[1]); LAT.set(1, 0, 0).applyQuaternion(g.getWorldQuaternion(GQ));
    const p = g.worldToLocal(V2.copy(V1)); V3.copy(V1).addScaledVector(LAT, dx); V3.y += dy; root.position.add(g.worldToLocal(V3).sub(p)); root.updateMatrixWorld(true);
    legIK(B.thigh_l, B.calf_l, B.foot_l, FT[0], LAT); legIK(B.thigh_r, B.calf_r, B.foot_r, FT[1], LAT);
  }
  st.sink = sink;
  // 頭：慢慢轉過去看球；球在正後面就不硬轉
  let hw = X.look && av._step && !busy ? 0.9 : 0;
  if (hw) { V3.copy(X.look).sub(B.head.getWorldPosition(V2)); V3.normalize(); if (st.look.lengthSq() < 0.1 || st.hw < 0.02) st.look.set(0, 0, 1).applyQuaternion(g.getWorldQuaternion(GQ));
    const f = V2.set(0, 0, 1).applyQuaternion(g.getWorldQuaternion(GQ)), a = Math.acos(Math.max(-1, Math.min(1, (f.x * V3.x + f.z * V3.z) / (Math.hypot(V3.x, V3.z) || 1)))); hw *= clamp01((2.5 - a) / 0.6);
    st.look.lerp(V3, 1 - Math.exp(-11 * d)); if (st.look.lengthSq() < 0.02) st.look.copy(V3); else st.look.normalize(); }
  st.hw += (hw - st.hw) * Math.min(1, dt * (hw > st.hw ? 6 : 12));
  if (st.hw > 0.02) headLook(R, st.look, st.hw, 1.2);
}
