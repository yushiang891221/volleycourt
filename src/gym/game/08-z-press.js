// ---- 每顆鍵都要有反應（12-29 使用者：「所有手機和電腦的按鍵都要確保按了能及時有反應 沒辦法的至少要有回饋」）
// 做法：按下去之前記一次「我現在在做什麼」，按完再比一次。有動作、或有先記住等一下做＝不用管；什麼都沒變＝左右抖兩下、變灰、0.26 秒（12-29 使用者「目前沒有感受」：3 點、0.18 秒太小；手機的動作鍵抖 7 點，跟按得到的米白色分得開）
//   手機抖那顆鍵；電腦抖準心；重播時抖「跳過」（沒有就抖記分板）。沒體力時多抖體力條，跟倒地分得出來。不寫字；連按時抖完才會再抖
//   每顆鍵走同一個檢查：以後加新的動作鍵不用另外寫回饋（tests/verify-press.cjs 會看有沒有漏）
const PRS = { ms: 260, at: new Map(), sprint: 0,
  act: ['v', 'oh', 'sf', 'b', ' ', 'atk', 't', 'item'],   // 電腦要檢查的鍵（還有滑鼠左右鍵）
  own: { w: '走', a: '走', s: '走', d: '走', arrowup: '走', arrowdown: '走', arrowleft: '走', arrowright: '走', shift: '跑（沒體力：體力條會抖）', crouch: '蹲', interact: '場景互動，比賽中不用', p: '換視角有字', f: '拋球有字', ready: '準備框會變', start: '房主開始有字', talk: '麥克風會亮' } };   // 自己就看得到反應的鍵
// 1/2 使用者「操作更好」：先數「按了卻沒照想的發生」。只數來回中的次數，跟打完那筆「比賽順暢度」一起送（14-loop.js 的 ky），不記是誰、不記時間、不影響判定
//   鍵：rc 接、dv 撲、st 舉、bl 攔、jp 跳、sp 扣、tp 吊。p_鍵＝按幾次；x_鍵_狀況＝完全沒反應（a 扣球跳、b 攔網跳、d 撲出去或倒地、j 起跳前下蹲、s 抬手舉球、w 揮臂中、o 其他）
//   t_動作＝碰到球；r_動作＝裁判沒算；m_st_e／l／f／n／0＝舉太早、太晚、太遠、沒碰到、附近沒球就收手；m_sp_e／l／n／g＝揮太早、太晚、構不到、蓄到落地；m_rc＝球快到了卻先放開接球；v_s／v_f＝側撲、魚躍撲到，w_s／w_f＝沒撲到
const KS = { n: {}, key: { v: 'rc', bump: 'rc', dive: 'dv', oh: 'st', sf: 'st', set: 'st', b: 'bl', block: 'bl', ' ': 'jp', atk: 'sp', spike: 'sp', mouse1: 'sp', mouse2: 'tp' } };
function keyStat(k, any) { if (VM.on && (any || VM.phase === 'rally') && !RP.on) KS.n[k] = (KS.n[k] || 0) + 1; }
globalThis.vbKeyStat = keyStat; globalThis.vbKeyTake = () => { const n = KS.n; KS.n = {}; return Object.keys(n).length ? n : null; };
const keyName = (k) => (k === 'v' && walk.keys?.has('shift') ? 'dv' : KS.key[k]), keyState = () => (walk.dive || walk.down > 0 ? 'd' : walk.air ? (walk.air.block ? 'b' : 'a') : walk.jumpPrep ? 'j' : walk.setAim ? 's' : walk.swing ? 'w' : 'o');
function keyPress(k) { const n = keyName(k); if (n) keyStat('p_' + n); }
const pressNow = () => [SETM.m, EMO.menu, EMO.menu && EMO.menu.page, VM.call, typeof IT !== 'undefined' && IT.hold, walk.air, walk.jumpPrep, walk.dive, walk.recv, walk.setAim, walk.setQ, walk.ohQ, walk.charge, walk.swing, walk.jserve, walk.serve, walk.tossChg, walk.hold, walk.spike, walk.emote, skill.mode, typeof OK1 !== 'undefined' && OK1.pr, walk.chargeArm ? 1 : 0];   // 前五個是選單、喊球、道具：躺著、炫技中也看得到
const pressKept = (q) => typeof EARLY !== 'undefined' && ((!!EARLY.q && EARLY.q !== q) || EARLY.wait || !!EARLY.set);   // 先記住，等一下自動做
const pressStuck = () => !!(walk.dive || walk.down > 0 || walk.emote?.keyframes);   // 撲出去、倒地、炫技中：按扣球只是記了一筆，人不會動，不算有做
function pressDid(A, q, stuck) { const B = pressNow(); return (stuck ? A.slice(0, 5) : A).some((v, i) => v !== B[i]) || pressKept(q); }
function pressShake(el, px = 4, z = 1) {   // 用 animate：不會蓋掉按鍵原本的放大、彈回
  if (!el || !el.animate || el.hidden) return false; const now = performance.now(); if (now - (PRS.at.get(el) ?? -1e9) < PRS.ms) return false; PRS.at.set(el, now);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, x = (k) => (calm ? '0px' : k * px + 'px'), K = (k, offset) => ({ translate: x(k), filter: 'grayscale(1) brightness(.5)', offset, ...(z > 1 ? { scale: z } : {}) });
  el.animate([K(0, 0), K(-1, 0.15), K(1, 0.35), K(-1, 0.55), K(1, 0.75), { translate: x(0), filter: 'none', ...(z > 1 ? { scale: 1 } : {}) }], { duration: PRS.ms }); return true;
}
function pressArm(el) { if (el && el.animate) el.animate([{ scale: 1 }, { scale: 0.7, offset: 0.35 }, { scale: 1 }], { duration: PRS.ms }); }   // 電腦在地上按住左鍵（等起跳才蓄力）：準心縮一下＝有按到
function pressSta() { pressShake($('sta')); }   // 沒體力（staWarn 叫）：體力條抖一下
function pressStaRun() { const now = performance.now(); if (now - PRS.sprint > 300) pressSta(); PRS.sprint = now; }   // 一直按著跑：只在剛開始沒體力時抖一次
function pressNo(el, k) { { const n = keyName(k); if (n) keyStat('x_' + n + '_' + keyState()); } return el && el.id === 'wk-cross' ? pressShake(el, 5, 1.9) : pressShake(el, el && el.dataset.act ? 7 : 4); }   // 準心只有 22 點大：抖的時候放大才看得到
const pressSee = (...l) => l.find((e) => e && !e.hidden && e.getClientRects().length) || null, pressBoard = () => document.querySelector('#vm-hud .vm-sb');   // 真的看得到的那一個
const pressSkip = () => pressSee($('rp-skip'), typeof HL !== 'undefined' && HL.skEl, pressBoard());   // 電腦一個人打時畫面上沒有「跳過」：抖記分板
const pressAim = () => pressSee($('wk-cross'), pressBoard());   // 一鍵玩法、看盃賽時沒有準心：抖記分板
// 電腦：這裡比其他按鍵程式早收到，先記下來；等大家都處理完（同一格）再比
function pressPc(k) {
  keyPress(k); const A = pressNow(), q = typeof EARLY !== 'undefined' ? EARLY.q : null, st = pressStuck();
  setTimeout(() => { if (!walk.on || walk.paused || RP.on || VBSettings.isOpen) return; if (!pressDid(A, q, st)) pressNo(pressAim(), k); else if (walk.chargeArm && !walk.jumpPrep && pressNow().every((v, i, L) => v === A[i] || i === L.length - 1)) pressArm(pressAim()); }, 0);
}
addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || !walk.on || VBSettings.isOpen || window.__rkOn) return;
  const g = e.target; if (g && ['INPUT', 'TEXTAREA', 'SELECT'].includes(g.tagName)) return;
  const k = VBSettings.key(e); if (!PRS.act.includes(k)) return;
  if (RP.on) { if (RP.hl && k !== 't') pressNo(pressSkip(), k); return; }
  if (!walk.paused) pressPc(k);
}, true);
addEventListener('keyup', (e) => { if (walk.on && !walk.paused && !RP.on && typeof EARLY !== 'undefined' && !EARLY.q) { const k = VBSettings.key(e); if (EARLY.wait && k === 'v') pressNo(pressAim(), 'v'); else if (EARLY.set && k === (EARLY.set.back ? 'oh' : 'sf')) pressNo(pressAim(), k); } }, true);   // 倒地時按 V 等站起來接，還沒站起來就放開＝這一下沒做
addEventListener('pointerdown', (e) => {
  if (RP.on && RP.hl && walk.on && e.button === 2 && e.pointerType !== 'touch') { pressNo(pressSkip()); return; }   // 重播按右鍵（左鍵是跳過）
  if (e.pointerType === 'touch' || (e.button !== 0 && e.button !== 2) || !walk.on || walk.paused || RP.on || window.__rkOn || !locked() || !vbClickOK()) return;
  pressPc(e.button === 2 ? 'mouse2' : 'mouse1');
}, true);
