// 手機大廳（樣式在 css/lobby-mobile.css）：只在觸控裝置（js/mobile-gate.js 加的 html.m-touch）作用，電腦版不變
// 2026-12-05 使用者：手機介面很難按、多人反映 → 參考 PUBG 手機大廳重排，按鈕都放大到手指好按
//   上方固定一條：左邊我的資料（等級、經驗、金幣）、中間大分頁（大廳／自訂房間／練習／球隊）、右邊大圖示鈕（聊天、在線、設定、更多）
//   「更多」：其他功能（公告、成就、球衣、好友、排行榜、建議、郵件、連線與伺服器）從右上角掉下來的大格子
//   左下：積分賽模式＋大大的「開始配對」（樣式在 CSS，搬位置不用動 HTML）
//   聊天、在線：從右邊滑出的抽屜（原本就有）；點外面（半透明底）或 × 收起
(() => {
  if (!document.documentElement.classList.contains('m-touch')) return;
  const body = document.body, $ = (id) => document.getElementById(id);
  const STATES = ['m-show-menu', 'm-show-players', 'm-show-chat'], foot = document.querySelector('footer');
  const isOn = (c) => body.classList.contains(c);
  let openedAt = 0;
  const open = (cls) => { const on = !isOn(cls); for (const c of STATES) body.classList.remove(c); if (on) { body.classList.add(cls); openedAt = performance.now(); } sync(); };
  const close = () => { for (const c of STATES) body.classList.remove(c); sync(); };
  const scrim = document.createElement('div'); scrim.className = 'm-scrim'; scrim.addEventListener('click', () => { if (performance.now() - openedAt > 400) close(); });   /* 真手機：手放開那一下的點擊會落在半透明底上 → 剛打開 0.4 秒內不算（2026-11-24 使用者：功能點了又縮回去） */
  const shell = $('lobby-shell') || body; shell.appendChild(scrim);

  // 上方列
  const bar = document.createElement('div'); bar.className = 'm-topbar';
  const left = document.createElement('div'); left.className = 'm-tb-left';
  const mid = document.createElement('div'); mid.className = 'm-tb-mid';
  const right = document.createElement('div'); right.className = 'm-tb-right';
  bar.append(left, mid, right); shell.appendChild(bar);
  const sum = $('my-summary'); if (sum) left.appendChild(sum);   // 搬過來：id 不變，原本的程式照樣更新文字
  const tabs = document.querySelector('.lobby-tabs'); if (tabs) { mid.appendChild(tabs); tabs.addEventListener('click', close); }   // 換分頁時順便收起抽屜
  const icon = (name, label, html) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'm-tb-btn'; b.innerHTML = (name ? `<span data-icon="${name}"></span>` : '<span class="m-burger">☰</span>') + `<small>${label}</small>${html || ''}`; right.appendChild(b); return b; };
  const chat = icon('chat', '聊天', '<i hidden></i>');
  const players = icon('users', '在線', '<b id="m-pc">0</b>');
  const settings = $('system-settings');
  if (settings) { settings.classList.add('m-tb-btn'); settings.innerHTML = '<span data-icon="settings"></span><small>設定</small>'; right.appendChild(settings); }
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
  const badges = ['friends-badge', 'mail-unread-badge'].map($).filter(Boolean), moreDot = more.querySelector('i');
  const syncBadge = () => { moreDot.hidden = !badges.some((b) => !b.hidden); };
  for (const b of badges) new MutationObserver(syncBadge).observe(b, { attributes: true, attributeFilter: ['hidden'] }); syncBadge();

  function sync() {
    players.classList.toggle('on', isOn('m-show-players')); chat.classList.toggle('on', isOn('m-show-chat')); more.classList.toggle('on', isOn('m-show-menu'));
    if (isOn('m-show-chat')) dot.hidden = true;
  }
  sync();
})();
