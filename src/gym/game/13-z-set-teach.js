// ---------------------------------------------------------------- 舉球教學：隊友一碰到球就去舉（交接/新手教學重做_1227.md 第 3 項；12-28 使用者「要做」）
// 12-27 使用者：「至少要知道什麼時候要去舉球 怎麼去」
//   第一顆停三次：隊友接到了 → 自己跑到黃圈（手機按住「舉球」，人自己跑過去）→ 按住 → 球到手上放開，每次自己做對才接著走（stage 0）
//   第二顆起不停，只亮信號（stage 1）：自己舉出去、隊友打得到才算會
//   舉球用的就是比賽那一套（vbManualSetPrepare／Release）；第一顆幫三件事：跑的速度剛好趕上、方向和力道剛好、太早放可以再按一次；之後只幫力道
//   停時間只能用在自己這台打的教學（NET.on 時 teachClock 不會停）
// 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：手機改教比賽那一套（11-y-z-set-hold.js）——第一顆只停一次「點一下舉球」，放開就好，人自己跑過去、球到手自己舉；第二顆教按久一點＝高球
// 12-30 舉球輔助三段：手機照他選的那一種教。全輔助＝settNew；半輔助（沒選過的人）＝按住舉球就帶他跑；關＝settSelf，跟電腦一樣自己跑到黃圈、按住、放開
var SETT = null;
const settSelf = () => !vbSetPhone() || (typeof setRawOn === 'function' && setRawOn());   // 自己跑到球下（手機推搖桿）
const settNew = () => vbSetPhone() && typeof setHoldUse === 'function' && setHoldUse('set', false);
const SETT_C = { ang: 62, look: 0.35, near: 0.45, inn: 0.6 /* 12-30 第一顆：站進看得到的圈裡（圈 0.5～0.66）鬆手就算到，剩一點遊戲帶過去。以前要到 0.22 才算，停在圈邊會一直停住、要剛好朝圓心推才放行 */, react: 0.35, run: 2.6 };   // ang 出手角度；look 碰到球後先看多久才停；near 到圈裡；react 信號早幾秒亮（真的秒）
const settPitch = () => { const p = 20 + (SETT_C.ang - 35) * 35 / 40; return (vbSetPhone() ? 10 + (p - 20) / 1.4 : p) * Math.PI / 180; };   // vbManualSetShot 反過來：要抬頭幾度
// 隊友這一下送到網前哪裡：離玩家 2～3.4 公尺（一定要跑，又跑得到）；球多高照要跑多遠
function settSpot(c, sg) {   // [離網, 左右, 玩家離那裡多遠]
  const [qx, qz] = toLocalOf(c, walk.x, walk.z), x = sg * 1.7; let z = 0, best = 99;
  for (const k of [-1.4, -0.7, 0, 0.7, 1.4]) { const d = Math.hypot(x - qx, k - qz), e = Math.abs(d - 2.7) + Math.abs(k) * 0.1; if (e < best) { best = e; z = k; } }
  return [x, z, Math.hypot(x - qx, z - qz)];
}
const settFar = (c, sg) => settSpot(c, sg)[2] > 6;   // 太遠：球最久飛 2.8 秒，這麼遠怎麼跑都來不及（人還站在底線後面）
function settBall(b, c, sg, first) {
  const [x, z, d] = settSpot(c, sg), T = clamp((d / SETT_C.run + (first ? 1.1 : 1.45)) * VB.ts, 1.4, 1.95), p = b.m.position, [wx, wz] = toWorldOf(c, x, z), y = EYE + 0.3;
  b.v.set((wx - p.x) / T, (y - p.y) / T + 4.9 * T, (wz - p.z) / T); b.acc = null; b.float = null; b.err = null;
}
// o：{ stage, c 球場, sg 我這邊, el 字卡, ring(秀不秀, x, z), done(結果) }
function settStart(b, o) {
  settStop(); const c = o.c, [x, z] = toLocalOf(c, walk.x, walk.z), N = toWorldOf(c, 0, z), A = toWorldOf(c, x, z), pr = vbPredict(b.m.position, b.v, EYE + 0.3) || b.m.position;
  const K = vbSetPhone() ? 0 : 0.3, G = toWorldOf(c, o.sg, o.sg * 3.3), yaw = Math.atan2(-(G[0] - pr.x), -(G[1] - pr.z));   // G＝4 號位（手機按「舉」就是面向那裡）
  SETT = { b, ...o, ph: 'see', clock: teachClock(), net: Math.atan2(A[0] - N[0], A[1] - N[1]), t0: performance.now(), tgt: [G[0], G[1]], yaw, at: [pr.x + Math.sin(yaw) * K, pr.z + Math.cos(yaw) * K], from: [walk.x, walk.z], moved: null, hit: null, aim: null, mv: [0, 0], ui: null };
  const d = Math.hypot(G[0] - pr.x, G[1] - pr.z), n = vbManualSetNeed(d, 2.95 - (EYE + 0.3), SETT_C.ang * Math.PI / 180); SETT.need = 0.1 + (vbSetPhone() ? 0.7 : 0.5) * clamp(((n ? n.speed : 7) - 4.5) / 6, 0.15, 1);   // 按多久力道剛好
  b.mine = false; walk.recv = null; walk.ohQ = null; if (walk.setAim || walk.setQ) vbManualSetCancel(); walk.chargeArm = null; walk.chargeArmGround = false;
  document.documentElement.classList.add('tc-set');
}
function settStop() { const S = SETT; if (!S) return; settUi(''); S.ring(false); SETT = null; S.clock.go(); document.documentElement.classList.remove('tc-set'); }
const settLeft = () => { const pr = vbPredict(SETT.b.m.position, SETT.b.v, EYE + 0.3); return pr ? pr.t / (VB.ts || 1) : -1; };   // 還有幾秒（真的秒）到手的高度
const settDist = () => Math.hypot(SETT.at[0] - walk.x, SETT.at[1] - walk.z);
const settFree = () => !(walk.air || walk.jumpPrep || walk.dive || walk.down > 0 || walk.serve || walk.jserve || walk.emote);   // 現在按舉球有沒有用（剛跳起來、撲倒時沒用：不能停在那裡等他按）
const settSent = () => !!(walk.setQ && walk.setQ.manual);   // 放開了，記著等球到手
const settHeld = () => !!(walk.setAim && !walk.setAim.shot);
const settPush = () => settPushTo(SETT.at);
function settPushTo(at) {   // 正在往黃圈推嗎（停住時走路那段沒在跑，自己算；方向照畫面）
  const k = walk.keys, on = (...q) => (q.some((x) => k.has(x)) ? 1 : 0), f = on('w', 'arrowup') - on('s', 'arrowdown') - walk.joy.y, s = on('d', 'arrowright') - on('a', 'arrowleft') + walk.joy.x, m = Math.hypot(f, s); if (m < 0.3) return false;
  const y = typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw, dx = at[0] - walk.x, dz = at[1] - walk.z, d = Math.hypot(dx, dz) || 1;
  return ((-Math.sin(y) * f + Math.cos(y) * s) * dx + (-Math.cos(y) * f - Math.sin(y) * s) * dz) / m / d > 0.2;
}
// ---- 第一顆的走路：推對方向（手機＝按住舉球）才走，速度剛好趕上；其他時候站好
function settGo(t, dt) {
  const S = SETT, dx = S.at[0] - walk.x, dz = S.at[1] - walk.z, d = Math.hypot(dx, dz), v = S.ph === 'run' ? clamp(d / Math.max(0.1, t - S.need - 0.2), 1.8, 5) : S.ph === 'hold' || S.ph === 'wait' ? 2.5 : 0, k = Math.min(1, dt * 12), w = d < 0.03 ? 0 : Math.min(v, d * 8);
  S.mv = [S.mv[0] + ((d ? dx / d : 0) * w - S.mv[0]) * k, S.mv[1] + ((d ? dz / d : 0) * w - S.mv[1]) * k]; return S.mv;
}
// ---- 每格一次；回傳 true＝停住
function settTick(dt) {
  const S = SETT; if (!S) return false; const K = S.clock, b = S.b;
  if (!walk.on || NET.on || walk.sit) { settStop(); return false; }
  if (K.held) {
    walk.yaw = S.vy; walk.pitch = S.vp; if (S.ph === 'rel?' && settHeld()) settPerfect(); if (!settDid()) return true;
    settUi(''); K.go(); return false;
  }
  const t = settLeft(), d = settDist(); if (S.moved == null && Math.hypot(walk.x - S.from[0], walk.z - S.from[1]) > 0.25) S.moved = (performance.now() - S.t0) / 1000;
  if (d < SETT_C.near) S.there = true;
  if (settHeld()) { S.aim = walk.setAim; S.pressed = true; } else if (S.aim && !walk.setQ && !S.hit && !S.rel) S.rel = { t, d };   // 放開了但沒碰到：記下放開那一刻
  if (settOver() || RP.on) return false;
  if (S.hit) return false;
  if (S.stage > 1) return false;   // 「打一球」：什麼都不提示
  if (S.stage) { S.ring(settSelf() && d > SETT_C.near && !settHeld(), ...S.at); settSignal(t, d); return false; }
  if (settNew()) {   // 手機第一顆：停一次等他按，之後照比賽
    if (S.ph === 'out') return false;
    if (S.ph === 'run') { if (settHeld() || settSent() || S.hit) return false; S.aim = S.rel = null; S.ph = 'see'; }   // 按了卻沒記到（球還太遠）：再停一次請他按
    if ((performance.now() - S.t0) / 1000 < SETT_C.look || !settFree()) { if (t < 0.15) settDone(false, ''); return false; }
    if (t < 0.15) { settDone(false, ''); return false; } settHold('go'); return true;
  }
  // 第一顆：停三次
  if (S.ph === 'see') { teachFace(S.net, 0.12, dt); if ((performance.now() - S.t0) / 1000 < SETT_C.look || !settFree()) { if (t < S.need + 0.4) settDone(false, ''); return false; } if (settSelf() && d < SETT_C.inn) { S.ph = 'wait'; return false; } S.ring(true, ...S.at); settHold('go'); return true; }
  if (S.ph === 'out') return false;
  if (S.aim && !settHeld()) { if (walk.setQ?.manual) walk.setQ = null; S.aim = S.rel = null; }   // 太早放：不算，等一下再按一次就好
  if (S.ph === 'run') {
    if (d < SETT_C.near * 0.5 || t <= S.need + 0.02) S.ph = 'wait'; else if (settSelf() && teachOff(S, settPush() || S.help)) { if (d < SETT_C.inn) S.ph = 'wait'; else settHold('go'); }
  }
  if (S.ph === 'wait' || S.ph === 'hold') { S.ring(false); teachFace(S.yaw, settPitch(), dt); }
  if (S.ph === 'wait' && t <= S.need) { if (settHeld()) S.ph = 'hold'; else if (!settFree() || !settSelf()) S.ph = 'hold'; else settHold('press'); }
  if (S.ph === 'hold' && t <= dt * 0.6 + 0.004) { if (!settFree() && !settHeld()) settDone(false, ''); else settHold(settHeld() ? 'rel' : 're'); }
  return K.held;
}
function settHold(what) { const S = SETT; S.ph = what === 'go' ? 'go?' : what === 'press' ? 'press?' : 'rel?'; S.vy = walk.yaw; S.vp = walk.pitch; S.clock.hold(); settUi(what, true); }
// 第一顆：方向、力道替他弄剛好（只有停住等放開的那一刻）
function settPerfect() { const S = SETT, a = walk.setAim, H = vbManualSetHand(); a.back = false; a.snap = 0; a.chargingAt = performance.now() - S.need * 1000; walk.pitch = S.vp = settPitch(); walk.yaw = S.vy = Math.atan2(-(S.tgt[0] - H.x), -(S.tgt[1] - H.z)); }
function settDid() {   // 停住時：做對了沒
  const S = SETT;
  if (S.auto && settFree() && !(S.ph === 'go?' && settSelf())) { if (!settHeld() && !settSent()) vbManualSetPrepare(false); if (S.ph === 'rel?' && settHeld()) { settPerfect(); vbManualSetRelease(); } }   // 幫他按、幫他放（13-z-teach-stuck.js）
  if (S.ph === 'go?') { if (!(settSelf() ? S.auto || settPush() : settHeld() || settSent())) return false; S.aim = walk.setAim; S.ph = 'run'; return true; }
  if (S.ph === 'press?') { if (!settHeld()) return false; S.aim = walk.setAim; S.ph = 'hold'; return true; }
  if (S.hit || walk.setQ?.manual) { S.ph = 'out'; return true; }   // 放開了：比賽的舉球自己接著做
  if (settHeld()) { if (S.ui === 're!') settUi('rel', true); } else if (S.ui === 'rel!') settUi('re', true);   // 手指被系統收走：再按一次就好
  return false;
}
// ---- 第二顆起：不停，該做的時候亮一下
function settSignal(t, d) {
  const S = SETT, ph = !settSelf(); let k = '';
  if (walk.setQ || S.rel) k = ''; else if (settNew()) k = settHeld() ? '' : 'go'; else if (ph) k = settHeld() ? 'rel' : 'go';
  else if (settHeld()) k = 'rel'; else if (t <= S.need + SETT_C.react) k = 'press'; else if (d > SETT_C.near && !S.there) k = 'go';
  settUi(k);
}
// ---- 遊戲的事件（tutEv）：真的舉出去了
function settEvent(name, d, ball) { const S = SETT; if (!S || name !== 'set' || ball !== S.b || S.hit) return; S.hit = { q: d.q, n: d.n, t: performance.now() }; S.ph = 'out'; settUi(''); S.ring(false); S.clock.go(); }
function settTouch(id, kind) {   // 有人碰球了（trialSteer）：隊友打到＝這顆成功；自己用別的動作碰＝沒舉
  const S = SETT; if (!S || kind === 'set' && id === vmMe()) return; const mate = !!S.hit && id !== vmMe() && vmTeamOf(id) === vmTeamOf(vmMe()); settDone(mate, mate ? 'mate' : S.hit ? '隊友打不到' : '要按舉球');
}
function settOver() {   // 沒碰到、掉到地上、隊友沒打到
  const S = SETT, b = S.b; if (!b.floorHit && balls.includes(b) && VM.phase === 'rally' && VM.ball === b && b.m.position.y > 0.3) return false;
  settDone(false, S.hit ? '隊友打不到' : !S.pressed ? (S.there ? '要按舉球' : '太慢去') : !S.rel ? '沒放開' : S.rel.d > 1.1 ? '沒站到圈裡' : S.rel.t > 0.05 ? '太早放開' : '太晚放開'); return true;
}
function settDone(ok, why) {
  const S = SETT; if (!S.stage && S.hit) ok = true;   // 第一顆只看自己做完；隊友打不到不怪他
  const r = { stage: S.stage, ok, mate: why === 'mate', why: ok ? '' : why, hit: S.hit, moved: S.moved, rel: S.rel, d: settDist() }, done = S.done; settStop();
  if (window.__gym) window.__gym.sett = r; if (r.why) spkWord(r.why); done?.(r);
}
// ---- 畫面：一句短話
function settUi(k, hold = false) {
  const S = SETT; if (!S) return; const id = k ? k + (hold ? '!' : '') : ''; if (S.ui === id) return; S.ui = id; if (window.__gym) window.__gym.settUi = id;
  const ph = vbSetPhone(), root = document.documentElement, card = S.el?.querySelector('.tc-card'); root.classList.toggle('tc-hold', hold);
  if (k) { root.dataset.tc = 'set'; root.dataset.sett = k; } else { delete root.dataset.tc; delete root.dataset.sett; }
  if (!card) return; card.hidden = !k; if (!k) return;
  const K = VBSettings.values.keys, key = (a) => `<kbd>${esc(VBSettings.keyName(K[a]))}</kbd>`, e = key('sf');
  const pc = { 'go!': `隊友接到了，你去舉　${['w', 'a', 's', 'd'].map(key).join('')}跑到黃圈`, 'press!': `按住${e}`, 'rel!': `球到手上　放開${e}`, 're!': `再按一次${e}　放開`, go: '你去舉　跑到黃圈', press: `看隊友那邊　按住${e}`, rel: '球到手上放開' };
  const tp = settNew() ? { 'go!': '隊友接到了，你去舉　點一下「舉球」', go: '你去舉　這次按久一點，舉高球' } : settSelf() ? { 'go!': '隊友接到了，你去舉　推搖桿跑到黃圈', 'press!': '按住「舉球」', 'rel!': '球到手上　放開', 're!': '再按一次「舉球」　放開', go: '你去舉　跑到黃圈', press: '按住「舉球」　左右拖瞄準', rel: '球到手上放開' } : { 'go!': '隊友接到了，你去舉　按住「舉球」', 'rel!': '球到手上　放開', 're!': '再按一次「舉球」　放開', go: '你去舉　按住「舉球」', rel: '球到手上放開' };
  card.innerHTML = `<b>${(ph ? tp : pc)[id]}</b>`;
}
// ---- 按鍵（00-imports-setup.js 最早掛上）：第一顆只收「舉球」，其他打球的鍵先不算；放開的那一下先把方向、力道弄剛好（手指點很快、機器很慢也一樣）
function settInput(e) {
  const S = SETT; if (!S || !walk.on || walk.paused || VBSettings.isOpen) return;
  if (e.type === 'keyup' || e.type === 'pointerup') { if (settNew()) return; /* 手機：照比賽，力道本來就自己算 */ if (S.stage && settHeld()) walk.setAim.chargingAt = performance.now() - S.need * 1000; /* 不停的那幾顆：這裡學的是「什麼時候去、什麼時候放」，力道先替他弄剛好（差 0.1 秒就飛過頭） */ else if (S.ph === 'rel?' && settHeld()) settPerfect(); return; }
  if (S.stage) return;
  if (e.type === 'pointercancel' || S.ph === 'out') return;
  const tg = e.target && e.target.closest ? e.target : null; let act = '';
  if (e.type === 'keydown') { if (/INPUT|TEXTAREA|SELECT/.test(tg?.tagName || '')) return; act = TEACH_KEY[VBSettings.key(e)] && VBSettings.key(e) !== 'sf' ? 'x' : ''; }
  else if (tg?.closest('button[data-act]')) act = tg.closest('button[data-act]').dataset.act === 'set' ? '' : 'x';
  else if (e.pointerType === 'mouse' && !tg?.closest('button, a, input, select, dialog, [role="dialog"]')) act = 'x';
  if (act) { e.preventDefault(); e.stopImmediatePropagation(); }
}
