// ---------------------------------------------------------------- 局間休息（12-21）
// 使用者「局與局之間停 30 秒，畫面中間倒數。這段時間可以打字，也可以重選自己隊上的位置。兩隊都按「準備好了」就提早開始」
//   多局的比賽（三戰兩勝、五戰三勝）一局打完：主機（伺服器或開房的人）先不換局，停 BRK_SEC 秒；
//   真人可以按「準備好了」（所有真人都按了＝提早開始）、6 對 6 可以跟自己隊上的電腦換位置（下一局起照新位置站）；
//   打字用原本的比賽聊天（積分賽／盃賽只有隊伍頻道，對手和觀眾看不到）
// 12-26 使用者「暫停不能換比賽位置　局跟局中間可以重新選　然後可以有跟你想打的位置申請交換的功能」：
//   暫停中不能換位置（也不送站位）；局間點電腦的位置＝馬上換，點隊友的位置＝申請交換，他按「換」才換。一次只能申請一個人（再點一次取消）；被拒絕的這次休息不能再問同一個人
//   訊息：主機 → 大家 'vm' { e:'brk', n 下一局, left 剩幾秒, r 已準備的人, rot 每隊開局站位, role 角色, end }；
//                              ask 申請中 [[誰, 想跟誰換]]、no 被拒絕的 [[誰, 誰]]（主機是舊版就沒有這兩個 → 網頁不開放點隊友）
//         真人 → 主機 'vm' { e:'brkR' } 準備好了／{ e:'brkP', k } 想要自己隊第 k 個位置／{ e:'brkA', k, ok } 回答第 k 個位置那個人的申請
const BRK_SEC = 30;
// 12-22 暫停（使用者「每隊一局2次 15秒暫停」）：只有盃賽（伺服器開賽規則 rules.cup）；每隊每局 TO_MAX 次、每次 TO_SEC 秒。
//   死球時（得分後、下一球還沒擺好）馬上停；打球中、發球中按＝這一球打完才停。停的時候用局間休息同一塊：倒數、打字（12-26 起不能換位置），喊暫停的那隊可以提早結束
//   訊息：真人 → 主機 'vm' { e:'toR' } 喊暫停（暫停中喊的那隊再按＝提早結束）；主機 → 大家 'vm' { e:'to', n 每隊這局用了幾次, q 排隊等這球打完的隊, set 第幾局 }
//         暫停中的倒數照局間休息送 { e:'brk', to 哪一隊喊的, k 第幾次, ... }
const TO_SEC = 15, TO_MAX = 2;
let VM_CUPTO = false;   // 主機：這場是盃賽（vmApplyRoomRules 照開賽規則設）
const brkHumans = () => VM.team.flat().filter((x) => x && !VM.ai.has(x));
const brkAiId = (id) => typeof id === 'string' && /^ai[01]\d$/.test(id) && VM.ai.has(id);   // 真的電腦球員（斷線代打的真人不能被換走）
// 主機：一局打完（12-match-2v2.js vmPoint 的 nextSet）→ 先休息；沒有真人（電腦對打）就照以前直接換局
function vmBreakStart(fn) {
  if (!VM.on || !VM.host || !brkHumans().length) { fn(); return; }
  VM.brk = { until: VM.t + BRK_SEC, r: new Set(), n: VM.setNo + 1, sent: 0, ask: new Map(), no: new Set() };
  VM.next = { at: VM.brk.until, fn: () => { VM.brk = null; vmBreakSend(true); fn(); } };
  vmBreakSend();
}
function vmBreakPayload(end) {
  const B = VM.brk;
  if (end || !B) return { e: 'brk', end: 1 };
  const six = B.to == null && VM.six && VM.rot0 && VM.team[0]?.length === 6 && VM.team[1]?.length === 6;
  const role = {}; if (six) for (const id of VM.rot0.flat()) role[id] = VM.role[id];
  return { e: 'brk', n: B.n, left: Math.max(0, +(B.until - VM.t).toFixed(1)), r: [...B.r], ...(B.to != null ? { to: B.to, k: B.k } : {}), ...(six ? { rot: VM.rot0, role, tac: VM.tactics, ask: [...B.ask].filter((x) => !x.some((id) => VM.ai.has(id))), no: [...B.no].map((x) => x.split('>')) } : {}) };
}
function vmBreakSend(end) {
  const d = vmBreakPayload(end);
  if (VM.brk) VM.brk.sent = VM.t;
  if (NET.on && NET.tx) NET.tx.publish('vm', d);
  brkRecv(d, true);   // 主機自己（開房的人）也看得到；伺服器上 brkUi 是空殼
}
// 主機每一格（13-match-6v6.js vmUpdate）：每 5 秒補送一次（剛連回來的人也看得到倒數）
function vmBreakTick() { const B = VM.brk; if (B && VM.t - B.sent > 5) vmBreakSend(); }
// ---- 暫停（主機）
function toCount() { if (VM.toSet !== VM.setNo) { VM.toSet = VM.setNo; VM.toN = [0, 0]; VM.toQ = null; } return VM.toN; }   // 換局：次數重算
function vmToSend() { toCount(); const d = { e: 'to', n: VM.toN.slice(), q: VM.toQ ?? -1, set: VM.setNo }; if (NET.on && NET.tx) NET.tx.publish('vm', d); toRecv(d); }
function vmToAsk(t) {
  if (!VM.cupTo || VM.phase === 'over' || (t !== 0 && t !== 1)) return;
  const B = VM.brk;
  if (B) { if (B.to === t && VM.next) { B.until = Math.min(B.until, VM.t + 1); VM.next.at = B.until; vmBreakSend(); } return; }   // 暫停中喊的那隊再按：1 秒後提早結束（局間休息時不能喊）
  const n = toCount(); if (VM.toQ != null || n[t] >= TO_MAX) return;
  VM.toQ = t; vmToSend(); vmToTry();
}
// 每一格（13-match-6v6.js vmUpdate）：有人排隊喊暫停、現在是死球（得分後、下一球還沒擺）就停
function vmToTry() {
  if (VM.toQ == null || !VM.next || VM.brk || VM.phase === 'over') return;
  if (VM.next.end) { VM.toQ = null; vmToSend(); return; }   // 這一分打完整局（或整場）：不用暫停（局間會休息），排隊的取消、不算次數
  const t = VM.toQ, n = toCount(); VM.toQ = null; n[t]++;
  const nx = VM.next;
  VM.brk = { until: Math.max(nx.at, VM.t + TO_SEC), r: new Set(), n: VM.setNo, sent: 0, to: t, k: n[t] };
  VM.next = { at: VM.brk.until, fn: () => { VM.brk = null; vmBreakSend(true); nx.fn(); } };
  vmToSend(); vmBreakSend();
}
// 主機收到真人的「準備好了」／「換位置」／「暫停」
function vmBreakMsg(d, from) {
  if (!VM.on || !VM.host || typeof from !== 'string' || VM.ai.has(from)) return;
  const t = vmTeamOf(from); if (t < 0) return;
  if (d.e === 'toR') { vmToAsk(t); return; }
  const B = VM.brk; if (!B) return;
  if (d.e === 'brkR') {
    if (B.to != null) return;   // 暫停中沒有「準備好了」（喊的那隊按結束暫停）
    if (B.r.has(from)) B.r.delete(from); else B.r.add(from);   // 再按一次＝取消
    const hum = brkHumans();
    if (hum.length && hum.every((x) => B.r.has(x))) { B.until = Math.min(B.until, VM.t + 2); VM.next.at = B.until; }   // 大家都好了：2 秒後開始
    vmBreakSend(); return;
  }
  const rot = VM.rot0?.[t], k = d.k;   // 換的是下一局的開局位置
  if (B.to != null || !VM.six || !rot || rot.length !== 6 || !Number.isInteger(k) || k < 0 || k >= 6) return;   // 暫停中不能換位置
  const other = rot[k]; if (!rot.includes(from) || other === from) return;
  if (d.e === 'brkP') {
    if (brkAiId(other)) brkSwap(t, from, other);   // 電腦：馬上換
    else if (VM.ai.has(other)) return;   // 斷線被代打的隊友：沒辦法回答
    else if (B.ask.get(other) === from) brkSwap(t, from, other);   // 他也想跟我換：直接換
    else if (B.ask.get(from) === other) B.ask.delete(from);   // 再點一次＝取消申請
    else if (B.no.has(`${from}>${other}`)) return;
    else { B.ask.set(from, other); B.r.delete(other); }   // 他已經按準備好了：先取消，等他回答
    vmBreakSend();
  } else if (d.e === 'brkA' && B.ask.get(other) === from) {
    if (d.ok === 1 && !VM.ai.has(other)) brkSwap(t, from, other);
    else { B.ask.delete(other); B.no.add(`${other}>${from}`); }
    vmBreakSend();
  }
}
// 主機：同隊兩個人對調開局位置和角色；跟這兩個人有關的申請都作廢（位置已經不一樣了）
function brkSwap(t, a, b) {
  const rot = VM.rot0[t], i = rot.indexOf(a), j = rot.indexOf(b); rot[i] = b; rot[j] = a;
  if (VM.tactics !== 'rotation') { const r = VM.role[a]; VM.role[a] = VM.role[b]; VM.role[b] = r; }
  for (const [x, y] of [...VM.brk.ask]) if (x === a || x === b || y === a || y === b) VM.brk.ask.delete(x);
  brkRename(a); brkRename(b);
  if (typeof mrecRoles === 'function') mrecRoles();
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
function brkReady() { if (!BRK.on) return; const e = BRK.d?.to != null ? 'toR' : 'brkR'; if (VM.host) vmBreakMsg({ e }, vmMe()); else if (NET.on && NET.tx) NET.tx.publish('vm', { e }); }   // 暫停中：喊的那隊按＝結束暫停
const brkSay = (d) => { if (!BRK.on) return; if (VM.host) vmBreakMsg(d, vmMe()); else if (NET.on && NET.tx) NET.tx.publish('vm', d); };
function brkPick(k) { brkSay({ e: 'brkP', k }); }
function brkAnswer(k, ok) { brkSay({ e: 'brkA', k, ok: ok ? 1 : 0 }); }
// 畫面：中間一塊「第 2 局 30」＋準備好了＋自己隊的 6 個位置（點電腦＝換過去、點隊友＝申請交換；暫停中沒有）＋打字
function brkUi() {
  if (typeof document === 'undefined') return;
  if (!BRK.on || !VM.on) { if (BRK.el) BRK.el.hidden = true; clearInterval(BRK.iv); BRK.iv = 0; toBtn(); return; }   // 12-22 暫停結束：暫停鍵回來
  if (!BRK.el) {
    if (!document.getElementById('brk-css')) {
      const st = document.createElement('style'); st.id = 'brk-css';
      st.textContent = `#brk{position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:52;min-width:min(560px,92vw);padding:14px 18px 16px;background:rgba(16,23,35,.9);color:#FFF4DF;border:2px solid #FFB81C;border-radius:14px;text-align:center;font-family:'Noto Sans TC',sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45)}
#brk[hidden]{display:none}#brk .bk-h{display:flex;align-items:center;justify-content:center;gap:14px}#brk .bk-h b{font-size:22px;font-weight:900}#brk .bk-h strong{font:400 46px/1 Anton,'Noto Sans TC',sans-serif;color:#FFB81C;min-width:60px}
#brk .bk-r{margin:2px 0 10px;font-size:13px;opacity:.8}#brk .bk-pos{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:8px 0 12px}
#brk .bk-pos button{padding:6px 2px;border-radius:8px;border:1px solid rgba(255,244,223,.25);background:rgba(255,255,255,.06);color:inherit;font:700 12px/1.3 'Noto Sans TC',sans-serif;cursor:pointer}
#brk .bk-pos button b{display:block;font-size:14px}#brk .bk-pos button.me{background:#FFB81C;color:#101723;border-color:#FFB81C}#brk .bk-pos button.mate{opacity:.55;cursor:default}#brk .bk-pos button:disabled{cursor:default}
#brk .bk-pos button i{display:block;font-style:normal;font-size:11px;font-weight:900;color:#FFB81C}#brk .bk-pos button.wait{border-color:#FFB81C}
#brk .bk-ask{display:grid;gap:6px;margin:0 0 12px}#brk .bk-ask[hidden]{display:none}#brk .bk-ask div{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:7px 10px;border-radius:8px;background:#FFB81C;color:#101723;font-weight:900;font-size:15px}
#brk .bk-ask button{padding:7px 18px;border-radius:999px;border:0;background:#101723;color:#FFF4DF;font:900 14px 'Noto Sans TC',sans-serif;cursor:pointer}#brk .bk-ask button[data-ok="0"]{background:rgba(16,23,35,.18);color:#101723}
#brk .bk-sub{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 12px}#brk .bk-sub[hidden]{display:none}#brk .bk-sub small{width:100%;font-size:12px;opacity:.75}
#brk .bk-sub button{padding:6px 12px;border-radius:999px;border:1px solid #FFB81C;background:rgba(255,184,28,.12);color:#FFF4DF;font:800 13px 'Noto Sans TC',sans-serif;cursor:pointer}#brk .bk-sub button.arm{background:#FFB81C;color:#101723}
#brk .bk-act{display:flex;gap:10px;justify-content:center}#brk .bk-act button{padding:9px 22px;border-radius:999px;border:0;font:900 15px 'Noto Sans TC',sans-serif;cursor:pointer}
#brk .bk-go{background:#22A99A;color:#fff}#brk .bk-go.on{background:#FFF4DF;color:#101723}#brk .bk-chat{background:rgba(255,255,255,.14);color:#FFF4DF}
@media (max-height:500px){#brk{top:6%;padding:8px 12px 10px}#brk .bk-h strong{font-size:32px}#brk .bk-h b{font-size:17px}#brk .bk-pos{margin:4px 0 8px}#brk .bk-act button{padding:7px 16px}}`;
      document.head.append(st);
    }
    const el = document.createElement('div'); el.id = 'brk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '局間休息');
    el.innerHTML = '<div class="bk-h"><b></b><strong></strong></div><p class="bk-r"></p><div class="bk-ask" hidden></div><div class="bk-pos"></div><div class="bk-sub" hidden></div><div class="bk-act"><button type="button" class="bk-go">準備好了</button><button type="button" class="bk-chat">打字</button></div>';
    el.querySelector('.bk-go').onclick = () => brkReady();
    el.querySelector('.bk-chat').onclick = () => window.RoomChat?.open?.();
    el.querySelector('.bk-sub').onclick = (e) => { const b = e.target.closest('button[data-bk]'); if (b && typeof cupBenchPick === 'function') cupBenchPick(Number(b.dataset.bk), b.dataset.n || ''); };   // 12-22 盃賽替補
    el.querySelector('.bk-pos').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b && !b.disabled) brkPick(Number(b.dataset.k)); };
    el.querySelector('.bk-ask').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) brkAnswer(Number(b.dataset.k), b.dataset.ok === '1'); };
    document.body.append(el); BRK.el = el;
  }
  const el = BRK.el, d = BRK.d, me = vmMe(), t = vmTeamOf(me), player = t >= 0 && !(typeof CUP_WATCH !== 'undefined' && CUP_WATCH), hum = brkHumans(), r = new Set(Array.isArray(d.r) ? d.r : []);
  el.hidden = false;
  const to = d.to === 0 || d.to === 1 ? d.to : -1;   // 12-22 暫停（哪一隊喊的）
  el.querySelector('.bk-h b').textContent = to >= 0 ? (t >= 0 && player ? (to === t ? '我方暫停' : '對方暫停') : `${vmTeamLabel(to)}暫停`) : `第 ${Math.max(2, d.n | 0)} 局・休息`;
  el.querySelector('.bk-r').textContent = to >= 0 ? `這局第 ${Math.max(1, d.k | 0)} 次` : `準備好了 ${hum.filter((x) => r.has(x)).length}/${hum.length}・都準備好就提早開始`;
  const go = el.querySelector('.bk-go'), mine = r.has(me);
  if (to >= 0) { go.hidden = !player || to !== t; go.classList.remove('on'); go.textContent = '結束暫停'; }
  else { go.hidden = !player; go.classList.toggle('on', mine); go.textContent = mine ? '取消準備' : '準備好了'; }
  toBtn();
  el.querySelector('.bk-chat').hidden = !player || !window.RoomChat;
  const pos = el.querySelector('.bk-pos'), rot = player && Array.isArray(d.rot) ? d.rot[t] : null;
  const askEl = el.querySelector('.bk-ask');
  pos.hidden = to >= 0 || !rot || rot.length !== 6; askEl.hidden = true;   // 暫停中不能換位置（伺服器還沒更新、照樣送站位時也不畫）
  if (!pos.hidden) {
    const rr = ['MB', 'OPP', 'S', 'OH', 'MB', 'OH'];   // 輪轉分工（16-venues-and-small-team-ai.js vm6SyncRotationRoles）
    const roleOf = (k) => { const x = d.tac === 'rotation' ? rr[k] : (d.role?.[rot[k]] || V6_ROLES[k]); return V6_NAME[x] || x; };
    const nameOf = (id) => String(VM.names?.[id] || NET.peers?.get?.(id)?.n || '隊友').replace(/[<>&"]/g, '').slice(0, 8);
    const can = Array.isArray(d.ask), has = (L, a, b) => Array.isArray(L) && L.some((x) => Array.isArray(x) && x[0] === a && x[1] === b);   // can：主機有申請交換
    pos.innerHTML = rot.map((id, k) => {
      if (id === me) return `<button type="button" data-k="${k}" class="me" disabled><b>${roleOf(k)}</b>你</button>`;
      if (brkAiId(id)) return `<button type="button" data-k="${k}"><b>${roleOf(k)}</b>電腦</button>`;
      const wait = has(d.ask, me, id), no = has(d.no, me, id), on = can && !no && !VM.ai.has(id);
      return `<button type="button" data-k="${k}" class="${wait ? 'wait' : on ? '' : 'mate'}"${on ? '' : ' disabled'}><b>${roleOf(k)}</b><span>${nameOf(id)}</span>${no ? '<i>他不換</i>' : wait ? '<i>等他回答</i>' : on ? '<i>申請交換</i>' : ''}</button>`;
    }).join('');
    const mineK = rot.indexOf(me), inc = can ? rot.map((id, k) => [id, k]).filter(([id]) => id !== me && has(d.ask, id, me)) : [];   // 想跟我換的人
    askEl.hidden = !inc.length;
    askEl.innerHTML = mineK < 0 ? '' : inc.map(([id, k]) => `<div><span>${nameOf(id)}想跟你換，你打${roleOf(k)}</span><button type="button" data-k="${k}" data-ok="1">換</button><button type="button" data-k="${k}" data-ok="0">不換</button></div>`).join('');
  }
  // 12-22 盃賽替補：自己隊在觀眾席的替補，按「換某某上場」（按兩次）＝自己下場、他上場
  const sub = el.querySelector('.bk-sub'), bl = player && VM.cupTo && typeof CUPB !== 'undefined' ? (CUPB.bl?.[t] || []).filter((x) => x && x.in) : [];
  if (player && VM.cupTo && typeof cupBenchAsk === 'function') cupBenchAsk();
  sub.hidden = !bl.length;
  if (bl.length) sub.innerHTML = '<small>替補</small>' + bl.map((x) => { const n = String(x.n || '球友').slice(0, 20), key = (x.k | 0) + ':' + n, arm = CUPB.arm === key, esc = (v) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), sh = esc(n.slice(0, 8)); return `<button type="button" data-bk="${x.k | 0}" data-n="${esc(n)}"${arm ? ' class="arm"' : ''}>${arm ? `再按一次：你下場、${sh} 上場` : `換 ${sh} 上場`}</button>`; }).join('');
  const tick = () => { if (!BRK.on || !VM.on) { brkUi(); toBtn(); return; } el.querySelector('.bk-h strong').textContent = String(Math.max(0, Math.ceil((BRK.until - performance.now()) / 1000))); };
  tick(); if (!BRK.iv) BRK.iv = setInterval(tick, 250);
}

// ---- 暫停（大家）：收到每隊用了幾次、誰在排隊；計分板上的「暫停」鍵（盃賽、自己在場上才有）
function toRecv(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.n) || d.n.length !== 2) return;
  const q = d.q === 0 || d.q === 1 ? d.q : null, was = VM.toQc;
  VM.toC = { n: d.n.map((x) => Math.max(0, Math.min(TO_MAX, x | 0))), set: d.set | 0 }; VM.toQc = q;
  if (q != null && q !== was) { const me = vmTeamOf(vmMe()); vmSay(`${me >= 0 && !(typeof CUP_WATCH !== 'undefined' && CUP_WATCH) ? (q === me ? '我方' : '對方') : vmTeamLabel(q)}喊暫停：這球打完暫停`, 'srv', 2600); }
  toBtn();
}
function toAsk() { if (!VM.on || !VM.cupTo) return; if (VM.host) vmBreakMsg({ e: 'toR' }, vmMe()); else if (NET.on && NET.tx) NET.tx.publish('vm', { e: 'toR' }); }
function toBtn() {
  if (typeof document === 'undefined') return;
  const sb = document.querySelector('#vm-hud .vm-sb'); if (!sb) return;
  let b = document.getElementById('vm-to');
  const t = vmTeamOf(vmMe()), show = VM.on && VM.cupTo && VM.phase !== 'over' && t >= 0 && !(typeof CUP_WATCH !== 'undefined' && CUP_WATCH) && !BRK.on;
  if (!show) { if (b) b.hidden = true; return; }
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'vm-to'; b.onclick = () => { toAsk(); b.blur(); }; sb.insertBefore(b, document.getElementById('vm-x')); }
  const used = VM.toC && VM.toC.set === VM.setNo ? VM.toC.n[t] : 0, left = Math.max(0, TO_MAX - used), q = VM.toQc != null;
  b.hidden = false; b.disabled = !left || q;
  b.textContent = q && VM.toQc === t ? '這球打完暫停' : `暫停 ${left}`;
}
