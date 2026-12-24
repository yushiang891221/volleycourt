/* Register before game keyboard listeners, including capture listeners. */
// 遊戲裡的聊天：大廳／房間／球隊三個頻道（12-10 使用者）
//   電腦：平常完全不顯示，按 Enter 才跳出來（Tab 換頻道、Enter 送出、Esc 收起）；手機：左上 💬 鈕點開
//   比賽中（VM.on）整個不顯示；房間的人說話照樣頭上冒泡泡
//   12-16 使用者「自訂的時候比賽中也可以打字，但是不會顯示泡泡框，就是顯示在房間那裡」：自訂房比賽中（api.matchChat）只開房間頻道、不冒泡泡；聊天框沒開時新訊息在角落顯示 6 秒（.rc-peek）
//   大廳＝js/game-lobby.js 原本就連著的大廳連線；房間＝房間連線；球隊＝Supabase team_chat（打開球隊分頁 3 秒抓一次，平常 60 秒看有沒有新的）
(() => {
  'use strict';
  let api, panel, tabsEl, log, input, fab, peek, peekT = 0, opened = false, lastSent = -Infinity, ch = 'lobby', tick = 0;
  const swallowed = new Set();
  const NAMES = { lobby: '大廳', room: '房間', team: '球隊' }, MAX = { lobby: 100, room: 60, team: 100 };
  const box = { lobby: [], room: [], team: [] }, unread = { lobby: 0, room: 0, team: 0 };
  const team = { on: false, checked: false, last: 0, busy: false, at: 0 };
  const bad = s => (window.VBProfanity ? window.VBProfanity.maskText(s) : s);   // 12-11 髒話打星號（js/profanity.js）：收到的都過一次，改自己網頁也繞不過別人的畫面
  const clean = (value, n = 60) => typeof value === 'string' ? [...value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim()].slice(0, n).join('') : '';
  const has = c => c === 'lobby' ? !!window.VBGameLobby?.chat : c === 'room' ? !!api?.online() : team.on;
  const matchOK = () => !!api?.inMatch() && !!api.matchChat?.();
  const chans = () => api?.inMatch() ? (matchOK() && has('room') ? ['room'] : []) : ['lobby', 'room', 'team'].filter(has);
  const fixCh = () => { const l = chans(); if (l.length && !l.includes(ch)) { ch = l[0]; if (panel) panel.dataset.ch = ch; } };   // 12-17 使用者「雖然看到是隊伍頻道但打字還是送到大廳」：比賽中只剩「隊伍」分頁，但 ch 還停在預設的大廳 → 一律換成畫面上有的分頁
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  const canShow = () => !!api && api.enabled() && api.available() && (!api.inMatch() || matchOK()) && chans().length > 0;

  function build() {
    panel = document.createElement('section'); panel.className = 'room-chat'; panel.hidden = true;
    panel.setAttribute('aria-label', '聊天');
    tabsEl = document.createElement('nav'); tabsEl.className = 'rc-tabs';
    log = document.createElement('div'); log.className = 'room-chat-log'; log.setAttribute('role', 'log');
    const form = document.createElement('form'); form.className = 'rc-in';
    input = document.createElement('input'); input.autocomplete = 'off'; input.enterKeyHint = 'send';
    input.setAttribute('aria-label', '聊天訊息'); input.placeholder = '說點什麼…';
    input.addEventListener('input', e => { if (!e.isComposing) input.value = [...input.value].slice(0, MAX[ch]).join(''); });
    const go = document.createElement('button'); go.type = 'submit'; go.textContent = '送出';
    form.append(input, go);
    form.addEventListener('submit', e => { e.preventDefault(); send(); if (!coarse()) close(); else input.focus(); });
    tabsEl.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ch) { pick(b.dataset.ch); input.focus(); } else if (b.classList.contains('rc-x')) close();
    });
    panel.append(tabsEl, log, form);
    fab = document.createElement('button'); fab.type = 'button'; fab.className = 'rc-fab'; fab.hidden = true;
    fab.setAttribute('aria-label', '聊天');   // 圖示在 css/room-chat.css（.rc-fab::before）
    const dot = document.createElement('i'); dot.hidden = true; fab.append(dot);
    fab.addEventListener('click', () => open());
    peek = document.createElement('div'); peek.className = 'rc-peek'; peek.hidden = true; peek.setAttribute('aria-hidden', 'true');
    api.mount().append(panel, fab, peek);
  }
  function drawTabs() {
    if (!tabsEl) return;
    fixCh();
    const btns = chans().map(c => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.ch = c; b.className = c === ch ? 'on' : ''; b.textContent = c === 'room' && api.teamOnly?.() ? '隊伍' : NAMES[c];
      if (unread[c]) { const i = document.createElement('i'); i.textContent = unread[c] > 99 ? '99+' : String(unread[c]); b.append(i); }
      return b;
    });
    const x = document.createElement('button'); x.type = 'button'; x.className = 'rc-x'; x.setAttribute('aria-label', '收起'); x.textContent = '✕';
    tabsEl.replaceChildren(...btns, x);
  }
  function drawFab() {
    if (!fab) return;
    fab.hidden = opened || !coarse() || !canShow();
    const n = chans().reduce((s, c) => s + unread[c], 0), i = fab.lastChild;
    i.hidden = !n; i.textContent = n > 99 ? '99+' : String(n);
  }
  function drawLog() {
    if (!log) return;
    log.replaceChildren();
    for (const m of box[ch]) {
      const row = document.createElement('p'); row.className = 'room-chat-line' + (m.mine ? ' self' : '') + (m.gm ? ' gm' : '');
      const b = document.createElement('b'); b.textContent = m.gm ? '公告' : m.mine ? '你' : m.name;
      row.append(b, document.createTextNode(m.gm ? m.text.slice(4) : m.text)); log.append(row);
    }
    if (!box[ch].length) { const p = document.createElement('p'); p.className = 'rc-empty'; p.textContent = '還沒有人說話'; log.append(p); }
    log.scrollTop = log.scrollHeight;
  }
  function pick(c) {
    if (!has(c)) c = chans()[0] || 'lobby';
    ch = c; unread[c] = 0; panel.dataset.ch = c; drawTabs(); drawLog(); drawFab();
    if (c === 'team') pullTeam();
  }
  function open() {
    if (!canShow()) return false;
    if (!panel) build();
    opened = true; api.hold(); panel.hidden = false; if (peek) peek.hidden = true; panel.classList.add('typing');
    pick(chans().includes(ch) ? ch : (chans().find(c => unread[c]) || chans()[0]));   // 12-17：比賽中大廳連線還在（has 為真），但分頁只有隊伍 → 看畫面上的分頁
    input.focus(); return true;
  }
  function close() {
    if (!opened) return;
    opened = false; input.value = ''; input.blur();
    panel.hidden = true; panel.classList.remove('typing'); api.release(); drawFab();
  }
  // 收到一則：放進那個頻道；沒在看那個頻道就算未讀
  function add(c, m, count = true) {
    const list = box[c]; list.push(m); if (list.length > 50) list.splice(0, list.length - 50);
    if (opened && ch === c) drawLog(); else if (count && !m.mine) unread[c]++;
    drawTabs(); drawFab();
  }
  function receive(data, from) {
    if (!api?.online() || !data || typeof from !== 'string') return;
    if (api.teamOnly?.() && from !== api.identity().id && (!data.tm || (api.mate && !api.mate(from)))) return;   // 積分賽：只收隊友的（伺服器有標 tm）
    const text = bad(clean(data.t)), name = bad(clean(data.n, 12)) || '玩家';
    if (!text) return;
    if (!panel) build();
    add('room', { name, text, mine: from === api.identity().id });
    if (!api.inMatch()) api.bubble(from, text); else if (!opened) peekShow();
  }
  function peekShow() {   // 比賽中聊天框沒開：最近 3 則在角落顯示 6 秒，不擋點擊
    if (!peek) return;
    peek.replaceChildren(...box.room.slice(-3).map(m => { const p = document.createElement('p'); const b = document.createElement('b'); b.textContent = m.mine ? '你' : m.name; p.append(b, document.createTextNode(m.text)); return p; }));
    const off = () => { if (document.body.classList.contains('rp-on')) peekT = setTimeout(off, 3000); else peek.hidden = true; };   // 12-25 播回放時先藏著，播完再留幾秒
    peek.hidden = false; clearTimeout(peekT); peekT = setTimeout(off, 6000);
  }
  function send() {
    fixCh();
    const text = clean(input.value, MAX[ch]), now = performance.now();
    if (!text || now - lastSent < 1000) return;
    if (ch === 'room') {
      if (!api.online()) return;
      const data = { ...api.identity(), t: text };
      try { api.publish(data); } catch (_) { api.notice('聊天送出失敗，請稍後再試'); return; }
      receive(data, data.id);
    } else if (ch === 'lobby') {
      if (!window.VBGameLobby?.chat?.send(text)) { api.notice('大廳還沒連上，請稍後再試'); return; }
    } else if (ch === 'team') {
      api.team('say', text).then(() => pullTeam(true)).catch(x => api.notice((x && x.message) || '球隊聊天送出失敗'));
    }
    lastSent = now; input.value = '';
  }
  // 大廳：js/game-lobby.js 轉過來（history＝剛連上的最近 50 則、chat＝新的一則）
  function lobbyHook(e) {
    if (!panel && api) build();
    const me = window.VBLobby?.id, conv = c => ({ name: bad(clean(c.name, 12)) || '球友', text: bad(clean(c.text, 200)), mine: c.id === me, gm: !!c.gm && String(c.text).startsWith('【公告】') });   // 12-11 gm＝管理員留言（伺服器標的）；12-14 使用者：只有「/公告」發的才顯眼，一般打字跟大家一樣
    if (e.k === 'history') { box.lobby = (e.list || []).map(conv).filter(m => m.text).slice(-50); if (opened && ch === 'lobby') drawLog(); }
    else if (e.k === 'chat' && e.chat) { const m = conv(e.chat); if (m.text) add('lobby', m); }
    else if (e.k === 'error' && e.reason) api?.notice(e.reason);
  }
  // 球隊：先問一次有沒有球隊；有才出現分頁
  async function pullTeam(now = false) {
    if (!team.on || team.busy || (!now && Date.now() - team.at < 2500)) return;
    team.busy = true; team.at = Date.now();
    try {
      const more = await api.team('chat', team.last);
      if (Array.isArray(more) && more.length) {
        const first = !team.last; team.last = more[more.length - 1].id;
        for (const c of more) add('team', { name: bad(clean(c.name, 12)) || '球友', text: bad(clean(c.body, 200)), mine: !!c.mine }, !first);
      }
    } catch (_) { /* 連不上就等下一次 */ } finally { team.busy = false; }
  }
  async function checkTeam() {
    if (team.checked || !api?.team) return; team.checked = true;
    try { const t = await api.team('mine'); team.on = !!t;   /* 跟 character-panel 一樣：有回東西就是有球隊 */ } catch (_) { team.on = false; }
    if (team.on) { pullTeam(true); drawTabs(); drawFab(); }
  }
  function loop() {
    if (!api) return;
    if (opened && !canShow()) close();
    drawFab();
    if (team.on && !document.hidden && !api.inMatch()) {
      const every = opened && ch === 'team' ? 3000 : 60000;
      if (Date.now() - team.at >= every) pullTeam();
    }
  }
  addEventListener('keydown', e => {
    const enter = e.key === 'Enter', token = e.code || e.key;
    if (!opened) {
      if (!enter || coarse() || !canShow() || e.target?.closest?.('input,textarea,select,[contenteditable="true"],dialog')) return;
      e.preventDefault(); e.stopImmediatePropagation(); swallowed.add(token);
      if (e.repeat || e.isComposing || e.keyCode === 229) return;
      open();
      return;
    }
    if (!panel?.contains(e.target) && e.target?.closest?.('input,textarea,select,[contenteditable="true"],dialog')) return;   // 在別的輸入框（設定之類）打字就不攔
    e.stopImmediatePropagation(); swallowed.add(token);
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat) { const list = chans(), i = list.indexOf(ch); pick(list[(i + (e.shiftKey ? list.length - 1 : 1)) % list.length]); input.focus(); } return; }
    if (enter || e.key === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (enter) send();
      close();
    }
  }, true);
  addEventListener('keyup', e => {
    const token = e.code || e.key;
    if (opened || swallowed.has(token)) { e.stopImmediatePropagation(); swallowed.delete(token); }
  }, true);
  window.RoomChat = {
    configure(options) {
      api = options; if (!api.enabled()) return;
      build(); clearInterval(tick); tick = setInterval(loop, 500);
      window.VBGameLobby?.chat?.on(lobbyHook);
      setTimeout(checkTeam, 4000);   // 進場先讓畫面載完再問球隊
    },
    receive, close,
    open() { if (api?.enabled?.() && panel) open(); },   /* 12-21 局間休息的「打字」鍵 */
    reset() { close(); if (peek) peek.hidden = true; box.room = []; unread.room = 0; if (!has(ch)) ch = 'lobby'; drawTabs(); drawFab(); },
    get isOpen() { return opened; }
  };
})();
