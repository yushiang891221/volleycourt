// 關於遊戲：大廳下方「系統郵件」旁邊的按鈕（js/lobby.js 綁 #about-open），樣式在 css/about-game.css
// 2026-12-07 使用者：之後要放創作想法、給大家贊助的資訊 → 先做好按鈕和頁面，內容還沒給就顯示「準備中」
//   要放內容：把文字寫進下面 PAGES 的 body（一段一個字串，會變成一個 <p>）
//   links：放外部網址（新分頁開），影片放 YouTube 等外站、不在本站播，不吃本站流量
// 2026-12-10 使用者：贊助資訊先隱藏（hidden: true，要開放時拿掉）；加一格宣傳影片（放連結）
// 宣傳影片：一支一張卡（標題＋YouTube 縮圖預覽，點了新分頁開 YouTube）；縮圖從 i.ytimg.com 載，不吃本站流量
//   yt＝YouTube 影片編號（youtu.be/ 後面那串）；清單空的＝顯示「準備中」
const PROMO_LINKS = [
  { yt: 'KZ43kpgtoL4', text: 'PlayOne 宣傳片' },
  { yt: 'LRCsYA-4ky4', text: 'PlayOne 新模式' },
];
const ytOk = (id) => /^[\w-]{11}$/.test(id);
const ytCard = (l) => `<a class="ag-video" href="https://youtu.be/${l.yt}" target="_blank" rel="noopener noreferrer"><b>${esc(l.text)}</b><span class="ag-thumb"><img src="https://i.ytimg.com/vi/${l.yt}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"><i aria-hidden="true"></i></span></a>`;
const PAGES = [
  { id: 'story', icon: '💡', title: '創作想法', kicker: 'PLAY ONE · 創作想法', body: [] },
  { id: 'promo', icon: '🎬', title: '宣傳影片', kicker: 'PLAY ONE · 宣傳影片', body: [], links: PROMO_LINKS },
  { id: 'support', icon: '🤝', title: '贊助資訊', kicker: 'PLAY ONE · 贊助', body: [], hidden: true },
].filter((p) => !p.hidden);
let dialog;
// 樣式也帶版本號（index.html 裡的 about-game.css 會被瀏覽器存 4 小時，改版後舊樣式蓋不掉）
const CSS_VER = '1210c';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function ensureDialog() {
  if (dialog) return dialog;
  if (!document.querySelector(`link[href$="about-game.css?v=${CSS_VER}"]`)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `css/about-game.css?v=${CSS_VER}` }));
  dialog = document.createElement('dialog');
  dialog.id = 'about-game';
  dialog.setAttribute('aria-labelledby', 'about-game-title');
  dialog.innerHTML = `<header class="ag-top"><span aria-hidden="true">🏐</span><h2 id="about-game-title">關於遊戲</h2><button type="button" class="ag-close" aria-label="關閉">×</button></header>
    <div class="ag-layout"><nav class="ag-list" aria-label="關於遊戲">${PAGES.map((p) => `<button type="button" class="ag-row" data-page="${p.id}"><span class="ag-ic" aria-hidden="true">${p.icon}</span><b>${esc(p.title)}</b></button>`).join('')}</nav>
    ${PAGES.map((p) => `<article class="ag-detail" data-page-detail="${p.id}" hidden><p class="ag-kicker">${esc(p.kicker)}</p><h3>${esc(p.title)}</h3>${p.body.map((t) => `<p>${esc(t)}</p>`).join('')}${(p.links || []).length ? `<div class="ag-videos">${p.links.filter((l) => ytOk(l.yt)).map(ytCard).join('')}</div>` : ''}${p.body.length || (p.links || []).length ? '' : '<p class="ag-soon">準備中，敬請期待</p>'}</article>`).join('')}</div>`;
  document.body.append(dialog);
  dialog.querySelector('.ag-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.querySelectorAll('.ag-row').forEach((row) => row.addEventListener('click', () => select(row.dataset.page)));
  return dialog;
}

function select(id) {
  const d = ensureDialog();
  d.querySelectorAll('.ag-row').forEach((row) => { if (row.dataset.page === id) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current'); });
  d.querySelectorAll('[data-page-detail]').forEach((detail) => { detail.hidden = detail.dataset.pageDetail !== id; });
}

export function openAboutGame() {
  const d = ensureDialog();
  select(PAGES[0].id);
  if (!d.open) d.showModal();
}
