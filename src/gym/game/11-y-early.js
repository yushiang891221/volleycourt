// ---------------------------------------------------------------- 早按也算（12-29，樣板一球「操作」）
// 使用者 12-26「手機的按鍵按下去後 都沒有很即時的做出動作欸」。量到：按下去本來就下一格動，會覺得沒反應是「早按不算」——
//   剛要落地、剛要爬起來時先按下一個動作，鍵會亮、人不做，要站好再按一次（手機每場約 3.6 次）。
// 做法：離能動剩不到 0.25 秒時按的接、攔、扣（跳）、撲救先記著，能動的那一格自動做。只記最後一下，做過就忘掉。
//   丟掉：死球、換人發球、重播、暫停、我自己又碰到球、隊友已經碰了（接、撲）、球過去另一邊了、再碰會連擊（準心上的叉）
//   走的是跟手指按一樣的函式：起跳、撲救、接球的規則、送出去的資料都沒改。樣板開關關著（正式站）完全不記
const EARLY = { on: typeof VBSettings !== 'undefined' && !!VBSettings.sample, win: 0.25, q: null, end: null, wait: false, set: null, owe: null };   // set（1/2）＝攔網跳著、撲出去、倒地時按住「舉」（電腦 Q／E）：能動的那一格就抬手。手機走 17-touch.js 的 p.wait
const earlySetWait = () => !!(walk.air && walk.air.block) || (!!walk.dive && walk.dive.t > 0) || walk.down > 0;   // 攔網落地前按「舉」以前整整 1 秒都沒反應
// 還要多久才能動（秒）；0＝現在就能動
function earlyLeft() {
  const a = walk.air; if (a) { const g = a.g || JUMP_G; return a.t > 0 ? (a.vy + Math.sqrt(Math.max(0, a.vy * a.vy + 2 * g * a.y))) / g : 0; }   // t 是 0＝就是這一下跳的，不是早按
  if (walk.dive) return walk.dive.t > 0 ? 9 : 0;
  return Math.max(0, walk.down || 0);
}
function earlyTeach() { return !!((typeof SPK !== 'undefined' && SPK) || (typeof SETT !== 'undefined' && SETT) || (typeof BLKT !== 'undefined' && BLKT) || (typeof RECT !== 'undefined' && RECT) || (typeof TEACH !== 'undefined' && TEACH && TEACH.on)); }   // 教學自己管什麼時候算；教完、按跳過以後跟正式比賽一樣
function earlySide() { const b = VM.on && VM.ball, t = b ? vmTeamOf(vmMe()) : -1; return t < 0 ? 0 : Math.sign(vmL(b.m.position.x, b.m.position.z)[0]) * vmSide(t); }   // 1＝球在我這邊、-1＝在對面
function earlyTouch() { const T = VM.on && vmTouchNow(); return T ? [T.team, T.n, T.last].join() : ''; }
function earlyBad(q) {
  if (walk.paused || RP.on || walk.sit || walk.hold || walk.emote?.keyframes) return true;
  if (!VM.on) return q.seq !== null; if (q.seq !== VM.srvSeq || VM.phase !== 'rally') return true;
  const T = vmTouchNow() || {}, me = vmMe(), mine = T.team === vmTeamOf(me), ball = q.act === 'recv' || q.act === 'dive', s = earlySide();
  if (earlyTouch() !== q.touch && mine && (T.last === me || ball)) return true;   // 按完之後我碰到了；接和撲：隊友先碰了
  if (q.side && s && s !== q.side && s === (q.act === 'block' ? 1 : -1)) return true;   // 球過去了
  return q.act !== 'block' && vmNoTouch();
}
// 按下去時叫：記下來就回 true（扣、攔、撲、跳：這一下先不要做）。每按一次新的，舊的就忘掉
function earlyAdd(act, go) {
  EARLY.q = null; if (!EARLY.on || earlyTeach()) return false;
  const left = earlyLeft(); if (!(left > 0 && left <= EARLY.win)) return false;
  const q = { act, go, t: performance.now(), rel: false, dur: 0, r: null, seq: VM.on ? VM.srvSeq : null, side: earlySide(), touch: earlyTouch() };
  if (earlyBad(q)) return false; EARLY.q = q; return act !== 'recv';
}
// 放開時叫：接球在落地前就放開 → 手先不收，落地後再接一下子（同一下，不是收起來再伸一次）
function earlyUp(act) {
  if (act === 'recv') EARLY.wait = false;
  const q = EARLY.q; if (!q || q.act !== act || q.rel) return; q.rel = true; q.dur = (performance.now() - q.t) / 1000;
  if (act === 'recv' && q.r && walk.air && !earlyBad(q)) { walk.recv = q.r; walk.recv.hold = true; if (!walk.swing && !walk.charge) { pose = 'bump'; hands.visible = true; } }
}
function earlyRecv() {   // 跟按下「接」一樣；衝刺鍵還按著也只是接，不會多撲一次
  const s = walk.keys.delete('shift'), j = walk.joyRun; walk.joyRun = false; vbReceive(); walk.joyRun = j; if (s) walk.keys.add('shift');
}
function earlyStep() {   // 05-walk.js 每格：身體更新完之後
  if (!EARLY.on) return; const now = performance.now(), E = EARLY.end;
  if (E && (walk.recv !== E.r || now >= E.at)) { EARLY.end = null; if (walk.recv === E.r) vbReceiveEnd(); }
  const free = !walk.air && !walk.dive && !(walk.down > 0) && !walk.jumpPrep;
  if ((EARLY.wait || EARLY.set) && (walk.paused || RP.on || (VM.on && VM.phase !== 'rally'))) { EARLY.wait = false; EARLY.set = null; EARLY.owe = null; }
  if (EARLY.set && free) { const S = EARLY.set; EARLY.set = EARLY.q = null; if (!walk.setAim && !walk.hold) /* 還按著 V 也照樣抬手：聽後按的 */ { vbManualSetPrepare(S.back); return; } }
  if (EARLY.wait && free) { EARLY.wait = false; EARLY.q = null; if (!walk.recv && !walk.setAim && !walk.hold) earlyRecv(); return; }   // 電腦：倒地時按住 V，站起來就接（手機本來就會）
  const q = EARLY.q; if (!q) return;
  if (earlyBad(q) || now - q.t > EARLY.win * 1000 + 80) { EARLY.q = null; if (q.rel && q.r && walk.recv === q.r) vbReceiveEnd(); return; }
  if (!free) return; EARLY.q = null;
  if (q.act === 'recv') {
    if (walk.recv && walk.recv.hold) { pose = 'bump'; hands.visible = true; }   // 攔網落地會把手收起來：還在接就留著
    else if (q.rel) earlyRecv();
    if (q.rel && walk.recv && walk.recv.hold) EARLY.end = { r: walk.recv, at: now + Math.max(0.15, q.dur) * 1000 };
    return;
  }
  q.go(q);
}
// 1-2 倒地時按著 V 又點一下 Q 再放開（或反過來）：還按著的那顆要接回來（手機是 17-touch.js 的 prBack）。owe＝被後按的蓋掉、手指還沒放開的那顆
const earlyOwe = (k) => { const k0 = EARLY.wait ? 'v' : EARLY.set ? (EARLY.set.back ? 'oh' : 'sf') : null; EARLY.owe = k0 && k0 !== k ? { k: k0, by: k } : null; };
function earlyBack(k) {
  const o = EARLY.owe; if (!o || (k !== o.k && k !== o.by)) return; EARLY.owe = null; if (k === o.k || !earlySetWait()) return;
  EARLY.q = null; if (o.k === 'v') EARLY.wait = !!walk.dive || walk.down > 0; else EARLY.set = { back: o.k === 'oh' };
}
// 鍵盤：09-replay.js 先收到（它做的事都做完了），這裡只看「剛剛那一下有沒有做」
if (EARLY.on) {
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || !walk.on || walk.paused || RP.on || VBSettings.isOpen || window.__rkOn || (VM.on && roomSpectator())) return;
    const g = e.target; if (g && ['INPUT', 'TEXTAREA', 'SELECT'].includes(g.tagName)) return;
    const k = VBSettings.key(e); if (k === 'v' || k === 'sf' || k === 'oh') earlyOwe(k); else if (k === 'b' || k === ' ' || k === 'atk') EARLY.owe = null;
    if (k === 'v' || k === 'b' || k === ' ') EARLY.set = null;
    if (k === 'sf' || k === 'oh' || k === 'atk') { EARLY.q = null; EARLY.wait = false; EARLY.set = k !== 'atk' && earlySetWait() && !earlyTeach() ? { back: k === 'oh' } : null; return; }
    if (k === 'b') { EARLY.wait = false; earlyAdd('block', () => vbJump('block')); }
    else if (k === ' ') { EARLY.wait = false; earlyAdd('spike', () => vbJump('attack', true)); }
    else if (k === 'v') {
      EARLY.wait = (!!walk.dive && walk.dive.t > 0) || walk.down > 0;
      if (walk.keys.has('shift') && earlyAdd('dive', (q) => { if (!vbDive() && !walk.recv && !q.rel) earlyRecv(); })) { EARLY.wait = false; EARLY.owe = null; return; }
      earlyAdd('recv'); if (EARLY.q) EARLY.q.r = walk.recv;
    }
  }, true);
  addEventListener('keyup', (e) => { const k = VBSettings.key(e); earlyBack(k); if (k === 'v') { earlyUp('recv'); earlyUp('dive'); } if (EARLY.set && k === (EARLY.set.back ? 'oh' : 'sf')) EARLY.set = null; }, true);
  addEventListener('blur', () => { EARLY.q = null; EARLY.wait = false; EARLY.set = null; EARLY.owe = null; });
}
