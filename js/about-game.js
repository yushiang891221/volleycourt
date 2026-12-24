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
// 2026-12-12 使用者：創作想法寫成故事，一段話一張圖，往右滑看下一張
//   12-16：01～18 的字畫在圖上（inImg: true → 下面不另外顯示、字當圖片說明），擦英文寫中文的程式在 D:\開排球場\創作想法圖片\插畫\中文字版\relabel.py
//   STORY 一格一張：img＝圖片路徑（放 assets/img/story/，建議 16:9、webp、寬 1280 以內），text＝這一張的那段話（可用 \n 換行）
//   清單空的＝顯示「準備中」；換圖或改字後要把 CSS_VER、js/lobby.js 的 import ?v=、index.html 的 lobby.js?v= 一起加
const STORY = [   // 12-16 使用者給的字和順序；00＝封面（字畫在圖上），01～17＝宣傳片照片下半部插畫、18＝開始畫面插畫（註解＝原本照片編號，原檔在 D:\開排球場\創作想法圖片\插畫）
  { img: 'assets/img/story/00.webp?v=2', text: '' },   // 封面：致 每個喜歡打排球的人 2026
  { img: 'assets/img/story/01.webp?v=2', inImg: true, text: '對牆帶來了眼睛的乾、手臂的酸，卻沒有減少喜歡' },   // 照片 20
  { img: 'assets/img/story/02.webp?v=2', inImg: true, text: '系隊的練球很沒意義，但是最難忘的回憶' },   // 照片 14
  { img: 'assets/img/story/03.webp?v=2', inImg: true, text: '想打野場，但下雨所以只能待在司令台上' },   // 照片 4
  { img: 'assets/img/story/04.webp?v=2', inImg: true, text: '疫情的錯，只能在限動上打排球' },   // 照片 3
  { img: 'assets/img/story/05.webp?v=2', inImg: true, text: '很累，但目標都對' },   // 照片 5
  { img: 'assets/img/story/06.webp?v=2', inImg: true, text: '永遠第四的大Ｏ盃' },   // 照片 1
  { img: 'assets/img/story/07.webp?v=2', inImg: true, text: '永遠有一艘船會翻' },   // 照片 11
  { img: 'assets/img/story/08.webp?v=2', inImg: true, text: '看完排球少年 趕緊練球' },   // 照片 10
  { img: 'assets/img/story/09.webp?v=2', inImg: true, text: '少了銀牌，但不能重來' },   // 照片 16
  { img: 'assets/img/story/10.webp?v=2', inImg: true, text: '那天的晚霞' },   // 照片 17
  { img: 'assets/img/story/11.webp?v=2', inImg: true, text: '全身都是沙' },   // 照片 19
  { img: 'assets/img/story/12.webp?v=2', inImg: true, text: '到處打菜市場盃' },   // 照片 9
  { img: 'assets/img/story/13.webp?v=2', inImg: true, text: '沒贏 但有拚' },   // 照片 21
  { img: 'assets/img/story/14.webp?v=2', inImg: true, text: '從木板打到沙灘再打到田裡' },   // 照片 18
  { img: 'assets/img/story/15.webp?v=2', inImg: true, text: '汗水跟泥水' },   // 照片 13
  { img: 'assets/img/story/16.webp?v=2', inImg: true, text: '縫縫補補才有的相聚時光' },   // 照片 2
  { img: 'assets/img/story/17.webp?v=2', inImg: true, text: '球場下沒說的話，留在照片裡' },   // 照片 15
  { img: 'assets/img/story/18.webp?v=2', inImg: true, text: '球場上還能說的話，留在這裡' },   // 開始畫面下半部插畫（使用者 12-16 給的最後一頁）
];
const storyHtml = (list) => `<div class="ag-story" tabindex="0" aria-roledescription="故事" aria-label="創作想法故事，左右滑動或按方向鍵換頁">
  <div class="ag-track">${list.map((st, i) => `<figure class="ag-slide" aria-label="第 ${i + 1} 張，共 ${list.length} 張">${st.img ? `<img src="${esc(st.img)}" alt="${st.inImg ? esc(st.text) : ''}" loading="${i < 2 ? 'eager' : 'lazy'}" draggable="false">` : ''}<figcaption>${st.inImg ? '' : esc(st.text).replace(/\n/g, '<br>')}</figcaption></figure>`).join('')}</div>
  <div class="ag-story-nav"><button type="button" class="ag-prev" aria-label="上一張">‹</button><span class="ag-dots">${list.map((_, i) => `<i data-i="${i}"></i>`).join('')}</span><b class="ag-count">1 / ${list.length}</b><button type="button" class="ag-next" aria-label="下一張">›</button></div>
</div>`;
// 12-16 使用者：「把脆的帳號＋連結放進關於遊戲的首頁」→ 新增「首頁」排第一個（打開關於遊戲先看到這頁）
//   之後要加捐獻帳戶（帳號或 QR code）也放這頁 —— 使用者說「這還不要寫出來」，現在畫面上不放任何捐獻字樣
const SOCIAL = [
  { name: 'Threads', handle: '@playone.fyi', url: 'https://www.threads.com/@playone.fyi' },
];
// 12-22 使用者（宣傳線轉）「LINE 社群放進遊戲裡」→ 大廳上方（js/lobby-hud.js、js/lobby-mobile.js）＋這裡首頁；點了另開新分頁。網址三處要一起改
export const LINE_GROUP = 'https://line.me/ti/g2/CdxbsO3Ci1huLrYHM_twWUVyFrNpxQ4ceb4NZA';
const LINE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9L9.5 22l4.3-3.2C18.6 18 22 14.8 22 11c0-4.4-4.5-8-10-8z"/></svg>';
const lineHtml = `<div class="ag-social ag-line-row"><a class="ag-sns ag-line" href="${LINE_GROUP}" target="_blank" rel="noopener noreferrer"><span class="ag-sns-ic" aria-hidden="true">${LINE_SVG}</span><span class="ag-sns-txt"><small>LINE 社群</small><b>PLAYONE排球遊戲</b></span><i aria-hidden="true">${uiIcon('out')}</i></a></div>`;   // 放在「追蹤送噴漆」下面：點 LINE 不算追蹤脆
const socialHtml = (list) => `<div class="ag-social">${list.map((s) => `<a class="ag-sns" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"><span class="ag-sns-ic" aria-hidden="true">@</span><span class="ag-sns-txt"><small>${esc(s.name)}</small><b>${esc(s.handle)}</b></span><i aria-hidden="true">${uiIcon('out')}</i></a>`).join('')}</div><p class="ag-gift"><span class="ag-gift-img" aria-hidden="true"></span><span class="ag-gift-txt">追蹤送「問號」噴漆，到系統郵件領</span></p>`+ lineHtml;
// 12-16 使用者：點脆追蹤送「問號」噴漆，改成寄系統郵件領（js/follow-gift.js）：這裡點脆也算去過脆，回到遊戲後信裡就能領
const FOLLOW_SPRAY = 'qmark';
async function paintGift(box) {
  const { drawSpray } = await import('./spray.js');
  const im = box.querySelector('.ag-gift-img'); if (im && !im.firstChild) { const c = drawSpray(FOLLOW_SPRAY, 96); c.style.cssText = 'width:44px;height:44px'; im.append(c); }
  const { followClaimed } = await import('./follow-gift.js');
  let owner = 'guest'; try { const { authMode, getAccountService } = await import('./auth.js'); if (authMode() === 'account') owner = (await (await getAccountService()).signedIn()) || 'guest'; } catch { /* ignore */ }
  if (await followClaimed(owner)) { box.classList.add('got'); box.querySelector('.ag-gift-txt').textContent = '已拿到「問號」噴漆'; }
}
import { CHANGELOG } from './changelog.js?v=1216a';
import { uiIcon } from './ui-icons.js';
const logHtml = (list) => `<ol class="ag-log">${list.map((e) => `<li><b>${esc(e.d)}</b><ul>${e.t.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></li>`).join('')}</ol>`;
const PAGES = [
  { id: 'home', icon: 'home', title: '首頁', kicker: 'PLAY ONE', body: [], social: SOCIAL },
  { id: 'story', icon: 'bulb', title: '創作想法', kicker: 'PLAY ONE · 創作想法', body: [], story: STORY },   // 12-12 先藏起來；12-16 使用者給了圖和字，放回來
  { id: 'promo', icon: 'film', title: '宣傳影片', kicker: 'PLAY ONE · 宣傳影片', body: [], links: PROMO_LINKS },
  { id: 'log', icon: 'note', title: '更新紀錄', kicker: 'PLAY ONE · 更新紀錄', body: [], log: CHANGELOG },   // 12-16 使用者：關於遊戲新增更新紀錄（內容在 js/changelog.js）
  { id: 'support', icon: 'heart', title: '贊助資訊', kicker: 'PLAY ONE · 贊助', body: [], hidden: true },
].filter((p) => !p.hidden);
let dialog;
// 樣式也帶版本號（index.html 裡的 about-game.css 會被瀏覽器存 4 小時，改版後舊樣式蓋不掉）
const CSS_VER = '1216m';
const storySeen = () => { try { return localStorage.getItem('po.seen.story') === '1'; } catch { return true; } };   // 12-16 使用者「關於遊戲、創作想法亮紅點，提示要看」：點開創作想法才熄

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function ensureDialog() {
  if (dialog) return dialog;
  if (!document.querySelector(`link[href$="about-game.css?v=${CSS_VER}"]`)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `css/about-game.css?v=${CSS_VER}` }));
  dialog = document.createElement('dialog');
  dialog.id = 'about-game';
  dialog.setAttribute('aria-labelledby', 'about-game-title');
  dialog.innerHTML = `<header class="ag-top"><span aria-hidden="true">${uiIcon('ball')}</span><h2 id="about-game-title">關於遊戲</h2><button type="button" class="ag-close" aria-label="關閉">×</button></header>
    <div class="ag-layout"><nav class="ag-list" aria-label="關於遊戲">${PAGES.map((p) => `<button type="button" class="ag-row" data-page="${p.id}"><span class="ag-ic" aria-hidden="true">${uiIcon(p.icon)}</span><b>${esc(p.title)}</b>${p.id === 'story' && !storySeen() ? '<i class="ag-new" aria-label="還沒看過"></i>' : ''}</button>`).join('')}</nav>
    ${PAGES.map((p) => `<article class="ag-detail" data-page-detail="${p.id}" hidden><p class="ag-kicker">${esc(p.kicker)}</p><h3>${esc(p.title)}</h3>${p.body.map((t) => `<p>${esc(t)}</p>`).join('')}${p.social ? socialHtml(p.social) : ''}${(p.links || []).length ? `<div class="ag-videos">${p.links.filter((l) => ytOk(l.yt)).map(ytCard).join('')}</div>` : ''}${(p.log || []).length ? logHtml(p.log) : ''}${(p.story || []).length ? storyHtml(p.story) : ''}${p.body.length || (p.links || []).length || (p.story || []).length || (p.social || []).length || (p.log || []).length ? '' : '<p class="ag-soon">準備中，敬請期待</p>'}</article>`).join('')}</div>`;
  document.body.append(dialog);
  dialog.querySelector('.ag-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => storyMusic(false));   // 按 ×、點外面、按 Esc 都會走這裡
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.querySelectorAll('.ag-row').forEach((row) => row.addEventListener('click', () => select(row.dataset.page)));
  dialog.querySelectorAll('.ag-story').forEach(setupStory);
  dialog.querySelectorAll('.ag-gift').forEach((box) => { paintGift(box).catch(() => {}); box.parentElement.querySelectorAll('.ag-sns:not(.ag-line)').forEach((a) => a.addEventListener('click', () => import('./follow-gift.js').then((m) => m.goFollow()).catch(() => {}))); });   // 點脆＝去過脆（連結照常開新分頁）
  return dialog;
}

// 故事左右滑：手機手指滑、觸控板左右滑都是瀏覽器原生捲動（scroll-snap 一次停一張）；電腦另外有左右鍵、‹ › 按鈕、點圓點、滑鼠拖曳
function setupStory(box) {
  const track = box.querySelector('.ag-track'), n = track.children.length, dots = [...box.querySelectorAll('.ag-dots i')], count = box.querySelector('.ag-count');
  const prev = box.querySelector('.ag-prev'), next = box.querySelector('.ag-next');
  const cur = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const go = (i) => track.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * track.clientWidth, behavior: 'smooth' });
  const paint = () => { const i = Math.max(0, Math.min(n - 1, cur())); dots.forEach((d, k) => d.classList.toggle('on', k === i)); count.textContent = `${i + 1} / ${n}`; prev.disabled = i === 0; next.disabled = i === n - 1; };
  prev.addEventListener('click', () => go(cur() - 1)); next.addEventListener('click', () => go(cur() + 1));
  dots.forEach((d) => d.addEventListener('click', () => go(+d.dataset.i)));
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(cur() + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur() - 1); } });
  track.addEventListener('scroll', paint, { passive: true });
  // 滑鼠拖曳（觸控不走這裡，手機用原生滑動）
  let drag = null;
  track.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button !== 0) return; drag = { x: e.clientX, i: cur() }; track.setPointerCapture(e.pointerId); });
  track.addEventListener('pointerup', (e) => { if (!drag) return; const dx = e.clientX - drag.x; go(drag.i + (dx < -40 ? 1 : dx > 40 ? -1 : 0)); drag = null; });
  track.addEventListener('pointercancel', () => { drag = null; });
  new ResizeObserver(() => { track.scrollLeft = cur() * track.clientWidth; paint(); }).observe(track);
  paint();
}

// 12-16 使用者：點開創作想法，大廳音樂停掉、放這頁自己的音樂（離開這頁或關掉視窗就換回大廳音樂）
//   使用者 12-16 要「抒情感人、不要太悲傷」→ 選 Pixabay〈Moments (2025 ver.)〉Tomomi_Kato（Pixabay Content License，可商用、不用標作者、沒登記 YouTube Content ID）
//   https://pixabay.com/music/modern-classical-moments-2025-ver-333237/ ；壓成 128k、響度調成跟大廳音樂一樣（-15.5 LUFS）
//   音量照系統設定的音樂音量（js/bgm.js 的 VBBgm.target）
const STORY_MUSIC = 'assets/bgm/story-moments.mp3?v=1';
let storyAudio, storyFade = 0, storyOn = false;
// 切到別的分頁就暫停，回來還在創作想法才接著播
document.addEventListener('visibilitychange', () => {
  if (!storyAudio) return;
  if (document.hidden) storyAudio.pause();
  else if (storyOn) storyAudio.play().catch(() => {});
});
let storyVol = null;
const storyGet = () => (storyVol ? storyVol.v : storyAudio.volume), storySet = (x) => { if (storyVol) storyVol.v = x; else storyAudio.volume = x; };
function storyMusic(on) {
  globalThis.VBBgm?.duck(on);
  clearInterval(storyFade);
  if (on) {
    const goal = globalThis.VBBgm?.target?.() ?? 0.1;
    if (goal <= 0) return;
    if (!storyAudio) { storyAudio = new Audio(STORY_MUSIC); storyAudio.loop = true; storyAudio.volume = 0; storyVol = globalThis.VBVol?.wrap(storyAudio) || null; }   /* 12-17：iPhone 調不動 .volume → 走 VBVol（js/bgm.js） */
    storyOn = true;   // 已經在播（重點同一頁、淡出到一半又回來）就從現在的音量接著淡入
    storyAudio.play().catch(() => {});
    storyFade = setInterval(() => { storySet(Math.min(goal, storyGet() + goal / 30)); if (storyGet() >= goal) clearInterval(storyFade); }, 50);
  } else if (storyAudio && storyOn) {
    storyOn = false;
    // 12-16 使用者「手機大廳音樂跟創作故事的音樂同時放」：iPhone 不能用程式調音量（volume 一直是 1），以前等音量變 0 才停＝永遠不停 → 改成數步數，約 0.8 秒一定暫停
    const from = storyGet(); let i = 0;
    storyFade = setInterval(() => { i++; storySet(Math.max(0, from * (1 - i / 16))); if (i >= 16) { clearInterval(storyFade); storyAudio.pause(); } }, 50);
  }
}

function select(id) {
  const d = ensureDialog();
  storyMusic(id === 'story' && d.open);
  if (id === 'story' && d.open) { try { localStorage.setItem('po.seen.story', '1'); } catch { /* ignore */ } d.querySelector('.ag-new')?.remove(); const dot = document.getElementById('about-dot'); if (dot) dot.hidden = true; }
  d.querySelectorAll('.ag-row').forEach((row) => { if (row.dataset.page === id) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current'); });
  d.querySelectorAll('[data-page-detail]').forEach((detail) => { detail.hidden = detail.dataset.pageDetail !== id; });
}

export function openAboutGame() {
  const d = ensureDialog();
  // 電腦版大廳 body 有 zoom：把倍率給 CSS 換算視窗大小（手機 mobile-gate 會自己抵銷，不用）
  d.style.setProperty('--agz', document.documentElement.classList.contains('m-touch') ? 1 : (parseFloat(getComputedStyle(document.body).zoom) || 1));
  if (!d.open) d.showModal();
  select(PAGES[0].id);   // 先打開再選頁：創作想法的音樂要看視窗有沒有開
}
