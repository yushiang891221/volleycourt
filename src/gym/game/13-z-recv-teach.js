// ---------------------------------------------------------------- 接球、發球教學：跟比賽同一種按法（交接/新手教學重做_1227.md 第 5 項；12-28 使用者「要做」）
// 以前球碰到手才叫他按、按一下就過網：比賽裡這樣按一定太晚。現在接球＝自己去落點、球到之前就按住；發球＝點一下拋、球亮了再點一下
//   接球第一顆停兩次：球來了 → 自己跑到黃圈（手機按住「接球」，人自己跑過去）→ 球快到了按住，球自己碰到手（stage 0）；第二顆起不停，只亮信號（stage 1）
//   接球用的就是比賽那一套（vbReceive／vbRecvStep）；幫三件事：第一顆跑的速度剛好趕上；接對了落點送到網前；太早按住也算剛好（學的是什麼時候去、要按住）
//   發球第一次停在球亮的那一刻，之後不停；一律當「點一下」＝原地拋，站著就打得到
var RECT = null;
const RECT_C = { lead: 0.35, look: 0.35, near: 0.45, react: 0.28, arm: 0.32, step: 1.7, run: 2.6 };   // lead 球到前幾秒停；arm 按多久手臂角度剛好（vbRecvArmDeg）；step 球離他站的地方多遠
// 球打到離玩家 1.7 公尺的地方（away＝隊友在哪一邊，往另一邊打），一定要走、又走得到
function rectBall(b, c, sg, T, away) {
  const [qx, qz] = toLocalOf(c, walk.x, walk.z), x = sg * clamp(qx * sg - RECV_PLAT.fwd, 3, 6.6), z = clamp(qz + (away > 0 ? -1 : 1) * RECT_C.step, -3.4, 3.4), y = vbRecvHy(), p = b.m.position, [wx, wz] = toWorldOf(c, x, z);
  T = clamp((Math.hypot(x - qx, z - qz) / RECT_C.run + 1.3) * VB.ts, T, 2.3); b.v.set((wx - p.x) / T, (y - p.y) / T + 4.9 * T, (wz - p.z) / T); b.acc = null; b.float = null; b.err = null;
}
// o：{ stage, c 球場, sg 我這邊, el 字卡, ring(秀不秀, x, z), pass(球) 接對了送到網前, done(結果) }
function rectStart(b, o) {
  rectStop(); const pr = vbPredict(b.m.position, b.v, vbRecvHy()) || b.m.position, yaw = Math.atan2(b.v.x, b.v.z);   // 面向球來的方向
  RECT = { b, ...o, ph: 'see', clock: teachClock(), t0: performance.now(), yaw, at: [pr.x + Math.sin(yaw) * RECV_PLAT.fwd, pr.z + Math.cos(yaw) * RECV_PLAT.fwd], mv: [0, 0], ui: null, taps: 0, pressed: false, there: false };
  b.mine = false; walk.recv = null; walk.ohQ = null; if (walk.setAim || walk.setQ) vbManualSetCancel(); walk.chargeArm = null; walk.chargeArmGround = false;
  document.documentElement.classList.add('tc-set');
}
function rectStop() { const S = RECT; if (!S) return; rectUi(''); S.ring(false); RECT = null; if (S.taps > 2) vbReceiveEnd(); S.clock.go(); document.documentElement.classList.remove('tc-set'); }
const rectLeft = () => vbPredict(RECT.b.m.position, RECT.b.v, vbRecvHy())?.t ?? -1;   // 還有幾秒到手臂的高度（vbPredict 已經換成真的秒）
const rectDist = () => Math.hypot(RECT.at[0] - walk.x, RECT.at[1] - walk.z);
const rectFree = () => !(walk.air || walk.jumpPrep || walk.dive || walk.down > 0 || walk.serve || walk.jserve || walk.emote);
const rectHeld = () => !!(walk.recv && walk.recv.hold);
function rectGo(t, dt) {   // 第一顆的走路：推對方向（手機＝按住接球）才走，速度剛好趕上
  const S = RECT, dx = S.at[0] - walk.x, dz = S.at[1] - walk.z, d = Math.hypot(dx, dz), v = S.ph === 'run' ? clamp(d / Math.max(0.1, t - RECT_C.lead - 0.15), 1.8, 5) : S.ph === 'in' ? 2.5 : 0, k = Math.min(1, dt * 12), w = d < 0.03 ? 0 : Math.min(v, d * 8);
  S.mv = [S.mv[0] + ((d ? dx / d : 0) * w - S.mv[0]) * k, S.mv[1] + ((d ? dz / d : 0) * w - S.mv[1]) * k]; return S.mv;
}
// ---- 每格一次；回傳 true＝停住
function rectTick(dt) {
  const S = RECT; if (!S) return false; const K = S.clock, ph = vbSetPhone();
  if (!walk.on || NET.on || walk.sit) { rectStop(); return false; }
  if (S.taps > 2 && !rectHeld() && rectFree()) vbReceive();   // 一直用點的（或手指被系統收走）：第三下起當成按住，不讓他卡在這裡
  if (K.held) {
    walk.yaw = S.vy; walk.pitch = S.vp; if (!(S.ph === 'go?' && !ph ? S.auto || settPushTo(S.at) || rectHeld() && VB.assistM > 0 : rectHeld())) return true;
    S.ph = S.ph === 'go?' ? 'run' : 'in'; rectUi(''); K.go(); return false;
  }
  const t = rectLeft(), d = rectDist(); if (d < RECT_C.near) S.there = true;
  if (rectHeld()) { S.pressed = true; walk.recv.up = Math.max(walk.recv.up ?? 0, performance.now() - clamp(RECT_C.arm - t, 0, 0.6) * 1000); }
  if (rectOver() || RP.on) return false;
  if (S.stage > 1) return false;   // 「打一球」：什麼都不提示
  if (S.stage) { S.ring(!ph && d > RECT_C.near && !rectHeld(), ...S.at); rectSignal(t, d); return false; }
  if (S.ph === 'see') { teachFace(S.yaw, 0.05, dt); if ((performance.now() - S.t0) / 1000 < RECT_C.look || !rectFree()) { if (t < RECT_C.lead + 0.4) rectDone(false, ''); return false; } S.ring(true, ...S.at); rectHold('go'); return true; }
  teachFace(S.yaw, 0.05, dt);
  if (S.ph === 'run' && t > RECT_C.lead && d > (ph ? 0.2 : SETT_C.inn) && teachOff(S, ph ? rectHeld() : S.help || settPushTo(S.at) || rectHeld())) { rectHold('go'); return true; }   // 停下來了：再停一次
  if (t <= RECT_C.lead) { S.ring(false); if (S.ph === 'run') S.ph = 'in'; if (!rectHeld() && t > 0.02) { if (!rectFree()) { rectDone(false, ''); return false; } rectHold('press'); } }
  return K.held;
}
function rectHold(what) { const S = RECT; S.ph = what + '?'; S.vy = walk.yaw; S.vp = walk.pitch; S.clock.hold(); rectUi(what, true); }
// ---- 第二顆起：不停，該做的時候亮一下
function rectSignal(t, d) {
  const S = RECT; rectUi(rectHeld() ? '' : vbSetPhone() ? 'go' : t <= RECT_C.arm + RECT_C.react ? 'press' : d > RECT_C.near && !S.there ? 'go' : '');
}
// ---- 遊戲的事件（tutEv）：真的接到了
function rectEvent(name, d, ball) {
  const S = RECT; if (!S || ball !== S.b || name !== 'recv' && name !== 'recvOverhead') return;
  const [ax] = toLocalOf(S.c, walk.x, walk.z), [bx] = toLocalOf(S.c, walk.x - Math.sin(walk.yaw), walk.z - Math.cos(walk.yaw)), why = !S.stage ? '' : (ax - bx) * S.sg < 0.6 ? '面向網子接' : d.q < 0.5 ? '沒站到圈裡' : '';
  if (!why) S.pass?.(ball); rectDone(!why, why);   // 站對、按對、面向網子：落點替他送到網前隊友手上（從角落正對網子接，本來會飛太遠）
}
function rectTouch(id, kind) { const S = RECT; if (S && !(id === vmMe() && (kind === 'bump' || kind === 'set'))) rectDone(false, id === vmMe() ? '要按住接球' : ''); }   // 有人先碰走了（trialSteer）
function rectOver() {
  const S = RECT, b = S.b; if (!b.floorHit && balls.includes(b) && VM.phase === 'rally' && VM.ball === b && b.m.position.y > 0.2) return false;
  rectDone(false, !S.pressed ? (S.there || rectDist() < 1 ? '要按住接球' : '太慢去') : rectDist() > 0.6 ? '沒站到圈裡' : '太晚按'); return true;
}
function rectDone(ok, why) {
  const S = RECT, r = { stage: S.stage, ok, why: ok ? '' : why, d: rectDist() }, done = S.done; rectStop();
  if (window.__gym) window.__gym.rect = r; if (r.stage && r.why) spkWord(r.why); done?.(r);
}
// ---- 畫面：一句短話
function rectUi(k, hold = false) {
  const S = RECT; if (!S) return; const id = k ? k + (hold ? '!' : '') : ''; if (S.ui === id) return; S.ui = id; if (window.__gym) window.__gym.rectUi = id;
  const ph = vbSetPhone(), root = document.documentElement, card = S.el?.querySelector('.tc-card'); root.classList.toggle('tc-hold', hold);
  if (k) { root.dataset.tc = 'bump'; root.dataset.sett = k; } else { delete root.dataset.tc; delete root.dataset.sett; }
  if (!card) return; card.hidden = !k; if (!k) return;
  const K = VBSettings.values.keys, key = (a) => `<kbd>${esc(VBSettings.keyName(K[a]))}</kbd>`, e = key('v');
  const pc = { 'go!': `球來了，你去接　${['w', 'a', 's', 'd'].map(key).join('')}跑到黃圈`, 'press!': `球快到了　按住${e}`, go: '你去接　跑到黃圈', press: `按住${e}` };
  const tp = { 'go!': '球來了，你去接　按住「接球」', 'press!': '球快到了　按住「接球」', go: '你去接　按住「接球」' };
  card.innerHTML = `<b>${(ph ? tp : pc)[id]}</b>`;
}
// ---- 按鍵（00-imports-setup.js 最早掛上）：第一顆只收「接球」，其他打球的鍵先不算
function rectInput(e) {
  const S = RECT; if (!S || S.stage || !walk.on || walk.paused || VBSettings.isOpen || !(e.type === 'keydown' || e.type === 'pointerdown')) return;
  const tg = e.target && e.target.closest ? e.target : null; let act = '';
  if (e.type === 'keydown') { if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return; act = TEACH_KEY[VBSettings.key(e)] || ''; }
  else if (tg?.closest('button[data-act]')) act = TEACH_ACT[tg.closest('button[data-act]').dataset.act] || 'x';
  else if (e.pointerType === 'mouse' && locked() && !tg?.closest('button, a, input, select, dialog, [role="dialog"]')) act = 'x';
  if (!act) return;
  if (act !== 'recv') { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (!e.repeat && S.clock.held) S.taps++; walk.keys.delete('shift'); walk.joyRun = false;   // 衝刺中按接球會變成撲救：這一顆不算衝刺
}
