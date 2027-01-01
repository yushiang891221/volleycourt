// ---------------------------------------------------------------- 發球教學：拋出後左右轉線（12-31 使用者「但是發球可以轉的教學要教一下」）
// 第一次：球拋到最高點停住 → 左右滑（電腦左右移滑鼠），亮的格子真的換過去才接著走 → 球亮了停住 → 打出去就鎖住。第二次起不停，照比賽的真按法
//   轉線本身就是比賽那一套（06-z-serve-turn.js），這裡只管停、說、等他做到。第一場（13-z-trial-teach.js）和大廳發球課第 2 步（下面的 srvtLobby）共用
//   手機的手指自己記（跟攔網教學一樣）：停住時時鐘不走、iPhone 又常收走手指追蹤，遊戲的按鍵那邊補不到
var SRVT = null;
const SRVT_C = { far: 0.9, goal: 0.6, step: 2.4, help: 12, cap: 15 };   // help／cap：停了真的幾秒＝幫他移／一定往下走（保底：不管有沒有換成、不管多慢）
//   far 滑到範圍的幾成也算（邊邊沒格子可換）；goal 圓點離藍圈中心幾成半徑內；step 藍圈往旁邊移多遠
const srvtCell = (a) => clamp(Math.floor((a.tlz + 4.5) / 3), 0, 2);
// o：{ stage 0＝會停、1＝不停, el 字卡, say(哪一句, 停住嗎), goal(落點)＝做到了沒（沒給＝換到別格） }
function srvtStart(s, o) {
  srvtStop(); SRVT = { s, ...o, clock: teachClock(), ph: 'up', cell: s.aim?.court ? srvtCell(s.aim) : 0, fing: null, w: 0, yaw: 0, pitch: 0, ui: '', dir: () => { const T = s.tn; return !T || T.hi >= -T.lo ? 1 : -1; } };   // dir＝往哪邊還有得滑（球場的左右）
  s.wait = !o.stage;   // 還沒轉過以前打不出去（06-interact.js jumpServeHit）
}
function srvtStop() { const S = SRVT; if (!S) return; srvtUi(''); srvtDrop(); SRVT = null; S.s.wait = false; S.clock.go(); }
function srvtDid(S) {
  const T = S.s.tn; if (!T) return false; const a = S.s.aim, max = T.at < 0 ? -T.lo : T.hi;   // 往哪邊滑就看那邊的底
  return S.goal ? S.goal(a) : Math.abs(T.at) > 0.8 && (srvtCell(a) !== S.cell || Math.abs(T.at) >= max * SRVT_C.far);
}
// ---- 每格一次；回傳 true＝停住
function srvtTick() {
  const S = SRVT; if (!S) return false; const s = S.s, K = S.clock;
  if (!walk.on || walk.jserve !== s || s.hit || s.swung) { srvtStop(); return false; }
  if (K.held) {
    walk.yaw = S.yaw; walk.pitch = S.pitch; const n = K.real(), dt = clamp((n - S.w) / 1000, 0, 0.25); S.hold += clamp((n - S.w) / 1000, 0, 2); S.w = n;   // 很慢的電腦一格好幾百毫秒：照真的時間走，格子才不會慢慢爬
    if (S.ph === 'hit') { if (!s.pend && S.hold > SRVT_C.cap) srvtHit(); if (walk.jserve !== s || s.hit || s.swung) { srvtStop(); return false; } if (s.pend) { K.go(); return false; } srvtUi(S.fing?.btn ? 'rel' : 'hit', true); return true; }
    if (!srtNow() || S.hold > SRVT_C.cap) { srvtNext(S); return false; } if (S.hold > SRVT_C.help) S.auto = true;
    if (S.auto) { const T = s.tn, d = S.dir(); T.want = clamp(T.want + d * 3 * dt, T.lo, T.hi); }   // 停太久：幫他移過去（13-z-teach-stuck.js）
    srtStep(dt); srvGrid(s.aim); if (srvtDid(S)) { srtKnow(); srvtNext(S); return false; }
    return true;
  }
  const tf = s.t - JS_REL - (s.z || 0), down = tf > 0 && s.v0.y < 9.8 * tf, H = vbHand(true), b = s.ball.position;
  if (S.stage) { srvtUi(!down || s.pend || walk.air ? '' : S.fing?.btn ? 'rel' : 'hit'); return false; }
  if (S.ph === 'up' && down) { if (srtNow()) { srvtHold('turn'); return true; } srvtNext(S); }
  if (S.ph === 'fall' && down && !s.pend && !srvGndHigh(s.ball, H) && (!S.tut || Math.hypot(b.x - H.x, b.z - H.z) < 1)) { s.ball.material = ballHot; srvtHold('hit'); return true; }   // 大廳課可能拋遠了：球不在手邊就不停
  return false;
}
function srvtHold(ph) {
  const S = SRVT; S.ph = ph; S.yaw = walk.yaw; S.pitch = walk.pitch; S.clock.hold(); S.w = S.clock.real(); S.hold = 0; if (ph === 'turn') srvtUi('turn', true); else srvtUi(S.fing?.btn ? 'rel' : 'hit', true);
}
function srvtNext(S) { S.s.wait = false; S.ph = 'fall'; S.auto = false; srvtUi(''); S.clock.go(); }
// ---- 畫面：一句短話。第一場由 teachUi 畫，大廳課自己畫；字兩邊同一份
function srvtText(ph, mouse, lob = false) {   // lob＝大廳課：那顆鍵上寫的是「扣球」
  return ph ? { turn: lob ? '球在空中　按住「扣球」左右滑，換線' : '球在空中　按住「發球」左右滑，換線', rel: '球亮了　放開打出去，線就鎖住', hit: '球亮了　再點一下打出去，線就鎖住' }
    : { turn: '球在空中　左右移滑鼠，換線', rel: '球亮了　放開' + mouse + '打出去', hit: '球亮了　再點一下' + mouse + '　線就鎖住' };
}
function srvtUi(k, hold = false) {
  const S = SRVT, id = k + (hold ? '!' : ''); if (!S || S.ui === id) return; S.ui = id; if (window.__gym) window.__gym.srvtUi = id;
  const root = document.documentElement; if (k) root.dataset.sett = 'turn'; else delete root.dataset.sett;   // 字卡、變暗的樣子（style.css）
  if (S.say) { S.say(k, hold); return; }
  const card = S.el.querySelector('.tc-card'); root.classList.toggle('tc-hold', hold); if (k) root.dataset.tc = 'spike'; else delete root.dataset.tc;
  card.hidden = !k; card.style.left = k ? '66%' : '';   // 電腦：左上是課的說明，字卡讓到右邊（手機照 style.css）
  if (k) card.innerHTML = `<b>${srvtText(document.body.classList.contains('touch-ui'), teachMouse(), true)[k]}</b>`;
}
const teachMouse = () => { const k = VBSettings.values.keys.atk; return k ? `<kbd>${esc(VBSettings.keyName(k))}</kbd>` : '<kbd class="long">滑鼠左鍵</kbd>'; };
// ---- 按鍵（00-imports-setup.js 最早掛上，比 teachInput 先）
function srvtKnob(f, dx) { if (f?.key) blktKnob(f, dx); }
function srvtDrop() { const f = SRVT?.fing; if (f) { srvtKnob(f); SRVT.fing = null; } }
function srvtSlide(x) { const f = SRVT.fing, dx = x - f.x; if (!dx) return; f.x = x; srtAdd(dx * SRT.px, true, false); if (f.key) srvtKnob(f, x - f.x0); }
function srvtHit() { const S = SRVT; if (S.s.wait || S.s.pend) return; jumpServeHit('std'); }
function srvtInput(e) {
  const S = SRVT; if (!S || !walk.on || walk.paused || VBSettings.isOpen) return; const f = S.fing, eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.type === 'pointerup') { if (f && e.pointerId === f.id) srvtUp(); return; }
  if (e.type === 'pointercancel' || e.type === 'keyup') return;   // 手指追蹤被收走：手指還在，觸控事件會接著來
  const tg = e.target && e.target.closest ? e.target : null;
  if (e.type === 'keydown') {
    if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return; const act = TEACH_KEY[VBSettings.key(e)]; if (!act || e.key === 'Enter') return;
    eat(); if (act === 'spike' && !e.repeat) srvtHit(); return;
  }
  if (tg?.closest('#teach .tc-skip')) return;
  if (e.pointerType === 'mouse') { if (tg?.closest('button, a, input, select, dialog, [role="dialog"]')) return; eat(); if (!locked() && !walk.noLock) lockMouse(); if (e.button === 0) srvtHit(); return; }
  const key = blktKey(tg, e.clientX, e.clientY); if (!key && tg?.closest('button, a, input, select, dialog, [role="dialog"]')) return;
  if (!key && e.clientX < innerWidth * 0.45) return;   // 搖桿那半邊
  eat(); const btn = key?.dataset.act === 'spike'; if (key && !btn) return;   // 按錯鍵：不算，繼續等
  srvtDrop(); S.fing = { id: e.pointerId, tg: e.target, x: e.clientX, x0: e.clientX, btn, key, els: key?.querySelectorAll('.tic, .tt') };
  if (btn && S.ph === 'hit') srvtHit();   // 停在球亮的那一刻：按下去就打
}
function srvtUp() { const S = SRVT, btn = S.fing?.btn; srvtDrop(); if (btn) srvtHit(); }
if (typeof addEventListener === 'function') {
  addEventListener('pointermove', (e) => {
    const f = SRVT?.fing; if (f) { if (e.pointerId === f.id) srvtSlide(e.clientX); return; }
    if (SRVT && e.pointerType === 'mouse' && !locked() && !walk.paused) srtRad(-clamp(e.movementX || 0, -120, 120) * LOOK_SENS * VBSettings.values.sensitivity);   // 滑鼠鎖不住的瀏覽器：直接移也算
  }, { capture: true, passive: true });
  for (const t of ['touchmove', 'touchend', 'touchcancel']) addEventListener(t, (e) => {
    const f = SRVT?.fing; if (!f) return; const c = [...e.changedTouches].find((q) => q.target === f.tg); if (!c) return;
    if (t === 'touchmove') srvtSlide(c.clientX); else if (t === 'touchend') srvtUp(); else srvtDrop();
  }, { capture: true, passive: true });
}
// ---------------------------------------------------------------- 大廳新手教學的發球課第 2 步：拋出去以後藍圈換到旁邊，把落點換進去再打
function srvtLobby(C) {   // 每格（13-match-6v6.js frame）
  const s = walk.jserve; if (!s || s.hit || s.tch || C.index !== 1 || !s.aim?.court) return; s.tch = true;
  const a = s.aim, z = clamp(a.tlz, -4.2, 4.2), to = z - (Math.sign(z) || 1) * SRVT_C.step, [x, w] = toWorldOf(a.court, -a.sg * a.depth, to); C.zone = { p: new THREE.Vector3(x, 0, w), r: 2 };
  if (C.zoneMesh) { C.zoneMesh.scale.set(C.zone.r / 0.8, C.zone.r / 0.8, 1); C.zoneMesh.position.set(x, 0.045, w); }
  srvtStart(s, { stage: 0, tut: true, zone: [to - C.zone.r * SRVT_C.goal, to + C.zone.r * SRVT_C.goal] /* 鏡頭看著球、地上的藍圈看不到：空中的線上也畫藍色那段 */, el: spkEl(), goal: (q) => Math.hypot(q.tx - x, q.tz - w) <= C.zone.r * SRVT_C.goal }); SRVT.dir = () => Math.sign(to - s.aim.tlz) || 1;
}
