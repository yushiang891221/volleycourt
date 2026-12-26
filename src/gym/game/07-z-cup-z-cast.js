// ---------------------------------------------------------------- 自動導播（12-25 使用者「現在沒有好的轉播視角」「先只做自動導播」）
// 觀眾席多兩個鏡頭（07-z-cup-watch.js 的 ‹ ›）：自動導播、全場；原本三個位子不變。只用觀眾本來就收到的比賽資料，不多送、不動伺服器
//   12-26 使用者「大部分時間都在播其中2f觀眾台的視角」「想像四周都是攝影機」「不用一直換 導播是要有意義的切換鏡頭 所以你要做好排程」→ 照流程表切，每次切都有理由：
//     擺好發球      近拍發球的人（誰發）
//     吹哨、發球    發球的人後面（看得到他瞄哪裡、對面怎麼站）；局末點改從接發球那一隊後面看（緊張的一球）
//     對面接起來    場邊主鏡頭，跟著球，整個來回都不切
//     長來回        過網 3 次以上、有人把球舉起來 → 網邊鏡頭看扣球和攔網，一直到這球結束（一球最多這一次）
//     落地          先留在原本的鏡頭看完 0.9 秒 → 有重播就播重播，播完近拍得分那一隊；對手失誤直接近拍得分那一隊
//     暫停、局間    高處 → 發球端後面 → 轉角，8 秒一個
//   攝影機都在同一側，兩隊的左右不會對調；想一直看全場不切的人選「全場」
//   得分有重播：現成的得分重播（09-replay.js）；對手失誤送分沒有重播：近拍得分那一隊；擺好發球 → 吹哨：近拍發球的人；局間休息、暫停、打完：四周的全場鏡頭輪流
//   滑鼠不動 3 秒：選單、小地圖、換鏡頭那條收起來，只留比分（OBS 直接錄就乾淨）；主辦的「不等了，直接開打」「判沒來的隊棄賽」（07-z-cup-go.js）一律留著
// 示範（不用辦盃賽）：gym.html?cast=1 → 自己這台跑一場電腦對電腦、自己坐觀眾席；不連房間、不記戰績。可以加 &map=beach／snow／paddy、&mode=2v2
const CAST_DEMO = typeof location !== 'undefined' && (() => { try { const q = new URLSearchParams(location.search); return q.get('cast') === '1' && !['room', 'ranked', 'practice', 'trial', 'lobby'].some((k) => q.has(k)); } catch (e) { return false; } })();
const CAST_T = new THREE.Vector3();
const CAST = { shot: '', whAt: -1e9, srvAt: 0, ph: '', pt: null, pan: 0, idleAt: 0, idle: false, pos: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 40, fitK: '', fitV: 40, overAt: 0, cam: null, side: 1, end: 1, at: 0 };
const CAST_IDLE = 3000, CAST_NEAR_MAX = 3600;   // 滑鼠不動多久收按鈕；近拍發球的人最多幾毫秒（第一球等 10 秒、哨音漏收都不會一直停在近拍）
// 全場鏡頭：放在觀眾席同一邊（+z）的半空中。體育館吊著的大記分板最低 11 m，鏡頭在它下面
const castZ = () => (MAPX.kind === 'paddy' ? -1 : 1);   // 稻田的裁判椅和陽傘在 +z 那邊的網子前面，會擋住場中間 → 從對面拍
const castMain = () => (mapSoft() ? [0, 8.6, 19.5 * castZ()] : [0, 9.4, 21]);
// 要看得到的範圍：兩邊發球的人、近邊的人的腳、網子上面的高球
const CAST_VIEW = [[-12, 0, 4], [12, 0, 4], [-12, 2.4, -4], [12, 2.4, -4], [0, 0, 6], [0, 7.5, 0], [-6, 7, 0], [6, 7, 0]];
// 四周的攝影機：s＝哪一邊的邊線（1／-1）、e＝發球的人在哪一端（1／-1）。w＝固定拍一個範圍、不跟球；其他的跟著球轉
function castCams(s, e) {
  const soft = mapSoft(), k = soft ? 0.94 : 1;
  return {
    high: { p: castMain().map((v, i) => (i === 2 ? Math.abs(v) * s : v)), w: 1, a: [0, 2.4, 0], v: CAST_VIEW.map(([x, y, z]) => [x, y, z * s]) },
    behind: { p: [e * 19.5 * k, 5.6, 2.2 * s], w: 1, a: [-e * 1.5, 1.7, 0], v: [[e * 11.5, 0, 4], [e * 11.5, 2.4, -4], [e * 11.5, 2.4, 4], [-e * 9, 0, 4.5], [0, 7, 0]] },   // 發球的人後面
    front: { p: [-e * 17 * k, 3, 3.4 * s] },   // 接發球那一隊後面，看著球飛過來
    corner: { p: [-14.5 * k, 4.6, 12 * k * s], w: 1, a: [1.2, 1.6, -0.6 * s], v: [[-11.5, 0, -4 * s], [-11.5, 2.3, 4 * s], [10, 0, 4 * s], [10, 2, -4 * s], [0, 7, 0]] },
    main: { p: [0, 4.4, 14 * k * s] },   // 場邊主鏡頭：比看台近，人看得清楚
    net: { p: [0.9 * e, 5.2, 8.6 * s] },   // 網子旁邊的高架
  };
}
// 流程表：現在該用哪一台。t＝這一球的碰球紀錄（09-replay.js hlRally）、big＝局末點、cam＝現在這台
function castPlan(s) {
  if (s.rest) return s.restT < 8000 ? 'high' : ['high', 'behind', 'corner'][Math.floor(s.restT / 8000) % 3];
  if (s.phase === 'serve') return s.big ? 'front' : 'behind';
  if (s.phase !== 'rally') return s.cam || 'main';   // 落地：留在原本那台
  if (s.cam === 'net') return 'net';
  const T = s.t; if (T.length < 2) return s.cam || 'main';   // 發球還沒被碰到（ACE 就在這台看到落地）
  let over = 0; for (let i = 1; i < T.length; i++) if (T[i].team !== T[i - 1].team) over++;
  return over >= 3 && T[T.length - 1].k === 'set' ? 'net' : 'main';
}
// 局末點：再一分就拿下這一局（跟 engine/rules.js scorePoint 同一套：到分數、贏 2 分）
function castBig() {
  const [a, b] = VM.sc || [0, 0], to0 = VM.to || 25, last = VM.bestOf > 1 && (VM.sets?.[0] || 0) + (VM.sets?.[1] || 0) === VM.bestOf - 1, to = last ? Math.min(15, to0) : to0;
  return Math.max(a, b) >= to - 1 && a !== b;
}
function castLive(dt, now, asp, srvX, fresh) {
  const rest = !VM.on || !!VM.netPaused || BRK.on || VM.phase === 'over' || VM.phase === 'idle'; if (!rest) CAST.restAt = 0; else if (!CAST.restAt) CAST.restAt = now;
  if (srvX && VM.phase === 'serve') CAST.end = Math.sign(srvX);
  const n = castPlan({ rest, restT: rest ? now - CAST.restAt : 0, phase: VM.phase, big: castBig(), cam: CAST.cam, t: typeof hlRally === 'function' ? hlRally() : [] }), cut = fresh || n !== CAST.cam;
  if (CAST.pin) CAST.cam = CAST.pin; else CAST.cam = n;
  const c = castCams(CAST.side, CAST.end)[CAST.cam], P = CAST.pos, A = CAST.aim, b = VM.ball && VM.ball.m && VM.phase !== 'serve' ? VM.ball.m.position : null;
  P.set(...c.p);
  if (c.w) { A.set(...c.a); CAST.fov = castFit(P, A, c.v, asp, 24, 78); return; }
  const x = b ? clamp(b.x, -13, 13) : 0, y = b ? clamp(b.y, 0, 9) : 1.6, z = b ? clamp(b.z, -8, 8) : 0;   // 跟球：看球和場中間之間，球永遠在畫面裡
  A.lerp(CAST_T.set(x * 0.62, 1.1 + y * 0.42, z * 0.45), cut ? 1 : 1 - Math.exp(-dt * 5));
  const fit = castFit(P, A, [[x, y + 0.6, z], [x, 0, z], [x * 0.5 - 3.6, 0, 0], [x * 0.5 + 3.6, 2.4, 0]], asp, 30, 78);
  CAST.fov = cut ? fit : CAST.fov + (fit - CAST.fov) * (1 - Math.exp(-dt * (fit > CAST.fov ? 9 : 1.6)));   // 球快出畫面：很快拉遠；拉近慢慢來
}
// 現在該用哪個鏡頭：'full' 全場／'srv' 發球的人／'team' 得分那一隊
function castShot(s) {
  if (!s.on || s.hold || s.phase === 'over') return 'full';
  if (s.phase === 'serve') { const t = s.now - s.srvAt; return s.whAt < s.srvAt && t < CAST_NEAR_MAX ? 'srv' : 'full'; }
  if (s.phase !== 'rally' && s.pt && (s.pt.done || (!s.pt.rp && s.now - s.pt.at > 900))) return 'team';
  return 'full';
}
// 從 pos 看向 aim，把這些點都裝進畫面要多大的視野（度）；照畫面比例算，手機橫拿、平板、電腦都看得到兩邊的人
function castFit(pos, aim, pts, aspect, lo = 18, hi = 75) {
  const f = aim.clone().sub(pos).normalize(), r = f.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), u = r.clone().cross(f), d = new THREE.Vector3(); let t = 0;
  for (const p of pts) { d.set(p[0], p[1], p[2]).sub(pos); const z = Math.max(0.5, d.dot(f)); t = Math.max(t, Math.abs(d.dot(u)) / z, Math.abs(d.dot(r)) / z / aspect); }
  return clamp((Math.atan(t / 0.93) * 360) / Math.PI, lo, hi);
}
const castAt = (id) => { const g = id && emoAvOf(id)?.g; return g ? [g.position.x, g.position.z] : null; };
// 近拍發球的人：鏡頭站在邊線外、比底線前面一點，隊友走不到鏡頭前面（12-25 放在場內時被走回來的隊友整個擋住）
function castSrvPos(x, z, k = CAST.side) { return [(Math.sign(x) || 1) * (Math.max(Math.abs(x), 10.2) - 2), 1.9, k * Math.max(z * k + 5.5, 6.4)]; }
// 每一格（07-z-cup-watch.js cwStep）：k＝0 自動導播、1 全場
function castStep(dt, k) {
  const now = performance.now();
  if (VM.phase !== CAST.ph) { CAST.ph = VM.phase; if (VM.phase === 'serve') { CAST.srvAt = now; CAST.pt = null; } }
  if (CAST.pt && CAST.pt.rp && now - CAST.at > 1200) CAST.pt.done = true;   // 重播期間這裡不會跑：隔了一段才回來＝重播播完了
  CAST.at = now;
  const srv = VM.on ? (VM.host ? vmServer() : VM.srvId) : null;
  let shot = k ? 'full' : castShot({ on: VM.on, hold: !!VM.netPaused || BRK.on, phase: VM.phase, now, srvAt: CAST.srvAt, whAt: CAST.whAt, pt: CAST.pt });
  if (shot === 'srv' && !castAt(srv)) shot = 'full';
  const T = shot === 'team' ? (VM.team[CAST.pt.win] || []).map(castAt).filter(Boolean) : null; if (T && !T.length) shot = 'full';
  const cut = shot !== CAST.shot; CAST.shot = shot;
  const A = CAST.aim, P = CAST.pos, asp = camera.aspect || 1.78, ease = cut ? 1 : 1 - Math.exp(-dt * 3);
  if (shot === 'full' && !k) castLive(dt, now, asp, srv && castAt(srv)?.[0], cut);
  else if (shot === 'full') {
    // 跟著球轉一點點（最多 1.3 m），球在飛的時候才跟；慢慢來，不會晃
    const b = VM.phase === 'rally' && VM.ball && VM.ball.m, want = b ? clamp(b.position.x * 0.14, -1.3, 1.3) : 0;
    CAST.pan = cut ? 0 : CAST.pan + (want - CAST.pan) * (1 - Math.exp(-dt * 0.9));
    P.set(...castMain()); A.set(0, 2.4, 0);
    const key = asp.toFixed(3) + MAPX.kind; if (CAST.fitK !== key) { CAST.fitK = key; CAST.fitV = castFit(P, A, CAST_VIEW, asp, 24); }
    CAST.fov = CAST.fitV; A.x = CAST.pan;
  } else if (shot === 'srv') {
    const [x, z] = castAt(srv); A.lerp(CAST_T.set(x, 1.3, z), ease); P.lerp(CAST_T.set(...castSrvPos(x, z)), ease);
    const fit = castFit(P, A, [[x, 0, z], [x, 2.6, z]], asp, 14, 50); CAST.fov = cut ? fit : CAST.fov + (fit - CAST.fov) * ease;
  } else {
    let x = 0, z = 0; for (const q of T) { x += q[0] / T.length; z += q[1] / T.length; }
    A.lerp(CAST_T.set(x, 1.1, z), ease); P.lerp(CAST_T.set(x * 0.45, 2.6, 11.5 * CAST.side), ease);
    if (cut) CAST.fov = castFit(P, A, T.flatMap(([a, b]) => [[a - 0.6, 0, b], [a + 0.6, 2.3, b]]), asp, 24, 50);
  }
  CW.fov = CAST.fov; camera.position.copy(P); camera.rotation.order = 'YXZ'; camera.lookAt(A);
  if (Math.abs(camera.fov - CW.fov) > 0.01) { camera.fov = CW.fov; camera.updateProjectionMatrix(); }
  const idle = now - CAST.idleAt > CAST_IDLE; if (idle !== CAST.idle) { CAST.idle = idle; document.body.classList.toggle('cast-idle', idle); }
  if (CAST_DEMO) castDemoStep(now);
}
// 換到／換離導播鏡頭（cwView）
function castSet(on) {
  CAST.shot = ''; CAST.cam = null; CAST.side = castZ(); CAST.idleAt = performance.now(); CAST.idle = false;
  document.body.classList.toggle('cast', on); document.body.classList.remove('cast-idle');
  if (on && !document.getElementById('cast-css')) {
    const st = document.createElement('style'); st.id = 'cast-css';
    /* 手機比賽中計分板平常會收起來：轉播要一直看得到比分 */
    st.textContent = `body.cast #wk-lock, body.cast #wk-keys, body.cast #walk-help, body.cast #zcard, body.cast #wk-use, body.cast .hl-skip, body.cast #team-map { display: none !important; }
body.cast.touch-ui.vm-live .vm-hud .vm-sb { transform: none; opacity: 1; visibility: visible; }
body.cast .w-menu, body.cast #tmenu { transition: opacity .25s; }
body.cast-idle .w-menu, body.cast-idle #walk-top, body.cast-idle #tmenu, body.cast-idle .room-info, body.cast-idle .sitebar { opacity: 0 !important; pointer-events: none !important; }
body.cast-idle, body.cast-idle * { cursor: none !important; }
body.cast .vm-call[data-k="srv"] { display: none !important; }
body.cast .app:has(#vm-call[data-k="srv"]) .label-layer { opacity: 1 !important; }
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
  // 測試站「盃賽試看」的主辦判定（js/cup-demo.js 留的原因）：打 6 秒，走真的那條 rk-cancel（大字、4 秒後回大廳）
  let why = null; try { why = sessionStorage.getItem('vb.cup.why'); sessionStorage.removeItem('vb.cup.why'); } catch (e) { /* 不能存 */ }
  if (why) { const t0 = setInterval(() => { if (!VM.on || VM.phase === 'idle' || document.hidden) return; clearInterval(t0); setTimeout(() => netOnMessage('rk-cancel', { why }, 'srv'), 6000); }, 500); }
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
if (CAST_DEMO && /[?&]debug\b/.test(location.search)) window.VBCast = { cam: (n) => { CAST.pin = n; }, state: () => ({ shot: CAST.shot, cam: CAST.cam, ph: VM.phase, sc: VM.sc, rp: RP.on, fov: +camera.fov.toFixed(1), idle: CAST.idle, map: MAPX.kind, pt: CAST.pt && CAST.pt.rp }), view: (k) => cwView(k) };   // 本機檢查用
