/* 2026-12-10 使用者：16:30～17:00 伺服器維護重啟，大廳上方顯示倒數給大家看。
   下次維護只要改 START／END；END 過了自己不顯示（可以留著不刪）。 */
(() => {
  const START = Date.parse('2026-12-10T16:30:00+08:00'), END = Date.parse('2026-12-10T17:00:00+08:00');
  if (Date.now() >= END) return;
  const css = document.createElement('style');
  css.textContent = '#maint-banner{position:fixed;inset:auto;margin:0;overflow:visible;top:8px;left:50%;transform:translateX(-50%);z-index:9000;pointer-events:none;'
    + 'display:flex;align-items:center;gap:8px;padding:6px 16px;border-radius:999px;background:rgba(14,26,48,.92);color:#fff;'
    + 'font:700 14px/1.3 system-ui,"Microsoft JhengHei",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35);border:2px solid #f5c542;white-space:nowrap}'
    + '#maint-banner b{color:#f5c542;font-variant-numeric:tabular-nums;font-size:16px}'
    + '@media (max-width:820px),(max-height:500px){#maint-banner{top:auto;bottom:8px;font-size:12px;padding:4px 12px}#maint-banner b{font-size:13px}}';
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'maint-banner'; el.setAttribute('role', 'status');
  /* 開頭畫面、設定等是 dialog（最上層），一般 z-index 蓋不過 → 用 popover 也放進最上層；有新的 dialog 打開就重新放到最上面 */
  const canTop = 'showPopover' in el; if (canTop) el.popover = 'manual';
  let open = '';
  const raise = () => { if (!canTop || !el.isConnected) return; const now = [...document.querySelectorAll('dialog[open]')].map(d => d.id).join(); if (now === open && el.matches(':popover-open')) return; open = now; try { el.hidePopover(); } catch (e) { /* 還沒打開 */ } try { el.showPopover(); } catch (e) { /* ignore */ } };
  const two = n => String(n).padStart(2, '0');
  const tick = () => {
    const now = Date.now();
    if (now >= END) { el.remove(); css.remove(); clearInterval(timer); return; }
    raise();
    if (now >= START) { el.innerHTML = '🔧 伺服器維護中，預計 <b>17:00</b> 恢復'; return; }
    const s = Math.ceil((START - now) / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    el.innerHTML = `🔧 16:30～17:00 伺服器維護　倒數 <b>${h ? h + ':' : ''}${two(m)}:${two(s % 60)}</b>`;
  };
  tick(); const timer = setInterval(tick, 1000);
  const mount = () => { document.body.appendChild(el); raise(); };
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
