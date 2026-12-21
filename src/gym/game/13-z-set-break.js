// ---------------------------------------------------------------- 局間休息（12-21）
// 使用者「局與局之間停 30 秒，畫面中間倒數。這段時間可以打字，也可以重選自己隊上的位置。兩隊都按「準備好了」就提早開始」
//   多局的比賽（三戰兩勝、五戰三勝）一局打完：主機（伺服器或開房的人）先不換局，停 BRK_SEC 秒；
//   真人可以按「準備好了」（所有真人都按了＝提早開始）、6 對 6 可以跟自己隊上的電腦換位置（下一局起照新位置站）；
//   打字用原本的比賽聊天（積分賽／盃賽只有隊伍頻道，對手和觀眾看不到）
//   訊息：主機 → 大家 'vm' { e:'brk', n 下一局, left 剩幾秒, r 已準備的人, rot 每隊開局站位, role 角色, end }；
//         真人 → 主機 'vm' { e:'brkR' } 準備好了／{ e:'brkP', k } 換到自己隊第 k 個位置
const BRK_SEC = 30;
const brkHumans = () => VM.team.flat().filter((x) => x && !VM.ai.has(x));
const brkAiId = (id) => typeof id === 'string' && /^ai[01]\d$/.test(id) && VM.ai.has(id);   // 真的電腦球員（斷線代打的真人不能被換走）
// 主機：一局打完（12-match-2v2.js vmPoint 的 nextSet）→ 先休息；沒有真人（電腦對打）就照以前直接換局
function vmBreakStart(fn) {
  if (!VM.on || !VM.host || !brkHumans().length) { fn(); return; }
  VM.brk = { until: VM.t + BRK_SEC, r: new Set(), n: VM.setNo + 1, sent: 0 };
  VM.next = { at: VM.brk.until, fn: () => { VM.brk = null; vmBreakSend(true); fn(); } };
  vmBreakSend();
}
function vmBreakPayload(end) {
  const B = VM.brk;
  if (end || !B) return { e: 'brk', end: 1 };
  const six = VM.six && VM.rot0 && VM.team[0]?.length === 6 && VM.team[1]?.length === 6;
  const role = {}; if (six) for (const id of VM.rot0.flat()) role[id] = VM.role[id];
  return { e: 'brk', n: B.n, left: Math.max(0, +(B.until - VM.t).toFixed(1)), r: [...B.r], ...(six ? { rot: VM.rot0, role, tac: VM.tactics } : {}) };
}
function vmBreakSend(end) {
  const d = vmBreakPayload(end);
  if (VM.brk) VM.brk.sent = VM.t;
  if (NET.on && NET.tx) NET.tx.publish('vm', d);
  brkRecv(d, true);   // 主機自己（開房的人）也看得到；伺服器上 brkUi 是空殼
}
// 主機每一格（13-match-6v6.js vmUpdate）：每 5 秒補送一次（剛連回來的人也看得到倒數）
function vmBreakTick() { const B = VM.brk; if (B && VM.t - B.sent > 5) vmBreakSend(); }
// 主機收到真人的「準備好了」／「換位置」
function vmBreakMsg(d, from) {
  const B = VM.brk; if (!VM.on || !VM.host || !B || typeof from !== 'string' || VM.ai.has(from)) return;
  const t = vmTeamOf(from); if (t < 0) return;
  if (d.e === 'brkR') {
    if (B.r.has(from)) B.r.delete(from); else B.r.add(from);   // 再按一次＝取消
    const hum = brkHumans();
    if (hum.length && hum.every((x) => B.r.has(x))) { B.until = Math.min(B.until, VM.t + 2); VM.next.at = B.until; }   // 大家都好了：2 秒後開始
    vmBreakSend(); return;
  }
  if (d.e === 'brkP') {
    const k = d.k, rot = VM.rot0?.[t];
    if (!VM.six || !rot || rot.length !== 6 || !Number.isInteger(k) || k < 0 || k >= 6) return;
    const j = rot.indexOf(from), other = rot[k]; if (j < 0 || j === k || !brkAiId(other)) return;   // 只能跟電腦換（不搶隊友的位置）
    rot[j] = other; rot[k] = from;
    if (VM.tactics !== 'rotation') { const a = VM.role[from]; VM.role[from] = VM.role[other]; VM.role[other] = a; }
    brkRename(other);
    if (typeof mrecRoles === 'function') mrecRoles();
    vmBreakSend();
  }
}
// 電腦球員的名條跟著新角色（AI・OH 這種；天梯電腦有自己的名字，不改）
function brkRename(id) {
  const a = VM.ai.get(id); if (!a || !/^AI・/.test(a.name || '') || VM.tactics === 'rotation') return;
  a.name = VM.names[id] = `AI・${V6_TAG[VM.role[id]] || ''}`;
  if (a.tag?.element) setTagText(a.tag.element, a.name);
}
// 大家（含主機自己）：收到休息狀態
const BRK = { on: false, until: 0, d: null, el: null, iv: 0 };
function brkRecv(d, local) {
  if (!d || typeof d !== 'object') return;
  if (d.end) { BRK.on = false; BRK.d = null; brkUi(); return; }
  if (!local && d.role && typeof d.role === 'object' && Array.isArray(d.rot) && d.rot.length === 2) {   // 加入的人：角色、名條跟著主機
    for (const [id, r] of Object.entries(d.role)) if (typeof id === 'string' && Object.hasOwn(V6_NAME, r) && VM.role[id] !== r) { VM.role[id] = r; brkRename(id); }
  }
  BRK.on = true; BRK.d = d; BRK.until = performance.now() + Math.max(0, Math.min(60, Number(d.left) || 0)) * 1000;
  brkUi();
}
function brkReady() { if (!BRK.on) return; if (VM.host) vmBreakMsg({ e: 'brkR' }, vmMe()); else if (NET.on && NET.tx) NET.tx.publish('vm', { e: 'brkR' }); }
function brkPick(k) { if (!BRK.on) return; if (VM.host) vmBreakMsg({ e: 'brkP', k }, vmMe()); else if (NET.on && NET.tx) NET.tx.publish('vm', { e: 'brkP', k }); }
// 畫面：中間一塊「第 2 局 30」＋準備好了＋自己隊的 6 個位置（點電腦的位置＝換過去）＋打字
function brkUi() {
  if (typeof document === 'undefined') return;
  if (!BRK.on || !VM.on) { if (BRK.el) BRK.el.hidden = true; clearInterval(BRK.iv); BRK.iv = 0; return; }
  if (!BRK.el) {
    if (!document.getElementById('brk-css')) {
      const st = document.createElement('style'); st.id = 'brk-css';
      st.textContent = `#brk{position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:40;min-width:min(560px,92vw);padding:14px 18px 16px;background:rgba(16,23,35,.9);color:#FFF4DF;border:2px solid #FFB81C;border-radius:14px;text-align:center;font-family:'Noto Sans TC',sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45)}
#brk[hidden]{display:none}#brk .bk-h{display:flex;align-items:center;justify-content:center;gap:14px}#brk .bk-h b{font-size:22px;font-weight:900}#brk .bk-h strong{font:400 46px/1 Anton,'Noto Sans TC',sans-serif;color:#FFB81C;min-width:60px}
#brk .bk-r{margin:2px 0 10px;font-size:13px;opacity:.8}#brk .bk-pos{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:8px 0 12px}
#brk .bk-pos button{padding:6px 2px;border-radius:8px;border:1px solid rgba(255,244,223,.25);background:rgba(255,255,255,.06);color:inherit;font:700 12px/1.3 'Noto Sans TC',sans-serif;cursor:pointer}
#brk .bk-pos button b{display:block;font-size:14px}#brk .bk-pos button.me{background:#FFB81C;color:#101723;border-color:#FFB81C}#brk .bk-pos button.mate{opacity:.55;cursor:default}#brk .bk-pos button:disabled{cursor:default}
#brk .bk-act{display:flex;gap:10px;justify-content:center}#brk .bk-act button{padding:9px 22px;border-radius:999px;border:0;font:900 15px 'Noto Sans TC',sans-serif;cursor:pointer}
#brk .bk-go{background:#22A99A;color:#fff}#brk .bk-go.on{background:#FFF4DF;color:#101723}#brk .bk-chat{background:rgba(255,255,255,.14);color:#FFF4DF}
@media (max-height:500px){#brk{top:6%;padding:8px 12px 10px}#brk .bk-h strong{font-size:32px}#brk .bk-h b{font-size:17px}#brk .bk-pos{margin:4px 0 8px}#brk .bk-act button{padding:7px 16px}}`;
      document.head.append(st);
    }
    const el = document.createElement('div'); el.id = 'brk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '局間休息');
    el.innerHTML = '<div class="bk-h"><b></b><strong></strong></div><p class="bk-r"></p><div class="bk-pos"></div><div class="bk-act"><button type="button" class="bk-go">準備好了</button><button type="button" class="bk-chat">打字</button></div>';
    el.querySelector('.bk-go').onclick = () => brkReady();
    el.querySelector('.bk-chat').onclick = () => window.RoomChat?.open?.();
    el.querySelector('.bk-pos').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b && !b.disabled) brkPick(Number(b.dataset.k)); };
    document.body.append(el); BRK.el = el;
  }
  const el = BRK.el, d = BRK.d, me = vmMe(), t = vmTeamOf(me), player = t >= 0 && !(typeof CUP_WATCH !== 'undefined' && CUP_WATCH), hum = brkHumans(), r = new Set(Array.isArray(d.r) ? d.r : []);
  el.hidden = false;
  el.querySelector('.bk-h b').textContent = `第 ${Math.max(2, d.n | 0)} 局・休息`;
  el.querySelector('.bk-r').textContent = `準備好了 ${hum.filter((x) => r.has(x)).length}/${hum.length}・都準備好就提早開始`;
  const go = el.querySelector('.bk-go'), mine = r.has(me); go.hidden = !player; go.classList.toggle('on', mine); go.textContent = mine ? '取消準備' : '準備好了';
  el.querySelector('.bk-chat').hidden = !player || !window.RoomChat;
  const pos = el.querySelector('.bk-pos'), rot = player && Array.isArray(d.rot) ? d.rot[t] : null;
  pos.hidden = !rot || rot.length !== 6;
  if (!pos.hidden) {
    const rr = ['MB', 'OPP', 'S', 'OH', 'MB', 'OH'];   // 輪轉分工（16-venues-and-small-team-ai.js vm6SyncRotationRoles）
    pos.innerHTML = rot.map((id, k) => {
      const role = d.tac === 'rotation' ? rr[k] : (d.role?.[id] || V6_ROLES[k]), who = id === me ? '你' : brkAiId(id) ? '電腦' : (VM.names?.[id] || NET.peers?.get?.(id)?.n || '隊友');
      const cls = id === me ? 'me' : brkAiId(id) ? '' : 'mate';
      return `<button type="button" data-k="${k}" class="${cls}"${cls ? ' disabled' : ''}><b>${V6_NAME[role] || role}</b>${String(who).replace(/[<>&"]/g, '').slice(0, 8)}</button>`;
    }).join('');
  }
  const tick = () => { if (!BRK.on || !VM.on) { brkUi(); return; } el.querySelector('.bk-h strong').textContent = String(Math.max(0, Math.ceil((BRK.until - performance.now()) / 1000))); };
  tick(); if (!BRK.iv) BRK.iv = setInterval(tick, 250);
}
