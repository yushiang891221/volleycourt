// ---------------------------------------------------------------- 錄影＋球路回放：攝影機小視窗按「● 錄影」，每秒記錄 30 次球與人的位置、每一次擊球；
// 「▶ 球路回放」從那支攝影機（或俯視、跟球）重播：軌跡線、落點圈、擊球球速、最高點，統計擊球次數、最快球速、過網次數，可以下載影片
const REC = { on: false, t0: 0, last: 0, frames: [], events: [], cam: null, ids: new Map(), nid: 0 };
function recId(o) { if (!REC.ids.has(o.uuid)) REC.ids.set(o.uuid, ++REC.nid); return REC.ids.get(o.uuid); }
// 錄影可以從兩個地方開：攝影機畫面（cv-），或電腦的監視器 App（pc-）；兩邊按鈕狀態一起更新
function recUI() {
  for (const [r, pl] of [['cv-rec', 'cv-play'], ['rk-rec', 'rk-play']]) {
    const b = $(r); if (b) { b.textContent = REC.on ? '■ 停止' : '● 錄影'; b.classList.toggle('on', REC.on); }
    const q = $(pl); if (q) q.disabled = REC.on || REC.frames.length < 10;
  }
}
function recToggle(src) {
  if (REC.on) { REC.on = false; recUI(); toast(`錄好了（${(REC.frames.length / 30).toFixed(1)} 秒）：按「球路回放」看球路`); return; }
  const cam = camView.cam;
  if (!cam && src === 'rk') { REC.on = true; REC.t0 = performance.now(); REC.last = 0; REC.frames = []; REC.events = []; REC.ids.clear(); REC.nid = 0; REC.cam = null; recUI(); toast('開始錄球路（最多 3 分鐘）：打完按「■ 停止」，再按「回放」'); return; }
  if (!cam) { toast('先打開一支智慧球場攝影機'); return; }
  REC.on = true; REC.t0 = performance.now(); REC.last = 0; REC.frames = []; REC.events = []; REC.ids.clear(); REC.nid = 0;
  REC.cam = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
  recUI();
  toast('開始錄影（最多 3 分鐘）：去打球吧，打完按「■ 停止」');
}
function recEvent(type, e) { if (REC.on) REC.events.push({ type, t: (performance.now() - REC.t0) / 1000, ...e }); }
function recTick(now) {
  if (!REC.on || now - REC.last < 33) return;
  REC.last = now;
  const t = (now - REC.t0) / 1000;
  if (t > 180) { recToggle(); return; }
  { const f = recFrame(t, recId); REC.frames.push(f); if (typeof rpzMark === 'function') rpzMark(f, recId); }
}
// 記一格畫面（球＋所有人）：手動錄影和得分精華共用；idOf 把球物件換成編號（兩邊各用各的編號表）
// 第 8～10 欄：畫面上這顆球現在的光尾（碰球後幾秒、打得好不好、是不是扣球）→ 回放畫的跟比賽中看到的一樣；沒有光尾就不記
function recTrail(b) { for (let i = TRAIL.list.length - 1; i >= 0; i--) { const T = TRAIL.list[i]; if (T.b === b) return T.live ? [+Math.max(0, (performance.now() - T.t0) / 1000).toFixed(3), +(T.q ?? 1).toFixed(3), T.kind === 'spike' ? 1 : 0] : []; } return []; }
function recFrame(t, idOf) {
  const recId = idOf;
  const bl = [];
  // 第 5 欄：1＝在手上（拿著、拋球中），這段不算擊球
  // 第 7 欄：畫面上的轉速（每秒幾弧度，0＝不轉），重播照這個轉（扣球、跳發轉得快；飄球不轉）
  //   位置記畫面上看到的（12-25 使用者「精華球都一爭一爭」：以前記的是還沒加上『慢慢收掉的差距』的球路，每收到一筆就跳一下）
  for (const b of balls) { const p = netPocket(b, vmWireShown(b, b.m.position.clone())); bl.push([recId(b.m), +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3), 0, 0, +ballSpinRate(b).toFixed(1), ...recTrail(b)]); }
  if (walk.hold) { const v = new THREE.Vector3(); walk.hold.getWorldPosition(v); bl.push([recId(walk.hold), +v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3), 1]); }
  for (const s0 of [walk.spike, walk.serve, walk.jserve])   /* 2026-12-02：跳發的拋球也要錄（以前 ACE 重播沒有拋球） */ if (s0 && s0.ball && !s0.hit) bl.push([recId(s0.ball), +s0.ball.position.x.toFixed(3), +s0.ball.position.y.toFixed(3), +s0.ball.position.z.toFixed(3), 1, 0, s0.spin && s0.t > JS_REL ? TOSS_SPIN : 0]);
  if (VM.on && VM.ai) for (const a of VM.ai.values()) if (a._toss && a._toss.visible) bl.push([recId(a._toss), +a._toss.position.x.toFixed(3), +a._toss.position.y.toFixed(3), +a._toss.position.z.toFixed(3), 1, 0, a._tossSp ? TOSS_SPIN : 0]);   /* 12-10 電腦拋球發球的球（13-match-6v6.js vmTossBall）也錄進重播 */
  for (const p2 of NET.peers.values()) if (p2.ball && p2.ball.visible) bl.push([recId(p2.ball), +p2.ball.position.x.toFixed(3), +p2.ball.position.y.toFixed(3), +p2.ball.position.z.toFixed(3), 1, 0, p2.tossP && p2.tossP.spin && p2.tossP.e > JS_REL ? TOSS_SPIN : 0]);
  // 第 10 欄：攔網時雙手往左右移多少（重播的攔網手才會跟著實際左右揮）
  // 第 11 欄：哪一隊（比賽中才有，-1＝沒分隊）：重播照隊伍穿隊服（以前沒記，重播時對手跟我們穿一樣的衣服）
  const tmOf = (id) => (VM.on && typeof vmTeamOf === 'function' ? vmTeamOf(id) : -1);
  const ppl = [['me', walk.x, walk.z, window.__rkOn ? RK.P[RK.my].jy || 0 : walkUpY(), (walk.bodyYaw ?? walk.yaw) + ((walk.dive || walk.down > 0) && walk.diveFish ? walk.diveDir || 0 : 0), myPoseCode(), NET.color || '#F2B705', NET.on ? NET.name : '你', myChar(), +(SET_CODE.has(myPoseCode()) ? setLowK() : walk.blkShift || 0).toFixed(3), tmOf(vmMe()), tjOk(myWornForNet(performance.now()))]];   /* 第 12 欄：身上的球衣（12-07 使用者：換新衣服，精華裡還是穿預設的） */
  for (const p2 of NET.peers.values()) ppl.push([p2.id, p2.x, p2.z, p2.seeY ?? p2.y, p2.yaw, p2.pose, p2.c, p2.n, p2.ch || null, +(SET_CODE.has(p2.pose) ? p2.rt || 0 : p2.bs || 0), tmOf(p2.id), tjOk(p2.tj)]);
  const npcRow = (id, g, y, poseC, col, name, ch, bs) => ppl.push([id, +g.position.x.toFixed(3), +g.position.z.toFixed(3), +(y || 0).toFixed(3), +(g.rotation.y - Math.PI).toFixed(3), poseC, col, name, ch || null, +(bs || 0).toFixed(3), tmOf(id)]);
  const aiBs = (a) => { if (!a.bs || a.pose !== 9 || typeof vmW !== 'function') return 0; const [ox, oz] = vmW(0, a.bs), [cx, cz] = vmW(0, 0), r = a.av.g.rotation.y; return (ox - cx) * -Math.cos(r) + (oz - cz) * Math.sin(r); };   /* 同 13-match-6v6.js 畫 AI 攔網手 */
  /* 12-22 連線（伺服器／別人當主機）時電腦的 swingT 一直是 0：撲救姿勢（10～12、24）以前被換成預備動作，精華認不出電腦撲救（同 13-match-6v6.js 倒地不轉身的判斷） */
  if (VM.on) for (const a of VM.ai.values()) {
    npcRow(a.id, a.av.g, a.y, a.swingT > 0 ? a.pose : a.antic ? a.antic : a.y > 0 || (!VM.host && ((a.pose >= 10 && a.pose <= 12) || a.pose === 24)) ? a.pose : 0, a.color, a.name, a.ch, aiBs(a));
    if (a.id === vmMe()) { const r = ppl.pop(); for (const k of [1, 2, 3, 4, 5, 9]) ppl[0][k] = r[k]; }   // 27-01-02 電腦代打的我：還是「me」那一列，位置和動作照電腦的（以前重播有兩個我）
  }
  if (VB.npc) npcRow('npc', VB.npc.av.g, 0, VB.npc.up > 0 ? 2 : 0, '#30A46C', '陪練', VB.npc.ch);
  if (RK.on) { for (const P of Object.values(RK.P)) if (P.ai && P.av) npcRow('rkai', P.av.g, P.jy, P.swing ? (P.swing.over ? 7 : 8) : 6, '#E5484D', P.name, P.ch); const q = RK.ballM.position; bl.push([recId(RK.ballM), +q.x.toFixed(3), +q.y.toFixed(3), +q.z.toFixed(3), RK.b.held != null ? 1 : 0, RK.k]); }
  return { t, b: bl, p: ppl };
}
// ---- 分析：每顆球的時間序列 → 落地點、擊球點與球速、最高點、過網次數
function recAnalyze(frames, events) {
  const tracks = new Map();
  for (const f of frames) for (const row of f.b) { const [id, x, y, z, held] = row; if (!tracks.has(id)) tracks.set(id, []); const T = tracks.get(id), a = T[T.length - 1], dt = a ? f.t - a.t : 0; T.push({ t: f.t, x, y, z, r: row, held: !!held, cut: !!a && (dt > 0.3 || Math.hypot(x - a.x, y - a.y, z - a.z) > 50 * Math.max(dt, 1 / 60)) }); }   /* 12-18 使用者「回放會有球亂飛、軌跡線亂掉」：球消失一陣子或瞬間換位置（下一球發球、收球）時，前一點到這一點不是真的飛過去 → cut：不畫曲線、不連光帶 */
  const bounces = [], hits = [], apex = [];
  let top = 0, fast = 0, crossings = 0;
  const courts = state.items.filter((c) => CAT[c.type].court === 'vb' && c.mode !== 'lines' && !c.use), rkcs = rkCourts();
  for (const [id, T] of tracks) {
    let upFrom = null;
    for (let i = 1; i < T.length - 1; i++) {
      const a = T[i - 1], b = T[i], c = T[i + 1], dt1 = b.t - a.t || 1 / 30, dt2 = c.t - b.t || 1 / 30;
      const v1 = [(b.x - a.x) / dt1, (b.y - a.y) / dt1, (b.z - a.z) / dt1], v2 = [(c.x - b.x) / dt2, (c.y - b.y) / dt2, (c.z - b.z) / dt2];
      const sp2 = Math.hypot(...v2);
      // 手上的球、瞬間跳很遠（換位置）的資料不拿來判斷
      if (a.held || b.held || c.held || sp2 > 45 || Math.hypot(...v1) > 45) continue;
      if (b.y < 0.16 && v1[1] < -0.3 && v2[1] >= -0.05) bounces.push({ t: b.t, x: b.x, z: b.z, id, vy: -v1[1] });
      // 速度方向突然改變、而且不是在地上 → 擊球（如果事件表裡沒有）
      const dot = (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / ((Math.hypot(...v1) || 1) * (sp2 || 1));
      if (b.y > 0.5 && sp2 > 3 && (dot < 0.6 || sp2 > Math.hypot(...v1) * 1.6) && !events.some((e) => e.type === 'hit' && Math.abs(e.t - b.t) < 0.15)) hits.push({ t: b.t, x: b.x, y: b.y, z: b.z, v: sp2, auto: true });
      if (v1[1] > 0 && v2[1] <= 0 && b.y > 1.2) apex.push({ t: b.t, x: b.x, y: b.y, z: b.z });
      top = Math.max(top, b.y); fast = Math.max(fast, sp2 < 45 ? sp2 : 0);
      // 同一下只算一次（重疊的球場不會重複算）
      if (courts.some((ct) => { const [l0] = toLocalOf(ct, a.x, a.z), [l1, lz] = toLocalOf(ct, b.x, b.z); return Math.sign(l0) !== Math.sign(l1) && Math.abs(lz) < 4.75 && b.y > 2; })
        || rkcs.some((ct) => { const [u0] = rkL(ct, a.x, a.z), [u1, w1] = rkL(ct, b.x, b.z); return Math.sign(u0) !== Math.sign(u1) && Math.abs(w1) < RK_SPEC[ct.k].HWF + 0.2 && b.y > 0.5; })) crossings++;
      void upFrom;
    }
  }
  for (const e of events) if (e.type === 'hit' && (e.v || 0) < 45) { hits.push({ t: e.t, x: e.x, y: e.y, z: e.z, v: e.v, kind: e.kind }); fast = Math.max(fast, e.v || 0); }
  hits.sort((a, b) => a.t - b.t);
  // 2026-11-19 使用者回報重播扣球「咚咚咚」好幾聲：球被拉到手上、伺服器校正都會讓軌跡在零點幾秒內轉好幾次彎，每個彎都被當成一次擊球。
  // 0.3 秒內、位置很近的自動抓到的擊球併成一下（有記錄種類的真擊球優先保留；兩個都是真擊球，例如扣球接攔網，就都留著）
  for (let i = hits.length - 1; i > 0; i--) {
    const p = hits[i - 1], h = hits[i];
    if (h.t - p.t >= 0.3 || (p.kind && h.kind) || Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z) > 1.5) continue;
    const keep = h.kind && !p.kind ? h : p; keep.v = Math.max(p.v || 0, h.v || 0); hits.splice(keep === h ? i - 1 : i, 1);
  }
  return { tracks, bounces, hits, apex, top, fast, crossings, dur: frames.length ? frames[frames.length - 1].t : 0 };
}
// ---- 落地照物理彈（12-25 使用者「球落地常常還是不照物理的彈地」）
//   一秒只錄 30 格，碰到地板那一瞬間幾乎都沒錄到，平滑曲線又把轉折磨圓 → 球在離地幾公分的地方就轉彎；
//   連線時裁判還在等救球，畫面上的球先低低地彈（07-net.js 高度只畫 35%），錄下來的就是那個樣子。
//   做法：照落地前的速度算出真正碰地的時間和位置，在那裡補一個點（不圓角）；之後的高度照 engine/ball.js 的彈法算（反彈 62%、越彈越低、最後貼地滾），左右前後照錄到的走。
//   沙灘、雪地、水田本來就不彈：只補碰地那一點，之後照錄到的停在那裡。落地後又被人打起來：從那一下之前接回錄到的球路
const RP_REST = 0.62;
// 撲救碰球（12-27 使用者「魚躍碰到球的時候回放的時候感覺球都不是在手上啊 感覺都是用別的部位碰到」）
//   量到：比賽當下球面離手 0～6 公分，精華慢動作差 38～50 公分——撲救動作照真實時間跑，慢動作時球還沒到人已經撲完；
//   碰到球那一下一秒只錄 30 格，常常落在兩格中間，球路又被磨圓，看起來球沒到手上就轉彎。
//   做法：開回放時先從球路算出每次撲救「第幾秒、在哪裡碰到」，在那裡補一個不圓角的點；人照錄影的時間撲，手直接等在那一點（avDiveBall）
function rpDives(A, F) {
  const runs = [], open = new Map(), g = 9.8 * VB.ts * VB.ts;
  for (const f of F) {
    const now = new Set();
    for (const p of f.p) { if (!(p[5] >= 10 && p[5] <= 12)) continue; now.add(p[0]); const q = open.get(p[0]); if (q && q.c === p[5] && f.t - q.t1 < 0.2) q.t1 = f.t; else { const n = { id: p[0], c: p[5], t0: f.t, t1: f.t, h: null }; open.set(p[0], n); runs.push(n); } }
    for (const id of [...open.keys()]) if (!now.has(id)) open.delete(id);
  }
  A.dives = runs;
  for (const R of runs) {
    let B = null; const land = [], C = [];
    for (const T of A.tracks.values()) for (let i = 1; i + 2 < T.length; i++) {
      const a = T[i - 1], b = T[i], c = T[i + 1], d = T[i + 2]; if (b.t < R.t0 - 0.05) continue; if (b.t > R.t0 + 0.7) break;
      if (a.held || b.held || c.held || d.held || b.cut || c.cut || d.cut || b.y > 1.6) continue;
      const h1 = b.t - a.t, h = c.t - b.t, h2 = d.t - c.t; if (!(h1 > 0 && h > 0 && h2 > 0)) continue;
      const v = [(b.x - a.x) / h1, (b.y - a.y) / h1 - (g * h1) / 2, (b.z - a.z) / h1], w = [(d.x - c.x) / h2, (d.y - c.y) / h2 + (g * h2) / 2, (d.z - c.z) / h2];   // 進來到 b 的速度、從 c 飛出去的速度
      const dv = [w[0] - v[0], w[1] - v[1] + g * h, w[2] - v[2]], k = Math.hypot(...dv); if (k < 3 || dv[1] < 1.5) continue;
      const e = [b.x - (c.x - w[0] * h), b.y - (c.y - w[1] * h - (g * h * h) / 2), b.z - (c.z - w[2] * h)], u = clamp((e[0] * (w[0] - v[0]) + e[1] * (w[1] - v[1]) + e[2] * (w[2] - v[2])) / Math.max(1e-6, (w[0] - v[0]) ** 2 + (w[1] - v[1]) ** 2 + (w[2] - v[2]) ** 2), 0, h), o = h - u;   // 進來的路和出去的路最靠近的那一刻
      const x = (b.x + v[0] * u + c.x - w[0] * o) / 2, y = Math.max(BALL_R, (b.y + v[1] * u - (g * u * u) / 2 + c.y - w[1] * o - (g * o * o) / 2) / 2), z = (b.z + v[2] * u + c.z - w[2] * o) / 2, t = b.t + u;
      if (y < BALL_R + 0.06 && w[1] + g * o <= 0.75 * (g * u - v[1])) { land.push({ t, k }); continue; }   // 在地板高度、彈得比落下慢很多＝沒救到、自己落地（地板反彈 62%、沙灘不彈），不能演成救到
      const f = F[rpFrameIdx(F, t)], p = f && f.p.find((q) => q[0] === R.id); if (!p) continue;
      const far = Math.hypot(p[1] - x, p[2] - z); if (far > 2.4 || y > 1.4 || f.p.some((q) => q[0] !== R.id && Math.hypot(q[1] - x, q[2] - z) < far - 0.5)) continue;   // 別人比他近很多＝不是他碰的
      C.push({ T, k, t, x, y, z, v, far });
    }
    for (const c of C) if (!land.some((l) => Math.abs(l.t - c.t) < 0.08 && l.k > c.k) /* 落地前後那一格算出來的殘影 */ && (!B || c.k > B.k + 2)) B = c;
    if (!B) continue;
    const { T, t, x, y, z, v } = B; R.h = { t, far: B.far, P: new THREE.Vector3(x, y, z), v: new THREE.Vector3(...v) };
    const i = T.findIndex((q) => q.t > t), n = [T[i - 1], T[i]].find((q) => q && Math.abs(q.t - t) < 0.003);
    if (n) Object.assign(n, { x, y, z, fl: true }); else T.splice(i, 0, { t, x, y, z, fl: true, held: false, cut: false });
  }
  return A;
}
function rpFrameIdx(F, t) { let lo = 0, hi = F.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (F[m].t <= t) lo = m; else hi = m; } return F[hi] && F[hi].t <= t ? hi : lo; }
// 這個人現在的撲救（撲完起身那 0.6 秒也算；起來馬上又撲＝拿最近開始的那一次）
const rpDiveAt = (A, id) => A.dives && A.dives.filter((d) => d.id === id && RP.t >= d.t0 - 1e-6 && RP.t < d.t1 + 0.6).pop();
function rpLand(A) {
  const g = 9.8 * VB.ts * VB.ts, still = 0.5 * VB.ts, R = BALL_R, sand = !!BALL_OPEN.sand, B = [];
  for (const [id, T] of A.tracks) {
    T.lands = []; T.st = [];
    for (let i = 0; i < T.length; i++) {   // 這顆球被碰了幾次、每一次的光尾從什麼時候畫到什麼時候
      const p = T[i], r = p.r; if (!r || r[7] === undefined) continue;
      const t0 = p.t - r[7], s = T.st[T.st.length - 1];
      if (s && !p.cut && Math.abs(s.h - t0) < 0.03) s.t1 = p.t; else T.st.push({ h: t0, t0: p.cut || !i ? Math.max(t0, p.t) : t0, t1: p.t, q: r[8], k: r[9] });
    }
    if (T.st.length) A.st = true;
    if (T[0].r && T[0].r[5]) continue;   // 羽球、匹克球：彈法不一樣，照錄到的
    let up = false;
    for (let i = 1; i < T.length; i++) {
      const a = T[i - 1], b = T[i], c = T[i + 1];
      if (b.cut || b.held || a.held) { up = !b.held && b.y > 0.5; continue; }
      if (b.y > 0.5) up = true;
      if (!up || !c || c.cut || c.held) continue;
      const dt = b.t - a.t, dt2 = c.t - b.t; if (!(dt > 0 && dt2 > 0)) continue;
      let n = i - 1; while (n > 0 && b.t - T[n - 1].t < 0.105 && !T[n].cut && !T[n].fl && !T[n - 1].held && !T.st.some((s) => s.h > T[n - 1].t && s.h < b.t)) n--;   // 落地速度用前 0.1 秒一起算：每格的間隔會抖，只看兩格差個幾 % 就彈太高或太低
      const D = b.t - T[n].t, vy = (b.y - T[n].y) / D - (g * D) / 2; if (vy > -0.5) continue;
      const w = Math.max(0, (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, b.y - R))) / g); if (w > dt2 + 0.004) continue;   // 下一格之前還碰不到地
      const tl = b.t + Math.min(w, dt2), v = g * w - vy;
      if (c.y > R + RP_REST * v * (c.t - tl) + 0.15 || T.st.some((s) => s.h > b.t - 0.02 && s.h < c.t + 0.005)) continue;   // 還沒碰地就被救起來了
      const x = sand ? c.x : b.x + ((b.x - a.x) / dt) * w, z = sand ? c.z : b.z + ((b.z - a.z) / dt) * w, y = sand ? Math.min(R, c.y) : R;
      let k = i + 1;
      if (tl - b.t < 0.002) { b.fl = true; b.y = y; k = i; } else if (c.t - tl < 0.002) { c.fl = true; c.y = y; } else T.splice(k, 0, { t: tl, x, y, z, fl: true, held: false, cut: false });
      for (const s of T.st) if (s.t0 < tl && s.t1 > tl - 0.12 && s.t1 < tl + 0.12) { s.t1 = tl; s.fl = true; }   // 光尾到碰地為止
      B.push({ t: tl, x, z, id, vy: v }); up = false;
      if (sand) { i = k; continue; }
      const L = { t0: tl, t1: 0, back: false, arcs: [] }; let e = k, u = v * RP_REST;
      for (let t = tl; L.arcs.length < 40;) { if (u < still) { L.arcs.push({ t, v: 0 }); break; } L.arcs.push({ t, v: u }); t += (2 * u) / g; u *= RP_REST; }
      const hit = T.st.find((s) => s.h > tl + 0.03);
      L.vx = (b.x - T[n].x) / D; L.vz = (b.z - T[n].z) / D;
      for (let n = k; n < T.length && T[n].t < tl + 0.8; n++) { const q = T[n], s = (q.t - tl) * 0.85; if (q.cut && q.t > tl && q.t - T[n - 1].t < 0.3 && q.y < rpArc(L, q.t, g) + 0.3 && Math.hypot(q.x - x - L.vx * s, q.z - z - L.vz * s) < 1.2) q.cut = false; }   // 停在落點等裁判、再一格往前跳：是同一顆球，不是換位置
      while (e + 1 < T.length) { const n = T[e + 1]; if (n.cut || n.held || (hit && n.t >= hit.h) || n.y > rpArc(L, n.t, g) + 0.5) { L.back = !n.cut && !n.held; break; } e++; }
      L.t1 = T[e].t; T.lands.push(L); T.g = g; if (!L.back) for (let n = k; n <= e; n++) if (T[n].t >= tl) T[n].y = rpArc(L, T[n].t, g);
      rpRoll(T, L, k, e, x, z);
      for (const q of L.arcs) if (q.t > tl && q.t < L.t1 && q.v > 0.8) { const j = rpTrackIdx(T, q.t), p = rpCurve(T, j, (q.t - T[j].t) / (T[j + 1].t - T[j].t), new THREE.Vector3()); B.push({ t: q.t, x: p.x, z: p.z, id, vy: q.v }); }
      i = Math.max(i, e - 1);
    }
  }
  const near = (b) => (A.tracks.get(b.id).lands || []).some((L) => b.t > L.t0 - 0.1 && b.t < L.t1 + 0.05) || B.some((q) => q.id === b.id && Math.abs(q.t - b.t) < 0.1);
  A.bounces = A.bounces.filter((b) => !near(b)).concat(B).sort((p, q) => p.t - q.t);
  return A;
}
// 落地後的左右前後（12-26 使用者「球落地之後不規則亂彈」）：連線時球先到地板、等裁判說落地了才往前跳，錄下來是一段停、一段跳。
//   照 engine/ball.js 走：每彈一次剩 88%、貼地滾每秒慢下來 1.2 倍；錄到的跟得上就用算的，之後撞到網子、牆、被踢到（差很遠、不再跟上）才照錄到的
function rpRoll(T, L, k, e, x, z) {
  const go = (t) => { let s = 0, u = 1; for (let i = 0; i < L.arcs.length; i++) { const q = L.arcs[i], h = Math.min(t, L.arcs[i + 1] ? L.arcs[i + 1].t : Infinity) - q.t; if (h <= 0) break; u *= 0.88; s += q.v ? u * h : (u * (1 - Math.exp(-1.2 * VB.ts * h))) / (1.2 * VB.ts); } return s; };
  const sp = Math.hypot(L.vx, L.vz), off = (n) => { const s = go(T[n].t); return [T[n].x - x - L.vx * s, T[n].z - z - L.vz * s, s]; };
  let m = -1; for (let n = e; n >= k; n--) { if (T[n].t <= L.t0) break; const q = off(n); if (Math.hypot(q[0], q[1]) < 0.25 + 0.045 * sp * q[2]) { m = n; break; } }
  if (m < 0) return;
  const E = off(m), d = T[m].t - L.t0;
  for (let n = k; n <= m; n++) { if (T[n].t <= L.t0) continue; const s = go(T[n].t), w = (T[n].t - L.t0) / d; T[n].x = x + L.vx * s + E[0] * w; T[n].z = z + L.vz * s + E[1] * w; }
}
function rpArc(L, t, g) { let q = L.arcs[0]; for (const n of L.arcs) { if (n.t > t) break; q = n; } const s = t - q.t; return BALL_R + (q.v ? Math.max(0, q.v * s - (g / 2) * s * s) : 0); }
// 回放中把現場的東西藏好：每一格都做，播到一半才進房間的人、換上來的電腦、新噴的漆也不會跑進畫面和影片（12-25 使用者「有陌生人進來 但他剛沒打 他也會被錄進回放」）
//   名牌、聊天泡泡、角落的聊天字：整層藏起來（css/room-chat.css 的 body.rp-on），播完照樣看得到
function rpHideLive() {
  for (const p2 of NET.peers.values()) { p2.av.g.visible = false; if (p2.ball) p2.ball.visible = false; }
  rpLive(false);
  for (const b of chatBubbles.values()) if (b.timer) { clearTimeout(b.timer); b.timer = null; }   // 泡泡先不要到期：播完再給人看幾秒（rpCover）
  if (typeof SPRAY !== 'undefined') { if (!RP.spr) RP.spr = new Set(SPRAY.list.values()); for (const s of SPRAY.list.values()) if (!RP.spr.has(s)) s.m.visible = false; }
}
function rpCover(on) { document.body.classList.toggle('rp-on', on); if (on) return; RP.spr = null;
  for (const [id, b] of chatBubbles) if (!b.timer) b.timer = setTimeout(() => { scene.remove(b.label); b.label.element.remove(); chatBubbles.delete(id); }, 3000);
  if (typeof SPRAY !== 'undefined') for (const s of SPRAY.list.values()) s.m.visible = true; }
// ---- 回放
const RP = { on: false, t: 0, playing: true, speed: 1, view: 'cam', A: null, g: null, actors: new Map(), ballsM: new Map(), trails: new Map(), marks: [], hud: null, hudT: 0, recorder: null, chunks: [] };
const KMH = (v) => Math.round(v * 3.6);
function labelSprite(text, color = '#F2B705', scale = 1) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const c = cv.getContext('2d');
  c.fillStyle = 'rgba(27,38,56,.88)'; c.beginPath(); c.roundRect ? c.roundRect(2, 2, 252, 60, 14) : c.rect(2, 2, 252, 60); c.fill();
  c.strokeStyle = color; c.lineWidth = 3; c.stroke(); c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 33);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
  sp.scale.set(1.1 * scale, 0.275 * scale, 1); sp.renderOrder = 20; return sp;
}
// 自己現在離地多高（送給別人、錄進重播）：平常從第一人稱鏡頭高度算；重播時鏡頭飛到場邊半空中，不能拿來算 → 當作站在地上
//   12-14 使用者：「精華影片一結束都會看到隊友在空中飄起來然後才落地」＝隊友還在看精華，一直把重播鏡頭的高度當成自己跳多高送出來
function walkUpY() { return RP.on ? 0 : Math.max(0, camera.position.y - EYE); }
const rpCamKeep = () => { RP.cam0 = { p: camera.position.clone(), q: camera.quaternion.clone() }; };   // 開重播前的鏡頭；收掉時放回去（不然收掉那一格鏡頭還在半空中，又送出一次「我在空中」）
function openReplay() {
  if (REC.on) recToggle();
  if (REC.frames.length < 10) { toast('還沒有錄影：先按「● 錄影」，打完球再按停止'); return; }
  const A = rpLand(rpDives(recAnalyze(REC.frames, REC.events), REC.frames));
  rpCamKeep(); RP.on = true; RP.A = A; RP.F = REC.frames; RP.hl = null; RP.t = 0; RP.sndT = null; RP.playing = true; RP.speed = 1; RP.view = REC.cam ? 'cam' : 'top';
  { let sx = 0, sz = 0, n = 0; for (const T of A.tracks.values()) for (const q of T) { sx += q.x; sz += q.z; n++; } const mx = n ? sx / n : 0, mz = n ? sz / n : 0; RP.topC = state.items.filter((i) => CAT[i.type].court).sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz))[0] || null; }
  RP.g = new THREE.Group(); scene.add(RP.g); RP.actors.clear(); RP.ballsM.clear(); RP.trails.clear(); RP.camP = null; RP.marks = [];
  // 現場的東西先藏起來，換成回放的人形與球
  ballsGroup.visible = false; hands.visible = false; rpCover(true); rpHideLive();
  walk.paused = true; walk.keys.clear(); unlockMouse(); closeCamView(true);
  // 落地點、擊球點、最高點標記（時間到了才出現）
  for (const b of A.bounces) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.24, 32), new THREE.MeshBasicMaterial({ color: '#FF4D4F', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO })); ring.rotation.x = -Math.PI / 2; ring.position.set(b.x, 0.03, b.z); ring.visible = false; RP.g.add(ring); RP.marks.push({ t: b.t, o: ring, life: 4 }); }
  for (const h of A.hits) { const sp = labelSprite(`${KMH(h.v || 0)} km/h`, '#F2B705'); sp.position.set(h.x, h.y + 0.55, h.z); sp.visible = false; RP.g.add(sp); RP.marks.push({ t: h.t, o: sp, life: 2.2 }); }
  for (const a of A.apex) { const sp = labelSprite(`最高 ${a.y.toFixed(1)} m`, '#5BC0EB', 0.8); sp.position.set(a.x, a.y + 0.35, a.z); sp.visible = false; RP.g.add(sp); RP.marks.push({ t: a.t, o: sp, life: 1.6 }); }
  // 畫面角落的資訊（錄進影片裡）
  const hcv = document.createElement('canvas'); hcv.width = 512; hcv.height = 160; RP.hudCv = hcv;
  RP.hud = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hcv), depthTest: false, transparent: true })); RP.hud.renderOrder = 30; RP.hud.material.map.colorSpace = THREE.SRGBColorSpace; camera.add(RP.hud);
  $('rp').hidden = false; $('rp-time').max = A.dur.toFixed(2);
  $('rp-stats').innerHTML = `擊球 <b>${A.hits.length}</b> 次・最快 <b>${KMH(A.fast)}</b> km/h・最高 <b>${A.top.toFixed(1)}</b> m・過網 <b>${A.crossings}</b> 次・落地 <b>${A.bounces.length}</b> 次`;
  rpView(RP.view); rpSetPlay(true);
}
// 回放時把現場的人（陪練、AI 球員、球拍對戰的人和球、別人的 AI 對手）藏起來，只看回放裡的；關掉回放再放回來
function rpLive(show) {
  const objs = [];
  if (VB.npc) objs.push(VB.npc.av.g);
  for (const a of VM.ai.values()) objs.push(a.av.g);
  if (RK.on) { for (const P of Object.values(RK.P)) if (P.av) objs.push(P.av.g); objs.push(RK.ballM, RK.shadow, RK.trail, RK.landM, RK.stanceM); }
  for (const e of RKV.values()) objs.push(e.m, e.sh);
  for (const p2 of NET.peers.values()) if (p2.aiAv) objs.push(p2.aiAv.g);
  for (const o of objs) if (o) o.visible = show && (o !== RK.landM && o !== RK.stanceM);
  if (TP.av && !show) { TP.av.g.visible = false; TP.ball.visible = false; }
}
// 比賽重播用的角色留著下一球再用（2026-11-30：以前每播一次就全部重做再刪掉，開始播那一格會卡約 0.18 秒）
//   放在場上但看不見（位置也不更新）；換比賽、比賽結束、外觀或隊伍變了才丟掉。最多 12 個
const RP_POOL = { g: null, map: new Map() };
const rpSig = (p) => `${p[6]}|${p[8] || ''}|${Number.isInteger(p[10]) ? p[10] : -1}|${p[11] ? JSON.stringify(p[11]) : ''}`;
const rpPid = (id) => String(id).replace(/^[0-9]+:/, '');   // 重播裡電腦代號前面加了場次（1:ai00），存的時候拿掉
function rpActor(p, soon = false) {
  const id = rpPid(p[0]), sig = rpSig(p), have = RP_POOL.map.get(id);
  if (have) { RP_POOL.map.delete(id); if (have.sig === sig) { if (have.av.real) REAL_AVS.add(have.av); have.av.poseC = null; have.av._rt = null; have.av._rgone = null; return have.av; } RP_POOL.g.remove(have.av.g); rpDispose(have.av.g); }
  const av = makeAvatar(p[6] || '#F2B705', p[8], Number.isInteger(p[10]) ? p[10] : -1, p[11] || null, soon); av.rpSig = sig; return av;
}
function rpPoolPut(id, av) {
  if (!RP_POOL.g) { RP_POOL.g = new THREE.Group(); RP_POOL.g.visible = false; RP_POOL.g.matrixAutoUpdate = false; RP_POOL.g.matrixWorldAutoUpdate = false; scene.add(RP_POOL.g); }
  if (!VM.on || RP_POOL.map.size >= 12 || RP_POOL.map.has(id)) return false;
  RP_POOL.g.add(av.g); RP_POOL.map.set(id, { av, sig: av.rpSig }); return true;
}
function rpPoolDrop(av) { if (av.g.parent) av.g.parent.remove(av.g); REAL_AVS.delete(av); rpDispose(av.g); }
function rpPoolClear() { for (const { av } of RP_POOL.map.values()) rpPoolDrop(av); RP_POOL.map.clear(); if (RP_POOL.warm) { rpPoolDrop(RP_POOL.warm.av); RP_POOL.warm = null; } }
// 第一次重播也不要卡：開賽後、每球打完的空檔，一次先做一個角色；放在地板下 50 公尺畫個幾格（模型、貼圖才會真的送進顯示卡），再收起來
function rpPoolWarm(now) {
  const w = RP_POOL.warm;
  if (w) { if (w.ready && now - w.ready > 150 && !RP.on) { RP_POOL.warm = null; w.av.g.position.y = 0; if (!rpPoolPut(w.id, w.av)) rpPoolDrop(w.av); } return; }
  if (VM.phase === 'rally' || RP.on || HL.tr || now - (RP_POOL.at || 0) < 400 || !HL.buf.length || RP_POOL.map.size >= 12) return;
  RP_POOL.at = now;
  const p = HL.buf[HL.buf.length - 1].p.find((r) => (r[0] === 'me' ? vmTeamOf(vmMe()) : vmTeamOf(r[0])) >= 0 && RP_POOL.map.get(r[0])?.sig !== rpSig(r));
  if (!p) return;
  const av = rpActor(p, true), W = RP_POOL.warm = { id: p[0], av, ready: 0 };
  av.g.position.set(0, -50, 0); scene.add(av.g);
  Promise.resolve(av.realSoon).then(() => av.real && av.real.ready).catch(() => {})   /* 12-12：排隊分段做、顯示前已經編譯好和送好貼圖（realPrep） */.then(() => { W.ready = performance.now(); });
}
// 重播用的人物、名牌、球用完要從顯示卡記憶體放掉（2026-11-18：以前每重播一球就多約 50 個模型、9 張貼圖，比賽打久了越來越卡）
//   跟現場共用的（同一個模型、材質、貼圖、骨架）不放，避免現場的人物要重新上傳；骨架＝有骨頭的人物每個一張骨頭位置貼圖
// 27-01-01 特效的字、落地旗子收掉時也走這裡：以前把整個場地每個物件的材質欄位全翻一遍（慢手機一次 20 毫秒，常在下一球打到一半）
//   → 先記下自己有哪些，再看場上有沒有人在用，同一個材質只看一次；放掉的東西一樣（tests/verify-rp-dispose.cjs）
function rpDispose(root) {
  if (!root) return;
  const own = new Set(), tex = new Set(), seen = new Set(), texOf = (m, f) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) f(v); } };
  const mats = (o, f) => { const m = o.material; if (Array.isArray(m)) m.forEach(f); else if (m) f(m); };
  root.traverse((o) => { if (o.skeleton) own.add(o.skeleton); if (o.geometry) own.add(o.geometry); mats(o, (m) => { if (!own.has(m)) { own.add(m); texOf(m, (x) => tex.add(x)); } }); });
  scene.traverse((o) => { own.delete(o.skeleton); own.delete(o.geometry); mats(o, (m) => { if (seen.has(m)) return; seen.add(m); own.delete(m); if (tex.size) texOf(m, (x) => tex.delete(x)); }); });
  for (const x of tex) x.dispose(); for (const x of own) x.dispose();
}
// 比賽特效（TOUCH、IN／OUT、攔網牆、旗子）、電腦球員用完：拿掉並放掉顯示卡記憶體（以前只拿掉，每球留下幾張貼圖，打久會卡）
function fxDrop(g) { if (g.parent) g.parent.remove(g); rpDispose(g); }
function closeReplay() {
  if (!RP.on) return;
  ballsGroup.visible = true;   /* 12-25 先把現場的球放回來：下面收東西萬一出錯，球也不會一直看不見 */
  if (RP.recorder && RP.recorder.state !== 'inactive') RP.recorder.stop();
  for (const tr of RP.trails.values()) { for (const mm of [tr.glow, tr.core]) if (mm) { mm.geometry.dispose(); mm.material.dispose(); } if (tr.halo) { tr.halo.parent && tr.halo.parent.remove(tr.halo); tr.halo.material.dispose(); } }
  if (RP.hl && !RP.hl.rec) for (const [id, av] of RP.actors) if (av.rpSig) rpPoolPut(rpPid(id), av);
  if (RP.lite) { RP.lite = false; applyQuality(false); }
  RP.on = false; scene.remove(RP.g); rpDispose(RP.g); RP.g = null; if (RP.hud) { RP.hud.removeFromParent(); rpDispose(RP.hud); RP.hud = null; RP.hudS = null; }
  for (const p2 of NET.peers.values()) { p2.av.g.visible = true; if (p2.ball && p2.hasBall && p2.ballT && !(p2.tossing && VM.on && VM.phase === 'rally')) p2.ball.visible = true; }   /* 12-25 別人手上的球也馬上放回來（以前要等他下一筆狀態，站著不動最多 1 秒才出現） */ hands.visible = !!walk.hold;
  rpLive(true); rpCover(false);
  if (RP.cam0) { camera.position.copy(RP.cam0.p); camera.quaternion.copy(RP.cam0.q); RP.cam0 = null; }
  walk.paused = walkPauseWant(); $('rp').hidden = true; camera.fov = walkFov();   /* 12-17 不直接放開：設定可能還開著（05-walk.js walkPauseWant） */ camera.updateProjectionMatrix();
  if (ceilingGroup) ceilingGroup.visible = true; if (typeof applyOverhead === 'function') applyOverhead();
}
function rpSetPlay(on) { RP.playing = on; $('rp-play').innerHTML = uiIcon(on ? 'pause' : 'play'); $('rp-play').setAttribute('aria-label', on ? '暫停' : '播放'); }
function rpView(v) { RP.view = v; RP.followJump = true; for (const b of document.querySelectorAll('[data-rpv]')) setPressed(b, b.dataset.rpv === v); }
function rpFrameAt(t) { const F = RP.F || REC.frames; let lo = 0, hi = F.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (F[m].t <= t) lo = m; else hi = m - 1; } return [F[lo], F[Math.min(F.length - 1, lo + 1)], lo]; }
// 重播的聲音（2026-11-18 使用者回報精華沒有聲音）：播到擊球那一刻放擊球聲、球落地放落地聲；往回拉進度條不補放
const RP_SND = { spike: 'spike', serve: 'spike', hit: 'spike', block: 'block', tip: 'set', dig: 'bump' };   // dig＝防守精華（12-22）
function rpSounds(A) {
  const t0 = RP.sndT, t1 = RP.t; RP.sndT = t1;
  if (t0 == null || t1 <= t0 || t1 - t0 > 0.5) return;
  // 得分精華：照比賽當時真的發出的聲音放（HL.snd）。以前從球的軌跡猜哪裡有人碰球，球被連線校正、卡一下就會多一個彎，多猜出好幾下（2026-11-30 使用者：精華影片擊球聲會重複好幾次）
  /* 關燈模式：重播的球落地也亮波紋（照錄到的球路算出的落點；2026-12-11 使用者：回放球落點的波紋位置錯或沒顯示＝重播以前不放波紋） */
  if (typeof funRipple === 'function') for (const b of A.bounces) if (b.t > t0 && b.t <= t1 && (b.vy || 0) > 2.5) funRipple(new THREE.Vector3(b.x, 0, b.z), clamp(((b.vy || 0) - 2.5) / 9, 0, 1));
  if (RP.hl && RP.hl.snd) { const s = hlSeg(); for (const e of RP.hl.snd) if (e.t > t0 && e.t <= t1 && (!s || e.t >= s.t0)) { sfx(e.k, e.q, e.p ? new THREE.Vector3(...e.p) : null); if (e.p && (e.k === 'net' || e.k === 'tape')) netFxReplay(new THREE.Vector3(...e.p), e.q, e.k === 'tape'); } return; }   /* 12-26 碰網：網子也照錄到的那一下晃 */
  const seg = RP.hl ? hlSeg() : null, segHit = seg && seg.hit != null ? seg.hit : null, posAt = (x, y, z) => new THREE.Vector3(x, y, z);
  let segDone = false;
  for (const h of A.hits) if (h.t > t0 && h.t <= t1) {
    const isSeg = segHit != null && Math.abs(h.t - segHit) < 0.15; if (isSeg) segDone = true;
    const k = h.kind ? RP_SND[h.kind] || h.kind : isSeg ? RP_SND[seg.kind] || 'spike' : (h.v || 0) > 15 ? 'spike' : (h.y || 0) > 2 ? 'set' : 'bump';
    sfx(k, 1, posAt(h.x, h.y, h.z));
  }
  if (segHit != null && !segDone && segHit > t0 && segHit <= t1) {   // 得分那一下（例如拋球後的發球）沒被自動抓到：照這段的得分方式補一聲
    const m = [...RP.ballsM.values()].find((q) => q.visible); sfx(RP_SND[seg.kind] || 'spike', 1, m ? m.position.clone() : null);
  }
  for (const b of A.bounces) if (b.t > t0 && b.t <= t1) sfx('floor', 0.9, posAt(b.x, BALL_R, b.z));
}
// 重播的球路：錄影每 0.033 秒才記一點，快的扣球兩點差 80 cm，直接連線會有稜角、鋸齒（2026-11-25 使用者回報）
//   → 用時間參數的三次曲線（Hermite）接起來：切線＝前後兩點的速度；碰地板、碰手這種急轉彎（前後方向差超過 60°）不圓角，保留轉折
const _rpA = new THREE.Vector3(), _rpB = new THREE.Vector3(), _rpM1 = new THREE.Vector3(), _rpM2 = new THREE.Vector3();
function rpTan(T, i, out) {   // 第 i 點的速度（公尺／秒）
  if (T[i].fl) return null;   /* 碰地板那一點：前後各走各的，不圓角（以前斜斜的扣球轉彎不到 60 度，被磨圓） */
  const a = T[i - 1], c = T[i + 1], b = T[i];
  const vIn = a && !a.held && !b.cut && b.t > a.t ? _rpA.set((b.x - a.x) / (b.t - a.t), (b.y - a.y) / (b.t - a.t), (b.z - a.z) / (b.t - a.t)) : null;
  const vOut = c && !c.held && !c.cut && c.t > b.t ? _rpB.set((c.x - b.x) / (c.t - b.t), (c.y - b.y) / (c.t - b.t), (c.z - b.z) / (c.t - b.t)) : null;
  if (vIn && vOut) { const L = vIn.length() * vOut.length(); if (L > 1e-6 && vIn.dot(vOut) / L < 0.5) return null; return out.copy(vIn).add(vOut).multiplyScalar(0.5); }
  return null;
}
function rpCurve(T, i, u, out) {   // T[i] → T[i+1] 這段的 u（0～1）位置
  const a = T[i], b = T[i + 1], h = b.t - a.t;
  if (!(h > 0)) return out.set(a.x, a.y, a.z);
  const lx = (b.x - a.x) / h, ly = (b.y - a.y) / h, lz = (b.z - a.z) / h;   // 這一段的平均速度。不能放在 _rpA：rpTan 會蓋掉它，急轉彎旁邊那兩段就會歪出去（2026-11-30 修正）
  const m1 = rpTan(T, i, _rpM1) || _rpM1.set(lx, ly, lz);
  const m2 = rpTan(T, i + 1, _rpM2) || _rpM2.set(lx, ly, lz);
  const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  out.set(h00 * a.x + h10 * h * m1.x + h01 * b.x + h11 * h * m2.x, Math.max(BALL_OPEN.sand && !BALL_OPEN.wet ? 0.03 : BALL_R /* 沙灘：球陷在沙裡 */, h00 * a.y + h10 * h * m1.y + h01 * b.y + h11 * h * m2.y), h00 * a.z + h10 * h * m1.z + h01 * b.z + h11 * h * m2.z);
  if (T.lands) { const t = a.t + u * h, L = T.lands.find((q) => t >= q.t0 && t <= q.t1); if (L) { const y = rpArc(L, t, T.g), k = L.back ? clamp((t - L.t1 + 0.15) / 0.15, 0, 1) : 0; out.y = y + (out.y - y) * k * k * (3 - 2 * k); } }   /* 落地後的高度：照物理彈（rpLand） */
  return out;
}
function rpTrackIdx(T, t) { let lo = 0, hi = T.length - 1; if (hi < 1 || t < T[0].t) return -1; if (t >= T[hi].t) return hi; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (T[md].t <= t) lo = md; else hi = md; } return lo; }
// 12-30 重播也有落點圈：這一下打出去的球會掉在哪（有落地就用真正落地的那一點，被人碰走的照最後的球路往下算），跟比賽中一樣換人碰就換、落地後多留 0.3 秒
function rpLegLand(A, id, T, h, e) {
  const B = A.bounces.find((q) => q.id === id && q.t > h && q.t <= e + 0.01); if (B) return { t: B.t, x: B.x, z: B.z };
  const g = 9.8 * VB.ts * VB.ts, bad = (q) => q.held || q.cut; let n = T.length - 1; while (n > 0 && T[n].t >= e - 0.01) n--;
  let a = n; while (a > 0 && T[a - 1].t > h && T[n].t - T[a - 1].t < 0.13 && !bad(T[a])) a--;
  const p = T[n], q = T[a], D = p.t - q.t; if (a >= n || D < 0.02 || bad(p) || p.y < BALL_R) return null;
  const vy = (p.y - q.y) / D - (g * D) / 2, w = (vy + Math.sqrt(vy * vy + 2 * g * (p.y - BALL_R))) / g; return { t: p.t + w, x: p.x + ((p.x - q.x) / D) * w, z: p.z + ((p.z - q.z) / D) * w };
}
function rpLandRing(A, live) {
  let B = null;
  if (VBSettings.values.landing) for (const id of live) {
    const T = A.tracks.get(id), S = T && T.st; if (!S || !S.length || T[0].r && T[0].r[5]) continue;   // 羽球、匹克球不畫
    let i = S.length - 1; while (i >= 0 && S[i].h > RP.t) i--; if (i < 0 || B && S[i].h <= B.h) continue;
    if (S[i].land === undefined) S[i].land = rpLegLand(A, id, T, S[i].h, S[i + 1] ? S[i + 1].h : Infinity);
    const L = S[i].land; if (L && RP.t < L.t + 0.3) B = { h: S[i].h, x: L.x, z: L.z };
  }
  if (VB.ringLand) VB.ringLand.visible = VB.ringFar.visible = VB.ringSet.visible = false;   // 比賽當下的圈先收起來
  let m = RP.landM; if (!m || m.parent !== RP.g) { if (!B) return; m = RP.landM = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 40), new THREE.MeshBasicMaterial({ color: '#F2B705', toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO })); m.rotation.x = -Math.PI / 2; RP.g.add(mapRingBase(m, 0.28, 0.36)); }
  mapRingLook(m); m.visible = !!B; if (B) m.position.set(B.x, 0.02, B.z);
}
const RP_TRAIL_CAP = 900;
// 光尾：跟比賽中同一套畫法。從最近一次碰球開始，顏色、樣式（扣球筆刷、其他網點）照錄下來的那一下；球落地就停在那裡淡掉
//   12-25 使用者截圖「球上面有一片」：以前沒記是哪一種打法，扣球也畫成網點，而且圖案大小只在第一球算一次、之後一直沿用 → 每一次碰球、每次換鏡頭重算
function rpTrail(A, id, m, cutTo) {
  const T = A.tracks.get(id) || [], st = T.st && T.st.length ? T.st.filter((s) => s.t0 <= RP.t).pop() : null;
  let from, to = RP.t, q = 1, spike = false, fade = 1, key, ld = 0, hf = 1;   /* ld＝落地後幾秒（0＝還沒）：軌跡停在原地 1 秒再淡掉，跟比賽當下一樣（vbTrailLand） */
  if (A.st) { if (st) { from = st.t0; const end = st.fl ? st.t1 : st.t1 + 0.035; to = Math.min(RP.t, end); q = st.q; spike = !!st.k; ld = st.fl ? Math.max(0, RP.t - end) : 0; fade = clamp(1 - Math.max(0, RP.t - end - (st.fl ? TRAIL.hold / 1000 : 0)) * 2.2, 0, 1); key = st.t0; } else { from = RP.t; fade = 0; } }
  else {   // 沒記到光尾的舊錄影：從球路猜最近一次碰球
    const hit = A.hits.filter((h0) => h0.t <= RP.t && h0.t > RP.t - 2 && T.some((p0) => Math.abs(p0.t - h0.t) < 0.05 && Math.hypot(p0.x - h0.x, p0.y - h0.y, p0.z - h0.z) < 0.6)).pop();
    from = hit ? hit.t : -1; spike = !!hit && hit.kind === 'spike'; key = from;
  }
  from = Math.max(from, to - 2);
  if (ld) {   /* 落地後光圈跟著球彈；球停了就淡掉 */
    const i = rpTrackIdx(T, RP.t - 0.15), j = rpTrackIdx(T, RP.t), mv = i >= 0 && j > i ? Math.hypot(T[j].x - T[i].x, T[j].y - T[i].y, T[j].z - T[i].z) / 0.15 : 0;
    hf = Math.max(clamp((mv - 0.1) / 0.3, 0, 1), clamp(1 - (ld - (BALL_OPEN.wet ? 5 : TRAIL.hold / 1000)) * 2.2, 0, 1));   /* 跟比賽當下一樣：至少留 1 秒；水田球浮著晃，一直跟 */
  }
  let tr = RP.trails.get(id);
  if (tr && !!tr.glow.userData.ink !== inkOn()) { for (const mm of [tr.glow, tr.core, tr.halo]) { RP.g.remove(mm); if (mm !== tr.halo) mm.geometry.dispose(); mm.material.dispose(); } tr = null; }   /* 重播中換了設定 */
  if (!tr) { const col = new THREE.Color(); tr = { glow: inkOn() ? inkMesh(RP_TRAIL_CAP) : vbTrailMesh(false, RP_TRAIL_CAP), core: vbTrailMesh(true, RP_TRAIL_CAP), halo: vbHaloSprite(col), T: { pts: [], col, fade: 1 } }; RP.g.add(tr.glow, tr.core, tr.halo); RP.trails.set(id, tr); }
  const ink = tr.glow.userData.ink;
  if (tr.key !== key || cutTo) { tr.key = key; tr.T.inkK = tr.T.inkN = undefined; }
  if (ink && T.length && T[0].cd === undefined) { T[0].cd = 0; for (let i = 1; i < T.length; i++) T[i].cd = T[i - 1].cd + Math.hypot(T[i].x - T[i - 1].x, T[i].y - T[i - 1].y, T[i].z - T[i - 1].z); }   /* 沿路公尺：新樣式的圖案要黏在空中 */
  // 沿著曲線每 6 cm 左右一點（一段最多切 16 份），點數超過上限就整體放寬間距
  const out = [], i0 = Math.max(0, rpTrackIdx(T, from)), i1 = fade > 0 ? rpTrackIdx(T, to) : -1, len = (i) => clamp(Math.ceil(Math.hypot(T[i + 1].x - T[i].x, T[i + 1].y - T[i].y, T[i + 1].z - T[i].z) / 0.06), 1, 16);
  if (i1 >= 0) {
    let segs = 0; for (let i = i0; i <= i1 && i + 1 < T.length; i++) segs += len(i);
    const sc = Math.min(1, (RP_TRAIL_CAP - 20) / Math.max(1, segs));
    const put = (i, u) => out.push({ p: vbTrailAt(rpCurve(T, i, u, new THREE.Vector3()), m), t: (T[i].t + (T[i + 1].t - T[i].t) * u) * 1000, s: ink ? T[i].cd + (T[i + 1].cd - T[i].cd) * u : undefined });
    for (let i = i0; i <= i1 && i + 1 < T.length; i++) {
      if (T[i + 1].cut) { out.length = 0; continue; }   /* 斷掉（瞬間換位置）：光帶從斷點之後重新開始 */
      if (T[i].held || T[i + 1].held) continue;
      const nn = Math.max(1, Math.round(len(i) * sc)), dt = T[i + 1].t - T[i].t, a = clamp((from - T[i].t) / dt, 0, 1), b = clamp((to - T[i].t) / dt, 0, 1);   /* 碰球、現在都在兩格中間：頭尾照真正的時間切 */
      if (b <= a) continue;
      for (let s2 = 0; s2 < nn; s2++) { const u = s2 / nn; if (s2 && u <= a) continue; const w = Math.max(u, a); if (w < b) put(i, w); }
    }
    if (out.length) { const i = Math.min(i1, T.length - 2); put(i, clamp((to - T[i].t) / (T[i + 1].t - T[i].t), 0, 1)); }   /* 最後一點：現在的球（或落點） */
    if (out.length && to >= RP.t) out[out.length - 1].p = vbTrailAt(m.position, m);
  }
  const R = tr.T; R.pts = out; R.fade = fade; R.land = ld > 0; R.landK = Math.min(1, ld / 0.18); R.style = ink ? inkStyle(spike ? 'spike' : '') : 0; R.col.copy(ink ? inkCol(vbTrailColor(q)) : vbTrailColor(q)); tr.halo.material.color.copy(R.col); tr.halo.userData.ballMesh = m;   /* 12-31 跟比賽當下一樣對到畫出來的球 */  if (R.style) tr.halo.material.map = inkHaloTex(R.style);
  // 光圈：重播也畫（以前重播沒有光圈，光帶前端是平平切掉的一截，看起來不是圓的）
  tr.halo.visible = ld ? hf > 0 : out.length > 1; if (tr.halo.visible) { const p = ld ? vbTrailAt(m.position, m) : out[out.length - 1].p, d = p.distanceTo(camera.position); tr.halo.position.copy(p); tr.halo.scale.setScalar(2 * TRAIL.haloR * ballFarK(d)); tr.halo.material.opacity = clamp((d - 0.5) / 1.5, 0, 1) * 0.9 * (ld ? hf : fade); }
  vbTrailBuild(R, tr.glow, TRAIL.haloR, 0.85, 0, to * 1000, true);
  vbTrailBuild(R, tr.core, TRAIL.haloR * 0.45, 0.2, 0.15, to * 1000, true);
}
// 人的位置也走平滑曲線（12-25 使用者「精華 FPS 太低、看起來好卡」：一秒只記 30 次，以前兩次之間走直線，速度每 1/30 秒突然變一次，慢動作時一頓一頓）
//   i＝第幾格、k＝到下一格的比例；回傳 [x, z, 高度, 面向, 每秒幾公尺]。瞬間換位置（一格超過 1.2 公尺）、那個人前後格不在：照直線
const _rpP = [0, 0, 0, 0, 0];
function rpManAt(F, i, k, p0, q) {
  const id = p0[0], row = (f) => f && f.p.find((r) => r[0] === id), t1 = F[i].t, h = Math.max(1e-3, (F[i + 1] || F[i]).t - t1), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const jump = (a, b) => Math.hypot(b[1] - a[1], b[2] - a[2]) > 1.2, d = [q[1] - p0[1], q[2] - p0[2], q[3] - p0[3], turn(p0[4], q[4])], far = jump(p0, q);
  let a = !far && i > 0 && t1 - F[i - 1].t < 0.12 ? row(F[i - 1]) : null, b = !far && F[i + 2] && F[i + 2].t - F[i + 1].t < 0.12 ? row(F[i + 2]) : null;
  if (a && jump(a, p0)) a = null; if (b && jump(q, b)) b = null;
  const ha = a ? t1 - F[i - 1].t : 0, hb = b ? F[i + 2].t - F[i + 1].t : 0, k2 = k * k, k3 = k2 * k, h01 = 3 * k2 - 2 * k3, h10 = k3 - 2 * k2 + k, h11 = k3 - k2;
  for (let j = 0; j < 4; j++) {
    const e0 = a ? (j < 3 ? p0[j + 1] - a[j + 1] : turn(a[4], p0[4])) : 0, e1 = b ? (j < 3 ? b[j + 1] - q[j + 1] : turn(q[4], b[4])) : 0;
    const m0 = a ? (e0 + d[j]) / (ha + h) * h : d[j], m1 = b ? (e1 + d[j]) / (hb + h) * h : d[j];
    _rpP[j] = p0[j + 1] + (far ? d[j] * k : d[j] * h01 + m0 * h10 + m1 * h11);
  }
  _rpP[2] = Math.max(Math.min(p0[3], q[3]), _rpP[2]);   // 落地那一格不能陷進地板
  _rpP[4] = Math.hypot(d[0], d[1]) / Math.max(h, 1 / 60);
  return _rpP;
}
// 每格跟上幾成（以 60 張為準換算）：畫面張數不同，鏡頭、動作跟的快慢都一樣
function rpK(k) { return 1 - Math.pow(1 - k, (RP.dt || 1 / 60) * 60); }
// 0.55 秒內要起跳攔網＝手先舉在臉前等（錄影沒記這個準備動作，以前重播裡手垂著就跳）
function rpBlkSoon(F, i, id) { for (let j = i + 1; j < F.length && F[j].t < RP.t + 0.55; j++) { const p = F[j].p.find((r) => r[0] === id); if (!p) return 0; if (p[5]) return p[5] === 9 ? clamp((0.55 - (F[j].t - RP.t)) / 0.3, 0, 1) : 0; } return 0; }
function updateReplay(dt) {
  const A = RP.A; RP.dt = dt; RP.povAv = null;
  if (RP.hl) hlPace();
  if (!RP.on) return;
  rpHideLive();
  if (RP.playing) { RP.t += dt * RP.speed; if (RP.t >= A.dur) { RP.t = A.dur; rpSetPlay(false); if (RP.hl) { hlLeave(); return; } if (RP.recorder && RP.recorder.state === 'recording') RP.recorder.stop(); } }
  if (!RP.hl) $('rp-time').value = RP.t, $('rp-clock').textContent = `${RP.t.toFixed(1)} / ${A.dur.toFixed(1)} 秒`;
  RP.own = true; try { rpSounds(A); } finally { RP.own = false; }   /* 做影片時只錄片段自己的聲音（11-volley-control.js sfx） */
  const [f0, f1, fi] = rpFrameAt(RP.t), RF = RP.F || REC.frames, k = f1.t > f0.t ? clamp((RP.t - f0.t) / (f1.t - f0.t), 0, 1) : 0;
  // 人
  const seen = new Set();
  for (const p0 of f0.p) {
    const [id, x, z, y, yaw, poseC, col, , ch, bs] = p0, q = f1.p.find((r2) => r2[0] === id) || p0;
    let av = RP.actors.get(id); if (!av) { av = RP.hl && !RP.hl.rec ? rpActor(p0) : makeAvatar(col || '#F2B705', ch, Number.isInteger(p0[10]) ? p0[10] : -1, p0[11] || null); RP.g.add(av.g); RP.actors.set(id, av); }
    seen.add(id); av.g.visible = true; { const nk = av.real && av.real.B && (av.real.B.neck_01 || av.real.B.head); if (nk && nk.scale.x !== 1) nk.scale.setScalar(1); }   /* 第一人稱那段縮掉的頭放回來（hlPovAfter） */
    if (typeof rpzFind === 'function') rpzFind(av, RF, fi, id);   /* 錄到的整副骨架（09-y-replay-pose.js） */
    const M = rpManAt(RF, fi, k, p0, q), X = M[0], Z = M[1], sp = M[4];
    av.g.position.set(X, 0, Z); av.g.rotation.y = M[3] + Math.PI; av.body.position.y = M[2];
    av.phase += dt * Math.min(12, sp * 5.5) * RP.speed;
    if (av.poseC !== poseC) { av.poseC = poseC; av.poseT = 0; } av.poseT = (av.poseT || 0) + dt * RP.speed;
    const dvR = rpDiveAt(A, id); av._rdh = dvR ? dvR.h : null;   /* 撲救：什麼時候、在哪裡碰到球（rpDives） */
    av.fall = poseC >= 10 && poseC <= 12 ? { a: 1, d: DIVE_D[poseC - 10], t: dvR ? RP.t - dvR.t0 : av.poseT } : poseC === 24 ? { a: 1, d: 0, fish: 'slip', t: av.poseT } : null;
    const bw = poseC ? 0 : rpBlkSoon(RF, fi, id);
    avDrive(av, poseC === 9 ? avBlockPose((bs || 0) + ((q[9] || 0) - (bs || 0)) * k) : bw > 0 ? avMix(avSetPose(poseC, av.poseT / 0.45, bs), AVP.blockReady, bw) : avSetPose(poseC, av.poseT / 0.45, bs), rpK(0.4), sp, av.body.position.y > 0.08);
    if (poseC >= 25 && poseC <= 28) { let tb = null, td = 0.9; for (const r of f0.b) { const d = r[4] === 1 ? Math.hypot(r[1] - X, r[3] - Z) : 9; if (d < td) { td = d; tb = RP.ballsM.get(r[0]); } } avTossHand(av, tb, av.poseT, poseC < 27 ? AI_TOSS_REL : JS_REL, poseC === 25 || poseC === 28); } else av._toB = null;   // 拋球：手掌托著球
  }
  for (const [id, av] of RP.actors) if (!seen.has(id)) av.g.visible = false;
  // 球＋軌跡（最近 2.5 秒，越舊越淡）
  const live = new Set();
  for (const [id, x, y, z, , sk, spin] of f0.b) {
    const q = f1.b.find((r2) => r2[0] === id) || [id, x, y, z];
    let m = RP.ballsM.get(id); if (!m) { m = sk ? rkBallMesh(sk) : newBallMesh(); RP.g.add(m); RP.ballsM.set(id, m); }
    m.visible = true; m.position.set(x + (q[1] - x) * k, y + (q[2] - y) * k, z + (q[3] - z) * k); live.add(id);
    { const TT = A.tracks.get(id), j = TT ? rpTrackIdx(TT, RP.t) : -1;   /* 球也照同一條曲線走（以前兩點之間直線移動，球路有稜角） */
      if (j >= 0 && j < TT.length - 1 && !TT[j].held && !TT[j + 1].held && !TT[j + 1].cut) rpCurve(TT, j, clamp((RP.t - TT[j].t) / (TT[j + 1].t - TT[j].t), 0, 1), m.position); else if (j >= 0 && j === TT.length - 1 && !TT[j].held) m.position.set(TT[j].x, TT[j].y, TT[j].z); }
    if (sk === 'bd') { if (Math.hypot(q[1] - x, q[2] - y, q[3] - z) > 1e-3) m.lookAt(m.position.x + (q[1] - x), m.position.y + (q[2] - y), m.position.z + (q[3] - z)); }
    else if (spin > 0 && m.position.y > BALL_R + 0.03) {   // 照錄下來的轉速轉（上旋：轉軸水平、跟飛行方向垂直）；沒記轉速的（飄球、好的舉球）不轉
      const vx = q[1] - x, vz = q[3] - z, h = Math.hypot(vx, vz);
      if (h > 1e-4) m.rotateOnWorldAxis(SPIN_AX.set(vz / h, 0, -vx / h), spin * dt * RP.speed);
    }
  }
  for (const [id, m] of RP.ballsM) if (!live.has(id)) { m.visible = false; const tr = RP.trails.get(id); if (tr) tr.glow.visible = tr.core.visible = tr.halo.visible = false; }
  for (const mk of RP.marks) { const age = RP.t - mk.t; mk.o.visible = age >= 0 && age < mk.life; if (mk.o.visible && mk.o.material) mk.o.material.opacity = Math.min(1, 1.4 - age / mk.life); }
  // 鏡頭
  if (RP.view === 'hl') { try { hlCamera(); } catch (e) { console.error('[得分精華] 鏡頭出錯', e); hlAbort(); return; } }
  else if (RP.view === 'cam' && REC.cam) { camera.position.copy(REC.cam.p); camera.quaternion.copy(REC.cam.q); camera.fov = REC.cam.fov; }
  else if (RP.view === 'top') { const c = RP.topC || state.items.find((i) => CAT[i.type].court === 'vb') || { x: 0, z: 0 }; camera.position.set(c.x + 0.01, 24, c.z + 9); camera.lookAt(c.x, 0, c.z); camera.fov = 55; }
  else {
    // 跟著球：鏡頭擺在球往館內（最近的球場中心）那一側，並限制在建物裡面，不會穿到牆外
    const m = [...RP.ballsM.values()].find((q) => q.visible);
    if (m) {
      const tgt = m.position, cs = state.items.filter((i) => CAT[i.type].court);
      const c = cs.sort((a, b) => Math.hypot(a.x - tgt.x, a.z - tgt.z) - Math.hypot(b.x - tgt.x, b.z - tgt.z))[0] || { x: 0, z: 0 };
      const back = new THREE.Vector3(c.x - tgt.x, 0, c.z - tgt.z); if (back.lengthSq() < 1) back.set(0, 0, 1); back.normalize().multiplyScalar(6);
      const P = outlinePoly(), xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
      const want = new THREE.Vector3(THREE.MathUtils.clamp(tgt.x + back.x, Math.min(...xs) + 0.8, Math.max(...xs) - 0.8), Math.min(Math.max(2.2, tgt.y + 1.5), Math.max(2.5, state.building.H - 0.8)), THREE.MathUtils.clamp(tgt.z + back.z, Math.min(...zs) + 0.8, Math.max(...zs) - 0.8));
      if (RP.followJump) { camera.position.copy(want); RP.followJump = false; } else camera.position.lerp(want, rpK(0.12));
      camera.lookAt(tgt);
    }
    camera.fov = 60;
  }
  camera.updateProjectionMatrix();
  // 光尾面向鏡頭，要等這一格的鏡頭擺好才畫（以前先畫光尾再移鏡頭，換鏡頭那一格是歪的）
  const cutTo = !RP.camP || RP.camP.distanceTo(camera.position) > 1; (RP.camP ||= new THREE.Vector3()).copy(camera.position);
  for (const id of live) rpTrail(A, id, RP.ballsM.get(id), cutTo);
  rpLandRing(A, live);
  // 角落資訊
  if (RP.hud && RP.hl) hlHud();
  else if (RP.hud && performance.now() - RP.hudT > 100) {
    RP.hudT = performance.now();
    const c = RP.hudCv.getContext('2d'); c.clearRect(0, 0, 512, 160); c.fillStyle = 'rgba(27,38,56,.82)'; c.fillRect(0, 0, 512, 160); c.fillStyle = '#F2B705'; c.fillRect(0, 0, 6, 160);
    c.fillStyle = '#F2B705'; c.font = 'bold 30px sans-serif'; c.fillText(uiT('球路偵測回放'), 22, 42);
    const hitsSoFar = A.hits.filter((h) => h.t <= RP.t), lastHit = hitsSoFar[hitsSoFar.length - 1];
    c.fillStyle = '#fff'; c.font = '24px sans-serif';
    c.fillText(uiT(`擊球 ${hitsSoFar.length}　最快 ${KMH(Math.max(0, ...hitsSoFar.map((h) => h.v || 0)))} km/h`), 22, 84);
    c.fillText(uiT(`${lastHit ? '上一球 ' + KMH(lastHit.v || 0) + ' km/h　' : ''}${RP.t.toFixed(1)} 秒`), 22, 120);
    RP.hud.material.map.needsUpdate = true;
  }
  const aspect = renderer.domElement.width / renderer.domElement.height, dist = 1, hh = Math.tan(((camera.fov / 2) * Math.PI) / 180) * dist;
  if (RP.hud && !RP.hl) { RP.hud.position.set(-hh * aspect + 0.36, hh - 0.13, -dist); RP.hud.scale.set(0.64, 0.2, 1); }
}
// 錄影片用的畫面＋聲音（2026-11-18 使用者要求下載的精華也要有擊球、落地聲）：遊戲音效的總線另外接一條到錄影，
//   跟喇叭音量無關（關靜音也錄得到）；music＝另外配背景音樂（只進影片、喇叭聽不到；只有下載的個人精華用）。done() 錄完拔掉
const RP_BPS = () => (PHONE_VIEW ? 8e6 : 12e6);   // 60 張：電腦 12、手機 8（一球約 8 秒＝電腦 12 MB 以內）
function rpStream(cv, music) {
  const stream = cv.captureStream(60), parts = [];   /* 12-25 使用者「精華 FPS 太低、好卡」：以前影片一秒只收 30 張 → 60 */
  try {
    if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ac = SFX.ctx, dest = ac.createMediaStreamDestination(); sfxWake(ac);
    if (SFX.on) { const tap = ac.createGain(); tap.gain.value = 0.9; sfxBus(ac).mix.connect(tap).connect(dest); parts.push(() => tap.disconnect()); }
    if (music) {
      const a = new Audio('assets/bgm/lobby-theme.mp3?v=3'); a.loop = true; a.crossOrigin = 'anonymous';
      const src = ac.createMediaElementSource(a), g = ac.createGain(); g.gain.value = 0.32; src.connect(g).connect(dest);   // 只接到錄影，不接喇叭
      a.play().catch(() => {}); parts.push(() => { a.pause(); src.disconnect(); g.disconnect(); });
    }
    if (parts.length) for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
  } catch (e) { /* 不支援就只錄畫面 */ }
  const v9 = !PHONE_VIEW, want = stream.getAudioTracks().length ? (v9 ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']) : (v9 ? ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'] : ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']);   /* 12-16 使用者「精華影片 FPS 有點低」：手機壓 VP9 很吃 CPU、畫面掉格 → 手機先用 VP8 */
  return { stream, type: want.find((t2) => MediaRecorder.isTypeSupported(t2)) || 'video/webm', done() { for (const f of parts) try { f(); } catch (e) { /* ignore */ } } };
}
// 下載影片：從頭用 1 倍速播一次，同時錄下畫面（WebM）
function rpDownload() {
  const cv = renderer.domElement;
  if (!cv.captureStream || typeof MediaRecorder === 'undefined') { toast('這個瀏覽器不支援錄影片，請用電腦版 Chrome 或 Edge'); return; }
  const S = rpStream(cv);
  RP.chunks = []; RP.recorder = new MediaRecorder(S.stream, { mimeType: S.type, videoBitsPerSecond: RP_BPS() });
  RP.recorder.ondataavailable = (e) => { if (e.data.size) RP.chunks.push(e.data); };
  RP.recorder.onstop = () => {
    S.done(); const blob = new Blob(RP.chunks, { type: 'video/webm' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `球路回放-${new Date().toLocaleDateString('zh-TW').replace(/\//g, '')}.webm`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000); toast('影片存好了（WebM，可以用瀏覽器或 VLC 播）'); $('rp-dl').disabled = false;
  };
  RP.t = 0; RP.speed = 1; rpSetPlay(true); RP.recorder.start(200); $('rp-dl').disabled = true;
  toast('錄製中：從頭播一次，播完就會下載');
}
// ---- 得分精華（WEB-025）：比賽中每台電腦自己記最近 10 秒（不多傳任何訊息）；有人打出得分（不含對手失誤送分）
//      就用 Play One 球斜拉轉場、從第三人稱重播那一球；自己得的分另外收起來，比賽結束可以下載成一支影片（在自己電腦上產生，伺服器不存）
const HL = { snd: [], buf: [], old: [], oldP: [], oldAt: 0, el: 0, ids: new Map(), nid: 0, last: 0, mine: [], wasOn: false, pendT: 0, btn: null, tag: null, tr: null, css: false, after: null, pt: null };
const HL_KIND = { spike: '扣球', tip: '吊球', hit: '攻擊', serve: '發球', block: '攔網' };
// 擊球前、落地後各錄幾秒、片段最長幾秒、轉場幾秒（改了要一起看 12-match-2v2.js 的 HL_GAP：重播播完回到現場後約 2～3 秒吹哨）
const HL_PRE = 2.5, HL_POST = 0.9, HL_MAX = 9, HL_TR = 1.2, HL_LEAD = 2.2, HL_SRV_LEAVE = 1.3;   // 2026-12-02 使用者：精華長短照這一球怎麼打（見 hlCut），最長 9 秒
// 比賽中自動播：只有一段時從得分那一下前 HL_LEAD 秒播到球落地（12-23 起不倒帶重播第一人稱，省下的時間往前多播一點，看得到舉球）；轉場色帶開始退出才開始播；
//   發球位置擺好後 HL_SRV_LEAVE 秒一定收（收尾轉場跑完剛好吹哨，發球時間不變）
function hlId(o) { if (!HL.ids.has(o.uuid)) HL.ids.set(o.uuid, ++HL.nid); return HL.ids.get(o.uuid); }
// 新比賽：還沒下載的精華留著（結算面板還沒按下載、下一場就開始了，以前會整個不見——2026-11-18 使用者回報），打完這場跟這場的一起下載；
//   已經下載過的才丟掉。最多留 30 球。人物編號（ids）不歸零：留著的片段和新比賽的人不會撞號
// 比賽中每一個跟球有關的聲音都記下來（sfx 一呼叫就記，開靜音也記）；同一種聲音 0.15 秒內只記一次
const HL_SND = new Set(['spike', 'serve', 'hit', 'tip', 'set', 'bump', 'overhead', 'block', 'floor', 'net', 'tape', 'antenna', 'wall']), HL_TOUCH = new Set(['spike', 'serve', 'hit', 'tip', 'set', 'bump', 'overhead', 'block']);
// 精華剪輯用的碰球紀錄（2026-12-02）：誰（代號、隊伍）、什麼時候、哪一種、碰完球速；最多留 60 筆
function hlTouch(id, k, spd) {
  if (!VM.on || RP.on || !id) return;
  const sub = id === vmMe() && !!VM.subMe;   // 27-01-02 電腦替我打的：不算我的
  const L = HL.touch || (HL.touch = []); L.push({ t: performance.now() / 1000, id, k, team: vmTeamOf(id), spd: +spd || 0, sub });
  if (L.length > 60) L.splice(0, L.length - 60);
  if (!sub && typeof shareNote === 'function') shareNote(id, k, spd);   /* 12-16 分享成績圖：自己碰球的那一瞬間（09-z-share.js） */
}
function hlSound(k, q, pos) {
  if (!VM.on || RP.on || !HL_SND.has(k)) return;
  const t = performance.now() / 1000, L = HL.snd;
  for (let i = L.length - 1; i >= 0 && L[i].t > t - 0.15; i--) if (L[i].k === k) return;
  L.push({ t, k, q, p: pos ? [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)] : null });
  while (L.length && L[0].t < t - 60) L.shift();   /* 12-23 長來回前面的好操作也會播：聲音多留一點（一筆很小） */
}
function hlReset() {
  if (typeof shareReset === 'function') shareReset();
  HL.snd = []; rpPoolClear(); HL.buf = []; HL.old = []; HL.oldP = []; clearTimeout(HL.pendT); hlButton(false); hlPickClose(true); HL.matchNo = (HL.matchNo || 0) + 1;
  const keep = HL.mine.filter((c) => !c.saved).slice(-30);
  if (keep.length && performance.now() - (HL.keepT ?? -1e9) > 5000) HL.keepT = performance.now();   // 晚一點說：不然被「比賽開始」的提示蓋掉
  HL.mine = keep; if (!keep.length) { HL.ids.clear(); HL.nid = 0; }
}
function hlTick(now) {
  if (HL.skEl && !HL.skEl.hidden && (!VM.on || VM.phase === 'rally' || VM.phase === 'serve')) HL.skEl.hidden = true;
  if (VM.on && !HL.wasOn) { HL.wasOn = true; hlReset(); }
  else if (!VM.on && HL.wasOn) { HL.wasOn = false; HL.buf = []; HL.old = []; HL.oldP = []; vbWarmClear(); if (HL.mine.length) hlButton(true); }
  if (!VM.on) { if (RP_POOL.map.size) rpPoolClear(); return; }
  rpPoolWarm(now);
  if (RP.on || (now - HL.last < 33 && !(typeof rpzTouch === 'function' && rpzTouch()))) return;   /* 碰球那一格一定錄（09-y-replay-pose.js） */
  HL.last = now; { const f = recFrame(now / 1000, hlId); HL.buf.push(f); if (typeof rpzMark === 'function') rpzMark(f, hlId); }
  hlOldTick(now / 1000);
  while (HL.buf.length && HL.buf[0].t < now / 1000 - 10) { const f = HL.buf.shift(); if (HL.oldP.some((e) => f.t > e.t - 1 && f.t < e.t + 0.8)) HL.old.push(f); }
}
// 12-23 使用者「選該球前三好的操作播出來」：錄影只留最近 10 秒，長來回前面的好操作會被丟掉 → 每半秒看一次，把這一球目前最好的 HL_TOP - 1 下前後約 2 秒留著（同一份畫格、不複製）
function hlOldTick(t) {
  if (VM.phase === 'serve') { if (HL.old.length) HL.old = []; if (HL.oldP.length) HL.oldP = []; return; }
  if (t - HL.oldAt < 0.5) return;
  HL.oldAt = t;
  const T = hlRally(), seen = new Set(HL.oldP.map((e) => e.t)), more = hlPlays(T.map((e) => ({ ...e, r: e.t })), HL.buf, t).filter((e) => e.t > t - 9 && e.t < t - 5 && !seen.has(e.t));
  if (!more.length) return;
  HL.oldP = hlTop(HL.oldP.concat(more), HL_TOP - 1);
  HL.old = HL.old.filter((f) => HL.oldP.some((e) => f.t > e.t - 1 && f.t < e.t + 0.8));
}
// 這一球（最後一次發球以後）的碰球紀錄
function hlRally() { const T = HL.touch || []; let i = T.length - 1; while (i > 0 && T[i].k !== 'serve') i--; return T.slice(Math.max(0, i)); }
// 挑最好的 n 下：太靠近的（同一波，例如重扣和接起它）只留比較好的那一下；自己做的稍微優先
function hlTop(P, n) {
  const w = (e) => e.sc + (e.id === vmMe() ? 8 : 0), out = [];
  for (const e of [...P].sort((a, b) => w(b) - w(a))) if (out.length < n && !out.some((q) => Math.abs(q.t - e.t) < HL_EV_A + HL_EV_B)) out.push(e);
  return out;
}
// 得分了：by＝打出這一分的人（null＝對手失誤送分，不重播；undefined＝舊版伺服器沒帶，只重播落地得分）
function hlOnPoint(win, why, by, kind) {
  lifeOnPoint(win, by);   // 12-24 得分、失分後的小反應（07-z-life.js）
  if (!walk.on || VM.noScore) return;   // 教的球不重播（12-30）
  HL.sk = new Set(); hlSkipDraw();   /* 12-16：這一球誰按了跳過 */
  if (by === undefined) { if (!/落地得分/.test(why || '')) return; by = null; }
  else if (!by) return;
  clearTimeout(HL.pendT); HL.land = null; hlHold();
  /* 12-22 使用者「精華回放球還是沒放到落地」：以前一律收到得分後 0.9 秒就剪。連線比賽畫面上的球比伺服器晚（網路＋平滑緩衝），
     有時候得分訊息到了、畫面上的球還在空中，0.9 秒後剪 → 錄到的最後一格球還沒落地。
     現在：至少等 0.9 秒，而且要等錄到的球真的碰到地板（高度 ≤ 球半徑＋6 cm）後再錄 HL_LAND_AFTER 秒；最多等 HL_WAIT_MAX 秒（伺服器等精華約 9 秒，夠） */
  const t0 = performance.now(), ptT = HL.buf.length ? HL.buf[HL.buf.length - 1].t : t0 / 1000;
  /* 12-26 使用者「精華都還沒播完就被切掉」：以前只錄到落地後 0.6 秒，片子一播完彩帶馬上蓋上來 → 錄到落地後 HL_LAND_AFTER 秒，彩帶蓋上來之前至少再看得到 1 秒。
     落地只找最後一次碰球之後的（貼地救起來的球低低彈起，以前會被當成落地，提早剪） */
  const tch = HL.touch && HL.touch.length ? HL.touch[HL.touch.length - 1].t : 0, from = tch <= ptT && tch > ptT - 8 ? tch : ptT - 1.2;   // 很慢的手機：得分訊息比落地晚 1.6 秒才到，只往回找 1.2 秒會找不到、白等 3 秒
  const go = () => {
    const el = (performance.now() - t0) / 1000, last = HL.buf.length ? HL.buf[HL.buf.length - 1].t : 0, land = hlLandT(from);
    HL.el = el; HL.land = land;
    if (el < HL_WAIT_MAX + (land == null ? 0 : HL_LAND_AFTER) && (el < HL_POST || land == null || last < land + HL_LAND_AFTER)) { HL.pendT = setTimeout(go, 100); return; }
    try { if (!hlCut(by, kind)) hlFree(); } catch (e) { console.error('[得分精華] 剪片段失敗', e); hlAbort(); }
  };
  HL.pendT = setTimeout(go, HL_POST * 1000);   // 先在現場看球落地，順便把落地後的畫面錄進來
}
const HL_WAIT_MAX = 3, HL_LAND_AFTER = 1.15;   // 最多等幾秒看球落地、落地後再錄幾秒（多出的 0.15 秒＝算落地時間、彩帶甩進來的誤差）
// 這一球裡「夠好」的操作（得分那一下另外算）；普通的接球、舉球不算：
//   接強扣（嚴格）：對方扣過來 HL_DIG_KMH 以上、接起來後同一隊舉球（舉／上手）再攻擊（扣／攻／吊）＝接到位還組織得起來
//   撲救：碰球那一刻是撲救／魚躍姿勢（錄影裡姿勢 10～12），而且下一下還是同一隊碰到（救起來了）
//   攔到重扣：攔到 HL_DIG_KMH 以上的扣球，球沒死、繼續打
//   重扣被救：扣出 HL_DIG_KMH + 10 以上，但被對面碰到、沒得分
const HL_DIG_KMH = 70;   // 70：電腦對打一場扣球 48～78 km/h，70 以上約最快的一成
const HL_TOP = 3, HL_EV_A = 0.75, HL_EV_B = 0.6, HL_PLAY = 6.8;   // 最多幾段；前面的操作播擊球前 A 秒～後 B 秒；全部加起來（含慢動作）最多播幾秒（以前一段＋倒帶第一人稱約 6～7 秒，一樣長、下一球不會變慢）
function hlPlays(T, frames, land) {
  const out = [];
  for (let j = 1; j < T.length; j++) {
    const e = T[j], p = T[j - 1], n1 = T[j + 1], n2 = T[j + 2]; if (e.r > land) break;
    const same = (q) => q && q.team === e.team, kmh = Math.round(p.spd * 3.6), own = Math.round(e.spd * 3.6), from = p.team !== e.team && ['spike', 'hit'].includes(p.k);
    let sc = 0, title = '', kind = 'dig';
    if (['bump', 'set', 'overhead', 'hit'].includes(e.k)) {
      if (from && kmh >= HL_DIG_KMH && same(n1) && ['set', 'overhead'].includes(n1.k) && same(n2) && ['spike', 'hit', 'tip'].includes(n2.k)) { sc = 60 + (kmh - HL_DIG_KMH) / 2; title = `接起 ${kmh} km/h 強扣`; }
      const rid = e.id === vmMe() ? 'me' : e.id;
      if (same(n1) && frames.some((f) => Math.abs(f.t - e.r) < 0.3 && f.p.some((q) => q[0] === rid && q[5] >= 10 && q[5] <= 12))) { const s2 = 55 + Math.min(kmh, 120) / 10; if (s2 > sc) { sc = s2; title = '撲救救起來'; kind = 'dive'; } }
    }
    if (!sc && n1 && e.k === 'block' && from && kmh >= HL_DIG_KMH) { sc = 52 + (kmh - HL_DIG_KMH) / 3; title = `攔到 ${kmh} km/h 重扣`; kind = 'block'; }
    if (!sc && n1 && n1.team !== e.team && ['spike', 'hit'].includes(e.k) && own >= HL_DIG_KMH + 10) { sc = 48 + (own - HL_DIG_KMH - 10) / 3; title = `扣球 ${own} km/h`; kind = 'spike'; }
    if (sc) out.push({ ...e, pr: p.r, sc, title, kind });
  }
  return out;
}
// 錄影裡 from 秒之後，比賽那顆球落地的時間；沒有＝null
//   12-22 使用者「還是沒有播到球落地」：以前任何一顆球在地上就算（場邊、地上本來就躺著的球）→ 一收到得分就當作落地了，照舊 0.9 秒就剪。
//   現在只認這段時間裡飛過 0.5 m 以上、之後才掉到地上的球
function hlLandT(from) {
  //   一秒錄 30 格，球落地那一瞬間常常剛好沒錄到（貼地那格在兩格中間）→ 掉到 0.45 m 以下之後開始往上（彈起來）也算落地
  const up = new Set(), prev = new Map();
  for (const f of HL.buf) {
    if (f.t < from) continue;
    for (const r of f.b) {
      if (r[4]) continue;
      const id = r[0], y = r[2], p = prev.get(id); prev.set(id, { y, t: f.t });
      if (y > 0.5) { up.add(id); continue; }
      if (!up.has(id)) continue;
      if (y <= 0.165) return f.t;
      if (p && p.y < 0.45 && y > p.y + 0.01) return p.t;
    }
  }
  return null;
}
function hlCut(by, kind) {   // 回傳 true＝開始播重播
  if (!HL.buf.length || RP.on || HL.tr || !VM.on) return false;
  const end = HL.buf[HL.buf.length - 1].t, fr = HL.buf.filter((f) => f.t >= end - 9.5);
  if (fr.length < 30) return false;
  const t0 = fr[0].t, snd = HL.snd.filter((e) => e.t >= t0 && e.t <= end), frames = fr.map((f) => ({ t: f.t - t0, b: f.b, p: f.p, it: f.it })), d = frames[frames.length - 1].t, lt = HL.land ?? hlLandT(end - HL_WAIT_MAX - 1.2);
  /* 12-23：錄到真的落地時間就用它。連線時畫面晚到，錄影只多錄到落地後 HL_LAND_AFTER 秒，照舊倒推 0.9 秒會早 0.3 秒 → 攔下去馬上落地的球，攔網那一下被漏掉、剪成前一下 */
  const land = lt != null ? lt - t0 : d - HL_POST, de = lt != null ? Math.min(d, land + HL_LAND_AFTER + 0.15) : d;   // de：比賽中播到這裡（得分訊息晚到時，球早就躺在地上，不用播那麼久）
  const touch = snd.filter((e) => HL_TOUCH.has(e.k) && e.t - t0 < land - 0.05), real = touch.filter((e) => e.k === kind).pop() || touch.pop();   // 得分那一下：用真的有出聲的擊球
  const hit = real ? { t: real.t - t0 } : recAnalyze(frames, []).hits.filter((h) => h.t < land - 0.05).pop();   // 沒記到才從球路猜
  // 剪輯規則（2026-12-02 使用者同意）：ACE 從拋球開始；攔網得分從對方舉球開始；攻擊得分從我方這一波的第一下（接發／防守）開始；
  //   如果第一下是接起對方的強扣，就從對方扣球開始（整串都算）；最長 HL_MAX 秒。找不到碰球紀錄時照舊：得分那一下往前 HL_PRE 秒
  let st = (hit ? hit.t : land - 0.8) - HL_PRE;
  const team = by ? vmTeamOf(by) : -1, T = hlRally().filter((e) => e.t >= t0 && e.t - t0 < land - 0.05).map((e) => ({ ...e, r: e.t - t0 }));
  let i = T.length - 1; while (i >= 0 && T[i].team !== team) i--;
  if (team >= 0 && i >= 0) {
    const last = T[i];
    if (last.k === 'serve') { const rel = hlTossStart(frames, last.r); st = Math.min(last.r - 2.1, rel != null ? rel - 0.5 : Infinity); }   /* 12-07：蓄力高拋比 2.1 秒長時從出手前 0.5 秒 */
    else if (last.k === 'block') { let j = i - 1; while (j >= 0 && !(T[j].team !== team && T[j].k === 'set')) j--; st = j >= 0 ? T[j].r - 0.5 : last.r - 1.5; }
    else { let j = i; while (j > 0 && T[j - 1].team === team) j--; st = T[j].r - 0.8; const p = T[j - 1]; if (p && p.team !== team && p.k === 'spike' && p.spd >= 14) st = p.r - 1.0; }
  }
  /* 12-22 使用者「那要怎麼讓接一個強扣或是救一個極限球也算是精華的一部分」「接球的話可以嚴格」：自己這隊救起來後得分＝下載的精華從對方扣球前開始（整串）；自己的好防守也放進賽後下載的精華集 */
  const plays = hlPlays(T, frames, land), def = plays.filter((e) => e.kind === 'dig' || e.kind === 'dive').reduce((a, e) => (!a || e.sc > a.sc ? e : a), null);
  if (def && def.team === team) st = Math.min(st, def.pr - 0.6);
  const mk = (st0, en, id, hitR, title, kd) => {
    const s0 = Math.max(0, st0, en - HL_MAX), clip = frames.filter((f) => f.t >= s0 && f.t <= en).map((f) => ({ t: f.t - s0, b: f.b, p: f.p, it: f.it }));   /* it＝道具模式的道具（07-z-fun-items） */
    hlAddToss(clip);
    return { snd: snd.filter((e) => e.t - t0 >= s0 && e.t - t0 <= en).map((e) => ({ ...e, t: e.t - t0 - s0 })), sc: VM.sc ? (vmTeamOf(vmMe()) === 1 ? [VM.sc[1], VM.sc[0]] : [...VM.sc]) : null, kmh: ['spike', 'hit', 'serve'].includes(kd) && team >= 0 && i >= 0 && T[i].spd > 0 ? Math.round(T[i].spd * 3.6) : 0, frames: clip, by: id && id === vmMe() ? 'me' : id, hit: hitR != null ? hitR - s0 : null, title, kind: kd, court: VM.c ? { x: VM.c.x, z: VM.c.z, rot: VM.c.rot || 0 } : null, m: HL.matchNo || 0 };   // m＝第幾場（不同場的電腦會用一樣的代號）
  };
  const who = (id, sub) => id === vmMe() ? sub ? NET.name : '你' : vmName(id), bySub = T.filter((e) => e.id === by).pop()?.sub, me = !!by && by === vmMe() && !bySub, name = by ? who(by, bySub) : '';
  const sc = mk(st, d, by, hit ? hit.t : null, by ? `${name} ${HL_KIND[kind] || ''}得分` : '得分', kind);
  if (me) HL.mine.push(sc); if (typeof rpzTrim === 'function') rpzTrim();
  if (def && def.id === vmMe() && !def.sub && !(me && def.team === team)) HL.mine.push(mk(def.pr - 0.6, def.team === team ? d : Math.min(d, def.r + 2.2), def.id, def.r, `你 ${def.title}`, 'dig'));   // 自己救的：放進賽後精華集（同一球自己也得分就已經在裡面了）
  /* 12-23 使用者「我覺得精華可以從第一人稱或第三人稱選一個比較好的視角（每球可能不一樣）然後選該球前三好的操作播出來最多三段也可能只有一段」：
     得分那一下一定播、放最後（播到球落地）；前面照時間順序接最多 HL_TOP - 1 段好操作，沒有夠好的就只播得分那一段。
     全部加起來最多 HL_PLAY 秒（剪得比較晚就再少一點），放不下的不播；視角在 hlPickView 選，一段一個、不再倒帶重播 */
  const A = hit ? hit.t : Math.max(0, land - 0.8), room = Math.min(HL_PLAY, 8.3 - HL.el), slow = 0.7;
  const len = (a) => de - a + slow, evLen = HL_EV_A + HL_EV_B + 0.35;
  const cand = kind === 'serve' ? [] : hlTop(HL.oldP.filter((e) => e.t - 0.9 < t0).map((e) => ({ ...e, r: e.t - t0 })).concat(plays.filter((e) => e.t - 0.9 >= t0)).filter((e) => e.r < A - 0.3), 9);
  let a0 = Math.max(0, A - 1), evs = [], used = len(a0);
  for (const e of cand) {
    if (evs.length >= HL_TOP - 1) break;
    if (e.r + HL_EV_B > a0) { const b = Math.max(0, Math.min(a0, e.r - HL_EV_A)); if (used + a0 - b <= room && !evs.some((q) => q.r + HL_EV_B > b)) { used += a0 - b; a0 = b; } continue; }   // 離得分那一下很近：同一段往前多播一點，不切開
    if (used + evLen <= room) { evs.push(e); used += evLen; }
  }
  if (!evs.length) a0 = Math.min(a0, Math.max(0, A - HL_LEAD, de + slow - (8.3 - HL.el)));   /* 12-26 放不下就少播前面，得分那一段一定播完 */
  /* 12-07 使用者：ACE 重播看不到拋球（蓄力高拋從出手到擊球超過 1.5 秒）→ 發球得分從球離手前 0.3 秒開始播，下一球照多出來的時間延後 */
  if (kind === 'serve' && hit) { const rel = hlTossStart(frames, A); if (rel != null && rel - 0.3 < a0) { const b = Math.max(0, rel - 0.3); if (VM.host && VM.next) VM.next.at += a0 - b; a0 = b; } }
  const all = HL.old.concat(HL.buf);
  const seg = (a, b, id, h, title, kd, early) => {   // a、b、h：跟 frames 同一個時間（HL.old 的是負的）
    const F = all.filter((f) => f.t - t0 >= a && f.t - t0 <= b).map((f) => ({ t: f.t - t0 - a, b: f.b, p: f.p, it: f.it })); hlAddToss(F);
    return { snd: HL.snd.filter((e) => e.t - t0 >= a && e.t - t0 <= b).map((e) => ({ ...e, t: e.t - t0 - a })), frames: F, by: id && id === vmMe() ? 'me' : id, hit: h != null ? h - a : null, title, kind: kd, court: sc.court, m: sc.m, early, pick: true };
  };
  const clips = evs.sort((a, b) => a.r - b.r).map((e) => seg(e.r - HL_EV_A, e.r + HL_EV_B, e.id, e.r, `${who(e.id, e.sub)} ${e.title}`, e.kind, true)).filter((c) => c.frames.length > 20);
  clips.push(seg(a0, de, by, hit ? hit.t : null, sc.title, kind, false));
  hlWipe(() => { if (!hlOpen(clips, false)) hlFree(); });
  return true;
}
// 電腦發球是在擊球點直接變出球（沒有拋球）：重播補一段拋球——球在半空中突然出現的，往前 1 秒從發球的人手上拋上去，剛好落到擊球點
//   （補的這段標成「在手上」，不算擊球、不畫軌跡）
// 發球的球離手那一刻：擊球前「在手上」（第 5 欄＝1）的球往回找，高度一路往下到最低點＝出手；最多往前找 3 秒
function hlTossStart(frames, hit) {
  let i = frames.findIndex((f) => f.t >= hit); if (i < 0) i = frames.length - 1;
  let best = null, by = -Infinity, up = true;   /* 往回看：先往上到拋球最高點，再往下到出手點 */
  for (let j = i; j >= 0 && frames[j].t >= hit - 3; j--) {
    const r = frames[j].b.find((q) => q[4] === 1); if (!r) { if (best != null) break; continue; }
    if (up) { if (r[2] >= by) { by = r[2]; best = frames[j].t; continue; } up = false; }
    if (r[2] >= by - 1e-4) break;   /* 不再往下（拿在手上沒動）＝出手點 */
    by = r[2]; best = frames[j].t;
  }
  if (up) return null;   /* 沒看到往下那段＝不是拋球 */
  return best != null && hit - best > 0.25 ? best : null;
}
function hlAddToss(clip) {
  const seen = new Set();
  for (let i = 0; i < clip.length; i++) for (const r of clip[i].b) {
    if (seen.has(r[0])) continue; seen.add(r[0]);
    const [id, x, y, z, held] = r; if (i === 0 || held || y < 1.8) continue;
    if (clip.slice(Math.max(0, i - 15), i).some((f) => f.b.some((q) => q[4] === 1 && q[0] !== id && Math.hypot(q[1] - x, q[3] - z) < 3))) continue;   /* 12-11 使用者「回放電腦發球拋起來有兩顆球」：出手前 0.5 秒內已經錄到拋起來的球（電腦拋球 a._toss、自己拋的球）就不另外補一顆 */
    const t1 = clip[i].t, t0 = Math.max(clip[0].t, t1 - 1), T = t1 - t0; if (T < 0.3) continue;
    let who = null, wd = 1.6;   // 發球的人：擊球那一格離球最近的人
    for (const q of clip[i].p) { const d = Math.hypot(q[1] - x, q[2] - z); if (d < wd) { wd = d; who = q[0]; } }
    if (!who) continue;
    const j0 = clip.findIndex((f) => f.t >= t0), p0 = clip[j0].p.find((q) => q[0] === who); if (!p0) continue;
    const y0 = 1.3 + (p0[3] || 0), vy = (y - y0 + 4.9 * T * T) / T;
    for (let j = j0; j < i; j++) {
      const u = clip[j].t - t0, k = u / T;
      clip[j] = { ...clip[j], b: clip[j].b.concat([[id, +(p0[1] + (x - p0[1]) * k).toFixed(3), +(y0 + vy * u - 4.9 * u * u).toFixed(3), +(p0[2] + (z - p0[2]) * k).toFixed(3), 1]]) };
    }
  }
}
// 播一段或好幾段（下載時把自己的得分接成一支）；rec＝同時錄成影片
// watch＝賽後先看這一球（順便錄好存著：看完要下載就不用再播一次）
function hlOpen(clips, rec, watch) {
  if (RP.on || !clips.length) return false;
  try { return hlOpen0(clips, rec, watch); } catch (e) { console.error('[得分精華] 開重播失敗', e); hlAbort(); return false; }
}
// 重播出錯：直接收掉回到現場，不能讓比賽卡在重播畫面
function hlAbort() { if (RP.hl && RP.hl.rec) RP.hl.cancel = true; try { if (RP.on) closeReplay(); } catch (e) { /* 收不乾淨也要放開 */ } const hadHl = !!RP.hl; RP.on = false; RP.hl = null; RP.F = null; rpCover(false); if (hadHl) walk.paused = walkPauseWant(); if (HL.tag) HL.tag.hidden = true; if (HL.tr) { HL.tr.el.remove(); HL.tr = null; } hlFree(); }
function hlOpen0(clips, rec, watch) {
  const F = [], segs = [], snd = []; let t = 0;
  for (const c of clips) {
    const rid = (id) => (!c.m || id === 'me' ? id : `${c.m}:${id}`);   // 留到下一場的片段：電腦代號加上場次，重播才不會拿這場同代號電腦的樣子
    for (const f of c.frames) { const pp = f.p.some((r) => r[10] >= 0) ? f.p.filter((r) => r[10] !== -1 || r[0] === 'npc') : f.p; F.push({ t: t + f.t, b: f.b, it: f.it, p: c.m ? pp.map((r) => [rid(r[0]), ...r.slice(1)]) : pp }); }   /* 12-25 比賽時在場邊、沒上場的人（第 11 欄 -1）不進精華 */
    const d = c.frames[c.frames.length - 1].t;
    for (const e of c.snd || []) snd.push({ ...e, t: t + e.t });
    segs.push({ t0: t, t1: t + d, by: c.by && rid(c.by), hit: c.hit != null ? t + c.hit : null, title: c.title, kind: c.kind, court: c.court, early: !!c.early, pick: !!c.pick });
    t += d + 1 / 30;
  }
  const A = recAnalyze(F, []);
  for (const T of A.tracks.values()) for (const g of segs) { const q = g.t0 > 0 && T.find((x) => x.t >= g.t0 - 1e-6); if (q) q.cut = true; }   // 段和段中間不是真的飛過去：光帶從新的一段重新開始
  rpLand(rpDives(A, F));
  rpCamKeep(); RP.on = true; RP.A = A; RP.F = F; RP.t = 0; RP.sndT = null; RP.playing = true; RP.speed = 1; RP.view = 'hl'; RP.followJump = true; RP.hlPh = '';
  RP.hl = { segs, snd, rec, watch: !!watch, paused: walk.paused, ph0: VM.phase, at: performance.now(), cancel: false, seg: null };
  RP.g = new THREE.Group(); scene.add(RP.g); RP.actors.clear(); RP.ballsM.clear(); RP.trails.clear(); RP.camP = null; RP.marks = [];
  ballsGroup.visible = false; hands.visible = false; rpCover(true); rpHideLive(); walk.paused = true;
  if (rec) {   // 影片裡沒有網頁上的字：用畫面角落的資訊框寫這球是誰得分
    hlHudMake(); RP.recorder = null;
    if (!gameFast && gameLite) { RP.lite = true; applyGameLite(); }   // 比賽中卡到自動降過畫質的裝置：做影片也用那個畫質（打完回到房間會調回最高，邊播邊錄更卡）
    const hl = RP.hl, done = () => { const after = HL.after; HL.after = null; if (after) after(); else hlButton(true); };
    if (hlCanRec()) {
      const S = rpStream(renderer.domElement, true), chunks = RP.chunks = [];   // 個人精華：配背景音樂
      RP.recorder = new MediaRecorder(S.stream, { mimeType: S.type, videoBitsPerSecond: RP_BPS() });
      RP.recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      RP.recorder.onstop = () => {
        S.done(); const blob = new Blob(chunks, { type: 'video/webm' });
        if (!hl.cancel && clips.length === 1) hlKeep(clips[0], blob);
        if (hl.cancel) { if (!hl.watch) toast('已取消，精華還在，可以再按一次下載'); } else if (!hl.watch) { hlSave(blob); for (const c of clips) c.saved = true; }   // 下載過了：下一場開始時才丟掉（這場還可以再下載一次）
        done();
      };
      RP.recorder.start(200);
    } else hl.done = done;   // 不能錄影片的瀏覽器：只看
  }
  hlTagShow();
  return true;
}
function hlSeg() { const s = RP.hl && RP.hl.segs; return s ? s.find((q) => RP.t <= q.t1) || s[s.length - 1] : null; }
// 每格：播放速度（得分那一下前後放慢）、下一球要發了就收掉、做影片時更新第幾球
function hlPace() {
  const H = RP.hl, now = performance.now();
  if (!H.rec) {   // 下一球要發了：擺好發球位置 HL_SRV_LEAVE 秒後（或已經吹哨）收掉；不再一擺位置就收（以前重播只露出約 1 秒）
    if (VM.phase === 'serve' && H.ph0 !== 'serve' && H.srvAt == null) H.srvAt = now;
    const late = H.srvAt != null && (now - H.srvAt > HL_SRV_LEAVE * 1000 || (VM.whDone && now >= VM.whT));
    if (!VM.on || late || now - H.at > (HL_MAX + 1.2 + HL_TR) * 1000) { HL.why = !VM.on ? 'off' : late ? 'serve' : 'max'; hlLeave(); return; }   // why：檢查用（為什麼收掉）
  }
  if (HL.tr && HL.tr.enter && !HL.tr.go) { RP.speed = 0; return; }   // 進場轉場還蓋著：先停在第一格，掀開時才開始播
  const s = hlSeg();
  if (s && RP.t < s.t0) RP.t = s.t0;   // 兩段中間那一格：直接跳到下一段開頭（不然人會從上一段的位置滑過來）
  if (s && H.seg !== s) { H.seg = s; H.pov = 0; RP.hudT = 0; RP.followJump = true; RP.hlPh = ''; hlTagShow(); }
  // 12-16 第一人稱（12-23 起只有下載的精華）：主鏡頭播到這一球最後（球落地）→ 倒回擊球前 0.7 秒，從得分者眼睛看出去，播到擊球後 0.55 秒再接下一球（或收掉）
  if (s && !s.pick && s.plan && s.hit != null && !s.povDone && hlPovOk(s) && !H.pov && RP.t >= s.t1 - 0.1) { s.povDone = true; H.pov = s.t1; RP.t = Math.max(s.t0, s.hit - 0.7); RP.followJump = true; }
  if (H.pov && s && RP.t >= s.hit + 0.55) { const back = H.pov + 1 / 30; H.pov = 0; RP.followJump = true; if (back >= RP.A.dur) { HL.why = 'end'; hlLeave(); return; } RP.t = back; }
  if (s && s.early) { RP.speed = s.hit != null && RP.t > s.hit - 0.1 && RP.t < s.hit + 0.25 ? 0.5 : 1; return; }   // 前面的操作：慢動作短一點
  RP.speed = s && s.hit != null && RP.t > s.hit - 0.15 && RP.t < s.hit + 0.3 ? 0.4 : 1;
}
// 結束重播：做影片時直接收；平常用轉場換回現場
function hlLeave() { if (!RP.hl || HL.tr) return; if (RP.hl.rec) hlEnd(); else hlWipe(hlEnd, 'LIVE'); }
function hlEnd() {
  if (!RP.hl) return;
  const H = RP.hl;
  closeReplay();
  if (H.done) setTimeout(H.done);
  RP.hl = null; RP.F = null; walk.paused = walkPauseWant();   /* 12-17 以前還原播之前的值（H.paused），中間開關過設定就會卡在暫停 */
  if (HL.hi5) { HL.hi5 = false; if (VM.on && !walk.paused && myWheel().includes('hi5')) emoDo('hi5'); }
  if (HL.tag) HL.tag.hidden = true;
  if (!H.rec) hlFree(HL_TR_OUT + HL_GAP);   // 收尾轉場剩下的時間跑完、回到現場再等 HL_GAP 秒（12-match-2v2.js）
}
// 自己當主機（練習、自己開的房）：得分時先把下一球延到最慢的重播也播得完（HL_HOLD），重播一收掉（或沒播成）就擺發球位置、2.5 秒後吹哨
//   ＝播完約 2～3 秒就發球，電腦快慢都一樣；至少跟沒重播的球一樣等 3.2 秒。伺服器裁判沒有重播，照 HL_GAP
const HL_HOLD = 3.2;   // 長等待只給第一球；精華不再延長後續發球。
function hlHold() { if (VM.on && VM.host && VM.next) { HL.pt = VM.t; VM.next.at = Math.max(VM.next.at, VM.t + HL_HOLD); } }
function hlFree(wait = 0) { if (VM.hlWait && hlHumans() > 1) { HL.pt = null; return; }   /* 12-16：多人要全部按跳過才提早（vmHlSkip） */ if (VM.on && VM.host && VM.next && HL.pt != null && VM.phase !== 'serve') VM.next.at = Math.min(VM.next.at, Math.max(VM.t + wait, HL.pt + 3.2)); HL.pt = null; }
function hlSkip(cancelRec) { if (!RP.hl) return false; if (RP.hl.rec) { if (cancelRec) { RP.hl.cancel = true; hlEnd(); } return true; } if (HL.tr || performance.now() - RP.hl.at < 300) return true; hlSkipMine(); hlLeave(); return true; }   /* 12-26 彩帶還蓋著（還沒開始播）按到的不算：以前收不掉、卻已經告訴伺服器「我跳過了」→ 提早擺發球位置，精華播到一半被切掉 */
// 12-16 使用者：精華播久一點，所有真人都按跳過才直接發下一球；右下角 (已跳過/真人) 。主機（伺服器或開房的人）在 12-match-2v2.js vmHlSkip 算
function hlHumans() { return VM.on ? VM.team.flat().filter((id) => id && !VM.ai.has(id)).length : 0; }
function hlSkipMine() {
  if (!VM.on) return; const me = vmMe(); HL.sk = HL.sk || new Set(); if (HL.sk.has(me)) return;
  HL.sk.add(me); if (NET.on) NET.tx.publish('hl-skip', {}); if (VM.host) vmHlSkip(me); hlSkipDraw();
}
function hlSkipSeen(from) { if (!VM.on) return; (HL.sk = HL.sk || new Set()).add(from); hlSkipDraw(); }
function hlSkipDraw() {
  let el = HL.skEl; const n = HL.sk ? HL.sk.size : 0, m = hlHumans();
  const show = m > 1 && (!!(RP.hl && !RP.hl.rec) || n > 0) && VM.phase !== 'rally' && VM.phase !== 'serve';
  if (!show) { if (el) el.hidden = true; return; }
  if (!el) { hlCss(); el = HL.skEl = document.createElement('div'); el.className = 'hl-skip'; document.body.appendChild(el); }
  el.textContent = `(${n}/${m})`; el.hidden = false;
}
// 轉場橫幕在 09-y-hl-wipe.js
function hlCss() {
  if (HL.css) return; HL.css = true;
  const st = document.createElement('style');
  st.textContent = `.hl-wipe{position:fixed;z-index:70;pointer-events:none;overflow:hidden}
.hl-tag{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:12px;padding:4px 0 4px 22px;color:#fff;font:900 22px/1.3 'Noto Sans TC','Segoe UI',sans-serif;white-space:nowrap;pointer-events:none;text-shadow:0 1px 3px rgba(8,12,22,.9),0 2px 12px rgba(8,12,22,.7)}
.hl-tag::before{content:'';position:absolute;left:6px;top:4px;bottom:4px;width:6px;background:#FFB81C;transform:skewX(-12deg)}
.hl-tag:not(.rec){display:none!important}
.hl-tag b{color:#FFB81C;font:400 18px/1 Anton,'Arial Black',sans-serif;letter-spacing:.14em}
.hl-tag small{font-weight:500;font-size:13px;opacity:.7;margin-left:6px}
body.touch-ui .hl-tag{left:max(10px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));bottom:auto;transform:none;gap:8px;padding:3px 0 3px 16px;font-size:14px}
body.touch-ui .hl-tag b{font-size:12px}body.touch-ui .hl-tag small{display:none}
body.touch-ui .hl-skip{font-size:15px}
.hl-tag .hl-x{display:none;font-style:normal}body.touch-ui .hl-tag.rec{top:auto;bottom:max(8px,env(safe-area-inset-bottom));left:38%;transform:translateX(-50%);pointer-events:auto}body.touch-ui .hl-tag.rec .hl-x{display:grid;place-items:center;width:26px;height:26px;margin-left:4px;border-radius:50%;background:rgba(255,244,223,.18);font-size:14px}
body:is([data-show~="hl-tag"], ._[hidden]) .temo{display:none!important}
.hl-skip{position:fixed;right:max(18px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:61;font:400 22px/1 Anton,'Noto Sans TC',sans-serif;letter-spacing:.06em;color:#FFF4DF;text-shadow:0 2px 6px rgba(0,0,0,.6);pointer-events:none}`;
  document.head.appendChild(st);
}
// 下載影片左上角的字（12-25 使用者「那個REPLAY蠻醜的」→ 三種裡選甲：不要底框，黃斜線＋白色大字）
//   整張畫面都算完才疊上去（02-render-setup.js vbDraw）：白就是白、黃就是黃，也不會跟著鏡頭遠近變大變小
const HL_HUD = { w: 1200, h: 320, k: 3 };   // k：畫面高 900 時的 1 點＝圖上 3 點
function hlHudMake() {
  const cv = document.createElement('canvas'); cv.width = HL_HUD.w; cv.height = HL_HUD.h; RP.hudCv = cv; RP.hudW = '';
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  RP.hud = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
  RP.hudS = new THREE.Scene(); RP.hudS.add(RP.hud); RP.hudC = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
}
function hlHud() {
  const as = renderer.domElement.width / renderer.domElement.height, C = RP.hudC, u = 1 / (900 * HL_HUD.k), w = HL_HUD.w * u, h = HL_HUD.h * u;
  if (C.right !== as) { C.right = as; C.updateProjectionMatrix(); }
  RP.hud.scale.set(w, h, 1); RP.hud.position.set(w / 2 + 6 / 900, 1 - h / 2 - 6 / 900, 0);
  const t = uiT(hlSeg()?.title || '').replace(/^(你\s*|You:?\s*|あなた[のがは]?\s*)/, ''), key = t + (document.fonts && document.fonts.check("20px Anton") ? 1 : 0);   // 自己的精華，不用寫「你」
  if (RP.hudW === key) return; RP.hudW = key;
  const c = RP.hudCv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, HL_HUD.w, HL_HUD.h); c.setTransform(HL_HUD.k, 0, 0, HL_HUD.k, 0, 0);
  c.shadowColor = 'rgba(8,12,22,.75)'; c.shadowBlur = 18; c.shadowOffsetY = 4;
  c.fillStyle = '#FFB81C'; c.beginPath(); c.moveTo(30, 20); c.lineTo(38, 20); c.lineTo(24, 88); c.lineTo(16, 88); c.fill();
  c.textBaseline = 'alphabetic'; c.font = "19px Anton, 'Arial Black', sans-serif"; if ('letterSpacing' in c) c.letterSpacing = '3px'; c.fillText('REPLAY', 46, 38);
  if ('letterSpacing' in c) c.letterSpacing = '0px'; c.fillStyle = '#FFFFFF'; c.font = "900 40px 'Noto Sans TC', sans-serif"; c.fillText(t, 43, 80, 340);
  RP.hud.material.map.needsUpdate = true;
}
function hlTagShow() {
  hlCss();
  if (!HL.tag) { HL.tag = document.createElement('div'); HL.tag.className = 'hl-tag'; document.body.appendChild(HL.tag); }
  const H = RP.hl, s = hlSeg(); if (!H || !s) return;
  /* 12-16 使用者手機截圖：做精華時大框擋在畫面中間、寫 Esc（手機沒有）→ 手機改成下方小條，點 ✕ 取消 */
  if (!HL.tag.dataset.tap) { HL.tag.dataset.tap = '1'; HL.tag.addEventListener('pointerdown', (e) => { if (!RP.hl || !RP.hl.rec || !e.target.closest('.hl-x')) return; e.preventDefault(); e.stopPropagation(); hlSkip(true); }); }
  HL.tag.classList.toggle('rec', !!H.rec);
  /* 12-23 使用者「我覺得不用這個bar整個拿掉」：比賽中播精華不放橫條（樣式表把沒有 rec 的藏起來）；只有做下載影片時留著，看第幾球、按 ✕ 取消 */
  HL.tag.innerHTML = H.rec ? `<b>REPLAY</b> 第 ${H.segs.indexOf(s) + 1}／${H.segs.length} 球<small>${H.watch ? 'Esc 返回' : 'Esc 取消'}</small><i class="hl-x">✕</i>` : '';
  HL.tag.hidden = false;
}
// ---- 鏡頭（第三人稱、照球場方向擺）：擊球前在得分者身後斜上方；擊球前後（慢動作）切到網子側邊、跟他同高近看；擊球後拉回後方跟球到落地
// ---- 精華導播（12-16 使用者：照 VNL 精華、想像場邊有幾百台攝影機挑最好的角度，再加我們的第一人稱）
//   主鏡頭：得分者周圍 4 種距離（4～8.5 m；3 m 太近會被隊友身體擋住）× 24 個方向 × 4 種高度＝384 個機位，每個打分數挑最好的一個：
//     看得到得分者正面／側面（背面扣分）、沒被別人擋住、不隔著網子拍、擊球點和人同時在畫面裡、轉過去拍得到落地點、扣球攔網發球偏低角度仰拍、距離 5 m 左右最好、不在館外；
//     機位固定，鏡頭先看人、擊球後跟球到落地。第一人稱：hlPace 倒帶，從得分者眼睛看出去（hlPovCam）。找不到得分者時用舊的鏡頭（hlCamera0）
function hlPlan(s) {
  const [f0] = rpFrameAt(s.hit), row = f0.p.find((r) => r[0] === s.by); if (!row) return null;
  const hy = row[3] || 0, yaw = row[4], H = new THREE.Vector3(row[1], 0, row[2]), fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const chest = H.clone().setY(1.3 + hy);
  let hand = null, hd = 2.5; for (const r of f0.b) { const v = new THREE.Vector3(r[1], r[2], r[3]), d = v.distanceTo(chest); if (d < hd) { hd = d; hand = v; } }
  if (!hand) hand = H.clone().setY(2.5 + hy);
  const bo = RP.A.bounces.find((b) => b.t > s.hit && b.t <= s.t1 + 0.05), L = bo ? new THREE.Vector3(bo.x, 0.2, bo.z) : null;
  const others = f0.p.filter((r) => r[0] !== s.by).map((r) => new THREE.Vector3(r[1], 0, r[2]));
  const C = s.court || VM.c || state.items.find((i) => CAT[i.type].court === 'vb') || { x: 0, z: 0, rot: 0 };
  const P = outlinePoly(), x0 = Math.min(...P.map((q) => q[0])) + 0.8, x1 = Math.max(...P.map((q) => q[0])) - 0.8, z0 = Math.min(...P.map((q) => q[1])) + 0.8, z1 = Math.max(...P.map((q) => q[1])) - 0.8, topY = Math.max(2, state.building.H - 0.8);
  const low = ['spike', 'hit', 'tip', 'block', 'serve'].includes(s.kind), look = chest.clone().lerp(hand, 0.5);
  const netCut = (v, tg) => { const [a] = toLocalOf(C, v.x, v.z), [b] = toLocalOf(C, tg.x, tg.z); if (Math.sign(a) === Math.sign(b)) return 0; const k = a / (a - b), y = v.y + (tg.y - v.y) * k; return y < 2.45 ? 1 : 0; };
  let best = null, bs = -1e9;
  for (const r of [4, 5, 6.5, 8.5]) for (let a = 0; a < 24; a++) for (const y of [0.35, 1.2, 2.4, 4]) {
    const ang = (a * Math.PI) / 12, v = new THREE.Vector3(H.x + Math.sin(ang) * r, Math.min(y, topY), H.z + Math.cos(ang) * r);
    if (v.x < x0 || v.x > x1 || v.z < z0 || v.z > z1) continue;   // 館外（牆裡）不放攝影機
    const d = chest.clone().sub(v).setY(0).normalize();
    if (others.some((o) => Math.hypot(o.x - v.x, o.z - v.z) < 1.6)) continue;   // 攝影機旁邊站著人（整個身體擋在鏡頭前）
    let sc = -d.dot(fwd) * 3;   // 拍得到正面＋3、背面－3
    const [lx, lz] = toLocalOf(C, v.x, v.z); if (Math.abs(lx) < 1.2 && Math.abs(lz) < 6.5) sc -= 3; if (Math.abs(lx) < 2.5 && Math.abs(lz) > 4.8 && Math.abs(lz) < 7.5) sc -= 8;   // 網子正下方、網柱旁邊（實測常被藍色網柱擋住）
    for (const tg of L ? [chest, hand, L] : [chest, hand]) { const [tx, tz] = toLocalOf(C, tg.x, tg.z); if (Math.sign(tx) !== Math.sign(lx)) { const k = lx / (lx - tx), zz = lz + (tz - lz) * k; if (Math.abs(zz) > 4.9 && Math.abs(zz) < 7) sc -= 6; } }   // 視線經過網柱
    for (const tg of [chest, hand]) {
      for (const o of others) {   // 別人當成半徑 0.45 m、高 2 m 的柱子
        const dd = tg.clone().sub(v), h2 = dd.x * dd.x + dd.z * dd.z || 1, k = ((o.x - v.x) * dd.x + (o.z - v.z) * dd.z) / h2;
        if (k > 0.05 && k < 0.95 && Math.hypot(v.x + dd.x * k - o.x, v.z + dd.z * k - o.z) < 0.45 && v.y + dd.y * k < 2) sc -= 6;
      }
      sc -= netCut(v, tg) * 4;   // 隔著網子拍（網子擋住人）
    }
    const dir = look.clone().sub(v).normalize(), angTo = (q) => dir.angleTo(q.clone().sub(v).normalize());
    if (angTo(hand) > 0.4 || angTo(chest) > 0.4) sc -= 4;   // 人和擊球點要在同一個畫面裡
    if (L) sc -= Math.max(0, angTo(L) - 0.7) * 6;   // 落地點跟人大致在同一個方向（擊球後不用把鏡頭甩到天花板或背後）
    if (low) sc += y < 1.3 ? 2 : y < 2.5 ? 0.6 : -1;   // 仰拍
    sc -= Math.abs(r - 5) * 0.4;
    sc += Math.sin(a * 7.13 + y * 3.1 + r) * 0.15;   // 分數差不多的機位：每個方向固定一點小差別，不會老是同一台
    if (sc > bs) { bs = sc; best = v; }
  }
  return best ? { cam: best, fwd, dist: best.distanceTo(chest), L, sc: bs } : null;
}
// 12-23 使用者「從第一人稱或第三人稱選一個比較好的視角（每球可能不一樣）」：整段用同一個
//   第一人稱：照 hlPovCam 的看法，算擊球前 0.6 秒～後 0.35 秒看得到球的比例（最多 6 分），中間被別人擋住扣分；
//     攔網從眼睛看出去最過癮（加分），扣球拉弓時自己的手臂和肩膀就在臉前面、擋掉畫面中間一大塊（12-24 實拍；眼睛往前移 10～18 cm 反而跑進手臂裡）→ 扣很多分，場邊真的拍不好才用，撲救（眼睛貼著地板、一片天花板）、發球（球一直往遠處飛）扣分
//   第三人稱：最好的那個機位幾分（hlPlan，拍得到正面、沒被擋、不隔網）。兩邊比高低
//   12-26 每種動作都實拍看過：只有攔網、接球用第一人稱。發球、扣球、吊球（揮手時視角甩一大圈、球不在畫面裡）、撲救（貼著地板看不到球）、舉球（自己的手擋住球）一律第三人稱；沒寫在下面的就是第三人稱
const HL_POV = { block: 1.5, touch: -3, dig: 0 };   // touch＝攔到但球往身後飛、繼續打：轉頭看球時整個畫面都是自己的手臂
function hlPovOk(s) { return s.kind in HL_POV && ![-0.25, -0.1, 0, 0.1, 0.25].some((d) => { const [f] = rpFrameAt(s.hit + d), r = f && f.p.find((q) => q[0] === s.by); return r && r[5] >= 10 && r[5] <= 12; }); }   // 撲著接起來的也算撲救
function hlPovSc(s) {
  if (!hlPovOk(s)) return -99;
  let n = 0, ok = 0, cover = 0;
  for (let t = Math.max(s.t0, s.hit - 0.6); t <= Math.min(s.t1, s.hit + 0.35); t += 0.08) {
    const [f] = rpFrameAt(t), row = f.p.find((r) => r[0] === s.by); if (!row) continue;
    n++;
    const eye = new THREE.Vector3(row[1], 1.62 + (row[3] || 0), row[2]), face = new THREE.Vector3(-Math.sin(row[4]), 0, -Math.cos(row[4])); eye.addScaledVector(face, 0.1);
    let m = null, md = Infinity; for (const r of f.b) { const v = new THREE.Vector3(r[1], r[2], r[3]), d = v.distanceTo(eye); if (d < md) { md = d; m = v; } }
    if (!m) continue;
    const look = hlPovLook(eye, m, eye.clone().addScaledVector(face, 7).setY(0.6)).sub(eye), to = m.clone().sub(eye);
    if (look.angleTo(to) < 0.6 && to.dot(face) > to.length() * 0.1) ok++;   // 視野上下各 39 度，留一點邊；球跑到身後不算
    const h2 = to.x * to.x + to.z * to.z || 1;
    if (f.p.some((o) => { if (o[0] === s.by) return false; const k = ((o[1] - eye.x) * to.x + (o[2] - eye.z) * to.z) / h2; return k > 0.05 && k < 0.95 && Math.hypot(eye.x + to.x * k - o[1], eye.z + to.z * k - o[2]) < 0.35 && eye.y + to.y * k < 1.9 + (o[3] || 0); })) cover++;
  }
  return n ? (ok / n) * 6 - (cover / n) * 5 + (HL_POV[s.kind === 'block' && s.early ? 'touch' : s.kind] || 0) : -99;
}
function hlPickView(s, av) { s.povSc = av.real && av.real.B ? hlPovSc(s) : -99; return s.povSc > s.plan.sc ? 'pov' : 'cam'; }   // 沒有骨頭的舊公仔：第一人稱會整個人不見，一律第三人稱
function hlNearBall(p) { let m = null, md = Infinity; for (const q of RP.ballsM.values()) if (q.visible) { const d = p ? q.position.distanceTo(p) : 0; if (d < md) { md = d; m = q; } } return m; }
// 第一人稱看哪裡：球的方向和前方場地的方向各一半。12-23 以前直接拿兩個點的中間，球在手邊（近）時幾乎只看前方場地，頭上的球不在畫面裡 → 改用方向算
function hlPovLook(eye, ball, ahead) { const a = ball.clone().sub(eye).normalize(), b = ahead.clone().sub(eye).normalize(); const d = a.multiplyScalar(0.55).addScaledVector(b, 0.45).normalize(), h = Math.hypot(d.x, d.z) || 1e-3; d.y = Math.min(d.y, h * 0.45); return eye.clone().addScaledVector(d.normalize(), 6); }   // 最多抬頭 24 度：不然球在正上方時整個畫面都是天花板
/* 12-26 使用者「第一人稱發球的時候就看到破圖了」（精華；手機、觀眾席）。本機把同一段真的打、再播一次：比賽中乾淨，精華裡整片是自己的脖子切口、領口、背 →
     以前這裡只把頭縮掉，而且用的是上一格的脖子位置（人物的手腳在這之後才擺），揮臂、起跳時身體就跑到鏡頭前面。
   → 這裡只選人；等這一格的手腳擺好（07-net.js realSync），hlPovAfter 再把鏡頭放到眼睛，照比賽中的第一人稱處理：貼著鏡頭的袖子不畫、切口補色、手臂太近往外轉開（11-z-fp-body.js） */
function hlPovCam(s, av) {
  if (!(av.real && av.real.B && av.real.B.head)) av.g.visible = false;   // 舊公仔沒有骨頭：照舊整個藏
  else { RP.povAv = av; fpcSwap(av, true); }
  const yaw = av.g.rotation.y, eye = av.g.position.clone().setY(1.62 + av.body.position.y);
  camera.position.copy(eye); camera.lookAt(eye.x + Math.sin(yaw), eye.y, eye.z + Math.cos(yaw)); camera.fov = HL_PV.fov; if (camera.near !== 0.05) { camera.near = 0.05; camera.updateProjectionMatrix(); }   // 跟比賽中第一人稱一樣近（手在眼前不會被切掉）
  if (RP.followJump || RP.povWas !== av) { HL_PV.fresh = true; RP.followJump = false; } RP.povWas = av; RP.hlLook = null;
}
const HL_PV = { fov: 88, fresh: true, o: new THREE.Vector3(), h: new THREE.Vector3(), e: new THREE.Vector3(), v: new THREE.Vector3(), yaw: 0, pit: 0, bk: 0, net: 0.3 };   // net：鏡頭離網子至少幾公尺（攔網探過去時鏡頭不會穿過網子上緣）
function hlPovAfter(av) {   // 每個人每格都會來：不是第一人稱那個人就只確認材質換回來了
  if (av !== RP.povAv) { if (av.real && av.real.fpcOn) fpcSwap(av, false); return; }
  const s = hlSeg(), B = av.real && av.real.B; if (!s || !B || !B.head) return;
  const P = HL_PV, dt = RP.dt || 1 / 60, by = av.g.rotation.y, fx = Math.sin(by), fz = Math.cos(by), G = av.g.position, gy = av.body.position.y;
  // 眼睛：跟比賽中同一個位置（頭的關節往頭頂 7.5 cm、往臉 8.5 cm）
  const E = P.e.setFromMatrixPosition(B.head.matrixWorld); E.addScaledVector(P.v.setFromMatrixColumn(B.head.matrixWorld, 1).normalize(), 0.075).addScaledVector(P.v.setFromMatrixColumn(B.head.matrixWorld, 2).normalize(), 0.085);
  // 看哪裡：球和前方場地各一半（hlPovLook）。左右最多離身體正面 50 度、往下最多 40 度：球到背後、腳邊時不會轉過去看自己的身體；左右、上下各自慢慢轉（以前拉的是空中一個點，會從自己身上掃過去）
  const m = hlNearBall(E), D = P.v.set(E.x + fx * 7, 0.6, E.z + fz * 7), L = m ? hlPovLook(E, m.position, D) : D.clone(); L.sub(E);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hz = Math.hypot(L.x, L.z), ang = clamp(hz > 0.3 ? wrap(Math.atan2(L.x, L.z) - by) : 0, -0.87, 0.87), k = P.fresh ? 1 : rpK(0.16); let wy = by + ang, wp = clamp(Math.atan2(L.y, hz), -0.7, 0.45);
  // 12-26 攔網：球擦到手、從臉旁邊往側邊或身後飛時，方向一下子變成側面，鏡頭會追著甩過去，看到自己的短褲 → 球在身體前面不到 0.75 公尺就慢慢改看前方，0.25 公尺以內（含身後）完全不追；球比眼睛高時還是抬頭看
  if (m && s.kind === 'block') { const bx = m.position.x - E.x, bz = m.position.z - E.z, w = clamp((bx * fx + bz * fz - 0.25) / 0.5, 0, 1), up = Math.max(w, clamp((m.position.y - E.y) / 0.3, 0, 1)), pa = Math.atan2(0.6 - E.y, 7); wy = by + ang * w; wp = pa + (wp - pa) * up; }
  P.yaw += wrap(wy - P.yaw) * k; P.pit += (wp - P.pit) * k;
  // 鏡頭：跟著眼睛（小起伏磨平），但一定在眼睛前面或一樣前，往下看時更前面；上下左右最多差幾公分 → 鏡頭不會落在脖子、胸口裡
  const dn = clamp((-P.pit - 0.15) / 0.85, 0, 1), F = 0.17 * dn, o = P.o, h = P.h.lerp(P.v.set(E.x - G.x, E.y - gy, E.z - G.z), P.fresh ? 1 : rpK(0.3)), tx = h.x, ty = E.y - gy, tz = h.z, q = P.fresh ? 1 : rpK(0.21);   // 12-26 頭的前後左右先磨平（上下照舊，攔網不變）：接球時頭會一格彈 11 公分又彈回來，鏡頭不能跟著跳
  o.x += (tx - o.x) * q; o.y += (ty - o.y) * q; o.z += (tz - o.z) * q;
  { const ah = (tx - o.x) * fx + (tz - o.z) * fz, sd = (tx - o.x) * fz - (tz - o.z) * fx, cs = clamp(sd, -0.12, 0.12); if (ah > -F) { o.x += (ah + F) * fx; o.z += (ah + F) * fz; } if (cs !== sd) { o.x += (sd - cs) * fz; o.z -= (sd - cs) * fx; } if (ty - o.y > 0.05) o.y = ty - 0.05; }
  const blk = av.poseC === 9 && gy > 0.05, nb = blk || !m ? 0 : 0.2 * clamp((0.9 - m.position.distanceTo(E)) / 0.5, 0, 1); P.bk += ((blk ? FPB_BLK_BACK * (1 - dn) : nb) - P.bk) * (P.fresh ? 1 : rpK(nb > P.bk ? 0.35 : 0.16)); P.fresh = false;   // 攔網：退一點，兩隻手才進得了畫面（比賽中也是）；接球：球到臉前面時往後讓，不然鏡頭會鑽進球裡
  const C = P.v.set(G.x + o.x - fx * P.bk, gy + o.y, G.z + o.z - fz * P.bk), ct = s.court || VM.c;
  if (ct && C.y < 2.8) { const [bx] = toLocalOf(ct, G.x, G.z), [lx, lz] = toLocalOf(ct, C.x, C.z), sg = Math.sign(bx) || 1; if (lx * sg < P.net && Math.abs(lz) < 5) { const [wx, wz] = toWorldOf(ct, sg * P.net, lz); C.x = wx; C.z = wz; } }
  camera.position.copy(C); camera.rotation.set(P.pit, P.yaw + Math.PI, 0, 'YXZ'); camera.updateMatrixWorld(true);
  (B.neck_01 || B.head).scale.setScalar(0.001); av.g.updateMatrixWorld(true);
  fpbArmClear(B, camera.position, by - Math.PI, dn);
  FPC.c.value.copy(camera.position); FPC.r.value = 0; FPC.ra.value = 0; FPC.n.value = FPC.N; FPC.nc.value = FPC.NC; FPC.no.value = FPC.NO;
}
function hlSegPlan(s) { if (s.plan === undefined) { try { s.plan = s.by && s.hit != null ? hlPlan(s) : null; } catch (e) { console.error('[得分精華] 挑機位出錯', e); s.plan = null; } } return s.plan; }
function hlCamera() {
  const s = hlSeg(); if (!s) return;
  if (!RP.hl.prep) {   // 第一格（轉場的彩帶蓋著）就把每一段的視角挑好，第一人稱那個人的材質先換上、當場交給背景編譯（下一格 hlPovAfter 就換回來，等 hlWipe 編譯已經太晚）。第一次準備和第一次畫共要 0.2～0.35 秒，都落在彩帶蓋著時；播到一半切第一人稱最久一格 20 毫秒（12-26 觀眾席量的）
    RP.hl.prep = true;
    for (const q of RP.hl.segs) { const a = q.by && RP.actors.get(q.by); if (!q.pick || q.view || !a || !a.real || !a.real.B || !hlSegPlan(q)) continue; q.view = hlPickView(q, a); if (q.view === 'pov') { fpcSwap(a, true); realPrep(a.real.root.parent).catch(() => {}); } }
  }
  hlSegPlan(s);
  const av = s.by ? RP.actors.get(s.by) : null;
  if (!s.plan || !av) { hlCamera0(); return; }
  if (RP.hl.pov) { hlPovCam(s, av); return; }
  if (s.pick && !s.view) s.view = hlPickView(s, av);
  if (hlLandCam(s)) return;
  if (s.view === 'pov') { hlPovCam(s, av); return; }
  const by = av.body.position.y, chest = av.g.position.clone().setY(1.35 + by), m = hlNearBall(chest);
  let tgt;
  if (RP.t < s.hit + 0.04) { tgt = chest; if (m && m.position.distanceTo(chest) < 4) tgt = chest.clone().lerp(m.position, 0.35); }
  else { const Lp = s.plan.L; tgt = m ? (Lp ? m.position.clone().lerp(Lp, 0.5) : m.position.clone()) : Lp || chest; }   // 擊球後看球和落地點中間（直接追球太晃、常常甩到天花板）
  if (RP.followJump || !RP.hlLook) { RP.hlLook = tgt.clone(); RP.followJump = false; }
  else RP.hlLook.lerp(tgt, rpK(RP.t < s.hit ? 0.15 : 0.2));
  camera.position.copy(s.plan.cam); camera.lookAt(RP.hlLook); camera.fov = clamp(70 - s.plan.dist * 4.5, 36, 60);
  RP.hlLast = s.plan.cam;
}
/* 12-22 使用者「精華回放球還是沒放到落地」（積分賽、自訂房間、練習都是）：其實有播到落地，但鏡頭一直在擊球的人旁邊／身後，
   球落在網子另一邊 10 幾公尺外，畫面上只剩一個小黃點 → 落地前 0.55 秒，現在的鏡頭離落地點超過 7 m 就切到落地點旁邊的邊線低機位（像電視轉播），看球砸到地板 */
// 重播裡 t0～t1 之間第一次落地（球飛過 0.5 m 後掉到地上）：{ t, x, z, id }；同 hlLandT 的判斷——RP.A.bounces 要錄到貼地那一格（< 0.16 m），常常剛好沒錄到
function hlLandBo(t0, t1) {
  const F = RP.F || REC.frames, up = new Set(), prev = new Map();
  for (const f of F) {
    if (f.t < t0) continue; if (f.t > t1) break;
    for (const r of f.b) {
      if (r[4]) continue;
      const id = r[0], p = prev.get(id); prev.set(id, { y: r[2], t: f.t, x: r[1], z: r[3] });
      if (r[2] > 0.5) { up.add(id); continue; }
      if (!up.has(id)) continue;
      if (r[2] <= 0.165) return { t: f.t, x: r[1], z: r[3], id };
      if (p && p.y < 0.45 && r[2] > p.y + 0.01) return { t: p.t, x: p.x, z: p.z, id };
    }
  }
  return null;
}
function hlLandCam(s) {
  if (s.landCam === false) return false;
  if (s.landBo === undefined) s.landBo = hlLandBo(s.hit != null ? s.hit : s.t0, s.t1 + 0.05);
  const bo = s.landBo; if (!bo || RP.t < Math.max(bo.t - 0.55, s.hit != null ? s.hit + 0.15 : 0)) return false;   /* 12-23 重扣 0.4 秒就落地：以前擊球前就切走，看不到打的那一下 */
  const L = new THREE.Vector3(bo.x, 0.15, bo.z);
  if (!s.landCam) {
    if (camera.position.distanceTo(L) < 7) { s.landCam = false; return false; }   // 本來就拍得清楚：不切
    const C = s.court || VM.c || state.items.find((i) => CAT[i.type].court === 'vb') || { x: 0, z: 0, rot: 0 };
    const [lx, lz] = toLocalOf(C, bo.x, bo.z), sx = Math.sign(lx) || 1, sz = Math.sign(lz) || 1;
    const P = outlinePoly(), xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
    const at = (t) => { const [f] = rpFrameAt(t), r = f && f.b.find((q) => q[0] === bo.id); return r ? [r[1], r[3]] : null; };
    const b1 = at(bo.t + 0.4) || [bo.x, bo.z], ex = bo.x + (b1[0] - bo.x) * 3, ez = bo.z + (b1[1] - bo.z) * 3;   // 彈起來之後約 1.2 秒會往哪裡跑
    const away = (x, z) => { const dx = ex - bo.x, dz = ez - bo.z, h = dx * dx + dz * dz || 1, k = THREE.MathUtils.clamp(((x - bo.x) * dx + (z - bo.z) * dz) / h, 0, 1); return Math.hypot(x - bo.x - dx * k, z - bo.z - dz * k); };
    let best = null, bd = -1;
    for (const side of [sz, -sz]) {   // 兩邊邊線各一台（落地點往網子 1.6 m、往邊線外 4.6 m）：挑離球彈跳路線遠的（以前球彈起來直接撞進鏡頭）
      const [x0, z0] = toWorldOf(C, lx - sx * 1.6, lz + side * 4.6), v = new THREE.Vector3(THREE.MathUtils.clamp(x0, Math.min(...xs) + 0.8, Math.max(...xs) - 0.8), 1.5, THREE.MathUtils.clamp(z0, Math.min(...zs) + 0.8, Math.max(...zs) - 0.8));
      const d = away(v.x, v.z) - (side === sz ? 0 : 0.8);   // 差不多時用比較近的那邊
      if (d > bd) { bd = d; best = v; }
    }
    s.landCam = best;
    s.landLook = null;
  }
  const m = hlNearBall(L), tgt = m ? m.position.clone().lerp(L, 0.45) : L;
  if (!s.landLook) s.landLook = tgt.clone(); else s.landLook.lerp(tgt, rpK(0.25));
  camera.position.copy(s.landCam); camera.lookAt(s.landLook); camera.fov = 50;
  return true;
}
function hlCamera0() {
  { const s0 = hlSeg(); if (s0 && !RP.hl.pov && hlLandCam(s0)) return; }
  const s = hlSeg(), av = s && s.by ? RP.actors.get(s.by) : null;
  const P0 = av && av.g.visible ? av.g.position : null;
  const C = (s && s.court) || VM.c || state.items.find((i) => CAT[i.type].court === 'vb') || { x: 0, z: 0, rot: 0 };
  let m = null, md = Infinity;
  for (const q of RP.ballsM.values()) if (q.visible) { const dd = P0 ? q.position.distanceTo(P0) : 0; if (dd < md) { md = dd; m = q; } }
  if (!P0 && !m) return;
  const L = (v) => toLocalOf(C, v.x, v.z), W = (lx, lz, y) => { const [x, z] = toWorldOf(C, lx, lz); return new THREE.Vector3(x, y, z); };
  const [sx, sz] = L(P0 || m.position), side = Math.sign(sx) || 1;   // side：得分者在網子哪一邊（球場座標 x 的正負）
  const bodyY = av ? av.body.position.y : 0, ph = !s || s.hit == null ? 'ball' : RP.t < s.hit - 0.35 ? 'back' : RP.t < s.hit + 0.55 ? 'side' : 'follow';
  // 每個階段有好幾個機位（球場座標的偏移：[往後, 往旁, 高度]，往後＝離網子更遠）；剪接的那一刻挑「沒被別人擋住、沒被牆擠進來」的那個，整段都用它
  let focus, cands;
  if (ph === 'back' && P0) {   // 身後：左肩、右肩、高一點
    focus = W(sx - side * 2.2, sz, 1.3 + bodyY * 0.7); if (m) focus.lerp(m.position, 0.25);
    cands = [[3.4, -1.3, 2.2], [3.4, 1.3, 2.2], [4.6, 0, 3.6]];
  } else if (ph === 'side' && P0) {   // 擊球：兩側同高、隔著網從正面看
    focus = W(sx - side * 0.4, sz, 1.5 + bodyY); if (m) focus.lerp(m.position, 0.4);
    const hy = THREE.MathUtils.clamp(1.4 + bodyY, 1.5, 3.2);
    // 依得分方式排機位的優先順序（排前面＝比較想用；被擋住才往後換）：
    //   扣球／吊球：先用攻擊手那一側的邊線機位（大砲在左邊就從左邊拍、副攻手在右邊就從右邊拍），再來另一側、隔網正面
    //   攔網：先從對面拍（球被攔回來、朝鏡頭飛），再來網子邊線方向沿著網子拍
    //   發球：先在發球者斜後方，再來兩側
    const out = Math.sign(sz) || 1, net = -Math.abs(sx), across = (d) => -(Math.abs(sx) + d);
    const sideA = [0.8, out * 4.3, hy], sideB = [0.8, -out * 4.3, hy], front = [across(2.6), out * 1.8, hy + 0.6], front2 = [across(2.6), -out * 1.8, hy + 0.6];
    const k = s && s.kind;
    if (k === 'block') cands = [[across(3.6), out * 1.4, 2.6], [across(3.6), -out * 1.4, 2.6], [net, out * 4.6, 2.9], [net, -out * 4.6, 2.9], sideA];
    else if (k === 'serve') cands = [[2.4, out * 2.6, 2.0], [2.4, -out * 2.6, 2.0], sideA, sideB];
    else cands = [sideA, sideB, front, front2];
  } else {   // 擊球後（或不知道誰打的）：後方高處、側面高處跟著球
    focus = m ? m.position.clone() : (P0 || m.position).clone().setY(1.2);
    cands = [[5, 0, 3.3], [2, 5, 3.4], [2, -5, 3.4]];
  }
  const [bx, bz] = L(P0 || m.position);
  const toWorld = (q) => W(bx + side * q[0], bz + q[1] - (ph === 'follow' || ph === 'ball' ? bz * 0.4 : 0), q[2]);
  const P = outlinePoly(), xs = P.map((q) => q[0]), zs = P.map((q) => q[1]), topY = Math.max(2, state.building.H - 0.8);
  const fit = (v) => { const o = v.clone(); v.x = THREE.MathUtils.clamp(v.x, Math.min(...xs) + 0.8, Math.max(...xs) - 0.8); v.z = THREE.MathUtils.clamp(v.z, Math.min(...zs) + 0.8, Math.max(...zs) - 0.8); v.y = Math.min(v.y, topY); return o.distanceTo(v); };
  const cut = RP.followJump || ph !== RP.hlPh;   // 換階段＝剪接：直接換機位
  if (cut) {
    const targets = [P0 ? P0.clone().setY(1.2 + bodyY) : null, m ? m.position.clone() : null].filter(Boolean);
    const others = [...RP.actors.entries()].filter(([id, a]) => a.g.visible && id !== (s && s.by)).map(([, a]) => a.g.position);
    let best = 0, bestS = Infinity;
    cands.forEach((q, i) => {
      const v = toWorld(q), moved = fit(v);
      let block = 0;   // 機位到目標的線段經過別人（當成半徑 0.45 m、高 2 m 的柱子）＝被擋住
      for (const tg of targets) for (const o of others) {
        const d = tg.clone().sub(v), h2 = d.x * d.x + d.z * d.z || 1;
        const k = ((o.x - v.x) * d.x + (o.z - v.z) * d.z) / h2;   // 那個人在線段上的位置（0＝機位、1＝目標）
        if (k < 0.05 || k > 0.95) continue;
        if (Math.hypot(v.x + d.x * k - o.x, v.z + d.z * k - o.z) < 0.45 && v.y + d.y * k < 2) block++;
      }
      const score = block * 10 + moved * 3 + i * 1.5;   // 沒被擋、沒被牆擠時，照上面排的優先順序
      if (score < bestS) { bestS = score; best = i; }
    });
    RP.hlPick = best;
  }
  const want = toWorld(cands[Math.min(RP.hlPick || 0, cands.length - 1)]); fit(want);
  RP.hlPh = ph;
  if (cut || !RP.hlLook) { camera.position.copy(want); RP.hlLook = focus.clone(); RP.followJump = false; }
  else { camera.position.lerp(want, rpK(ph === 'follow' ? 0.06 : 0.1)); RP.hlLook.lerp(focus, rpK(0.18)); }
  camera.lookAt(RP.hlLook); camera.fov = ph === 'side' ? 48 : 58;
}
function hlButton(show) {
  if (!show) { if (HL.btn) HL.btn.hidden = true; return; }
  if (!HL.mine.length) return;
  if (!HL.btn) {
    HL.btn = document.createElement('div'); HL.btn.style.cssText = 'position:fixed;right:18px;bottom:96px;z-index:60;display:flex;gap:6px';
    HL.btn.innerHTML = '<button type="button" data-hl="dl" style="height:44px;padding:0 20px;border:0;border-radius:0;clip-path:var(--po-cut);background:var(--u-sun);color:var(--u-ink);font:900 18px Noto Sans TC,sans-serif;cursor:pointer"></button><button type="button" data-hl="x" title="收起來" style="width:44px;height:44px;padding:0;border:0;border-radius:50%;background:rgba(12,20,42,.9);color:var(--u-cream);font-size:16px;cursor:pointer">✕</button>';
    HL.btn.addEventListener('click', (e) => { const k = e.target.closest('[data-hl]')?.dataset.hl; if (k === 'x') hlButton(false); else if (k === 'dl') hlPickOpen(); });
    document.body.appendChild(HL.btn);
  }
  HL.btn.querySelector('[data-hl="dl"]').textContent = `我的得分精華（${HL.mine.length} 球）`;
  HL.btn.hidden = false;
}
// 結算面板（開房的評分面板、練習的比分框）上的精華按鈕：按了先把面板收起來，挑要看、要下載哪幾球（09-z-hl-pick.js），關掉再把面板叫回來；面板關掉後改用右下角的按鈕
function hlPanelBtn(box, panel) {
  if (!box || !panel || !HL.mine.length || box.querySelector('[data-hldl]')) return;
  const b = document.createElement('button'); b.type = 'button'; b.dataset.hldl = '1';
  b.style.cssText = 'background:var(--u-sun);color:var(--u-ink);border:0;border-radius:0;clip-path:var(--po-cut);font-weight:900;margin-right:auto';
  b.textContent = `我的得分精華（${HL.mine.length} 球）`;
  b.addEventListener('click', () => { if (hlPickOpen(() => { panel.hidden = false; })) panel.hidden = true; });
  box.prepend(b);
  hlButton(false);
}
// ---- 門的清單：buildZones／buildBuilding 重建時清空
const zoneDoors = [], mainDoors = [], zoneRoofs = [];
const doorMat = new THREE.MeshStandardMaterial({ color: '#E9E6DF', roughness: 0.6 });
// 鉸鍊門：a→b 是門洞，n 是往外的法線（門往外開）
function addHingedDoor(g, a, b, n, kind) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
  const pivot = new THREE.Group(), base = Math.atan2(-uz, ux); pivot.position.set(a[0], 0, a[1]); pivot.rotation.y = base; g.add(pivot);
  const leafMat = kind === 'glass' ? glassMat : kind === 'frost' ? frostMat : doorMat;
  const leaf = box(pivot, len - 0.04, 2.02, 0.04, leafMat, len / 2, 0.02, 0); if (kind !== 'solid') { leaf.userData.noInk = true; leaf.renderOrder = 2; }
  if (kind !== 'solid') { box(pivot, len - 0.04, 0.05, 0.05, frameMat, len / 2, 0.02, 0); box(pivot, len - 0.04, 0.05, 0.05, frameMat, len / 2, 1.99, 0); box(pivot, 0.05, 2.02, 0.05, frameMat, len - 0.05, 0.02, 0); }
  for (const zs of [-1, 1]) box(pivot, 0.025, 0.16, 0.03, chrome, len - 0.12, 0.95, zs * 0.04);
  const sgn = uz * n[0] - ux * n[1] > 0 ? 1 : -1;
  const d = { pivot, base, s: sgn, t: 0, open: false, seg: [a[0], a[1], b[0], b[1]] };
  pivot.traverse((o) => { if (o.isMesh) o.userData.door = d; });
  zoneDoors.push(d); return d;
}
// 走到哪一區：先看畫的區域，再看球場
function zoneAt(x, z) {
  const hits = state.zones.map((q, i) => ({ q, i })).filter(({ q }) => inZone(q, x, z)).sort((a, b) => ((a.q.type === 'floor') - (b.q.type === 'floor')) || (a.q.w * a.q.d - b.q.w * b.q.d));
  if (hits.length) return { kind: 'zone', z: hits[0].q, i: hits[0].i };
  const courts = state.items.filter((c) => CAT[c.type].court && c.mode !== 'lines');
  for (const c of courts) if (pip(x, z, footprint(c))) return { kind: 'court', c };
  return null;
}
// 站在哪一面球場上（不管上面有沒有畫區域）：球場的按鈕列（陪練、2 對 2、6 對 6）看這個
function courtHere(x, z) { return state.items.find((c) => CAT[c.type].court && c.mode !== 'lines' && pip(x, z, footprint(c))) || null; }
function itemsIn(test) { return state.items.filter((it) => !CAT[it.type].court && !CAT[it.type].wall && test(it.x, it.z)); }
function updateZoneCard(force) {
  const hit = zoneAt(walk.x, walk.z), here = courtHere(walk.x, walk.z), key = (hit ? (hit.kind === 'zone' ? hit.z.id : hit.c.id) : '') + '|' + (here ? here.id : ''), rk = rkCourtNear(walk.x, walk.z), rkKey = rk ? rk.key : '';
  if (!force && key === walk.zoneKey && rkKey === walk.rkKey) return;
  walk.zoneKey = key; walk.rkKey = rkKey;
  const card = $('zcard');
  if (!hit) { card.classList.add('out'); renderUseBar(here); return; }
  const dl = [];
  if (hit.kind === 'zone') {
    const q = hit.z, Z = ZONES[q.type], inside = itemsIn((x, z) => inZone(q, x, z));
    $('zc-k').textContent = `ZONE ${String(hit.i + 1).padStart(2, '0')} · ${Z.en}`;
    $('zc-n').textContent = ({ open: '開放空間', glass: '玻璃隔間', frost: '霧面玻璃隔間', solid: '組合屋', net: '圍網' })[zoneWalls(q)];
    $('zc-t').textContent = zoneName(q);
    $('zc-d').textContent = q.desc || Z.desc;
    dl.push(['面積', `${fmt1(q.w * q.d)} m²`], ['坪數', `${fmt1(q.w * q.d / PING)} 坪`], ['設備', inside.length ? `${inside.length} 件` : '—']);
  } else {
    const c = hit.c, def = CAT[c.type], fp = footprint(c);
    const over = state.items.filter((i) => (i.type === 'light' || i.type === 'fan') && pip(i.x, i.z, fp));
    $('zc-k').textContent = `COURT · ${def.court.toUpperCase()}`;
    $('zc-n').textContent = c.locked ? '位置已鎖定' : '';
    $('zc-t').textContent = labelOf(c);
    $('zc-d').textContent = COURT_DESC[def.court] || '';
    dl.push(['含緩衝區', `${def.w}×${def.d} m`], def.court === 'vb' ? ['網高', `${NETS[state.net].h} m`] : ['比賽區', `${def.play[0]}×${def.play[1]} m`], ['上方燈具', `${over.length} 組`]);
  }
  $('zc-dl').innerHTML = dl.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');
  card.classList.remove('out');
  renderUseBar(here);
}
// 走進複合球場：上方出現「這面場地要打」的按鈕，按了就換網子（排球網、羽球柱、匹克球網架、收起來）
function renderUseBar(c) {
  const bar = $('wk-use'), def = c && CAT[c.type], use = c && (c.use || def.court), rc = rkCourtNear(walk.x, walk.z);
  const comp = c && c.mode !== 'lines' && c.extra && c.extra.length, racket = !!rc, vbc = c && c.mode !== 'lines' && use === 'vb';
  // 2026-12-05 使用者：跟電腦對打／對碰／陪練這排只在自由練習出現；專項、新手教學（含選單）都不顯示
  const tutBusy = window.VBTutorial && window.VBTutorial.view().phase !== 'closed';
  // 12-09 使用者：陪練只在練習模式出現（自訂房間、天梯都不顯示）
  if (VM.on || netRanked() || !vmIsPractice() || tutBusy || (!comp && !racket && !vbc)) { bar.hidden = true; bar.dataset.id = ''; return; }
  bar.dataset.id = c ? c.id : '';
  // 第一次站上羽球場／匹克球場：提示入口在哪
  if (rc && !walk.rkHint) walk.rkHint = new Set();
  if (rc && !walk.rkHint.has(rc.k)) { walk.rkHint.add(rc.k); toast(`這裡可以打${SPORT[rc.k]}：按上方的「開打${SPORT[rc.k]}」，跟 AI 或朋友對打`, 3500); }
  bar.innerHTML = (comp ? `<span>${esc(labelOf(c))}要打</span>${[def.court, ...c.extra].map((k) => `<button type="button" data-use="${k}" aria-pressed="${use === k}"><i style="background:${k === def.court ? '#fff' : EXTRA_COL[k]}"></i>${SPORT[k]}</button>`).join('')}<button type="button" data-use="none" aria-pressed="${use === 'none'}">收起來</button>` : racket ? `<span>${esc(rkLabel(rc))}</span>` : '')
    + (racket ? `<button type="button" class="rk-go" data-rkopen="1">開打${SPORT[rc.k]}</button>` : '')
    + (vbc ? `<button type="button" data-npc="set" aria-pressed="${VB.npc?.mode === 'set'}" title="他站在網前，你把球拋給他（F）或接到網前（V），他舉給你攻擊">陪練舉球</button><button type="button" data-npc="pepper" aria-pressed="${VB.npc?.mode === 'pepper'}" title="兩個人對碰：你拋給他、他墊給你；你舉給他他就打你、你扣他他就接起來給你">陪練對碰</button>${VB.npc ? '<button type="button" data-npc="off">收工</button>' : ''}<button type="button" class="rk-go" data-vsai>跟電腦打</button>` : '');
  bar.hidden = false;
}
function setCourtUse(c, k) {
  const def = CAT[c.type], now = c.use || def.court; if (now === k) return;
  pushHistory();
  if (k === def.court) delete c.use; else c.use = k;
  rerenderOne(c); commit(); renderUseBar(c);
  const n = k !== 'none' && k !== def.court ? extraLayout(k, def.w, def.d).length : 1;
  toast(k === 'none' ? `${labelOf(c)}的網子都收起來了` : `${labelOf(c)}改成${SPORT[k]}${n > 1 ? `（${n} 面）` : ''}，網子架好了`);
}
addEventListener('keydown', (e) => {
  if (!walk.on || VBSettings.isOpen) return;
  const tgt = e.target; if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT')) return;
  const k = VBSettings.key(e);
  if (e.ctrlKey && /^Key[A-Z]$/.test(e.code) && !/^Key[RWTN]$/.test(e.code)) e.preventDefault();   /* 蹲下（Ctrl）時按字母鍵不要觸發瀏覽器快捷鍵（Ctrl＋D 加書籤會搶走畫面，放開按鍵收不到＝一直走） */
  if (walk.crouch && walk.crouchCtrl && !e.ctrlKey && k !== 'crouch') walk.crouch = false;
  /* 12-26 使用者「精華都還沒播完就被切掉」：以前按任何鍵都算跳過，播精華時照常按著走路、跳就把它收掉了 → 只有 T、Enter、Esc（和滑鼠點一下）才跳過，其他鍵不理 */
  if (RP.hl && !e.repeat) { e.preventDefault(); if (!RP.hl.rec && k !== 't' && e.key !== 'Enter' && e.key !== 'Escape') return; if (k === 't' && !RP.hl.rec && !HL.tr && performance.now() - RP.hl.at >= 300) HL.hi5 = true; hlSkip(e.key === 'Escape'); return; }   /* 12-16：按 T 跳過重播，回到現場直接舉手擊掌（hlEnd） */   // 做影片時只有 Esc 能取消
  if (e.code === 'KeyG' && !e.repeat && !walk.paused && !$('wk-cart').hidden) { e.preventDefault(); togglePracticeCart(); return; }
  if (k === 'crouch') { e.preventDefault(); if (!walk.paused) { walk.crouch = true; walk.crouchCtrl = e.key === 'Control'; } return; }   // 蹲下（按住）：接重扣比較穩
  if ((k === 'ready' || k === 'start') && !e.repeat && !walk.paused) { e.preventDefault(); if (k === 'ready') roomReady(); else roomStart(); return; }
  if (typeof ROOM_UI !== 'undefined' && ROOM_UI?.picking) return;
  if (VM.on && roomSpectator() && ['v','oh','sf','b','f'].includes(k)) { e.preventDefault(); return; }
  if (k === 'escape' && RP.on) { e.preventDefault(); closeReplay(); return; }
  if (k === 'escape' && !$('rk-menu').hidden && !window.__rkOn && VM.phase !== 'over') { e.preventDefault(); $('rk-menu').hidden = true; return; }
  if (k === 'escape') { e.preventDefault(); setMenuClose(false); vbManualSetCancel(); if (walk.paused) { closeModals(); return; } if (document.pointerLockElement) { document.exitPointerLock(); return; } if (performance.now() - pointerLockOffT < 400) return; if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; } return; }   // Esc 不再打開設定（用右上角 ⚙ 設定）   // Esc：先放開滑鼠，再按一次離開全螢幕
  if (walk.paused) return;
  if (window.__rkOn && rkKey(k)) { e.preventDefault(); return; }
  if (k === 'interact' && !e.repeat) { e.preventDefault(); if (!VM.on || walk.sit || (walk.focus && walk.focus.kind !== 'ball')) doInteract(); return; }
  if ((k === 'sf' || k === 'oh') && vbManualSetOn()) { e.preventDefault(); if (!e.repeat && !e.metaKey) vbManualSetPrepare(k === 'oh'); return; }   // Q＝上手（正舉／上手接球）、E＝背舉：按住抬手集氣、放開推出去
  if (k === 'oh' && !e.repeat && !e.metaKey) { e.preventDefault(); if (walk.setAim) vbManualSetCancel(); vbOverheadReceive(); return; }
  if (k === 'v' && !e.repeat && !e.metaKey) { e.preventDefault(); if (walk.setAim) vbManualSetCancel(); vbReceive(); return; }   // 接球：V（按住 Shift＝撲救）
  if (k === ' ') { e.preventDefault(); walk.keys.add(' '); if (!e.repeat) { if (walk.hold && vbAtServeLine()) vbTossStart('space'); else vbJump('attack', true); } return; }
  if (k === 'atk') { e.preventDefault(); if (!e.repeat) atkKeyDown(e.code); return; }   // 玩家自己設的攻擊鍵
  if (k === 'b' && !e.repeat) { e.preventDefault(); if (walk.setAim) vbManualSetCancel(); vbJump('block'); return; }
  if (k === 't') { e.preventDefault(); if (!e.repeat) emoMenuOpen(); return; }   // 互動選單：按住 T 指一格、放開確定；開著再按 T＝換頁
  if (k === 'p' && !e.repeat) { e.preventDefault(); if (roomViewLock()) { toast(`房主規定：這場只能用${roomViewName()}`, 1800); return; } TP.manual = !tpActive(); toast(TP.manual ? '第三人稱：看得到自己和球（P 換回第一人稱）' : '第一人稱（P 換成第三人稱）', 1800); return; }
  if (k === 'f' && !e.repeat) { e.preventDefault(); passToFacing(); return; }

  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { e.preventDefault(); walk.keys.add(k); }
}, true);
addEventListener('blur', () => { walk.crouch = false; vbManualSetCancel(); });
addEventListener('keyup', (e) => { const k = VBSettings.key(e); if (walk.setAim && !walk.setAim.shot && k === (walk.setAim.back ? 'oh' : 'sf')) vbManualSetRelease();   /* 放開 Q／E＝推球 */ if (k === 'crouch' || e.key === 'Control') walk.crouch = false; if (k === 't') emoMenuUp(); if (k === 'v' && typeof vbReceiveEnd === 'function') vbReceiveEnd(); if (k === ' ') vbTossRelease('space'); if (k === ' ' && typeof vbJumpRelease === 'function') vbJumpRelease(); walk.keys.delete(k); });
addEventListener('blur', () => walk.keys.clear());
addEventListener('blur', () => vbReceiveEnd());   // 視窗失焦：當作放開 V
// 按鍵、滑鼠鍵卡住的保險（2026-11-18 使用者：Ctrl＋右鍵卡住後角色自己一直往右走）
//   瀏覽器的快捷鍵視窗、右鍵選單、切到別的視窗、滑鼠鎖定被放開時，「放開按鍵」的訊息可能收不到 → 當作全部放開；還按著的鍵會再送按下
document.addEventListener('visibilitychange', () => { if (document.hidden) { walk.keys.clear(); walk.crouch = false; } });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) { walk.keys.clear(); walk.crouch = false; } });
addEventListener('contextmenu', () => { if (walk.on) { walk.keys.clear(); walk.crouch = false; } }, true);
// 看的方向：電腦上點一下畫面就鎖定滑鼠，之後滑鼠直接移動＝轉頭（像第一人稱遊戲），Esc 放開滑鼠；
// 手機用手指拖。往右移就往右看、往上移就往上看。
const LOOK_SENS = 0.0022;
// 第一人稱的視野（垂直角度）：預設 80 度比較廣、看得到旁邊的隊友和來球；[ 變窄、] 變廣，記在這台電腦
function walkFov() { if (typeof pfCam === 'function' && pfCam()) return pfFov(); if (okCam()) return okFov(); if (CW.on) return CW.fov;   /* 12-18 盃賽觀眾：照座位（07-z-cup-watch.js） */ return (typeof tpActive === 'function' && tpActive() ? (walk.crouch ? 100 : 85) : VBSettings.values.lens !== false && !PHONE_DIRECT ? (walk.crouch ? 118 : 112) : walk.crouch ? 102 : 95) - (PHONE_VIEW ? PHONE_NARROW * (1 - phoneWide) - phoneBallX : 0) + (FPB_FOV && !(typeof tpActive === 'function' && tpActive()) ? FPB_FOV : 0) + fpNetWide(); }   /* 12-17 網前、攔網放寬 10 度（11-z-fp-body.js fpNetWide） */   /* 12-17 第一人稱看自己的身體（11-z-fp-body.js）：稍微廣角一點，手比較看得到 */   /* 12-16 手機：球快跑出畫面就自動放寬（phoneBallX，05-walk.js） */   /* 12-18 使用者「手機第一人稱畫面最外面有一點失真」：手機 12-17 起不做廣角收邊（PHONE_DIRECT），還照收邊用的 112 度畫＝邊緣被拉長 → 手機改用不收邊的 95 度（中間看起來跟以前一樣大） */   // 2026-11-23 使用者：攔網／接球／舉球／攻擊畫面都要更廣角 → 廣角鏡頭開著時畫 112 度、再收邊（中間看起來還是 95 度）   // 2026-11-20 使用者：第一人稱廣角一點（90～100）→ 95；第三人稱照舊 85
const coarse = () => matchMedia('(pointer: coarse)').matches;
const locked = () => document.pointerLockElement === renderer.domElement;
// Ctrl＋W 在瀏覽器是「關分頁」：全螢幕時把整個鍵盤交給遊戲（蹲下＝Ctrl、前進＝W 才不會關掉網頁）
// 所以點畫面開始玩時順便進全螢幕；按住 Esc 才會離開全螢幕
function gameFullscreen() {   // 回傳 Promise：全螢幕切好之後才鎖滑鼠（同時要求的話，切全螢幕會把滑鼠鎖定取消）
  const de = document.documentElement;
  if (coarse() || document.fullscreenElement || !de.requestFullscreen) return Promise.resolve();
  return de.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
document.addEventListener('fullscreenchange', () => { const kb = navigator.keyboard; if (!kb || !kb.lock) return; if (document.fullscreenElement) kb.lock().catch(() => {}); else kb.unlock(); });
// 沒有全螢幕時：在房間或比賽中按到 Ctrl＋W，先問一次要不要離開
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a[href^=index]')) window.__leavingOk = true; }, true);   // 自己按「回大廳」不用再確認
addEventListener('beforeunload', (e) => { if (!LOBBY_MODE && location.search && (typeof NET === 'undefined' || NET.on || VM.on) && !window.__leavingOk) { e.preventDefault(); e.returnValue = ''; } });
function lockMouse() { if (LOBBY_MODE) return;   /* 大廳背景：不全螢幕、不鎖滑鼠（大廳的按鈕要點得到），拖曳轉視角 */ if (!document.fullscreenElement && !coarse() && document.documentElement.requestFullscreen) { gameFullscreen(); return; } lockMouseNow(); }   // 第一下全螢幕，第二下鎖成準心
let pointerLockOffT = 0; document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pointerLockOffT = performance.now(); });
// 鎖滑鼠：先用「原始滑鼠輸入」（unadjustedMovement）——Chrome 在 Windows 鎖滑鼠時偶爾會回報一次超大的假移動量，視角瞬間被甩走甚至轉到背後（2026-11-17 玩家錄影）；不支援就退回一般鎖定
function lockMouseNow() {
  if (coarse() || !renderer.domElement.requestPointerLock) return;
  const plain = () => { try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (er) { /* 不支援就用拖的 */ } };
  try { const r = renderer.domElement.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { if (!locked()) plain(); }); else if (!r) setTimeout(() => { if (!locked()) plain(); }, 0); }
  catch (er) { plain(); }
}
// 滑鼠移動量過濾：這一下比最近幾下大很多（又超過 220 像素）就當成假訊號丟掉；真的甩很快的話，最近幾下本來就大，不會被擋
const MOUSE_HIST = [];
function mouseDelta(e) {
  const mx = e.movementX || 0, my = e.movementY || 0, m = Math.max(Math.abs(mx), Math.abs(my));
  const avg = MOUSE_HIST.length ? MOUSE_HIST.reduce((a, b) => a + b, 0) / MOUSE_HIST.length : 0;
  if (m > 220 && m > avg * 6 + 60) return null;
  MOUSE_HIST.push(m); if (MOUSE_HIST.length > 6) MOUSE_HIST.shift();
  return [mx, my];
}
function unlockMouse() { if (locked()) { walk.programmaticUnlock = true; document.exitPointerLock(); } }
document.addEventListener('mousemove', (e) => {
  if (!walk.on || !locked() || walk.paused || (walk.spike && walk.spike.t > 0.98)) return;
  const md = mouseDelta(e); if (!md) return;   /* 假的超大移動量：丟掉 */
  e = { movementX: md[0], movementY: md[1] };
  if (EMO.menu) { emoMenuMove(e.movementX, e.movementY); return; }   // 互動選單開著：滑鼠移動的是選單游標，不轉頭
  if (setMenuHolds()) { if (SETM.m) setMenuMove(e.movementX, e.movementY); return; }   // 舉球轉盤開著：滑鼠移動的是轉盤游標，視角不轉；往選項方向拖一下就舉
  if (walk.recv && walk.recv.hold) { vbRecvTilt(e.movementX * 0.004 * VBSettings.values.sensitivity);   /* 滑鼠往哪邊＝哪隻手抬高 */ walk.pitch = clamp(walk.pitch - e.movementY * LOOK_SENS * VBSettings.values.sensitivity, -1.2, 1.1); return; }   // 按住 V：滑鼠左右轉手臂平台（頭不轉）
  if (walk.air && walk.air.block) { walk.blkAim = clamp((walk.blkAim || 0) + e.movementX * 0.003 * VBSettings.values.sensitivity, -0.5, 0.5); walk.pitch = clamp(walk.pitch - e.movementY * LOOK_SENS * VBSettings.values.sensitivity, -1.2, 1.1); return; }   // 攔網：左右移動雙手（封直線或斜線），頭不轉
  if (srtRad(-e.movementX * LOOK_SENS * VBSettings.values.sensitivity)) { walk.pitch = clamp(walk.pitch - e.movementY * LOOK_SENS * VBSettings.values.sensitivity, -1.2, 1.1); return; }   // 發球拋出後：左右＝轉線，頭不轉
  walk.lookT = performance.now(); walk.yaw -= e.movementX * LOOK_SENS * VBSettings.values.sensitivity; walk.pitch = clamp(walk.pitch - e.movementY * LOOK_SENS * VBSettings.values.sensitivity, -1.2, 1.1);
});
document.addEventListener('pointerlockchange', () => {
  if (!locked()) {
    walk.unlockT = performance.now(); vbManualSetCancel();
    // Esc 放開滑鼠時不再自動打開設定（使用者 2026-11-04 要求；設定用右上角 ⚙）
    walk.programmaticUnlock = false;
  }
  updateLockHint();
});
// 瀏覽器不讓鎖定滑鼠（有些內嵌視窗、舊瀏覽器）：改用按住拖曳轉頭，點一下照樣互動
document.addEventListener('pointerlockerror', () => { walk.noLock = true; updateLockHint(); toast('這個瀏覽器不能鎖定滑鼠：改成按住滑鼠拖曳轉頭'); });
function updateLockHint() { const h = $('wk-lock'); if (h) h.hidden = true; }   /* 12-07 使用者：全螢幕／準心提示拿掉 */
document.addEventListener('fullscreenchange', () => updateLockHint());
// 右側操作說明欄排在準備框下面（準備框高度會變）
{ const f = document.getElementById('room-flow'), put = () => { const r = f.getBoundingClientRect(), top = r.height ? Math.round(r.bottom + 8) : 74; document.documentElement.style.setProperty('--help-top', top + 'px'); }; if (f && window.ResizeObserver) { new ResizeObserver(put).observe(f); put(); } }   // 只在準備框大小變的時候量（原本每 0.5 秒量一次會讓整頁重排、遊戲一頓一頓）
// 排球（比賽、陪練、站在排球場上）而且滑鼠已鎖定（轉頭模式）：左鍵＝攻擊（拿著球＝發球）、右鍵＝吊球
const vbClickOK = () => !roomSpectator() && (VM.on || !!VB.npc || !!vbCourt());
renderer.domElement.addEventListener('contextmenu', (e) => { if (walk.on) e.preventDefault(); });
addEventListener('pointerup', (e) => { const p = HL.tap; if (!p || p.id !== e.pointerId) return; HL.tap = null; if (RP.hl && performance.now() - p.t < 300 && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 14) hlSkip(false); }, true);
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (RP.hl && e.button === 0) { e.preventDefault(); if (e.pointerType === 'touch') HL.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; else hlSkip(false); return; }   // 得分精華：點一下跳過（手機：手指按著拖是在轉視角，不算；短短點一下才算，看下面放開）
  if (EMO.menu) { e.preventDefault(); emoMenuClose(e.button !== 2); return; }   // 互動選單：左鍵確定、右鍵取消
  if (SETM.m) { e.preventDefault(); setMenuClose(true); return; }   // 舉球轉盤：點一下＝選亮著的（沒亮＝預設）
  if (walk.on && !window.__rkOn && (e.button === 0 || e.button === 2) && locked() && vbClickOK() && !walk.paused && !walk.sit) { e.preventDefault(); if (ATK_KEY.code && e.button === 0) return;   /* 攻擊鍵正按著：左鍵不重來一次 */ vbPrimaryDown(e.button === 2); return; }
  if (!walk.on || e.button !== 0 || window.__rkOn) return;
  if (locked()) { walk.look = { id: e.pointerId, locked: true, t: performance.now() }; return; }
  walk.look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false };
  try { renderer.domElement.setPointerCapture(e.pointerId); } catch (er) { /* 指標已經不在（剛切全螢幕／鎖滑鼠的那一下）：不抓也能照常拖曳轉頭 */ }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  const l = walk.look; if (!walk.on || !l || l.locked || l.id !== e.pointerId || (walk.spike && walk.spike.t > 0.98) || setMenuHolds() || EMO.menu) return;   // 轉盤開著：只選球路，視角不轉
  const dx = e.clientX - l.x, dy = e.clientY - l.y; l.x = e.clientX; l.y = e.clientY;
  if (Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > 5) l.moved = true;
  const sens = (e.pointerType === 'touch' ? 0.006 : 0.0042) * VBSettings.values.sensitivity;
  if (e.pointerType === 'touch' ? srtPx(dx) : srtRad(-dx * sens)) return;   /* 發球拋出後：左右拖＝轉線 */
  if (okAiming()) { okAimAdd(dx, dy); return; }   /* 輪到自己扣、舉、發：拖右半邊＝移動落點圈 */
  if (e.pointerType === 'touch' && walk.hold && !walk.air && (VM.on || vbCourt())) { walk.yaw -= dx * sens; if (l.hb !== walk.hold) { l.hb = walk.hold; l.hy = e.clientY - dy; l.hd = VB.aimDepth ?? 6; } srvDrag(l.hd, e.clientY - l.hy); return; }   /* 12-16 手機拿著球：右半邊左右拖＝方向、上下拖＝發多遠（鏡頭不抬頭，落點圈才不會被手上的球擋住） */
  if (e.pointerType === 'touch' && walk.air && walk.air.block) { walk.blkAim = clamp((walk.blkAim || 0) + dx * 0.004, -0.5, 0.5); return; }   /* 12-27 手機攔網中也不能轉視角：右半邊拖＝左右移動雙手，跟電腦一樣 */
  if (typeof pfCam === 'function' && pfCam() && !walk.hold && !walk.setAim && !walk.air) { pfLook(dx * sens); return; }   /* 手感試玩版：拖＝畫面左右看；瞄準、空中照舊 */
  if (okCam() && !walk.hold) { OK1.off = clamp(OK1.off - dx * sens, -1.2, 1.2); OK1.offT = performance.now(); return; }   /* 遠鏡頭：拖右半邊＝左右看，放開慢慢轉回來 */
  walk.lookT = performance.now(); walk.yaw -= dx * sens; walk.pitch = clamp(walk.pitch - dy * sens * 0.85, -1.2, 1.1);
});
function endLook(e) {
  const l = walk.look; if (!walk.on || !l || l.id !== e.pointerId) return;
  walk.look = null;
  if (walk.spike || walk.paused) return;
  let ray = raycaster, maxD = 4;
  if (l.locked) { ray = centerRay; centerRay.setFromCamera(new THREE.Vector2(0, 0), camera); maxD = 3.4; }
  else {
    if (l.moved || performance.now() - l.t > 500) return;
    // 電腦上第一次點：鎖定滑鼠（這一下不算互動）
    if (!coarse() && !walk.noLock) { lockMouse(); return; }
    setPointer(e);
  }
  if (walk.noLock && vbClickOK() && !walk.sit) { vbPrimaryDown(false); return; }
  // 拿著球：點一下就丟；點到伸手可及的物件：直接互動
  if (walk.hold) { if (!skill.mode) throwBall(); updateFocus(); return; }
  const tg = pickTargets(ray, maxD);
  // 單擊互動（稍等一下，雙擊就改成看資訊報表）
  if (tg) { clearTimeout(walk.clickT); walk.clickT = setTimeout(() => doInteract(tg), 260); return; }
  if (walk.sit) { standUp(); return; }
  // 2026-12-02 使用者：拿掉「點地板自動走過去」（舊的網頁球館功能）
}
renderer.domElement.addEventListener('pointerup', endLook);
// ---- 玩家自己設的攻擊鍵（設定→進階改鍵「攻擊」；2026-12-27 玩家「想改還改不了」→ 使用者「加」）：按下、按住、放開走的路跟滑鼠左鍵一樣。預設沒設，滑鼠照舊
//   code＝現在按著的是哪顆（放開照它認，按住時改鍵也放得開）；切視窗、換分頁收不到放開 → 當作沒按過
const ATK_KEY = { code: '' };
function atkKeyDown(code) {
  if (ATK_KEY.code) { if (ATK_KEY.code !== code) return; atkKeyDrop(); }   // 又收到按下＝上次的放開漏掉了
  if (walk.charge || walk.chargeArm || walk.tossChg) return;   // 滑鼠正按著
  if (IT.hold) { itThrow(); return; }
  if (EMO.menu) { emoMenuClose(true); return; }
  if (SETM.m) { setMenuClose(true); return; }
  if (!vbClickOK() || walk.sit) return;
  ATK_KEY.code = code; vbPrimaryDown(false);
}
function atkKeyUp() { if (walk.paused) { atkKeyDrop(); return; } ATK_KEY.code = ''; vbPointerRelease(); }
function atkKeyDrop() { if (!ATK_KEY.code) return; ATK_KEY.code = ''; walk.charge = null; walk.chargeArm = null; walk.chargeArmGround = false; vbChgHud(); if (walk.tossChg?.src === 'mouse') { walk.tossChg = null; vbTossHud(true); } }
addEventListener('keyup', (e) => { if (ATK_KEY.code && e.code === ATK_KEY.code) atkKeyUp(); });
addEventListener('blur', atkKeyDrop); document.addEventListener('visibilitychange', () => { if (document.hidden) atkKeyDrop(); });
// 滑鼠中鍵、側鍵：有設成某個動作才管，當成鍵盤的按下／放開送出去。看 buttons 而不是哪一顆觸發的：同時按兩顆時瀏覽器只送移動
const SIDE_BTN = [[4, 'Mouse1'], [8, 'Mouse3'], [16, 'Mouse4']], SIDE_ON = new Set(), sideBound = (c) => Object.values(VBSettings.values.keys).includes(c);
for (const t of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(t, (e) => {
  if (e.pointerType !== 'mouse') return;
  for (const [bit, code] of SIDE_BTN) {
    const on = !!(e.buttons & bit); if (on === SIDE_ON.has(code)) continue;
    if (on) { if (!walk.on || VBSettings.isOpen || !sideBound(code)) continue; SIDE_ON.add(code); } else SIDE_ON.delete(code);
    document.body.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
  }
}, true);
for (const t of ['mousedown', 'mouseup', 'auxclick']) addEventListener(t, (e) => { if (walk.on && [1, 3, 4].includes(e.button) && sideBound('Mouse' + e.button)) e.preventDefault(); }, true);   // 側鍵不要回上一頁、中鍵不要變捲動
function vbPointerRelease() { if (vbTossRelease('mouse')) return; const g = walk.chargeArmGround && walk.chargeArm && !walk.air; walk.chargeArm = null; walk.chargeArmGround = false; if (walk.charge) vbChargeRelease(); else if (g) vbAttack(false); }   // 地上按、地上放＝站著打
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' && TOUCH.aim) return;   /* 按著「扣」時別根手指（搖桿、轉視角）放開不算放開扣球；12-30 每種視角都一樣 */ if (ATK_KEY.code && e.pointerType === 'mouse') return;   /* 攻擊鍵還按著：放開滑鼠不算 */ if (e.button === 0 || e.button === 2) vbPointerRelease(); });
// 左右鍵一起按時瀏覽器只送一次放開（另一鍵的放開收不到）：滑鼠一動就照「現在真的按著哪些鍵」對一次；Ctrl 也一樣
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !ATK_KEY.code && (walk.chargeArm || walk.charge || walk.tossChg?.src === 'mouse') && !(e.buttons & 3)) vbPointerRelease(); if (walk.crouch && walk.crouchCtrl && !e.ctrlKey) walk.crouch = false; });
addEventListener('pointercancel', (e) => { if (e.pointerType === 'touch' && (TOUCH.aim || TOUCH.setId != null)) return; vbManualSetCancel(); walk.chargeArm = null; walk.chargeArmGround = false; walk.charge = null; vbChgHud(); });
addEventListener('blur', () => { walk.charge = null; walk.chargeArm = null; walk.chargeArmGround = false; vbChgHud(); });
renderer.domElement.addEventListener('pointercancel', (e) => { if (walk.look && walk.look.id === e.pointerId) walk.look = null; });

