// 12-07 介面改版：右上角 ☰ 打開下拉小清單（練習模式、房主設定、房間名單、設定、回大廳），不再一顆一顆大方塊擋畫面
// 「練習模式」由 js/tutorial.js 插進 .walk-top；手機（body.touch-ui）照舊用 17-touch.js 的 #tmenu 開關 touch-more，清單樣式一樣
{
  const btn = $('w-menu'), list = $('walk-top');
  const isOpen = () => list.classList.contains('open');
  const setOpen = (on) => {
    list.classList.toggle('open', on); btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', String(on));
    if (on) $('w-list-n').textContent = ($('room-count').textContent || '').split('·')[0].trim();
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (!isOpen()) walk.keys.clear(); setOpen(!isOpen()); });
  list.addEventListener('click', (e) => { if (e.target.closest('button')) setOpen(false); });
  addEventListener('pointerdown', (e) => { if (isOpen() && !list.contains(e.target) && !btn.contains(e.target)) setOpen(false); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setOpen(false); });
  // 12-07 使用者：判斷結果、操作提示電腦手機都不顯示；新手教學進行中才顯示（body.hints-on，樣式在 style.css）
  setInterval(() => document.body.classList.toggle('hints-on', !!window.VBTutorial?.active), 400);
  // 12-07 使用者：☰ →「房間玩家」頁面：列出房間裡所有玩家，點別人跳出「檢視個人檔案／加好友」（跟大廳同一個 js/player-menu.js）
  const dlg = document.createElement('dialog'); dlg.id = 'room-players'; dlg.setAttribute('aria-label', '房間玩家');
  dlg.innerHTML = '<header><h2>房間玩家</h2><small id="rp-n"></small><button type="button" aria-label="關閉"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><ul id="rp-list"></ul>';
  document.body.append(dlg);
  let rpTimer = 0;
  const rpRender = () => {
    const host = ROOM?.snapshot?.host, meId = vmMe(), rows = [];
    rows.push({ id: meId, n: NET.on ? NET.name : (VBSettings.values.nickname || '球友'), c: NET.on ? netColor(NET.color) : '#FFB81C', me: true });
    if (NET.on) for (const [id, p2] of NET.peers) rows.push({ id, n: p2.n || '球友', c: netColor(p2.c) });
    $('rp-n').textContent = `${rows.length} / ${NET_MAX} 人`;
    $('rp-list').innerHTML = rows.map((r) => `<li><button type="button" data-n="${esc(r.n)}"${r.me || GUEST ? ' disabled' : ''}><i style="background:${r.c}"></i><span>${esc(r.n)}</span>${r.me ? '<em>你</em>' : ''}${(r.me ? isRoomHost() : r.id === host) ? '<em>房主</em>' : ''}${r.me || GUEST ? '' : '<b>›</b>'}</button></li>`).join('');
  };
  const rpClose = () => { clearInterval(rpTimer); if (dlg.open) dlg.close(); };
  $('w-list').addEventListener('click', () => { walk.keys.clear(); unlockMouse(); rpRender(); if (!dlg.open) dlg.showModal(); clearInterval(rpTimer); rpTimer = setInterval(rpRender, 2000); });
  dlg.querySelector('header button').addEventListener('click', rpClose);
  dlg.addEventListener('close', () => clearInterval(rpTimer));
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) { rpClose(); return; }   // 點外面暗色的地方關掉
    const b = e.target.closest('li button'); if (!b || b.disabled) return;
    import('./js/player-menu.js').then((m) => m.openPlayerMenu(e, b.dataset.n)).catch(() => toast('讀取玩家資料失敗'));
  });
  for (const t of ['pointerdown', 'mousedown', 'wheel', 'contextmenu']) dlg.addEventListener(t, (e) => e.stopPropagation());   // 不要穿過去轉鏡頭、鎖滑鼠
}
