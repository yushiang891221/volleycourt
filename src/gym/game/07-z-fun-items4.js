// =====================================================================
// 道具模式（四）：同一球再抽一次＋電腦版道具欄放大
//   2026-12-09 使用者：同一球用完道具後，再碰球 5 次就可以再抽一次道具（真人重新轉拉霸、電腦直接拿）
//   2026-12-09 使用者：電腦版的道具欄太小、放在不顯眼的地方 → 電腦版放大、移到畫面下方體力條右邊（手機不動）
// =====================================================================
const IT_RE_N = 5;
const IT4 = { n: 0, ai: new Map(), ds: null, pc: '' };   // n＝自己用完道具後碰了幾下；ai＝每個電腦各自的次數；ds＝道具欄點點畫到哪
// 自己手上的用完了（沒有道具、沒在瞄準、沒在轉拉霸、也不是死球後等著轉）
function it4MeIdle() { return itOn() && itMyTeam() >= 0 && !IT.have.length && !IT.hold && !IT2.roll && !IT2.q; }
function it4Touch(id) {
  if (FUN.mode !== 'items' || !itOn() || RP.on || !id) return;
  if (id === vmMe() && it4MeIdle()) { if (++IT4.n >= IT_RE_N) { IT4.n = 0; itRollStart(); } IT.sig = ''; }
  if (VM.ai.has(id) && itAiOwner()) {
    const s = itAi(id); if (s.have.length) { IT4.ai.delete(id); return; }
    const n = (IT4.ai.get(id) || 0) + 1; if (n >= IT_RE_N) { IT4.ai.delete(id); itAiGive(id); } else IT4.ai.set(id, n);
  }
}
// 碰球：房主自己算（vmOnTouch）、加入者／伺服器裁判收到碰球事件（07-net）都會呼叫 hlTouch，一下只算一次
{ const prev = hlTouch; hlTouch = function (id) { const r = prev.apply(this, arguments); try { it4Touch(id); } catch (e) { if (IT.dbg) console.error(e); } return r; }; }
{ const prev = itNewRally; itNewRally = function () { IT4.n = 0; IT4.ai.clear(); IT4.ds = null; IT4.shTried = new Set(); return prev.apply(this, arguments); }; }
{ const prev = funItems; funItems = function () { IT4.n = 0; IT4.ai.clear(); IT4.ds = null; return prev.apply(this, arguments); }; }
// 電腦版道具欄：大一號、白框加粗
{ const st = document.createElement('style'); st.textContent = '#fun-items.pc{gap:10px}#fun-items.pc .fi-slot{width:72px;height:72px;border-radius:16px;font-size:44px;background:rgba(10,18,30,.72);box-shadow:0 0 0 3px #fff,0 4px 14px rgba(0,0,0,.45)}#fun-items.pc .fi-slot.sm{width:50px;height:50px;font-size:30px}#fun-items.pc .fi-slot.on{box-shadow:0 0 0 4px #FFE14D,0 0 22px #FFE14D}#fun-items.pc .fi-slot b{right:-8px;bottom:-8px;font-size:15px;padding:3px 6px}#fun-items.pc .fi-slot.q{font-size:46px;box-shadow:0 0 0 3px #FFF6D0,0 0 18px rgba(255,160,40,.85)}#fun-items.pc .fi-slot.roll{box-shadow:0 0 0 4px #FFB020,0 0 26px #FFB020}#fun-items.pc .fi-act{font-size:32px}#fun-items.pc .fi-dots{gap:5px}#fun-items.pc .fi-dots i{width:10px;height:10px}'; document.head.append(st); }
{ const prev = itHud; itHud = function (now) {
  prev.apply(this, arguments); const el = IT.el; if (!el || el.hidden) return;
  // 用完道具：道具格旁邊 5 個點＝再碰幾下球可以再抽
  const idle = it4MeIdle(), sig = idle ? String(IT4.n) : '';
  let d = el.querySelector('.fi-dots'); if (!d && idle) IT4.ds = null;
  if (sig !== IT4.ds) {
    IT4.ds = sig; if (d) d.remove(); d = null;
    if (idle) { d = document.createElement('span'); d.className = 'fi-dots'; d.innerHTML = Array.from({ length: IT_RE_N }, (_, i) => `<i${i < IT4.n ? ' class="on"' : ''}></i>`).join(''); const s = el.querySelector('.fi-slot'); if (s) s.after(d); else el.prepend(d); }
  }
  if (PHONE_VIEW) return;
  if (!el.classList.contains('pc')) el.classList.add('pc');
  if (frameNo % 30 === 0 || IT4.pc !== el.style.top) {   // 放在體力條右邊、底部對齊（舊的放在小地圖下面太不顯眼）
    const sta = document.getElementById('sta'), r = sta && sta.offsetParent ? sta.getBoundingClientRect() : null, ur = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { top: 0, left: 0 };
    const H = el.offsetHeight || 72;
    if (r && r.width) { el.style.left = Math.round(r.right - ur.left + 18) + 'px'; el.style.top = Math.round(r.bottom - ur.top - H) + 'px'; }
    else { el.style.left = Math.round(innerWidth / 2 + 200 - ur.left) + 'px'; el.style.top = Math.round(innerHeight - 40 - H - ur.top) + 'px'; }
    IT4.pc = el.style.top;
  }
}; }
// ---- 手上拿著道具就不能碰球（2026-12-10 使用者：拿道具就不能接球，除非把道具收回）
//   佔住手的：水球、香蕉、冰凍彈、磁鐵（按 R 拿出來瞄準＝IT.hold）、平底鍋（兩手拿著＝IT.pan）；其他道具按了就生效，不佔手
//   R 收回：水球、香蕉、冰凍彈、磁鐵收回去道具還在；平底鍋收掉就沒了（不然可以一直拿出來收回去）
//   平底鍋按 B 舉鍋擋球照舊（那就是它的用處）；磁鐵吸球不走這裡（itMagUse 自己發球）
function itHandsBusy() { return FUN.mode === 'items' && itOn() && (!!IT.hold || IT.pan > performance.now()); }
let it4HintT = 0;
function it4Blocked() {
  if (!itHandsBusy()) return false;
  const now = performance.now(); if (now - it4HintT > 1500) { it4HintT = now; toast(PHONE_VIEW ? '先收起道具才能打球' : `先按 ${itKeyName()} 收起道具才能打球`, 1100); }
  return true;
}
// 自己碰到球的地方（接球、上手接、舉球、Q／E 舉球、攻擊、推球）：手被佔住就碰不到，球直接過去
{ const prev = vbDoReceive; vbDoReceive = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = vbDoOverheadReceive; vbDoOverheadReceive = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = vbDoSet; vbDoSet = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = vbDoManualSet; vbDoManualSet = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = vbHitAttack; vbHitAttack = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = hitWorldBall; hitWorldBall = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = vmFreeBall; vmFreeBall = function () { if (it4Blocked()) return; return prev.apply(this, arguments); }; }
{ const prev = vbBlockTest; vbBlockTest = function () { if (FUN.mode === 'items' && itOn() && IT.hold) return; return prev.apply(this, arguments); }; }   // 拿著水球等攔網：手不算（平底鍋舉鍋照舊）
{ const prev = itUse; itUse = function () {   // 拿著平底鍋按 R＝收掉（鍋子沒了）
  if (!IT.hold && IT.pan > performance.now() && FUN.mode === 'items' && itOn()) { if (IT.pblk) return; itSend({ k: 'pan', off: 1 }); IT.pan = 0; return; }
  return prev.apply(this, arguments);
}; }
// ---- 電腦也照這個規則（2026-12-10 使用者）：電腦只有平底鍋會拿在手上（其他道具電腦直接用掉）
//   拿著鍋子碰不到球（engine/ai.js aiPanBusy）→ 房主那台在球過網到它那邊、輪到它們這隊打時替它收掉（像真人按 R），伺服器裁判時伺服器照著收（host.mjs）
{ const prev = itRecv; itRecv = function (d, from) {
  const r = prev.apply(this, arguments);
  if (d && d.k === 'pan' && FUN.mode === 'items' && VM.host && typeof d.by === 'string' && VM.ai.has(d.by)) { const a = VM.ai.get(d.by); if (d.off) a.panT = 0; else a.panSeq = VM.srvSeq; }
  return r;
}; }
{ const prev = itAiTick; itAiTick = function (now) {
  try { if (itOn() && itAiOwner() && VM.phase === 'rally') it4AiTick(now); } catch (e) { if (IT.dbg) console.error(e); }
  return prev.apply(this, arguments);
}; }
function it4AiTick(now) {
  const bm = VM.ball && VM.ball.m;
  if (bm) for (const [id, t] of IT.pans) {   // 球到自己這邊了：收鍋子
    if (!(t > now) || !VM.ai.has(id)) continue; const team = vmTeamOf(id); if (team < 0) continue;
    const [blx] = vmL(bm.position.x, bm.position.z); if (blx * vmSide(team) > 0.4) itSend({ k: 'pan', off: 1, by: id });
  }
  // 護盾（12-10 使用者：電腦丟道具太少）：以前只在對面道具快打到才開；現在對面每碰一下球都有機會先開
  if (now < (IT4.shT || 0)) return; IT4.shT = now + 250;
  const T = itTouch(); if (T.serve || T.team < 0) return;
  for (const [id, s] of IT.ai) {
    if (s.have[0] !== 'shield') continue; const team = vmTeamOf(id); if (team < 0 || T.team === team || itTeamShield(team, now)) continue;
    const key = `${id}|${T.team}|${T.n}|${VM.sc}`; if (IT4.shTried === undefined) IT4.shTried = new Set(); if (IT4.shTried.has(key)) continue; IT4.shTried.add(key);
    if (Math.random() > 0.35) continue;
    s.have.shift(); s.shield = now + SHIELD_MS; itSend({ k: 'shield', on: 1, by: id }); break;
  }
}
if (window.__funIT) Object.assign(window.__funIT, { IT4, busy: () => itHandsBusy(), touch4: (id) => it4Touch(id), blockTest: (b, h) => vbBlockTest(b, h), court: () => vbCourt() });   /* 本機測試用 */
