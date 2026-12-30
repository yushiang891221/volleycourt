// 大廳公告：左邊一則一則（沒看過的有紅點），右邊是大圖＋一句重點＋一件事一張卡，其他收在「看更多」
//   12-28 使用者「公告是不是可以做得更好閱讀」。內容寫在 index.html 的 #lobby-news（一則＝一個 section，最新的在最上面），這裡只負責排版
import { WEEK_ON } from './ball-look.js';
import { I } from './lobby-art.js';

const ICON = { ...I,
  net: '<path d="M3 21V5M21 21V5M3 6h18M3 14h18M9 6v8M15 6v8M3 10h18"/>',
  eye: '<path d="M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  jump: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  hand: '<path d="M7 12V6.5a1.5 1.5 0 013 0V11V4.5a1.5 1.5 0 013 0V11V5.5a1.5 1.5 0 013 0V13v-3a1.5 1.5 0 013 0v5c0 4-2.5 6-6 6-3 0-4.5-1-6-3.5L4.5 14A1.5 1.5 0 017 12z"/>',
  cam: '<path d="M3 7h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
};
// 按鈕去哪裡：關掉公告、按大廳裡原本那顆（鎖頭、登入、紅點都照原本的）。那顆不在畫面上就不放按鈕
const GO = { four: '[data-k=four]', rank: '[data-k=rank]', room: '[data-k=room]', set: '[data-l2=set]', help: '[data-l2=set]' /* 設定的「控制」那頁，舉球輔助滑桿只有手機有 */, task: '[data-l2=task]', pen: '[data-l2=pen]', look: '#equip-open' };
const LEFT = ['four', 'rank', 'room'];   // 左邊那幾條：組隊、配對中不能按（會換掉模式）
const PHONE = matchMedia('(pointer: coarse)').matches;
const target = (k) => { if (k === 'help' && !PHONE) return null; const e = document.querySelector(k === 'look' ? GO[k] : `#l2 ${GO[k]}`); return !e || e.hidden || !e.isConnected || (LEFT.includes(k) && document.documentElement.classList.contains('l2-teaming')) ? null : e; };
const READ_KEY = 'vb.news.read';
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const readList = () => { try { const v = JSON.parse(localStorage.getItem(READ_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const markRead = (id) => { try { localStorage.setItem(READ_KEY, JSON.stringify([...new Set([...readList(), id])].slice(-40))); } catch {} };

// 設定打開後翻到有「舉球輔助」滑桿的那頁
function helpTab(n = 0) { const p = document.querySelector('.vb-settings[open] [data-sethelp]')?.closest('[role=tabpanel]'); if (p) document.getElementById(p.getAttribute('aria-labelledby'))?.click(); else if (n < 40) setTimeout(helpTab, 50, n + 1); }

function page(box, sec) {
  const { tt, when, cover, lead, go, gt } = sec.dataset, art = mk('article', 'news-page'), hero = mk('header', 'nw-hero'), tx = mk('div', 'nw-htx'), h = mk('div', 'nw-h', tt);
  h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '3'); paint(hero, cover);
  if (when) tx.append(mk('small', '', when)); tx.append(h, mk('div', 'nw-lead', lead)); hero.append(tx);
  const cards = mk('div', 'nw-cards'); const tr = 'tr' in sec.dataset; if (!tr) for (const e of [tx, cards]) e.dataset.raw = '';   // 公告內文沒翻：整段留中文，不要只換掉其中幾個字（按鈕、看更多照翻）。有 data-tr 的那則有翻
  if (go) { const b = mk('button', 'nw-go', gt); b.type = 'button'; b.dataset.to = go; b.onclick = () => { box.close(); setTimeout(() => { if (!document.querySelector('dialog[open]')) target(go)?.click(); if (go === 'help') helpTab(); }, 60); }; hero.append(b); }   // 關掉後會先問暱稱的話就不跳
  for (const p of sec.querySelectorAll('p')) {
    const c = mk('div', 'nw-card'), i = mk('i'), t = p.querySelector('b'), d = mk('div'), body = mk('span'); if (t) { t.remove(); d.append(t); } else c.classList.add('say'); i.setAttribute('aria-hidden', 'true');
    i.innerHTML = `<svg viewBox="0 0 24 24">${ICON[p.dataset.i] || ICON.ball}</svg>`; body.append(...p.childNodes); d.append(body); c.append(i, d); cards.append(c);
  }
  art.append(hero, cards);
  const ul = sec.querySelector('ul'); if (ul) { if (!tr) ul.dataset.raw = ''; const m = mk('details', 'nw-more'); m.append(mk('summary', '', '看更多'), ul); art.append(m); }
  return art;
}
const paint = (e, cover) => { if (cover.includes('/')) e.style.backgroundImage = `url(${cover})`; else e.classList.add('nw-' + cover); };   // 沒有圖的用海報底色（css/lobby-news.css）

let built = false;
function build() {
  const box = document.getElementById('lobby-news'); if (!box || built) return;
  const items = [...box.querySelectorAll(':scope > section')].filter((s) => { s.remove(); return WEEK_ON || s.dataset.go !== 'task'; }); if (!items.length) return;
  built = true;
  if (!document.getElementById('lobby-news-css')) { const l = document.createElement('link'); l.id = 'lobby-news-css'; l.rel = 'stylesheet'; l.href = 'css/lobby-news.css?v=5'; document.head.append(l); }
  const inbox = mk('div', 'news-inbox'), list = mk('nav', 'news-list'), view = mk('div', 'news-view');
  list.setAttribute('role', 'tablist'); list.setAttribute('aria-label', '公告列表'); view.setAttribute('role', 'tabpanel');
  const read = readList();
  const rows = items.map((sec, i) => {
    const { id, tt, when, cover } = sec.dataset, b = mk('button', 'news-row' + (read.includes(id) ? '' : ' unread')); b.type = 'button'; b.setAttribute('role', 'tab');
    paint(b, cover); const t = mk('span', 'news-tt', tt); if (!('tr' in sec.dataset)) t.dataset.raw = ''; if (when) t.append(mk('small', '', when));
    b.append(t, mk('i', 'news-dot')); b.onclick = () => show(i);
    const p = page(box, sec); p.hidden = true; list.append(b); view.append(p);
    return { b, page: p, id };
  });
  let sel = 0;
  const seen = () => { if (!box.open) return; rows[sel].b.classList.remove('unread'); markRead(rows[sel].id); badge(); };   // 公告視窗真的開著、看到那一則才算讀過
  function show(i) {
    sel = i;
    rows.forEach((r, k) => { r.b.setAttribute('aria-selected', String(k === i)); r.b.classList.toggle('on', k === i); r.page.hidden = k !== i; });
    view.scrollTop = 0; seen();
  }
  function badge() { document.getElementById('news-open')?.classList.toggle('news-has-unread', rows.some((r) => r.b.classList.contains('unread'))); }
  const gos = () => { for (const b of view.querySelectorAll('.nw-go')) b.hidden = !target(b.dataset.to); };
  inbox.append(list, view);
  box.querySelector('h2').after(inbox);
  show(0); badge();
  // 12-14：打開時從最上面看起（矮的視窗、手機會因為焦點在最下面的按鈕，一打開就捲到底）
  new MutationObserver(() => { if (box.open) { gos(); box.scrollTop = 0; requestAnimationFrame(() => { box.scrollTop = 0; }); } seen(); }).observe(box, { attributes: true, attributeFilter: ['open'] });
  addEventListener('vb-rooms', () => box.open && setTimeout(gos));   // 一進大廳公告就開著：連上台北後才知道有沒有 4 對 4
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build, { once: true }); else build();
