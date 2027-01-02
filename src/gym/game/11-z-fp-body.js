// ---------------------------------------------------------------- 第一人稱看到自己真正的身體（12-17）
// 使用者 12-17「第一人稱的手現在感覺不是自己真正的手」「能把它變成每個玩家自己的手」：
//   以前第一人稱是另外一雙照姿勢表擺的手臂（06-interact.js hands、js/fp-arms.js），長度、粗細、動作都跟第三人稱的自己不一樣
//   → 第一人稱也畫自己的角色（TP.av，跟第三人稱、別人看到的同一個人、同一套動作），頭藏起來，整個人挪到「眼睛剛好在鏡頭上」
//   只改畫面：鏡頭、判定、連線都照舊。測試站左邊按鈕「手 新／舊」切換（存在這台裝置，網址 ?fpb=0／1 也可以）
//   12-18 正式站也開新的（使用者在總機「新的第一人稱可以上正式服我覺得」）：正式站不放切換鍵（使用者 12-16 起介面不要多東西），萬一要換回舊的用網址 ?fpb=0
var FPB_FOV = 0;   // 新的手：第一人稱視角加寬幾度（09-replay.js walkFov；用 var，別的檔一開始就讀也不會出錯）
const FPBODY = { lv: 0, act: false, fresh: true, o: new THREE.Vector3(), r: new THREE.Vector3(), e: new THREE.Vector3(), up: new THREE.Vector3(), c: new THREE.Vector3(), app: new THREE.Vector3(), h: new THREE.Vector3(), h2: new THREE.Vector3(), tilt: 0, t: 0, el: null };
(function fpbInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('fpb') ?? localStorage.getItem('vbFpBody'); if (/^[01]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  FPBODY.lv = v ?? 1; FPB_FOV = FPBODY.lv ? 5 : 0;
  if (!test) return; if (/[?&]debug\b/.test(location.search)) window.__fpb = FPBODY;
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button'; FPBODY.el = el;
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 148px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '手 ' + ['舊', '新'][FPBODY.lv]; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); FPBODY.lv = 1 - FPBODY.lv; FPB_FOV = FPBODY.lv ? 5 : 0; try { localStorage.setItem('vbFpBody', String(FPBODY.lv)); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); testDock(el);   /* 12-18 收進「測試」那一顆（02-render-setup.js testDock） */
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
// 12-17 使用者「第一人稱的攔網能不能遠一點：實際位置已經是站在網子前面了，但是視角廣角一點、不會那麼貼近網子」：
//   人站的位置、判定都不動，只在網前（離網 1.5 m 內，越近越寬）和跳起來攔網時把第一人稱視角放寬 10 度（09-replay.js walkFov；05-walk.js 每格慢慢轉過去）
//   不把鏡頭往後拉：往後會跑到自己頭後面，看到自己的背（12-17 扣球、撲救破圖就是這樣）
//   電腦有廣角收邊（02-render-setup.js lensUpdate）：中間固定看起來像 95 度，只放寬視角的話只有邊緣多、網子一樣近 → 收邊的基準也一起放寬（FP_NW.v，跟視角同樣速度慢慢變）
const FP_NET_WIDE = 10; var FP_NW = { v: 0, t: 0 };   // var：02-render-setup.js 每格讀
// 12-18 使用者「攔網的視角可以再離網子遠一點 然後看到兩隻手嗎」「接球的視角可以再稍微廣一點點然後高一點」「攻擊可能也要再廣一點點 不然舉出來的高球沒有在視野裡」
//   → 攔網鏡頭往後退 FPB_BLK_BACK（不再加寬：試過加寬 6～10 度，畫面邊緣反而多看到肩膀、袖套裡面）；接球放寬 FP_RCV_WIDE 度、鏡頭高 FPB_RCV_UP；助跑起跳到扣完放寬 FP_ATK_WIDE 度（只畫面，判定、別人看到的都不變）
// 12-24 使用者選「攔網時兩隻手要更清楚」：退 10 → 20 公分、手放在畫面上半 60% 以內（以前 80%，往前看只剩手指尖在上緣）。試過退 30 公分：會看到自己胸口
//   12-24 使用者看過測試站「手會一直抖」→ 修好，看過說「上正式站」
TCH_CFG.block.still = true;   // 攔網手不被球拉走、攔死震動變小（07-net.js、12-match-2v2.js）；12-24 使用者看過測試站說可以上正式站
const FPB_BLK_BACK = 0.2, FPB_BLK_TOP = 0.6, FP_RCV_WIDE = 9, FP_ATK_WIDE = 8, FPB_RCV_UP = 0.12;
function fpNetWide() {
  let want = 0;
  if (!walk.on || RP.on || walk.hold || walk.sit || (typeof tpActive === 'function' && tpActive())) want = 0;
  else if (walk.air && walk.air.block) want = FP_NET_WIDE;
  else { const ct = vbCourt(); want = ct ? FP_NET_WIDE * clamp((1.5 - Math.abs(ct.lx)) / 0.5, 0, 1) : 0;
    if (walk.recv) want = Math.max(want, FP_RCV_WIDE);
    if (walk.jumpPrep || walk.charge || walk.swing || walk.air) want = Math.max(want, FP_ATK_WIDE); }
  const now = typeof vmWireNow === 'function' ? vmWireNow() : performance.now(), dt = clamp((now - (FP_NW.t || now)) / 1000, 0, 0.1); FP_NW.t = now; FP_NW.v += (want - FP_NW.v) * (1 - Math.exp(-6 * dt));
  return want;
}
// 這一格第一人稱要不要畫自己的身體（tpBegin 呼叫）
// 12-17 使用者電腦錄影、截圖（扣球拉弓、攔網手舉高）：上臂從鏡頭旁邊、甚至穿過鏡頭往上伸 → 畫面一大片手臂、袖套，鏡頭在手臂裡面時只看到描邊殼的深色內面
//   → 第一人稱畫自己時，上臂、前臂的骨頭離眼睛（鏡頭）太近就把上臂從肩膀往外轉開一點（每格照當下的動作重算，不會累積）；
//     手臂整條還在、一樣從畫面邊緣伸出來，只是不穿過眼睛。只動這一格的畫面，判定、別人看到的動作都不變
const FPB_AC = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), ax: new THREE.Vector3(), k: new THREE.Vector3(), h: new THREE.Vector3() }, FPB_RAD = 0.08, FPB_NEAR = 0.08;   // 手臂連袖子最粗的半徑（公尺）
const FPB_FWD = [0, 0.17];   // 鏡頭至少在眼睛前面幾公尺（往前看、往下看到底；12-17 第三輪；往前看不移：攔網手在頭頂前面一點，鏡頭往前會跑到手前面、看不到手）
const FPB_CLEAR = [0.23, 0.18];   // 骨頭中心線離眼睛至少幾公尺（上臂、前臂；上臂約 6 cm 粗、前臂 4 cm → 表面離眼睛約 12～13 cm）
const FPB_BLK_EL = 0.4;   // 攔網手舉好後在眼睛上方幾弧度（實測）
function fpbArmClear(B, C, yaw = walk.yaw, dn = FPBODY.dn || 0, hs = '', hw = 0, tl = 0) {   // hs、hw：扣球碰球時哪隻手要留在球上、多少（0～1）；tl：這之後鏡頭還會再上下轉多少
  // 精華的第一人稱也用（09-replay.js hlPovAfter）
  // 12-26 扣球碰球那隻手（kp）只推「連粗細會進到畫面裡」的那一段；其他手、其他動作、精華重播 kp＝0 照舊。扣偏左的球，碰球時整條手臂在鏡頭後上方（看不到），以前還是推開快 30 度，手離球 25～50 公分
  const T = FPB_AC, K = camera.getWorldDirection(T.k), tn = Math.tan(camera.fov * 0.00873) * Math.hypot(1, camera.aspect), cs = 1 / Math.hypot(1, tn), sn = tn * cs;   // 畫面角落的張角
  if (tl) K.applyAxisAngle(T.h.set(1, 0, 0).applyQuaternion(camera.quaternion), tl);
  for (const sd of ['l', 'r']) {
    const up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd]; if (!up || !lo || !ha) continue;
    const kp = sd === hs ? clamp(hw, 0, 1) : 0, H0 = kp > 0.01 ? T.h.setFromMatrixPosition(ha.matrixWorld) : null; let push = false;
    for (let it = 0; it < 3; it++) {
      let worst = 0, hit = false;
      const ex = 0.09 * dn, segs = [[up, lo, FPB_CLEAR[0] + ex], [lo, ha, FPB_CLEAR[1] + ex]];   // 往下看時手臂再離遠一點（拉弓往下看手臂貼在臉旁邊）
      for (const [x, y, D] of segs) {
        const A = T.a.setFromMatrixPosition(x.matrixWorld), V = T.b.setFromMatrixPosition(y.matrixWorld).sub(A), L2 = V.lengthSq(); if (L2 < 1e-6) continue;
        const t = clamp(T.c.copy(C).sub(A).dot(V) / L2, 0, 1); if (D - T.q.copy(A).addScaledVector(V, t).distanceTo(C) <= worst) continue;
        // 照離畫面邊緣多遠給比例（不記上一格）：還沒進畫面前 FPB_NEAR 公尺開始推、進畫面前就推滿
        for (let n = 0; n <= 10; n++) { const e = T.c.copy(A).addScaledVector(V, n ? (n - 1) / 9 : t).sub(C), l = e.length(); if (D - l <= worst) continue; const f = e.dot(K), g = Math.sqrt(Math.max(0, l * l - f * f)) * cs - f * sn, w = (D - l) * (1 - kp + kp * clamp((FPB_RAD + FPB_NEAR - g) / FPB_NEAR, 0, 1)); if (w > worst) { worst = w; T.p.copy(e).add(C); hit = true; } }
      }
      if (!hit) break;
      const S = T.a.setFromMatrixPosition(up.matrixWorld), r = T.r.copy(T.p).sub(S), rl = r.length(); if (rl < 0.08) break;   // 最近的點就在肩膀上：轉了也沒用
      // 往這隻手自己那一側轉開（左手往左、右手往右，照肩膀在鏡頭哪一邊判斷）：直接往「離開鏡頭」的方向轉，手常被壓到胸口高度（攔網手放下來了）
      const rx = Math.cos(yaw), rz = -Math.sin(yaw), sg = (S.x - C.x) * rx + (S.z - C.z) * rz >= 0 ? 1 : -1;
      const away = T.w.set(rx * sg, 0, rz * sg); away.addScaledVector(r, -away.dot(r) / (rl * rl));
      if (away.lengthSq() < 0.04) { away.copy(T.p).sub(C); away.addScaledVector(r, -away.dot(r) / (rl * rl)); }   // 手臂本來就朝旁邊伸：改往離開鏡頭的方向
      if (away.lengthSq() < 1e-8) break;
      const ax = T.ax.crossVectors(r, away).normalize(), q = up.getWorldQuaternion(FPB_Q1).invert();
      up.quaternion.multiply(FPB_Q2.setFromAxisAngle(ax.applyQuaternion(q).normalize(), Math.min(0.5, worst / rl))); up.updateMatrixWorld(true); push = true;
    }
    if (H0 && push) {   // 上臂推開了，前臂轉回去指著球：手肘微彎，手只差幾公分
      const E = T.a.setFromMatrixPosition(lo.matrixWorld), u = T.r.setFromMatrixPosition(ha.matrixWorld).sub(E).normalize(), v = T.w.copy(H0).sub(E).normalize(), hq = ha.getWorldQuaternion(new THREE.Quaternion());
      const Q = FPB_Q1.identity().slerp(FPB_Q2.setFromUnitVectors(u, v), kp), pq = lo.parent.getWorldQuaternion(new THREE.Quaternion());
      lo.quaternion.premultiply(pq.clone().invert().multiply(Q).multiply(pq)); lo.updateMatrixWorld(true);
      ha.quaternion.copy(lo.getWorldQuaternion(pq).invert().multiply(hq)); ha.updateMatrixWorld(true);
    }
  }
}
function fpbWant() {
  return FPBODY.lv === 1 && REAL_ON && walk.on && !RP.on && !walk.sit && !(typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE) && !(typeof okCam === 'function' && okCam());
}
function fpbBefore(av) { const B = av.real && av.real.B, nk = B && (B.neck_01 || B.head); if (nk && nk.scale.x !== 1) nk.scale.setScalar(1); if (av.real && av.real._fpbHS) av.real._fpbHS.visible = false; }
// 12-21 玩家回報「第一人稱看自己的影子是沒有頭的，如果拿著球就很像把自己的頭拔下來」：第一人稱把脖子連頭縮到看不見（fpbAfter），影子也跟著沒了
//   → 另外放一份只進影子的頭：材質不寫顏色、不寫深度（畫面上看不到），畫影子那一遍照樣算。頭用橢圓球、脖子用圓柱，頭髮、帽子這些掛在頭上的東西照原樣複製
//   位置在縮頭之前抓（fpbHsGrab），人整個擺好之後再放上去（fpbHsPut）；手機不算即時影子（shadowMap 關著）就不做
const FPB_HS = { mat: {}, sk: null, nk: null, inv: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), y: new THREE.Vector3(0, 1, 0) };
function fpbHsMat(side) { return FPB_HS.mat[side] || (FPB_HS.mat[side] = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side })); }
function fpbHsGrab(av, B) {
  const R = av.real; let G = R._fpbHS;
  if (!renderer.shadowMap.enabled) { if (G) G.visible = false; return null; }
  if (G && (R._fpbHSf = (R._fpbHSf || 0) + 1) % 30 === 0) { let n = 0; B.head.traverse((o) => { if (o.isMesh) n++; }); if (n !== G.userData.n) { G.parent && G.parent.remove(G); G = R._fpbHS = null; } }   // 頭髮、臉是後來才載好掛上去的（attachHead）：掛在頭上的東西數量變了就重做一份
  if (!G) {
    G = R._fpbHS = new THREE.Group(); G.name = 'fpbHeadShadow'; const L = G.userData.L = [];
    const add = (m, k, src) => { m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.matrixAutoUpdate = false; G.add(m); L.push({ m, k, src, W: new THREE.Matrix4() }); };
    add(new THREE.Mesh(FPB_HS.sk || (FPB_HS.sk = new THREE.SphereGeometry(1, 16, 12)), fpbHsMat(THREE.FrontSide)), 'skull');
    if (B.neck_01) add(new THREE.Mesh(FPB_HS.nk || (FPB_HS.nk = new THREE.CylinderGeometry(1, 1, 1, 10)), fpbHsMat(THREE.FrontSide)), 'neck');
    let n = 0; B.head.traverse((o) => { if (o.isMesh) n++; }); G.userData.n = n;
    B.head.traverse((o) => { if (o !== B.head && o.isMesh && !o.isSkinnedMesh && o.castShadow && o.geometry && o.material && !Array.isArray(o.material)) add(new THREE.Mesh(o.geometry, fpbHsMat(o.material.side)), 'copy', o); });
    av.g.add(G);
  }
  const ds = R.ds || 1, P = FPB_HS.p, Q = FPB_HS.q, S = FPB_HS.s;
  for (const it of G.userData.L) {
    if (it.k === 'skull') {   // 頭：頭的關節往頭頂 9 cm、往臉 1.5 cm，左右 8.5、上下 11.5、前後 10 cm
      B.head.matrixWorld.decompose(P, Q, S); FPB_HS.a.setFromMatrixColumn(B.head.matrixWorld, 1).normalize(); FPB_HS.b.setFromMatrixColumn(B.head.matrixWorld, 2).normalize();
      P.addScaledVector(FPB_HS.a, 0.09 * ds).addScaledVector(FPB_HS.b, 0.015 * ds); it.W.compose(P, Q, S.set(0.085, 0.115, 0.1).multiplyScalar(ds));
    } else if (it.k === 'neck') {   // 脖子：脖子關節到頭的關節，半徑 5 cm
      const a = FPB_HS.a.setFromMatrixPosition(B.neck_01.matrixWorld), b = FPB_HS.b.setFromMatrixPosition(B.head.matrixWorld), len = Math.max(0.01, a.distanceTo(b));
      Q.setFromUnitVectors(FPB_HS.y, b.clone().sub(a).normalize()); it.W.compose(P.copy(a).add(b).multiplyScalar(0.5), Q, S.set(0.05 * ds, len, 0.05 * ds));
    } else { it.m.visible = it.src.visible; it.W.copy(it.src.matrixWorld); }
  }
  return G;
}
function fpbHsPut(av, G) {
  if (!G) return; const inv = FPB_HS.inv.copy(av.g.matrixWorld).invert();
  for (const it of G.userData.L) it.m.matrix.multiplyMatrices(inv, it.W);
  G.visible = true; G.updateMatrixWorld(true);
}
// 自己的人擺好動作之後（07-net.js realSync，driveReal 之後、畫之前）：藏頭、這一格畫面的鏡頭放到自己眼睛的位置
//   人不挪：人照第三人稱、別人看到的位置畫，接球、扣球時手去找球的計算才對得上（挪人會讓手碰不到球）
//   鏡頭跟著頭：接球蹲低前傾時頭會往前、往下 30～60 cm，鏡頭跟著過去才看得到自己的前臂；跟接球前傾 walk.blApp 一樣只畫這一格、畫完移回來，判定、瞄準照原本的鏡頭
// 12-24 使用者「撲球跟蹲下去接球的視角會突然拉很多 沒有平滑」。量到：一按下去下一格就用最快速度往下拉（一格 6～7 度）；撲出去那格高度直接掉 20 公分；撲球時鏡頭先衝 27 公分、停住、再往前
//   → 角度、高度改成慢慢起步、慢慢停（彈簧，不會晃過頭）；往後縮的時候慢慢縮。只有畫面，瞄準、判定、別人看到的都不變
//   高度最多比眼睛高 FPB_SOFT_UP（上面沒有身體，不會破圖）、不會比眼睛低 5 公分以上（會看到脖子裡面）
const FPV_SOFT = true;   // 撲球、蹲下接球、攔網起跳落地的鏡頭變順：使用者 12-24 說「可以，打開」，正式站也開
const FPV_SOFT_SPK = true;   // 扣完還在空中不往下拉：使用者 12-24 在管理總表按「可以」，正式站也開
const FPB_NOD = { down: 12, up: 8.5, cap: 1.66 };   // up 用過 5.5：手機接重扣 7 次有 4 次球跑出畫面半秒，8.5 跟以前一樣看得到。 接球低頭：往下多靈敏、抬回來多快（以前都是 10）、最快每秒幾弧度
const FPB_SOFT_UP = 0.6, FPB_SF = { d: 0, dv: 0, ts: 0, tv: 0, y: null, yv: 0, ly: 0, f: 0, hold: 0 };
function fpbSpring(x, v, to, w, dt) { const d = x - to, k = (v + w * d) * dt, e = Math.exp(-w * dt); return [to + (d + k) * e, (v - w * k) * e]; }   // 回傳 [位置, 速度]；每秒幾格都一樣
// 攔網貼著網子起跳、落地：手甩過去會碰到網子，整個人被推開 40 公分左右再回來（手才不會穿網）→ 鏡頭跟著頭一格彈 45 公分。改成鏡頭慢慢往後（留在頭前面沒有身體，不會破圖）；頭回來時最多只慢 6 公分
// 退太慢的話起跳那一瞬間離手太近，兩隻手佔畫面 39 → 52.7%（verify-fp-clip 上限 52）→ 12 改 18，49.9%（GitHub 實際量，男生長袖）。使用者還沒說可以上正式站，先只在測試站
const FPB_BACK_W = 18;   // 使用者 12-24 看過測試站「可以，上正式站」（以前 12）
function fpbSoftBack(d, dt) { const S = FPB_SF; [S.d, S.dv] = fpbSpring(S.d, S.dv, d, FPB_BACK_W, dt); if (S.d > d + 0.06) { S.d = d + 0.06; S.dv = 0; } return S.d = Math.max(0, S.d); }
// 往下看時畫面本來就在眼睛下面 9 公分，撲球、接球只准到 5 公分 → 開始和結束各跳 4 公分。使用者還沒說可以上正式站，先只在測試站
const FPB_LOW_NEW = true;   // 使用者 12-24 看過測試站「可以，上正式站」
function fpbSoftPos(app, cam0, E, ffx, ffz, dt) {
  const S = FPB_SF, on = walk.dive || walk.down > 0 || walk.recv || walk.crouch, y = cam0.y + app.y, f = app.x * ffx + app.z * ffz;
  S.hold = walk.air ? 0 : on ? 0.6 : Math.max(0, S.hold - dt);
  if (S.hold > 0) {
    if (S.y == null) { S.y = S.ly; S.yv = 0; }
    const y0 = S.y; [S.y, S.yv] = fpbSpring(S.y, S.yv, y, 20, dt);
    const c = clamp(S.y, FPB_LOW_NEW ? Math.min(y, E.y - 0.05) : E.y - 0.05, Math.max(y, E.y + FPB_SOFT_UP)); if (c !== S.y) { S.y = c; S.yv = (c - y0) / dt; }
    S.f = f < S.f ? Math.min(f + 0.3, f + (S.f - f) * Math.exp(-dt * 5)) : f;
    app.y = S.y - cam0.y; app.x += (S.f - f) * ffx; app.z += (S.f - f) * ffz;
  } else { S.y = null; S.f = f; }
  S.ly = cam0.y + app.y;
}
function fpbAfter(av) {
  const B = av.real && av.real.B; if (!B || !B.head) return;
  const now = typeof vmWireNow === 'function' ? vmWireNow() : performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - (FPBODY.t || now)) / 1000)); FPBODY.t = now;   // 27-01-01 頭和鏡頭照「螢幕換這一張的時間」走，這裡算過了多久也要照它，不然每格差幾毫秒、鏡頭會微微抖
  if (walk.setQ || walk.ohQ || skill.mode) FPBODY.setT = performance.now();
  if (!FPBODY.act || !walk.setQ) av._fpbLow = false;   // js/avatar-real.js 舉球：低球手跟著球往下（fpbSetTarget 只在舉得到時打開）
  fpcSwap(av, FPBODY.act); FPC.r.value = 0; FPC.ra.value = 0;
  if (!FPBODY.act) { walk.ekA = 0; FPBODY.o.set(0, 0, 0); FPBODY.tilt = 0; FPB_SF.ts = FPB_SF.tv = FPB_SF.hold = FPB_SF.d = FPB_SF.dv = 0; FPB_SF.y = null; FPBODY.fresh = true; FPB_K.p.set(0, 0, 0); FPB_K.v.set(0, 0, 0); return; }
  // 眼睛：頭的關節（脖子上端）往頭頂方向 7.5 cm、往臉的方向 8.5 cm
  const E = FPBODY.e, cam0 = FPBODY.c.copy(camera.position);
  const jv = walk.jv || 0; cam0.y += jv;   // 起跳那一下補順的高度，只有畫面（06-interact.js jumpEase）
  if (walk.blApp) cam0.sub(walk.blApp);   // 接球、舉球前傾那一下：新的手改由身體自己前傾，不另外移鏡頭
  E.setFromMatrixPosition(B.head.matrixWorld);   // 頭的骨頭：+Y 往頭頂、+Z 往臉的方向（抬頭、低頭時眼睛跟著轉）
  E.addScaledVector(FPBODY.up.setFromMatrixColumn(B.head.matrixWorld, 1).normalize(), 0.075).addScaledVector(FPBODY.r.setFromMatrixColumn(B.head.matrixWorld, 2).normalize(), 0.085);
  const tgt = FPBODY.r.copy(E).sub(cam0); tgt.y = clamp(tgt.y, -1.3, 0.3);
  // 前後左右只在手比眼睛低的時候跟（接球、撲救：頭往前探才看得到前臂）；手舉到頭上（舉球、扣球、攔網）時頭在球的正下方，跟過去球就跑到頭頂看不到 → 鏡頭留在原本的位置
  const hy = B.hand_l && B.hand_r ? (FPBODY.h.setFromMatrixPosition(B.hand_l.matrixWorld).y + FPBODY.h2.setFromMatrixPosition(B.hand_r.matrixWorld).y) / 2 : 0;
  const fol = walk.dive ? 1 : clamp((E.y - hy - 0.25) / 0.35, 0, 1); tgt.x *= fol; tgt.z *= fol;   // 撲救：原本的鏡頭會往前栽、跑到身體前面，一定跟頭
  const hz = Math.hypot(tgt.x, tgt.z); if (hz > 0.7) { tgt.x *= 0.7 / hz; tgt.z *= 0.7 / hz; }
  if (FPBODY.fresh) { FPBODY.o.copy(tgt); FPBODY.fresh = false; } else FPBODY.o.lerp(tgt, 1 - Math.exp(-dt * 14));   // 平滑一點：跑步時頭的小起伏不會讓畫面抖
  // 12-17 使用者手機錄影（扣球、撲救時整個畫面是自己的背、背號）：扣球揮臂、撲救站起來時頭往前衝 27～63 cm，鏡頭留在後面 → 看到自己的背
  //   使用者「都破圖視角穿身體了」：撲救站起來時頭往上 39 cm、往旁邊 29 cm，鏡頭慢慢跟 → 落在脖子、胸口裡面
  //   → 不管什麼動作，鏡頭最多落在眼睛後面 6 cm、下面 5 cm、旁邊 12 cm（頭跑多遠就跟多遠；鏡頭在眼睛前面、上面照舊，那裡沒有身體）
  const ffx = -Math.sin(walk.yaw), ffz = -Math.cos(walk.yaw), lx = E.x - cam0.x - FPBODY.o.x, lz = E.z - cam0.z - FPBODY.o.z, ly = E.y - cam0.y - FPBODY.o.y;
  const lagF = lx * ffx + lz * ffz, lagS = lx * -ffz + lz * ffx, cS = clamp(lagS, -0.12, 0.12);
  if (lagF > 0.06) { FPBODY.o.x += (lagF - 0.06) * ffx; FPBODY.o.z += (lagF - 0.06) * ffz; }
  if (cS !== lagS) { FPBODY.o.x += (lagS - cS) * -ffz; FPBODY.o.z += (lagS - cS) * ffx; }
  if (ly > 0.05) FPBODY.o.y += ly - 0.05;
  // 12-17 第三輪（使用者截圖：往下看看不到腳和身體、肩膀破圖、接球肩膀黑洞、舉球手浮空、左撇子拉弓袖子破圖、攔網往下看破圖；
  //   「我就是不想要看到身體被穿模 卻還是想看到身體」）：以前往下看是把眼睛以下的身體挖掉 → 身體不見、切口變圓盤
  //   → 改成像真人：往下看時頭往前低，眼睛跑到胸口前面 → 鏡頭至少在眼睛前面 FPB_FWD（往下看越多越前面），肩膀、上臂留在鏡頭後面，從外面看自己的胸口、腿、腳，不用挖
  { const dn = FPBODY.dn = clamp((-camera.rotation.x - 0.15) / 0.85, 0, 1), F = FPB_FWD[0] + (FPB_FWD[1] - FPB_FWD[0]) * dn, ahead = (E.x - cam0.x - FPBODY.o.x) * ffx + (E.z - cam0.z - FPBODY.o.z) * ffz;
    if (ahead > -F) { FPBODY.o.x += (ahead + F) * ffx; FPBODY.o.z += (ahead + F) * ffz; }
    // 12-18 攔網：鏡頭退到眼睛後面 FPB_BLK_BACK（頭藏起來了、背在更下面，往前看不會看到自己），舉在頭頂前面的兩隻手才進得了畫面；往下看就慢慢回到眼睛（往下看要從外面看身體）
    //   接球：鏡頭高 FPB_RCV_UP，看得到前臂也看得到遠一點的球；兩個都慢慢變（不會一下跳）
    const k = 1 - Math.exp(-dt * 10), blk = walk.air && walk.air.block ? FPB_BLK_BACK * (1 - dn) : typeof fptSetBack === 'function' ? fptSetBack(B, E, ffx, ffz) * (1 - dn) : 0, ru = walk.recv ? FPB_RCV_UP : 0;
    FPBODY.bk = (FPBODY.bk || 0) + (blk - (FPBODY.bk || 0)) * k; FPBODY.ru = (FPBODY.ru || 0) + (ru - (FPBODY.ru || 0)) * k;
  }
  if (av.real.handDetail === undefined) { const t0 = performance.now(); try { addHandDetail(av.real); } catch (e) { av.real.handDetail = null; console.warn('[第一人稱的手]', e); } FPBODY.detailMs = performance.now() - t0; }   // 指甲、指節（js/fp-arms.js）
  const hs = fpbHsGrab(av, B), nk = B.neck_01 || B.head; nk.scale.setScalar(0.001);   // 脖子連頭（臉、頭髮、帽子、耳機都掛在頭上）縮到看不見：只縮頭的話，鏡頭在眼睛時往下看得到脖子
  av.g.updateMatrixWorld(true); fpbHsPut(av, hs);
  fpbKickStep(dt); fpbKickArms(B);   // 碰球那一下手被球推一下
  const app = FPBODY.app.copy(FPBODY.o);
  { const ah2 = (E.x - cam0.x - app.x) * ffx + (E.z - cam0.z - app.z) * ffz; const d0 = Math.max(0, FPBODY.bk - ah2), d = FPV_SOFT ? fpbSoftBack(d0, dt) : d0; if (d > 0) { app.x -= d * ffx; app.z -= d * ffz; } app.y += FPBODY.ru;
    // 低頭時眼睛也低一點。12-24 使用者「這個角度第一人稱畫面手一直在抖」「沒拿球同樣視角也會抖」：以前每格都往 FPBODY.o 扣一次再慢慢補回來，每格時間長短不一，往下看 15～24 度時鏡頭每格上下跳 2～4 公釐 → 這一格直接算好，最低照舊
    app.y = Math.max(app.y - Math.min(0.19 * FPBODY.dn, 0.05 + 0.04 * FPBODY.dn), E.y - cam0.y - 0.05 - 0.04 * FPBODY.dn + FPBODY.ru); }   // 加在這一格（不加進 FPBODY.o，不然每格疊上去）
  if (FPV_SOFT) fpbSoftPos(app, cam0, E, ffx, ffz, dt);
  if (walk.ekA && !(walk.emote && walk.emote.k === 'lie') && !(av._ff === 'lie' && av._lieT != null)) { walk.ekA *= Math.exp(-9 * dt); if (walk.ekA < 0.004) walk.ekA = 0; }   // 躺到一半被打斷（輪到自己發球）：慢慢放掉，不然鏡頭一格往後彈 34 公分
  if (walk.ekA) { const d = walk.ekA + (E.x - cam0.x - app.x) * ffx + (E.z - cam0.z - app.z) * ffz; if (d > 0) { app.x += d * ffx; app.z += d * ffz; } app.y = Math.max(app.y, 0.5 * Math.min(1, walk.ekA / 0.25) - cam0.y); }   // 12-30 躺平：鏡頭在下巴前面、離地至少 50 公分（不然掉進胸口裡）（07-net.js emoKeyWalk），照這一格頭真正的位置算，起身時才不會落到脖子裡
  camera.position.copy(cam0).add(app); app.y += jv; walk.blApp = app;   // 畫完那一格 02-render-setup.js 會減回去
  fpbArmClear(B, camera.position, walk.yaw, FPBODY.dn || 0, av.left ? 'l' : 'r', av.real.skW || 0, FPBODY.tilt || 0);
  if (typeof fptAfter === 'function') fptAfter(av, B);   // 扣球停那一下，球和手跟著視線（11-z-fp-touch.js）   // 手臂離眼睛太近：從肩膀往外轉開（只畫面）
  // 接、舉、扣、攔、撲、發球時，自己的兩隻手一定要在畫面裡：手跑出畫面上下緣就把這一格的畫面往那邊轉一點（只畫面；每格 05-walk.js 會照視線重設鏡頭方向）
  //   12-17 使用者「第一人稱跳發不會抬頭看球」：以前整個跳發都算 → 拋完手放下助跑，這裡把鏡頭往下拉 0.7（40 度），蓋掉抬頭看球 → 跳發只算球還在手上那段（揮臂照 walk.swing）；球一離手就快速回正，不然球往上飛出畫面
  let want = 0;
  if ((walk.recv || walk.setQ || walk.ohQ || skill.mode || walk.swing || walk.dive || (walk.air && walk.air.block) || (walk.jserve && !walk.jserve.hit && walk.jserve.t < JS_REL)) && B.hand_l && B.hand_r) {
    const H = FPBODY.h.setFromMatrixPosition(B.hand_l.matrixWorld).add(FPBODY.h2.setFromMatrixPosition(B.hand_r.matrixWorld)).multiplyScalar(0.5);
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), fwd = (H.x - camera.position.x) * fx + (H.z - camera.position.z) * fz;   // 手在鏡頭後面（fwd < 0）時 elev 會超過 90 度 → 轉到上限
    const p = camera.rotation.x, half = (camera.fov * Math.PI) / 360;
    const below = H.y < camera.position.y - 0.2, fw2 = below ? Math.max(0.1, fwd) : fwd;   // 手在正下方（接球往前探）：往下看；手在旁邊或後面又比眼睛高（撲救、舉球）：轉畫面也看不到
    const elev2 = Math.atan2(H.y - camera.position.y, fw2);
    if (walk.air && walk.air.block && FPB_BLK_TOP < 0.8) want = Math.max(0, FPB_BLK_EL - half * FPB_BLK_TOP - p);   // 12-24 使用者「手會一直抖」：攔網時鏡頭不追著手轉（手往上伸、落地時畫面跟著上下晃），照手舉好後的固定高度算一次
    else if (fw2 < 0.1 || (FPV_SOFT_SPK && below && walk.swing && walk.air && !walk.air.block)) want = 0;   /* 扣完手已經放下：不要把畫面往下拉去找手（量到拉 28 度，看不到球飛去哪） */
    else if (elev2 < p - half * 0.72) want = elev2 + half * 0.72 - p; else { const top = walk.air && walk.air.block ? FPB_BLK_TOP : 0.8; if (elev2 > p + half * top) want = elev2 - half * top - p; }
    want = clamp(want, walk.jserve && !walk.swing ? -0.45 : -0.7, 0.4);   // 拋球：馬上就要抬頭看球，低頭看手少一點，不會一低一高甩很大
  }
  const tossOut = walk.jserve && !walk.jserve.hit && walk.jserve.t >= JS_REL;
  if (FPV_SOFT && !(walk.air && walk.air.block)) {   // 跟撲救往前栽（walk.fdP）加起來一起變順，不然兩個各拉各的，頭會點兩下
    // 2027-01-02 使用者「玩家視角更舒服」：蹲下接球往下看 14～38 度，最快每秒 150 度、半秒內又抬回來 → 往下最快每秒 95 度（早一點開始，低多少不變）、抬回來慢一點。撲救、舉球、扣球照舊
    const fd = walk.fdP || 0, rc = walk.recv && !walk.recv.dive && !walk.dive, ts = FPB_SF.ts, N = FPB_NOD; if (rc) FPBODY.rcT = now; else if (walk.setAim || walk.setQ || walk.ohQ || skill.mode) FPBODY.rcT = 0;   // 接完馬上按舉球：抬頭照舊的快慢，頭上的球才看得清楚
    const up = !rc && !want && !walk.dive && !(walk.down > 0) && !walk.air && now - (FPBODY.rcT || -1e9) < 1000;
    [FPB_SF.ts, FPB_SF.tv] = fpbSpring(ts, FPB_SF.tv, want + fd, tossOut ? 14 : rc ? N.down : up ? N.up : 10, dt);
    if (rc && Math.abs(FPB_SF.ts - ts) > N.cap * dt) { FPB_SF.tv = Math.sign(FPB_SF.ts - ts) * N.cap; FPB_SF.ts = ts + FPB_SF.tv * dt; } FPBODY.tilt = FPB_SF.ts - fd;
  } else { FPBODY.tilt += (want - FPBODY.tilt) * (1 - Math.exp(-dt * (tossOut ? 30 : 10))); FPB_SF.ts = FPBODY.tilt + (walk.fdP || 0); FPB_SF.tv = 0; }
  if (Math.abs(FPBODY.tilt) > 0.001) camera.rotation.x += FPBODY.tilt;
  camera.updateMatrixWorld(true);
  FPC.c.value.copy(camera.position); FPC.r.value = 0; FPC.ra.value = 0; FPC.n.value = FPC.N; FPC.nc.value = FPC.NC; FPC.no.value = FPC.NO;   // 12-17 第三輪：不再挖眼睛以下（鏡頭改到眼睛前面）；鏡頭旁的保險只切 5 cm（跟鏡頭近平面一樣）：以前切 7～10 cm 會把拉弓時貼在臉旁的袖子切開、露出裡面那一面（使用者「這個很明顯吧」：肩膀袖子碎成尖角）
}
// ---------------------------------------------------------------- 12-17 第二輪：跟球的互動更即時、更真實
// 使用者 12-17「跟球的互動性要更敏銳以及真實」：本機量（碰球前後每一格量球面到前臂、手掌的距離）
//   - 接球：手臂平台一直追著「現在的球」→ 球先貼到前臂、沿著前臂滑 0.1～0.13 秒，遊戲才算碰到彈出去（看起來黏黏的、慢半拍）
//     → 平台先擺到「之後會碰到球的那一點」（照 vbRecvStep 同一套判定往前算球路），球一到就彈走
//   - 碰球那一下：自己的手被球推一下再彈回來（舉球往下沉、接球往下壓、攔網往後推、扣球頓一下），只動畫面
const FPB_RP = new THREE.Vector3(), FPB_RV = new THREE.Vector3(), FPB_RA = new THREE.Vector3();
// 上面是一格 1/120 秒往前找，找到的那一格會跟著現在的時間前後跳（每格 3～6 公分，手就跟著抖，12-26 使用者「做動作前都會抖」）→ 在那一格前後再細找，P 改成真正最近的那一點，回傳差幾秒
const FPB_RF = new THREE.Vector3();
function fpbFine(P, V, A, h, costOf) {
  const at = (s) => FPB_RF.copy(P).addScaledVector(V, s).addScaledVector(A, s * s / 2 - h * s), c = (s) => costOf(at(s)) ?? Infinity; let lo = -h, hi = h;
  for (let i = 0; i < 9; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3, x = c(a), y = c(b); if (x === Infinity && y < x) lo = a; else if (x <= y) hi = b; else lo = a; }
  const s = (lo + hi) / 2; if (c(s) === Infinity) return 0; P.copy(at(s)); return s;
}
function fpbRecvAt() {   // 07-net.js realRecvAim 在用（連同 FPBODY.rt＝再幾秒碰到）
  const r = walk.recv; if (!r || r.dive) return null;
  const { cx, cz, R, top, low, hy } = vbRecvZone(r), now = performance.now();
  const costOf = (q) => { const dh = Math.hypot(q.x - cx, q.z - cz); return dh > R || q.y < low || q.y > top ? null : dh + Math.abs(q.y - hy) * 0.6; };
  let best = null, bt = Infinity;
  for (const b of balls) {
    if (b.rest > 0.3 || (b.mine && now - b.mineT < 400) || (VM.on && (b.floorHit || !vbOwnSide(b)))) continue;
    const P = FPB_RP.copy(b.m.position), V = FPB_RV.copy(b.v), A = FPB_RA.set(0, -9.8, 0); if (b.acc && !b.float) A.add(b.acc);
    const h = 1 / 120; let prev = costOf(P), t = 0;
    for (; t < 0.8; t += h) {
      V.addScaledVector(A, h); P.addScaledVector(V, h); const c = costOf(P);
      if (prev != null && (c == null || c > prev + 1e-4 || P.y < 0.3)) { P.addScaledVector(V, -h); break; }   // 跟判定一樣：離平台的距離開始變大（或球太低）那一格就是碰到
      prev = c;
    }
    if (prev == null || t >= 0.8) continue; t += fpbFine(P, V, A, h, costOf); if (t >= bt) continue;
    bt = t; best = (FPBODY.rp || (FPBODY.rp = new THREE.Vector3())).copy(P);
  }
  FPBODY.rt = bt; return best;
}
// 舉球：照 vbSetStep 同一套判定（額頭前上方那一點最近的時候碰）往前算，手先擺在那裡等球（以前手一碰到球就黏著球往下走 30 cm 才舉出去，像抓球）
function fpbSetAt() {
  const s = walk.setQ; if (!s || s.manual) return null;
  const cy = camera.position.y - (walk.blApp ? walk.blApp.y : 0), R = VB_REACH.set * (VB.assist ? 1.2 : 1), [sfx, sfz] = vbFwd(), hx = walk.x + sfx * 0.3, hz = walk.z + sfz * 0.3, now = performance.now();
  const costOf = (q) => { const d = Math.hypot(q.x - hx, q.y - (cy + 0.3), q.z - hz); return d > R ? null : d; };
  let best = null, bt = Infinity;
  for (const b of balls) {
    if (b.rest > 0.3 || (b.mine && b.mineT && now - b.mineT < 400) || b.v.y > 2 || (VM.on && (b.floorHit || !vbOwnSide(b)))) continue;
    const P = FPB_RP.copy(b.m.position), V = FPB_RV.copy(b.v), A = FPB_RA.set(0, -9.8, 0); if (b.acc && !b.float) A.add(b.acc);
    const h = 1 / 120; let prev = costOf(P), t = 0;
    for (; t < 0.8; t += h) {
      V.addScaledVector(A, h); P.addScaledVector(V, h); const c = costOf(P);
      if (prev != null && (c == null || c > prev + 1e-4 || P.y < cy - 0.4)) { P.addScaledVector(V, -h); break; }
      prev = c;
    }
    if (prev == null || t >= 0.8) continue; t += fpbFine(P, V, A, h, costOf); if (t >= bt) continue;
    bt = t; best = (FPBODY.sp || (FPBODY.sp = new THREE.Vector3())).copy(P);
  }
  return best;
}
function fpbSetTarget(av, cur) { if (!FPBODY.act) { av._fpbLow = false; return cur; } const P = fpbSetAt(); av._fpbLow = !!P; return P || cur; }   // 舉得到才讓手往下迎低球（舉不到的球打到胸口，手留在額頭）
// 碰球那一下（vbImpact）：彈簧的初速度（世界座標，公尺／秒）
const FPB_K = { p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), ax: new THREE.Vector3(), sh: new THREE.Vector3() }; FPBODY.K = FPB_K;
function fpbImpact(b, kind, d) {
  if (!FPBODY.act || d > 2) return;
  const mine = kind === 'set' ? !!(skill.mode || walk.setQ || walk.ohQ) || performance.now() - (FPBODY.setT || 0) < 250 : fpMyTouch(kind, d); if (!mine) return;   // 舉球：碰到那一刻 walk.setQ 已經清掉了 → 看剛剛是不是在舉
  const sp = b.fpSpeed || 6, k = clamp((sp - 3) / 17, 0.15, 1), fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);   // 往前的方向
  const push = (down, back, mag) => FPB_K.v.add(FPB_K.w.set(-fx * back, -down, -fz * back).normalize().multiplyScalar(mag));
  if (kind === 'set') push(0.8, 0.6, 0.9 + 0.8 * k);              // 舉球：球進手裡，手腕往下、往後沉一下再推出去
  else if (kind === 'block') push(-0.35, 1, 0.9 + 1.4 * k);         // 攔網：手被球往後推
  else if (kind === 'spike' || kind === 'tip') push(-0.2, 1, kind === 'tip' ? 0.2 : 0.35 + 0.5 * k);   // 扣球：打到球那一下手頓一下
  else push(1, 0.45, 1.2 + 2.2 * k);                                // 接球：前臂被球往下、往身體壓
}
function fpbKickStep(dt) {
  const K = FPB_K; for (let t = Math.min(dt, 0.1); t > 1e-5; t -= 1 / 240) { const h = Math.min(t, 1 / 240); K.v.addScaledVector(K.p, -600 * h).multiplyScalar(Math.exp(-22 * h)); K.p.addScaledVector(K.v, h); }
  if (K.p.lengthSq() < 1e-6 && K.v.lengthSq() < 1e-4) { K.p.set(0, 0, 0); K.v.set(0, 0, 0); }
}
const FPB_Q1 = new THREE.Quaternion(), FPB_Q2 = new THREE.Quaternion();
// 把兩手往 K.p 推（轉上臂：手移動 ≈ 位移，手肘、肩膀跟著）
function fpbKickArms(B) {
  const K = FPB_K; if (K.p.lengthSq() < 1e-6 || !B.upperarm_l) return;
  for (const sd of ['l', 'r']) {
    const up = B['upperarm_' + sd], ha = B['hand_' + sd]; if (!up || !ha) continue;
    const S = K.sh.setFromMatrixPosition(up.matrixWorld), H = FPB_RP.setFromMatrixPosition(ha.matrixWorld).sub(S), L = H.length(); if (L < 0.1) continue;
    const ax = K.ax.crossVectors(H, K.p), al = ax.length(); if (al < 1e-6) continue;
    const q = up.getWorldQuaternion(FPB_Q1).invert(); up.quaternion.multiply(FPB_Q2.setFromAxisAngle(ax.divideScalar(al).applyQuaternion(q).normalize(), Math.min(0.6, al / (L * L))));
    up.updateMatrixWorld(true);
  }
}
// ---------------------------------------------------------------- 12-17 第三輪：低頭不穿幫
// 使用者 12-17「下手會有一點穿模看到自己的頭跟身體」：接球低頭時肩膀、衣領只離鏡頭 12～18 cm，近看衣領開口、肩膀內側都露出來
//   → 第一人稱畫自己時，鏡頭周圍、眼睛以下 FPC.r 內的自己身體不畫（遊戲常見的做法）；只在低頭、手沒舉起來時開（見 fpbAfter 最後）
//   做法：自己的材質複製一份、著色器加一行「離鏡頭太近就不畫」，只有第一人稱畫自己時換上（別人、第三人稱都不受影響）
// 12-17 使用者電腦錄影「這兩個肩膀處都有破圖」「攻擊也有破圖」：攔網、扣球手舉高時，肩膀、上臂（戴袖套的話是整片白色袖套）只離鏡頭 14～25 cm，
//   超廣角下佔掉半個畫面；球衣是雙面布料，鏡頭貼近時還看得到布料裡面（深色）
//   使用者截圖：手舉起來時一大片深咖啡色＝描邊（身體外面多包一層、只畫裡面那一面的深色殼）：鏡頭跑進手臂、肩膀裡，皮膚從裡面看不畫，只剩描邊殼的內面
//   → 不管哪個方向：鏡頭周圍 FPC.N 內的皮膚不畫（鏡頭不會在手臂裡面）；衣服、袖套 FPC.NC 內不畫（露出底下的皮膚，像袖子在那裡結束）；
//     描邊 FPC.NO 內不畫（手臂被切開時看進去不會是深色的殼）。前臂、手照畫；切口用自己的顏色補滿（見 fpcMat）
const FPC = { c: { value: new THREE.Vector3() }, r: { value: 0 }, ra: { value: 0 }, n: { value: 0 }, nc: { value: 0 }, no: { value: 0 }, R: 0.32, N: 0.05, NC: 0.05, NO: 0.2, dbg: { value: 0 } };   // dbg＝1：自動檢查用（tests/verify-fp-clip.cjs），外面畫綠、切口／裡面畫紅、描邊畫藍   // 手臂已經轉開（fpbArmClear），這裡只是保險
// 切口的顏色：材質顏色 ×（有貼圖時）貼圖裡最多的顏色，稍暗一點；每張貼圖只算一次
const FPC_MAPCOL = new WeakMap();
function fpcMapColor(tex) {
  const img = tex && tex.image; if (!img || !img.width) return null;
  if (FPC_MAPCOL.has(img)) return FPC_MAPCOL.get(img);
  let col = null;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, 32, 32); const d = cx.getImageData(0, 0, 32, 32).data, bins = new Map();
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4), b = bins.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b); }
    let best = null; for (const b of bins.values()) if (!best || b[0] > best[0]) best = b;
    if (best) col = new THREE.Color().setRGB(best[1] / best[0] / 255, best[2] / best[0] / 255, best[3] / best[0] / 255, THREE.SRGBColorSpace);
  } catch (e) { col = null; }   // 讀不到貼圖（跨網域等）：只用材質顏色
  FPC_MAPCOL.set(img, col); return col;
}
function fpcCapColor(m) {
  const c = m.color ? m.color.clone() : new THREE.Color(1, 1, 1), t = m.map && fpcMapColor(m.map);
  if (t) c.multiply(t);
  return c.multiplyScalar(0.82);
}
// 手臂（上臂、前臂、手、手指）：低頭切身體時手臂不切（手臂已經用 fpbArmClear 推開；切開的手臂看起來是一條咖啡色長條）
//   每個點先算好「綁在手臂骨頭上的比例」存成模型的一個欄位（fpcArm），著色器直接讀（不用一大串參數，手機顯示卡放不下）
const FPC_ARM = /upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/i;
function fpcArmAttr(o) {
  const g = o.geometry, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!SI || !SW || !o.skeleton) return false;
  if (g.attributes.fpcArm) return true;
  const isArm = o.skeleton.bones.map((b) => FPC_ARM.test(b.name)), a = new Float32Array(SI.count);
  for (let i = 0; i < SI.count; i++) { let w = 0; for (let j = 0; j < 4; j++) if (isArm[SI.getComponent(i, j)]) w += SW.getComponent(i, j); a[i] = w; }
  g.setAttribute('fpcArm', new THREE.BufferAttribute(a, 1)); return true;
}
// 12-17 第三輪（使用者「旁邊一條白色切口」：拉弓往下看袖子上一個白色小缺口＝上臂的皮膚從袖子底下穿出來）：手舉高時肩膀、上臂的皮膚會穿出袖子一點點
//   → 第一人稱畫自己時，袖子那一段的布（綁在手臂骨頭上的）算前後時當作比實際近鏡頭 1.5 cm：沿著鏡頭到那一點的線往前挪，畫面上的位置、形狀完全不變，
//     只是皮膚穿出來一點點時被袖子蓋住；身體那段的布不挪（手放在胸口前面時不會被布蓋掉）。只在第一人稱、透視鏡頭；第三人稱、別人看到的都不變
const FPC_SLV_GLSL = '\n if (!isOrthographic) { float fpcS = 0.015 * clamp(fpcArm * 2.0 - 0.4, 0.0, 1.0); mvPosition.xyz *= max(0.0, 1.0 - fpcS / max(length(mvPosition.xyz), 0.05)); gl_Position = projectionMatrix * mvPosition; }';
function fpcMat(m, kind = 'n', arm = false) {
  const c = m.clone(), ob = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  c.onBeforeCompile = (sh, r) => {
    if (ob) ob.call(m, sh, r);
    sh.uniforms.uFpcC = FPC.c; sh.uniforms.uFpcR = FPC.r; sh.uniforms.uFpcRA = FPC.ra; sh.uniforms.uFpcN = FPC[kind]; sh.uniforms.uFpcCap = { value: capCol }; sh.uniforms.uFpcDbg = FPC.dbg;
    sh.vertexShader = 'varying vec3 vFpcW;\nvarying float vFpcArm;\n' + (arm ? 'attribute float fpcArm;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFpcW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vFpcArm = ' + (arm ? 'fpcArm;' : '0.0;') + (arm && kind === 'nc' ? FPC_SLV_GLSL : ''));
    sh.fragmentShader = 'uniform vec3 uFpcC;\nuniform float uFpcR;\nuniform float uFpcRA;\nuniform float uFpcN;\nuniform vec3 uFpcCap;\nuniform float uFpcDbg;\nvarying vec3 vFpcW;\nvarying float vFpcArm;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uFpcR > 0.0 && vFpcW.y < uFpcC.y - 0.02 && distance(vFpcW, uFpcC) < (vFpcArm < 0.5 ? uFpcR : uFpcRA)) discard;\n if (distance(vFpcW, uFpcC) < uFpcN) discard;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + (cap ? ' bool fpcIn = !gl_FrontFacing' + (ds ? ' && distance(vFpcW, uFpcC) < uFpcN + 0.06' : '') + ';\n if (fpcIn) gl_FragColor = linearToOutputTexel(vec4(uFpcCap, 1.0));\n if (uFpcDbg > 0.5) gl_FragColor = fpcIn ? vec4(1.0, 0.0, 0.0, 1.0) : vec4(0.0, 1.0, 0.0, 1.0);'
        : ' if (uFpcDbg > 0.5) gl_FragColor = vec4(0.0, 0.0, 1.0, 1.0);'));
  };
  // 12-17 使用者「甚麼都不做直接向下看也是破圖」（領口裡看到胸口被切開的截面、兩邊袖口是空的）：
  //   鏡頭旁邊的身體切掉之後，從切口看進去是身體裡面（裡面那一面本來不畫 → 只剩外面那圈深色描邊）
  //   → 第一人稱畫自己時身體、衣服、裝備兩面都畫，裡面那一面直接塗成它自己的顏色（稍暗）：切口看起來像實心的，不會是洞或深色殼
  //     描邊（只畫裡面那一面的深色殼）照舊，鏡頭旁 FPC.NO 內不畫
  //     顏色用整片的主色（貼圖最多的那個顏色），不照貼圖：球衣裡面那一面照貼圖畫會看到反過來的背號
  //   12-17 第三輪（使用者「這個很明顯吧」：拉弓往下看肩膀袖子碎成尖角）：手舉高時肩膀的布本來就會折到、裡層從外層穿出來一點（量過：鏡頭離最近的布 13 cm，沒被切到）；
  //     第三人稱球衣、短褲本來就兩面都照布料畫，看起來還是布；以前第一人稱把所有裡面那一面都塗成平平一片 → 碎碎的尖角
  //     → 本來就兩面都畫的材質（球衣、短褲、配件）：裡面那一面照原本的樣子畫，只有鏡頭切開的地方附近（切除範圍外 6 cm 內）才補色
  const cap = kind !== 'no', capCol = fpcCapColor(m), ds = m.side === THREE.DoubleSide;
  if (cap) c.side = THREE.DoubleSide;
  c.userData = { ...c.userData, fpcOrig: m }; c.customProgramCacheKey = () => key() + '|fpc' + (cap ? 'c' : '') + (arm ? 'a' : '') + (ds ? 'd' : '');
  return c;
}
// 換上／換回：頭上的東西（臉、頭髮、帽子）本來就藏起來，不用換
function fpcSwap(av, on) {
  const R = av.real; if (!R || !R.root || R.fpcOn === on) return; R.fpcOn = on;
  const head = R.B.head;
  R.root.parent.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let p = o.parent; p; p = p.parent) if (p === head) return;
    if (o.userData.fpcLidOf) return;
    const base = (o.material.userData && o.material.userData.fpcOrig) || o.material;   // 已經是第一人稱材質（換角色時沿用到同一個零件）：一律回到最原本的材質
    if (on) { if (!o.userData.fpcM || o.userData.fpcSrc !== base) { o.userData.fpcSrc = base; o.userData.fpcM = fpcMat(base, o.userData.of ? 'no' : o.name === 'Human' || o.name === 'handDetail' ? 'n' : 'nc', o.isSkinnedMesh && fpcArmAttr(o)); } o.material = o.userData.fpcM; }
    else if (base !== o.material) o.material = base;   // 換回：身上是第一人稱材質才換（遊戲中途換掉的材質不動）
    if ((o.name === 'jersey' || o.name === 'jerseyLong') && o.isSkinnedMesh) fpcLid(o, on);
  });
}
// 12-17 使用者「甚麼都不做直接向下看也是破圖」：領口裡看到兩個像眼睛的圓＝自己的膝蓋。
//   人物模型被球衣蓋住的那段身體匯出時就刪掉了，球衣是上下都開口的空筒子 → 往下看、或鏡頭旁切開的地方，視線穿過球衣直接看到短褲、膝蓋
//   → 第一人稱畫自己時，在球衣下襬補一片「底」（照下襬那一圈的外框做成扇形、跟著同一副骨架動），只在鏡頭比它高時畫、塗球衣的主色：
//     從外面看不到它；從領口、切口往裡看，看到的是一整片球衣顏色，跟實心的一樣
function fpcLid(o, on) {
  let lid = o.userData.fpcLid;
  if (on && lid === undefined) { try { lid = fpcMakeLid(o); } catch (e) { lid = null; console.warn('[第一人稱球衣底]', e); } o.userData.fpcLid = lid; }
  if (lid) lid.visible = on && o.visible;
}
function fpcMakeLid(o) {
  const g = o.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!P || !SI || !SW) return null;
  const n = P.count; let y0 = Infinity; for (let i = 0; i < n; i++) y0 = Math.min(y0, P.getY(i));
  // 球衣布有厚度（裡外兩層在下襬接起來），沒有「邊緣」可找 → 在下襬往上一點橫切一圈：要高過短褲的褲頭（不然從裡面看得到褲頭），最多下襬往上 25 cm
  let sy = -Infinity; for (const c of o.parent.children) if (c.isSkinnedMesh && c.name === 'shorts' && c.geometry.attributes.position) { const Q = c.geometry.attributes.position; for (let i = 0; i < Q.count; i++) sy = Math.max(sy, Q.getY(i)); }
  const yl = Math.min(y0 + 0.25, Math.max(y0 + 0.02, sy + 0.03));
  // 12-17 第三輪（使用者「衣服跟手的中間有一塊橘色不是衣服的內容」＝男生長袖往下看）：長袖的袖子垂到腰，以前這一圈把袖子也算進去，底被撐成左袖到右袖一大片、擋在肚子前面 → 只算身體那一圈（綁在手臂骨頭上的點不算）
  const isArm = o.skeleton.bones.map((b) => FPC_ARM.test(b.name)), armW = (i) => { let w = 0; for (let j = 0; j < 4; j++) if (isArm[SI.getComponent(i, j)]) w += SW.getComponent(i, j); return w; };
  const pts = []; for (let i = 0; i < n; i++) if (Math.abs(P.getY(i) - yl) < 0.015 && armW(i) < 0.2) pts.push(i);
  if (pts.length < 8) return null;
  // 這一圈的外框（xz 平面的凸包）
  pts.sort((u, v) => P.getX(u) - P.getX(v) || P.getZ(u) - P.getZ(v));
  const cr = (o2, a2, b2) => (P.getX(a2) - P.getX(o2)) * (P.getZ(b2) - P.getZ(o2)) - (P.getZ(a2) - P.getZ(o2)) * (P.getX(b2) - P.getX(o2));
  const lo = [], hi = []; for (const v of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], v) <= 0) lo.pop(); lo.push(v); }
  for (let k = pts.length - 1; k >= 0; k--) { const v = pts[k]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], v) <= 0) hi.pop(); hi.push(v); }
  const best = lo.slice(0, -1).concat(hi.slice(0, -1)); if (best.length < 6) return null;
  const m = best.length, pos = new Float32Array((m + 1) * 3), si = new Float32Array((m + 1) * 4), sw = new Float32Array((m + 1) * 4), acc = new Map();
  let cx = 0, cy = 0, cz = 0;
  best.forEach((v, i) => {
    pos[i * 3] = P.getX(v); pos[i * 3 + 1] = yl; pos[i * 3 + 2] = P.getZ(v); cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2];
    for (let j = 0; j < 4; j++) { si[i * 4 + j] = SI.getComponent(v, j); sw[i * 4 + j] = SW.getComponent(v, j); const w = sw[i * 4 + j]; if (w > 0) acc.set(si[i * 4 + j], (acc.get(si[i * 4 + j]) || 0) + w); }
  });
  pos[m * 3] = cx / m; pos[m * 3 + 1] = cy / m; pos[m * 3 + 2] = cz / m;   // 中心點：骨頭權重取整圈加總最多的四根
  const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), tw = top.reduce((a, b) => a + b[1], 0) || 1;
  top.forEach(([b, w], j) => { si[m * 4 + j] = b; sw[m * 4 + j] = w / tw; });
  const ix = []; for (let i = 0; i < m; i++) ix.push(m, i, (i + 1) % m);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lg.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); lg.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); lg.setIndex(ix);
  // 不管扇形繞哪個方向：兩面都畫，但只在鏡頭比下襬高（從上面、從裡面往下看）時才看得到 → 從外面、下面看不到
  const mat = new THREE.MeshBasicMaterial({ color: fpcCapColor(o.userData.fpcSrc || o.material), side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFpcC = FPC.c; sh.uniforms.uFpcDbg = FPC.dbg; sh.uniforms.uFpcR = FPC.r;
    sh.vertexShader = 'varying vec3 vFpcW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFpcW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec3 uFpcC;\nuniform float uFpcDbg;\nuniform float uFpcR;\nvarying vec3 vFpcW;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uFpcC.y < vFpcW.y + 0.05 || distance(vFpcW, uFpcC) < uFpcR) discard;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (uFpcDbg > 0.5) gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);');
  };
  mat.customProgramCacheKey = () => 'fpcLid';
  const lid = new THREE.SkinnedMesh(lg, mat); lid.name = 'fpcLid'; lid.userData.fpcLidOf = o; lid.frustumCulled = false; lid.castShadow = false; lid.receiveShadow = false;
  lid.position.copy(o.position); lid.quaternion.copy(o.quaternion); lid.scale.copy(o.scale); o.parent.add(lid); lid.bind(o.skeleton, o.bindMatrix);
  return lid;
}
FPBODY.C = FPC;
