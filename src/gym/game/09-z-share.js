// ---- 分享成績圖（12-16 使用者：照這場最好的項目，從他那個動作最好看的一瞬間拍一張；攻擊＝空中拉弓、攔網＝攔網英姿…；
//   畫面要有球、不要特效和軌跡；視角用「側面」或「背後看對面」；IG 限動大小、有 playone.fyi、字要少）
//   比賽中：自己每碰一次球，把精華錄影緩衝（HL.buf，本來就在錄，每 33 ms 一格）碰球前 1.3 秒～後 0.17 秒的那幾格留下來（只留每一類最好的一次，
//     不另外錄、不上傳、不佔流量）；結算面板按「分享」才在自己的裝置上用這幾格重建那一瞬間、拍一張、疊上數據
const SHARE = { best: {}, el: null };
const SHARE_CAT = { spike: 'atk', tip: 'atk', hit: 'atk', block: 'blk', serve: 'srv', bump: 'rcv', overhead: 'set', set: 'set' };
const SHARE_HX = ['atk', 'blk', 'srv', 'rcv', 'set'];   // 結算六角圖的順序（js/match-result.js HEX：攻擊、攔網、發球、接球、舉球）
const SHARE_TAG = { atk: '攻擊', blk: '攔網', srv: '發球', rcv: '接球', set: '舉球' };
function shareReset() { SHARE.best = {}; }
// 09-replay.js hlTouch 每次有人碰球都會呼叫；只記自己的
function shareNote(id, k, spd) {
  if (!VM.on || RP.on || !id || (id !== vmMe() && !(window.__share && window.__share.any))) return;   /* 測試（?debug）：電腦對打時把電腦當成自己 */
  const c = SHARE_CAT[k]; if (!c) return;
  const t = performance.now() / 1000;
  setTimeout(() => { try { shareKeep(c, k, +spd || 0, t, id); } catch (e) { console.warn('[分享圖]', e); } }, 200);   // 等碰球後那幾格也錄進來
}
function shareKeep(c, k, spd, t, id) {
  let fr = HL.buf.filter((f) => f.t >= t - 1.3 && f.t <= t + 0.17); if (fr.length < 6) return;
  if (id !== vmMe()) fr = fr.map((f) => ({ ...f, p: f.p.map((r) => (r[0] === id ? ['me', ...r.slice(1)] : r[0] === 'me' ? ['spect', ...r.slice(1)] : r)) }));   // 測試：那個電腦當成自己
  const at = fr.reduce((a, f) => (Math.abs(f.t - t) < Math.abs(a.t - t) ? f : a)), me = at.p.find((r) => r[0] === 'me'); if (!me) return;
  const pose = me[5], y = +me[3] || 0;
  let sc = spd;   // 同一類比較：扣球、發球看球速；攔網、跳發看跳多高；接球撲救的比站著接的好看
  if (c === 'atk') sc += k === 'spike' ? 40 : 0;
  else if (c === 'blk' || c === 'srv') sc += y * 30;
  else if (c === 'rcv') sc = (pose >= 10 && pose <= 12 ? 50 : 0) + Math.min(spd, 20);
  else sc = 10 + Math.random();
  const b = SHARE.best[c]; if (b && b.sc >= sc) return;
  SHARE.best[c] = { sc, k, t, fr };
}
// ---- 重建那一瞬間拍照：暫時藏掉場上真的人、球、特效和軌跡，用錄下來的那幾格擺出每個人的姿勢和球，拍完全部收回
//   新角色的頭、頭髮要等載入完才顯示（avatar-real.js R.ready），所以先做好人、等最多 4 秒，再一口氣擺好拍照（拍照那一下不會跨過任何一格畫面）
async function shareShot(c, W = 720, H = 1280) {
  const B = SHARE.best[c]; if (!B) return null;
  // 碰球那一刻：錄影每 0.033 秒一格，快的扣球一格就飛 80 公分，最近的那格常常球已經離手 → 自己補一格「剛好碰球的時間」：
  //   人照前後兩格內插、球照碰之前那兩格的速度往前推到碰球時間（碰之前的球路，球就會剛好在手上）
  let ib = 0; for (let i = 0; i < B.fr.length; i++) if (B.fr[i].t <= B.t) ib = i;
  const f0 = B.fr[ib], f1 = B.fr[ib + 1] || f0, fp = B.fr[ib - 1] || f0, k = f1.t > f0.t ? clamp((B.t - f0.t) / (f1.t - f0.t), 0, 1) : 0, dtb = f0.t - fp.t;
  const fx = { t: B.t, p: f0.p.map((r) => { const q = f1.p.find((r2) => r2[0] === r[0]) || r; return [r[0], r[1] + (q[1] - r[1]) * k, r[2] + (q[2] - r[2]) * k, r[3] + (q[3] - r[3]) * k, r[4], ...r.slice(5)]; }),
    b: f0.b.map((r) => { const q = fp.b.find((r2) => r2[0] === r[0]); const u = q && dtb > 0.005 ? (B.t - f0.t) / dtb : 0; return [r[0], r[1] + (r[1] - (q ? q[1] : r[1])) * u, r[2] + (r[2] - (q ? q[2] : r[2])) * u, r[3] + (r[3] - (q ? q[3] : r[3])) * u, ...r.slice(4)]; }) };
  const fr = B.fr.slice(0, ib + 1).concat([fx]), at = fx, ia = fr.length - 1;
  const tmp = new THREE.Group(), made = [], hid = [];
  const people = at.p.filter((p) => p[0] === 'me' || Math.hypot(p[1] - (at.p.find((q) => q[0] === 'me') || p)[1], p[2] - (at.p.find((q) => q[0] === 'me') || p)[2]) < 9);   // 太遠的人拍不到，不用做
  for (const p of people) { const av = makeAvatar(p[6] || '#F2B705', p[8], Number.isInteger(p[10]) ? p[10] : -1, p[11] || null); REAL_AVS.delete(av); made.push({ g: av.g, av, p }); }
  await Promise.race([Promise.all(made.map((m) => (m.av.real && m.av.real.ready) || null)), new Promise((r) => setTimeout(r, 4000))]);
  const hide = (o) => { if (o && o.visible) { o.visible = false; hid.push(o); } };
  const balls0 = new Map();
  try {
    // 照重播（09-replay.js rpStep）的做法從這段錄影的第一格一路播到碰球那一格：動作才接得上、手才會找到球（realSync 的扣球手找球、墊球平台貼球）
    scene.add(tmp); for (const m of made) { tmp.add(m.g); REAL_AVS.add(m.av); }
    let mePos = null, meFwd = null, meY = 0; const others = [];
    for (let fi = 0; fi <= ia; fi++) {
      const f = fr[fi], dt = fi ? clamp(f.t - fr[fi - 1].t, 0.001, 0.1) : 1 / 30;
      for (const [id, x, y, z, , sk] of f.b) { let m = balls0.get(id); if (!m) { m = newBallMesh(); tmp.add(m); balls0.set(id, m); } m.visible = true; m.position.set(x, y, z); m.userData.seen = fi; }
      for (const m of balls0.values()) if (m.userData.seen !== fi) m.visible = false;
      for (const { av, p } of made) {
        const r = f.p.find((q) => q[0] === p[0]); av.g.visible = !!r; if (!r) continue;
        const [id, x, z, y, yaw, poseC, , , , bs] = r;
        av.g.position.set(x, 0, z); av.g.rotation.y = yaw + Math.PI; av.body.position.y = y || 0;
        if (av.poseC !== poseC) { av.poseC = poseC; av.poseT = 0; } av.poseT = (av.poseT || 0) + dt;
        av.fall = poseC >= 10 && poseC <= 12 ? { a: 1, d: DIVE_D[poseC - 10] } : poseC === 24 ? { a: 1, d: 0, fish: 'slip' } : null;
        avDrive(av, poseC === 9 ? avBlockPose(bs || 0) : avPoseOf(poseC, av.poseT / 0.45), fi === ia ? 0.7 : 0.4, 0, (y || 0) > 0.08);
        if (poseC >= 25 && poseC <= 28) { let tb = null, td = 0.9; for (const b of f.b) { const d = b[4] === 1 ? Math.hypot(b[1] - x, b[3] - z) : 9; if (d < td) { td = d; tb = balls0.get(b[0]); } } avTossHand(av, tb, av.poseT, poseC < 27 ? AI_TOSS_REL : JS_REL, poseC === 25 || poseC === 28); } else av._toB = null;
        if (fi === ia) { if (id === 'me') { mePos = new THREE.Vector3(x, 0, z); meFwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)); meY = y || 0; } else others.push(new THREE.Vector3(x, 1.2 + (y || 0), z)); }
      }
      // 最後幾格：自己那個人的手去找球（遊戲裡發球手找拋起來的球、接球平台貼球都是這樣做的，錄影沒記這些）
      if (fi >= ia - 3) { const M = made.find((m) => m.p[0] === 'me'); if (M) { let nb = null, nd = 1.6; const G = M.av.g.position; for (const m of balls0.values()) if (m.visible) { const d = Math.hypot(m.position.x - G.x, m.position.z - G.z); if (d < nd) { nd = d; nb = m; } }
        M.av._srvBall = c === 'srv' ? nb : null; if (c === 'rcv' && nb) M.av._tk = 'bump'; } }
      for (const { av } of made) av._rt = performance.now() - dt * 1000;
      realSync();
    }
    // 碰球那一刻的姿勢（12-16 使用者：扣球球點太後面、接球手沒做接球姿勢）：錄影記的是「動作代碼＋開始多久」，碰球那一格常常還在拉弓、跑步，
    //   拍照這一格直接擺成這個動作真正碰到球的樣子：攻擊、發球＝揮臂打到球（手臂往前上方伸直）；接球＝前臂併好的平台（撲救就照撲救）；舉球＝兩手在額頭上方包球
    { const M = made.find((m) => m.p[0] === 'me'), r = M && at.p.find((q) => q[0] === 'me');
      if (M && r) { const pc = r[5], air = (r[3] || 0) > 0.08;
        const hit = c === 'atk' || c === 'srv' ? [4, 0.07] : c === 'rcv' ? (pc >= 10 && pc <= 12 ? null : [21, 0]) : c === 'set' ? (pc === 22 || pc === 23 ? [22, 0] : [20, 0]) : null;
        if (c === 'rcv') { const G = M.av.g.position, yaw = M.av.g.rotation.y - Math.PI, P = new THREE.Vector3(G.x - Math.sin(yaw) * 0.5, 0.8, G.z - Math.cos(yaw) * 0.5); let nb = null, nd = 3; for (const m of balls0.values()) if (m.visible) { const d = m.position.distanceTo(P); if (d < nd) { nd = d; nb = m; } } if (nb) nb.position.copy(P); }   // 接球：球先擺到腰前，手的平台才會去貼它
        if (hit) for (let i = 0; i < 10; i++) { const av = M.av; av.poseC = hit[0]; av.poseT = hit[1]; av.fall = null; avDrive(av, c === 'rcv' ? avMix(AVP.bumpHit, AVP.bump, 0.4) : avPoseOf(hit[0], 0.08), 1, 0, air); av._step = null;   /* 接球：碰球那下的平台（手往前伸、膝蓋半蹲），21 號是等球的深蹲、手垂到膝蓋 */ if (c === 'rcv') av._tk = 'bump'; for (const { av: a2 } of made) a2._rt = performance.now() - 1000 / 30; realSync(); } } }
    // 碰球那一刻球一定在手上（12-16 使用者「這些都不是要接觸到球的那一刻」）：擺好姿勢後，把球放到這個動作碰球的部位——
    //   攻擊、發球＝揮臂手掌；舉球＝兩手中間上方；攔網＝兩手中間前方；接球＝兩前臂併起來的平台。離太遠（錄錯格）就不動
    { const M = made.find((m) => m.p[0] === 'me'), Bn = M && M.av.real && M.av.real.B;
      if (Bn && Bn.hand_l && Bn.hand_r) {
        const W = (b) => b.getWorldPosition(new THREE.Vector3()), hl = W(Bn.hand_l), hr = W(Bn.hand_r), mid = hl.clone().add(hr).multiplyScalar(0.5), R = BALL_R * BALL_VIS;
        const yaw = M.av.g.rotation.y - Math.PI, fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        // 球心放在碰球那一面外面「半徑＋手（前臂）厚度」的地方，球表面剛好貼著、不會穿進手裡（12-16 使用者：球穿模了）
        const up = new THREE.Vector3(0, 1, 0), out = (p, dir, gap) => p.clone().addScaledVector(dir.normalize(), R + gap);
        let tgt;
        if (c === 'atk' || c === 'srv') { const h = M.av.left ? hl : hr; tgt = out(h, fw.clone().multiplyScalar(0.75).addScaledVector(up, 0.65), 0.05); }   // 掌心朝前上方
        else if (c === 'set') tgt = out(mid, up.clone().addScaledVector(fw, 0.25), 0.02);   // 兩手包在球下面
        else if (c === 'blk') tgt = out(mid, fw.clone().addScaledVector(up, 0.15), 0.05);   // 手掌前面
        else { const e = W(Bn.lowerarm_l).add(W(Bn.lowerarm_r)).multiplyScalar(0.5); tgt = out(e.lerp(mid, 0.55), fw.clone().addScaledVector(up, 0.9), 0.045); }   // 前臂平台上方偏前
        let nb = null, nd = 1.5; for (const m of balls0.values()) if (m.visible) { const d = m.position.distanceTo(tgt); if (d < nd) { nd = d; nb = m; } }
        if (nb) nb.position.copy(tgt);
      } }
    for (const { av } of made) { REAL_AVS.delete(av); if (typeof LIVE_AVS !== 'undefined') LIVE_AVS.delete(av); }
    if (!mePos) return null;
    // 場上真的東西先藏起來（場館、燈光、地圖不動）；做好的人先拿出來，不然整組被當成人藏掉
    scene.remove(tmp);
    hide(ballsGroup); hide(TP.av && TP.av.g); hide(TP.ball); hide(hands); hide(typeof FOOT_SH !== 'undefined' && FOOT_SH.mesh);
    for (const a of VM.ai.values()) { hide(a.av && a.av.g); hide(a._toss); }
    for (const p2 of NET.peers.values()) { hide(p2.av && p2.av.g); hide(p2.ball); }
    const isFx = (o) => o.isSprite || o.isLine || o.isPoints || o.renderOrder > 0 || (o.isMesh && o.material && [].concat(o.material).some((m) => m.transparent && (m.depthWrite === false || m.blending !== THREE.NormalBlending)));   // 透明但會寫深度的（記分板螢幕）不算特效，藏了會變一塊黑框
    const big = (o) => { let n = 0; o.traverse(() => n++); return n > 300; };
    for (const top of scene.children) { if (!top.visible || top.isLight || top === camera || (top.isGroup && big(top))) continue; let sk = false; top.traverse((q) => { if (q.isSkinnedMesh) sk = true; }); if (sk) { hide(top); continue; } top.traverse((o) => { if (o.visible && !o.isLight && isFx(o)) hide(o); }); }
    scene.add(tmp);
    // 球：碰球那一格看得到的、離手最近的那顆
    let ball = null, bd = 9;
    const hand = mePos.clone().setY(c === 'rcv' ? 0.85 + meY : 2.3 + meY);
    for (const m of balls0.values()) if (m.visible) { const d = m.position.distanceTo(hand); if (d < bd) { bd = d; ball = m.position.clone(); } }
    if (bd > 2.5) ball = null;
    // 鏡頭：側面（左右兩邊）、背後看對面。人＋球整個放進畫面上半部（下半部要放字），算距離讓整個人＋球約占畫面一半高
    const top = Math.max(1.9 + meY, ball ? ball.y + 0.3 : 0), bot = c === 'rcv' ? 0 : Math.max(0, meY - 0.1), mid = (top + bot) / 2, ext = top - bot + 0.5;
    const ctr = ball ? mePos.clone().lerp(ball, 0.35).setY(mid) : mePos.clone().setY(mid);
    const ar = MAPX.kind === 'arena', P = ar ? [[-ARENA_X, -ARENA_Z], [ARENA_X, ARENA_Z]] : outlinePoly(), xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
    const inX = (v) => clamp(v, Math.min(...xs) + 0.3, Math.max(...xs) - 0.3), inZ = (v) => clamp(v, Math.min(...zs) + 0.3, Math.max(...zs) - 0.3);
    const FW = 46, TW = Math.tan((FW * Math.PI) / 360), K = 1.5, UP = 0.33;   // 畫面高的 1.5 倍來算，只取上面那一段：人在畫面 33% 高的地方
    const cam = new THREE.PerspectiveCamera((Math.atan(TW * K) * 360) / Math.PI, W / (H * K), 0.05, 400);
    cam.setViewOffset(W, H * K, 0, H * (K / 2 - UP), W, H);
    const dist = clamp(ext / 0.55 / (2 * TW), 2.6, 8);
    let best = null, bs = -1e9;
    for (const [nm, a0] of [['side', 90], ['side', -90], ['back', 180]]) {
      const r = (a0 * Math.PI) / 180, cx = meFwd.x * Math.cos(r) - meFwd.z * Math.sin(r), cz = meFwd.x * Math.sin(r) + meFwd.z * Math.cos(r);
      const want = new THREE.Vector3(ctr.x + cx * dist, mid + (nm === 'back' ? 0.35 : 0), ctr.z + cz * dist), pos = new THREE.Vector3(inX(want.x), want.y, inZ(want.z));
      cam.position.copy(pos); cam.lookAt(ctr); cam.updateMatrixWorld(true);
      const pin = (v) => { const q = v.clone().project(cam); return q.z < 1 && Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.95 ? 1 : -3; };
      let sc = pin(mePos.clone().setY(bot)) + pin(mePos.clone().setY(1.75 + meY)) + (ball ? pin(ball) * 1.5 : 0) - pos.distanceTo(want) * 0.6;   // 被牆擋住拉近的扣一點
      { const C = VM.c || { x: 0, z: 0, rot: 0 }, [a1, z1] = toLocalOf(C, pos.x, pos.z), [b1] = toLocalOf(C, ctr.x, ctr.z); if (Math.sign(a1) !== Math.sign(b1) && Math.abs(a1) > 0.05) sc -= 2.5; if (Math.abs(a1) < 1.2 && Math.abs(z1) < 6.5) sc -= 2; }   // 隔著網子、在網子正下方（網子擋住人）
      for (const o of others) if (Math.hypot(o.x - pos.x, o.z - pos.z) < 1.1) sc -= 3;   // 鏡頭擺在別人身上（拍到一整片衣服）
      for (const o of others) { const u = ctr.clone().sub(pos), L = u.length(); u.divideScalar(L); const t = o.clone().sub(pos).dot(u); if (t > 0.3 && t < L - 0.4 && o.clone().sub(pos).addScaledVector(u, -t).length() < 0.55) sc -= 1.2; }   // 有人擋在前面
      if (c === 'blk') { if (nm === 'back') sc += 0.5; } else if (nm === 'side') sc += 0.5;   // 攔網從背後看對面；其他從側面（接球、舉球從背後看，球常被身體擋住）
      if (sc > bs) { bs = sc; best = pos; }
    }
    cam.position.copy(best); cam.lookAt(ctr); cam.updateMatrixWorld(true);
    if (window.__share) SHARE.dbg = { me: mePos.toArray(), meY, ball: ball && ball.toArray(), cam: best.toArray(), dist };
    // 用遊戲的畫布直接畫一張（顏色跟遊戲裡一樣），畫完馬上讀出來再把大小換回去
    const sz = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio();
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    scene.updateMatrixWorld(true); renderer.render(scene, cam);
    const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(renderer.domElement, 0, 0, W, H);
    renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false);
    return out;
  } finally {
    for (const o of hid) o.visible = true;
    scene.remove(tmp); for (const m of made) { if (m.g.parent) m.g.parent.remove(m.g); if (typeof rpDispose === 'function') rpDispose(m.g); if (m.av && m.av.real) m.av.real.dead = true; }
    if (window.wakeRender) window.wakeRender(300);
  }
}
// ---- 疊上數據做成 1080×1920（IG 限動）
async function shareCard(info) {
  const has = SHARE_HX.map((c, i) => [c, +(info.hx || [])[i] || 0]).filter(([c]) => SHARE.best[c]).sort((a, b) => b[1] - a[1]);
  if (!has.length) return null;
  const c = has[0][0], photo = await shareShot(c); if (!photo) return null;
  try { await Promise.all(['400 60px Anton', '900 40px "Noto Sans TC"', '500 40px "Noto Sans TC"'].map((f) => document.fonts.load(f))); } catch (_) {}
  const s = info.st || {}, spk = info.spk || {}, n = (v) => String(Math.max(0, v | 0));
  const km = Math.round(+spk.k || 0), hgt = +spk.h || 0;
  const D = {
    atk: km > 0 && km < 200 ? [String(km), 'km/h', '最快扣球', [[n(s.k + (s.op | 0)), '攻擊得分'], [n(s.sp), '攻擊'], hgt > 1 && hgt < 5 ? [hgt.toFixed(2), '最高打點 m'] : [n(s.kb), '被攔']]] : [n(s.k + (s.op | 0)), '', '攻擊得分', [[n(s.sp), '攻擊'], [n(s.t), '碰球'], [n(s.ek), '攻擊失誤']]],
    blk: [n(s.b), '', '攔網得分', [[n(s.bt), '攔網碰球'], [n(s.k + (s.op | 0)), '攻擊得分'], [n(s.t), '碰球']]],
    srv: [n(s.a), '', 'ACE', [[n(s.sv), '發球'], [n(s.av), '逼對手接飛'], [n(s.es), '發球失誤']]],
    rcv: [n(s.rc), '', '接球', [[n(s.fs), '救球'], [n(s.t), '碰球'], [n(s.eb), '接球失誤']]],
    set: [n(s.as), '', '助攻', [[n(s.st), '舉球'], [s.sn ? `${s.sg | 0}/${s.sn | 0}` : n(s.sg), '好舉球'], [n(s.t), '碰球']]],
  }[c];
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const g = cv.getContext('2d');
  g.fillStyle = '#0B1B3A'; g.fillRect(0, 0, 1080, 1920);
  const k = Math.max(1080 / photo.width, 1920 / photo.height) * 1.04, pw = photo.width * k, ph = photo.height * k;
  g.drawImage(photo, (1080 - pw) / 2, 0, pw, ph);   // 照片本身已經把人放在上半部，下面留給數據
  let gr = g.createLinearGradient(0, 0, 0, 1920);
  gr.addColorStop(0, 'rgba(11,27,58,.55)'); gr.addColorStop(0.16, 'rgba(11,27,58,0)'); gr.addColorStop(0.52, 'rgba(11,27,58,0)'); gr.addColorStop(0.78, 'rgba(11,27,58,.92)'); gr.addColorStop(1, '#0B1B3A');
  g.fillStyle = gr; g.fillRect(0, 0, 1080, 1920);
  const skew = (x, y, w, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + w + 8, y); g.lineTo(x + w - 8, y + h); g.lineTo(x - 8, y + h); g.closePath(); g.fill(); };
  // 上：PLAY ONE＋勝負比分
  g.textBaseline = 'alphabetic'; g.font = '400 64px Anton'; g.fillStyle = '#FFF4DF'; g.fillText('PLAY', 64, 120); g.fillStyle = '#FFB81C'; g.fillText('ONE', 64 + g.measureText('PLAY ').width, 120);
  const res = `${info.won ? '勝' : '敗'} ${String(info.score || '').slice(0, 12)}`; g.font = '900 40px "Noto Sans TC"'; const rw = g.measureText(res).width + 44;
  skew(1016 - rw, 74, rw, 62, info.won ? '#D8583A' : '#3A4A63'); g.fillStyle = '#FFF4DF'; g.fillText(res, 1016 - rw + 22, 120);
  // 下：名字、項目標籤、大數字、三格
  const [big, unit, sub, row] = D;
  g.font = '900 56px "Noto Sans TC"'; g.fillStyle = '#FFF4DF'; g.fillText(String(info.name || '').slice(0, 10), 64, 1176);
  g.font = '900 44px "Noto Sans TC"'; const tw = g.measureText(SHARE_TAG[c]).width + 52; skew(64, 1204, tw, 68, '#FFB81C'); g.fillStyle = '#0B1B3A'; g.fillText(SHARE_TAG[c], 90, 1254);
  g.font = '400 300px Anton'; const bw = g.measureText(big).width; g.lineWidth = 12; g.strokeStyle = '#0B1B3A'; g.lineJoin = 'round'; g.strokeText(big, 58, 1556); g.fillStyle = '#FFB81C'; g.fillText(big, 58, 1556);
  if (unit) { g.font = '900 60px "Noto Sans TC"'; g.fillStyle = '#FFF4DF'; g.fillText(unit, 58 + bw + 18, 1556); }
  g.font = '500 40px "Noto Sans TC"'; g.fillStyle = 'rgba(255,244,223,.9)'; g.fillText(sub, 64, 1610);
  g.fillStyle = 'rgba(255,244,223,.25)'; g.fillRect(64, 1648, 952, 3);
  let x = 64; for (const [v, l] of row) { g.font = '400 96px Anton'; g.fillStyle = '#FFF4DF'; g.fillText(v, x, 1770); const w1 = g.measureText(v).width; g.font = '500 34px "Noto Sans TC"'; g.fillStyle = 'rgba(255,244,223,.85)'; g.fillText(l, x, 1816); x += Math.max(w1, g.measureText(l).width) + 56; }
  g.font = '400 40px Anton'; g.fillStyle = '#1E9489'; g.textAlign = 'right'; g.fillText('PLAYONE.FYI', 1016, 1876); g.textAlign = 'left';
  return cv;
}
// ---- 預覽＋分享／下載（手機用系統分享，可以直接丟 IG 限動；電腦下載）
async function shareOpen(info) {
  let cv = null; try { cv = await shareCard(info); } catch (e) { console.error('[分享圖]', e); }
  if (!cv) { toast('這場沒有可以分享的畫面'); return; }
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9)); if (!blob) return;
  const file = new File([blob], 'playone.jpg', { type: 'image/jpeg' }), url = URL.createObjectURL(blob);
  if (!SHARE.el) {
    const st = document.createElement('style'); st.textContent = `.sh-wrap{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;gap:18px;background:rgba(8,14,26,.86);padding:12px}
.sh-wrap[hidden]{display:none}.sh-wrap img{max-height:calc(100% - 24px);max-width:56vw;border:2px solid #FFF4DF;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.sh-btns{display:flex;flex-direction:column;gap:10px}.sh-btns button,.sh-btns a{font:900 18px 'Noto Sans TC',sans-serif;padding:12px 22px;border:2px solid #101723;border-radius:6px;cursor:pointer;text-align:center;text-decoration:none;color:#101723;background:#FFF4DF}
.sh-btns .go{background:#FFB81C}`;
    document.head.appendChild(st);
    SHARE.el = document.createElement('div'); SHARE.el.className = 'sh-wrap'; SHARE.el.innerHTML = '<img alt="分享成績圖"><div class="sh-btns"><button type="button" class="go" data-sh="share">分享</button><a data-sh="dl" download="playone.jpg">下載</a><button type="button" data-sh="x">關閉</button></div>';
    document.body.appendChild(SHARE.el);
  }
  const E = SHARE.el, sb = E.querySelector('[data-sh="share"]'), dl = E.querySelector('[data-sh="dl"]');
  if (SHARE.url) URL.revokeObjectURL(SHARE.url); SHARE.url = url;
  E.querySelector('img').src = url; dl.href = url;
  const can = !!(navigator.canShare && navigator.canShare({ files: [file] })); sb.hidden = !can;
  sb.onclick = () => { navigator.share({ files: [file], text: 'playone.fyi' }).catch(() => {}); };
  E.querySelector('[data-sh="x"]').onclick = () => { E.hidden = true; };
  E.hidden = false;
}
window.VBShareCard = { has: () => SHARE_HX.some((c) => SHARE.best[c]), open: shareOpen };
if (/[?&]debug(&|$)/.test(location.search)) window.__share = { SHARE, HL, shareShot, shareCard, shareOpen, async poseShot(code, tk, n = 10) {   // 測試：單獨擺一個姿勢拍側面
  const av = makeAvatar('#F2B705', null, 0); await (av.real && av.real.ready); const tmp = new THREE.Group(); scene.add(tmp); tmp.add(av.g); av.g.position.set(0, 0, 8); av.g.rotation.y = Math.PI; REAL_AVS.add(av);
  const B0 = newBallMesh(); B0.position.set(0, 0.8, 7.5); tmp.add(B0);
  for (let i = 0; i < n; i++) { av.poseC = code; av.poseT = 0.1; avDrive(av, typeof code === 'number' ? avPoseOf(code, 0.08) : avMix(AVP.bumpHit, AVP.bump, +code), 1, 0, false); if (tk) av._tk = tk; av._rt = performance.now() - 33; realSync(); }
  const Bn = av.real.B, W = (b) => b.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), info = { pel: W(Bn.pelvis), kn: W(Bn.calf_l), hl: W(Bn.hand_l), hr: W(Bn.hand_r), bumpW: av.real.bumpW, tk: av._tk };
  const cam = new THREE.PerspectiveCamera(40, 0.75, 0.05, 100); cam.position.set(3, 1, 8); cam.lookAt(0, 0.9, 8); renderer.render(scene, cam); const out = renderer.domElement.toDataURL('image/jpeg', 0.85);
  REAL_AVS.delete(av); scene.remove(tmp); return { info, out };
} };   // 測試用（只有 ?debug）
