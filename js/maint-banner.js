/* 2026-12-10 使用者：伺服器維護重啟，大廳顯示倒數給大家看。
   12-18 起維修時間由台北伺服器給（/etc/volleycourt/maint.json → 大廳連線 k:'maint' → window.VB_MAINT，js/lobby-client.js）：
   不用再改這個檔、重新部署網頁；伺服器沒設定或時間過了就不顯示。維修前 20 分鐘起積分賽暫停配對，倒數也寫「暫停排位」。
   電腦版放在右上綠色功能列正下方；手機放畫面最下面正中間、不吃點擊。比賽頁沒有載入這個檔（比賽中不出現）。 */
(() => {
  const AFTER = 15 * 60e3;   /* 維修時間過了 15 分鐘內還在（伺服器重開中）顯示「維修中」 */
  const css = document.createElement('style');
  css.textContent = '#maint-banner{margin-left:auto;display:flex;align-items:center;gap:8px;padding:7px 16px;border-radius:999px;background:rgba(14,26,48,.94);color:#fff;'
    + 'font:700 16px/1.3 system-ui,"Microsoft JhengHei",sans-serif;border:2px solid #f5c542;white-space:nowrap;pointer-events:none}'
    + '#maint-banner b{color:#f5c542;font-variant-numeric:tabular-nums;font-size:20px}'
    + 'html.m-touch #maint-banner{position:fixed;z-index:40;right:calc(var(--m-pr,0px) + 8px);bottom:8px;font-size:13px;padding:5px 12px;box-shadow:0 4px 14px rgba(0,0,0,.35)}'
    + 'html.m-touch #maint-banner{top:auto;right:auto;left:50%;bottom:4px;transform:translateX(-50%);font-size:12px;padding:3px 12px}'
    + 'html.m-touch #maint-banner b{font-size:16px}'
    /* 27-01-01 使用者截圖：新大廳最下面中間有聊天和左邊的卡片 → 改放上面那排圖示下面的空地；開著介面、隊伍畫面、聊天拉開時照舊在最下面 */
    + 'html.lb2.m-touch:not(.kit-on, .l2-teaming, :has(.l2-chat.big)) #maint-banner{top:calc(var(--m-pt,0px) + 59px);bottom:auto;left:auto;right:calc(var(--m-pr,0px) + 112px);transform:none}'
    + '#maint-banner[hidden]{display:none}'
    + '#maint-banner.mb-fix{position:fixed;z-index:2147483000;right:calc(var(--m-pr,0px) + 12px);bottom:12px;box-shadow:0 4px 14px rgba(0,0,0,.35)}';
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'maint-banner'; el.setAttribute('role', 'status');
  const two = n => String(n).padStart(2, '0');
  const hm = t => new Date(t).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
  const tick = () => {
    const m = window.VB_MAINT, now = Date.now();
    if (!m || !Number.isFinite(m.at) || now >= m.at + AFTER) { el.hidden = true; return; }
    el.hidden = false;
    if (now >= m.at) { el.innerHTML = '伺服器維修中，斷線請 <b>重新整理</b>'; return; }
    const s = Math.ceil((m.at - now) / 1000), h = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60);
    el.innerHTML = `${hm(m.at)} 伺服器維修${now >= m.lock ? '，暫停排位' : ''}　倒數 <b>${h ? h + ':' : ''}${two(mm)}:${two(s % 60)}</b>`;
  };
  const mount = () => {
    /* 手機的 footer 是收起來的選單（藏起來時裡面的東西也看不到）→ 手機直接掛在 body */
    el.classList.add('mb-fix'); document.body.appendChild(el); place();   /* 12-11 使用者：右下角現在不能放 → 放在右上綠色功能列（聊天／在線／設定／更多）正下方 */
  };
  const bar = () => document.querySelector('.hud-right') || [...document.querySelectorAll('button,a')].find(b => /更多/.test(b.textContent) && b.offsetParent)?.parentElement;
  /* 12-11 body 有 zoom（電腦版大廳鎖 16:9）：位置要除以 zoom，不然偏右跑出畫面；功能列外框 overflow:hidden，掛在裡面會被切掉 → 掛 body、固定在功能列正下方置中 */
  /* 12-16 使用者截圖：手機掛在功能列下面會蓋到「隊長・開啟天梯模式」和房間列表的篩選 → 手機改放畫面最下面正中間（大廳、自訂房間那裡都是空的），縮小一點 */
  const phone = () => document.documentElement.classList.contains('m-touch');
  const place = () => { if (phone()) { el.style.cssText = ''; return; }   /* 手機的位置寫在上面的樣式 */
    const b = bar(); if (!b || !b.offsetParent) return; const r = b.getBoundingClientRect(); if (!r.width) return; const bz = parseFloat(getComputedStyle(document.body).zoom) || 1, w = el.offsetWidth || 260;
    el.style.top = Math.round(r.bottom / bz + 8) + 'px'; el.style.bottom = 'auto'; el.style.right = 'auto'; el.style.left = Math.round(Math.max(6, Math.min(innerWidth / bz - w - 6, (r.left + r.width / 2) / bz - w / 2))) + 'px'; };
  addEventListener('vb-maint', () => { tick(); place(); });
  tick(); setInterval(() => { tick(); if (!el.hidden) place(); }, 1000);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
