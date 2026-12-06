// 12-07 使用者：大廳公告分則，像信箱一樣——左邊是一則一則的標題（沒看過的有紅點），右邊看內容
//   內容照舊寫在 index.html 的 #lobby-news（每則＝一個 h3 加下面的段落），這裡把它拆開、照順序排，再加上活動公告
//   順序：1 作者想說的話、2 維護公告、3 網址更新、4 七天登入禮物活動（活動到 1/1，之後自動不顯示）；其他沒排到的放最後
import { WEEK_ON, TEST_SITE } from './ball-look.js';

const ORDER = ['作者', '維護', '網址', '七天'];
const READ_KEY = 'vb.news.read';
const WEEK_END = '2027-01-01';
const taipeiToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const readList = () => { try { const v = JSON.parse(localStorage.getItem(READ_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const markRead = (id) => { try { localStorage.setItem(READ_KEY, JSON.stringify([...new Set([...readList(), id])].slice(-40))); } catch {} };

// 七天登入禮物活動（只在七天任務開著、活動還沒結束時出現）
function weekItem() {
  if (!WEEK_ON || (!TEST_SITE && taipeiToday() > WEEK_END)) return null;
  const h = mk('h3', '', '<span aria-hidden="true">🎁</span> 七天登入禮物活動');
  const body = [
    mk('p', '', '<b>限量活動，到 1/1 結束！</b>第一次進大廳就開始算第一天，每天 5 個任務全部完成就能領當天的禮物。'),
    mk('p', '', '🎧 第 1 天：耳罩式耳機（6 色，每個顏色的練習音樂、比賽 DJ 都不一樣）<br>🎨 第 2、4、6 天：噴漆（T 輪盤使用）<br>🏐 第 3 天：紅白藍膠面球　🌀 第 5 天：紅綠白旋風球<br>👕 第 7 天：限量 T 恤（四款字選一款）'),
    mk('p', '', '每一天的任務打開後就一直累積，不用當天做完。點大廳右上角的「🎁 七天任務」開始！'),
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
  if (!document.getElementById('lobby-news-css')) { const l = document.createElement('link'); l.id = 'lobby-news-css'; l.rel = 'stylesheet'; l.href = 'css/lobby-news.css?v=1'; document.head.append(l); }
  const inbox = mk('div', 'news-inbox'), list = mk('nav', 'news-list'), view = mk('div', 'news-view');
  list.setAttribute('role', 'tablist'); list.setAttribute('aria-label', '公告列表'); view.setAttribute('role', 'tabpanel');
  const read = readList();
  const rows = items.map((it, i) => {
    const id = it.h.textContent.trim();
    const b = mk('button', 'news-row' + (read.includes(id) ? '' : ' unread')); b.type = 'button'; b.setAttribute('role', 'tab');
    b.append(mk('span', 'news-no', String(i + 1)), mk('span', 'news-tt', it.h.innerHTML), mk('i', 'news-dot'));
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
  new MutationObserver(seen).observe(box, { attributes: true, attributeFilter: ['open'] });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build, { once: true }); else build();
