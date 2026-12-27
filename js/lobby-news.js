// 12-07 使用者：大廳公告分則，像信箱一樣——左邊是一則一則的標題（沒看過的有紅點），右邊看內容
//   內容照舊寫在 index.html 的 #lobby-news（每則＝一個 h3 加下面的段落），這裡把它拆開、照順序排，再加上活動公告
//   順序：最新的在上面（七天活動、網址更新、維護公告、作者想說的話；七天活動有期限時，過了自動不顯示）；其他沒排到的放最後
import { WEEK_ON, TEST_SITE, WEEK_END, WEEK_END_TEXT, WEEK_FOREVER } from './ball-look.js';

// 12-07 使用者：不用編號、最新的在最上面（七天活動 → 網址更新 → 維護公告 → 作者的話）；封底跟著那一則走，不跟位置
const ORDER = ['手機操作', '稻田、雪地', '計分板', '體育館', '沙灘', '娛樂', '七天', '網址', '維護', '作者']   /* 12-09 娛樂模式公告放最上面；12-14 沙灘＋12 月更新放最上面；12-18 計分板換新、三摳！放最上面 */, COVER_OF = ['作者', '維護', '網址', '七天'];
// 12-07 使用者：左邊每封信底下有封底圖＋標題，用宣傳片的海報風背景（橘紅、青綠、球黃、深藍、米白＋網點、球場線、大圓弧）
//   用程式畫（不用另外下載圖檔），一則一種：作者＝橘紅＋米白圓弧、維護＝深藍＋黃圓弧、網址＝青綠＋球場、七天＝球黃＋球場線
const PO = { CLAY: '#D8583A', CLAY2: '#B9432A', TEAL: '#1E9489', TEAL2: '#14736B', SUN: '#FFB81C', SUN2: '#F29A00', NAVY: '#0B1B3A', NAVY2: '#1B3366', CREAM: '#FFF4DF', INK: '#101723' };
const COVERS = [
  { bg: PO.CLAY, dot: PO.CLAY2, ax: 0, ay: 1, arc: PO.CREAM },
  { bg: PO.NAVY, dot: PO.NAVY2, ax: 0, ay: 0, arc: PO.SUN },
  { bg: PO.TEAL, dot: PO.TEAL2, ax: 0, ay: 0, court: PO.CLAY },
  { bg: PO.SUN, dot: PO.SUN2, ax: 0.1, ay: 1.1, lines: true, dark: true },
];
const coverCache = {};
function cover(i) {
  if (coverCache[i]) return coverCache[i];
  const C = COVERS[i % COVERS.length], W = 480, H = 180, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); if (!g) return '';
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const dots = (col, ax, ay, step = 16, reach = 1.15) => { g.fillStyle = col; for (let y = -step; y < H + step; y += step) for (let x = -step; x < W + step; x += step) { const px = x + ((Math.round(y / step) & 1) ? step / 2 : 0), d = Math.hypot((px / W - ax) * 1.2, y / H - ay) / reach, r = step * 0.5 * (1 - d); if (r < 0.9) continue; g.beginPath(); g.arc(px, y, r, 0, 7); g.fill(); } };
  dots(C.dot, C.ax, C.ay);
  const court = (cx, cy, sc, rot, fillCol, col, lw) => { g.save(); g.translate(cx, cy); g.rotate(rot); if (fillCol) { g.fillStyle = fillCol; g.fillRect(-9 * sc, -4.5 * sc, 18 * sc, 9 * sc); } g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(-9 * sc, -4.5 * sc, 18 * sc, 9 * sc); g.beginPath(); for (const x of [-3, 0, 3]) { g.moveTo(x * sc, -4.5 * sc); g.lineTo(x * sc, 4.5 * sc); } g.stroke(); g.restore(); };
  if (C.arc) { g.fillStyle = C.arc; g.beginPath(); g.arc(W * 1.02, H * 0.5, H * 0.95, 0, 7); g.fill(); }
  if (C.court) court(W * 0.92, H * 0.55, 15, 0.22, C.court, 'rgba(255,255,255,.9)', 4);
  if (C.lines) { g.globalAlpha = 0.85; court(W * 0.66, H * 1.05, 22, -0.16, null, 'rgba(255,255,255,.8)', 5); g.globalAlpha = 1; }
  // 斜切彩帶（宣傳片轉場那種），左下一小條
  g.fillStyle = C.dark ? PO.INK : PO.CREAM; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(0, H - 14); g.lineTo(W * 0.42, H - 14); g.lineTo(W * 0.42 - 8, H); g.lineTo(0, H); g.fill(); g.globalAlpha = 1;
  try { coverCache[i] = c.toDataURL('image/png'); } catch { coverCache[i] = ''; }
  return coverCache[i];
}
const READ_KEY = 'vb.news.read';
const taipeiToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const readList = () => { try { const v = JSON.parse(localStorage.getItem(READ_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const markRead = (id) => { try { localStorage.setItem(READ_KEY, JSON.stringify([...new Set([...readList(), id])].slice(-40))); } catch {} };

// 七天登入禮物活動（只在七天任務開著、活動還沒結束時出現）
function weekItem() {
  if (!WEEK_ON || (!TEST_SITE && taipeiToday() > WEEK_END)) return null;
  const h = mk('h3', '', WEEK_FOREVER ? '新手七天禮物' : '七天登入禮物活動');
  const body = [
    mk('p', '', '為了感謝大家遊玩 Play One，我們準備了七天登入禮物，送給每一位來打球的你！'),
    mk('p', '', WEEK_FOREVER ? '<b>沒有期限，之後加入的人也拿得到。</b>' : `<b>限量活動，到 ${WEEK_END_TEXT} 結束。</b>`),
    mk('p', '', '謝謝大家願意給這個排球遊戲一個機會，希望大家玩得開心！'),
  ];
  return { h, body };
}

let built = false;
function build() {
  const box = document.getElementById('lobby-news'); if (!box || built) return;
  const title = box.querySelector('h2'), form = box.querySelector('form.buttons');
  // 把 h3＋後面的段落分成一則一則
  const items = []; let cur = null;
  for (const el of [...box.children]) {
    if (el === title || el === form) continue;
    if (el.tagName === 'H3') { cur = { h: el, body: [] }; items.push(cur); } else if (cur) cur.body.push(el);
  }
  if (!items.length) return;
  const w = weekItem(); if (w) items.push(w);
  const rank = (it) => { const t = it.h.textContent; const i = ORDER.findIndex((k) => t.includes(k)); return i < 0 ? ORDER.length : i; };
  items.sort((a, b) => rank(a) - rank(b));
  built = true;
  if (!document.getElementById('lobby-news-css')) { const l = document.createElement('link'); l.id = 'lobby-news-css'; l.rel = 'stylesheet'; l.href = 'css/lobby-news.css?v=4'; document.head.append(l); }
  const inbox = mk('div', 'news-inbox'), list = mk('nav', 'news-list'), view = mk('div', 'news-view');
  list.setAttribute('role', 'tablist'); list.setAttribute('aria-label', '公告列表'); view.setAttribute('role', 'tabpanel');
  const read = readList();
  const rows = items.map((it, i) => {
    const id = it.h.textContent.trim();
    const b = mk('button', 'news-row' + (read.includes(id) ? '' : ' unread')); b.type = 'button'; b.setAttribute('role', 'tab');
    const ci = COVER_OF.findIndex((k) => it.h.textContent.includes(k)), cv = COVERS[(ci < 0 ? i : ci) % COVERS.length], url = cover(ci < 0 ? i : ci);
    const img = it.h.dataset?.cover;   /* 12-09：h3 上寫 data-cover＝用那張圖當封底（不用程式畫的） */
    if (img) b.style.backgroundImage = `url(${img})`; else if (url) b.style.backgroundImage = `url(${url})`;
    if (cv.dark && !img) b.classList.add('dark');
    const tt = mk('span', 'news-tt'); tt.textContent = [...it.h.childNodes].filter((n) => !(n.nodeType === 1 && n.getAttribute('aria-hidden') === 'true')).map((n) => n.textContent).join('').trim();   // 封底上的標題只放字（不放表情符號）
    if (it.h.dataset?.tt) { tt.textContent = it.h.dataset.tt.replace('|', '\n'); tt.style.whiteSpace = 'pre'; }   /* 12-14：標題長的在封底上分兩行（h3 的 data-tt，用 | 分行） */
    b.append(tt, mk('i', 'news-dot'));
    const page = mk('article', 'news-page'); page.hidden = true; page.append(it.h, ...it.body);
    b.onclick = () => show(i);
    list.append(b); view.append(page);
    return { b, page, id };
  });
  let sel = 0;
  const seen = () => { if (!box.open) return; rows[sel].b.classList.remove('unread'); markRead(rows[sel].id); badge(); };   // 公告視窗真的開著、看到那一則才算讀過
  function show(i) {
    sel = i;
    rows.forEach((r, k) => { r.b.setAttribute('aria-selected', String(k === i)); r.b.classList.toggle('on', k === i); r.page.hidden = k !== i; });
    view.scrollTop = 0; seen();
  }
  function badge() { document.getElementById('news-open')?.classList.toggle('news-has-unread', rows.some((r) => r.b.classList.contains('unread'))); }
  inbox.append(list, view);
  title.after(inbox);
  show(0); badge();
  // 12-14：打開時從最上面看起（矮的視窗、手機會因為焦點在最下面的按鈕，一打開就捲到底）
  new MutationObserver(() => { if (box.open) { box.scrollTop = 0; requestAnimationFrame(() => { box.scrollTop = 0; }); } seen(); }).observe(box, { attributes: true, attributeFilter: ['open'] });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build, { once: true }); else build();
