// 12-24 使用者選的「5 號透明深色」：十五個功能介面同一套外框（斜切色帶標題＋貼紙、分頁在標題旁、右上關閉）。樣式在 css/lobby-kit.css。
//   面板本身的內容、按鈕、連線都不動：打開時才在最上面加一條標題、把原本的分頁搬上來，原本的標題列用 CSS 藏起來。
import { svg, STICKERS } from './lobby-art.js';

const C = { clay: '#D8583A', teal: '#1E9489', sun: '#FFB81C', blue: '#2D55D0', ink: '#3A4C78' };
// 選擇器: [標題, 色帶, 貼紙（圖示名或 STICKERS）, 原本的關閉鈕, 要搬到標題旁的分頁, 要留在標題列的東西, 圖示圓底色]
const K = {
  '#login-week': ['任務', 'clay', 'task', '.lw7-x', '.lw7-tabs', '', 'teal'],
  '#system-mail': ['郵件', 'blue', 'mail', '.sm-close', '', '', 'clay'],
  '#friends-panel': ['好友', 'teal', 'fr', '.fr-back', '.fr-tabs', '.fr-add', 'clay'],
  '#lobby-news': ['公告', 'sun', 'news', '', '', '', 'clay'],
  '.vb-settings': ['設定', 'ink', 'set', '[data-close]', ':scope > nav', '', 'clay'],
  '#profile-panel': ['個人檔案', 'blue', 'me', '.pf-x', '.pf-tabs', '[data-action]', 'clay'],
  '#about-game': ['關於遊戲', 'teal', 'info', '.ag-close', '', '', 'clay'],
  '#feedback-panel': ['匿名建議', 'clay', 'idea', '[data-close]', '.iq-tabs', '.iq-new', 'blue'],
  '#cup-panel': ['', 'sun', 'cup', '.cup-x', '', '.cup-back,h2', ''],
  '#equip-panel': ['造型', 'clay', 'jersey', '.lr-x', '', '.lr-tools', ''],
  '#shop-panel': ['商店', 'sun', 'shop', '', '', '.sp-coins', 'clay'],
  '#team-hub': ['球隊', 'teal', 'team', '.th-back', '.th-tabs', '', ''],
  '#rank-board': ['排行', 'sun', 'rank', 'form button', '', '.rb-scopes', ''],
  '#party-invite': ['邀請隊友', 'teal', 'fr', '.pi-x', '.pi-tabs', '', 'clay'],
  '#room-dialog': ['開房間', 'teal', 'door', '#cancel', '', '', 'clay'],
  '#jersey-designer': ['設計球衣', 'clay', 'jersey', '[data-act=cancel]', '', '', ''],
  '#cup-room': ['戰術板', 'teal', 'pen', '', '', '', 'clay'],
  '#l2-rooms': ['自訂房間', 'teal', 'door', '', '', '', 'clay'],
};
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const on = !!window.VBLobbyNew;

function dress(d) {
  if (!on || d._for || d.id === 'intro' || d.closest('#po-guide')) return;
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
    const name = d.querySelector('#room-name'), who = () => { const n = window.VBSettings?.values.nickname || '', P = globalThis.VBProfanity; return (P ? P.stripEmoji(n) : n) || '球友'; }; name.placeholder = '房間名稱'; const pw = d.querySelector('#password'); if (pw) pw.placeholder = '密碼（可不填）';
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

// ── 12-24 使用者「全部介面點了不要整個畫面切 上下還是要在」：大面板只換中間，不蓋全畫面 ──
//   用 show() 不用 showModal()：上面的功能列、下面的隊伍和聊天照樣按得到，按別顆就換過去。
//   左邊「玩」的（房間、練習）放在四條海報右邊；其他的放在上下兩排中間（左右兩邊先滑出去）。
const CENTER = '#l2-rooms, #room-dialog', de = document.documentElement, native = HTMLDialogElement.prototype.showModal;
const isKit = (d) => Object.keys(K).some((s) => d.matches(s));
let stack = [], hit = null;   // hit＝剛剛按的地方（從那個方向滑出來）
export const topPanel = () => { stack = stack.filter((d) => d.open && d.isConnected); return stack[stack.length - 1] || null; };
// 造型間有東西還沒儲存：先問，不關（面板自己的 _dirty／_ask，js/look-room.js）；then＝問完要接著做的事
const asked = (then) => { topPanel(); const g = stack.find((o) => o._dirty?.()); if (g) g._ask(then); return !!g; };
export const shut = (d) => { if (d._dirty?.()) { d._ask(); return; } d.querySelector(':scope > .k-h .k-x')?.click(); if (d.open) d.close(); };
export const shutAll = (then = null) => { if (asked(then)) return false; for (topPanel(); stack.length;) { const o = stack.pop(); if (o.open) shut(o); } return true; };
// 12-29 手機按大廳要順（使用者「手機按大廳介面不卡頓」）：第一次按要下載，0.06 秒還沒好就先出同一個外框，好了原地換成真的
let wait = null; const gone = new Map();   // gone＝還沒好就被關掉的：等一下好了也不要跳出來
export const unwait = (sel) => { if (wait && (!sel || wait._for === sel)) { const w = wait; wait = null; clearTimeout(w._t); w.close(); w.remove(); refresh(); } };
export const loading = (sel) => wait?._for === sel;
export const drop = () => { if (wait) gone.set(wait._for, performance.now()); unwait(); };
export function soon(sel) {   // 按完馬上叫；sel＝等一下會打開的面板
  drop(); gone.delete(sel); clearTimeout(soon.t);
  soon.t = setTimeout(() => {
    if (!on || !K[sel] || document.querySelector('dialog:modal') || [...document.querySelectorAll(sel)].some((d) => d.open) || asked()) return;
    const [title, cl, st, , , , sc] = K[sel], w = mk('dialog', 'k-wait'), h = mk('div', 'k-h'), s = mk('span', 'k-st' + (STICKERS[st] ? '' : ' rnd')), x = mk('button', 'k-x');
    w._for = sel; w.dataset.kit = cl; w.style.setProperty('--cl', C[cl]); w.style.setProperty('--fg', cl === 'sun' ? '#101723' : '#FFF4DF'); w.setAttribute('aria-label', title); w.setAttribute('aria-busy', 'true');
    s.innerHTML = STICKERS[st] || svg(st); if (sc) s.style.background = C[sc]; x.type = 'button'; x.setAttribute('aria-label', '關閉'); x.innerHTML = svg('x'); x.onclick = drop;
    h.append(s, mk('h2', '', title), mk('div', 'k-ex'), x); w.append(h, mk('i', 'k-dot')); document.body.append(w); put(w); wait = w; w._t = setTimeout(() => unwait(sel), 12000);
  }, 60);
}
function put(d) {
  if (d.open) return;
  if (!d._for) { clearTimeout(soon.t); for (const [q, t] of gone) if (d.matches(q)) { gone.delete(q); if (performance.now() - t < 12000) setTimeout(() => shut(d)); } const same = wait && d.matches(wait._for); d.classList.toggle('k-now', !!same); if (wait) { stack = stack.filter((o) => o !== wait); const w = wait; wait = null; clearTimeout(w._t); w.remove(); } }
  if (!hit?.dlg?.open && asked(() => put(d))) return; dress(d);
  if (!hit?.dlg?.open) for (topPanel(); stack.length;) { const o = stack.pop(); if (o.open && o !== d) shut(o); }   // 從面板裡面開的（例如球衣 → 設計球衣）疊在上面，關掉會回到原本那個
  d.style.setProperty('--fx', `${hit ? Math.round((hit.x / innerWidth - .5) * 300) : 0}px`); d.style.setProperty('--fy', `${hit ? Math.round((hit.y / innerHeight - .5) * 150) : 30}px`);
  stack.push(d); d.show(); refresh();
}
const refresh = () => {
  for (const d of document.querySelectorAll('dialog[open]')) { dress(d); d._onOpen?.(); d.querySelectorAll('select[data-kit]').forEach((s) => s._kit?.()); }
  const t = topPanel(), small = de.classList.contains('m-touch'), is = (d, q) => (d._for ? q.split(', ').includes(d._for.split(',')[0]) : d.matches(q)), kind = (d) => (!is(d, CENTER) || (small && is(d, '#room-dialog')) ? 'wide' : 'center'), z = t ? kind(t) : '';   // 比賽也是滿版，左邊滑走（12-24 使用者「大型盃賽是要滿的吧」）
  for (const d of stack) { d.classList.toggle('k-under', d !== t); d.dataset.zone = kind(d); }
  de.classList.toggle('kit-on', !!t); if (z) de.dataset.kz = z; else delete de.dataset.kz;
  window.VBLobbyBg?.hold('page', !!t?.matches('#cup-panel'));   // 盃賽蓋滿整個畫面：後面的影片看不到，先停
  if (refresh.t !== t) { refresh.t = t; dispatchEvent(new CustomEvent('vb-kit', { detail: t })); }
};
if (on) {
  HTMLDialogElement.prototype.showModal = function () { if (isKit(this) && !document.querySelector('dialog:modal')) put(this); else native.call(this); };   // 開始畫面、輸入暱稱這種全畫面視窗還開著：照原本的方式疊在它上面
  addEventListener('pointerdown', (e) => { hit = { x: e.clientX, y: e.clientY, dlg: e.target.closest?.('dialog[data-kit]') }; }, true);
  addEventListener('keydown', (e) => {   // Esc 關掉最上面那個（原本是瀏覽器做的）
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || document.querySelector('dialog:modal') || e.target.closest?.('.l2-chat')) return;
    const d = topPanel(); if (d && d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.open) shut(d);
  });
  document.addEventListener('close', refresh, true);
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
