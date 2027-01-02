// ---------------------------------------------------------------- 電腦等球時的站姿和看哪裡（12-24）
// 使用者 12-24「電腦在場上很生硬」「不會死板的站著」：以前沒輪到接球就直直站著、球在對面時身體固定朝正前方。
//   站姿：站著和蹲低之間，球越快要過來蹲越低；每個人習慣的高低不一樣。看哪裡：身體朝著球，最多往旁邊轉 50 度（不會背對網子）
// 只動畫面、每台自己算，連線資料不變；這兩個只有 2 對 2（3～6 人的壓低在 07-z-ready.js，身體跟著球在 ailTurn）。墊步、轉身追球、得分反應在 07-z-life.js
const AIL = { side: 0.87 };
const ailBend = (a) => a._ailB ?? (a._ailB = 0.8 + 0.4 * ((String(a.id).split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) * 2654435761 >>> 0) / 4294967296));
function ailOn() { return VM.on && !VM.six && (VM.phase === 'rally' || VM.phase === 'serve'); }
// 要蹲多低（0＝站著、1＝接球準備那麼低）
function ailLow(a, B, dt) {
  const sd = vmSide(a.team), T = vmTouchNow(); let w = 0.22;
  const srv = VM.host ? vmServer() : VM.srvId, fly = T.serve;
  if (VM.phase === 'serve') w = !srv || vmTeamOf(srv) === a.team ? 0.24 : emoTossed() ? 0.72 : 0.42;
  else if (B) w = fly && T.team !== a.team ? 0.75 : T.team !== a.team ? (T.n >= 2 ? 0.7 : T.n === 1 ? 0.45 : 0.36) : T.n >= 3 || Math.sign(B.x) !== sd ? 0.36 : T.last === a.id ? 0.24 : 0.4;
  w = clamp(w * ailBend(a), 0, 0.85); a._ailW = (a._ailW ?? w) + (w - (a._ailW ?? w)) * Math.min(1, dt * 5); return a._ailW;
}
function ailPose(a, B, dt) { return { ...avMix(AVP.idle, AVP.ready, ailLow(a, B, dt)), rest: true }; }
// 球在對面時臉朝哪：朝球（發球前看發球的人），最多往旁邊轉 50 度
function ailFace(net, x, z, b) {
  let px, pz; if (b) { px = b.m.position.x; pz = b.m.position.z; } else { const srv = VM.host ? vmServer() : VM.srvId, q = srv && vmPosNow(srv); if (!q) return net; [px, pz] = vmW(q.x, q.z); }
  const d = okAng(Math.atan2(px - x, pz - z) - net);
  return Math.abs(d) > 2.2 ? net : net + clamp(d, -AIL.side, AIL.side);   // 在正後面（自己隊發球）：看對面就好，不扭著脖子
}
/* 27-01-02 使用者「電腦互動性」：3～6 人球在對面時只有頭在看，身體一直朝正前方 → 身體也慢慢跟著球轉。回傳要偏多少（弧度）
     慢半拍、差 8 度以上才動、每秒最多 31 度、最多偏 40 度：球來回過網不會左右甩。站在網前 1.5 m 內（準備攔網）照舊正對網子
     每秒 31 度比手機省計算的門檻（07-z-ready.js 0.6）慢，站著的人不會變回每張都算；腳照腳步程式踩著，轉超過 34 度才踏一步 */
function ailTurn(a, net, x, z, b, dt) {
  const L = (y) => clamp(okAng(y - net), -0.7, 0.7), v = L(a.av.g.rotation.y), s = a._lf || (a._lf = { v, t: v });
  s.t += ((a.blk || Math.abs(vmL(x, z)[0]) < 1.5 ? 0 : L(ailFace(net, x, z, b))) - s.t) * Math.min(1, dt * 3.5); const e = s.t - s.v, d = Math.abs(e); s.on = d > (s.on ? 0.03 : 0.14);
  if (s.on) s.v += Math.sign(e) * Math.min(d, Math.min(0.55, d * 3) * dt); return s.v;
}
/* 27-01-02 隊友得分：轉過去看他（lifeOnPoint 決定誰看、慢多久）。頭本來就轉得動 60 度，身體轉到差 30 度就好；開始走路、球拋起來就放掉。回傳面向，null＝沒在看 */
function ailSee(a, x, z, sp) {
  const s = a._see, av = a.av, u = s && performance.now() - s.t0, q = s && lifePos(s.id); av._see = null; if (!s || u < 0) return null;
  if (!q || LIFE.stop || u > (sp > 1.5 ? 500 : 1600)) return a._see = null;
  if (sp > 1.5) return null;   // 得分那一刻還在跑：先煞住再看
  const [wx, wz] = vmW(q[0], q[1]), y = av.g.rotation.y, d = okAng(Math.atan2(wx - x, wz - z) - y);
  av._see = { x: wx, y: 1.7, z: wz }; return y + Math.sign(d) * Math.max(0, Math.abs(d) - 0.5);
}
/* 12-25 使用者「電腦要舉球的時候還是沒有面向要舉的方向」：以前身體一直對著球（＝傳球的人），球卻往旁邊出去
   → 球再 1 秒到手上就慢慢轉向要舉的那一邊（6 對 6、小人數＝4 號位，自己就站在 4 號位邊上才轉另一邊；2 對 2＝隊友要打的地方），
     舉出去那一下照球真正飛的方向；球還停在手上時轉完；往身後飛＝背舉，身體不轉。人也挪到球在額頭前 25 公分（最多挪 0.45 m）。
   只動畫面、每台自己算，判定和連線資料不變。回傳 null＝沒在舉球；{ ry 面向, x, z 人畫在哪, back 背舉 } */
function ailSetFace(a, x, z, b, Pa, Bl, dt) {
  const now = performance.now(); let s = a._sf;
  const hit = a.pose === 2 || a.pose === 23 || a.pose === 3, busy = VM.host ? a.swingT > 0.02 : a.pose > 0, live = VM.phase === 'rally' && !!b && !!Bl;
  if (live && !b.floorHit && (!s || !s.hit) && a.y < 0.9 && vmAnticRole(a, Pa, Bl) === 'set') {
    const v = b.v, p = b.m.position, low = vmAnticLow(b), y0 = low ? 1.1 : 2.3, d = v.y * v.y + 19.6 * (p.y - y0), tb = d < 0 ? 0 : (v.y + Math.sqrt(d)) / 9.8, px = p.x + v.x * tb, pz = p.z + v.z * tb;
    if (tb / (VB.ts || 1) < 1.05 && Math.hypot(px - x, pz - z) < 1.7) {
      const sd = vmSide(a.team), [lx, lz] = vmL(x, z); let gz = (lz * sd > 2 ? -3.3 : 3.3) * sd;
      if (!VM.six) { const m = VM.team[a.team].find((id) => id !== a.id), q = m && vmPosNow(m); gz = q ? clamp(q.z, -3.6, 3.6) : 0; }
      let ex = sd - lx, ez = gz - lz; if (Math.hypot(ex, ez) < 0.7) { ex = -sd; ez = 0; }   // 目標就在旁邊：面向網子
      const [ox, oz] = vmW(0, 0), [wx, wz] = vmW(ex, ez), e = Math.hypot(ex, ez);
      s = a._sf = { dx: (wx - ox) / e, dz: (wz - oz) / e, at: now, px, pz, low, hit: 0, back: false, w: s ? s.w : 0, hx: s ? s.hx : (wx - ox) / e, hz: s ? s.hz : (wz - oz) / e };
    }
  }
  if (!s) return null;
  if (!s.hit && hit && busy && live && now - s.at < 400) {   // 舉出去了
    s.hit = now; const h = Math.hypot(b.v.x, b.v.z);
    if (h > 0.5) { const c = (b.v.x * s.dx + b.v.z * s.dz) / h; if (c < -0.17) s.back = true; else { s.dx = b.v.x / h; s.dz = b.v.z / h; } }
  }
  const on = s.hit ? now - s.hit < (s.low ? 400 : AIS.up) : now - s.at < 250;
  s.w = clamp(s.w + (on ? dt / 0.3 : -dt / 0.35), 0, 1); if (!on && s.w <= 0) { a._sf = null; return null; }
  // 1/2 人站哪用另一個慢慢跟的方向（hx、hz），碰到球以後就不再變：以前跟身體轉向用同一個，碰到球那一格方向從猜的換成真的，整個人一格滑 9～39 公分（每 3～4 球一次）
  if (!s.hit) { const u = Math.min(1, dt * 5); s.hx += (s.dx - s.hx) * u; s.hz += (s.dz - s.hz) * u; }
  let mx = s.low ? 0 : s.px - s.hx * 0.25 - x, mz = s.low ? 0 : s.pz - s.hz * 0.25 - z; const m = Math.hypot(mx, mz), k = s.w * s.w * (3 - 2 * s.w) * (m > 0.45 ? 0.45 / m : 1);
  let nx = x + mx * k, nz = z + mz * k; { const sd = vmSide(a.team), [q0] = vmL(x, z), [q, lz] = vmL(nx, nz), lim = Math.min(q0 * sd, 0.45); if (q * sd < lim) [nx, nz] = vmW(lim * sd, lz); }   // 12-26 球貼網或快過網：人留在網子前 0.45 m，不跟著球靠到網子上
  return { ry: on ? Math.atan2(s.dx, s.dz) : null, x: nx, z: nz, back: s.back, hit: !!s.hit, u: s.hit && !s.low && a.pose !== 3 ? now - s.hit : -1 };
}
function vmMindOf(...a) { return aiEngine().vmMindOf(...a); }   /* 電腦自己決定在做什麼（engine/ai.js） */
// 12-25 使用者「電腦舉球手接觸到球的時間都很短」：以前碰到的那一格球就飛走了 → 球在手上停一下，再順順地接回真正的球路
//   使用者同一天再說「手舉起來舉到離開手的時間真的太短了 不像真的舉球」：0.07 秒 → 0.16 秒（手先往下緩衝再推），推完手留在上面再慢慢放下。
//   第三次說「手還是很晚突然舉起來」：開真的比賽量手腕，站好等球 1 秒多手都垂著、抬手只花 0.13 秒 → 球到之前 1.3 秒開始慢慢抬、0.55 秒前舉好（lead、full）。
//   快攻球（往上不到 0.4 秒）照舊只停 0.07 秒，不然攻擊手打的時候球還沒追上
//   只停畫面（跟擊中停頓 HSTOP 同一套，11-volley-control.js hsSwap）；判定、球路、連線都不變。只管電腦舉的，真人舉的照舊
//   晚上說「球停在電腦舉球手上太久了」：停 0.16 秒＋追球的前 0.1 秒幾乎沒動，看起來停 0.22 秒 → 停 0.07 秒、離手馬上往上走（hsBack），看起來約 0.1 秒。抬手、推完留手不變
const AIS = { hold: 70, cu: 260, lead: 1.3, full: 0.55, up: 800, dip: 0.03 };
function ailHoldT(h) { if (h.k != null) return; h.k = clamp(((h.b.v ? h.b.v.y : 9) - 3.9) / 0.9, 0, 1); h.hold = 70 + (AIS.hold - 70) * h.k; h.cu = 140 + (AIS.cu - 140) * h.k; }   // 照球往上的速度分快攻和高球（畫第一張時才算，加入者那時球速才是新的）
const ailHoldDip = (h, now) => { const u = (now - h.t0) / h.hold; return u > 0 && u < 1 ? AIS.dip * h.k * Math.sin(Math.PI * u) : 0; };
// 畫面上的球在哪：手要跟著它，不是跟著已經飛走的真正的球（07-net.js avTouch）。回傳手貼球的比重；null＝沒在停
function ailHoldBall(av, out) {
  const h = av._sh; if (!h) return null; const now = performance.now(), u = now - h.t0 - h.hold; if (!HSTOP.list.includes(h) || u > 180) { av._sh = null; return null; }
  ailHoldT(h); out.lerpVectors(h.p, h.b.m.position, hsBack(h, now)); out.y -= ailHoldDip(h, now); return 1 - clamp((u - 70) / 80, 0, 1);
}
// 舉球的手照時間走：進手裡先緩衝 → 推出去 → 手留在上面。u＝碰到球後幾毫秒
function ailSetPose(u, back) {
  const A = back ? AVP.setBackReady : AVP.setReady, B = back ? AVP.setBack : AVP.setPush, h = AIS.hold;
  if (u < h * 0.55) return { ...A, kn: [A.kn[0] + 0.12, A.kn[1] + 0.12] };
  return avMix(A, B, (u - h * 0.55) / (h * 0.7));
}
function ailSetHold(b, kind, x, z) {
  if (!b || !b.m || !VM.on || RP.on || reduceMotion) return;
  HSTOP.list = HSTOP.list.filter((h) => h.b !== b || !h.soft);   // 球又被碰到：上一次的停頓馬上結束
  if (kind !== 'set' || HSTOP.ft > 40) return;   // 每秒不到 25 張就不停
  const [lx, lz] = vmL(x, z); let who = null, bd = 1.4;
  for (const id of [...VM.team[0], ...VM.team[1]]) { const q = id && vmPosNow(id); if (!q) continue; const d = Math.hypot(q.x - lx, q.z - lz); if (d < bd) { bd = d; who = id; } }
  if (who && VM.ai.has(who) && VM.ai.get(who).av) HSTOP.list.push({ b, p: b.m.position.clone(), t0: performance.now(), hold: AIS.hold, cu: AIS.cu, soft: true }), VM.ai.get(who).av._sh = HSTOP.list[HSTOP.list.length - 1];
}
