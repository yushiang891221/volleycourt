// ---------------------------------------------------------------- 體驗場邊打邊教（12-23 使用者）
// 「滑桿移動 球到你面前的時候暫停 讓你按接球 要準備舉球時暫停讓你按舉球」「要攻擊的時候會幫你跳起來接近球 讓你按扣球」
// 「這是訪客體驗的那一場」「都學過每個動作一次之後 就讓訪客繼續打完」
//   就在體驗那一場裡教：移動、接球、舉球、扣球各教到成功一次；都會了（或按跳過）就完全放手，照一般 2 對 2 打完
//   還沒學完時，電腦碰到的球由 trialSteer 安排落點（對面打慢球、隊友傳好球），前兩三球就會輪到四個動作
//   暫停＝把 performance.now() 凍住、整格更新都不跑（14-loop.js drawFrame），球、電腦、計時、動作停在同一刻，放開從同一刻接著走
//   扣球（12-27 使用者「什麼時候要助跑按扣 跳起來打」「照這樣做」）：自己跑、自己跳、自己放，見 13-z-spike-teach.js；舉球：自己跑過去、按住、放開，見 13-z-set-teach.js；接球、發球：照比賽的真按法，見 13-z-recv-teach.js
//   攔網（12-23 使用者「攔網沒有暫停讓人知道要按的時機欸」）：放最後教。對面舉球時自動帶到網前對準攻擊手，他一跳起來就停，按了跳起來把球攔回對面落地
//   發球（總機加的）：輪到你發球時亮發球鍵，按一下就過網，不算在「都學過」裡；還在教的期間每次都亮（12-23：第二次沒亮，發不過去就丟一分、攔網晚半分鐘才教到）
var TEACH = null;   // 時鐘 teachClock 在 13-z-spike-teach.js
const TEACH_HIT = ['recv', 'set', 'spike', 'block'], TEACH_BTN = { toss: 'spike', hit: 'spike', end: 'spike', setL: 'set', setR: 'set', aRecv: 'bump', aSet: 'set', aSpike: 'spike', aBlock: 'block' };
const TEACH_ONE = { oneA: '這球自己接　再自己助跑扣', oneB: '這球自己舉　再去網前攔', oneOk: '都做到了　現在開始計分', oneGo: '現在開始計分　邊打邊練' };   // 「打一球」（13-z-one-rally.js）
function teachStart() {
  TEACH = { on: true, clock: teachClock(), done: {}, served: false, srv: 0, sv: null, plan: null, mv: null, v: [0, 0], prompt: '', ace: -1, tries: 1 /* 不停的球每種只試一次，沒做到也往下教（12-30 使用者選的）；檢查會調大 */, moveT: 0, ring: null, lv: [...VM.ai.values()].map((a) => [a, a.lv]) };
  VM.steer = trialSteer; VM.noScore = true; /* 教的球不算分 */ for (const a of VM.ai.values()) a.lv = 4;   // 教的時候電腦要接得到、傳得到；學完換回原本的強度
  const el = document.createElement('div'); el.id = 'teach'; el.className = 'teach'; el.innerHTML = '<div class="tc-dim"></div><div class="tc-joy"><i></i></div><div class="tc-card" role="status" aria-live="polite"></div><button type="button" class="tc-skip">跳過教學<kbd>Enter</kbd></button>';
  $('walk-ui').prepend(el); TEACH.el = el;
  const sk = el.querySelector('.tc-skip'); sk.addEventListener('pointerdown', (e) => e.stopPropagation()); sk.addEventListener('click', (e) => { e.stopPropagation(); teachSkip(); });
  document.documentElement.classList.add('tc-on'); if (window.__gym) window.__gym.teach = TEACH;
}
// ---- 畫面：一句短話＋該按的鍵；暫停時整個變暗、只亮那一顆
function teachUi(k, hold = false) {
  const T = TEACH, id = k ? k + (hold ? '!' : '') : ''; if (!T || T.prompt === id) return; T.prompt = id;
  const root = document.documentElement; root.classList.toggle('tc-hold', hold); if (k) root.dataset.tc = TEACH_BTN[k] || k; else delete root.dataset.tc;
  const card = T.el.querySelector('.tc-card'); card.hidden = !k; if (!k) return;
  const K = VBSettings.values.keys, key = (a) => `<kbd>${esc(VBSettings.keyName(K[a]))}</kbd>`, ph = document.body.classList.contains('touch-ui'), mouse = K.atk ? key('atk') : '<kbd class="long">滑鼠左鍵</kbd>';
  const pc = { move: ['w', 'a', 's', 'd'].map(key).join('') + '走到黃圈', toss: '點一下' + mouse + '　把球拋起來', hit: '球亮了　再點一下' + mouse, end: '換你自己打　' + key(' ') + '跳　' + mouse + '扣球', aRecv: '球來了，你去接　按住' + key('v'), aSet: '你去舉　跑到球下按住' + key('sf') + '，到手上放開', aSpike: '舉給你了　往前跑，' + key(' ') + '跳　' + mouse + '扣', aBlock: '對面要扣了　他一跳就按' + key('b'), ...TEACH_ONE };
  const tp = { move: '用左邊搖桿走到黃圈', toss: '點一下「發球」　把球拋起來', hit: '球亮了　再點一下', end: '換你自己打　按住扣球起跳，放開打出去', aRecv: '球來了，你去接　按住「接球」', aSpike: '舉給你了　往前跑，按住「扣球」跳', aBlock: '對面要扣了　他一跳就按「攔網」', setL: '點一下舉球是快攻　按久變高球', setR: '隊友在右邊　按舉球往右滑', ...TEACH_ONE, tip: '覺得難　到設定打開舉球輔助', ...(setRawOn() ? { setL: '自己跑到球下　按住舉球，球到手上放開', setR: '隊友在右邊　按住舉球往右拖' } : setHoldOld() ? { setL: '按住舉球面向左邊　球到手上放開', setR: '隊友在右邊　按住舉球，再點「背舉」' } : null) };
  card.innerHTML = `<b>${(ph ? tp : pc)[k]}</b>`;
}
function teachRing(show, wx, wz) {   // 沒給位置＝走位教學的固定圈；舉球教學給球會掉到哪
  const T = TEACH; if (!show) { if (T.ring) T.ring.visible = false; return null; }
  if (!T.ring) { T.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 40), new THREE.MeshBasicMaterial({ color: '#F2B705', transparent: true, opacity: 0.95, depthWrite: false, ...FLOOR_PO })); T.ring.rotation.x = -Math.PI / 2; T.ring.renderOrder = 4; scene.add(T.ring); }
  const [x, z] = wx == null ? vmW(vmSide(0) * 4.8, 0) : [wx, wz]; T.ring.position.set(x, 0.03, z); T.ring.visible = true; T.ring.scale.setScalar(1 + 0.08 * Math.sin(performance.now() / 180)); return [x, z];
}
// ---- 學完、跳過以後：下一次發球才開始計分，比分和每個人的數據一起從 0 開始（教到一半那球不算，不然兩邊會對不上）。12-28 使用者「分數跟記分板不合理」
function teachCount() {
  if (!VM.noScore || VM.phase !== 'serve' || !TEACH.skip && !TEACH.served && vmServer() === vmMe()) return;   /* 這一球還要補教發球：也不算 */
  VM.noScore = false; VM.sc = [0, 0];
  Object.assign(MREC, { t0: Date.now(), pf: {}, blkR: {}, last: null, save: null, local: { p: 0, sets: {} }, spk: { k: 0, h: 0 } });
  if (!TEACH.one) vmSay('現在開始計分', 'srv', 2600);   // 「打一球」的字卡自己會說
}
// ---- 學完、跳過
function teachEnd(learned) {
  const T = TEACH; if (!T || !T.on) return; if (T.one) return oneEnd();
  T.on = false; T.skip = !learned; T.plan = null; if (T.skip || T.served) VM.steer = null; T.mv = null; T.sv = null; spkStop(); settStop(); blktStop(); rectStop(); T.clock.go(); teachRing(false); teachUi('');
  for (const [a, lv] of T.lv) if (lv == null) delete a.lv; else a.lv = lv;
  document.documentElement.classList.remove('tc-on'); if (learned || T.quit) VM.freeHit = teachFree;
  if (learned) { T.learned = true; VM.to = TRIAL_RULES.taught; trialStep('taught'); teachUi('end'); T.endAt = performance.now() + 6000; }
}
function teachSkip() { if (TEACH?.on && !TEACH.one) { TEACH.quit = true; trialStep('skip'); } teachEnd(false); }   // 沒教完就打完一場也會走 teachEnd(false)，那不算按跳過
// 12-24 開場 3 分鐘：看新玩家放手後在哪裡走掉（js/trial-steps.js）。第一次自己碰到球（發球不算，那顆鍵還在亮）、打完時是教完的還是按跳過的
function teachFree(id, kind) { if (id === vmMe() && kind !== 'serve') { VM.freeHit = null; trialStep('free'); } }   // 掛在 VM.freeHit（vmOnTouch 會叫）
function teachOver() { const T = TEACH; if (T?.learned) trialStep('doneT'); else if (T?.quit) trialStep('doneS'); }
// ---- 每格一次（drawFrame 一開始）；回傳 true＝暫停中，這一格只畫圖
function teachTick(dt) {
  const T = TEACH; if (!T) return false; teachPace(); teachStuck(); if (SPK || SETT || BLKT || RECT || T.sv) T.had = true;
  if (T.sv) {   /* 發球停在球亮的那一刻：等他再點一下 */
    if (walk.on && VM.on && walk.jserve === T.sv && !T.sv.hit) { walk.yaw = T.yaw; walk.pitch = T.pitch; return true; }
    T.sv = null; teachUi(''); T.clock.go(); return false;
  }
  if (!T.on) {
    T.mv = null; teachCount();
    if (!T.skip && !T.served && VM.phase === 'serve' && !RP.on && vmServer() === vmMe()) { T.endAt = 0; teachServe(dt); return T.clock.held; }   // 四個動作先教完、還沒輪過發球：發球還是教到會
    teachSet(); teachAgain();
    if (T.endAt && (performance.now() > T.endAt || VM.phase === 'over')) { T.endAt = 0; teachUi(''); }
    return false;
  }
  if (SPK) { STA.v = Math.max(STA.v, 0.9); T.mv = null; if (VM.on && VM.phase !== 'over') { if (T.prompt) teachUi(''); if (T.ace > VM.t) teachAce(); if (SPK.hit) SPK.b.blkDone = true; return spkTick(dt); } spkStop(); }   /* 助跑扣球那一顆 */
  if (SETT) {   /* 舉球那一顆 */
    STA.v = Math.max(STA.v, 0.9); T.mv = null; if (!VM.on || VM.phase === 'over') { settStop(); return false; }
    if (T.prompt) teachUi(''); if (T.ace > VM.t) teachAce(); const held = settTick(dt); if (SETT && !held && !SETT.stage && SETT.ph !== 'out') T.mv = settGo(settLeft(), dt); return held;
  }
  if (BLKT) {   /* 攔網那一顆 */
    STA.v = Math.max(STA.v, 0.9); T.mv = null; if (!VM.on || VM.phase === 'over') { blktStop(); return false; }
    if (T.prompt) teachUi(''); const mate = VM.ai.get('aiT'); if (mate) mate.blk = null;   /* 這一顆是你攔：隊友先別上來 */
    const held = blktTick(dt); if (BLKT && !held && !BLKT.stage && ['run', 'wait'].includes(BLKT.ph)) T.mv = blktGo(dt); return held;
  }
  if (RECT) {   /* 接球那一顆 */
    STA.v = Math.max(STA.v, 0.9); T.mv = null; if (!VM.on || VM.phase === 'over') { rectStop(); return false; }
    if (T.prompt) teachUi(''); const mate = VM.ai.get('aiT'); if (mate) mate.reactAt = Math.max(mate.reactAt || 0, VM.t + 0.1);   /* 這一球是你接：隊友先別過來 */
    const held = rectTick(dt); if (RECT && !held && !RECT.stage) T.mv = rectGo(rectLeft(), dt); return held;
  }
  if (T.one) return oneTick();
  if (!T.seen && $('game-loading').hidden) { T.seen = performance.now(); trialStep('start'); }
  T.mv = null;
  if (!VM.on || VM.phase === 'over') { teachEnd(false); return false; }
  if (RP.on) return false;
  STA.v = Math.max(STA.v, 0.9); if (VM.phase === 'dead') teachServer();
  if (T.tip && VM.phase !== 'rally' && performance.now() > (T.whyT || 0)) { T.tip = false; T.tipT = performance.now() + 3500; }   /* 舉球剛教完、輔助是關的：這球落地後說一次在哪裡打開，說完才發球 */
  if (T.tipT > performance.now() && VM.phase !== 'rally') { T.plan = null; teachRing(false); teachUi('tip'); if (VM.phase === 'serve') { VM.serveAt = Math.max(VM.serveAt, VM.t + 0.6); VM.srvDl = performance.now() + 8000; } return T.clock.held; }
  if ((T.endWait || T.blkAll >= 3 + T.tries) && !T.tip && VM.phase !== 'rally' && performance.now() > (T.whyT || 0)) { teachEnd(true); return false; }   // 放在提醒後面：舉球是最後一課時，先說完那句再收尾
  if (VM.phase === 'serve') teachServe(dt); else { teachRing(false); if (VM.phase === 'rally') teachRally(dt); else { T.plan = null; teachUi(''); } }
  return T.clock.held;
}
// 12-30 教的時候少等一點（使用者選的）：吹哨和電腦發球早一點。球飛多快完全沒動
function teachPace() {
  const T = TEACH; if (!VM.noScore || !T.seen || T.one || VM.phase !== 'serve' || T.paceSeq === VM.srvSeq) return;
  T.paceSeq = VM.srvSeq; teachDry(); if ((T.mine || 0) > T.tries) T.served = true; /* 自己發：停的一次、不停的一次，沒打到也往下，不一直叫他重發 */ if (vmServer() === vmMe()) T.mine = (T.mine || 0) + 1;
  VM.whT = Math.min(VM.whT, performance.now() + 1500); VM.srvDl = VM.whT + 8000; VM.serveAt = Math.min(VM.serveAt, VM.t + 2.1);
}
// 連續 4 球都沒輪到要教的（一直站著不動的人，球都發給他，「隊友接、你去舉」永遠等不到）：這一課先過，打球時再提醒
function teachDry() {
  const T = TEACH; T.dry = T.on && !T.had ? (T.dry || 0) + 1 : 0; T.had = false; if (T.dry < 5) return;   // 第一次發球前也算一次，所以是 5
  const k = ['recv', 'set', 'spike', 'block'].find((q) => !T.done[q]); T.dry = 1; if (k) { (T.miss || (T.miss = {}))[k] = 2; teachDone(k, false); }
}
// 12-30 下一球誰發：教的球不算分，就挑最快輪到下一課的人發。以前照誰得分，好手五、六球都自己發，每次多看電腦打 8 秒；
//   剛發完球站在底線後面，也來不及跑去網前攔，那一球白打。自己的發球一樣教兩次（配舉球那兩顆）
function teachServer() {
  const T = TEACH, D = T.done, me = D.recv && !D.set && T.srv < 2 && (T.mine || 0) <= T.tries, mate = D.recv && D.set && D.spike && !D.block;   // 攔網：隊友發，對面接起來就來扣
  VM.srvTeam = me || mate ? 0 : 1; if (VM.srvTeam === 0) VM.srvIdx[0] = me ? 0 : 1;
}
// 不停的那顆沒做到：說哪裡不對、等一下會再提醒，然後往下教；放手以後真的輪到他做那件事時提醒，每種最多兩次
function teachMiss(k, why, done = false) {   // done＝遊戲幫他做成功了：不說「沒關係」
  const T = TEACH, tip = k === 'set' && setRawOn(); (T.miss || (T.miss = {}))[k] = 2; teachDone(k, false);
  T.whyT = performance.now() + (tip ? 1600 : 2400); if (why) spkWord(why, tip ? '' : '沒關係　打球時再提醒你'); else if (!tip) spkWord(done ? '就是這樣' : '沒關係', '打球時再提醒你');   // 舉球輔助關著時，後面馬上會說設定裡可以打開輔助
}
const teachHelped = (k, r) => { const T = TEACH, h = T.helped === k; T.helped = ''; if (h) teachMiss(k, '', r.ok); return h; };   // 停住時是遊戲幫他做的：這一課過去，之後打球時再提醒
const teachTry = (k) => { const T = TEACH; T[k] = (T[k] || 0) + 1; return T[k]; };
function teachAgainAt(tc) {   // 現在輪到他做哪一件沒學會的事
  const M = TEACH.miss, me = vmPos(vmMe()), mate = vmPos('aiT'), b = VM.ball, s = vmSide(0); if (!me || !b || tc.last === vmMe()) return '';
  if (tc.team === 0) return tc.serve ? '' : tc.n === 1 && M.set && !vbSetPhone() /* 手機在 teachSet */ ? 'set' : tc.n === 2 && M.spike ? 'spike' : '';
  if (tc.n === 2 && !tc.serve && M.block && (!mate || Math.abs(me.x) < Math.abs(mate.x) + 0.5)) return 'block';
  const p = M.recv && vmPredL(vmBallL(b), 1); return p && Math.sign(p.x) === s && Math.abs(p.x) < 9.2 && Math.abs(p.z) < 4.7 && (!mate || Math.hypot(p.x - me.x, p.z - me.z) < Math.hypot(p.x - mate.x, p.z - mate.z)) ? 'recv' : '';
}
function teachAgain() {
  const T = TEACH, M = T.miss; if (!M || !T.learned) return;
  const tc = VM.touch, id = VM.phase === 'rally' && !RP.on && tc && tc.team >= 0 ? `${VM.srvSeq}:${tc.team}${tc.n}${tc.last}` : '';
  if (T.agId !== id) { T.agId = id; if (T.ag && T.prompt === T.ag) { T.endAt = 0; teachUi(''); } T.ag = ''; }
  if (!id || T.ag) return; const k = teachAgainAt(tc); if (!k || !(M[k] > 0)) return;
  M[k]--; T.ag = 'a' + k[0].toUpperCase() + k.slice(1); T.endAt = performance.now() + 4000; teachUi(T.ag);
}
// 12-27 使用者「教學裡面要教 不然這樣玩家學不會」：教的時候只教點一下、按久一點；往哪滑放手以後才講（11-y-z-set-hold.js）。12-29 按跳過的人、「打一球」的人也看得到
//   → 放手後前三次隊友傳給你舉時，看隊友在哪一邊講怎麼舉；球舉出去就收
function teachSet() {
  const T = TEACH, tc = VM.touch, mine = (T.learned || T.skip) && VM.phase === 'rally' && !RP.on && tc && tc.team === 0 && tc.n === 1 && !tc.serve && tc.last !== vmMe() && typeof setHoldUse === 'function' && (setHoldUse('set', false) || setHoldOld() || setRawOn());
  if (!mine) { if (T.setOn) { T.setOn = false; if (T.prompt === 'setL' || T.prompt === 'setR') { T.endAt = 0; teachUi(''); } } return; }
  if (T.setOn || (T.setN || 0) >= 3) return;
  const a = vmPos(tc.last), me = vmPos(vmMe()); if (!a || !me) return;
  T.setOn = true; T.setN = (T.setN || 0) + 1; T.endAt = performance.now() + 5000; teachUi((a.z - me.z) * vmSide(0) >= 0 ? 'setL' : 'setR');
}
function teachServe(dt) {
  const T = TEACH, now = performance.now(); T.plan = null;
  if (vmServer() === vmMe()) {
    teachRing(false);
    const s = walk.jserve;
    if (s && !s.hit) {   // 拋起來了：球往下掉就亮「再點一下」；第一次停在打得到的那一刻
      const tf = s.t - JS_REL, down = tf > 0 && s.v0.y < 9.8 * tf, H = vbHand(true); T.mv = [0, 0];
      if (T.srv || s.swung || s.pend) teachUi(down && !s.pend && !s.swung ? 'hit' : '');
      else if (down && !srvGndHigh(s.ball, H)) { s.ball.material = ballHot; T.sv = s; T.yaw = walk.yaw; T.pitch = walk.pitch; T.clock.hold(); teachUi('hit', true); }
      else teachUi('');
      return;
    }
    if (!walk.hold || now < VM.whT) { teachUi(''); return; }
    VM.srvDl = now + 8000; teachUi('toss'); return;   // 等他按，不讀秒
  }
  if (T.done.move) { teachRing(false); teachUi(''); return; }
  // 先走到黃圈，走到了對面才發球；20 秒還沒走到就先打，不再每次發球都等他（12-30：亂按的人一場等了四分鐘）
  const [x, z] = teachRing(true); teachUi('move'); T.moveT += dt;
  if (Math.hypot(walk.x - x, walk.z - z) < 0.75) { T.done.move = true; trialStep('move'); }
  else if (T.moveT > 20) T.done.move = true;
  else { VM.serveAt = Math.max(VM.serveAt, VM.t + 1.2); if (!VM.whDone) VM.whT = Math.max(VM.whT, now + 600); }
}
// ---- 球往哪裡飛：一律用算好的拋物線（T＝球飛幾秒；球的時間比真的慢，見 VB.ts）
function teachFly(b, lx, lz, y, T) {
  const p = b.m.position, [x, z] = vmW(lx, lz); b.v.set((x - p.x) / T, (y - p.y) / T + 4.9 * T, (z - p.z) / T); b.acc = null; b.float = null; b.err = null;
  if (b.lk === 'set') vbMarkSet(b);   // 舉球改了方向：地上的黃圈（扣的人會在那裡）跟著重算，不然留在原本要舉的地方（12-28 使用者「為什麼落點跟打的人位置不一樣」）
}
function teachPlan(kind, b) { TEACH.plan = { kind, b }; walk.recv = null; walk.ohQ = null; if (walk.setAim || walk.setQ) vbManualSetCancel(); walk.chargeArm = null; walk.chargeArmGround = false; }
// 給玩家舉的球（12-28 第 3 項）：隊友一碰到球就出發。第一顆停三次，之後不停；自己舉出去、隊友打得到就算會，沒做到也先往下教
function teachSetBall(b, o) {
  const T = TEACH, s = vmSide(0); T.plan = null; settBall(b, VM.c, s, !T.set && !o);
  settStart(b, { stage: T.set || 0, c: VM.c, sg: s, el: T.el, ring: teachRing, done: teachSetDone, ...o });
}
function teachSetDone(r) {
  const T = TEACH; if (!T || !T.on) return; if (r.ok && r.mate) T.ace = VM.t + 2.5;   // 舉得好：隊友這一扣一定得分
  if (teachHelped('set', r)) return;
  if (!r.stage) { if (r.ok || teachTry('set0') > 1) T.set = 1; return; }   // 停住教的那顆最多兩次
  T.setOk = r.ok; if (r.ok) teachDone('set'); else if (teachTry('setTry') >= T.tries) teachMiss('set', r.why);
}
// 給玩家扣的高球：第一顆停三次、第二顆只亮信號、第三顆什麼都沒有；沒做到也往下教
//   球多高照他要走回起點多遠：看球上去那段走得到；左右照他站的地方，本來就會換
function teachSpikeBall(b, o) {
  const T = TEACH, s = vmSide(0), q = vmPos(vmMe()), lz = clamp(q.z, -2.8, 2.8), d = Math.hypot(q.x - s * SPK_C.x0, q.z - lz);
  spkBall(b, VM.c, s, lz, clamp((SPK_C.jump + SPK_C.run + Math.max(0.66, d / 5.5 + 0.55)) * VB.ts + 0.07, SPK_C.T, 2) /* 再高球就掉太快，照著做也會漏 */); vbMarkSet(b); teachPlan('spike', b);
  spkStart(b, { stage: T.spk || 0, c: VM.c, sg: s, lz, el: T.el, glide: true, done: teachSpikeDone, onHit: () => { T.ace = VM.t + 2.5; }, ...o });
}
function teachSpikeDone(r) {
  const T = TEACH; if (!T || !T.on) return; T.plan = null; if (teachHelped('spike', r)) return; if (r.void && teachTry('spkV') < 2) return;   // 不怪他的那種只讓一次，不會一直重來
  if (!r.stage) { if (r.ok || teachTry('spk0') > 1) T.spk = 1; return; }
  T.spkN = (T.spkN || 0) + 1; T.spkOk = T.spkOk || r.ok; T.spk = r.stage === 1 ? 2 : 1;
  if (T.spkOk && T.spkN >= 2) teachDone('spike'); else if (!T.spkOk && T.spkN >= 2 * T.tries) teachMiss('spike', r.why);   // 沒打好也往下教，不記「學會了」
}
const teachAce = () => { for (const a of VM.ai.values()) if (a.team === 1) { a.reactAt = VM.t + 0.3; a.blk = null; } };   // 剛學會的那一扣：對面來不及反應，一定落地
// vmOnTouch 一進來就叫（12-match-2v2.js）：還沒學完時，把電腦這一下的球改成我們要的
function trialSteer(b, id, kind) {
  const T = TEACH; if (!T || kind === 'block') return;
  if (kind === 'serve' && id === vmMe()) { T.srv++; T.served = T.srv > 1; teachUi(''); teachFly(b, -vmSide(0) * 6.5, 0, BALL_R, 1.7); if (!T.on && T.served) VM.steer = null; }   // 發球：停一次、再不停發過一次就算會
  if (!T.on) return;
  if (BLKT) { if (BLKT.set && !BLKT.shot && vmTeamOf(id) === 1 && ['spike', 'tip', 'hit'].includes(kind)) { blktShot(b); return; } if (BLKT.set || vmTeamOf(id) !== 1) blktDone(false, ''); }   // 他打下去了：這一扣往場中間打
  settTouch(id, kind); rectTouch(id, kind); T.plan = null; if (T.one) return oneSteer(b, id, kind); const me = vmMe(), team = vmTeamOf(id), s = vmSide(team), tc = VM.touch, n = kind === 'serve' ? 0 : tc.team === team && !tc.serve ? tc.n + 1 : 1, D = T.done;
  const toBlock = D.recv && D.set && D.spike && !D.block && (T.blkAll || 0) < 3 + T.tries;   // 前三個都會了：對面好好舉一顆、好好扣一顆給他攔（一直沒攔到就放手，不讓這場拖太久）
  if (id === me) return;
  const over = kind === 'serve' || n >= 3 || kind === 'spike' || kind === 'tip' || kind === 'hit';
  if (team === 0) {
    if (kind === 'serve') teachFly(b, -s * 6.5, 0, BALL_R, 1.7);
    else if (!over && n === 1 && !D.set) {
      if (settFar(VM.c, s) && (T.far || 0) < 3) { T.far = (T.far || 0) + 1; teachFly(b, -s * 6, 0, BALL_R, 1.7); }   // 人還在底線後面（剛發完球）：跑不到，這球不教也不算試過，隊友直接送過去；下一次先幫他走回來再教。最多等三次
      else teachSetBall(b);
    }
    else if (!over && !D.spike) teachSpikeBall(b);
    else if (toBlock && !over && n === 1) teachFly(b, -s * 6, 0, BALL_R, 1.7);   // 等著教攔網：隊友直接送過去，讓對面來扣
    return;
  }
  if (!over) {
    if (toBlock) teachBlockBall(b, n, { stage: T.blk || 0, done: teachBlockDone }); else if (n === 1) teachFly(b, s * 1.9, clamp(vmL(b.m.position.x, b.m.position.z)[1] * 0.4, -1.5, 1.5), 2.4, 1.5);
    return;
  }
  if (TEACH_HIT.every((k) => D[k])) return;
  if (!D.recv) teachRecvBall(b, kind, { stage: T.rcv || 0, done: teachRecvDone }); else teachToMate(b, kind);   // 還沒學接球 → 打給玩家；學過了 → 打給隊友，他才能傳給玩家舉
}
function teachRecvBall(b, kind, o) {
  rectBall(b, VM.c, vmSide(0), kind === 'serve' ? 1.9 : 1.6, vmPos('aiT')?.z ?? 0);
  rectStart(b, { c: VM.c, sg: vmSide(0), el: TEACH.el, ring: teachRing, pass: (q) => teachFly(q, vmSide(0) * 1.9, clamp((vmPos('aiT')?.z ?? 0) * 0.4, -1.5, 1.5), 2.3, 1.5), ...o });
}
function teachToMate(b, kind) {
  //   接下來是玩家舉給 4 號位：別讓他在另一邊的邊線接，不然舉歪一點就追不到（量過：歪 0.6 公尺從全中掉到六成，在中間接就全中）
  const q = vmPos('aiT'), s0 = vmSide(0), far = TEACH.one || !TEACH.done.set ? -1 : -3.4; teachFly(b, s0 * clamp(q.x * s0 - 0.8, 3, 7), s0 * clamp(q.z * s0, far, 3.4), 0.9, kind === 'serve' ? 1.9 : 1.6);
}
// 對面接起來（n＝1）、舉起來（2）：要來攔了
function teachBlockBall(b, n, o) {
  const s = vmSide(1); if (n === 1) {
    teachFly(b, s * 1.9, clamp(vmL(b.m.position.x, b.m.position.z)[1] * 0.4, -1.5, 1.5), 2.4, 1.5);
    blktStart(b, { c: VM.c, sg: vmSide(0), side: 1, att: () => VM.ai.get(VM.poss[1]?.attacker), el: TEACH.el, ring: teachRing, ...o });
  } else { const z = blktSide(VM.c, vmSide(0)); teachFly(b, s * 0.85, z * BLKT_C.side, 3.2, 1.7); if (BLKT) blktSet(z); }
}
// 接球：第一顆停兩次，之後不停；自己按住、傳到網前就算會，沒做到也先往下教
function teachRecvDone(r) {
  const T = TEACH; if (!T || !T.on || teachHelped('recv', r)) return; if (!r.stage) { if (r.ok || teachTry('rcv0') > 1) T.rcv = 1; return; }
  if (r.ok) teachDone('recv'); else if (!r.why && teachTry('rcvV') < 2) return; /* 隊友先碰走了：不怪他，再一顆 */ else if (teachTry('rcvTry') >= T.tries) teachMiss('recv', r.why);
}
// 攔網（12-28 第 4 項）：第一顆停三次，之後不停；自己走到、跳、手移過去碰到球就算會，沒做到也先往下
function teachBlockDone(r) {
  const T = TEACH; if (!T || !T.on) return; T.blkAll = (T.blkAll || 0) + 1; if (r.ok) T.ace = VM.t + 2.5; if (teachHelped('block', r)) return;
  if (!r.stage) { if (r.ok || teachTry('blk0') > 1) T.blk = 1; return; }
  if (r.ok) teachDone('block'); else if (r.shot && teachTry('blkTry') >= T.tries || T.blkAll >= 3 + T.tries) teachMiss('block', r.why);
}
function teachDone(k, step = true) {
  const T = TEACH; T.done[k] = true; if (step) trialStep(k); if (k === 'set' && setRawOn()) T.tip = true;
  if (TEACH_HIT.every((x) => T.done[x])) { T.done.move = true; if (k !== 'recv') T.endWait = true; else teachEnd(true); }   // 最後學的是扣球、攔網：等這球落地再說「換你自己打」
}
// ---- 來回中：輪到的動作自動幫他站好、面向對，時間到就暫停
function teachGo(x, z, t, dt, vmax = 4) {
  const T = TEACH, dx = x - walk.x, dz = z - walk.z, d = Math.hypot(dx, dz), v = d < 0.04 ? 0 : Math.min(vmax, Math.max(1.6, d / Math.max(0.1, t * 0.85)), d * 6, dt > 0 ? d / dt : 0), k = Math.min(1, dt * 12);
  T.v = [T.v[0] + ((d ? dx / d : 0) * v - T.v[0]) * k, T.v[1] + ((d ? dz / d : 0) * v - T.v[1]) * k]; T.mv = T.v;
}
function teachFace(yaw, pitch, dt) { let d = yaw - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const k = Math.min(1, dt * 6); walk.yaw += d * k; walk.pitch += (pitch - walk.pitch) * k; walk.lookT = performance.now(); walk.turn = null; }
function teachRally(dt) {
  const T = TEACH, P = T.plan;
  if (T.ace > VM.t) teachAce();
  if (!P) {
    teachUi(''); const D = T.done, q = vmPos(vmMe()), x = q.x * vmSide(0), k = walk.keys;   // 等著教扣球、舉球：剛發完球還在底線外，球在對面時先幫他走回來（自己有推就聽他的），不然舉起來才走一定來不及
    if ((D.recv || T.rcv || T.far) && !(D.set && D.spike) /* 12-30 有人先學會扣、還沒學舉：也要走回來 */ && !walk.air && x > (D.set ? SPK_C.x0 : 5) + 0.5 && vmL(VM.ball?.m.position.x ?? 0, VM.ball?.m.position.z ?? 0)[0] * vmSide(0) < 0 && !['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((c) => k.has(c)) && Math.hypot(walk.joy.x, walk.joy.y) < 0.3) { const [gx, gz] = vmW(vmSide(0) * (D.set ? SPK_C.x0 : 5), clamp(q.z, -2.8, 2.8)); teachGo(gx, gz, 1, dt); } else T.v = [0, 0];
    return;
  }
  const b = P.b; if (b !== VM.ball || !balls.includes(b) || b.floorHit) T.plan = null;   // 助跑扣球自己管（spkTick）
}
// ---- 按鍵：只有「輪到教的那一下」和暫停時才攔（00-imports-setup.js 最早掛上，比遊戲自己的按鍵先收到）；移動、選單、其他時候照舊
const TEACH_KEY = { v: 'recv', sf: 'set', oh: 'set', ' ': 'jump', b: 'block', atk: 'spike' }, TEACH_ACT = { bump: 'recv', set: 'set', spike: 'spike', block: 'block' };
function teachInput(e) {
  const T = TEACH; if (!T) return;   /* 載入中就點畫面：walk 還沒準備好，先不碰 */ const js = walk.jserve, sv = /^(toss|hit)/.test(T.prompt) || !T.srv && T.on && !!js && !js.hit; if (!(T.on || sv) || !walk.on || VBSettings.isOpen) return;   // sv＝正在教發球
  const tg = e.target && e.target.closest ? e.target : null; let act = '';
  if (e.type === 'keydown') {
    if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return;
    if (e.key === 'Enter' && T.on) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && T.seen && performance.now() - T.seen > 1000) teachSkip(); return; }   // 載入時、剛進場就按到 Enter（開始畫面也用 Enter 按開始）不算跳過
    act = TEACH_KEY[VBSettings.key(e)]; if (!act) return;
  } else if (BLKT || RECT || tg?.closest('#teach')) return;   // 攔網那一顆：空中要拖手，手指不能擋
  else if (tg?.closest('button[data-act]')) act = TEACH_ACT[tg.closest('button[data-act]').dataset.act] || 'x';
  else if (tg?.closest('button, a, input, select, dialog, [role="dialog"]')) return;   // 其他按鈕、選單照舊；空的地方點哪裡都算（小視窗的球場畫面沒有鋪滿整頁）
  else if (e.pointerType === 'mouse') act = e.button === 0 ? 'spike' : 'x';
  else {   // 手指點在亮的鍵旁邊一點也算
    const q = document.documentElement.dataset.tc && document.querySelector(`#vpad button[data-act="${document.documentElement.dataset.tc}"]`)?.getBoundingClientRect();
    if (!q || !q.width || Math.hypot(e.clientX - q.left - q.width / 2, e.clientY - q.top - q.height / 2) > q.width * 0.8) { if (T.clock.held && e.clientX > innerWidth * 0.5) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    act = TEACH_ACT[document.documentElement.dataset.tc];
  }
  if (SPK || SETT || BLKT || RECT || !sv) return;   // 助跑扣球、舉球、攔網、接球：按鍵由 spkInput、settInput、blktInput、rectInput 管
  if (e.pointerType === 'mouse' && !locked()) lockMouse();   // 這一下被教學收走了，平常會順便鎖滑鼠：這裡補（不鎖的話，攔網移手沒反應）
  e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat || act !== 'spike') return;   // 按錯：不算、不扣分，繼續等
  if (walk.hold) { if (emoServeGo() && !js && !walk.air && !walk.sit && vmServeOK() && !vbServeInside()) tossServe(0); }   // 點一下＝原地拋（按多久都一樣）
  else if (js && !js.hit && T.prompt.startsWith('hit')) jumpServeHit('std');
}
