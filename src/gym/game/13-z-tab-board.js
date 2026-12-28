// 12-07 使用者：按住 TAB 看所有人的戰績（參考 Valorant 戰績板）：攻擊得分、助攻、失誤、PING
//   12-27 使用者「重製新版記分板」：兩隊左右分開、接在上方計分條下面（左右跟計分條一樣）；比分、局數燈計分條已經有，這裡不再寫一次
//     隊名和欄位名稱同一條隊色；自己那列反白；攻擊得分、助攻全場最多的人用球黃牌子標出來；頭像用小地圖拍好的那一張
//   電腦：比賽中按住 TAB 打開、放開關掉；手機：點上方計分板打開／再點一次關掉
//   數字：房主（或練習）直接看 MREC；加入的人看房主每分跟得分訊息一起送來的 VM.sb（12-match-2v2.js tabPack）
{
  const el = document.createElement('div'); el.id = 'tab-board'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '戰績板');
  ($('stage') || document.body).append(el);   // 放在球場畫面那層最上面（手機全螢幕時只有這個容器裡的東西看得到；放 walk-ui 裡會被名條蓋住）
  let timer = 0;
  const stat = (id) => {
    if (VM.host || vmIsPractice()) { const P = MREC.pf?.[id]; return P ? [P.k | 0, P.as | 0, P.e | 0] : [0, 0, 0]; }
    return (VM.sb && VM.sb[id]) || [0, 0, 0];
  };
  const ping = (id) => {
    if (/^ai/.test(id) || VM.ai?.has?.(id) || !NET.on) return '';
    if (id === vmMe()) { if (!NET.lat.size) return ''; let s = 0; for (const v of NET.lat.values()) s += v; return Math.round((s / NET.lat.size) * 2); }
    const v = NET.lat.get(id); return v == null ? '' : Math.round(v * 2);
  };
  // 12-25 使用者「我看不到它們到底是真人玩家還是電腦在玩」：電腦的名字跟名牌一樣寫「AI・」；真人離開由電腦代打的，延遲那格寫「電腦代打」
  const isBot = (id) => !!VM.ai?.has?.(id), isSub = (id) => isBot(id) && !/^ai/.test(id);
  const nameOf = (id) => { const n = vmName(id); return isBot(id) ? vmBotTag(n) : n; };
  // 延遲的顏色跟選伺服器那裡同一套（js/servers.js pingLevel：20 以內綠、100 以內橘、超過 100 才紅）
  const pingCell = (ms, sub) => sub ? '<span class="tb-ping tb-sub">電腦代打</span>' : ms === '' ? '<span class="tb-ping">–</span>' : `<span class="tb-ping ${ms < 20 ? 'ok' : ms <= 100 ? 'mid' : 'bad'}">${ms}</span>`;
  const face = (id) => { const h = tmapHead(tmapLook(id)); return `<i class="tb-h">${h ? `<img src="${h.src}" alt="">` : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9.5" r="4.5"/><path d="M3 24c0-6 4-8.5 9-8.5s9 2.5 9 8.5z"/></svg>'}</i>`; };
  // 12-27 使用者「沒顯示玩家遊玩裝置」：連線時本來就會說自己用手機、平板還是電腦（07-net.js 的 dv）；電腦球員、代打的不顯示
  const dev = (id) => isBot(id) || /^ai/.test(id) ? '' : devIcon(id === vmMe() ? devKind() : NET.peers.get(id)?.dv)?.outerHTML || '';
  let last = '';
  const render = () => {
    if (!VM.on) { show(false); return; }
    const me = vmMe(), T = [0, 1].map((t) => (VM.team[t] || []).filter(Boolean).map((id) => [id, stat(id)])), all = T.flat();
    // 全場最多：0 不標；三個人以上一樣多＝還分不出來，也不標
    const top = [0, 1].map((c) => { const m = Math.max(0, ...all.map((p) => p[1][c])); return m && all.filter((p) => p[1][c] === m).length < 3 ? m : -1; });
    const num = (v, c) => `<b class="tb-v${c === 0 ? ' k' : ''}${v ? '' : ' z'}${c < 2 && v === top[c] ? ' top' : ''}"><u>${v}</u></b>`;
    const html = `<div class="tb-to">${VM.noScore ? '教學中，不計分' : vmMulti() ? `第 ${VM.setNo || 1} 局` : `先到 ${VM.to} 分`}</div>` + T.map((ps, t) => `<section class="t${t}"><header><strong>${esc(vmTeamLabel(t))}</strong><i></i><span>攻擊得分</span><span>助攻</span><span>失誤</span><span>PING</span></header>${ps.map(([id, v]) => `<div class="tb-r${id === me ? ' me' : ''}">${face(id)}<span class="tb-n">${esc(nameOf(id))}</span><i class="tb-d">${dev(id)}</i>${v.map(num).join('')}${pingCell(ping(id), isSub(id))}</div>`).join('')}</section>`).join('');
    el.dataset.n = Math.max(T[0].length, T[1].length) > 3 ? 'many' : 'few';
    if (html !== last) { last = html; el.innerHTML = html; }   // 沒變就不重畫（頭像才不會閃）
  };
  const show = (on) => {
    on = !!on && VM.on;
    if (on === !el.hidden) return;
    el.hidden = !on; clearInterval(timer);
    if (on) { render(); timer = setInterval(render, 500); }
  };
  addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !VM.on || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); if (!e.repeat) show(true);
  }, true);
  addEventListener('keyup', (e) => { if (e.key === 'Tab') { if (VM.on) e.preventDefault(); show(false); } }, true);
  addEventListener('blur', () => { if (!document.body.classList.contains('touch-ui')) show(false); });
  // 手機：點計分板開關（「結束比賽」按鈕照舊）
  document.querySelector('#vm-hud .vm-sb')?.addEventListener('click', (e) => {
    if (!document.body.classList.contains('touch-ui') || e.target.closest('button')) return;
    show(el.hidden);
  });
  el.addEventListener('click', () => { if (document.body.classList.contains('touch-ui')) show(false); });
  for (const t of ['pointerdown', 'mousedown', 'wheel', 'contextmenu']) el.addEventListener(t, (e) => e.stopPropagation());
}
