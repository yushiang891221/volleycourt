// 12-07 使用者：按住 TAB 看所有人的戰績（參考 Valorant 戰績板）：攻擊得分、助攻、失誤、PING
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
  const pingCell = (ms, sub) => sub ? '<td class="tb-ping tb-sub">電腦代打</td>' : ms === '' ? '<td class="tb-ping">–</td>' : `<td class="tb-ping ${ms < 60 ? 'ok' : ms < 120 ? 'mid' : 'bad'}">${ms}<small>ms</small></td>`;
  const render = () => {
    if (!VM.on) { show(false); return; }
    const me = vmMe(), multi = vmMulti();
    const head = `<header><b class="tb-a">${VM.sc[0]}</b><div><small>${esc(vmTeamLabel(0))}</small><span>${multi ? `第 ${VM.setNo || 1} 局 · 局數 ${(VM.sets || [0, 0])[0]}：${(VM.sets || [0, 0])[1]}` : `先到 ${VM.to} 分`}</span><small>${esc(vmTeamLabel(1))}</small></div><b class="tb-b">${VM.sc[1]}</b></header>`;
    const rows = [0, 1].map((t) => (VM.team[t] || []).filter(Boolean).map((id) => {
      const [k, as, e] = stat(id);
      return `<tr class="t${t}${id === me ? ' me' : ''}"><td class="tb-n">${esc(nameOf(id))}</td><td>${k}</td><td>${as}</td><td>${e}</td>${pingCell(ping(id), isSub(id))}</tr>`;
    }).join('')).join('<tr class="tb-gap"><td colspan="5"></td></tr>');
    el.innerHTML = `${head}<table><thead><tr><th class="tb-n">球員</th><th>攻擊得分</th><th>助攻</th><th>失誤</th><th>PING</th></tr></thead><tbody>${rows}</tbody></table>`;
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
