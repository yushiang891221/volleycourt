// 12-29 哪些東西正開著：寫在 body 的 data-show（例：「rp vm-hud」），樣式看這份名單。
//   以前樣式寫「:has(#某個東西:not([hidden]))」二十幾條，比賽中每塞一個字、每亮一顆鍵，瀏覽器都要把整頁重查一遍（模擬手機慢 4 倍：一次 6～12 毫秒 → 1～2）。
//   要加新的：在 SHOWN 加名字，樣式寫 body:is([data-show~="名字"], #_[hidden])（後面那個永遠不成立，只是讓優先順序跟以前的 :has 一樣）
const SHOWN = ['room-panel', 'emo-menu', 'rp', 'wk-use', 'pmodal', 'walk-ui', 'rk-menu', 'vm-hud', 'tab-board', 'vm-call', 'away-note', 'mr-panel', 'pt-menu', 'pt-ch'];
function shownSync() {
  const on = SHOWN.filter((id) => { const e = document.getElementById(id); return e && !e.hasAttribute('hidden'); }), em = document.getElementById('emo-menu'), rf = document.getElementById('room-flow'), tag = document.querySelector('.hl-tag');
  if (on.includes('emo-menu') && em.getAttribute('data-pages') === '2') on.push('emo-2');
  if (rf && !rf.classList.contains('rf-off')) on.push('room-flow');
  if (tag && !tag.hasAttribute('hidden')) on.push('hl-tag');
  const s = on.join(' '); if (document.body.getAttribute('data-show') !== s) document.body.setAttribute('data-show', s);
}
if (typeof MutationObserver === 'function' && document.body) {   // 改完的當下就更新，畫出來之前一定已經對上
  const mo = new MutationObserver(shownSync), mo2 = new MutationObserver(shownSync), rf = document.getElementById('room-flow'), st = document.getElementById('stage');
  mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'data-pages'] });
  if (rf) mo2.observe(rf, { attributes: true, attributeFilter: ['class', 'hidden'] });
  for (const p of [document.body, st]) if (p) mo2.observe(p, { childList: true });   // 後來才放進去的：結算面板、回放牌子、代打提示、戰績板
  shownSync();
}
