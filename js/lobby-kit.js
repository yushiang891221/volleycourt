// 12-24 使用者選的「5 號透明深色」：十五個功能介面同一套外框（斜切色帶標題＋貼紙、分頁在標題旁、右上關閉）。樣式在 css/lobby-kit.css。
//   面板本身的內容、按鈕、連線都不動：打開時才在最上面加一條標題、把原本的分頁搬上來，原本的標題列用 CSS 藏起來。
import { svg, STICKERS } from './lobby-art.js';

const C = { clay: '#D8583A', teal: '#1E9489', sun: '#FFB81C', blue: '#2D55D0', ink: '#3A4C78' };
// 選擇器: [標題, 色帶, 貼紙（圖示名或 STICKERS）, 原本的關閉鈕, 要搬到標題旁的分頁, 要留在標題列的東西, 圖示圓底色]
const K = {
  '#login-week': ['任務', 'clay', 'task', '.lw7-x', '', '', 'teal'],
  '#system-mail': ['郵件', 'blue', 'mail', '.sm-close', '', '', 'clay'],
  '#friends-panel': ['好友', 'teal', 'fr', '.fr-back', '.fr-tabs', '', 'clay'],
  '#lobby-news': ['公告', 'sun', 'news', '', '', '', 'clay'],
  '.vb-settings': ['設定', 'ink', 'set', '[data-close]', ':scope > nav', '', 'clay'],
  '#profile-panel': ['個人檔案', 'blue', 'fr', '.pf-x', '.pf-tabs', '[data-action]', 'clay'],
  '#about-game': ['關於遊戲', 'teal', 'info', '.ag-close', '', '', 'clay'],
  '#feedback-panel': ['匿名建議', 'clay', 'pen', '[data-close]', '', '', 'blue'],
  '#cup-panel': ['', 'sun', 'cup', '.cup-x', '', '.cup-back,h2', ''],
  '#equip-panel': ['球衣', 'clay', 'jersey', '.eqx-back', '', '.eqx-money', ''],
  '#team-hub': ['球隊', 'teal', 'team', '.th-back', '.th-tabs', '', ''],
  '#rank-board': ['排行', 'sun', 'rank', 'form button', '', '.rb-scopes', ''],
  '#party-invite': ['邀請隊友', 'teal', 'fr', '.pi-x', '.pi-tabs', '', 'clay'],
  '#room-dialog': ['開房間', 'teal', 'door', '#cancel', '', '', 'clay'],
  '#jersey-designer': ['設計球衣', 'clay', 'jersey', '', '', '', ''],
  '#l2-rooms': ['自訂房間', 'teal', 'door', '', '', '', 'clay'],
  '#l2-practice': ['練習', 'blue', 'ball', '', '', '', 'clay'],
};
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const on = !!window.VBLobbyNew;

function dress(d) {
  if (!on || d.id === 'intro' || d.closest('#po-guide')) return;
  const sel = Object.keys(K).find((s) => d.matches(s));
  if (!sel) { d.dataset.kitS = ''; return; }   // 小視窗（密碼、邀請、確認…）：只換底色和按鈕
  const [title, cl, st, close, nav, keep, sc] = K[sel];
  if (d.querySelector(':scope > .k-h') || (d.id === 'party-invite' && !d.classList.contains('pi'))) return;   // 邀請視窗第一次打開才組好
  d.dataset.kit = cl; d.style.setProperty('--cl', C[cl]); d.style.setProperty('--fg', cl === 'sun' ? '#101723' : '#FFF4DF');
  const old = () => (close ? d.querySelector(close) : null), h = mk('div', 'k-h'), s = mk('span', 'k-st' + (STICKERS[st] ? '' : ' rnd')); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = STICKERS[st] || svg(st); if (sc) s.style.background = C[sc];
  h.append(s); const keeps = keep ? [...d.querySelectorAll(keep)] : [];
  if (title) h.append(mk('h2', '', title)); else h.append(...keeps.splice(0));
  const tabs = nav && d.querySelector(nav); if (tabs) { tabs.classList.add('k-nav'); h.append(tabs); }
  const ex = mk('div', 'k-ex'); ex.append(...keeps); h.append(ex);
  const b = mk('button', 'k-x'); b.type = 'button'; b.setAttribute('aria-label', '關閉'); b.innerHTML = svg('x'); b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const x = old(); x ? x.click() : d.close(); }; h.append(b);
  d.prepend(h); extra[sel]?.(d, h);
}

// 個別面板要多做的事
const extra = {
  // 好友：「在線」變成一頁（原本大廳左邊的玩家名單整塊搬進來）
  '#friends-panel'(d) {
    const p = document.querySelector('.players.panel'), nav = d.querySelector('.fr-tabs'); if (!p || !nav) return;
    const b = mk('button', '', '在線'), n = mk('span', 'k-n'); b.type = 'button'; b.append(n); b.setAttribute('aria-pressed', 'false'); nav.append(b); d.append(p);
    const cnt = document.getElementById('player-count'), sync = () => { n.textContent = (cnt?.textContent.match(/\d+/) || [''])[0]; }; sync(); if (cnt) new MutationObserver(sync).observe(cnt, { childList: true, characterData: true, subtree: true });
    nav.addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return; const o = t === b; d.classList.toggle('k-online', o); b.setAttribute('aria-pressed', String(o)); }, true);
    d.addEventListener('close', () => { d.classList.remove('k-online'); b.setAttribute('aria-pressed', 'false'); });
  },
  // 設定：下拉選單換成一排按鈕（不用瀏覽器的下拉選單）；原本的 select 還在，按鈕只是幫忙選
  '.vb-settings'(d) { d.querySelectorAll('select').forEach(seg); },
  // 開房間：電腦照兩欄排、手機只留玩法和人數，其他收進「更多設定」
  '#room-dialog'(d) {
    const more = mk('button', 'k-more', '更多設定'); more.type = 'button'; more.onclick = () => { const o = d.classList.toggle('k-open'); more.textContent = o ? '收起' : '更多設定'; };
    d.querySelector('#room-opts')?.after(more);
    const name = d.querySelector('#room-name'), who = () => window.VBSettings?.values.nickname || '球友'; name.placeholder = '房間名稱'; const pw = d.querySelector('#password'); if (pw) pw.placeholder = '密碼（可不填）';
    d._onOpen = () => { if (!name.value.trim()) name.value = `${who()}的房間`.slice(0, 30); };
  },
};
function seg(s) {
  if (s.dataset.kit) return; s.dataset.kit = '1';
  const g = mk('div', 'k-seg'), many = s.options.length > 5; if (many) g.classList.add('many'); g.setAttribute('role', 'radiogroup');
  const row = s.closest('label'); if (row) { const r = mk('div', row.className); r.append(...row.childNodes); row.replaceWith(r); }   // label 裡放按鈕會誤觸第一顆
  if (s.dataset.raw !== undefined) g.dataset.raw = '';
  const draw = () => { g.replaceChildren(...[...s.options].filter((o) => o.textContent.trim()).map((o) => { const b = mk('button', '', o.textContent); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(o.value === s.value)); b.onclick = () => { s.value = o.value; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); draw(); }; return b; })); };
  draw(); s.after(g); s._kit = draw;
}

const refresh = () => {
  let big = false;
  for (const d of document.querySelectorAll('dialog[open]')) { dress(d); d._onOpen?.(); d.querySelectorAll('select[data-kit]').forEach((s) => s._kit?.()); if (d.dataset.kit) big = true; }
  document.documentElement.classList.toggle('kit-on', big);   // 大面板開著：後面的大廳按鈕先藏起來，只留背景
};
if (on) {
  new MutationObserver((rs) => { if (rs.some((r) => r.target.tagName === 'DIALOG' || r.removedNodes.length)) refresh(); }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
  new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.tagName === 'DIALOG') dress(n); refresh(); }).observe(document.body, { childList: true });
  addEventListener('vb-settings-change', () => document.querySelectorAll('dialog[open] select[data-kit]').forEach((s) => s._kit?.()));
  document.querySelectorAll('dialog').forEach(dress);
}
// 新面板用（js/lobby-panels.js）
export function panel(id) {
  let d = document.getElementById(id); if (d) return d;
  d = mk('dialog'); d.id = id; d.setAttribute('aria-label', K['#' + id][0]); d.append(mk('div', 'k-b')); d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); dress(d); return d;
}
