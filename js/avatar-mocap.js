// 動捕移動（2026-12-09 使用者：程式擺的走路「像很初代的機器人」→ 改用 Mixamo 真人動捕）
//   資料：assets/anim/loco.json（tools/mocap 用 Blender 從 Mixamo FBX 轉出來）：每格 22 根骨頭「相對站直零姿勢（手腳垂直往下）」的世界旋轉，
//     座標＝角色本身（+Y 上、+Z 面向前、+X 左手），跟新角色模型（面向 +z）一樣，所以直接乘 loadTpl 算好的站姿校正 T.C 就能套上去。
//   做法（業界的「程式管位移、動畫跟著速度」）：
//     1. 速度、方向照畫面上的位置差算（自己、別人、電腦、重播都一樣）
//     2. 走（約 1.7 m/s）、慢跑（2.6）、跑（4.4）三層，每層照移動方向（前、後、左、右、斜）挑相鄰兩個動作混合
//     3. 所有動作用同一個步伐相位（右腳落地＝0）：播放速度＝實際速度 ÷ 動作一步的距離（腿長換算過），腳步才不會滑
//     4. 骨盆左右晃照動作；高度讓最低的腳跟動作裡一樣離地（騰空就騰空）
//   只在「一般姿勢」移動時套（接球預備、蹲低、碰球、撲救、跳、坐…照舊由公仔＋腳步程式擺）；手臂沒在做事才跟著擺。只動畫面，判定不變。
import * as THREE from 'three';

const asset = (p) => new URL('../' + p, import.meta.url).href;
let DATA = null, LOADING = null;
export const MOCAP = { on: true };   // 量測、比較用：MOCAP.on = false 回到舊腳步

export function loadMocap() {
  if (!LOADING) LOADING = fetch(asset('assets/anim/loco.json?v=3')).then(r => r.json()).then(j => {
    const nb = j.bones.length;
    for (const c of Object.values(j.clips)) { c.Q = Float32Array.from(c.q, v => v / 10000); c.SW = Float32Array.from(c.sw, v => v / 1000); c.LO = Float32Array.from(c.lo, v => v / 1000); delete c.q; delete c.sw; delete c.lo;
      // 每根骨頭整個循環的平均方向（擺動縮小時往這裡收，平均姿勢不變）
      const M = c.M = new Float32Array(nb * 4), Q = c.Q, n = Q.length / (nb * 4);
      for (let b = 0; b < nb; b++) { const k = b * 4; let x = 0, y = 0, z = 0, w = 0;
        for (let i = 0; i < n; i++) { const o = (i * nb + b) * 4, sg = Q[o] * Q[k] + Q[o + 1] * Q[k + 1] + Q[o + 2] * Q[k + 2] + Q[o + 3] * Q[k + 3] < 0 ? -1 : 1; x += Q[o] * sg; y += Q[o + 1] * sg; z += Q[o + 2] * sg; w += Q[o + 3] * sg; }
        const l = Math.hypot(x, y, z, w) || 1; M[k] = x / l; M[k + 1] = y / l; M[k + 2] = z / l; M[k + 3] = w / l; } }
    for (const s of Object.values(j.sets)) for (const t of ['W', 'J', 'R']) s[t] = s[t].map(([a, k]) => [((a % 360) + 360) % 360, k]).sort((x, y) => x[0] - y[0]);
    j.nb = j.bones.length; DATA = j; return j;
  }).catch(e => { console.warn('[mocap] 動作資料載入失敗，維持程式腳步', e); return null; });
  return LOADING;
}

const ARM = new Set(['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r']);
const HEAD = new Set(['neck_01', 'head']);
const SPINE = new Set(['spine_01', 'spine_02', 'spine_03']);
const LOW = ['foot_l', 'foot_r', 'ball_l', 'ball_r'];
// 12-09 使用者「走路跑步肩膀跟手晃太大」：上身扭轉、肩膀、手臂的擺動往平均方向收（數字＝收掉幾成）
//   量過（慢跑 2.6／衝刺 4.9 m/s）：肩膀看到的轉動 31°／51°、手前後 0.6 m，真人約 20～30°
const DAMP = { spine_01: 0.3, spine_02: 0.3, spine_03: 0.3, clavicle_l: 0.35, clavicle_r: 0.35, upperarm_l: 0.25, upperarm_r: 0.25, lowerarm_l: 0.2, lowerarm_r: 0.2 };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();

// 一層裡照方向（度，0＝前、90＝左）挑相鄰兩個動作
function dirPick(list, ang, w, out) {
  const a = ((ang % 360) + 360) % 360, n = list.length;
  let i = n - 1; for (let k = 0; k < n; k++) if (list[k][0] <= a) i = k;
  const j = (i + 1) % n, a0 = list[i][0], a1 = list[j][0] + (j <= i ? 360 : 0), aa = a < a0 ? a + 360 : a;
  const t = a1 > a0 ? clamp01((aa - a0) / (a1 - a0)) : 0;
  if (w * (1 - t) > 1e-3) out.push([list[i][1], w * (1 - t)]);
  if (w * t > 1e-3) out.push([list[j][1], w * t]);
}

// 取樣：相位 ph（0～1，右腳落地＝0）→ 累加到 acc（22×4）、晃動、最低的腳
function sample(c, ph, w, acc, extra) {
  const nb = DATA.nb, f = (((ph + c.off) % 1) + 1) % 1 * c.n, i0 = Math.floor(f) % c.n, i1 = (i0 + 1) % c.n, a = f - Math.floor(f), Q = c.Q;
  for (let b = 0; b < nb; b++) {
    const o0 = (i0 * nb + b) * 4, o1 = (i1 * nb + b) * 4;
    const s1 = Q[o0] * Q[o1] + Q[o0 + 1] * Q[o1 + 1] + Q[o0 + 2] * Q[o1 + 2] + Q[o0 + 3] * Q[o1 + 3] < 0 ? -1 : 1;
    let x = Q[o0] * (1 - a) + Q[o1] * a * s1, y = Q[o0 + 1] * (1 - a) + Q[o1 + 1] * a * s1, z = Q[o0 + 2] * (1 - a) + Q[o1 + 2] * a * s1, ww = Q[o0 + 3] * (1 - a) + Q[o1 + 3] * a * s1;
    const k = b * 4, s2 = acc[k] * x + acc[k + 1] * y + acc[k + 2] * z + acc[k + 3] * ww < 0 ? -w : w;   // 跟已經累加的同一邊（q 和 −q 是同一個旋轉）
    acc[k] += x * s2; acc[k + 1] += y * s2; acc[k + 2] += z * s2; acc[k + 3] += ww * s2;
  }
  extra[0] += w * (c.SW[i0 * 2] * (1 - a) + c.SW[i1 * 2] * a);
  extra[1] += w * (c.SW[i0 * 2 + 1] * (1 - a) + c.SW[i1 * 2 + 1] * a);
  extra[2] += w * (c.LO[i0] * (1 - a) + c.LO[i1] * a);
}

// driveReal 最後（腳步程式之後）呼叫；回傳現在套了多少（0～1）
export function mocapStep(av, R, dt) {
  const T = R.T, B = R.B, root = R.root, g = av.g;
  const st = R.moc || (R.moc = { ph: 0, v: new THREE.Vector3(), last: null, w: 0, aw: 0, ang: 0, on: false, acc: new Float32Array(88), cur: [] });
  if (!DATA || !T.C.ball_l || !MOCAP.on) { st.w = 0; return 0; }
  const set = DATA.sets[T.s] || DATA.sets.m, ds = R.ds || 1;
  // 速度（畫面位置差；一格超過 0.8 m＝瞬移）
  const gp = g.getWorldPosition(V1).clone();
  if (st.last && dt > 0) { const dx = gp.x - st.last.x, dz = gp.z - st.last.z; if (dx * dx + dz * dz > 0.64) st.v.set(0, 0, 0); else { const k = Math.min(1, dt * 10); st.v.x += (dx / dt - st.v.x) * k; st.v.z += (dz / dt - st.v.z) * k; } }
  st.last = (st.last || new THREE.Vector3()).copy(gp);
  const gq = g.getWorldQuaternion(st.gq || (st.gq = new THREE.Quaternion())), vL = V2.set(st.v.x, 0, st.v.z).applyQuaternion(Q1.copy(gq).invert()), spd = Math.hypot(vL.x, vL.z) / ds;
  // 方向（平滑，不然速度方向一抖動作就跳）
  if (spd > 0.2) { const a = Math.atan2(vL.x, vL.z) * 57.2958; let d = a - st.ang; d = ((d + 540) % 360) - 180; st.ang += d * Math.min(1, dt * 12); st.ang = ((st.ang + 540) % 360) - 180; }
  // 什麼時候套：在地上踏步（av._step）、有在移動；一般姿勢（gait 高）全套
  //   接球預備、按住 V 接球（gait 低）：12-09 使用者「手併起來橫移腳又不對」「斜著走腳被拉扯（站著蹲著都會）」→ 腳也全套動捕（上身、手照原本的接球姿勢）
  //   （以前只有正側面套：斜走、前後走還是程式腳步，蹲低時腿被拉到打直、腳被拖著走）
  const gait = av._b ? av._b.gait : 1, hi = clamp01((gait - 0.75) / 0.2);
  const legs = av._step ? 1 : 0;
  st.hs = st.hs == null ? hi : st.hs + (hi - st.hs) * Math.min(1, dt * 8);
  st.on = st.on ? spd > 0.3 : spd > 0.55;
  const want = st.on ? legs : 0;
  st.w += (want - st.w) * Math.min(1, dt * (want > st.w ? 7 : 9));
  if (st.w < 0.005) { st.w = 0; st.armI = false; return 0; }
  // 三層速度：走、慢跑、跑（照每層往前那個動作的原始速度）
  const CL = DATA.clips, sW = CL[set.W.find(x => x[0] === 0)[1]].sp, sJ = CL[set.J.find(x => x[0] === 0)[1]].sp, sR = CL[set.R.find(x => x[0] === 0)[1]].sp;
  let wW = 0, wJ = 0, wR = 0;
  if (spd <= sW) wW = 1; else if (spd <= sJ) { wJ = (spd - sW) / (sJ - sW); wW = 1 - wJ; } else if (spd <= sR) { wR = (spd - sJ) / (sR - sJ); wJ = 1 - wR; } else wR = 1;
  if (hi < 0.5) { wW = 0; wJ = 1; wR = 0; }   // 接球預備的橫移：不管快慢都用側並步（慢的那層是交叉步）
  const parts = [];
  if (wW) dirPick(set.W, st.ang, wW, parts); if (wJ) dirPick(set.J, st.ang, wJ, parts); if (wR) dirPick(set.R, st.ang, wR, parts);
  // 播放速度：實際速度 ÷ 混合後一個循環走的距離（照腿長換算；我們的腿比 Mixamo 長）
  const kL = (T.legLen || DATA.leg) / DATA.leg; let stride = 0; for (const [k, w] of parts) stride += w * CL[k].st;
  stride *= kL;
  if (stride > 0.05) st.ph = (st.ph + dt * Math.max(0.2, spd) / stride) % 1;
  const acc = st.acc.fill(0), ex = [0, 0, 0], accM = st.accM || (st.accM = new Float32Array(88));
  for (const [k, w] of parts) sample(CL[k], st.ph, w, acc, ex);
  accM.fill(0);
  for (const [k, w] of parts) { const M = CL[k].M; for (let i = 0; i < M.length; i += 4) { const s2 = accM[i] * M[i] + accM[i + 1] * M[i + 1] + accM[i + 2] * M[i + 2] + accM[i + 3] * M[i + 3] < 0 ? -w : w; accM[i] += M[i] * s2; accM[i + 1] += M[i + 1] * s2; accM[i + 2] += M[i + 2] * s2; accM[i + 3] += M[i + 3] * s2; } }
  // 手臂沒在做事（一般姿勢、沒碰球）才跟著擺
  const arm = av._b ? av._b.arm : 1, aw = clamp01((arm - 0.45) / 0.45) * (av._tk ? 0 : 1);
  st.aw += (aw - st.aw) * Math.min(1, dt * 10);
  // 套到骨頭：先記下目前（公仔＋腳步程式）的世界方向，再從骨盆往下一根根轉過去（沒套的也要寫回，不然被上一節帶著轉）
  // 22 根是一條條直接相連的鏈（骨盆的上一層是 Root）→ 世界方向用乘的算，不用每根都更新整副骨架（以前一人一格 0.13 ms）
  const bones = DATA.bones, cur = st.cur, nw = st.nw || (st.nw = bones.map(() => new THREE.Quaternion()));
  const par = R.mocPar || (R.mocPar = bones.map(n => bones.indexOf(B[n].parent && B[n].parent.name)));
  const pw = B[bones[0]].parent.getWorldQuaternion(Q3);
  for (let b = 0; b < bones.length; b++) (cur[b] || (cur[b] = new THREE.Quaternion())).copy(par[b] < 0 ? pw : cur[par[b]]).multiply(B[bones[b]].quaternion);
  for (let b = 0; b < bones.length; b++) {
    const n = bones[b], k = b * 4, wb = HEAD.has(n) ? 0 : ARM.has(n) ? st.w * st.aw : SPINE.has(n) ? st.w * st.hs : st.w, W = nw[b];
    Q1.set(acc[k], acc[k + 1], acc[k + 2], acc[k + 3]).normalize();
    const dm = DAMP[n]; if (dm) Q1.copy(Q4.set(accM[k], accM[k + 1], accM[k + 2], accM[k + 3]).normalize().slerp(Q1, 1 - dm));
    if (ARM.has(n)) {   // 12-09 使用者「擺手太刻意、太快」：手慢半拍跟上（像放鬆的手），換方向時也不會瞬間甩過去
      const A = st.arm || (st.arm = bones.map(() => new THREE.Quaternion()));
      if (!st.armI) A[b].copy(Q1); else A[b].slerp(Q1, 1 - Math.exp(-dt * 9));
      Q1.copy(A[b]);
    }
    if (wb < 1e-3) W.copy(cur[b]);
    else {
      Q2.copy(gq).multiply(Q1).multiply(T.C[n]);
      if (wb >= 0.999) W.copy(Q2); else W.copy(cur[b]).slerp(Q2, wb);
    }
    B[n].quaternion.copy(par[b] < 0 ? pw : nw[par[b]]).invert().multiply(W);
  }
  st.armI = true;
  // 位置：髖在 av.g 原點＋動作的晃動；最低的腳離地跟動作一樣
  root.updateMatrixWorld(true);
  const hip = B.thigh_l.getWorldPosition(new THREE.Vector3()).add(B.thigh_r.getWorldPosition(V2)).multiplyScalar(0.5);
  const sw = new THREE.Vector3(ex[0], 0, ex[1]).multiplyScalar(kL * ds).applyQuaternion(gq);
  let low = Infinity; for (const n of LOW) low = Math.min(low, B[n].getWorldPosition(V2).y - T.footR[n] * ds);
  const want3 = new THREE.Vector3(gp.x + sw.x, hip.y + (gp.y + 0.022 + ex[2] * kL * ds - low), gp.z + sw.z);
  want3.sub(hip).multiplyScalar(st.w).add(hip);
  root.position.add(g.worldToLocal(want3.clone()).sub(g.worldToLocal(hip.clone()))); root.updateMatrixWorld(true);
  return st.w;
}

// ---- 撲救（12-09 使用者「重做魚躍」「Run To Dive 就是魚躍的前置動作」「守門員側坐救球很像排球側坐救球」）
//   不循環的動捕：照撲出去後的時間（av._ft，跟公仔一樣 0～1.2 秒）播一串片段，av._fa 淡入淡出；香蕉滑倒（slip）照舊用公仔
//   act.json：clips（每格 22 根骨頭、髖的位置）＋ seq（fwd 魚躍、sideL／sideR 側坐）：
//     segs＝[[遊戲秒 t0, t1, 動作, 動作秒 a, b, 貼地 g（0＝空中只防穿地、1＝最低點貼地）, 從上一段接過來的秒數, 髖高倍數]...]
//     d＝[[遊戲秒, 髖往撲的方向離 av.g 多遠 m]...]（跟公仔的撲救一樣，遊戲的位置是手、球那一端）
let ACT = null, ACT_LOADING = null;
export function loadAct() {
  if (!ACT_LOADING) ACT_LOADING = fetch(asset(MOCAP.actUrl || 'assets/anim/act.json?v=1')).then(r => r.json()).then(j => {
    for (const c of Object.values(j.clips)) { c.Q = Float32Array.from(c.q, v => v / 10000); c.H = Float32Array.from(c.h, v => v / 1000); delete c.q; delete c.h; delete c.lo; }
    ACT = j; return j;
  }).catch(e => { console.warn('[mocap] 撲救動作載入失敗，維持公仔撲救', e); return null; });
  return ACT_LOADING;
}
const QY = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0), HP = [0, 0, 0], HP2 = [0, 0, 0];
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
function sampleAt(c, f, acc, hp) {
  const nb = ACT.bones.length, ff = Math.max(0, Math.min(c.n - 1, f)), i0 = Math.floor(ff), i1 = Math.min(c.n - 1, i0 + 1), a = ff - i0, Q = c.Q;
  for (let b = 0; b < nb; b++) {
    const o0 = (i0 * nb + b) * 4, o1 = (i1 * nb + b) * 4, k = b * 4;
    const s1 = Q[o0] * Q[o1] + Q[o0 + 1] * Q[o1 + 1] + Q[o0 + 2] * Q[o1 + 2] + Q[o0 + 3] * Q[o1 + 3] < 0 ? -1 : 1;
    for (let j = 0; j < 4; j++) acc[k + j] = Q[o0 + j] * (1 - a) + Q[o1 + j] * a * s1;
  }
  for (let j = 0; j < 3; j++) hp[j] = c.H[i0 * 3 + j] * (1 - a) + c.H[i1 * 3 + j] * a;
}
function keyAt(K, t) {
  if (!K || !K.length) return 0; let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1] || a; return a[1] + (b[1] - a[1]) * smooth((t - a[0]) / ((b[0] - a[0]) || 1));
}
// 這個時間的姿勢 → acc；回傳貼地權重
function actFill(S, t, acc, hp) {
  const G = S.segs; let i = 0; while (i < G.length - 1 && t >= G[i + 1][0]) i++;
  const [t0, t1, k, a, b, g, bl, hk = 1] = G[i], c = ACT.clips[k], u = clamp01((t - t0) / ((t1 - t0) || 1));
  sampleAt(c, (a + (b - a) * u) * c.fps, acc, hp); hp[1] *= hk;   // hk：髖高倍數（Run To Dive 飛太高 → 壓低）
  if (i > 0 && bl > 0 && t - t0 < bl) {   // 換片段：從上一段最後一格慢慢接過來
    const P = G[i - 1], cp = ACT.clips[P[2]], A2 = actFill.A2 || (actFill.A2 = new Float32Array(acc.length)), k2 = smooth((t - t0) / bl);
    sampleAt(cp, P[4] * cp.fps, A2, HP2); HP2[1] *= P[7] ?? 1;
    for (let j = 0; j < acc.length; j += 4) { const s = A2[j] * acc[j] + A2[j + 1] * acc[j + 1] + A2[j + 2] * acc[j + 2] + A2[j + 3] * acc[j + 3] < 0 ? -1 : 1; for (let m = 0; m < 4; m++) acc[j + m] = A2[j + m] * (1 - k2) + acc[j + m] * k2 * s; }
    for (let j = 0; j < 3; j++) hp[j] = HP2[j] * (1 - k2) + hp[j] * k2;
    return P[5] * (1 - k2) + g * k2;
  }
  return g;
}
// driveReal 最後呼叫（動捕移動之後）；low()＝全身最低點的高度（avatar-real.js 的貼地用的同一套）
export function actStep(av, R, dt, low, bump) {
  const V = MOCAP.view, fa = V ? 1 : Math.min(1, av._fa || 0), T = R.T, B = R.B, root = R.root, g = av.g;
  if (!ACT || !DATA || !T.C.ball_l || fa < 0.01 || (!V && (av._ff === 'slip' || !ACT.seq))) return 0;
  const ds = R.ds || 1, acc = R.actAcc || (R.actAcc = new Float32Array(ACT.bones.length * 4));
  let yaw = 0, gw = 0, dd = 0, rw = 0, aim = null, sg = 1;
  if (V) { const c = ACT.clips[V.k]; sampleAt(c, V.f, acc, HP); yaw = V.yaw || 0; gw = V.g || 0; }
  else {
    const d = av._fd || 0, sn = Math.sin(d), side = av._ff === true ? false : av._ff === false ? true : Math.abs(sn) > 0.6 || Math.cos(d) < -0.3;
    const S = side ? ACT.seq[sn >= 0 ? 'sideL' : 'sideR'] : ACT.seq.fwd, t = av._ft || 0;
    if (!S) return 0;
    yaw = side ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(d - (sn >= 0 ? 1 : -1) * Math.PI / 2), Math.cos(d - (sn >= 0 ? 1 : -1) * Math.PI / 2)))) : d;
    gw = actFill(S, t, acc, HP); dd = keyAt(S.d, t); rw = keyAt(S.rw, t) * Math.min(1, fa * 3);   /* 撲救剛開始整體還在淡入（0.1 秒才一半），手型不跟著打折，不然手指半握像爪子 */ aim = S.aim; sg = side && sn < 0 ? -1 : 1;
  }
  const gp = g.getWorldPosition(V1).clone(), gq = g.getWorldQuaternion(Q4), gY = Q3.copy(gq).multiply(QY.setFromAxisAngle(YAX, yaw));
  const bones = ACT.bones, cur = R.actCur || (R.actCur = bones.map(() => new THREE.Quaternion())), nw = R.actNw || (R.actNw = bones.map(() => new THREE.Quaternion()));
  const par = R.mocPar || (R.mocPar = bones.map(n => bones.indexOf(B[n].parent && B[n].parent.name)));
  const pw = B[bones[0]].parent.getWorldQuaternion(new THREE.Quaternion());
  for (let b = 0; b < bones.length; b++) cur[b].copy(par[b] < 0 ? pw : cur[par[b]]).multiply(B[bones[b]].quaternion);
  for (let b = 0; b < bones.length; b++) {
    const n = bones[b], k = b * 4, W = nw[b];
    Q1.set(acc[k], acc[k + 1], acc[k + 2], acc[k + 3]).normalize();
    Q2.copy(gY).multiply(Q1).multiply(T.C[n]);
    if (fa >= 0.999) W.copy(Q2); else W.copy(cur[b]).slerp(Q2, fa);
    B[n].quaternion.copy(par[b] < 0 ? pw : nw[par[b]]).invert().multiply(W);
  }
  // 接球：撲出去到落地前套墊球手型（S.rw＝[[遊戲秒, 比重]...]；S.aim＝平台方向 [往前, 往撲的那側, 往上]，魚躍的「前」＝撲的方向）
  if (bump && rw > 0.01 && aim) { root.updateMatrixWorld(true); bump(rw, new THREE.Vector3(aim[1] * sg, aim[2], aim[0]).normalize().applyQuaternion(gY)); }
  // 位置：髖放在撲的方向上 dd 的地方、高度照動作（我們的人比較高 → 照站直的髖高換算）；再照貼地權重把最低點放到地上（不穿地）
  root.updateMatrixWorld(true);
  const hip = B.thigh_l.getWorldPosition(new THREE.Vector3()).add(B.thigh_r.getWorldPosition(V2)).multiplyScalar(0.5), hip0 = hip.clone();
  const off = V2.set(0, 0, dd * ds).applyQuaternion(gY);
  const want = new THREE.Vector3(gp.x + off.x, gp.y + 0.022 + HP[1] / (DATA.rest.Hips || 1.04) * T.hip0 * ds, gp.z + off.z);
  root.position.add(g.worldToLocal(want.clone()).sub(g.worldToLocal(hip.clone()))); root.updateMatrixWorld(true);
  const need = gp.y + 0.022 - low();
  root.position.y += (gw * need + (1 - gw) * Math.max(0, need)) / (g.scale.y || 1); root.updateMatrixWorld(true);
  if (fa < 0.999) { const now = B.thigh_l.getWorldPosition(new THREE.Vector3()).add(B.thigh_r.getWorldPosition(V2)).multiplyScalar(0.5), mix = now.clone().sub(hip0).multiplyScalar(fa).add(hip0); root.position.add(g.worldToLocal(mix.clone()).sub(g.worldToLocal(now.clone()))); root.updateMatrixWorld(true); }
  return fa;
}
