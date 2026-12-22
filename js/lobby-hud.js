// 電腦版大廳（樣式在 css/lobby-hud.css）：只在電腦（沒有 html.m-touch）作用，手機版照 js/lobby-mobile.js
// 2026-12-11 使用者：電腦版一看就很陽春、像網頁遊戲 →
//   3D 球場鋪滿整個畫面，所有東西都半透明浮在上面（上方列、玩家名單、聊天、功能列）
//   左上名牌（跟手機同一塊）、中間分頁、右上圖示鈕；右下積分賽三張圖卡＋大「開始配對」；左下聊天小框
//   操作說明只在第一次進大廳出現；進大廳邀請全螢幕；按鈕按下去有回饋（縮一下＋小聲音）
(() => {
  const de = document.documentElement;
  if (de.classList.contains('m-touch') || window.top !== window || new URLSearchParams(location.search).get('lobbygym') === '1') return;
  de.classList.add('po-hud');
  const body = document.body, $ = (id) => document.getElementById(id), shell = $('lobby-shell') || body;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  // ── 12-11 使用者「鎖定比例，不管怎麼縮放都不會動到介面」：介面固定排在 1536×864（16:9）的畫布上，整張等比例縮放放在畫面中間；
  //   比例不是 16:9 時多出來的上下／左右只露 3D 球館（畫布往四周伸，js/lobby-court.js），不會有黑邊，人和介面的相對位置每台都一樣
  const DW = 1536, DH = 864;
  const fit = () => {
    const bz = parseFloat(getComputedStyle(body).zoom) || 1, VW = innerWidth / bz, VH = innerHeight / bz, s = Math.min(VW / DW, VH / DH);
    const ox = (VW - DW * s) / 2, oy = (VH - DH * s) / 2;
    shell.style.transform = `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px) scale(${s.toFixed(5)})`;
    shell.style.setProperty('--hud-mx', `${(ox / s).toFixed(2)}px`); shell.style.setProperty('--hud-my', `${(oy / s).toFixed(2)}px`);
  };
  fit(); addEventListener('resize', fit);

  // ── 上方列：左＝名牌、中＝分頁、右＝圖示鈕
  const bar = mk('div', 'hud-top'), left = mk('div', 'hud-left'), mid = mk('div', 'hud-mid'), right = mk('div', 'hud-right');
  bar.append(left, mid, right); shell.appendChild(bar);
  const sum = $('my-summary'); if (sum) left.appendChild(sum);   // id 不變，原本的程式照樣更新
  const brand = mk('div', 'hud-brand', '<b>PLAY</b><i>ONE</i>'); mid.appendChild(brand);
  const tabs = document.querySelector('.lobby-tabs'); if (tabs) mid.appendChild(tabs);
  const STATES = ['hud-players', 'hud-more'];
  const toggle = (cls) => { const on = !body.classList.contains(cls); for (const c of STATES) body.classList.remove(c); if (on) body.classList.add(cls); sync(); };
  const icon = (key, label, svg) => { const b = mk('button', 'hud-btn', `${svg || `<span data-icon="${key}"></span>`}<small>${label}</small>`); b.type = 'button'; b.title = label; return b; };
  // 原本在下方功能列的按鈕直接搬上來（id、功能不變）
  const take = (id, label) => { const b = $(id); if (!b) return null; b.classList.add('hud-btn'); const ic = b.querySelector('[data-icon]')?.outerHTML || ''; const badge = b.querySelector('.fr-badge, .mail-unread-badge'); if (badge) badge.classList.add('fr-badge'); b.innerHTML = `${ic}<small>${label}</small>`; if (badge) b.appendChild(badge); b.title = label; return b; };
  const friends = take('friends-open', '好友'), equip = take('equip-open', '球衣'), rank = take('rank-open', '排行');
  const chatBtn = icon('chat', '聊天'); chatBtn.insertAdjacentHTML('beforeend', '<i hidden></i>');
  const players = icon('users', '在線'); players.insertAdjacentHTML('beforeend', '<b id="hud-pc">0</b>');
  // 12-16 使用者「把設定放進更多」：上方換成郵件（有未讀直接在圖示上顯示數字），設定留在「更多」裡
  const mail = take('mail-open', '郵件');
  const FS_SVG = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const full = icon('', '全螢幕', FS_SVG);
  const more = icon('', '更多', '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'); more.insertAdjacentHTML('beforeend', '<i hidden></i>');
  // 12-22 使用者「LINE 社群放進遊戲裡」：連結另開新分頁（網址跟 js/about-game.js LINE_GROUP 一起改）
  const line = mk('a', 'hud-btn hud-line', '<svg class="icon line-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9L9.5 22l4.3-3.2C18.6 18 22 14.8 22 11c0-4.4-4.5-8-10-8z"/></svg>' + '<small>LINE</small>'); line.href = 'https://line.me/ti/g2/CdxbsO3Ci1huLrYHM_twWUVyFrNpxQ4ceb4NZA'; line.target = '_blank'; line.rel = 'noopener noreferrer'; line.title = 'LINE 社群';
  right.append(...[friends, equip, rank, chatBtn, players, mail, line, full, more].filter(Boolean));
  players.addEventListener('click', () => toggle('hud-players'));
  more.addEventListener('click', () => toggle('hud-more'));

  // 「更多」：下方功能列整個變成右上角掉下來的小面板（公告、郵件、建議、個人檔案、關於、連線）
  const foot = document.querySelector('footer'), menu = $('more-menu');
  if (foot) { foot.classList.add('hud-more-panel'); const nav = foot.querySelector('nav'); if (menu && nav) { nav.prepend(...menu.children); }
    const status = document.querySelector('header.top .status'); if (status) foot.prepend(status);
    foot.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.id !== 'server-pick') setTimeout(() => { body.classList.remove('hud-more'); sync(); }, 0); }); }
  // 點外面收起名單、更多
  document.addEventListener('pointerdown', (e) => { if (!STATES.some((c) => body.classList.contains(c))) return; if (e.target.closest('.hud-top, .players, footer, dialog')) return; for (const c of STATES) body.classList.remove(c); sync(); });
  // 名單右上加一個 ×
  const pl = document.querySelector('.players'); if (pl) { const x = mk('button', 'hud-x', '×'); x.type = 'button'; x.setAttribute('aria-label', '收起來'); x.addEventListener('click', () => { body.classList.remove('hud-players'); sync(); }); pl.appendChild(x); }

  // ── 聊天：左下小框，平常只顯示最近兩句；點一下或按 Enter 展開打字
  const chat = document.querySelector('.chat'), msgs = $('messages'), input = $('message'), chatToggle = $('chat-toggle');
  const chatOpen = (on) => { if (!chat) return; if (on && body.classList.contains('hud-chat-folded')) setFold(false); const was = !chat.classList.contains('is-collapsed'); if (on !== was) chatToggle?.click(); chat.classList.toggle('hud-chat-open', on); body.classList.toggle('hud-chatting', on); chatBtn.classList.toggle('on', on); if (on) { chatBtn.querySelector('i').hidden = true; setTimeout(() => input?.focus(), 30); } };
  chatBtn.addEventListener('click', () => chatOpen(!chat?.classList.contains('hud-chat-open')));
  chat?.addEventListener('click', (e) => { if (!chat.classList.contains('hud-chat-open') && !e.target.closest('button')) chatOpen(true); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && chat?.classList.contains('hud-chat-open')) { chatOpen(false); input?.blur(); return; }
    // 大廳按 Enter 就打開聊天打字（沒有在打字、沒有開著視窗時）
    if (e.key === 'Enter' && !e.isComposing && !chat?.classList.contains('hud-chat-open') && !document.querySelector('dialog[open]') && !e.target.closest?.('input, textarea, select, [contenteditable]')) { e.preventDefault(); chatOpen(true); }
  });
  // 12-11 使用者「留言板左下角做收縮鍵」：收起來整個藏掉、只剩這顆（有新留言亮紅點），記住上次的選擇
  const FOLD_IN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>', FOLD_OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg><i hidden></i>';
  const fold = mk('button', 'hud-chat-fold'); fold.type = 'button';
  const setFold = (on) => { body.classList.toggle('hud-chat-folded', on); fold.innerHTML = on ? FOLD_OUT : FOLD_IN; fold.title = on ? '打開留言板' : '收起留言板'; fold.setAttribute('aria-label', fold.title); if (on) chatOpen(false); try { localStorage.setItem('po.hud.chatfold', on ? '1' : '0'); } catch (e) { /* ignore */ } };
  let folded = false; try { folded = localStorage.getItem('po.hud.chatfold') === '1'; } catch (e) { /* ignore */ }
  if (chat) { shell.appendChild(fold); setFold(folded); fold.addEventListener('click', () => setFold(!body.classList.contains('hud-chat-folded'))); }
  if (msgs) new MutationObserver(() => { if (!chat.classList.contains('hud-chat-open')) chatBtn.querySelector('i').hidden = false; const dot = fold.querySelector('i'); if (dot) dot.hidden = false; msgs.scrollTop = msgs.scrollHeight; }).observe(msgs, { childList: true });

  // 在線人數、未讀紅點跟著原本的數字
  const pc = $('player-count'), syncCount = () => { const m = (pc?.textContent || '').match(/\d+/); $('hud-pc').textContent = m ? m[0] : '0'; };
  if (pc) new MutationObserver(syncCount).observe(pc, { childList: true, characterData: true, subtree: true }); syncCount();
  const aboutDot = () => { const a = document.getElementById('about-open'); if (!a) return null; let d = document.getElementById('about-dot'); if (!d) { d = document.createElement('i'); d.id = 'about-dot'; d.className = 'about-dot'; d.setAttribute('aria-label', '還沒看過創作想法'); let seen = true; try { seen = localStorage.getItem('po.seen.story') === '1'; } catch (e) { /* ignore */ } d.hidden = seen; a.append(d); } return d; };   // 12-16 使用者「關於遊戲、創作想法亮紅點，提示要看」
  const badges = [aboutDot()].filter(Boolean),   // 郵件已經在上方，不算進「更多」的紅點
    moreDot = more.querySelector('i'), newsDot = document.querySelector('.more-dot');
  const syncBadge = () => { moreDot.hidden = !badges.some((b) => !b.hidden) && !(newsDot && !newsDot.hidden); };
  for (const b of [...badges, newsDot].filter(Boolean)) new MutationObserver(syncBadge).observe(b, { attributes: true, attributeFilter: ['hidden'] }); syncBadge();
  function sync() { players.classList.toggle('on', body.classList.contains('hud-players')); more.classList.toggle('on', body.classList.contains('hud-more')); }
  sync();

  // ── 右下開始區：三張圖卡（2 對 2／6 對 6／娛樂）＋大開始鍵
  const card = document.querySelector('.match-card'), opts = card?.querySelector('.mode-options');
  if (opts) {
    // 圖卡背景：網址寫在 CSS 變數裡，會照 css/lobby-hud.css 的位置算 → 前面加 ../
    const PIC = { '2v2': '../assets/img/lobby/card-2v2.webp', '6v6': '../assets/img/lobby/card-6v6.webp' };
    for (const b of opts.querySelectorAll('button[data-mode]')) { b.classList.add('hud-card'); b.style.setProperty('--pic', `url('${PIC[b.dataset.mode]}')`); b.innerHTML = `<b>${b.dataset.mode === '2v2' ? '2<small>對</small>2' : '6<small>對</small>6'}</b>`; }
    const fun = opts.querySelector('button:not([data-mode])') || opts.appendChild(mk('button'));
    fun.disabled = false; fun.type = 'button'; fun.className = 'hud-card hud-fun'; fun.style.setProperty('--pic', "url('../assets/img/news/fun-modes.webp')"); fun.innerHTML = '<b>娛樂</b>'; fun.title = '娛樂模式：開房間玩';
    fun.addEventListener('click', () => {   // 娛樂模式要開自訂房間：直接打開開房面板、跳到娛樂模式那排
      document.querySelector('[data-page="custom"]')?.click(); $('create')?.click();
      setTimeout(() => { const f = document.querySelector('#room-dialog .fun-cards'); if (!f) return; f.scrollIntoView({ block: 'center', behavior: 'smooth' }); f.classList.remove('hud-flash'); void f.offsetWidth; f.classList.add('hud-flash'); }, 120);
    });
  }

  // ── 操作說明：只有第一次進大廳出現，8 秒後自己淡掉
  const hint = document.querySelector('.stage-hint');
  if (hint) { let seen = false; try { seen = localStorage.getItem('po.hud.hint') === '1'; } catch (e) { /* ignore */ }
    if (seen) hint.classList.add('hud-gone');
    else { const go = () => { hint.classList.add('hud-show'); setTimeout(() => hint.classList.add('hud-gone'), 8000); try { localStorage.setItem('po.hud.hint', '1'); } catch (e) { /* ignore */ } };
      if (globalThis.VBIntro?.entered || location.hash === '#lobby') go(); else addEventListener('vb-lobby-enter', go, { once: true }); } }

  // ── 全螢幕：右上一顆鈕隨時可切；進大廳時浮出一張小卡邀請（每次開網頁一次，按 × 就不再出現）
  const fsOn = () => !!document.fullscreenElement, fsCan = !!de.requestFullscreen;
  const fsToggle = () => (fsOn() ? document.exitFullscreen() : de.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
  if (!fsCan) full.hidden = true;
  full.addEventListener('click', fsToggle);
  // 12-11 使用者「右上角有全螢幕的小按鍵，就不用再跳出小視窗要按全螢幕了」→ 拿掉進大廳的全螢幕邀請
  document.addEventListener('fullscreenchange', () => { full.classList.toggle('on', fsOn()); });

  // ── 按鈕回饋：按下去縮一下（CSS）＋很小聲的「嗒」（照設定的音量、靜音）
  let ac = null;
  const tick = (hi) => {
    const S = globalThis.VBSettings?.values || {}; if (S.mute) return; const vol = Math.max(0, Math.min(100, Number.isFinite(S.volume) ? S.volume : 100)) / 100 * 0.14; if (!vol) return;
    try { ac = ac || new AudioContext(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(hi ? 900 : 620, t); o.frequency.exponentialRampToValueAtTime(hi ? 1500 : 380, t + 0.06); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.1); } catch (e) { /* ignore */ }
  };
  document.addEventListener('pointerdown', (e) => { const b = e.target.closest('button:not(:disabled), [role="button"]'); if (b) tick(b.id === 'start-match' || b.classList.contains('hud-card')); }, true);
})();
