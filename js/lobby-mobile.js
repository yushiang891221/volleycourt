// 手機大廳（樣式在 css/lobby-mobile.css）：只在觸控裝置（js/mobile-gate.js 加的 html.m-touch）作用，電腦版不變
// 2026-12-05 使用者：手機介面很難按、多人反映 → 參考 PUBG 手機大廳重排，按鈕都放大到手指好按
//   上方固定一條：左邊我的資料（等級、經驗、金幣）、中間大分頁（大廳／自訂房間／練習／球隊）、右邊大圖示鈕（聊天、在線、設定、更多）
//   「更多」：其他功能（公告、成就、球衣、好友、排行榜、建議、郵件、連線與伺服器）從右上角掉下來的大格子
//   左下：積分賽模式＋大大的「開始配對」（樣式在 CSS，搬位置不用動 HTML）
//   聊天、在線：從右邊滑出的抽屜（原本就有）；點外面（半透明底）或 × 收起
(() => {
  if (!document.documentElement.classList.contains('m-touch')) return;
  // 12-11 使用者「手機版也試試看」電腦版那種大廳：上方連成一條（左橘中灰右綠）、左下三張圖卡＋大開始鍵、半透明浮在球館上、隊友站到場上
  //   樣式在 css/lobby-mobile.css 最後一段（html.po-hud-m）；隊友 3D 在 js/lobby-ranked.js slim()
  const hudM = window.top === window && new URLSearchParams(location.search).get('lobbygym') !== '1';
  if (hudM) document.documentElement.classList.add('po-hud-m');
  const body = document.body, $ = (id) => document.getElementById(id);
  const STATES = ['m-show-menu', 'm-show-players', 'm-show-chat'], foot = document.querySelector('footer');
  const isOn = (c) => body.classList.contains(c);
  let openedAt = 0;
  const open = (cls) => { const on = !isOn(cls); for (const c of STATES) body.classList.remove(c); if (on) { body.classList.add(cls); openedAt = performance.now(); } sync(); };
  const close = () => { for (const c of STATES) body.classList.remove(c); sync(); };
  const scrim = document.createElement('div'); scrim.className = 'm-scrim'; scrim.addEventListener('click', () => { if (performance.now() - openedAt > 400) close(); });   /* 真手機：手放開那一下的點擊會落在半透明底上 → 剛打開 0.4 秒內不算（2026-11-24 使用者：功能點了又縮回去） */
  const shell = $('lobby-shell') || body; shell.appendChild(scrim);

  // 上方列
  const bar = document.createElement('div'); bar.className = bar.id = 'm-topbar';
  const left = document.createElement('div'); left.className = 'm-tb-left';
  const mid = document.createElement('div'); mid.className = 'm-tb-mid';
  const right = document.createElement('div'); right.className = 'm-tb-right';
  bar.append(left, mid, right); shell.appendChild(bar);
  const sum = $('my-summary'); if (sum) left.appendChild(sum);   // 搬過來：id 不變，原本的程式照樣更新文字
  const tabs = document.querySelector('.lobby-tabs'); if (tabs) { mid.appendChild(tabs); tabs.addEventListener('click', close); }   // 換分頁時順便收起抽屜
  const icon = (name, label, html) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'm-tb-btn'; b.innerHTML = (name ? `<span data-icon="${name}"></span>` : '<span class="m-burger">☰</span>') + `<small>${label}</small>${html || ''}`; right.appendChild(b); return b; };
  const chat = icon('chat', '聊天', '<i hidden></i>');
  const players = icon('users', '在線', '<b id="m-pc">0</b>');
  // 12-16 使用者「把設定放進更多」：上方換成郵件（未讀數字在圖示上），設定留在「更多」格子裡
  const mail = $('mail-open');
  if (mail) { const ic = mail.querySelector('[data-icon]'), badge = $('mail-unread-badge'); mail.classList.add('m-tb-btn'); mail.innerHTML = ''; mail.append(...[ic, Object.assign(document.createElement('small'), { textContent: '郵件' }), badge].filter(Boolean)); mail.title = '系統郵件'; right.appendChild(mail); }
  // 12-22 使用者「LINE 社群放進遊戲裡」：連結另開新分頁（網址跟 js/about-game.js LINE_GROUP 一起改）
  const line = document.createElement('a'); line.className = 'm-tb-btn m-line'; line.href = 'https://line.me/ti/g2/CdxbsO3Ci1huLrYHM_twWUVyFrNpxQ4ceb4NZA'; line.target = '_blank'; line.rel = 'noopener noreferrer'; line.title = 'LINE 社群'; line.innerHTML = '<svg class="icon line-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9L9.5 22l4.3-3.2C18.6 18 22 14.8 22 11c0-4.4-4.5-8-10-8z"/></svg>' + '<small>LINE</small>'; right.appendChild(line);
  const more = icon('', '更多', '<i hidden></i>');   // 圖示由 js/lobby.js 晚一步畫上（data-icon），☰ 不用圖示
  chat.addEventListener('click', () => open('m-show-chat'));
  players.addEventListener('click', () => open('m-show-players'));
  more.addEventListener('click', () => open('m-show-menu'));

  // 連線狀態、換伺服器放進「更多」裡（原本在上方列，手機把上方列收掉了）
  const status = document.querySelector('header.top .status'); if (status && foot) foot.prepend(status);

  for (const sel of ['.players', '.chat']) { const p = document.querySelector(sel); if (!p) continue; const x = document.createElement('button'); x.type = 'button'; x.className = 'm-drawer-x'; x.setAttribute('aria-label', '收起來'); x.textContent = '×'; x.addEventListener('click', close); p.appendChild(x); }
  // 「更多」裡的按鈕按下去就收起來（原本的功能照常）；換伺服器例外，不然選不到
  if (foot) foot.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.id !== 'server-pick') setTimeout(close, 0); });

  // 在線人數跟著大廳的數字
  const pc = $('player-count'), syncCount = () => { const m = (pc && pc.textContent || '').match(/\d+/); $('m-pc').textContent = m ? m[0] : '0'; };
  if (pc) new MutationObserver(syncCount).observe(pc, { childList: true, characterData: true, subtree: true }); syncCount();
  // 聊天收起來時有新留言：聊天鈕亮紅點
  const msgs = $('messages'), dot = chat.querySelector('i');
  if (msgs) new MutationObserver(() => { if (!isOn('m-show-chat')) dot.hidden = false; }).observe(msgs, { childList: true });
  // 「更多」裡有未讀（好友邀請、系統郵件）：更多鈕亮紅點
  const aboutDot = () => { const a = document.getElementById('about-open'); if (!a) return null; let d = document.getElementById('about-dot'); if (!d) { d = document.createElement('i'); d.id = 'about-dot'; d.className = 'about-dot'; d.setAttribute('aria-label', '還沒看過創作想法'); let seen = true; try { seen = localStorage.getItem('po.seen.story') === '1'; } catch (e) { /* ignore */ } d.hidden = seen; a.append(d); } return d; };   // 12-16 使用者「關於遊戲、創作想法亮紅點，提示要看」
  const badges = [...['friends-badge'].map($), aboutDot()].filter(Boolean), moreDot = more.querySelector('i');   // 郵件已經在上方，不算進「更多」
  const syncBadge = () => { moreDot.hidden = !badges.some((b) => !b.hidden); };
  for (const b of badges) new MutationObserver(syncBadge).observe(b, { attributes: true, attributeFilter: ['hidden'] }); syncBadge();

  // 開始區：模式鈕換成圖卡（跟電腦版同一套圖），娛樂＝打開開房面板
  const opts = hudM && document.querySelector('.match-card .mode-options');
  if (opts) {
    const PIC = { '2v2': '../assets/img/lobby/card-2v2.webp', '6v6': '../assets/img/lobby/card-6v6.webp' };   /* CSS 變數裡的網址照 css/ 的位置算 */
    for (const b of opts.querySelectorAll('button[data-mode]')) { b.classList.add('hud-card'); b.style.setProperty('--pic', `url('${PIC[b.dataset.mode]}')`); b.innerHTML = `<b>${b.dataset.mode === '2v2' ? '2<small>對</small>2' : '6<small>對</small>6'}</b>`; }
    const fun = opts.querySelector('button:not([data-mode])') || opts.appendChild(document.createElement('button'));
    fun.disabled = false; fun.type = 'button'; fun.className = 'hud-card hud-fun'; fun.style.setProperty('--pic', "url('../assets/img/news/fun-modes.webp')"); fun.innerHTML = '<b>娛樂</b>'; fun.title = '娛樂模式：開房間玩';
    fun.addEventListener('click', () => { document.querySelector('[data-page="custom"]')?.click(); $('create')?.click(); });
  }

  function sync() {
    players.classList.toggle('on', isOn('m-show-players')); chat.classList.toggle('on', isOn('m-show-chat')); more.classList.toggle('on', isOn('m-show-menu'));
    if (isOn('m-show-chat')) dot.hidden = true;
  }
  sync();
})();
