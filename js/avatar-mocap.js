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

export function loadMocap() {
  if (!LOADING) LOADING = fetch(asset('assets/anim/loco.json?v=4')).then(r => r.json()).then(j => {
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
const HAND = new Set(['hand_l', 'hand_r']);
const SPINE = new Set(['spine_01', 'spine_02', 'spine_03']);
const LOW = ['foot_l', 'foot_r', 'ball_l', 'ball_r'];
// 12-09 使用者「走路跑步肩膀跟手晃太大」：上身扭轉、肩膀、手臂的擺動往平均方向收（數字＝收掉幾成）
//   量過（慢跑 2.6／衝刺 4.9 m/s）：肩膀看到的轉動 31°／51°、手前後 0.6 m，真人約 20～30°
const DAMP = { spine_01: 0.3, spine_02: 0.3, spine_03: 0.3, clavicle_l: 0.35, clavicle_r: 0.35, upperarm_l: 0.25, upperarm_r: 0.25, lowerarm_l: 0.2, lowerarm_r: 0.2 };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();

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

// 27-01-02 腳踩在地上就留在原地（起步、停步、轉向、斜著跑時動捕的腳會在地上滑）：貼地那一刻記住位置，離地後差的距離 0.1 秒內還回去；最多拉 16 公分
function hold(st, B, T, ds, gp, gq, air, dt) {
  const lat = new THREE.Vector3(1, 0, 0).applyQuaternion(gq), V = Math.hypot(st.v.x, st.v.z);
  ['r', 'l'].forEach((x, i) => {
    const h = st.h[i], ft = B['foot_' + x], A = ft.getWorldPosition(new THREE.Vector3()), b = B['ball_' + x].getWorldPosition(V2), k = T.footR['ball_' + x] * ds, lo = Math.min(b.y - k, A.y - T.footR['foot_' + x] * ds) - gp.y - 0.022;
    if (!h.o) { h.o = new THREE.Vector3(); h.r = A.clone(); h.y = 0; }
    if (h.up && A.distanceTo(h.r) < 0.6 * dt) h.up = false;   // 停住時落在後面的腳：抬起來踏回身體下，到了才放（連線看到的電腦一格就停死，以前腳貼著地被拖回去）
    const sw = h.up || V > 0.5 && A.clone().sub(h.r).dot(st.v) > (1.15 * V + 0.3) * V * dt, on = !air && !sw && lo < (h.on ? 0.025 : 0.012) * ds; h.r.copy(A);   // sw＝正在往前擺的腳：不留，太低就抬離地面（兩段動作混在一起時腳尖會拖地）
    h.y += ((sw && !air ? Math.max(0, 0.035 * ds - lo) : 0) - h.y) * Math.min(1, dt * 25);
    if (on && h.on) { h.o.set(h.p.x - b.x, 0, h.p.z - b.z); const l = h.o.length(), m = 0.16 * ds; if (l > m) { h.o.multiplyScalar(m / l); if (st.s < 0.5) h.up = true; } } else h.o.multiplyScalar(Math.max(0, 1 - dt * 14));
    h.on = on; h.p = b.clone().add(h.o); h.o.y = h.y; if (h.o.lengthSq() > 9e-6) legIK(B['thigh_' + x], B['calf_' + x], ft, A.add(h.o), lat); h.a = A;
  });
}

// driveReal 最後（腳步程式之後）呼叫；回傳現在套了多少（0～1）
export function mocapStep(av, R, dt) {
  const T = R.T, B = R.B, root = R.root, g = av.g;
  const st = R.moc || (R.moc = { ph: 0, v: new THREE.Vector3(), s: 0, h: [{}, {}], last: null, w: 0, aw: 0, ang: 0, on: false, acc: new Float32Array(88), cur: [] });
  if (!DATA || !T.C.ball_l) { st.w = 0; return 0; }
  const set = DATA.sets[T.s] || DATA.sets.m, ds = R.ds || 1;
  // 速度（畫面位置差；一格超過 0.8 m＝瞬移）
  const gp = g.getWorldPosition(V1).clone();
  if (st.last && dt > 0) { const dx = gp.x - st.last.x, dz = gp.z - st.last.z; if (dx * dx + dz * dz > 0.64) { st.v.set(0, 0, 0); st.h = [{}, {}]; } else { const k = Math.min(1, dt * 10); st.s += (Math.hypot(dx, dz) / dt / ds - st.s) * Math.min(1, dt * 30); st.v.x += (dx / dt - st.v.x) * k; st.v.z += (dz / dt - st.v.z) * k; } }
  st.last = (st.last || new THREE.Vector3()).copy(gp);
  const gq = g.getWorldQuaternion(st.gq || (st.gq = new THREE.Quaternion())), vL = V2.set(st.v.x, 0, st.v.z).applyQuaternion(Q1.copy(gq).invert()), spd = Math.hypot(vL.x, vL.z) / ds;
  // 方向（平滑，不然速度方向一抖動作就跳）
  if (spd > 0.2) { const a = Math.atan2(vL.x, vL.z) * 57.2958; let d = a - st.ang; d = ((d + 540) % 360) - 180; st.ang += d * Math.min(1, dt * 12); st.ang = ((st.ang + 540) % 360) - 180; }
  // 什麼時候套：在地上踏步（av._step）、有在移動；一般姿勢（gait 高）全套
  //   接球預備、按住 V 接球（gait 低）：12-09 使用者「手併起來橫移腳又不對」「斜著走腳被拉扯（站著蹲著都會）」→ 腳也全套動捕（上身、手照原本的接球姿勢）
  //   （以前只有正側面套：斜走、前後走還是程式腳步，蹲低時腿被拉到打直、腳被拖著走）
  const gait = av._b ? av._b.gait : 1, hi = clamp01((gait - 0.75) / 0.2);
  const legs = av._step ? 1 : 0;
  const qk = av._quick && av._tk === 'bump' ? 3 : 1;   // 12-26 使用者「手機的按鍵按下去後 都沒有很即時的做出動作」：自己第三人稱邊跑邊按接球，蹲下去的過渡快三倍（以前三層慢慢過渡疊起來，要 0.35～0.7 秒才蹲到）
  st.hs = st.hs == null ? hi : st.hs + (hi - st.hs) * Math.min(1, dt * 8 * qk);
  const was = st.on; st.on = st.on ? spd > 0.3 : spd > 0.55;
  if (st.on && !was && st.w < 0.1) { const p = (s) => B['foot_' + s].getWorldPosition(V2).dot(st.v); st.ph = p('r') < p('l') ? 0.42 : 0.92; }   // 27-01-02 起步：落在後面的那隻腳先跨
  const want = st.on ? legs : 0;
  st.w += (want - st.w) * Math.min(1, dt * (want > st.w ? 7 : 9));
  if (st.w < 0.005) { st.w = 0; st.h[0].on = st.h[1].on = false; st.mh = st.ph0 = null; /* 上次蹲多低不要留到下次起步：整個人會一格掉 30 公分 */ return 0; }
  // 三層速度：走、慢跑、跑（照每層往前那個動作的原始速度）
  const CL = DATA.clips, sW = CL[set.W.find(x => x[0] === 0)[1]].sp, sJ = CL[set.J.find(x => x[0] === 0)[1]].sp, sR = CL[set.R.find(x => x[0] === 0)[1]].sp;
  let wW = 0, wJ = 0, wR = 0;
  if (spd <= sW) wW = 1; else if (spd <= sJ) { wJ = (spd - sW) / (sJ - sW); wW = 1 - wJ; } else if (spd <= sR) { wR = (spd - sJ) / (sR - sJ); wJ = 1 - wR; } else wR = 1;
  // 接球預備的橫移：不管快慢都用側並步（慢的那層是交叉步）
  //   27-01-01 以前 hi 一低於 0.5 就一格整套換掉，跑到一半準備接球、慢下來停住時膝蓋大腿會跳一下 → 照平滑過的 st.hs 換，約 0.25 秒換完
  { const m = smooth(clamp01((st.hs - 0.1) / 0.8)); wW *= m; wR *= m; wJ = 1 - wW - wR; }
  const parts = [];
  if (wW) dirPick(set.W, st.ang, wW, parts); if (wJ) dirPick(set.J, st.ang, wJ, parts); if (wR) dirPick(set.R, st.ang, wR, parts);
  // 播放速度：實際速度 ÷ 混合後一個循環走的距離（照腿長換算；我們的腿比 Mixamo 長）
  const kL = (T.legLen || DATA.leg) / DATA.leg; let stride = 0; for (const [k, w] of parts) stride += w * CL[k].st;
  stride *= kL;
  if (stride > 0.05) st.ph = (st.ph + dt * (st.on ? Math.max(0.2, st.s) : st.s) / stride) % 1;   // 27-01-02 步伐照這一刻真正的快慢走（以前慢 0.1 秒：起步、停步時腳在地上滑）
  const acc = st.acc.fill(0), ex = [0, 0, 0], accM = st.accM || (st.accM = new Float32Array(88));
  for (const [k, w] of parts) sample(CL[k], st.ph, w, acc, ex);
  { let n = 0; for (const [k, w] of parts) n += w * CL[k].sp; ex[2] *= Math.min(1, spd / n) ** 2; }   // 慢慢跑就跳得低（不然像慢動作在飄）
  accM.fill(0);
  for (const [k, w] of parts) { const M = CL[k].M; for (let i = 0; i < M.length; i += 4) { const s2 = accM[i] * M[i] + accM[i + 1] * M[i + 1] + accM[i + 2] * M[i + 2] + accM[i + 3] * M[i + 3] < 0 ? -w : w; accM[i] += M[i] * s2; accM[i + 1] += M[i + 1] * s2; accM[i + 2] += M[i + 2] * s2; accM[i + 3] += M[i + 3] * s2; } }
  // 手臂沒在做事（一般姿勢、沒碰球）才跟著擺
  const arm = av._b ? av._b.arm : 1, aw = clamp01((arm - 0.45) / 0.45) * (av._tk ? 0 : 1);
  st.aw += (aw - st.aw) * Math.min(1, dt * (av._swg && aw < st.aw ? 45 : 10));   // 12-14 使用者「擺臂手臂折太多了」：扣球擺臂一開始就放掉跑步的手臂（以前 0.1 秒才淡掉，整個往後擺的過程手肘都還是跑步的彎度）
  // 套到骨頭：先記下目前（公仔＋腳步程式）的世界方向，再從骨盆往下一根根轉過去（沒套的也要寫回，不然被上一節帶著轉）
  // 22 根是一條條直接相連的鏈（骨盆的上一層是 Root）→ 世界方向用乘的算，不用每根都更新整副骨架（以前一人一格 0.13 ms）
  const bones = DATA.bones, cur = st.cur, nw = st.nw || (st.nw = bones.map(() => new THREE.Quaternion()));
  const par = R.mocPar || (R.mocPar = bones.map(n => bones.indexOf(B[n].parent && B[n].parent.name)));
  const pw = B[bones[0]].parent.getWorldQuaternion(Q3);
  const procH = (B.thigh_l.getWorldPosition(V2).y + B.thigh_r.getWorldPosition(V3).y) * 0.5 - gp.y;   /* 套動捕之前（程式蹲姿）髖離地多高 */
  for (let b = 0; b < bones.length; b++) (cur[b] || (cur[b] = new THREE.Quaternion())).copy(par[b] < 0 ? pw : cur[par[b]]).multiply(B[bones[b]].quaternion);
  for (let b = 0; b < bones.length; b++) {
    const n = bones[b], k = b * 4, wb = HEAD.has(n) ? 0 : ARM.has(n) ? st.w * st.aw : SPINE.has(n) ? st.w * st.hs : st.w, W = nw[b];
    Q1.set(acc[k], acc[k + 1], acc[k + 2], acc[k + 3]).normalize();
    const dm = DAMP[n]; if (dm) Q1.copy(Q4.set(accM[k], accM[k + 1], accM[k + 2], accM[k + 3]).normalize().slerp(Q1, 1 - dm));
    // 12-09 使用者「改回手臂自然擺就好、手不要甩」：拿掉手臂慢半拍（跟腳差半拍、像被甩出去）；手腕不套動捕，照原本程式的手腕跟著前臂走（跟舊走路一樣不另外甩）
    if (HAND.has(n)) W.copy(nw[par[b]]).multiply(B[n].quaternion);
    else if (wb < 1e-3) W.copy(cur[b]);
    else {
      Q2.copy(gq).multiply(Q1).multiply(T.C[n]);
      if (wb >= 0.999) W.copy(Q2); else W.copy(cur[b]).slerp(Q2, wb);
    }
    B[n].quaternion.copy(par[b] < 0 ? pw : nw[par[b]]).invert().multiply(W);
  }
  // 位置：髖在 av.g 原點＋動作的晃動；最低的腳離地跟動作一樣
  root.updateMatrixWorld(true);
  const hip = B.thigh_l.getWorldPosition(new THREE.Vector3()).add(B.thigh_r.getWorldPosition(V2)).multiplyScalar(0.5);
  const sw = new THREE.Vector3(ex[0], 0, ex[1]).multiplyScalar(kL * ds).applyQuaternion(gq);
  let low = Infinity; for (const n of LOW) low = Math.min(low, B[n].getWorldPosition(V2).y - T.footR[n] * ds);
  const dyG = gp.y + 0.022 + ex[2] * kL * ds - low, want3 = new THREE.Vector3(gp.x + sw.x, hip.y + dyG, gp.z + sw.z);
  // 12-11 使用者「一邊移動一邊攔網，空中會蹲一下再往上伸」：離地後動捕還要 0.3～0.4 秒才淡出，這段時間照「腳貼地板」算髖高 → 人在空中被往地上拉 22 cm、淡完才彈回去
  //   → 在空中只淡出動作，不再照地板算高度、也不壓蹲姿
  const air = Math.max(0, av.body ? av.body.position.y : 0) > 0.01; if (air) want3.y = hip.y;
  want3.sub(hip).multiplyScalar(st.w).add(hip);
  { const dg = gp.y + 0.022 - low; if (dg > 0) want3.y = Math.max(want3.y, hip.y + dg); }   /* 12-10 使用者「移動時腳穿進地板」：蹲低起步／停下（動捕腿和程式蹲姿還在換）時只墊回 st.w 比例 → 鞋子陷 8～15 cm；腳在地板下就一律整個墊回來 */
  root.position.add(g.worldToLocal(want3.clone()).sub(g.worldToLocal(hip.clone()))); root.updateMatrixWorld(true);
  // 12-10 使用者「蹲低移動」：動捕只有站著走／跑 → 接球預備、蹲低時一移動髖就從 62 cm 彈到 93～110 cm（人站起來跑）。
  //   照程式蹲姿的髖高把整個人壓下去，兩隻腳用 IK 留在動捕踩的位置（膝蓋彎下去、步伐和腳步時機照動捕）；動捕本身的上下晃保留
  { const mH = (B.thigh_l.getWorldPosition(V2).y + B.thigh_r.getWorldPosition(V3).y) * 0.5 - gp.y, kk = Math.min(1, dt * 6), kp = Math.min(1, dt * 6 * qk);
    st.mh = st.mh == null ? mH : st.mh + (mH - st.mh) * kk; st.ph0 = st.ph0 == null ? procH : st.ph0 + (procH - st.ph0) * kp;
    /* 12-10 使用者「蹲低移動不會跟蹲下去接球一樣低，完全蹲下去沒辦法移動」→ 移動時髖抬回站姿高度的 35%（跑快到 50%），停下來再蹲回去 */
    const rise = st.w * Math.max(0, st.mh - st.ph0) * (0.35 + 0.15 * clamp01((spd - 1) / 2.5));
    const drop = (1 - st.hs) * Math.max(0, mH - (st.ph0 + rise + Math.max(-0.03, Math.min(0.04, 0.5 * st.w * (mH - st.mh)))));   /* 髖壓到蹲姿高度＋動捕上下晃的一半；直接照這一格的髖高算（起步、停下動捕腿還在換時也不會先彈起來） */
    if (drop > 0.005 && !air) {
      const tg = ['l', 'r'].map(x => B['foot_' + x].getWorldPosition(new THREE.Vector3())), lat = new THREE.Vector3(1, 0, 0).applyQuaternion(gq);
      root.position.y -= drop / (g.scale.y || 1); root.updateMatrixWorld(true);
      ['l', 'r'].forEach((x, i) => legIK(B['thigh_' + x], B['calf_' + x], B['foot_' + x], tg[i], lat));
    } }
  hold(st, B, T, ds, gp, gq, air, dt);
  return st.w;
}

// ---- 撲救（12-09 使用者「重做魚躍」「Run To Dive 就是魚躍的前置動作」「守門員側坐救球很像排球側坐救球」）
//   不循環的動捕：照撲出去後的時間（av._ft，跟公仔一樣 0～1.2 秒）播一串片段，av._fa 淡入淡出；香蕉滑倒（slip）照舊用公仔
//   act.json：clips（每格 22 根骨頭、髖的位置）＋ seq（fwd 魚躍、sideL／sideR 側坐）：
//     segs＝[[遊戲秒 t0, t1, 動作, 動作秒 a, b, 貼地 g（0＝空中只防穿地、1＝最低點貼地）, 從上一段接過來的秒數, 髖高倍數]...]
//     d＝[[遊戲秒, 髖往撲的方向離 av.g 多遠 m]...]（跟公仔的撲救一樣，遊戲的位置是手、球那一端）
let ACT = null, ACT_LOADING = null;
export function loadAct() {
  if (!ACT_LOADING) ACT_LOADING = fetch(asset('assets/anim/act.json?v=22'))   /* ⚠ 改 act.json 一定要把 v 加 1：sw.js 會把帶 ?v= 的素材永久存在玩家裝置，不加就一直用舊動作（12-09 測試站看到舊魚躍就是這樣） */.then(r => r.json()).then(j => {
    for (const c of Object.values(j.clips)) { c.Q = Float32Array.from(c.q, v => v / 10000); c.H = Float32Array.from(c.h, v => v / 1000); delete c.q; delete c.h; delete c.lo; }
    { const k = j.seq && j.seq.fwd && j.seq.fwd.d.find(q => q[0] === 0.2); if (k) { k[1] = 0.2; j.seq.fwd.d.push([0.42, 0.1]); j.seq.fwd.d.sort((a, b) => a[0] - b[0]); for (const q of j.seq.fwd.lo) q[1] = Math.min(q[1], 0.28); } }   // 12-29 使用者「撲救反應感覺不夠即時」：魚躍起手的弓箭步，髖以前落後遊戲位置 45 公分（人已經往前、身體還留在後面）→ 28 公分；下午「還要再更即時」→ 改成領先 20 公分，一按就衝出去（只動畫面；碰球那刻 diveMeet 照樣對準球），也少蹲一點（40 → 28 公分），不會先往下沉再起來
    ACT = j; return j;
  }).catch(e => { console.warn('[mocap] 撲救動作載入失敗，維持公仔撲救', e); return null; });
  return ACT_LOADING;
}
const QY = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1), HP = [0, 0, 0], HP2 = [0, 0, 0];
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
// 12-10 使用者「魚躍連續」：以前每兩個關鍵格之間各自 smoothstep → 每經過一個關鍵格速度都掉到 0（頓一下）。
//   改成單調三次曲線（Fritsch–Carlson）：中間的關鍵格照前後斜率繼續動、只有真的轉折（最高、最低、持平）才停；不會衝過頭；頭尾一樣慢慢開始、慢慢停（兩格的曲線跟以前一模一樣）
function keyAt(K, t) {
  if (!K || !K.length) return 0; const n = K.length; if (n === 1 || t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1];
  let i = 0; while (i < n - 2 && t >= K[i + 1][0]) i++;
  const x0 = K[i][0], x1 = K[i + 1][0], y0 = K[i][1], y1 = K[i + 1][1], h = (x1 - x0) || 1e-6, d = (y1 - y0) / h;
  const tan = (k) => {   /* 第 k 個關鍵格的斜率 */
    if (k <= 0 || k >= n - 1) return 0;
    const h0 = (K[k][0] - K[k - 1][0]) || 1e-6, h1 = (K[k + 1][0] - K[k][0]) || 1e-6, d0 = (K[k][1] - K[k - 1][1]) / h0, d1 = (K[k + 1][1] - K[k][1]) / h1;
    if (d0 * d1 <= 0) return 0; const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; return (w1 + w2) / (w1 / d0 + w2 / d1);
  };
  const m0 = tan(i), m1 = tan(i + 1), u = (t - x0) / h, u2 = u * u, u3 = u2 * u;
  if (d === 0) return y0;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * h * m1;
}
// 這個時間的姿勢 → acc；回傳貼地權重
function actFill(S, t, acc, hp) {
  const G = S.segs; let i = 0; while (i < G.length - 1 && t >= G[i + 1][0]) i++;
  const [t0, t1, k, a, b, g, bl, hk = 1] = G[i], c = ACT.clips[k], u = clamp01((t - t0) / ((t1 - t0) || 1));
  sampleAt(c, (a + (b - a) * u) * c.fps, acc, hp); hp[1] *= hk;   // hk：髖高倍數（Run To Dive 飛太高 → 壓低）
  if (i > 0 && bl > 0 && t - t0 < bl) {   // 換片段：從上一段最後一格慢慢接過來
    const P = G[i - 1], cp = ACT.clips[P[2]], A2 = actFill.A2 || (actFill.A2 = new Float32Array(acc.length)), k2 = smooth((t - t0) / bl);
    const pf = G[i][8] ? P[4] + (P[4] - P[3]) / ((P[1] - P[0]) || 1) * (t - t0) : P[4];   /* 第 9 欄＝1：上一段繼續照原速播（12-10 側接每段接得順），不是凍在最後一格 */
    sampleAt(cp, pf * cp.fps, A2, HP2); HP2[1] *= P[7] ?? 1;
    for (let j = 0; j < acc.length; j += 4) { const s = A2[j] * acc[j] + A2[j + 1] * acc[j + 1] + A2[j + 2] * acc[j + 2] + A2[j + 3] * acc[j + 3] < 0 ? -1 : 1; for (let m = 0; m < 4; m++) acc[j + m] = A2[j + m] * (1 - k2) + acc[j + m] * k2 * s; }
    for (let j = 0; j < 3; j++) hp[j] = HP2[j] * (1 - k2) + hp[j] * k2;
    return P[5] * (1 - k2) + g * k2;
  }
  return g;
}
// driveReal 最後呼叫（動捕移動之後）；low()＝全身最低點的高度（avatar-real.js 的貼地用的同一套）
// 兩節腿 IK（弓箭步壓低重心用）：小腿照原本彎的方向多彎／伸直、大腿轉到讓腳踝到 T；腳掌的世界方向不變。lat＝人物的左手方向（腿伸直時膝蓋往前彎）
const IKQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], IKV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
function rotW(b, axis, ang) { const w = b.getWorldQuaternion(IKQ[0]).invert(); b.quaternion.multiply(IKQ[1].setFromAxisAngle(IKV[3].copy(axis).applyQuaternion(w).normalize(), ang)); b.updateMatrixWorld(true); }
function legIK(th, ca, ft, T, lat) {
  const H = th.getWorldPosition(IKV[0]), K = ca.getWorldPosition(IKV[1]), A = ft.getWorldPosition(IKV[2]), fq = ft.getWorldQuaternion(new THREE.Quaternion());
  const a = K.distanceTo(H), b = A.distanceTo(K), cur = A.distanceTo(H), d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, T.distanceTo(H)));
  const ang = (x) => Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - x * x) / (2 * a * b))));
  const n = new THREE.Vector3().crossVectors(K.clone().sub(H), A.clone().sub(K)); if (n.lengthSq() < 1e-8 || n.dot(lat) < 0) n.copy(lat); n.normalize();
  rotW(ca, n, ang(cur) - ang(d));   // 繞膝蓋轉軸：正＝多彎
  const A2 = ft.getWorldPosition(new THREE.Vector3()).sub(th.getWorldPosition(IKV[0])), q = new THREE.Quaternion().setFromUnitVectors(A2.normalize(), T.clone().sub(IKV[0]).normalize());
  const pw = th.parent.getWorldQuaternion(IKQ[2]).invert(); th.quaternion.copy(pw.multiply(q.multiply(th.getWorldQuaternion(IKQ[0])))); th.updateMatrixWorld(true);
  ft.quaternion.copy(ca.getWorldQuaternion(IKQ[0]).invert().multiply(fq)); ft.updateMatrixWorld(true);
}
// 頭轉向 F（世界方向）：脖子 45%、頭 55%；最多轉 maxA 弧度，再把頭擺正（不歪頭）。撲救接球看球、魚躍趴地後看前面
const HQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], HV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
export function headLook(R, F, w, maxA = 1.3) {
  const B = R.B, C = R.T.C; if (!C || !C.head || !B.neck_01 || w < 0.01 || F.lengthSq() < 1e-8) return;
  const face = () => { const q = B.head.getWorldQuaternion(HQ[0]).multiply(HQ[1].copy(C.head).invert()); return [HV[0].set(0, 0, 1).applyQuaternion(q), HV[1].set(0, 1, 0).applyQuaternion(q)]; };
  const turn = (axis, a) => { for (const [n, k] of [['neck_01', 0.45], ['head', 0.55]]) rotW(B[n], axis, a * k); };
  const t = HV[2].copy(F).normalize(), [f] = face(); let a = f.angleTo(t);
  if (a > 1e-3) { const ax = new THREE.Vector3().crossVectors(f, t); if (ax.lengthSq() > 1e-10) turn(ax.normalize(), Math.min(a, maxA) * w); }
  const [f2, u] = face(), up = new THREE.Vector3(0, 1, 0).addScaledVector(f2, -f2.y); if (up.lengthSq() < 1e-4) return; up.normalize();   // 擺正：頭頂朝上
  const u2 = u.clone().addScaledVector(f2, -u.dot(f2)); if (u2.lengthSq() < 1e-4) return; u2.normalize();
  let r = Math.acos(Math.max(-1, Math.min(1, u2.dot(up)))); if (new THREE.Vector3().crossVectors(u2, up).dot(f2) < 0) r = -r;
  turn(f2.clone(), Math.max(-0.8, Math.min(0.8, r)) * w);
  neckClamp(R, Math.min(1, w * 3));
}
// 脖子活動範圍（12-09 使用者：側坐頭怪怪的扭曲）：頭相對胸口 左右轉 ≤55 度、抬頭 ≤80 度、低頭 ≤50 度、往肩膀歪 ≤25 度
//   上面「看某個方向＋頭頂朝上」在身體側倒、彎很低時會要求脖子轉到人做不到的角度（側坐倒地時頭歪快 90 度、魚躍弓箭步頭往後仰 120 度）→ 超過就拉回範圍內
const NECK = { yaw: 0.96, up: 1.4, down: 0.87, roll: 0.44 }, NQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
function neckClamp(R, k) {
  const B = R.B, C = R.T.C; if (!C.spine_03 || !B.spine_03 || k < 0.01) return;
  const qc = B.spine_03.getWorldQuaternion(NQ[0]).multiply(NQ[1].copy(C.spine_03).invert()).clone(), qh = B.head.getWorldQuaternion(NQ[2]).multiply(NQ[3].copy(C.head).invert()).clone();
  const r = qc.clone().invert().multiply(qh), f = new THREE.Vector3(0, 0, 1).applyQuaternion(r);
  //   先抬頭低頭（在身體前後那個平面量，超過 90 度也量得準：胸口彎很低時頭往後仰）再左右轉
  const yaw = Math.asin(Math.max(-1, Math.min(1, f.x))), pit = Math.atan2(f.y, f.z), y2 = Math.max(-NECK.yaw, Math.min(NECK.yaw, yaw)), p2 = Math.max(-NECK.down, Math.min(NECK.up, pit));
  const qn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-p2, y2, 0, 'XYZ'));   // 只抬頭低頭、左右轉（不歪）的樣子
  const ul = new THREE.Vector3(0, 1, 0).applyQuaternion(r).applyQuaternion(qn.clone().invert()), roll = Math.atan2(-ul.x, ul.y), r2 = Math.max(-NECK.roll, Math.min(NECK.roll, roll));
  if (Math.abs(y2 - yaw) < 1e-3 && Math.abs(p2 - pit) < 1e-3 && Math.abs(r2 - roll) < 1e-3) return;
  const want = qc.clone().multiply(qn.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), r2))), d = want.multiply(qh.invert());
  if (d.w < 0) { d.x = -d.x; d.y = -d.y; d.z = -d.z; d.w = -d.w; }
  const sw = Math.sqrt(Math.max(0, 1 - d.w * d.w)); if (sw < 1e-6) return;
  const ax = new THREE.Vector3(d.x / sw, d.y / sw, d.z / sw), a = 2 * Math.atan2(sw, d.w) * k;
  rotW(B.neck_01, ax, a * 0.45); rotW(B.head, ax, a * 0.55);
}
// 12-16 使用者「電腦接球（撲救剛起步）兩手往上甩開、姿勢很怪」：撲救淡入／淡出時每根骨頭的世界方向直接 slerp，
//   手臂（程式姿勢 → 動捕）連自轉一起差很多時，最短的旋轉會讓手臂繞一大圈：量到手從 1.54／1.18 m 兩端中途甩到 1.84 m（比頭高 40 cm）
//   → 手臂三節改成「骨頭指的方向走最短的弧、自轉另外照比例轉」，手只會在兩個姿勢之間移動，不會甩過頭
const ARM_KID = { clavicle_l: 'upperarm_l', upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', clavicle_r: 'upperarm_r', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r' };
const AB = { a: new THREE.Vector3(), d0: new THREE.Vector3(), d1: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Quaternion(), r: new THREE.Quaternion() };
function armBlend(B, n, q0, q1, t, out) {
  const k = ARM_KID[n]; if (!k || !B[k]) return false;
  const a = AB.a.copy(B[k].position); if (a.lengthSq() < 1e-10) return false; a.normalize();
  const d0 = AB.d0.copy(a).applyQuaternion(q0), d1 = AB.d1.copy(a).applyQuaternion(q1), c = Math.max(-1, Math.min(1, d0.dot(d1)));
  if (c < -0.985) return false;   // 幾乎反方向：哪條弧都一樣遠，照舊
  const w = Math.acos(c), d = AB.d;
  if (w < 1e-4) d.copy(d1); else { const s = Math.sin(w); d.copy(d0).multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(d1, Math.sin(t * w) / s).normalize(); }
  // 自轉：先把 q0 整個擺到 d1 的方向，剩下差的只有繞 d1 的自轉角
  const r = AB.r.setFromUnitVectors(d0, d1).multiply(q0).invert().premultiply(q1);
  if (r.w < 0) { r.x = -r.x; r.y = -r.y; r.z = -r.z; r.w = -r.w; }
  const tw = 2 * Math.atan2(r.x * d1.x + r.y * d1.y + r.z * d1.z, r.w);
  out.copy(AB.s.setFromUnitVectors(d0, d).multiply(q0)).premultiply(AB.q.setFromAxisAngle(d, tw * t));
  return true;
}
// 12-27 撲救：身體配合碰球那一刻（使用者「感覺球都不是在手上」）。碰球時肩膀中間離球 DIVE_MEET.r 公尺＝球剛好在前臂靠手腕那段；
//   從 DIVE_MEET.lead 秒前開始慢慢補（最多 DIVE_MEET.max 公尺），碰完再慢慢追回遊戲位置。S＝肩膀中間離髖多遠用上一格擺好的樣子
export const DIVE_MEET = { r: 0.56, lead: 0.3, max: 0.6, speed: 5, hold: 0.08, back: 0.42, drag: 0.5, side: 0.56, up: 0.42, clr: 0.36, far: 1.35 };   // drag：碰到球那 hold 秒身體頓一下（只剩一半速度），球先往上離開，不會擦過臉
// 27-01-02 球路會擦到身體（上半身、髖各看一次）→ 往旁邊讓幾公尺：W＝那一刻髖在哪、P＝那一刻球在哪、(ux, uz)＝球相對人的速度。讓哪一邊第一格就決定（M.sg），不會左右換來換去
function diveDodge(M, W, P, ux, uz, ds, out) {
  const U = Math.hypot(ux, uz); out.set(0, 0, 0); if (U < 0.5) return 0;
  const nx = uz / U, nz = -ux / U, q = [0, 0], R = (DIVE_MEET.clr + 0.04) * ds; let d = 0;
  for (const i of [0, 1]) { const C = M.q.copy(M.hd).add(M.rel).multiplyScalar(i ? 0 : 0.5).add(W), px = P.x - C.x, pz = P.z - C.z; q[i] = P.y - C.y > 0.45 * ds || (px * ux + pz * uz) / U > 0.12 ? null : px * nx + pz * nz; }
  if (!M.sg) { const k = q[0] == null ? q[1] : q[1] == null || Math.abs(q[0]) < Math.abs(q[1]) ? q[0] : q[1]; if (k == null) return 0; M.sg = k < 0 ? -1 : 1; }
  for (const k of q) if (k != null) d = Math.max(d, R - M.sg * k); d = Math.min(0.45 * ds, d); out.set(-nx * M.sg * d, 0, -nz * M.sg * d); return d;
}
function diveMeet(av, R, dt, want, dir, ds, adv) {
  const M = R.dvM || (R.dvM = { s: new THREE.Vector3(), c: new THREE.Vector3(), rel: new THREE.Vector3(), hd: new THREE.Vector3(), b: new THREE.Vector3(), bv: new THREE.Vector3(), sv: new THREE.Vector3(), q: new THREE.Vector3(), w: new THREE.Vector3(), bt: null, far: null, sg: 0, has: false }), tau = av._dbT, K = DIVE_MEET, goal = new THREE.Vector3(), v = av._dvv || [0, 0];
  let sl = false;
  if (tau > 0) M.bt = null; else if (tau == null) { M.far = null; if (M.bt == null) M.sg = 0; }
  else if (tau != null && M.has && av._dbN && M.bt == null) { const P = av._dbN, S = M.q.copy(want).add(M.rel).add(M.s); M.bt = M.far || (P.x - S.x) * dir.x + (P.z - S.z) * dir.z < 0 ? 0 : 9; M.b.copy(P); M.bv.set(0, 0, 0); M.c.copy(M.s); M.t1 = 0; }
  const done = M.bt >= 0.35 && M.bt < 9;   // 讓開過（0.35 秒走完）：一律慢慢回來；碰球紀錄會留 0.45～0.9 秒，以前掉進下面那條、回程已經走了七成，人一次滑回 60～80 公分
  if (M.bt != null && M.bt < 0.35 && !(tau > 0)) {   // 27-01-02 往身後撲：球碰到的時候在肩膀後面，以前還是往後退到球旁邊 → 正好退進球裡、頭被球穿過去，再一格 13 公分彈回來。改成往球路最近的那一邊讓開，球不見了就照最後的方向推算
    const P = av._dbN; M.bt += dt; if (P) { if (dt > 0 && M.bt > dt * 1.5) M.bv.copy(P).sub(M.b).divideScalar(dt); M.b.copy(P); } else { M.bv.y -= 9.8 * dt; M.b.addScaledVector(M.bv, dt); }
    if (M.bt > dt * 1.5) diveDodge(M, M.w.copy(want).add(M.s), M.b, M.bv.x - v[0], M.bv.z - v[1], ds, goal); goal.multiplyScalar(20); if (goal.length() > 6) goal.setLength(6); sl = true;
    M.c.copy(M.s); M.dg = null;
  } else if (tau > 0 && M.has && av._db) {
    const S = want.clone().add(M.rel), P = av._db, r = K.r * ds, dy = S.y - P.y, h = Math.sqrt(Math.max(0.04, r * r - dy * dy));
    goal.set(P.x - dir.x * h - S.x - v[0] * tau - dir.x * adv, 0, P.z - dir.z * h - S.z - v[1] * tau - dir.z * adv); const mxL = (av._dvm || K.max) * ds, gl = goal.length(); if (gl > mxL) goal.setLength(mxL);
    // 27-01-02 差太遠、一定碰不到（往身後撲撲空）：以前還是把身體拉向球，拉到一半剛好擋在球路上，球穿過頭 → 反過來，提早往旁邊讓開
    if (tau > 0.05 || M.far == null) { const f = gl > (M.far ? 1.1 : K.far) * ds; if (f !== M.far) M.sg = 0; M.far = f; }
    if (M.far && av._dbv) { diveDodge(M, M.w.set(want.x + v[0] * tau + dir.x * adv, want.y, want.z + v[1] * tau + dir.z * adv), P, av._dbv.x - v[0], av._dbv.z - v[1], ds, goal); goal.multiplyScalar(smooth(Math.max(0, 1 - tau / K.lead))).sub(M.s).multiplyScalar(12); if (goal.length() > 3.5) goal.setLength(3.5); M.c.copy(M.s); sl = true; }
    else {
    const u = Math.max(0, 1 - tau / K.lead); goal.multiplyScalar(smooth(u)); M.c.copy(goal); }
  } else if (!done && tau != null && tau <= 0 && M.has && av._dbN && av._dbN.y < want.y + M.rel.y + K.up * ds && -tau < 0.3) {   // 12-30 剛碰到、球還沒飛過頭：人先停在球旁邊，讓球直直往上離開（以前繼續往球那邊倒，球從臉和肩膀穿過去）
    const S = want.clone().add(M.rel), P = av._dbN, gap = (P.x - S.x) * dir.x + (P.z - S.z) * dir.z, k = Math.min(0, gap - K.side * ds); goal.set(dir.x * k, 0, dir.z * k);
    const m = M.s.x * dir.x + M.s.z * dir.z; if (goal.x * dir.x + goal.z * dir.z > m) goal.copy(M.s); else goal.add(M.s).addScaledVector(dir, -m); const mxL = 1.1 * ds; if (goal.length() > mxL) goal.setLength(mxL);
    M.c.copy(goal); M.t1 = -tau; M.dg = null;
  } else if (!done && tau != null && tau <= 0) { if (M.t1) M.dg = new THREE.Vector3(); M.dg ||= new THREE.Vector3(-v[0], 0, -v[1]).multiplyScalar(K.drag); goal.copy(M.c).addScaledVector(M.dg, Math.min(-tau, K.hold)).multiplyScalar(1 - smooth(Math.max(0, Math.min(1, (-tau - Math.max(K.hold, M.t1 || 0)) / K.back)))); }
  else { goal.copy(M.s).multiplyScalar(-5); sl = true; }
  if (sl) { const a = goal.sub(M.sv), A = a.length(); if (A > 90 * dt) a.setLength(90 * dt); M.sv.add(a); M.s.addScaledVector(M.sv, dt); want.add(M.s); return M; }   // 讓開、回來都慢慢加速，不會一格彈開
  const d = goal.sub(M.s), L = d.length(), mx = K.speed * (av._dbN && tau <= 0 ? 1.8 : av._dvm > K.max ? 1.3 : 1) * dt; if (L > mx) d.setLength(mx);
  if (dt > 0) M.sv.copy(d).divideScalar(dt); M.s.add(d); want.add(M.s); return M;
}
// 12-29 撲救按下去下一格就開始動（以前晚 0.06 秒），站著突然撲時手會一格跳 60 公分 → 前 0.16 秒手臂每節每秒最多轉 22 弧度，還是很快但看得到過程
const ARM_LIM = ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r'];
function armLimit(av, R, dt, on) {
  const B = R.B, L = R.dvArm || (R.dvArm = ARM_LIM.map(n => B[n] ? B[n].quaternion.clone() : null)); let hit = false;
  ARM_LIM.forEach((n, i) => { const b = B[n]; if (!b || !L[i]) return; if (on) { const a = L[i].angleTo(b.quaternion), m = 22 * Math.min(dt, 0.05); if (a > m) { b.quaternion.copy(L[i].slerp(b.quaternion, m / a)); hit = true; } } L[i].copy(b.quaternion); });
  if (hit) R.root.updateMatrixWorld(true);
}
// 12-29 樣板標準用到撲救落地（樣板開關）：胸口貼到地板只有 0.1 秒就往上撐、最後 0.1 秒脖子一口氣升高 66 公分像彈起來
//   → 貼地多沉 0.07 秒再撐、站起來那段放慢到約 0.2 秒。前面撲出去、碰球（0.58 秒前）和能再動的時間（1.2 秒）都不變
const LAND_W = [[0, 0], [0.58, 0.58], [0.72, 0.65], [0.92, 0.93], [1.2, 1.12], [9, 1.12]];
export const landWarp = (t) => { if (!globalThis.VBSettings?.sample || !(t > 0.58)) return t; let i = 1; while (i < LAND_W.length - 1 && t >= LAND_W[i][0]) i++; const [a, x] = LAND_W[i - 1], [b, y] = LAND_W[i]; return x + (y - x) * (t - a) / (b - a); };
export function actStep(av, R, dt, low, bump) {
  R.fsT = av._fOn ? ((av._fr || 0) < (R.frL || 0) - 0.3 ? 0 : R.fsT || 0) + dt : 0; R.frL = av._fOn ? av._fr || 0 : 0;   // 時間倒回去＝同一個人馬上又撲一次（別人的畫面中間不一定有空一格）
  const f0 = Math.min(1, av._fa || 0, av._fOn && !av._fpv ? 1 - Math.exp(-14 * R.fsT) : 1), fa = av._fOn ? 1 - (1 - f0) ** 2.5 : Math.min(1, f0 * (R.faK || 1)), T = R.T, B = R.B, root = R.root, g = av.g;   /* 撲出去時淡入快一點（弓箭步才看得到），結束時照原本速度淡出 */
  if (av._fOn) R.faK = f0 > 0.01 ? fa / f0 : 1;   // 27-01-02 撲到一半被打斷：從現在的比例慢慢淡出，以前一格少三成，人彈高 12 公分
  if (!ACT || !DATA || !T.C.ball_l || fa < 0.01 || av._ff === 'slip' || av._ff === 'lie' || !ACT.seq) { if (!av._fpv) armLimit(av, R, dt, false); (R.hyL || (R.hyL = new THREE.Vector3())).set(0, B.pelvis.matrixWorld.elements[13], 0); R.hyR = 0; return 0; }
  const ds = R.ds || 1, acc = R.actAcc || (R.actAcc = new Float32Array(ACT.bones.length * 4));
  let yaw = 0, gw = 0, dd = 0, rw = 0, rl = 0, aim = null, sg = 1, lo = 0, ln = 0, hf = 0, cl = 0, bf = 1, pt = 0, hy = 0, hw = 0, pf = 0, sd = 0, yw = 0, tl = 0, kb = null, cb = null, Sf = null, tf = 0, dsc = 1; const tf0 = av._ft || 0;
  {
    const d = av._fd || 0, sn = Math.sin(d), side = av._ff === true ? false : av._ff === false ? true : Math.abs(sn) > 0.6 || Math.cos(d) < -0.3;
    const S = side ? ACT.seq[sn >= 0 ? 'sideL' : 'sideR'] : ACT.seq.fwd, t = side || av._fpv ? av._ft || 0 : landWarp(av._ft || 0), tr = av._fw ? av._fr || 0 : t; R.actFwd = !side;   /* t＝動作播到哪、tr＝真的撲出去幾秒（07-net.js diveT 把起手播快） */
    if (!S) return 0;
    yaw = side ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(d - (sn >= 0 ? 1 : -1) * Math.PI / 2), Math.cos(d - (sn >= 0 ? 1 : -1) * Math.PI / 2)))) : d;
    if (S.yw) { yw = keyAt(S.yw, t); yaw += yw; }   /* yw＝整個人額外轉向（弧度）：魚躍起身的動捕身體會往一邊轉約 50 度 → 轉回來正對撲的方向，頭才不用往旁邊撇 */
    // 撲的速度（遊戲位置每秒移動多少，撲出去前 0.2 秒裡最快的）：魚躍的 d（髖落後、飛出去追上）照速度比例放大縮小，慢的撲救弓箭步不會往後退
    { if (t < (R.actLt ?? 9) - 0.2) { R.actSpd = 0; R.actUp = null; R.actGp = null; R.actPx = null; } R.actLt = t; const pv = R.actGp;
      if (pv && tr < 0.2 && dt > 0) { const sp = Math.hypot(g.position.x - pv.x, g.position.z - pv.z) / dt; if (sp < 12) R.actSpd = Math.max(R.actSpd || 0, sp); }
      (R.actGp || (R.actGp = new THREE.Vector3())).copy(g.position); }
    gw = actFill(S, t, acc, HP); dsc = side ? 1 : Math.max(0.6, Math.min(1.4, (R.actSpd || 5) / 5)); dd = keyAt(S.d, t) * dsc; if (!side) { Sf = S; tf = t; } rw = keyAt(S.rw, t) * Math.min(1, fa * 3);   /* 撲救剛開始整體還在淡入，手型不跟著打折，不然手指半握像爪子 */ aim = S.aim; sg = side && sn < 0 ? -1 : 1; sd = side ? sg : 0;
    if (S.rl) { if (S.rle) { const K = S.rl, u = clamp01((t - K[0][0]) / ((K[1][0] - K[0][0]) || 1)); rl = K[0][1] + (K[1][1] - K[0][1]) * (0.6 * (1 - (1 - u) ** 2) + 0.4 * smooth(u)); } else rl = keyAt(S.rl, t); }   /* rle：12-10 翻滾一開始就帶著撲過去的速度轉（不從停住慢慢加速） */   /* 側接後滾一圈：整個姿勢繞前方的軸轉（弧度） */
    lo = keyAt(S.lo, t) * ds; ln = keyAt(S.ln, t); hf = keyAt(S.hf, t); cl = keyAt(S.cl, t); pt = keyAt(S.pt, t); bf = S.bf ? keyAt(S.bf, t) : 1; hy = keyAt(S.hy, t); hw = keyAt(S.hw, t); pf = keyAt(S.pf, t); tl = S.tl ? keyAt(S.tl, t) : 0;
    if (S.c1) cb = ['l', 'r'].map(x => keyAt(x === (R.actPx || 'r') ? S.c2 || S.c1 : S.c1, t));   /* 後腳／蹬地腳大腿各自往後抬 */
    if (S.kb) kb = ['l', 'r'].map(x => x === (R.actPx || 'r') ? (S.kb2 ? keyAt(S.kb2, t) : keyAt(S.kb, t - (S.kd || 0))) : keyAt(S.kb, t));   /* 先離地的後腳照 kb 勾、蹬地那隻（最後離地）照 kb2（兩隻輪流勾，不同步） */
  }
  const gp = g.getWorldPosition(V1).clone(), gq = g.getWorldQuaternion(Q4), gY = Q3.copy(gq).multiply(QY.setFromAxisAngle(YAX, yaw));
  const gR = rl ? gY.clone().multiply(QY.setFromAxisAngle(ZAX, rl)) : gY;   /* 滾翻：骨頭的方向多繞前方的軸轉 rl（位置、看的方向照 gY） */
  const bones = ACT.bones, cur = R.actCur || (R.actCur = bones.map(() => new THREE.Quaternion())), nw = R.actNw || (R.actNw = bones.map(() => new THREE.Quaternion()));
  const par = R.mocPar || (R.mocPar = bones.map(n => bones.indexOf(B[n].parent && B[n].parent.name)));
  const pw = B[bones[0]].parent.getWorldQuaternion(new THREE.Quaternion());
  for (let b = 0; b < bones.length; b++) cur[b].copy(par[b] < 0 ? pw : cur[par[b]]).multiply(B[bones[b]].quaternion);
  for (let b = 0; b < bones.length; b++) {
    const n = bones[b], k = b * 4, W = nw[b];
    Q1.set(acc[k], acc[k + 1], acc[k + 2], acc[k + 3]).normalize();
    Q2.copy(gR).multiply(Q1).multiply(T.C[n]);
    if (fa >= 0.999) W.copy(Q2); else if (!armBlend(B, n, cur[b], Q2, fa, W)) W.copy(cur[b]).slerp(Q2, fa);
    B[n].quaternion.copy(par[b] < 0 ? pw : nw[par[b]]).invert().multiply(W);
  }
  const gY2 = gY.clone(), lat = new THREE.Vector3(1, 0, 0).applyQuaternion(gY2); R.actLat = lat;
  if (Math.abs(pt) > 0.005) rotW(B[bones[0]], lat, pt * fa);   // 整個人往前傾（正＝頭朝下）：魚躍落地胸口先貼地，再慢慢放平讓腹部、髖、大腿、膝蓋、腳依序著地
  // 位置：髖放在撲的方向上 dd 的地方、高度照動作（我們的人比較高 → 照站直的髖高換算）
  root.updateMatrixWorld(true);
  const hip = B.thigh_l.getWorldPosition(new THREE.Vector3()).add(B.thigh_r.getWorldPosition(V2)).multiplyScalar(0.5), hip0 = hip.clone();
  // 魚躍接球（12-09 使用者：這種情況球一定是往前接、不會往上接；接多前面看接觸點和接觸的時機決定）：
  //   用遊戲判定碰球的同一套規則（11-volley-control.js：撲出去 0.12 秒後、球最靠近「遊戲位置前方 0.55 m、高 0.35 m」那一刻碰到）往後推算，
  //   找出什麼時候、在哪裡碰到球 → 那一刻髖放在碰球點往後「上身＋前臂平台」的地方（兩手往前伸剛好碰到球），跟動作本來會到的地方差多少就補上（往前後、高低）；
  //   碰到之後補的量留一下，落地滑行時慢慢放掉；沒有球、搆不到就照原本飛最遠
  if (Sf) {
    const C = R.actCr || (R.actCr = { c: 0, h: 0, lk: -1, lt: 9, cl: 0, hl: 0 });
    if (tf < C.lt - 0.2) { C.c = 0; C.h = 0; C.lk = -1; } C.lt = tf;
    const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(gY2).setY(0).normalize(), spd = R.actSpd || 5, W = av._fw || ((x) => x), rt = av._fw ? av._fr || 0 : tf;   /* 遊戲位置照真的時間 rt 走，姿勢照 W(rt) */
    const run = (u0, u1, c) => { let s = 0; for (let u = u0; u < u1 - 1e-6; u += 0.01) s += Math.min(0.01, u1 - u) * (u < 0.27 ? 1 : u < 0.45 ? 1 - (c ? 0.85 : 0.4) * (u - 0.27) / 0.18 : 0); return s * spd; };   /* 遊戲位置在 u0～u1 秒往前走多少（撲救全速到 0.27 秒、之後減速到 6 成，05-walk.js 12-09）；c＝碰球判定用的位置（照以前減速到 1.5 成，多跑的 ex 不算） */
    const exN = rt > 0.27 ? run(0.27, Math.min(rt, 0.45)) - run(0.27, Math.min(rt, 0.45), 1) : 0;   /* 現在遊戲位置比碰球判定用的位置多跑多少（＝05-walk.js dv.ex） */
    const tgt = (tau, bx, by, bz) => {   /* 碰球那一刻（tau 秒後、球在 b）要補多少：[往前後 m, 髖高（站直髖高的倍數）] */
      const ahead = (bx - gp.x) * fw.x + (bz - gp.z) * fw.z - run(rt, rt + tau);   /* 碰球那刻球在遊戲位置前面多遠（身體跟著真的遊戲位置） */
      return [Math.max(-0.6 * ds, Math.min(0.25 * ds, ahead - 0.82 * ds - keyAt(Sf.d, W(rt + tau)) * dsc * ds)),
        Math.max(-0.35, Math.min(0.08, (by - gp.y + 0.3 * ds) / (T.hip0 * ds || 1) - keyAt(Sf.hy, W(rt + tau))))];
    };
    let cT = 0, hT = 0;
    if (av._db && av._dbL && (av._dbw || 0) > 0.01) { if (C.lk < 0) { C.lk = tf; [C.cl, C.hl] = tgt(0, av._db.x, av._db.y, av._db.z); } }
    if (C.lk >= 0) { const f = Math.max(0, Math.min(1, (tf - C.lk - 0.03) / 0.25)), e = 1 - f * f * (3 - 2 * f); cT = C.cl * e; hT = C.hl * e; }   /* 碰到之後接著往前飛、落地滑行時放完 */
    else if (av._dbT > 0 && av._dbw > 0.01) [cT, hT] = tgt(av._dbT, av._db.x, av._db.y, av._db.z);   /* 回放：幾秒後、在哪裡碰到都知道，不用猜 */
    else if (av._dbB && av._dbv && (av._dbw || 0) > 0.3) {
      const B0 = av._dbB, v = av._dbv; let best = null, prev = Infinity;
      for (let u = 0; u <= 0.45 - rt + 1e-6; u += 0.01) {   /* 撲救結束（0.45 秒）就碰不到了 */
        const y = B0.y + v.y * u - 4.9 * u * u; if (y < 0.06) break;
        const g0 = run(rt, rt + u, 1) - exN, hx = gp.x + fw.x * (g0 + 0.55), hz = gp.z + fw.z * (g0 + 0.55), bx = B0.x + v.x * u, bz = B0.z + v.z * u, dh = Math.hypot(bx - hx, bz - hz);
        const cost = dh <= 0.68 && y <= 1.0 && rt + u >= 0.12 ? dh + Math.abs(y - 0.35) * 0.6 : Infinity;
        if (cost < Infinity && cost >= prev - 1e-4) break;   /* 越來越遠＝上一格就是碰到的那刻 */
        if (cost < Infinity) best = [u, bx, y, bz]; prev = cost;
      }
      if (best) [cT, hT] = tgt(...best);
    }
    //   每秒最多改 1.5 m（預測忽然出現、消失時身體不會被拉著往後退再往前衝）
    if (av._dbT != null && !av._fpv) cT = 0;   /* 前後改由 diveMeet 補 */
    const k = 1 - Math.exp(-dt * (C.lk >= 0 ? 20 : 10)), mx = (C.lk >= 0 ? 3 : 1.5) * Math.max(dt, 0.001); C.c += Math.max(-mx, Math.min(mx, (cT - C.c) * k)); C.h += Math.max(-mx, Math.min(mx, (hT - C.h) * k));
    const wc = Math.max(0, Math.min(1, (tf - 0.12) / 0.12)), wh = Math.max(0, Math.min(1, (tf - 0.21) / 0.07)) * (1 - Math.max(0, Math.min(1, (tf - 0.42) / 0.06)));
    dd += C.c * wc / ds; hy += C.h * wh;
  }
  const off = V2.set(0, 0, dd * ds).applyQuaternion(gY2);
  let wy = gp.y + 0.022 + HP[1] / (DATA.rest.Hips || 1.04) * T.hip0 * ds;
  if (hw > 0.001) wy += (gp.y + 0.022 + hy * T.hip0 * ds - wy) * Math.min(1, hw);   // hy＝直接指定髖高（站直髖高的幾倍）：魚躍從弓箭步飛出去髖只往下、不再抬高
  const want = new THREE.Vector3(gp.x + off.x, wy, gp.z + off.z);
  // 落地滑行（12-09 使用者：落地之後還是要滑一下）：魚躍胸口著地（0.46 秒）後髖往前的速度不會一下停住，像在地板上滑一段才停
  //   （12-09「持續滑行直到腳落地才停住」：空中只慢慢變慢、著地後摩擦小一路滑，腳尖碰到地板才停，最多補 0.8 m），起身時（0.74 秒起）再慢慢回到遊戲位置；只在需要時往前補（M.E），本來就夠快不動
  if (Sf) {
    const M = R.actMo || (R.actMo = { E: 0, p: null, v: 0, st: 0, lt: 9, E0: 0, v0: null });
    if (tf < M.lt - 0.2) { M.E = 0; M.p = null; M.v = 0; M.st = 0; M.E0 = 0; M.v0 = null; R.actFy = null; } M.lt = tf;
    const fw0 = new THREE.Vector3(0, 0, 1).applyQuaternion(gY2).applyAxisAngle(YAX, -yw).setY(0).normalize(), W0 = M.w || (M.w = want.clone()), hk = M.hk = M.p == null ? 0 : M.hk + (want.x - W0.x) * fw0.x + (want.z - W0.z) * fw0.z; W0.copy(want);   /* 27-01-02 以前拿「離場地中心多遠」來比，起身時人一轉方向就算成衝了很快，一格滑 28 公分 */
    if (M.p != null && dt > 0) {
      let v = (hk + M.E - M.p) / dt;
      if (tf >= 0.26 && tf < 0.74) {   /* 蹬出去以後：空中只會慢慢變慢（每秒最多慢 2 m/s）；胸口著地後在地板上滑（摩擦小、慢慢變慢），腳放下來碰到地板才很快停住、停著等起身 */
        const land = tf >= 0.46;
        if (land && !M.st && (tf >= 0.68 || (tf >= 0.56 && R.actFy != null && R.actFy < 0.1 * ds))) M.st = tf;   /* 腳尖貼到地板（約 0.64 秒）＝停 */
        if (land && M.v0 == null) M.v0 = M.v;
        const vmin = !land ? M.v - 2 * dt : M.st ? M.v * Math.exp(-30 * dt) : M.v0 * (1 - Math.min(1, (tf - 0.46) / 0.18) ** 1.5);   /* 滑行：著地速度慢慢變慢（前段還滑得快）、剛好在腳放下來（0.64）時停 */
        if (v < vmin) { M.E = Math.min(0.8 * ds, M.E + (vmin - v) * dt); v = (hk + M.E - M.p) / dt; }
        else if (land && v > vmin && M.E > 0) { M.E = Math.max(0, M.E - (v - vmin) * dt); v = (hk + M.E - M.p) / dt; }   /* 遊戲位置自己也在滑（05-walk.js 12-09）：比要的快就少補一點，髖照原本的滑行速度、停住時不被推著走 */
        M.E0 = M.E;
      } else if (tf >= 0.74) { const f = Math.max(0, Math.min(1, (tf - 0.74) / 0.42)); M.E = M.E0 * (1 - f * f * (3 - 2 * f)); }
      M.v = v;
    }
    M.p = hk + M.E; want.addScaledVector(fw0, M.E);
  }
  let DM = null; { if (tf0 < (R.dvLt ?? 9) - 0.2) R.dvM = null; R.dvLt = tf0; if (!av._fpv && aim) { const dr = (sd ? new THREE.Vector3(aim[1] * sg, 0, aim[0]) : new THREE.Vector3(0, 0, 1)).applyQuaternion(gY2).setY(0).normalize(), tu = av._dbT > 0 ? av._dbT : 0; DM = diveMeet(av, R, dt, want, dr, ds, Sf ? (keyAt(Sf.d, av._fw ? av._fw((av._fr || 0) + tu) : tf + tu) - keyAt(Sf.d, tf)) * dsc * ds : 0); } }
  root.position.add(g.worldToLocal(want.clone()).sub(g.worldToLocal(hip.clone()))); root.updateMatrixWorld(true);
  // 弓箭步（12-09 使用者：撲之前重心壓低、一腳跨出去、胸口貼近大腿）：跨步落地後整個人往下壓 lo 公尺，兩隻腳用 IK 留在原本踩的地方（前膝彎深、後腳往後伸）
  if (lo > 0.005) {
    const tg = ['l', 'r'].map(x => B['foot_' + x].getWorldPosition(new THREE.Vector3()));
    root.position.y -= lo * fa / (g.scale.y || 1); root.updateMatrixWorld(true); ['l', 'r'].forEach((x, i) => legIK(B['thigh_' + x], B['calf_' + x], B['foot_' + x], tg[i], lat));
  }
  // 身體彎的形狀：ln＝上身往前彎（正＝胸口往下：弓箭步胸口貼大腿、飛出去身體往上拱；負＝往後仰）、cl＝兩腿往後抬（正＝落地時腳翹起來、身體往下凹；負＝飛的時候腳放低）
  if (Math.abs(ln) > 0.005) for (const [n, k] of [['spine_01', 0.3], ['spine_02', 0.35], ['spine_03', 0.35]]) rotW(B[n], lat, ln * k * fa);
  if (Math.abs(cl) > 0.005) for (const x of ['l', 'r']) rotW(B['thigh_' + x], lat, cl * fa);
  if (cb) ['l', 'r'].forEach((x, i) => { if (Math.abs(cb[i]) > 0.005) rotW(B['thigh_' + x], lat, cb[i] * fa); });   // c1／c2：後腳伸直抬高、蹬地腳彎著垂下（12-09 參考影片）
  // 勾腳 kb（12-09 使用者：魚躍飛出去兩隻腳不會同步，一隻先勾起來、另一隻再勾）：小腿往後彎（膝蓋彎、腳跟往屁股）
  if (kb) ['l', 'r'].forEach((x, i) => { if (Math.abs(kb[i]) > 0.005) rotW(B['calf_' + x], lat, kb[i] * fa); });
  // 蹬地（pf）：弓箭步往前飛出去時，前腳（往撲的方向最前面那隻）釘在原地，身體往前、腿伸直了腳才離地（不會一換姿勢就單腳站直把人撐高）
  if (pf > 0.01) {
    if (!R.actPl) { const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(gY2), ps = ['l', 'r'].map(x => B['foot_' + x].getWorldPosition(new THREE.Vector3())), i = ps[0].dot(fw) >= ps[1].dot(fw) ? 0 : 1; R.actPl = { x: i ? 'r' : 'l', p: ps[i] }; R.actPx = R.actPl.x; }
    const x = R.actPl.x; legIK(B['thigh_' + x], B['calf_' + x], B['foot_' + x], B['foot_' + x].getWorldPosition(new THREE.Vector3()).lerp(R.actPl.p, Math.min(1, pf)), lat);
  } else R.actPl = null;
  // 側弓箭步（12-09 使用者：往右側接時左腳往左邊伸直、右腳蹲下去）：後腳（往右撲＝左腳）照現在的方向往外伸直、腳踩地（動捕的後腳膝蓋往下彎快跪地）
  if (tl > 0.01) {
    const x = sg < 0 ? 'l' : 'r', th = B['thigh_' + x], ca = B['calf_' + x], ft = B['foot_' + x];
    const H = th.getWorldPosition(new THREE.Vector3()), K = ca.getWorldPosition(new THREE.Vector3()), A = ft.getWorldPosition(new THREE.Vector3());
    const L = (K.distanceTo(H) + A.distanceTo(K)) * 0.985, fy0 = gp.y + 0.022, hz = A.clone().sub(H); hz.y = 0;
    let ay = fy0 + (T.footR['foot_' + x] || 0) * ds;
    //   伸直後腳尖可能插進地板（會被貼地把整個人頂高、蹲不下去）→ 量插進去多少、腳踝抬高再算一次
    for (let it = 0; it < 2 && hz.lengthSq() > 1e-4; it++) {
      const dy = H.y - ay; if (dy <= 0 || dy >= L) break;
      hz.setLength(Math.sqrt(L * L - dy * dy)); legIK(th, ca, ft, A.clone().lerp(new THREE.Vector3(H.x + hz.x, ay, H.z + hz.z), Math.min(1, tl)), lat); root.updateMatrixWorld(true);
      const fp = ft.getWorldPosition(new THREE.Vector3()).y - (T.footR['foot_' + x] || 0) * ds, bp = B['ball_' + x].getWorldPosition(new THREE.Vector3()).y - (T.footR['ball_' + x] || 0) * ds, pen = fy0 - Math.min(fp, bp);
      if (pen < 0.005) break; ay += pen;
    }
    //   前腳（往右撲＝右腳）蹲下去要踩在地上（弓箭步壓低時前腳停在動捕還在半空的位置，後腳伸直貼地後前腳會懸空幾公分）
    const y = x === 'l' ? 'r' : 'l', gap = Math.min(B['foot_' + y].getWorldPosition(new THREE.Vector3()).y - (T.footR['foot_' + y] || 0) * ds, B['ball_' + y].getWorldPosition(new THREE.Vector3()).y - (T.footR['ball_' + y] || 0) * ds) - fy0;
    if (gap > 0.005) { legIK(B['thigh_' + y], B['calf_' + y], B['foot_' + y], B['foot_' + y].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -gap * Math.min(1, tl), 0)), lat); root.updateMatrixWorld(true); }
  }
  // 髖直接指定高度（hw）時腿還是動捕站直的樣子 → 腳會插進地板、被貼地整個頂高（12-09 魚躍蹬出去那一格髖跳高 20 cm）→ 改成膝蓋彎、腳剛好在地上
  if (hw > 0.01) {
    const fy0 = gp.y + 0.022;
    for (const x of ['l', 'r']) {
      const fp = B['foot_' + x].getWorldPosition(new THREE.Vector3()), bp = B['ball_' + x].getWorldPosition(new THREE.Vector3());
      const pen = Math.max(fy0 - (fp.y - (T.footR['foot_' + x] || 0) * ds), fy0 - (bp.y - (T.footR['ball_' + x] || 0) * ds));
      if (pen > 0.002) legIK(B['thigh_' + x], B['calf_' + x], B['foot_' + x], fp.add(new THREE.Vector3(0, pen * Math.min(1, hw), 0)), lat);
    }
    root.updateMatrixWorld(true);
  }
  // 頭先轉向前面再算貼地（動捕的頭趴下時朝地板，等一下才會轉成看前面 → 先轉好，不然會被當成頭插進地板把整個人抬高，空中頓一下）
  const headF = () => {
    const F = new THREE.Vector3(0, -0.3, 0.95).applyQuaternion(gY2).applyAxisAngle(YAX, -yw).normalize();   /* 看撲的方向（不跟著 yw 轉） */
    if (av._db && (av._dbw || 0) > 0.01) { const hb = av._db.clone().sub(B.head.getWorldPosition(new THREE.Vector3())); if (hb.lengthSq() > 1e-4 && hb.normalize().dot(F) > 0.3) F.lerp(hb, Math.min(1, av._dbw)).normalize(); }
    return F;
  };
  if (hf > 0.01) { root.updateMatrixWorld(true); headLook(R, headF(), hf * fa); root.updateMatrixWorld(true); }
  // 貼地：照貼地權重把最低點放到地上（不穿地）
  const lw = rw > 0.01 ? Math.min(1, rw) : 0, lowW = () => (lw > 0.99 ? low(true) : lw < 0.01 ? low(false) : low(false) * (1 - lw) + low(true) * lw), need = gp.y + 0.022 - lowW();   /* 兩手要換成墊球平台時，動捕手伸到地上的位置不算（不然弓箭步壓不低）；照比重慢慢混，不會突然跳 */
  // 只防穿地的那部分（1 − gw）每格最多多頂 2.5 cm：蹬地時腳尖還踩著、身體往前上方移，不會一格就把人頂高 10 公分（12-09 魚躍蹬出去頓一下）
  let up = (1 - gw) * Math.max(0, need); if (R.actUp != null && up > R.actUp + 0.025) up = R.actUp + 0.025; R.actUp = up;
  root.position.y += (gw * need + up) / (g.scale.y || 1); root.updateMatrixWorld(true);
  // 27-01-02 側撲開始翻滾：壓在下面的手不再把人頂高之後，髖會一格掉 10 公分再彈回來 → 這 0.2 秒往下最快每秒 1.5 公尺
  if (sd && tf0 > 0.41 && tf0 < 0.62) { const y = (B.thigh_l.getWorldPosition(V2).y + B.thigh_r.getWorldPosition(V2).y) / 2 - gp.y, f = (R.actHy ?? y) - 1.5 * dt; if (y < f) { root.position.y += (f - y) / (g.scale.y || 1); root.updateMatrixWorld(true); } R.actHy = Math.max(y, f); } else R.actHy = null;
  if (Sf) R.actFy = Math.min(...['l', 'r'].map(x => B['ball_' + x].getWorldPosition(new THREE.Vector3()).y - (T.footR['ball_' + x] || 0) * ds)) - gp.y - 0.022;   /* 魚躍：腳尖離地多高（下一格判斷腳落地了沒、滑行停住） */
  if (fa < 0.999) { const now = B.thigh_l.getWorldPosition(new THREE.Vector3()).add(B.thigh_r.getWorldPosition(V2)).multiplyScalar(0.5), mix = now.clone().sub(hip0).multiplyScalar(fa).add(hip0); root.position.add(g.worldToLocal(mix.clone()).sub(g.worldToLocal(now.clone()))); root.updateMatrixWorld(true);
    const n2 = gp.y + 0.022 - lowW(); /* 27-01-02 跟上面同一把尺：以前這裡連「等一下要換成墊球平台」的手也算，撲出去前 0.3 秒被插進地板的手整個抬高 14 公分，淡入一滿又一格掉回來 */ if (n2 > 0) { root.position.y += n2 / (g.scale.y || 1); root.updateMatrixWorld(true); } }   /* 12-10 使用者「魚躍站起來之後腳陷進地板」：淡出時身體在動捕和蹲姿之間、位置往原本的髖拉回 → 腳插進地板 6～11 cm；低於地板就墊回來 */
  // 27-01-02 蹲著接到一半改撲、撲完馬上再撲：第一格髖會跳 10～19 公分 → 從上一格的位置接著走，0.15 秒內補完（往下放時膝蓋彎，腳留在原地）。平常第一次撲只補高度，衝出去不會變慢
  if (!av._fpv) {
    const pe = B.pelvis.matrixWorld.elements, H = R.hyO || (R.hyO = new THREE.Vector3()), P = R.hyL || (R.hyL = new THREE.Vector3(0, 1e9, 0));
    if (av._fOn && R.fsT <= dt) { const re = R.hyR > 0.3; if (P.y > 99) H.set(0, 0, 0); else H.set(re ? P.x - pe[12] + gp.x : 0, Math.max(-0.25, Math.min(0.25, P.y - pe[13])), re ? P.z - pe[14] + gp.z : 0); if (Math.hypot(H.x, H.z) > 0.3) H.x = H.z = 0; }
    const k = av._fOn && R.fsT < 0.15 ? 1 - smooth(R.fsT / 0.15) : 0;
    if (k > 0.01 && H.lengthSq() > 1e-5) {
      const tg = H.y < -0.004 && ['l', 'r'].map(x => B['foot_' + x].getWorldPosition(new THREE.Vector3()).add(V2.set(H.x * k, 0, H.z * k)));
      root.position.add(g.worldToLocal(V2.copy(H).multiplyScalar(k).add(gp)).sub(g.worldToLocal(new THREE.Vector3().copy(gp)))); root.updateMatrixWorld(true);
      if (tg) { ['l', 'r'].forEach((x, i) => legIK(B['thigh_' + x], B['calf_' + x], B['foot_' + x], tg[i], lat)); root.updateMatrixWorld(true); }
    }
    P.set(pe[12] - gp.x, pe[13], pe[14] - gp.z); R.hyR = av._fa;
  }
  // 接球：撲出去到落地前套墊球手型（S.rw＝[[遊戲秒, 比重]...]；S.aim＝沒有球時平台的方向 [往前, 往撲的那側, 往上]，魚躍的「前」＝撲的方向）；人放好位置、貼地之後才對準球（手臂碰到地板 diveBump 自己往上抬，不會把人撐高）
  if (bump && rw > 0.01 && aim) bump(rw, new THREE.Vector3(aim[1] * sg, aim[2], aim[0]).normalize().applyQuaternion(gY2), gp.y + 0.022, DM && DM.bt < 1 ? bf * Math.max(0, 1 - DM.bt / 0.1) : bf, new THREE.Vector3(0, 0, 1).applyQuaternion(gY2), sd);   /* 最後一個＝沒有球時當作球從正前方飛來 */   /* bf＝跟著球的比重（魚躍落地後不再對準球，兩手往前貼地） */
  // 27-01-02 碰完球手會停在碰球那個方向 0.3 秒再放開（avatar-real.js bumpOnBall）：球在胸口下面、身後碰到的，人一趴下去，那隻手就從地板底下 40 公分掃回前面 → 會掃到地板的就趁身體還高，0.07 秒放開
  if (!av._fpv && R.bbK && R.bbHold > 0 && R.bbDir && B.upperarm_l) {
    const S = B.upperarm_l.getWorldPosition(new THREE.Vector3()), ax = B.upperarm_r.getWorldPosition(V2), D = B.hand_l.getWorldPosition(new THREE.Vector3()).add(B.hand_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5), c = S.clone().sub(ax).normalize(); S.add(ax).multiplyScalar(0.5); D.sub(S);
    const W = R.bbDir, phi = Math.atan2(new THREE.Vector3().crossVectors(D, W).dot(c), D.dot(W) - D.dot(c) * W.dot(c)); let lo = 9; for (const k of [1, 0.75, 0.5, 0.25]) lo = Math.min(lo, V2.copy(D).applyAxisAngle(c, phi * k * R.bbK).y);
    if (S.y + lo < gp.y + 0.1) R.bbK = Math.max(0.001, R.bbK - 15 * dt);
  }
  if (DM && B.upperarm_l) { DM.rel.copy(B.upperarm_l.getWorldPosition(V2)).add(B.upperarm_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5).sub(want); B.head.getWorldPosition(DM.hd).sub(want); DM.has = true; }
  // 頭（12-09 使用者：頭一直看前面、盯著球）：整個撲救都朝撲的方向看（稍微往下），球在前面就盯著球；不要像動捕一樣臉轉到側邊
  if (hf > 0.01) { headLook(R, headF(), hf * fa); root.updateMatrixWorld(true); }
  // 撐地的手（12-09 使用者「魚躍後段好像有一點穿地板，不確定是撐地還是爬起來」）：量到撐起來時（0.72～0.98 秒）指尖插進地板約 12 cm
  //   （動捕手腕往下折、指尖朝地，貼地只看手腕不看手指）→ 手腕離地 20 cm 內、指尖低於地板就以手腕為軸把手掌往上翻，指尖剛好碰地
  for (const x of ['l', 'r']) {
    const hb = B['hand_' + x], tp = B['middle_03_' + x]; if (!hb || !tp) continue;
    const W = hb.getWorldPosition(new THREE.Vector3()), fy = gp.y + 0.022 + 0.015 * ds; if (W.y > fy + 0.2 * ds) continue;
    for (let it = 0; it < 2; it++) {
      const v = tp.getWorldPosition(new THREE.Vector3()).sub(W), L = v.length(); if (L < 1e-4 || W.y + v.y >= fy - 0.003) break;
      const ax = new THREE.Vector3().crossVectors(v, YAX); if (ax.lengthSq() < 1e-8) break; ax.normalize();
      const phi = Math.asin(Math.max(-1, Math.min(1, v.y / L))), tgt = Math.asin(Math.max(-1, Math.min(1, (fy - W.y) / L)));
      if (tgt <= phi) break; rotW(hb, ax, (tgt - phi) * Math.min(1, fa * 1.5));
    }
  }
  if (!av._fpv && av._fOn) armLimit(av, R, dt, R.fsT < 0.16);   // 27-01-01 看「這個畫面上撲了多久」：別人的撲救會從 0.1～0.2 秒那裡開始播，照播到哪裡算的話手臂限速整段沒開，手一格甩出去
  return fa;
}
