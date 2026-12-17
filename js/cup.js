// 12-17 使用者「想要做一個招開比賽的介面 然後就是可以個人報名…要通知玩家在該時間上限若無…先試辦一個6打6真人的一場比賽」
//   12-17 使用者「應該是要多拉一個介面在球隊跟練習的中間」→ 大廳上方分頁列「練習」和「球隊」中間多一格「比賽」（要報名／要報到時亮紅點），
//   點開看規則、報名、退出、報到、名單、結果；沒有比賽時寫「目前沒有比賽」。
//   資料在 Supabase（supabase/058_cups.sql）；時間到分隊、開房、帶人進場、記結果由台北伺服器做（server/shared/cup.mjs）。
//   省流量：進大廳讀一次；視窗開著每 20 秒、到了報到開放／截止／開賽的時間點、伺服器提醒（大廳連線 k:'cup'）才再讀。
const CLOSE_MIN = 5;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TEAM = ['橘隊', '白隊'];
let cups = [], skew = 0, dlg = null, tab = null, openTimer = 0, edgeTimer = 0, busy = false, msg = '';

async function api(op, id) {
  if (globalThis.__vbCupApi) return globalThis.__vbCupApi(op, id);   // 開發預覽用的假資料
  const { authMode, getAccountService } = await import('./auth.js');
  if (authMode() !== 'account') return null;
  const s = await getAccountService(); if (!s || !(await s.signedIn()) || !s.cup) return null;
  return s.cup(op, id);
}
const now = () => Date.now() + skew;
const t = (c, k) => Date.parse(c[k]);
const checkinAt = (c) => t(c, 'starts_at') - c.checkin_min * 60e3, closeAt = (c) => t(c, 'starts_at') - CLOSE_MIN * 60e3;
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const day = (ms) => { const d = new Date(ms), w = '日一二三四五六'[d.getDay()]; return `${d.getMonth() + 1}/${d.getDate()}（${w}）${hm(ms)}`; };
const fmt = (c) => `${c.score_to} 分・${c.best_of === 1 ? '一局' : c.best_of === 3 ? '三局兩勝' : '五局三勝'}`;
// 大廳上方要顯示哪一場：還沒結束的優先，沒有就顯示 3 天內結束的
const main = () => cups.find((c) => ['open', 'teams', 'playing'].includes(c.status)) || cups.slice().reverse().find((c) => c.status === 'done') || null;
// 現在玩家該做什麼（亮點、按鈕）
function todo(c) {
  if (!c || c.status !== 'open') return '';
  const n = now(), me = c.me;
  if (!me) return n < t(c, 'signup_until') && c.n < c.max_entries ? 'join' : '';
  if (!me.checked && n >= checkinAt(c) && n < closeAt(c)) return 'checkin';
  return '';
}

function state(c) {
  const n = now(), me = c.me;
  if (c.status === 'cancelled') return `已取消${c.why ? '・' + esc(c.why) : ''}`;
  if (c.status === 'done') { const w = c.result?.win, s = c.result?.sets; return `${TEAM[w] || ''}奪冠${Array.isArray(s) ? `　${s[w]}：${s[1 - w]}` : ''}`; }
  if (c.status === 'playing') return me && me.side != null ? `比賽中・你在${TEAM[me.side]}` : '比賽中';
  if (c.status === 'teams') return me ? me.side != null ? `已分隊・你在${TEAM[me.side]}` : me.checked ? '已分隊・你是候補' : '已分隊・你沒有報到' : '已分隊';
  if (n < checkinAt(c)) return `報名 ${c.n}/${c.max_entries}・${hm(checkinAt(c))} 開放報到`;
  if (n < closeAt(c)) return `報到 ${c.checked}/${c.n}・${hm(closeAt(c))} 截止`;
  return '分隊中';
}

function buttons(c) {
  const n = now(), me = c.me, out = [];
  if (c.status === 'open') {
    if (!me && n < t(c, 'signup_until')) out.push(c.n < c.max_entries ? ['join', '報名', 1] : ['', '名額已滿', 0]);
    if (me && !me.checked && n >= checkinAt(c) && n < closeAt(c)) out.push(['checkin', '報到', 1]);
    if (me && me.checked) out.push(['', '已報到', 0]);
    if (me && n < closeAt(c)) out.push(['leave', '退出', 2]);
  }
  if (c.status === 'playing' && me && me.side != null) out.push(['enter', '回到比賽', 1]);
  return out;
}

function listHtml(c) {
  const L = Array.isArray(c.list) ? c.list : [];
  if (!L.length) return '<p class="cup-empty">還沒有人報名</p>';
  const name = (x) => `<li${x.checked ? ' class="ok"' : ''}>${esc(x.name)}</li>`;
  if (c.status === 'open') return `<ul class="cup-names">${L.map(name).join('')}</ul>`;
  const col = (k) => `<div><h4>${TEAM[k]}</h4><ul class="cup-names">${L.filter((x) => x.side === k).map((x) => `<li>${esc(x.name)}</li>`).join('')}</ul></div>`;
  const bench = L.filter((x) => x.side == null && x.checked);
  return `<div class="cup-teams">${col(0)}${col(1)}</div>` + (bench.length ? `<p class="cup-bench">候補　${bench.map((x) => esc(x.name)).join('、')}</p>` : '');
}

const CSS = `
#tab-cup .cup-dot { display: inline-block; width: 8px; height: 8px; margin-left: 5px; vertical-align: 3px; border-radius: 50%; background: #F2545B; box-shadow: 0 0 0 2px rgba(16,23,35,.6); animation: cup-blink 1.2s ease-in-out infinite; }
@keyframes cup-blink { 50% { opacity: .3; } }
#cup-panel { width: min(440px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); padding: 0; border: 2px solid #101723; border-radius: 8px; background: #0B1B3A; color: #FFF4DF;
  box-shadow: 6px 6px 0 rgba(16,23,35,.6); font: 15px/1.5 system-ui, sans-serif; overflow: auto; }
#cup-panel::backdrop { background: rgba(5,10,20,.55); }
#cup-panel header { display: flex; align-items: center; gap: 10px; padding: 12px 14px; background: #FFB81C; color: #101723; }
#cup-panel header h2 { flex: 1; margin: 0; font-size: 19px; font-weight: 900; color: #101723; -webkit-text-fill-color: #101723; background: none; text-shadow: none; letter-spacing: 0; }
#cup-panel .cup-x { width: 32px; height: 32px; border: 0; border-radius: 6px; background: #101723; color: #FFB81C; font-size: 16px; cursor: pointer; }
#cup-panel .cup-in { padding: 12px 14px 14px; }
#cup-panel .cup-when { margin: 0 0 6px; font-size: 17px; font-weight: 800; }
#cup-panel .cup-facts { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; padding: 0; list-style: none; }
#cup-panel .cup-facts li { padding: 2px 8px; border: 1px solid rgba(255,244,223,.25); border-radius: 4px; font-size: 13px; color: #C9D3E6; }
#cup-panel .cup-facts li.gold { border-color: #FFB81C; color: #FFB81C; }
#cup-panel .cup-state { margin: 0 0 10px; padding: 8px 10px; border-radius: 5px; background: rgba(255,244,223,.08); font-weight: 700; }
#cup-panel .cup-btns { display: flex; gap: 8px; margin: 0 0 10px; }
#cup-panel .cup-btns button { flex: 1; min-height: 42px; border: 2px solid #101723; border-radius: 6px; font: 900 16px system-ui, sans-serif; cursor: pointer; }
#cup-panel .cup-btns .b1 { background: #D8583A; color: #FFF4DF; } #cup-panel .cup-btns .b2 { flex: 0 0 90px; background: #1B3366; color: #C9D3E6; }
#cup-panel .cup-btns .b0 { background: transparent; border-color: rgba(255,244,223,.25); color: #A9B6D1; cursor: default; }
#cup-panel .cup-msg { margin: -4px 0 10px; color: #FF8A80; font-size: 13px; }
#cup-panel .cup-names { display: flex; flex-wrap: wrap; gap: 4px 6px; margin: 0; padding: 0; list-style: none; }
#cup-panel .cup-names li { padding: 1px 8px; border-radius: 4px; background: rgba(255,244,223,.08); font-size: 13px; }
#cup-panel .cup-names li.ok { background: rgba(30,148,137,.45); }
#cup-panel .cup-teams { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
#cup-panel .cup-teams h4 { margin: 0 0 4px; font-size: 14px; } #cup-panel .cup-teams div:first-child h4 { color: #F28C38; }
#cup-panel .cup-teams .cup-names { flex-direction: column; align-items: flex-start; }
#cup-panel .cup-bench, #cup-panel .cup-empty { margin: 8px 0 0; font-size: 13px; color: #A9B6D1; }`;

// 分頁列「練習」和「球隊」中間的「比賽」（分頁列在 index.html：nav.lobby-tabs；手機版會被搬進上方列，按鈕跟著走）
function drawTab() {
  if (!document.getElementById('cup-css')) { const st = document.createElement('style'); st.id = 'cup-css'; st.textContent = CSS; document.head.append(st); }
  if (!tab || !tab.isConnected) {
    const nav = document.querySelector('nav.lobby-tabs'); if (!nav) return;
    tab = document.getElementById('tab-cup') || document.createElement('button'); tab.id = 'tab-cup'; tab.type = 'button'; tab.onclick = () => openCup();
    nav.insertBefore(tab, document.getElementById('tab-team') || null);
  }
  const c = main(), need = todo(c);
  tab.innerHTML = `比賽${need ? '<i class="cup-dot" aria-hidden="true"></i>' : ''}`;
  tab.setAttribute('aria-label', need === 'checkin' ? '比賽（要報到）' : need === 'join' ? '比賽（可以報名）' : '比賽');
}

function drawDlg() {
  if (!dlg?.open) return;
  const c = main();
  if (!c) { dlg.querySelector('h2').textContent = '比賽'; dlg.querySelector('.cup-in').innerHTML = '<p class="cup-empty">目前沒有比賽</p>'; return; }
  const btn = buttons(c);
  dlg.querySelector('h2').textContent = c.name;
  dlg.querySelector('.cup-in').innerHTML = `<p class="cup-when">${day(t(c, 'starts_at'))} 開賽</p>
    <ul class="cup-facts"><li>6 對 6</li><li>${fmt(c)}</li>${c.min_lv > 1 ? `<li>Lv${c.min_lv} 以上</li>` : ''}<li class="gold">冠軍稱號「${esc(c.title)}」</li></ul>
    <p class="cup-state">${state(c)}</p>
    ${btn.length ? `<div class="cup-btns">${btn.map(([op, label, k]) => `<button type="button" class="b${k}"${op ? ` data-op="${op}"` : ' disabled'}${busy ? ' disabled' : ''}>${label}</button>`).join('')}</div>` : ''}
    ${msg ? `<p class="cup-msg" role="status">${esc(msg)}</p>` : ''}
    ${listHtml(c)}`;
}

async function act(op) {
  const c = main(); if (!c || busy) return;
  if (op === 'enter') { window.VBPartyBridge?.send?.({ k: 'cup-enter' }); msg = '帶你回到比賽…'; drawDlg(); return; }
  busy = true; msg = ''; drawDlg();
  try { const v = await api(op, c.id); if (v && v.id) { skew = Date.parse(v.now) - Date.now() || skew; cups = cups.map((x) => (x.id === v.id ? v : x)); } }
  catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; draw();
}

export async function openCup() {
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'cup-panel'; dlg.setAttribute('aria-label', '比賽');
    dlg.innerHTML = '<header><h2></h2><button type="button" class="cup-x" aria-label="關閉">✕</button></header><div class="cup-in"></div>';
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.cup-x')) dlg.close(); const b = e.target.closest('[data-op]'); if (b && !b.disabled) act(b.dataset.op); });
    dlg.addEventListener('close', () => { clearInterval(openTimer); openTimer = 0; msg = ''; });
    document.body.append(dlg);
  }
  if (!dlg.open) dlg.showModal();
  drawDlg(); load();
  clearInterval(openTimer); openTimer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 20e3);
}

function draw() {
  drawTab(); drawDlg();
  // 下一個時間點（報到開放、報到截止、開賽）過 5 秒再讀一次：按鈕、狀態跟著變
  clearTimeout(edgeTimer);
  const c = main(); if (!c || !['open', 'teams', 'playing'].includes(c.status)) return;
  const n = now(), next = [checkinAt(c), closeAt(c), t(c, 'starts_at')].find((x) => x > n);
  edgeTimer = setTimeout(() => load(), next ? Math.min(next - n + 5000, 6 * 3600e3) : 120e3);
}

export async function load() {
  try {
    const list = await api('list');
    if (!Array.isArray(list)) return;
    cups = list; const s = list[0] && Date.parse(list[0].now); if (s) skew = s - Date.now();
  } catch (e) { if (e?.notReady) cups = []; }
  draw();
}

// 伺服器提醒（大廳連線 k:'cup'）：報到開放、開賽前 10 分鐘還沒報到、分隊好了
addEventListener('vb-cup', (e) => {
  const m = e.detail || {};
  load().then(() => { if (m.e === 'checkin' && !dlg?.open) { openCup(); } });
});
window.VBCup = { load, open: openCup };
drawTab(); load();
