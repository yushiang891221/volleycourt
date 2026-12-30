// ---------------------------------------------------------------- 助跑扣球教學：第一場（13-z-trial-teach.js）和新手教學的攻擊段（13-match-6v6.js TUT_COACH）用同一套
// 12-27 使用者：「玩完一趟 不用很強 至少要知道…什麼時候要助跑按扣 跳起來打」「照這樣做」（交接/新手教學重做_1227.md 第 1 項）
//   同一顆高球：先慢動作看球上去 → 停「該跑了」→ 停「該跳了」→ 停「該放開了」，每次自己做對才繼續（stage 0）；
//   第二顆不停，只亮信號（stage 1）；第三顆什麼都沒有（stage 2）。遊戲不代跑、不代跳、不代打
//   在遊戲裡量的（2 對 2 高球、離網 4 公尺）：平常跑 0.8 秒、球到之前 0.58 秒按跳、離地 0.33 秒（金色）放開 → 手高 3.58 公尺、時速 80。
//   起跳提早到 0.7 秒就掉到最低的 60、晚到 0.4 秒打不到；衝刺只要跑 0.4 秒，太早跑會衝過頭
//   停時間、慢動作只能用在自己這台打的教學：連線時 rate() 一律是 1（NET.on）
var SPK = null, SPK_RUN = false;   // SPK_RUN＝上一顆是不是用衝刺（手機搖桿推到底常常是衝刺 → 下一顆的信號晚一點亮）
var GCLK = null;
const SPK_C = { x0: 4, take: 1.8, tx: 1, ty: 2.95, y: 3.4, T: 1.5, jump: 0.58, run: 0.8, dash: 0.42, gold: 0.312 /* 剛變金色；再晚一點主攻、接應會變紫色，字就對不上 */, react: 0.27, minRun: 1.5, minV: 1.8, minH: 3.4 };
// 遊戲的時鐘：可以停（rate 0）、可以慢；之後永遠從停的那一刻接著走
function teachClock() {
  if (GCLK) return GCLK;
  const P = performance, real = P.now.bind(P); let b = real(), a = b, r = 1; const virt = (t) => (NET.on ? t : a + (t - b) * r);   // 連線時一定是真的時間，教學停過多久都不留
  P.now = () => virt(real());
  try {   // 按鍵事件自己的時間也跟著退，免得按鍵紀錄（17-touch.js）以為每一下都晚到
    const d = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
    if (d && d.get && d.configurable) Object.defineProperty(Event.prototype, 'timeStamp', { ...d, get() { const t = d.get.call(this); return t > 0 ? Math.min(virt(Math.max(t, b)), P.now()) : t; } });
  } catch (e) { /* 改不了就算了，只影響紀錄 */ }
  const rate = (k) => { if (NET.on) k = 1; if (k === r) return; const n = real(); a = virt(n); b = n; r = k; };
  return (GCLK = { real, get held() { return r === 0; }, rate, hold() { rate(0); }, go() { rate(1); } });
}
// 走到一半手鬆了：停 0.25 秒才再停住。12-30 使用者真手機「一直閃」：搖桿推在邊緣時一格算有推、一格算沒有，畫面會停、放、停、放
function teachOff(S, on) { const W = S.clock.real(); if (on) { S.offT = 0; return false; } if (!S.offT) S.offT = W; if (W - S.offT < 250) return false; S.offT = 0; return true; }
// ---- 開始教一顆：球已經舉出去（spkBall 算好路線）。o：{ stage, c 球場, sg 我這邊, lz 左右位置, el 字卡放哪, glide 幫忙走回起點, done(結果) }
function spkBall(b, c, sg, lz, T) {
  const p = b.m.position, [x, z] = toWorldOf(c, sg * SPK_C.tx, lz); b.v.set((x - p.x) / T, (SPK_C.ty - p.y) / T + 4.9 * T, (z - p.z) / T); b.acc = null; b.float = null; b.err = null; return b.v;
}
function spkStart(b, o) {
  spkStop(); const N = toWorldOf(o.c, 0, o.lz), A = toWorldOf(o.c, o.sg, o.lz);
  SPK = { b, ...o, ph: 'watch', clock: teachClock(), net: [N[0] - A[0], N[1] - A[1]], face: Math.atan2(A[0] - N[0], A[1] - N[1]), from: null, tRun: null, jump: null, hit: null, over: false, let: false, re: false, rel: false, want: false, dash: false, mv: [0, 0], ui: null };
  b.mine = false; walk.recv = null; walk.ohQ = null; if (walk.setAim || walk.setQ) vbManualSetCancel();
  document.documentElement.classList.add('tc-spk'); if (!SPK.stage) SPK.clock.rate(0.5);   // 慢動作看球上去
}
function spkStop() { const S = SPK; if (!S) return; spkUi(''); SPK = null; S.clock.go(); if (!S.tut) document.documentElement.classList.remove('tc-spk'); }
const spkL = () => { const [x, z] = toLocalOf(SPK.c, walk.x, walk.z); return [x * SPK.sg, z]; };   // 我在哪：離網幾公尺、左右
const spkLeft = () => { const pr = SPK.hit ? null : vbPredict(SPK.b.m.position, SPK.b.v, SPK_C.y); return pr ? pr.t : -1; };   // 球再幾秒掉到打得到的高度
const spkPitch = () => { const p = SPK.b.m.position; return Math.max(0.1, vbFramePitch(p, Math.hypot(p.x - walk.x, p.z - walk.z), 'atk')); };   // 抬頭看球：該跳的那一刻球要在畫面裡
const spkPhone = () => document.body.classList.contains('touch-ui');
// 玩家現在是不是往網子推（停住時走路那段沒在跑，自己算；方向照畫面，跟 05-walk.js 一樣）
function spkFwd() {
  const k = walk.keys, on = (...q) => (q.some((x) => k.has(x)) ? 1 : 0), f = on('w', 'arrowup') - on('s', 'arrowdown') - walk.joy.y, s = on('d', 'arrowright') - on('a', 'arrowleft') + walk.joy.x, m = Math.hypot(f, s); if (m < 0.3) return 0;
  const y = typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw; return ((-Math.sin(y) * f + Math.cos(y) * s) * SPK.net[0] + (-Math.cos(y) * f - Math.sin(y) * s) * SPK.net[1]) / m;
}
const spkArm = () => !!(walk.charge || walk.chargeArm || SPK.atk);   // 左鍵（扣）按著
// ---- 走路那段來問：要不要改速度（05-walk.js）。只有兩種：看球時站好、第一顆跑的時候配速（剛好跑到起跳點）；沒推就不會動
function spkMv() {
  const S = SPK; if (!S || walk.air) return null; const [lx, lz] = spkL(), t = spkLeft();
  if (S.ph === 'watch' && (S.glide || !S.stage) && (!S.stage || !spkFwd())) {   // 回起點（第一場接完球站的地方不一定）；第二顆起自己有推就聽他的
    const [x, z] = toWorldOf(S.c, S.sg * SPK_C.x0, S.lz), dx = x - walk.x, dz = z - walk.z, d = Math.hypot(dx, dz), v = d < 0.05 || !S.glide ? 0 : Math.min(5.5, d * 8);
    const k = 1 - 0.75 ** ((S.dt || 1 / 60) * 60); S.mv = [S.mv[0] + ((d ? dx / d : 0) * v - S.mv[0]) * k, S.mv[1] + ((d ? dz / d : 0) * v - S.mv[1]) * k];   // 12-28 照時間加速（60 張跟以前一樣）：以前每張加一次，掉到 20 張以下會衝過起點約四分之一，跑起來就太靠網、打不到
    return v || !S.stage ? S.mv : null;
  }
  if (S.stage || (S.ph !== 'run' && S.ph !== 'up')) return null;
  if (S.ph === 'up') return S.mv;   // 起跳前搖那 0.1 秒
  const [x, z] = toWorldOf(S.c, S.sg * SPK_C.take, S.lz), dx = x - walk.x, dz = z - walk.z, d = Math.hypot(dx, dz) || 1, v = clamp(d / Math.max(0.08, t - SPK_C.jump), 2.2, 4.9); return (S.mv = lx < SPK_C.take ? [S.net[0] * 2.2, S.net[1] * 2.2] : [dx / d * v, dz / d * v]);
}
// ---- 每格一次（第一場：teachTick；練習：14-loop.js drawFrame 一開始）；回傳 true＝停住，這一格只畫圖
function spkTick(dt) {
  const S = SPK; if (!S) return false; const K = S.clock, b = S.b; S.dt = dt;
  if (!walk.on || NET.on || walk.sit) { spkStop(); return false; }
  if (K.held) {
    walk.yaw = S.yaw; walk.pitch = S.pitch; if (!spkDid()) return true;
    spkUi(''); K.rate(S.ph === 'up' || S.ph === 'air' ? 0.6 : 1); return false;
  }
  const [lx, lz] = spkL(), [bx] = toLocalOf(S.c, b.m.position.x, b.m.position.z), t = spkLeft() - dt / 2;
  if (VB.setSpot && VB.setSpot.b === b && !S.hit) VB.setSpot.until = Math.max(VB.setSpot.until, performance.now() + 1500);   // 起跳時往球修正：機器慢時球飛比較久，不能先過期
  if (S.hit && bx * S.sg < 0) S.over = true;
  if (walk.charge) S.chg = true;
  if (walk.swing && !S.swung) { const p = vbPredict(b.m.position, b.v, SPK_C.y) || b.m.position, q = toLocalOf(S.c, p.x, p.z); S.swung = [lx - q[0] * S.sg, lz - q[1], t]; }   // 揮臂那一刻：我離球前後（正＝在球後面）、左右、球還有幾秒到
  if (spkOver(t) || RP.on) return false;   // 球落地那一刻就算，不等精華播完
  if (!S.hit && !coarse() && S.stage && S.tut && !locked() && !walk.noLock) S.void = true;   // 滑鼠跑出去了：這顆不算
  if (!walk.air && !walk.jumpPrep) {   // 自己跑了多遠：停下來就重新算
    const v = walk.vel ? walk.vel[0] * S.net[0] + walk.vel[1] * S.net[1] : 0;
    if (S.stage && S.glide && S.ph === 'watch' && !spkFwd()) S.from = S.tRun = null;   // 遊戲幫忙走回起點：不算他自己跑（12-28 以前會怪他太早跑）
    else if (v > 0.8) { if (S.from == null) { S.from = lx; S.tRun = t; } if (walk.keys.has('shift') || walk.joyRun) S.dash = true; } else if (v < 0.3) S.from = null;
  }
  if (S.stage) { if (S.glide && S.ph === 'watch' && !spkFwd()) teachFace(S.face, spkPitch(), dt);   /* 第一場：剛教完舉球還側著身，看球上去時轉回面向網子（自己一推就不轉） */ spkSignal(t); return false; }
  // 第一顆：停三次
  if (!S.hit) teachFace(S.face, spkPitch(), dt);
  if (S.ph === 'watch') { if (t <= SPK_C.jump + SPK_C.run) spkHold('run'); }
  else if (S.ph === 'run') { if (t <= SPK_C.jump) spkHold('jump'); else if (teachOff(S, spkFwd() >= 0.3 || S.help)) spkHold('run'); }
  else if (S.ph === 'up' || S.ph === 'air') {
    if (walk.swing && !S.sw) { walk.swing = null; S.let = true; }   // 太早放：蓄力接著走，等一下停住讓他重按
    if (walk.air) {
      S.ph = 'air'; S.ct = (S.ct || 0) + dt; if (!walk.charge) { S.let = !spkArm() || S.let; vbChargeStart('jump'); if (walk.charge) walk.charge.t = Math.min(S.ct, SPK_C.gold); }
      spkMagnet(t); if (walk.charge && walk.charge.t >= SPK_C.gold - 0.01) { walk.charge.t = SPK_C.gold; vbChgHud(); spkHold(S.let ? 're' : 'rel'); }
    } else if (!walk.jumpPrep && S.ph === 'air') S.ph = 'swing';
  } else if (S.ph === 'swing' && walk.air && !S.hit) spkMagnet(t);
  return K.held;
}
function spkMagnet(t) {   // 第一顆：空中慢慢靠到球後面（只有停三次的那顆；之後靠自己跑到）
  const a = walk.air, S = SPK, pr = vbPredict(S.b.m.position, S.b.v, SPK_C.y) || S.b.m.position, fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), dx = pr.x - fx * 0.35 + fz * 0.12 - walk.x, dz = pr.z - fz * 0.35 - fx * 0.12 - walk.z, k = Math.max(0.06, t), m = Math.hypot(dx, dz) / k, c = m > 4 ? 4 / m : 1;
  a.vx = dx / k * c; a.vz = dz / k * c;
}
function spkHold(what) { const S = SPK; S.ph = what === 'run' ? 'run?' : what === 'jump' ? 'jump?' : 'rel?'; S.yaw = walk.yaw; S.pitch = walk.pitch; S.rel = false; S.want = false; S.clock.hold(); spkUi(what, true); }
function spkDid() {   // 停住時：做對了沒
  const S = SPK;
  if (S.ph === 'run?') {
    if (!S.auto && (spkFwd() < 0.3 || (!spkPhone() && !spkArm()))) return false;   // auto＝幫他做（13-z-teach-stuck.js）
    if (!spkPhone() && !walk.chargeArm) { walk.chargeArm = 'jump'; walk.chargeArmGround = true; }
    S.ph = 'run'; return true;
  }
  if (S.ph === 'jump?') {   // 方向和跳都要：先按跳再推方向也算
    if (walk.jumpPrep) { walk.jumpPrep = null; S.want = true; }
    if (!S.auto && (!S.want || spkFwd() < 0.3)) return false;
    vbJump('attack', true); if (!walk.jumpPrep) return false; S.let = !spkArm(); S.ph = 'up'; return true;
  }
  if (S.auto) S.let = S.rel = true;
  if (!S.let && walk.swing) { S.ph = 'swing'; S.sw = true; return true; }
  if (!S.let && !walk.charge) { S.let = true; spkUi('re', true); }   // 手機系統打斷：不算失敗，重按
  if (S.let && !walk.charge) { walk.swing = null; vbChargeStart('jump'); if (walk.charge) walk.charge.t = SPK_C.gold; }
  if (S.let && S.rel) { S.ph = 'swing'; S.sw = true; vbChargeRelease(); return true; }
  return false;
}
// ---- 第二顆：不停，到該做的時候亮一下（早 0.27 秒亮：看到之後 0.1～0.4 秒按都打得到）
function spkSignal(t) {
  const S = SPK; if (S.ph === 'watch' && S.glide && t <= SPK_C.jump + SPK_C.run + SPK_C.react) { S.ph = 'go'; S.far = spkL()[0] > SPK_C.x0 + 0.8; }   // 該跑了還沒走回來：這顆沒打好不怪他、不算
  if (S.stage !== 1) return;
  const run = SPK_RUN ? SPK_C.dash : SPK_C.run;
  spkUi(S.hit || walk.swing ? '' : walk.air || walk.jumpPrep ? 'rel' : S.jump || t < 0.3 ? '' : t <= SPK_C.jump + SPK_C.react ? 'jump' : t <= SPK_C.jump + run + SPK_C.react ? 'run' : '');
}
// ---- 遊戲的事件（tutEv）
function spkEvent(name, d, ball) {
  const S = SPK; if (name === 'atk' && !(S && !S.stage) /* 停下來教的那顆不算 */ && d.air && !d.tip && d.hh >= SPK_C.minH && typeof spikedYet === 'function' && !spikedYet.on) spikedYet(true); if (!S) return;
  if (name === 'jump' && !d.block) { const v = walk.vel || [0, 0], [lx] = spkL(); S.jump = { t: spkLeft() + 0.1, v: v[0] * S.net[0] + v[1] * S.net[1], run: S.from == null ? 0 : S.from - lx, tRun: S.tRun }; if (S.from != null) SPK_RUN = S.dash; }
  else if (name === 'atk' && ball === S.b && !S.hit) { S.hit = { hh: d.hh || 0, tip: !!d.tip, air: !!d.air, zone: d.zone, km: d.km || 0 }; spkUi(''); S.clock.go(); S.onHit?.(ball); }
}
// ---- 有助跑、有跳、有放，還是沒打到：放得太晚才說太晚，不然就是站的地方不對（剛好的是在球後面約半公尺）
function spkMiss([fb, lr, t]) {
  if (Math.abs(lr) > 0.6) return '沒對準球'; if (fb >= 0 && fb <= 1.1 && t < 0.08) return '太晚放開';
  return Math.abs(lr) > Math.abs(fb - 0.5) ? '沒對準球' : fb < 0.5 ? '太早跑' : '沒助跑';
}
// ---- 這顆結束了沒、有沒有做到
function spkOver(t) {
  const S = SPK, b = S.b, f = b.floorHit, tc = VM.on ? VM.touch : null, other = VM.on && (tc.team === 1 || VM.phase !== 'rally' || VM.ball !== b);
  if (!(f || !balls.includes(b) || b.m.position.y < 0.25 || b.rest > 0.3 || other || (!S.hit && b.mine))) return false;
  const J = S.jump, H = S.hit; let p = null; if (f) p = toLocalOf(S.c, f[0], f[1]);
  const inside = S.over && (p ? p[0] * S.sg < 0 && Math.abs(p[0]) <= 9.1 && Math.abs(p[1]) <= 4.6 : tc?.team === 1 || !b.floorHit);
  const early = J && J.tRun != null && J.tRun > SPK_C.jump + (S.dash ? SPK_C.dash : SPK_C.run) + 0.35, ran = J && J.run >= SPK_C.minRun && J.v >= SPK_C.minV;
  let why = '';
  if (!H) why = !J ? (S.tRun == null ? '沒助跑' : '跳太晚') : J.t > 0.85 ? '跳太早' : J.t < 0.42 ? '跳太晚' : early ? '太早跑' : !ran ? '沒助跑' : !S.swung ? (S.chg ? '太晚放開' : '要按住') : spkMiss(S.swung);
  else if (H.tip) why = '要按住'; else if (!H.air || !J) why = '沒助跑'; else if (!ran) why = early ? '太早跑' : '沒助跑';
  else if (H.hh < SPK_C.minH) why = J.t > 0.7 ? '跳太早' : '跳太晚'; else if (!S.over) why = '掛網'; else if (!inside) why = '出界';
  const r = { stage: S.stage, void: !!S.void || (!!S.far && !!why), ok: S.stage ? !why : !!(H && S.over), why: S.void || S.far || (!S.stage && H && S.over) ? '' : why, J, H, sw: S.swung }, done = S.done; spkStop();
  if (window.__gym) window.__gym.spk = r; if (r.why) spkWord(r.why); done?.(r); return true;
}
// ---- 畫面：一句短話。停住時整個變暗；第二顆只剩信號
function spkUi(k, hold = false) {
  const S = SPK; if (!S) return; const id = k ? k + (hold ? '!' : '') : ''; if (S.ui === id) return; S.ui = id; if (window.__gym) window.__gym.spkUi = id;
  const ph = spkPhone(), root = document.documentElement, card = S.el?.querySelector('.tc-card'); root.classList.toggle('tc-hold', hold);
  if (k) root.dataset.tc = k === 'run' && ph ? 'move' : 'spike'; else delete root.dataset.tc;
  if (!card) return; card.hidden = !k; if (!k) return;
  const K = VBSettings.values.keys, key = (a) => `<kbd>${esc(VBSettings.keyName(K[a]))}</kbd>`, m = K.atk ? key('atk') : '<kbd class="long">滑鼠左鍵</kbd>';
  const pc = { 'run!': `按住${m}　${key('w')}往前跑`, 'jump!': `${key('w')}不放　按${key(' ')}跳`, 'rel!': `變金色了　放開${m}`, 're!': `再按住${m}　放開`, run: `按住${m}　${key('w')}往前跑`, jump: `${key(' ')}　跳`, rel: '變金色就放開' };
  const tp = { 'run!': '搖桿往前推', 'jump!': '搖桿不放　按住「扣球」', 'rel!': '變金色了　放開', 're!': '再按一次「扣球」　放開', run: '跑', jump: '按住「扣球」', rel: '變金色就放開' };
  card.innerHTML = `<b>${(ph ? tp : pc)[id]}</b>`;
}
function spkEl() {   // 練習模式用的字卡（第一場用教學自己的）
  let el = $('teach'); if (el) return el; el = document.createElement('div'); el.id = 'teach'; el.className = 'teach'; el.innerHTML = '<div class="tc-dim"></div><div class="tc-joy"><i></i></div><div class="tc-card" role="status" aria-live="polite" hidden></div>'; $('walk-ui').prepend(el); return el;
}
let spkWordT = 0;
function spkWord(t, more = '') {   // 沒打好只說一個詞；more＝下面一行小字（不再重教時，說等一下會再提醒）
  const p = $('teach') || spkEl(); let el = p.querySelector('.tc-why'); if (!el) { el = document.createElement('div'); el.className = 'tc-why'; p.append(el); }
  el.textContent = t; if (more) { const s = document.createElement('small'); s.textContent = more; el.append(s); }
  el.hidden = false; clearTimeout(spkWordT); spkWordT = setTimeout(() => { el.hidden = true; }, more ? 2400 : 1600);
}
// ---- 按鍵（00-imports-setup.js 最早掛上，比遊戲先收到）。第一顆：還沒停到「該跳了」之前，跳、扣都不算，免得一按就跳走
function spkInput(e) {
  const S = SPK; if (!S || !walk.on || walk.paused || VBSettings.isOpen) return; const tg = e.target && e.target.closest ? e.target : null; let act = '';
  if (e.type === 'keydown' || e.type === 'keyup') { if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return; const k = VBSettings.key(e); act = k === 'atk' ? 'atk' : k === ' ' ? 'jump' : ['v', 'sf', 'oh', 'b'].includes(k) ? 'x' : ''; }
  else if (e.pointerType === 'mouse') act = tg?.closest('button, a, input, select, dialog, [role="dialog"]') ? '' : e.button === 0 ? 'atk' : e.button === 2 ? 'x' : '';
  else {
    if (e.type !== 'pointerdown') act = e.pointerId === S.pid ? 'tap' : '';
    else {
      const b = tg?.closest('button[data-act]')?.dataset.act, q = document.querySelector('#vpad button[data-act="spike"]')?.getBoundingClientRect();   // 點在「扣」旁邊一點也算
      act = b === 'spike' || (!b && !tg?.closest('button, a, input, select, dialog, [role="dialog"]') && q?.width && Math.hypot(e.clientX - q.left - q.width / 2, e.clientY - q.top - q.height / 2) < q.width * 0.8) ? 'tap' : b ? 'x' : ''; if (act === 'tap') S.pid = e.pointerId;
    }
  }
  if (!act) return; const down = e.type === 'keydown' || e.type === 'pointerdown', eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.type === 'pointercancel') { S.atk = false; if (S.re) { S.re = false; eat(); } else if (S.stage) S.void = true; return; }   // 手指被系統收走：重來，不算失敗
  if (act === 'atk' || act === 'tap') S.atk = down;
  if (S.stage) { if (act === 'atk' && e.type === 'pointerdown' && !locked() && !walk.air) { walk.chargeArm = 'jump'; walk.chargeArmGround = true; } return; }   // 滑鼠還沒鎖定（剛按過 Esc）：平常這一下只拿去鎖滑鼠，教這一球時也算按住
  if (!down) { if (S.re && act !== 'jump') { S.re = false; S.rel = true; eat(); } return; }
  if (act === 'x') { eat(); return; }
  if (S.ph === 'rel?' && S.let && act !== 'jump') { if (!e.repeat) S.re = true; eat(); return; }
  if (act === 'atk' && ['watch', 'run?', 'run', 'jump?'].includes(S.ph)) return;   // 電腦：左鍵先按著，起跳那一刻自己開始蓄力
  if (act !== 'atk' && S.ph === 'jump?') return;
  eat();
}
