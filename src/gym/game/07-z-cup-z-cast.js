// ---------------------------------------------------------------- 自動導播（12-25 使用者「現在沒有好的轉播視角」「先只做自動導播」）
// 觀眾席多兩個鏡頭（07-z-cup-watch.js 的 ‹ ›）：自動導播、全場；原本三個位子不變。只用觀眾本來就收到的比賽資料，不多送、不動伺服器
//   吹哨 → 發球 → 整個來回 → 落地：高處斜角看全場，不切，只跟著球慢慢轉一點
//   得分有重播：現成的得分重播（09-replay.js）；對手失誤送分沒有重播：近拍得分那一隊；擺好發球 → 吹哨：近拍發球的人；局間休息、暫停、打完：全場
//   滑鼠不動 3 秒：選單、小地圖、換鏡頭那條收起來，只留比分（OBS 直接錄就乾淨）；主辦的「不等了，直接開打」「判沒來的隊棄賽」（07-z-cup-go.js）一律留著
// 示範（不用辦盃賽）：gym.html?cast=1 → 自己這台跑一場電腦對電腦、自己坐觀眾席；不連房間、不記戰績。可以加 &map=beach／snow／paddy、&mode=2v2
const CAST_DEMO = typeof location !== 'undefined' && (() => { try { const q = new URLSearchParams(location.search); return q.get('cast') === '1' && !['room', 'ranked', 'practice', 'trial', 'lobby'].some((k) => q.has(k)); } catch (e) { return false; } })();
const CAST_T = new THREE.Vector3();
const CAST = { shot: '', whAt: -1e9, srvAt: 0, ph: '', pt: null, pan: 0, idleAt: 0, idle: false, pos: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 40, fitK: '', fitV: 40, overAt: 0 };
const CAST_IDLE = 3000, CAST_NEAR_MAX = 3600;   // 滑鼠不動多久收按鈕；近拍發球的人最多幾毫秒（第一球等 10 秒、哨音漏收都不會一直停在近拍）
// 全場鏡頭：放在觀眾席同一邊（+z）的半空中。體育館吊著的大記分板最低 11 m，鏡頭在它下面
const castMain = () => (mapSoft() ? [0, 8.6, 19.5] : [0, 9.4, 21]);
// 要看得到的範圍：兩邊發球的人、近邊的人的腳、網子上面的高球
const CAST_VIEW = [[-12.8, 0, 5], [12.8, 0, 5], [-12.8, 2.4, -5], [12.8, 2.4, -5], [0, 0, 6], [0, 7.5, 0], [-6, 7, 0], [6, 7, 0]];
// 現在該用哪個鏡頭：'full' 全場／'srv' 發球的人／'team' 得分那一隊
function castShot(s) {
  if (!s.on || s.hold || s.phase === 'over') return 'full';
  if (s.phase === 'serve') { const t = s.now - s.srvAt; return s.whAt < s.srvAt && t > 250 && t < CAST_NEAR_MAX ? 'srv' : 'full'; }
  if (s.phase !== 'rally' && s.pt && !s.pt.rp && s.now - s.pt.at > 900) return 'team';
  return 'full';
}
// 從 pos 看向 aim，把這些點都裝進畫面要多大的視野（度）；照畫面比例算，手機橫拿、平板、電腦都看得到兩邊的人
function castFit(pos, aim, pts, aspect, lo = 18, hi = 75) {
  const f = aim.clone().sub(pos).normalize(), r = f.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), u = r.clone().cross(f), d = new THREE.Vector3(); let t = 0;
  for (const p of pts) { d.set(p[0], p[1], p[2]).sub(pos); const z = Math.max(0.5, d.dot(f)); t = Math.max(t, Math.abs(d.dot(u)) / z, Math.abs(d.dot(r)) / z / aspect); }
  return clamp((Math.atan(t / 0.93) * 360) / Math.PI, lo, hi);
}
const castAt = (id) => { const g = id && emoAvOf(id)?.g; return g ? [g.position.x, g.position.z] : null; };
// 近拍發球的人：從場內側面看過去；幾個位置裡挑中間沒有別人擋住的
function castServer(id) {
  const p = castAt(id); if (!p) return null;
  const sg = Math.sign(p[0]) || 1, others = VM.team.flat().filter((q) => q && q !== id).map(castAt).filter(Boolean); let best = null;
  for (const [dx, dz] of [[-3, 5.5], [-1, 6], [-4.5, 4], [2, 5.5]]) {
    const x = p[0] + sg * dx, z = p[1] + dz, L = Math.hypot(x - p[0], z - p[1]); let gap = 9;
    for (const [ox, oz] of others) { const k = clamp(((ox - p[0]) * (x - p[0]) + (oz - p[1]) * (z - p[1])) / (L * L), 0, 1); gap = Math.min(gap, Math.hypot(ox - p[0] - (x - p[0]) * k, oz - p[1] - (z - p[1]) * k)); }
    if (!best || gap > best.gap) best = { gap, dx: sg * dx, dz }; if (gap > 0.9) break;
  }
  return best;
}
// 每一格（07-z-cup-watch.js cwStep）：k＝0 自動導播、1 全場
function castStep(dt, k) {
  const now = performance.now();
  if (VM.phase !== CAST.ph) { CAST.ph = VM.phase; if (VM.phase === 'serve') { CAST.srvAt = now; CAST.pt = null; } }
  const srv = VM.on ? (VM.host ? vmServer() : VM.srvId) : null;
  let shot = k ? 'full' : castShot({ on: VM.on, hold: !!VM.netPaused || BRK.on, phase: VM.phase, now, srvAt: CAST.srvAt, whAt: CAST.whAt, pt: CAST.pt });
  if (shot === 'srv' && !castAt(srv)) shot = 'full';
  const T = shot === 'team' ? (VM.team[CAST.pt.win] || []).map(castAt).filter(Boolean) : null; if (T && !T.length) shot = 'full';
  const cut = shot !== CAST.shot; CAST.shot = shot;
  const A = CAST.aim, P = CAST.pos, asp = camera.aspect || 1.78, ease = cut ? 1 : 1 - Math.exp(-dt * 3);
  if (shot === 'full') {
    // 跟著球轉一點點（最多 1.3 m），球在飛的時候才跟；慢慢來，不會晃
    const b = VM.phase === 'rally' && VM.ball && VM.ball.m, want = b ? clamp(b.position.x * 0.14, -1.3, 1.3) : 0;
    CAST.pan = cut ? 0 : CAST.pan + (want - CAST.pan) * (1 - Math.exp(-dt * 0.9));
    P.set(...castMain()); A.set(0, 2.4, 0);
    const key = asp.toFixed(3) + MAPX.kind; if (CAST.fitK !== key) { CAST.fitK = key; CAST.fitV = castFit(P, A, CAST_VIEW, asp, 24); }
    CAST.fov = CAST.fitV; A.x = CAST.pan;
  } else if (shot === 'srv') {
    const p = castAt(srv); if (cut || CAST.srv !== srv) { CAST.srv = srv; CAST.off = castServer(srv); }
    const x = p[0], z = p[1], o = CAST.off; A.lerp(CAST_T.set(x, 1.3, z), ease); P.lerp(CAST_T.set(x + o.dx, 1.9, z + o.dz), ease);
    if (cut) CAST.fov = castFit(P, A, [[x, 0, z], [x, 2.6, z]], asp, 18, 50);
  } else {
    let x = 0, z = 0; for (const q of T) { x += q[0] / T.length; z += q[1] / T.length; }
    A.lerp(CAST_T.set(x, 1.1, z), ease); P.lerp(CAST_T.set(x * 0.45, 2.6, 11.5), ease);
    if (cut) CAST.fov = castFit(P, A, T.flatMap(([a, b]) => [[a - 0.6, 0, b], [a + 0.6, 2.3, b]]), asp, 24, 50);
  }
  CW.fov = CAST.fov; camera.position.copy(P); camera.rotation.order = 'YXZ'; camera.lookAt(A);
  if (Math.abs(camera.fov - CW.fov) > 0.01) { camera.fov = CW.fov; camera.updateProjectionMatrix(); }
  const idle = now - CAST.idleAt > CAST_IDLE; if (idle !== CAST.idle) { CAST.idle = idle; document.body.classList.toggle('cast-idle', idle); }
  if (CAST_DEMO) castDemoStep(now);
}
// 換到／換離導播鏡頭（cwView）
function castSet(on) {
  CAST.shot = ''; CAST.idleAt = performance.now(); CAST.idle = false;
  document.body.classList.toggle('cast', on); document.body.classList.remove('cast-idle');
  if (on && !document.getElementById('cast-css')) {
    const st = document.createElement('style'); st.id = 'cast-css';
    /* 手機比賽中計分板平常會收起來：轉播要一直看得到比分 */
    st.textContent = `body.cast #wk-lock, body.cast #wk-keys, body.cast #walk-help, body.cast #zcard, body.cast #wk-use, body.cast .hl-skip, body.cast #team-map { display: none !important; }
body.cast.touch-ui.vm-live .vm-hud .vm-sb { transform: none; opacity: 1; visibility: visible; }
body.cast #cw-bar, body.cast .w-menu, body.cast #tmenu { transition: opacity .25s; }
body.cast-idle #cw-bar, body.cast-idle .w-menu, body.cast-idle #walk-top, body.cast-idle #tmenu, body.cast-idle .room-info, body.cast-idle .sitebar { opacity: 0 !important; pointer-events: none !important; }
body.cast-idle, body.cast-idle * { cursor: none !important; }
body.cast-demo #rk-menu { display: none !important; }`;
    document.head.append(st);
  }
}
// 得分、哨音：只有觀眾和示範才聽（別的比賽完全不經過這裡）
if (CUP_WATCH || CAST_DEMO) {
  const pt0 = hlOnPoint, wh0 = vmWhistle;
  hlOnPoint = function (win, why, by, kind) { CAST.pt = { win, at: performance.now(), rp: by === undefined ? /落地得分/.test(why || '') : !!by }; return pt0(win, why, by, kind); };
  vmWhistle = function () { CAST.whAt = performance.now(); return wh0(); };   // 觀眾這端 VM.whT 會留著上一球的，不能拿來看有沒有吹哨
  for (const t of ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel']) addEventListener(t, () => { CAST.idleAt = performance.now(); }, { passive: true, capture: true });
}
// ---- 示範：電腦對電腦，自己看
function castDemo() {
  const c = state.items.find((i) => i.id === roomMainCourt()); if (!c) { entryFail?.('找不到球場，請重新整理'); return; }
  document.body.classList.add('cast-demo');
  document.addEventListener('click', (e) => { if (e.target.closest?.('#vm-x, #w-end')) { e.stopImmediatePropagation(); e.preventDefault(); window.__leavingOk = true; location.href = window.VBLobby?.home() || 'index.html#lobby'; } }, true);
  cwStart(); cwView(0); castDemoGo(c);
}
function castDemoGo(c) {
  const two = new URLSearchParams(location.search).get('mode') === '2v2', row = () => Array(two ? 2 : 6).fill(null);
  CAST.overAt = 0; VM_BOTS = {}; Object.assign(VM_OPT, { mode: two ? '2' : '6', to: 15, to6: 15, sets: 1, sets2: 1, lv: 3 });
  mrecReset(`cast-${Date.now().toString(36)}`);
  if (two) { vmStart(c, -1, null, [], [row(), row()]); } else vm6Start(c, -1, {}, [row(), row()]);
}
function castDemoStep(now) {   // 打完停 10 秒，再打一場
  if (VM.phase !== 'over') { CAST.overAt = 0; return; }
  if (!CAST.overAt) CAST.overAt = now; else if (now - CAST.overAt > 10000) castDemoGo(VM.c);
}
if (CAST_DEMO && /[?&]debug\b/.test(location.search)) window.VBCast = { state: () => ({ shot: CAST.shot, ph: VM.phase, sc: VM.sc, rp: RP.on, fov: +camera.fov.toFixed(1), idle: CAST.idle, map: MAPX.kind, pt: CAST.pt && CAST.pt.rp }), view: (k) => cwView(k) };   // 本機檢查用
