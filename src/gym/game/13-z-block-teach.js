// ---------------------------------------------------------------- 攔網教學：什麼時候攔、對準誰、手往哪邊移（交接/新手教學重做_1227.md 第 4 項；12-28 使用者「要做」）
// 12-27 使用者：「什麼時候要籃網 怎麼轉籃網手」
//   第一顆停三次：對面舉球了 → 自己走到網前對準他 → 他跳了 → 按攔網 → 他往旁邊打 → 手移過去（stage 0）
//   第二顆起不停，只亮信號（stage 1）：自己走到、自己跳、手自己移，碰到球才算會
//   判定就是比賽的攔網（11-volley-control.js vbBlockTest）；這裡只決定對面舉到哪、往哪邊打：一律往場中間打，球過網時離身體 0.75～0.85 公尺（手不移就碰不到，要差 0.65 公尺內）
var BLKT = null;
const BLKT_C = { x: 0.65, side: 1.7, off: [0.85, 0.75], look: 0.3, near: 0.45, aim: 0.34, go: 0.12, slow: 0.12 };   // x 站離網多遠；side 對面從左右哪裡扣；off 球離身體多遠（第一顆、之後）；go 往對的方向拖多少就算做到（約 30 像素），剩下的遊戲幫他移完；aim 移到哪；slow 手開始移以後時間多慢
// 對面這一下舉到哪一邊：離玩家遠的那邊（一定要走），太遠就近的
function blktSide(c, sg) { const [x, z] = toLocalOf(c, walk.x, walk.z), far = z > 0 ? -1 : 1; return Math.hypot(x - sg * BLKT_C.x, far * BLKT_C.side - z) < 4.2 ? far : -far; }
// o：{ stage, c 球場, sg 我這邊, side 對面從哪邊扣, att()＝攻擊手（y 高度、vy）, el 字卡, ring(秀不秀, x, z), done(結果) }；b 還沒舉出來之前（對面剛接起來）也可以先叫，之後 blktSet
function blktStart(b, o) {
  blktStop(); const N = toWorldOf(o.c, 0, 0), A = toWorldOf(o.c, o.sg, 0);
  BLKT = { b, ...o, ph: 'see', clock: teachClock(), net: Math.atan2(A[0] - N[0], A[1] - N[1]), t0: performance.now(), now: 1, wall: 0, at: null, set: false, up: 0, jumped: 0, shot: 0, hit: null, fing: new Map(), d: 9, dir: 0, mv: [0, 0], ui: null };
  blktSet(null); document.documentElement.classList.add('tc-blk');
}
function blktSet(side, lane = side * BLKT_C.side) {   // lane 他從左右哪裡扣（課裡也有正中間）；要站的地方：攻擊手正前面、往場中間 0.25 公尺（才看得到他）
  const S = BLKT; if (side) { S.side = side; S.set = true; S.t0 = performance.now(); } const at = toWorldOf(S.c, S.sg * BLKT_C.x, side ? lane - side * 0.25 : 0); S.at = at;
  const I = toWorldOf(S.c, 0, -S.side), O = toWorldOf(S.c, 0, 0), y = S.net; S.in = [I[0] - O[0], I[1] - O[1]]; S.dir = Math.sign(Math.cos(y) * S.in[0] - Math.sin(y) * S.in[1]) || 1;   // 場中間在畫面的右邊（1）還是左邊（-1）
  S.yaw = S.net + S.dir * 0.22;   // 稍微看向攻擊手
}
function blktStop() { const S = BLKT; if (!S) return; for (const f of S.fing.values()) blktKnob(f); blktUi(''); S.ring(false); BLKT = null; S.clock.go(); document.documentElement.classList.remove('tc-blk'); }
const blktDist = () => Math.hypot(BLKT.at[0] - walk.x, BLKT.at[1] - walk.z);
// 碰到就是攔死（比賽會看運氣：攔死、彈起來、被打手）：剛學會要看得到球被攔回去
const blktKind = (b, kind) => (BLKT && BLKT.b === b ? 'stuff' : kind);
const blktFree = () => !(walk.air || walk.jumpPrep || walk.dive || walk.down > 0 || walk.serve || walk.jserve || walk.emote);
const blktAim = () => (walk.air && walk.air.block ? (walk.blkAim || 0) * BLKT.dir : 0);   // 手往球那邊移了多少
function blktLeft() { const S = BLKT, pr = S.set ? vbPredict(S.b.m.position, S.b.v, 3.2) : null; return pr ? pr.t / (VB.ts || 1) : -1; }   // 還有幾秒他就會打到（真的秒）
// ---- 第一顆的走路：推對方向才走，速度剛好趕上
function blktGo(dt) {
  const S = BLKT, dx = S.at[0] - walk.x, dz = S.at[1] - walk.z, d = Math.hypot(dx, dz), v = S.ph === 'run' ? clamp(d / Math.max(0.15, blktLeft() - 0.9), 1.8, 5) : S.ph === 'wait' ? 2.5 : 0, k = Math.min(1, dt * 12), w = d < 0.03 ? 0 : Math.min(v, d * 8);
  S.mv = [S.mv[0] + ((d ? dx / d : 0) * w - S.mv[0]) * k, S.mv[1] + ((d ? dz / d : 0) * w - S.mv[1]) * k]; return S.mv;
}
// ---- 每格一次；回傳 true＝停住
function blktTick(dt) {
  const S = BLKT; if (!S) return false; const K = S.clock, W = K.real(), wd = Math.min(0.05, S.wall ? (W - S.wall) / 1000 : 0); S.wall = W;
  if (!walk.on || NET.on || walk.sit) { blktStop(); return false; }
  if (K.held) {
    walk.yaw = S.vy; walk.pitch = S.vp; if (!blktDid()) return true;
    blktUi(S.ph === 'slide' ? 'move' : '', S.ph === 'slide'); if (S.ph === 'slide') K.rate(BLKT_C.slow); else K.go(); return false;
  }
  S.now += dt * 1000;   // 遊戲裡過了多久（毫秒）：很慢的機器一格最多走 0.05 秒，用真的時間算會球還沒飛到就說他沒攔到
  if (blktOver() || RP.on) return false; if (S.tut && S.stage && !coarse() && !locked() && !walk.noLock) S.void = true;   // 滑鼠跑出去了：這顆不算
  const a = S.att(), d = (S.d = blktDist()); if (S.set && a && a.y > 0 && !S.up) S.up = S.now;
  if (walk.air && walk.air.block && !S.jumped) S.jumped = S.now; if (S.jumped && !walk.air && !walk.jumpPrep) S.land = true;
  if (S.hit) return false; if (S.shot && blktAim() >= 0.2) S.aimed = true;
  if (S.stage) { if (walk.air?.block) vbBlockHands(dt); /* 剛學：手移快一倍 */ if (S.stage > 1) return false; S.ring(S.set && (S.tut || d > BLKT_C.near) && !S.jumped, ...S.at);   /* 大廳的課：站到了圈也留著，起跳才收（12-30 使用者「沒有那個圈圈」） */   /* 還沒決定從哪邊扣：不畫圈 */ blktSignal(a, d); return false; }
  if (S.ph === 'see') { teachFace(S.net, 0.12, dt); if (!S.set || (performance.now() - S.t0) / 1000 < BLKT_C.look || !blktFree()) { if (S.up) blktDone(false, ''); return false; } if (d < SETT_C.inn) S.ph = 'wait'; else { S.ring(true, ...S.at); blktHold('go'); return true; } }
  if (S.ph === 'run') { if (d < BLKT_C.near * 0.5 || S.up) S.ph = 'wait'; else if (teachOff(S, settPushTo(S.at) || S.help)) { if (d < SETT_C.inn) S.ph = 'wait'; else blktHold('go'); } }
  if (S.ph === 'wait') { S.ring(!!S.tut && !S.up, ...S.at); teachFace(S.yaw, 0.2, dt); if (S.up && a && a.vy <= 3.1) { if (!blktFree() || d > 1.3 || a.vy < -1) blktDone(false, ''); else blktHold('jump'); } }
  if (S.ph === 'air' && S.shot && toLocalOf(S.c, S.b.m.position.x, S.b.m.position.z)[0] * S.sg > -0.4) blktHold('move');   // 飛到網子邊、看得出偏哪邊才停（剛打到就停的話，球還在他手上，跟字說的方向相反）
  if (S.ph === 'slide') {   // 時間很慢：手照真的時間移過去，看得到手碰到球
    // 12-30 使用者真手機「這個卡住了 一直閃」：以前手還沒到就再停住，來回拖會每一格停、放、停、放，手差一點點也不放行 → 開始移了就一定移到底，之後怎麼拖都不退回去
    S.far = Math.max(S.far || 0, BLKT_C.aim, blktAim()); walk.blkAim = S.dir * S.far;
    const need = walk.blkAim - (walk.blkShift || 0), m = 1.6 * wd; walk.blkShift = (walk.blkShift || 0) + clamp(need, -m, m);
    const [lx] = toLocalOf(S.c, S.b.m.position.x, S.b.m.position.z); K.rate(!walk.air ? 1 : (walk.blkShift || 0) * S.dir < BLKT_C.aim - 0.02 && lx * S.sg > -0.25 ? 0.01 : BLKT_C.slow);   // 手還沒到，球先在網子那邊幾乎不動地等
  }
  return K.held;
}
// 滑鼠沒鎖住（還沒點過畫面、剛按過 Esc）：比賽裡移滑鼠沒反應，教的時候手照樣跟著移，不讓他卡在「滑鼠往左」
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('mousemove', (e) => { if (BLKT && !locked() && !coarse() && walk.on && !walk.paused && walk.air?.block) walk.blkAim = clamp((walk.blkAim || 0) + clamp(e.movementX || 0, -120, 120) * 0.003 * VBSettings.values.sensitivity, -0.5, 0.5); });
function blktHold(what) { const S = BLKT; S.ph = what + '?'; S.vy = walk.yaw; S.vp = walk.pitch; S.clock.hold(); blktUi(what, true); }
function blktDid() {   // 停住時：做對了沒
  const S = BLKT; if (S.auto) { if (S.ph === 'jump?' && !walk.air && !walk.jumpPrep) vbJump('block'); if (S.ph === 'move?') walk.blkAim = S.dir * 0.45; }   // 幫他做（13-z-teach-stuck.js）
  if (S.ph === 'go?') { if (!S.auto && !settPushTo(S.at)) return false; S.ph = 'run'; return true; }
  if (S.ph === 'jump?') { if (!walk.air && !walk.jumpPrep && [...S.fing.values()].some((f) => f.act === 'block')) vbJump('block');   // 還沒停住就先按著「攔網」等：也算
    if (!(walk.air?.block || walk.jumpPrep)) return false; if (walk.air) walk.air.y = Math.max(walk.air.y, 0.001);   // 停住剛放開的那一格時間沒有走，高度還是 0 會被當成已經落地
    S.ph = 'air'; return true;
  }
  const a = blktAim(); S.low = Math.min(S.low ?? a, a); if (walk.air && a < BLKT_C.go && a - S.low < BLKT_C.go) return false; S.ph = 'slide'; return true;   // 先拖錯邊的，從錯的那邊往回算
}
// ---- 他打下去那一刻（trialSteer）：球改往場中間打，過網時離玩家的身體 0.75～0.85 公尺
function blktShot(b) {
  const S = BLKT, [px, pz] = toLocalOf(S.c, b.m.position.x, b.m.position.z), [, z] = toLocalOf(S.c, walk.x, walk.z), p = b.m.position, up = walk.air ? walk.air.y : 0;
  const tx = S.sg * 0.12, tz = clamp(z, -3, 3) - S.side * BLKT_C.off[S.stage ? 1 : 0], y = clamp(p.y - 0.05, NETS[state.net].h + 0.25, EYE + up + 0.95), T = clamp(Math.hypot(px - tx, pz - tz) / (S.stage ? 7.5 : 14), 0.06, 0.17), [wx, wz] = toWorldOf(S.c, tx, tz);
  S.vin = b.v.length(); b.v.set((wx - p.x) / T, (y - p.y) / T + 4.9 * T, (wz - p.z) / T); b.acc = null; b.float = null; b.err = null; b.mine = false; S.shot = performance.now(); S.shotAt = S.now; S.sd = blktDist(); if (!S.stage && walk.air) S.clock.rate(0.25);   // 第一顆慢慢飛過來
}
// ---- 第二顆起：不停，該做的時候亮一下
function blktSignal(a, d) { const S = BLKT; blktUi(S.jumped ? (S.land ? '' : 'move') : S.up ? 'jump' : !S.set ? '' : d > BLKT_C.near ? 'go' : 'wait'); }
function blktEvent(name, d, ball) { const S = BLKT; if (!S || name !== 'block' || ball !== S.b || S.hit) return; S.hit = { kind: d.kind, aim: d.aim, t: performance.now() }; S.ph = 'out'; S.clock.go(); blktDone(true, ''); }
function blktOver() {
  const S = BLKT, b = S.b; if (S.shot ? S.now - S.shotAt < 450 && !b.floorHit : balls.includes(b) && !b.floorHit && (!VM.on || VM.phase === 'rally' && VM.ball === b)) return false;
  blktDone(false, !S.shot ? '' : !S.jumped ? (S.sd > 1.3 ? '沒站到他前面' : '要按攔網') : S.sd > 1.3 ? '沒站到他前面' : S.jumped - S.up < -100 || S.land ? '跳太早' : S.jumped - S.up > 450 || S.aimed ? '跳太慢' : '手沒移過去'); return true;
}
function blktDone(ok, why) {
  const S = BLKT, r = { stage: S.stage, void: !!S.void && !ok, ok, why: S.void ? '' : why, shot: !!S.shot, hit: S.hit, late: S.up && S.jumped ? (S.jumped - S.up) / 1000 : null, d: S.sd, aim: walk.blkAim || 0 }, done = S.done; blktStop();
  if (window.__gym) window.__gym.blkt = r; if (r.why) spkWord(r.why); done?.(r);
}
// ---- 畫面：一句短話
function blktUi(k, hold = false) {
  const S = BLKT; if (!S) return; const id = k ? k + (hold ? '!' : '') : ''; if (S.ui === id) return; S.ui = id; if (window.__gym) window.__gym.blktUi = id;
  const ph = vbSetPhone(), root = document.documentElement, card = S.el?.querySelector('.tc-card'); root.classList.toggle('tc-hold', hold);
  const lit = { go: 'move', jump: 'block', move: ph ? 'block' : 'aim' }[k];   // 手機：走路亮搖桿，跳和移手都亮「攔網」
  if (k) { root.dataset.sett = k; if (lit) root.dataset.tc = lit; else delete root.dataset.tc; } else { delete root.dataset.tc; delete root.dataset.sett; }
  if (!card) return; card.hidden = !k; if (!k) return;
  const K = VBSettings.values.keys, key = (a) => `<kbd>${esc(VBSettings.keyName(K[a]))}</kbd>`, e = key('b'), side = S.dir > 0, w = ['w', 'a', 's', 'd'].map(key).join('');
  const pc = { 'go!': `對面要扣了，你去攔　${w}走到黃圈`, 'jump!': `他跳了　按${e}`, 'move!': side ? '手移向球　滑鼠往右' : '手移向球　滑鼠往左', go: '你去攔　走到黃圈', wait: `他一跳就按${e}`, jump: `按${e}`, move: side ? '滑鼠往右' : '滑鼠往左' };
  const tp = { 'go!': '對面要扣了，你去攔　搖桿走到黃圈', 'jump!': '他跳了　按「攔網」', 'move!': side ? '手移向球　按住「攔網」往右滑' : '手移向球　按住「攔網」往左滑', go: '你去攔　走到黃圈', wait: '他一跳就按「攔網」', jump: '按「攔網」', move: side ? '按住「攔網」往右滑' : '按住「攔網」往左滑' };
  card.innerHTML = `<b>${(ph ? tp : pc)[id]}</b>`;
}
// ---- 按鍵（00-imports-setup.js）：第一顆只有「攔網」有用，而且要等停住；空中拖、滑鼠照舊給遊戲
// 手機第一顆：手指從哪裡開始拖都算（按完「攔網」不放直接滑、放開再按任何一顆鍵滑、滑空白處）；搖桿不算，空白處由球場那邊管（09-replay.js）
//   12-30 使用者真手機「還是被鎖住了 要滑畫面才有用 不是滑按鈕」：拇指在鍵上只滑 20 幾像素，以前要 30 才算、鍵也不動 → 在鍵上滑約 10 像素就算、鍵帽跟著手指。
//   iPhone 常常手指還在就收走手指追蹤（17-touch.js FOLLOW），pointermove 不一定來 → 這裡聽 touchmove，收走也照樣有
const BLKT_KEY = 0.012;   // 在鍵上每像素移多少（空白處 0.004）；比賽的「攔網」鍵也用這個（17-touch.js），要改一起變
const blktKey = (t, x, y) => t?.closest?.('#vpad button[data-act]') || (t === renderer.domElement && [...document.querySelectorAll('#vpad button[data-act]')].find((b) => { const q = b.getBoundingClientRect(); return q.width && Math.hypot(x - q.left - q.width / 2, y - q.top - q.height / 2) < q.width / 2 + 26; })) || null;   // 按在鍵外面一圈也算那顆（跟 17-touch.js 的容錯一樣）
function blktKnob(f, dx) { if (dx != null || f.drag) { f.drag = dx != null; for (const k of ['on', 'drag']) f.key?.classList?.toggle(k, f.drag); }   // 跟平常滑按鍵同一個樣子
  if (f.els) for (const el of f.els) { el.style.transition = dx == null ? '' : 'none'; el.style.transform = dx == null ? '' : `translateX(${clamp(dx, -26, 26).toFixed(1)}px)`; } }
function blktTouch(e) {
  const S = BLKT; if (!S || S.stage) return; const F = S.fing;
  for (const c of e.changedTouches) {
    let f = F.get(c.identifier); if (e.type === 'touchend' || e.type === 'touchcancel') { if (f) blktKnob(f); F.delete(c.identifier); continue; }
    if (!f) { const b = blktKey(c.target, c.clientX, c.clientY); if (!b) continue; F.set(c.identifier, (f = { x: c.clientX, x0: c.clientX, act: b.dataset.act, key: b, els: b.querySelectorAll('.tic, .tt') })); }
    f.tg = c.target; blktSlide(f, c.clientX, e.type === 'touchmove');
  }
}
function blktSlide(f, x, mv) {   // 兩種事件都記同一個位置，不會重複算
  const dx = x - f.x; f.x = x; if (!mv || walk.paused || !walk.air?.block) { f.x0 = x; return; }
  walk.blkAim = clamp((walk.blkAim || 0) + dx * BLKT_KEY, -0.5, 0.5); blktKnob(f, x - f.x0);
}
// 安卓 Chrome 手指滑不到 15 像素時不送 touchmove、只送 pointermove → 兩種都收
if (typeof addEventListener === 'function') addEventListener('pointermove', (e) => { const S = BLKT; if (!S || S.stage || e.pointerType !== 'touch') return; for (const f of S.fing.values()) if (f.tg === e.target) { blktSlide(f, e.clientX, true); return; } }, { capture: true, passive: true });
if (typeof addEventListener === 'function') for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(t, blktTouch, { capture: true, passive: true });
function blktInput(e) {
  const S = BLKT; if (!S || S.stage || !walk.on || walk.paused || VBSettings.isOpen || S.ph === 'out' || !(e.type === 'keydown' || e.type === 'pointerdown')) return;
  const tg = e.target && e.target.closest ? e.target : null; let act = '';
  if (e.type === 'keydown') { if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return; act = TEACH_KEY[VBSettings.key(e)] || ''; }
  else if (e.pointerType === 'touch' ? blktKey(tg, e.clientX, e.clientY) : tg?.closest('button[data-act]')) act = TEACH_ACT[(e.pointerType === 'touch' ? blktKey(tg, e.clientX, e.clientY) : tg.closest('button[data-act]')).dataset.act] || 'x';
  else if (e.pointerType === 'mouse' && locked() /* 滑鼠還沒鎖住：讓他點一下鎖回來，不然移不了手 */ && !tg?.closest('button, a, input, select, dialog, [role="dialog"]')) act = 'x';
  if (!act) return; e.preventDefault(); e.stopImmediatePropagation(); if (act === 'block' && S.ph === 'jump?' && !e.repeat) vbJump('block');
}
// ---------------------------------------------------------------- 新手教學的攔網課：對面教練真的助跑、跳起來扣，左、中、右換著來（以前站在箱子上、原地扣；js/tutorial.js 攔網兩步）
const BLKC = { T: 1.7, up: 0.45, vy: 3.6, x: 0.95, back: 3.2, v: 3.3, lanes: [1.7, 0, -1.7, 0] };   // up 離地多久打到球；x 起跳離網；back 從哪裡開始跑
const blkcLane = (C) => BLKC.lanes[(C.blkN || 0) % 4] * C.sg;
function blkcFeed(C, ball, from) {
  const lane = blkcLane(C), side = Math.sign(lane) || ((C.blkN || 0) % 4 === 1 ? 1 : -1), cp = C.world(-0.85, lane, 3.2), T = BLKC.T, v = cp.sub(from).multiplyScalar(1 / T); v.y += 4.9 * T;
  vbLaunch(ball, from, v, 'set'); C.hop = { y: 0, vy: 0, t: 0 }; C.toss = { ball, block: true };
  blktStart(ball, { stage: C.atkHelp >= 2 ? 0 : C.index, tut: true, c: C.court, sg: C.sg, el: spkEl(), att: () => C.hop, done: (r) => C.atkDone(r),
    ring: (on, x, z) => { if (!C.ring) return; C.ring.visible = !!on; if (on) C.ring.position.set(x, 0.035, z); } }); blktSet(side, lane);
}
function blktMv(dt) { return !BLKT.stage && !walk.air && (BLKT.ph === 'run' || BLKT.ph === 'wait') ? blktGo(dt) : null; }
function blkcFrame(C, now) {   // 每格：教練走回起點 → 球快到了助跑 → 跳 → 扣
  const av = C.hitters[0], h = C.hop, p = av.g.position, dt = Math.min(0.05, (now - (C.blkT || now)) / 1000), t = C.toss?.block && BLKT ? blktLeft() : -1; C.blkT = now;
  const lane = blkcLane(C), up = t >= 0 && t <= BLKC.up || h.t > 0, run = t >= 0 && t < BLKC.up + (BLKC.back - BLKC.x) / BLKC.v, to = C.world(-(up || run || C.toss?.block && t < 0 ? BLKC.x : BLKC.back), lane);
  if (up) { h.t += dt; h.y = BLKC.vy * h.t - 4.9 * h.t * h.t; h.vy = BLKC.vy - 9.8 * h.t; if (h.y <= 0 && h.t > 0.1) C.hop = { y: 0, vy: 0, t: 0 }; }
  const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), v = up || now < C.hitUntil ? 0 : Math.min(BLKC.v, d * 8); if (d > 0.01) { p.x += dx / d * Math.min(d, v * dt); p.z += dz / d * Math.min(d, v * dt); } p.y = Math.max(0, C.hop.y);
  const n = C.world(1, 0).sub(C.world(0, 0)); av.g.rotation.y = Math.atan2(n.x, n.z);
  const b = C.toss?.ball; if (b && b.v.y < 0 && b.m.position.y <= 3.2) { vbLaunch(b, b.m.position.clone(), b.v.clone(), 'spike'); if (BLKT) blktShot(b); C.toss = null; C.hitUntil = now + 450; }
  avDrive(av, now < C.hitUntil ? AVP.spikeHit : p.y > 0 ? AVP.airUp : run && d < 0.5 ? AVP.approach : AVP.ready, 0.5, v, p.y > 0);
}
