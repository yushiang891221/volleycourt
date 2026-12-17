// ---------------------------------------------------------------- 第一人稱看到自己真正的身體（12-17）
// 使用者 12-17「第一人稱的手現在感覺不是自己真正的手」「能把它變成每個玩家自己的手」：
//   以前第一人稱是另外一雙照姿勢表擺的手臂（06-interact.js hands、js/fp-arms.js），長度、粗細、動作都跟第三人稱的自己不一樣
//   → 第一人稱也畫自己的角色（TP.av，跟第三人稱、別人看到的同一個人、同一套動作），頭藏起來，整個人挪到「眼睛剛好在鏡頭上」
//   只改畫面：鏡頭、判定、連線都照舊。測試站左邊按鈕「手 新／舊」切換（存在這台裝置，網址 ?fpb=0／1 也可以）；正式站先維持舊的
var FPB_FOV = 0;   // 新的手：第一人稱視角加寬幾度（09-replay.js walkFov；用 var，別的檔一開始就讀也不會出錯）
const FPBODY = { lv: 0, act: false, fresh: true, o: new THREE.Vector3(), r: new THREE.Vector3(), e: new THREE.Vector3(), up: new THREE.Vector3(), c: new THREE.Vector3(), app: new THREE.Vector3(), h: new THREE.Vector3(), h2: new THREE.Vector3(), tilt: 0, t: 0, el: null };
(function fpbInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('fpb') ?? localStorage.getItem('vbFpBody'); if (/^[01]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  if (!test) return; FPBODY.lv = v ?? 1; FPB_FOV = FPBODY.lv ? 5 : 0; if (/[?&]debug\b/.test(location.search)) window.__fpb = FPBODY;
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button'; FPBODY.el = el;
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 148px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '手 ' + ['舊', '新'][FPBODY.lv]; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); FPBODY.lv = 1 - FPBODY.lv; FPB_FOV = FPBODY.lv ? 5 : 0; try { localStorage.setItem('vbFpBody', String(FPBODY.lv)); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); document.body.appendChild(el);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
// 12-17 使用者「第一人稱的攔網能不能遠一點：實際位置已經是站在網子前面了，但是視角廣角一點、不會那麼貼近網子」：
//   人站的位置、判定都不動，只在網前（離網 1.5 m 內，越近越寬）和跳起來攔網時把第一人稱視角放寬 10 度（09-replay.js walkFov；05-walk.js 每格慢慢轉過去）
//   不把鏡頭往後拉：往後會跑到自己頭後面，看到自己的背（12-17 扣球、撲救破圖就是這樣）
//   電腦有廣角收邊（02-render-setup.js lensUpdate）：中間固定看起來像 95 度，只放寬視角的話只有邊緣多、網子一樣近 → 收邊的基準也一起放寬（FP_NW.v，跟視角同樣速度慢慢變）
const FP_NET_WIDE = 10; var FP_NW = { v: 0, t: 0 };   // var：02-render-setup.js 每格讀
function fpNetWide() {
  let want = 0;
  if (!walk.on || RP.on || walk.hold || walk.sit || (typeof tpActive === 'function' && tpActive())) want = 0;
  else if (walk.air && walk.air.block) want = FP_NET_WIDE;
  else { const ct = vbCourt(); want = ct ? FP_NET_WIDE * clamp((1.5 - Math.abs(ct.lx)) / 0.5, 0, 1) : 0; }
  const now = performance.now(), dt = clamp((now - (FP_NW.t || now)) / 1000, 0, 0.1); FP_NW.t = now; FP_NW.v += (want - FP_NW.v) * (1 - Math.exp(-6 * dt));
  return want;
}
// 這一格第一人稱要不要畫自己的身體（tpBegin 呼叫）
// 12-17 使用者電腦錄影、截圖（扣球拉弓、攔網手舉高）：上臂從鏡頭旁邊、甚至穿過鏡頭往上伸 → 畫面一大片手臂、袖套，鏡頭在手臂裡面時只看到描邊殼的深色內面
//   → 第一人稱畫自己時，上臂、前臂的骨頭離眼睛（鏡頭）太近就把上臂從肩膀往外轉開一點（每格照當下的動作重算，不會累積）；
//     手臂整條還在、一樣從畫面邊緣伸出來，只是不穿過眼睛。只動這一格的畫面，判定、別人看到的動作都不變
const FPB_AC = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), ax: new THREE.Vector3() };
const FPB_CLEAR = [0.19, 0.16];   // 骨頭中心線離眼睛至少幾公尺（上臂、前臂；上臂約 6 cm 粗、前臂 4 cm → 表面離眼睛約 12～13 cm）
function fpbArmClear(B, C) {
  const T = FPB_AC;
  for (const sd of ['l', 'r']) {
    const up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd]; if (!up || !lo || !ha) continue;
    for (let it = 0; it < 2; it++) {
      let worst = 0, hit = false;
      const segs = [[up, lo, FPB_CLEAR[0]], [lo, ha, FPB_CLEAR[1]]];
      for (const [x, y, D] of segs) {
        const A = T.a.setFromMatrixPosition(x.matrixWorld), V = T.b.setFromMatrixPosition(y.matrixWorld).sub(A), L2 = V.lengthSq(); if (L2 < 1e-6) continue;
        const t = clamp(T.c.copy(C).sub(A).dot(V) / L2, 0, 1), Q = T.q.copy(A).addScaledVector(V, t), d = Q.distanceTo(C);
        if (D - d > worst) { worst = D - d; T.p.copy(Q); hit = true; }
      }
      if (!hit) break;
      const S = T.a.setFromMatrixPosition(up.matrixWorld), r = T.r.copy(T.p).sub(S), rl = r.length(); if (rl < 0.08) break;   // 最近的點就在肩膀上：轉了也沒用
      const away = T.w.copy(T.p).sub(C); away.addScaledVector(r, -away.dot(r) / (rl * rl)); if (away.lengthSq() < 1e-8) break;   // 往離開鏡頭、垂直手臂的方向轉
      const ax = T.ax.crossVectors(r, away).normalize(), q = up.getWorldQuaternion(FPB_Q1).invert();
      up.quaternion.multiply(FPB_Q2.setFromAxisAngle(ax.applyQuaternion(q).normalize(), Math.min(0.5, worst / rl))); up.updateMatrixWorld(true);
    }
  }
}
function fpbWant() {
  return FPBODY.lv === 1 && REAL_ON && walk.on && !RP.on && !walk.sit && !(typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE) && !(typeof okCam === 'function' && okCam());
}
function fpbBefore(av) { const B = av.real && av.real.B, nk = B && (B.neck_01 || B.head); if (nk && nk.scale.x !== 1) nk.scale.setScalar(1); }
// 自己的人擺好動作之後（07-net.js realSync，driveReal 之後、畫之前）：藏頭、這一格畫面的鏡頭放到自己眼睛的位置
//   人不挪：人照第三人稱、別人看到的位置畫，接球、扣球時手去找球的計算才對得上（挪人會讓手碰不到球）
//   鏡頭跟著頭：接球蹲低前傾時頭會往前、往下 30～60 cm，鏡頭跟著過去才看得到自己的前臂；跟接球前傾 walk.blApp 一樣只畫這一格、畫完移回來，判定、瞄準照原本的鏡頭
function fpbAfter(av) {
  const B = av.real && av.real.B; if (!B || !B.head) return;
  const now = performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - (FPBODY.t || now)) / 1000)); FPBODY.t = now;
  if (walk.setQ || walk.ohQ || skill.mode) FPBODY.setT = performance.now();
  if (!FPBODY.act || !walk.setQ) av._fpbLow = false;   // js/avatar-real.js 舉球：低球手跟著球往下（fpbSetTarget 只在舉得到時打開）
  fpcSwap(av, FPBODY.act); FPC.r.value = 0;
  if (!FPBODY.act) { FPBODY.o.set(0, 0, 0); FPBODY.tilt = 0; FPBODY.fresh = true; FPB_K.p.set(0, 0, 0); FPB_K.v.set(0, 0, 0); return; }
  // 眼睛：頭的關節（脖子上端）往頭頂方向 7.5 cm、往臉的方向 8.5 cm
  const E = FPBODY.e, cam0 = FPBODY.c.copy(camera.position);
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
  if (av.real.handDetail === undefined) { const t0 = performance.now(); try { addHandDetail(av.real); } catch (e) { av.real.handDetail = null; console.warn('[第一人稱的手]', e); } FPBODY.detailMs = performance.now() - t0; }   // 指甲、指節（js/fp-arms.js）
  const nk = B.neck_01 || B.head; nk.scale.setScalar(0.001);   // 脖子連頭（臉、頭髮、帽子、耳機都掛在頭上）縮到看不見：只縮頭的話，鏡頭在眼睛時往下看得到脖子
  av.g.updateMatrixWorld(true);
  fpbKickStep(dt); fpbKickArms(B);   // 碰球那一下手被球推一下
  const app = FPBODY.app.copy(FPBODY.o);
  camera.position.copy(cam0).add(app); walk.blApp = app;   // 畫完那一格 02-render-setup.js 會減回去
  fpbArmClear(B, camera.position);   // 手臂離眼睛太近：從肩膀往外轉開（只畫面）
  // 接、舉、扣、攔、撲、發球時，自己的兩隻手一定要在畫面裡：手跑出畫面上下緣就把這一格的畫面往那邊轉一點（只畫面；每格 05-walk.js 會照視線重設鏡頭方向）
  //   12-17 使用者「第一人稱跳發不會抬頭看球」：以前整個跳發都算 → 拋完手放下助跑，這裡把鏡頭往下拉 0.7（40 度），蓋掉抬頭看球 → 跳發只算球還在手上那段（揮臂照 walk.swing）；球一離手就快速回正，不然球往上飛出畫面
  let want = 0;
  if ((walk.recv || walk.setQ || walk.ohQ || skill.mode || walk.swing || walk.dive || (walk.air && walk.air.block) || (walk.jserve && !walk.jserve.hit && walk.jserve.t < JS_REL)) && B.hand_l && B.hand_r) {
    const H = FPBODY.h.setFromMatrixPosition(B.hand_l.matrixWorld).add(FPBODY.h2.setFromMatrixPosition(B.hand_r.matrixWorld)).multiplyScalar(0.5);
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), fwd = (H.x - camera.position.x) * fx + (H.z - camera.position.z) * fz;   // 手在鏡頭後面（fwd < 0）時 elev 會超過 90 度 → 轉到上限
    const p = camera.rotation.x, half = (camera.fov * Math.PI) / 360;
    const below = H.y < camera.position.y - 0.2, fw2 = below ? Math.max(0.1, fwd) : fwd;   // 手在正下方（接球往前探）：往下看；手在旁邊或後面又比眼睛高（撲救、舉球）：轉畫面也看不到
    const elev2 = Math.atan2(H.y - camera.position.y, fw2);
    if (fw2 < 0.1) want = 0;
    else if (elev2 < p - half * 0.72) want = elev2 + half * 0.72 - p; else if (elev2 > p + half * 0.8) want = elev2 - half * 0.8 - p;
    want = clamp(want, -0.7, 0.4);
  }
  const tossOut = walk.jserve && !walk.jserve.hit && walk.jserve.t >= JS_REL;
  FPBODY.tilt += (want - FPBODY.tilt) * (1 - Math.exp(-dt * (tossOut ? 30 : 10)));
  if (Math.abs(FPBODY.tilt) > 0.001) camera.rotation.x += FPBODY.tilt;
  camera.updateMatrixWorld(true);
  // 鏡頭周圍、眼睛以下 32 cm 內的自己不畫（低頭接球不會看到肩膀、衣領內側）
  //   12-17 使用者「攔網手跟攻擊手都沒有完整 手臂下半部都破圖 且沒有延伸到畫面底部」：手舉起來時肩膀到手肘那段在眼睛下面、離鏡頭不到 32 cm，被挖掉
  //   → 只在低頭往下看、手沒舉起來時挖（跳起來、舉、扣、攔、跳發都不挖）；照低頭角度慢慢變大，不會一下跳出來
  //   12-17 使用者「第一人稱撲魚躍的時候都會不完整 有破圖 手沒有顯示好」：魚躍飛出去時兩手往前伸、低頭，手臂剛好在挖的範圍裡 → 被挖成一個個洞、看到裡面 → 撲救、倒地也不挖
  const up = walk.air || walk.setQ || walk.ohQ || walk.swing || walk.jserve || skill.mode || walk.dive || walk.down > 0;
  FPC.c.value.copy(camera.position); FPC.r.value = up ? 0 : FPC.R * clamp((-camera.rotation.x - 0.15) / 0.25, 0, 1); FPC.n.value = FPC.N; FPC.nc.value = FPC.NC; FPC.no.value = FPC.NO;
}
// ---------------------------------------------------------------- 12-17 第二輪：跟球的互動更即時、更真實
// 使用者 12-17「跟球的互動性要更敏銳以及真實」：本機量（碰球前後每一格量球面到前臂、手掌的距離）
//   - 接球：手臂平台一直追著「現在的球」→ 球先貼到前臂、沿著前臂滑 0.1～0.13 秒，遊戲才算碰到彈出去（看起來黏黏的、慢半拍）
//     → 平台先擺到「之後會碰到球的那一點」（照 vbRecvStep 同一套判定往前算球路），球一到就彈走
//   - 碰球那一下：自己的手被球推一下再彈回來（舉球往下沉、接球往下壓、攔網往後推、扣球頓一下），只動畫面
const FPB_RP = new THREE.Vector3(), FPB_RV = new THREE.Vector3(), FPB_RA = new THREE.Vector3();
function fpbRecvAt() {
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
    if (prev == null || t >= 0.8 || t >= bt) continue;
    bt = t; best = (FPBODY.rp || (FPBODY.rp = new THREE.Vector3())).copy(P);
  }
  FPBODY.rt = bt; return best;
}
// 07-net.js realSync：自己的墊球目標（avatar-real.js bumpOnBall 把前臂平台轉到球貼在上面）
function fpbBumpTarget(av, cur) {
  if (av !== TP.av || !FPBODY.act) return cur;
  const P = fpbRecvAt(); if (!P) return cur; if (!cur) return P;
  // 球還遠：手臂迎向來球（第一人稱看得到前臂伸出去）；碰到前 0.15 秒收到碰球點等球（球到了才碰，不會貼著手臂滑）
  const w = clamp(1 - (FPBODY.rt - 0.05) / 0.15, 0, 1); return (FPBODY.rb || (FPBODY.rb = new THREE.Vector3())).copy(cur).lerp(P, w * w * (3 - 2 * w));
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
    if (prev == null || t >= 0.8 || t >= bt) continue;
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
//     描邊 FPC.NO 內不畫（手臂被切開時看進去不會是深色的殼）。前臂、手照畫；第一人稱畫自己時布料只畫外面那一面
const FPC = { c: { value: new THREE.Vector3() }, r: { value: 0 }, n: { value: 0 }, nc: { value: 0 }, no: { value: 0 }, R: 0.32, N: 0.1, NC: 0.16, NO: 0.3 };   // 手臂已經轉開（fpbArmClear），這裡只是保險
function fpcMat(m, kind = 'n') {
  const c = m.clone(), ob = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  c.onBeforeCompile = (sh, r) => {
    if (ob) ob.call(m, sh, r);
    sh.uniforms.uFpcC = FPC.c; sh.uniforms.uFpcR = FPC.r; sh.uniforms.uFpcN = FPC[kind];
    sh.vertexShader = 'varying vec3 vFpcW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFpcW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec3 uFpcC;\nuniform float uFpcR;\nuniform float uFpcN;\nvarying vec3 vFpcW;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uFpcR > 0.0 && vFpcW.y < uFpcC.y - 0.02 && distance(vFpcW, uFpcC) < uFpcR) discard;\n if (distance(vFpcW, uFpcC) < uFpcN) discard;');
  };
  if (c.side === THREE.DoubleSide) c.side = THREE.FrontSide;   // 布料（球衣、褲子）只畫外面：鏡頭貼近時不會看到裡面那一面
  c.customProgramCacheKey = () => key() + '|fpc';
  return c;
}
// 換上／換回：頭上的東西（臉、頭髮、帽子）本來就藏起來，不用換
function fpcSwap(av, on) {
  const R = av.real; if (!R || !R.root || R.fpcOn === on) return; R.fpcOn = on;
  const head = R.B.head;
  R.root.parent.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let p = o.parent; p; p = p.parent) if (p === head) return;
    if (on) { if (!o.userData.fpcM || o.userData.fpcSrc !== o.material) { o.userData.fpcSrc = o.material; o.userData.fpcM = fpcMat(o.material, o.userData.of ? 'no' : o.name === 'Human' || o.name === 'handDetail' ? 'n' : 'nc'); } o.material = o.userData.fpcM; }
    else if (o.userData.fpcSrc) o.material = o.userData.fpcSrc;
  });
}
FPBODY.C = FPC;
