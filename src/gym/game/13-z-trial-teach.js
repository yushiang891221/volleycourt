// ---------------------------------------------------------------- 體驗場邊打邊教（12-23 使用者）
// 「滑桿移動 球到你面前的時候暫停 讓你按接球 要準備舉球時暫停讓你按舉球」「要攻擊的時候會幫你跳起來接近球 讓你按扣球」
// 「這是訪客體驗的那一場」「都學過每個動作一次之後 就讓訪客繼續打完」
//   就在體驗那一場裡教：移動、接球、舉球、扣球各教到成功一次；都會了（或按跳過）就完全放手，照一般 2 對 2 打完
//   還沒學完時，電腦碰到的球由 trialSteer 安排落點（對面打慢球、隊友傳好球），前兩三球就會輪到四個動作
//   暫停＝把 performance.now() 凍住、整格更新都不跑（14-loop.js drawFrame），球、電腦、計時、動作停在同一刻，放開從同一刻接著走
//   扣球（12-27 使用者「什麼時候要助跑按扣 跳起來打」「照這樣做」）：自己跑、自己跳、自己放，見 13-z-spike-teach.js；舉球：自己跑過去、按住、放開，見 13-z-set-teach.js；接球、攔網照下面的
//   按下去一定成功：球路直接算好送出去，只看「有沒有按」，不看按多久，所以 iPhone 按住中途斷掉也沒關係
//   攔網（12-23 使用者「攔網沒有暫停讓人知道要按的時機欸」）：放最後教。對面舉球時自動帶到網前對準攻擊手，他一跳起來就停，按了跳起來把球攔回對面落地
//   發球（總機加的）：輪到你發球時亮發球鍵，按一下就過網，不算在「都學過」裡；還在教的期間每次都亮（12-23：第二次沒亮，發不過去就丟一分、攔網晚半分鐘才教到）
var TEACH = null;   // 時鐘 teachClock 在 13-z-spike-teach.js
const TEACH_HIT = ['recv', 'set', 'spike', 'block'], TEACH_BTN = { recv: 'bump', set: 'set', spike: 'spike', block: 'block', serve: 'spike', end: 'spike', setL: 'set', setR: 'set' };
function teachStart() {
  TEACH = { on: true, clock: teachClock(), done: {}, served: false, plan: null, mv: null, v: [0, 0], prompt: '', ace: -1, moveT: 0, moveSeq: -1, ring: null, lv: [...VM.ai.values()].map((a) => [a, a.lv]) };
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
  const pc = { move: ['w', 'a', 's', 'd'].map(key).join('') + '走到黃圈', recv: key('v') + '接球', spike: mouse + '扣球', block: '對面跳起來，按' + key('b') + '攔網', serve: mouse + '發球', end: '換你自己打　' + key(' ') + '跳　' + mouse + '扣球' };
  const tp = { move: '用左邊搖桿走到黃圈', recv: '按亮的鍵　接球', spike: '按亮的鍵　扣球', block: '對面跳起來，按亮的鍵　攔網', serve: '按亮的鍵　發球', end: '換你自己打　按住扣球起跳，放開打出去', setL: '按住舉球面向左邊　球到手上放開', setR: '隊友在右邊　按住舉球，再點「背舉」' };
  card.innerHTML = `<b>${(ph ? tp : pc)[k]}</b>`;
}
function teachRing(show, wx, wz) {   // 沒給位置＝走位教學的固定圈；舉球教學給球會掉到哪
  const T = TEACH; if (!show) { if (T.ring) T.ring.visible = false; return null; }
  if (!T.ring) { T.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 40), new THREE.MeshBasicMaterial({ color: '#F2B705', transparent: true, opacity: 0.95, depthWrite: false, ...FLOOR_PO })); T.ring.rotation.x = -Math.PI / 2; T.ring.renderOrder = 4; scene.add(T.ring); }
  const [x, z] = wx == null ? vmW(vmSide(0) * 4.8, 0) : [wx, wz]; T.ring.position.set(x, 0.03, z); T.ring.visible = true; T.ring.scale.setScalar(1 + 0.08 * Math.sin(performance.now() / 180)); return [x, z];
}
// ---- 學完、跳過
function teachEnd(learned) {
  const T = TEACH; if (!T || !T.on) return;
  T.on = false; VM.noScore = false; T.skip = !learned; T.plan = null; if (T.skip || T.served) VM.steer = null; T.mv = null; spkStop(); settStop(); T.clock.go(); teachRing(false); teachUi('');
  for (const [a, lv] of T.lv) if (lv == null) delete a.lv; else a.lv = lv;
  document.documentElement.classList.remove('tc-on'); if (learned || T.quit) VM.freeHit = teachFree;
  if (learned) { T.learned = true; VM.to = TRIAL_RULES.taught; trialStep('taught'); teachUi('end'); T.endAt = performance.now() + 6000; }
}
function teachSkip() { if (TEACH?.on) { TEACH.quit = true; trialStep('skip'); } teachEnd(false); }   // 沒教完就打完一場也會走 teachEnd(false)，那不算按跳過
// 12-24 開場 3 分鐘：看新玩家放手後在哪裡走掉（js/trial-steps.js）。第一次自己碰到球（發球不算，那顆鍵還在亮）、打完時是教完的還是按跳過的
function teachFree(id, kind) { if (id === vmMe() && kind !== 'serve') { VM.freeHit = null; trialStep('free'); } }   // 掛在 VM.freeHit（vmOnTouch 會叫）
function teachOver() { const T = TEACH; if (T?.learned) trialStep('doneT'); else if (T?.quit) trialStep('doneS'); }
// ---- 每格一次（drawFrame 一開始）；回傳 true＝暫停中，這一格只畫圖
function teachTick(dt) {
  const T = TEACH; if (!T) return false;
  if (!T.on) {
    if (!T.skip && !T.served && VM.phase === 'serve' && !RP.on && vmServer() === vmMe()) { T.endAt = 0; teachServe(dt); return false; }   // 四個動作先教完、還沒輪過發球：第一次發球還是亮一次
    teachSet();
    if (T.endAt && (performance.now() > T.endAt || VM.phase === 'over')) { T.endAt = 0; teachUi(''); }
    return false;
  }
  if (SPK) { STA.v = Math.max(STA.v, 0.9); T.mv = null; if (VM.on && VM.phase !== 'over') { if (T.prompt) teachUi(''); if (T.ace > VM.t) teachAce(); if (SPK.hit) SPK.b.blkDone = true; return spkTick(dt); } spkStop(); }   /* 助跑扣球那一顆 */
  if (SETT) {   /* 舉球那一顆 */
    STA.v = Math.max(STA.v, 0.9); T.mv = null; if (!VM.on || VM.phase === 'over') { settStop(); return false; }
    if (T.prompt) teachUi(''); if (T.ace > VM.t) teachAce(); const held = settTick(dt); if (SETT && !held && !SETT.stage && SETT.ph !== 'out') T.mv = settGo(settLeft(), dt); return held;
  }
  if (T.clock.held) { walk.yaw = T.yaw; walk.pitch = T.pitch; return true; }
  if (!T.seen && $('game-loading').hidden) { T.seen = performance.now(); trialStep('start'); }
  T.mv = null;
  if (!VM.on || VM.phase === 'over') { teachEnd(false); return false; }
  if (RP.on) return false;
  if ((T.endWait || T.blkTry >= 4) && VM.phase !== 'rally') { teachEnd(true); return false; }
  STA.v = Math.max(STA.v, 0.9);
  if (VM.phase === 'serve') teachServe(dt); else { teachRing(false); if (VM.phase === 'rally') teachRally(dt); else { T.plan = null; teachUi(''); } }
  return T.clock.held;
}
// 12-27 使用者「教學裡面要教 不然這樣玩家學不會」：教的時候舉球按一下就好，放手以後才是真的操作（手機新版按「舉」先面向 4 號位）
//   → 放手後前三次隊友傳給你舉時，看隊友在哪一邊講怎麼舉；球舉出去就收
function teachSet() {
  const T = TEACH, tc = VM.touch, mine = T.learned && VM.phase === 'rally' && !RP.on && tc && tc.team === 0 && tc.n === 1 && !tc.serve && tc.last !== vmMe() && typeof pfCam === 'function' && pfCam();
  if (!mine) { if (T.setOn) { T.setOn = false; if (T.prompt === 'setL' || T.prompt === 'setR') { T.endAt = 0; teachUi(''); } } return; }
  if (T.setOn || (T.setN || 0) >= 3) return;
  const a = vmPos(tc.last), me = vmPos(vmMe()); if (!a || !me) return;
  T.setOn = true; T.setN = (T.setN || 0) + 1; T.endAt = performance.now() + 5000; teachUi((a.z - me.z) * vmSide(0) >= 0 ? 'setL' : 'setR');
}
function teachServe(dt) {
  const T = TEACH, now = performance.now(); T.plan = null;
  if (vmServer() === vmMe()) {
    teachRing(false);
    if (!walk.hold || now < VM.whT) { teachUi(''); return; }
    VM.srvDl = now + 8000; teachUi('serve'); return;   // 等他按，不讀秒
  }
  if (T.done.move || T.moveSeq === VM.srvSeq) { teachRing(false); teachUi(''); return; }
  // 先走到黃圈，走到了對面才發球；20 秒還沒走到就先打，下一次發球再教
  const [x, z] = teachRing(true); teachUi('move'); T.moveT += dt;
  if (Math.hypot(walk.x - x, walk.z - z) < 0.75) { T.done.move = true; trialStep('move'); }
  else if (T.moveT > 20) { T.moveT = 0; T.moveSeq = VM.srvSeq; }
  else { VM.serveAt = Math.max(VM.serveAt, VM.t + 1.2); if (!VM.whDone) VM.whT = Math.max(VM.whT, now + 600); }
}
// ---- 球往哪裡飛：一律用算好的拋物線（T＝球飛幾秒；球的時間比真的慢，見 VB.ts）
function teachFly(b, lx, lz, y, T) {
  const p = b.m.position, [x, z] = vmW(lx, lz); b.v.set((x - p.x) / T, (y - p.y) / T + 4.9 * T, (z - p.z) / T); b.acc = null; b.float = null; b.err = null;
}
function teachPlan(kind, b, from) { TEACH.plan = { kind, b, from, jumped: false }; walk.recv = null; walk.ohQ = null; if (walk.setAim || walk.setQ) vbManualSetCancel(); walk.chargeArm = null; walk.chargeArmGround = false; }
// 給玩家舉的球（12-28 第 3 項）：隊友一碰到球就出發。第一顆停三次，之後不停；自己舉出去、隊友打得到一次就算會，試三顆還沒做到就先往下教
function teachSetBall(b) {
  const T = TEACH, s = vmSide(0); T.plan = null; settBall(b, VM.c, s, !T.set);
  settStart(b, { stage: T.set || 0, c: VM.c, sg: s, el: T.el, ring: teachRing, done: teachSetDone });
}
function teachSetDone(r) {
  const T = TEACH; if (!T || !T.on) return; if (r.ok && r.mate) T.ace = VM.t + 2.5;   // 舉得好：隊友這一扣一定得分
  if (!r.stage) { if (r.ok) T.set = 1; return; }
  T.setTry = (T.setTry || 0) + 1; T.setOk = T.setOk || r.ok; if (T.setOk) teachDone('set'); else if (T.setTry >= 3) teachDone('set', false);
}
// 給玩家扣的高球：第一顆停三次、第二顆只亮信號、第三顆什麼都沒有；沒做到就再輪一次（最多四顆不停的球，不讓這場拖太久）
//   球多高照他要走回起點多遠：看球上去那段走得到；左右照他站的地方，本來就會換
function teachSpikeBall(b) {
  const T = TEACH, s = vmSide(0), q = vmPos(vmMe()), lz = clamp(q.z, -2.8, 2.8), d = Math.hypot(q.x - s * SPK_C.x0, q.z - lz);
  spkBall(b, VM.c, s, lz, clamp((SPK_C.jump + SPK_C.run + Math.max(0.66, d / 5.5 + 0.55)) * VB.ts + 0.07, SPK_C.T, 2) /* 再高球就掉太快，照著做也會漏 */); vbMarkSet(b); teachPlan('spike', b);
  spkStart(b, { stage: T.spk || 0, c: VM.c, sg: s, lz, el: T.el, glide: true, done: teachSpikeDone, onHit: () => { T.ace = VM.t + 2.5; } });
}
function teachSpikeDone(r) {
  const T = TEACH; if (!T || !T.on) return; T.plan = null; if (r.void) return;
  if (!r.stage) { if (r.ok) T.spk = 1; return; }
  T.spkN = (T.spkN || 0) + 1; T.spkOk = T.spkOk || r.ok; T.spk = r.stage === 1 ? 2 : 1;
  if (T.spkOk && T.spkN >= 2) teachDone('spike'); else if (!T.spkOk && T.spkN >= 4) teachDone('spike', false);   // 一直沒打好就先往下教，不記「學會了」
}
const teachAce = () => { for (const a of VM.ai.values()) if (a.team === 1) { a.reactAt = VM.t + 0.3; a.blk = null; } };   // 剛學會的那一扣：對面來不及反應，一定落地
// vmOnTouch 一進來就叫（12-match-2v2.js）：還沒學完時，把電腦這一下的球改成我們要的
function trialSteer(b, id, kind) {
  const T = TEACH; if (!T || kind === 'block') return;
  if (!T.on) { if (!T.served && kind === 'serve' && id === vmMe()) { T.served = true; teachUi(''); teachFly(b, -vmSide(0) * 6.5, 0, BALL_R, 1.7); VM.steer = null; } return; }
  if (T.plan?.kind === 'block' && T.plan.air && vmTeamOf(id) === 1 && ['spike', 'tip', 'hit'].includes(kind)) { teachBlockBall(b); return; }   // 他跳起來了：這一扣打進他手裡
  settTouch(id, kind); T.plan = null; const me = vmMe(), team = vmTeamOf(id), s = vmSide(team), tc = VM.touch, n = kind === 'serve' ? 0 : tc.team === team && !tc.serve ? tc.n + 1 : 1, D = T.done;
  const toBlock = D.recv && D.set && D.spike && !D.block && (T.blkTry || 0) < 4;   // 前三個都會了：對面好好舉一顆、好好扣一顆給他攔（試四次還沒攔到就放手，不讓這場拖太久）
  if (id === me) { if (kind === 'serve') { T.served = true; teachUi(''); teachFly(b, -s * 6.5, 0, BALL_R, 1.7); } return; }
  const over = kind === 'serve' || n >= 3 || kind === 'spike' || kind === 'tip' || kind === 'hit';
  if (team === 0) {
    if (kind === 'serve') teachFly(b, -s * 6.5, 0, BALL_R, 1.7);
    else if (!over && n === 1 && !D.set) teachSetBall(b);
    else if (!over && !D.spike) teachSpikeBall(b);
    else if (toBlock && !over && n === 1) teachFly(b, -s * 6, 0, BALL_R, 1.7);   // 等著教攔網：隊友直接送過去，讓對面來扣
    return;
  }
  if (!over) {
    if (n === 1) teachFly(b, s * 1.9, clamp(vmL(b.m.position.x, b.m.position.z)[1] * 0.4, -1.5, 1.5), 2.4, 1.5);
    else if (toBlock) { const [, z] = vmL(b.m.position.x, b.m.position.z), a = vmPos(VM.team[1].find((x) => x !== id)); teachFly(b, s * 0.85, clamp(a ? a.z * 0.6 : z, -2, 2), 3.2, 1.7); }
    if (toBlock) { teachPlan('block', b, b.m.position.clone()); T.plan.set = n === 2; }
    return;
  }
  if (TEACH_HIT.every((k) => D[k])) return;
  const who = D.recv ? 'aiT' : me, q = vmPos(who), from = b.m.position.clone(), s0 = vmSide(0), lx = s0 * clamp(q.x * s0 - 0.8, 3, 7), lz = clamp(q.z, -3.4, 3.4);   // 還沒學接球 → 打給玩家；學過了 → 打給隊友，他才能傳給玩家舉
  teachFly(b, lx, lz, who === me ? vbRecvHy() : 0.9, kind === 'serve' ? 1.9 : 1.6); if (who === me) teachPlan('recv', b, from);
}
// ---- 攔網：攻擊手扣下去那一刻，球改打向他的手；飛到手邊就攔回去（一定攔到，不用亂數）
function teachBlockBall(b) {
  const P = TEACH.plan, s = vmSide(0), [, z] = vmL(walk.x, walk.z), p = b.m.position; P.vin = Math.round(b.v.length() * 3.6);   // 字上寫他真的扣多快
  const y = clamp(p.y - 0.05, NETS[state.net].h + 0.3, EYE + (walk.air ? walk.air.y : 0) + 0.95);
  teachFly(b, s * 0.12, z, y, clamp(Math.hypot(vmL(p.x, p.z)[0], z - vmL(p.x, p.z)[1]) / 15, 0.05, 0.16)); b.mine = true; b.mineT = performance.now(); P.shot = VM.t;   // mineT：一般的攔網判斷先不要插手（vbBlockTest）
}
function teachBlock(dt) {
  const T = TEACH, P = T.plan, b = P.b, s = vmSide(0), a = VM.ai.get(VM.poss[1]?.attacker);
  if (P.shot != null) {
    const [lx] = vmL(b.m.position.x, b.m.position.z);
    if (lx * s < 0.02 && VM.t - P.shot < 0.3) return;
    const [, z] = vmL(walk.x, walk.z), at = b.m.position, vin = P.vin, [x1, z1] = vmW(-s * 0.02, z);   // 兩手中間、網子上面
    at.set(x1, Math.max(at.y, NETS[state.net].h + BALL_R + 0.05), z1); vbMine(b); b.spike = null; teachFly(b, -s * 2.6, clamp(z * 0.6, -2, 2), BALL_R, 0.42);
    vbImpact(b, 'block', 1); vbHitStop(b, 1); vbBlockFx(at.clone(), 'stuff', true); vbPop(VB_BLOCK_WORD.stuff, `擋下 <b class="sp-k">${vin}</b><small>km/h</small>`, at.clone(), vin);
    vmOnTouch(b, vmMe(), 'block'); b.blkDone = true; T.ace = VM.t + 2.5; T.plan = null; teachDone('block'); return;
  }
  const pr = P.set ? vbPredict(b.m.position, b.v, 3.2) : null; if (pr) P.z = vmL(pr.x, pr.z)[1];
  if (P.set && !P.sg) { let o = null; for (const x of VM.ai.values()) if (x.team === 1 && x !== a) o = x; P.sg = o && o.z < (P.z ?? 0) ? -1 : 1; }
  const z0 = (P.z ?? 0) + (P.sg || 0) * 0.35, [bx, bz] = vmW(s * 0.45, z0), [tx, tz] = vmW(-s * 3, z0 + (P.sg || 0) * 1.1); teachFace(   /* 往舉球的人那邊站偏、斜一點看：攻擊手才不會被自己擋住 */Math.atan2(-(tx - bx), -(tz - bz)), 0.2, dt);
  if (P.air) { if (!walk.air) T.plan = null; return; }   // 落地了還沒扣過來：這球不算，下次再教
  teachGo(bx, bz, P.set ? Math.max(0.3, (pr ? pr.t / (VB.ts || 1) : 0) - 0.6) : 1.6, dt, 5);
  if (!P.set || !a || !(a.y > 0) || a.vy > 3.1) return;   // 對面離地了才停：看到他跳就是該按的時候
  T.blkTry = (T.blkTry || 0) + 1;
  if (Math.hypot(bx - walk.x, bz - walk.z) > 1.1 || a.vy < -1) { T.plan = null; return; }
  T.yaw = walk.yaw; T.pitch = walk.pitch; T.clock.hold(); teachUi('block', true);
}
function teachDone(k, step = true) {
  const T = TEACH; T.done[k] = true; if (step) trialStep(k);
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
    if (D.recv && !D.spike && !walk.air && x > (D.set ? SPK_C.x0 : 5) + 0.5 && vmL(VM.ball?.m.position.x ?? 0, VM.ball?.m.position.z ?? 0)[0] * vmSide(0) < 0 && !['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((c) => k.has(c)) && Math.hypot(walk.joy.x, walk.joy.y) < 0.3) { const [gx, gz] = vmW(vmSide(0) * (D.set ? SPK_C.x0 : 5), clamp(q.z, -2.8, 2.8)); teachGo(gx, gz, 1, dt); } else T.v = [0, 0];
    return;
  }
  const b = P.b; if (b !== VM.ball || !balls.includes(b) || b.floorHit) { T.plan = null; return; }
  if (P.kind === 'block') { teachBlock(dt); return; }
  if (P.kind === 'spike') return;   // 助跑扣球自己管（spkTick）
  const y = vbRecvHy();
  const pr = vbPredict(b.m.position, b.v, y), hit = !pr || pr.t < 0.02, at = pr || b.m.position, t = pr ? pr.t / (VB.ts || 1) : 0;
  let yaw, bx, bz;
  yaw = Math.atan2(-(P.from.x - at.x), -(P.from.z - at.z));
  const f = RECV_PLAT.fwd;   // 面向球來的方向
  bx = at.x + Math.sin(yaw) * f; bz = at.z + Math.cos(yaw) * f; teachFace(yaw, 0.05, dt); if (!hit) teachGo(bx, bz, t, dt);
  if (!hit) return;
  if (Math.hypot(bx - walk.x, bz - walk.z) > 1.1) { T.plan = null; return; }   // 被擋住沒站到：這球不教，下次再來
  T.yaw = walk.yaw; T.pitch = walk.pitch; T.clock.hold(); teachUi(P.kind, true);
}
// ---- 按了：從暫停的那一刻接著走，球照算好的路線出去
function teachHit() {
  const T = TEACH, P = T.plan; if (!P) return; const b = P.b, k = P.kind, me = vmMe(), s = vmSide(0), mate = vmPos('aiT'), vin = b.v.length();
  if (k === 'block') { T.clock.go(); teachUi(''); T.mv = T.v = [0, 0]; walk.vel = [0, 0]; vbJump('block'); P.air = true; return; }   // 按了就跳；球等對面扣下來（teachBlockBall）
  T.clock.go(); teachUi(''); vbMine(b); skill.dip = 0.05; hands.visible = true; b.spike = null;
  const from = b.m.position.clone(), fly = (lx, lz, y, t) => { const c = { m: { position: from }, v: new THREE.Vector3() }; teachFly(c, lx, lz, y, t); return c.v; };
  let v;
  if (k === 'recv') { v = fly(s * 1.9, clamp(mate.z * 0.4, -1.5, 1.5), 2.3, 1.5); pose = 'bumpHit'; walk.flash = 0.45; vbLaunch(b, from, v, 'bump', 1); vmOnTouch(b, me, 'bump'); vbRecvPop(b, vin); }
  T.plan = null; teachDone(k);
}
// ---- 按鍵：只有「輪到教的那一下」和暫停時才攔（00-imports-setup.js 最早掛上，比遊戲自己的按鍵先收到）；移動、選單、其他時候照舊
const TEACH_KEY = { v: 'recv', sf: 'set', oh: 'set', ' ': 'jump', b: 'block', atk: 'spike' }, TEACH_ACT = { bump: 'recv', set: 'set', spike: 'spike', block: 'block' };
function teachInput(e) {
  const T = TEACH; if (!T || !(T.on || T.prompt === 'serve') || !walk.on || VBSettings.isOpen) return;
  const tg = e.target && e.target.closest ? e.target : null; let act = '';
  if (e.type === 'keydown') {
    if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return;
    if (e.key === 'Enter' && T.on) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && T.seen && performance.now() - T.seen > 1000) teachSkip(); return; }   // 載入時、剛進場就按到 Enter（開始畫面也用 Enter 按開始）不算跳過
    act = TEACH_KEY[VBSettings.key(e)]; if (!act) return;
  } else if (tg?.closest('#teach')) return;
  else if (tg?.closest('button[data-act]')) act = TEACH_ACT[tg.closest('button[data-act]').dataset.act] || 'x';
  else if (tg?.closest('button, a, input, select, dialog, [role="dialog"]')) return;   // 其他按鈕、選單照舊；空的地方點哪裡都算（小視窗的球場畫面沒有鋪滿整頁）
  else if (e.pointerType === 'mouse') act = e.button === 0 ? 'spike' : 'x';
  else {   // 手指點在亮的鍵旁邊一點也算
    const q = document.documentElement.dataset.tc && document.querySelector(`#vpad button[data-act="${document.documentElement.dataset.tc}"]`)?.getBoundingClientRect();
    if (!q || !q.width || Math.hypot(e.clientX - q.left - q.width / 2, e.clientY - q.top - q.height / 2) > q.width * 0.8) { if (T.clock.held && e.clientX > innerWidth * 0.5) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    act = TEACH_ACT[document.documentElement.dataset.tc];
  }
  if (SPK || SETT) return;   // 助跑扣球、舉球：按鍵由 spkInput、settInput 管
  const want = T.plan ? T.plan.kind : T.prompt === 'serve' ? 'serve' : ''; if (!want) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
  if (want === 'serve') { if (act === 'spike' && walk.hold) startServe('std'); return; }
  if (act !== want) return;   // 按錯：不算、不扣分，繼續等
  if (T.clock.held) teachHit();   // 還沒停就先按：不算，球到面前一定會停（不然亂按的人一次都不會停）
}
