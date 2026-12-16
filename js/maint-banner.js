/* 2026-12-10 使用者：16:30～17:00 伺服器維護重啟，大廳顯示倒數給大家看。
   放在大廳右下角「一起上場，打好每一球。」那格（倒數期間取代那句），比賽中不出現、不擋玩家。
   手機大廳沒有那句 → 固定在右下角、不吃點擊。
   下次維護只要改 START／END；END 過了自己不顯示（可以留著不刪）。 */
(() => {
  /* 12-16 使用者：「今天 19:00-19:10 進行伺服器維修，然後倒數維修時間」（大廳右上小條）；19:10 後自己不顯示 */
  const START = Date.parse('2026-12-16T19:00:00+08:00'), END = Date.parse('2026-12-16T19:10:00+08:00');
  if (Date.now() >= END) return;
  const css = document.createElement('style');
  css.textContent = '#maint-banner{margin-left:auto;display:flex;align-items:center;gap:8px;padding:7px 16px;border-radius:999px;background:rgba(14,26,48,.94);color:#fff;'
    + 'font:700 16px/1.3 system-ui,"Microsoft JhengHei",sans-serif;border:2px solid #f5c542;white-space:nowrap;pointer-events:none}'
    + '#maint-banner b{color:#f5c542;font-variant-numeric:tabular-nums;font-size:20px}'
    + 'footer>.muted.maint-hide{display:none}'
    + 'html.m-touch #maint-banner{position:fixed;z-index:40;right:calc(var(--m-pr,0px) + 8px);bottom:8px;font-size:13px;padding:5px 12px;box-shadow:0 4px 14px rgba(0,0,0,.35)}'
    + 'html.m-touch #maint-banner b{font-size:16px}'
    + '#maint-banner.mb-fix{position:fixed;z-index:2147483000;right:calc(var(--m-pr,0px) + 12px);bottom:12px;box-shadow:0 4px 14px rgba(0,0,0,.35)}';
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'maint-banner'; el.setAttribute('role', 'status');
  const two = n => String(n).padStart(2, '0');
  let slogan = null;
  const tick = () => {
    const now = Date.now();
    if (now >= END) { el.remove(); css.remove(); slogan?.classList.remove('maint-hide'); clearInterval(timer); return; }
    if (now >= START) { el.innerHTML = '🔧 伺服器維修中（約 10 分鐘），斷線請 <b>重新整理</b>'; return; }
    const s = Math.ceil((START - now) / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    el.innerHTML = `🔧 19:00 伺服器維修　倒數 <b>${h ? h + ':' : ''}${two(m)}:${two(s % 60)}</b>`;
  };
  const mount = () => {
    slogan = document.querySelector('footer > .muted');
    /* 手機的 footer 是收起來的選單（藏起來時裡面的東西也看不到）→ 手機直接掛在 body */
    el.classList.add('mb-fix'); document.body.appendChild(el); place();   /* 12-11 使用者：右下角現在不能放 → 放在右上綠色功能列（聊天／在線／設定／更多）正下方 */
  };
  const bar = () => document.querySelector('.hud-right') || [...document.querySelectorAll('button,a')].find(b => /更多/.test(b.textContent) && b.offsetParent)?.parentElement;
  /* 12-11 body 有 zoom（電腦版大廳鎖 16:9）：位置要除以 zoom，不然偏右跑出畫面；功能列外框 overflow:hidden，掛在裡面會被切掉 → 掛 body、固定在功能列正下方置中 */
  /* 12-16 使用者截圖：手機掛在功能列下面會蓋到「隊長・開啟天梯模式」和房間列表的篩選 → 手機改放畫面最下面正中間（大廳、自訂房間那裡都是空的），縮小一點 */
  const phone = () => document.documentElement.classList.contains('m-touch');
  const place = () => { if (phone()) { Object.assign(el.style, { top: 'auto', right: 'auto', left: '50%', bottom: '4px', transform: 'translateX(-50%)', fontSize: '12px', padding: '3px 12px' }); return; } el.style.transform = ''; const b = bar(); if (!b || !b.offsetParent) return; const r = b.getBoundingClientRect(); if (!r.width) return; const bz = parseFloat(getComputedStyle(document.body).zoom) || 1, w = el.offsetWidth || 260;
    el.style.top = Math.round(r.bottom / bz + 8) + 'px'; el.style.bottom = 'auto'; el.style.right = 'auto'; el.style.left = Math.round(Math.max(6, Math.min(innerWidth / bz - w - 6, (r.left + r.width / 2) / bz - w / 2))) + 'px'; };
  tick(); const timer = setInterval(() => { tick(); place(); }, 1000);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
