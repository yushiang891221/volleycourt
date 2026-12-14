/* 暫時的檢測（12-14，只有測試站的 iPhone App 會載入，見 js/mobile-gate.js）：記下轉橫後網頁大小的變化，
   4.5 秒後畫面還是沒填滿，才把紀錄寫在畫面上給使用者截圖。真機確認修好後整個檔刪掉 */
(() => {
  const de = document.documentElement, T0 = performance.now(), L = [];
  const now = () => Math.round(performance.now() - T0), land = () => innerWidth > innerHeight;
  const sw = () => Math.max(screen.width, screen.height), sh = () => Math.min(screen.width, screen.height);
  const bad = () => land() && (sh() - innerHeight > 4 || sw() - innerWidth > 4);
  const env = document.createElement('div'); env.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  const dvh = () => { const e = document.createElement('div'); e.style.cssText = 'position:fixed;top:0;height:100dvh;visibility:hidden'; de.appendChild(e); const h = Math.round(e.getBoundingClientRect().height); e.remove(); return h; };
  const state = () => {
    if (!env.isConnected) de.appendChild(env); const c = getComputedStyle(env), n = (v) => Math.round(parseFloat(v) || 0), v = window.visualViewport;
    return `${innerWidth}x${innerHeight} c${de.clientHeight} v${v ? Math.round(v.height) : '-'} 邊${n(c.paddingTop)}/${n(c.paddingRight)}/${n(c.paddingBottom)}/${n(c.paddingLeft)} 角${screen.orientation ? screen.orientation.angle : '-'},${window.orientation ?? '-'} 捲${Math.round(scrollY)}`;
  };
  let last = ''; const log = (t) => L.push(`${now()} ${t}`), tick = (why) => { const s = state(); if (s !== last) { last = s; log(`${s}${why ? ' ' + why : ''}`); } };
  let pt = performance.now(); const poll = setInterval(() => { const t = performance.now(); if (t - pt > 300) log(`（卡住 ${Math.round(t - pt)}）`); pt = t; tick(''); }, 40);
  for (const e of ['resize', 'orientationchange', 'pageshow', 'load']) addEventListener(e, () => { log('＊' + e); tick(''); });
  if (screen.orientation) screen.orientation.addEventListener('change', () => log('＊轉向'));
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const show = (head) => {
    clearInterval(poll); const d = document.createElement('dialog'); d.style.cssText = 'position:fixed;inset:0;margin:0;border:0;width:100vw;height:100dvh;max-width:none;max-height:none;box-sizing:border-box;padding:8px 64px 24px;background:#000;color:#fff;font:9px/1.25 Menlo,monospace;columns:3;column-gap:10px;column-fill:auto;overflow:hidden;white-space:pre-wrap;word-break:break-all';
    const h = document.createElement('div'); h.style.cssText = 'font:700 13px/1.4 system-ui;color:#FFB81C'; h.textContent = head + '（截圖後點一下關掉）';
    const b = document.createElement('div'); b.textContent = `螢幕 ${screen.width}x${screen.height} iOS ${(navigator.userAgent.match(/OS ([\d_]+)/) || [])[1] || '?'} / ${(navigator.userAgent.match(/Version\/([\d.]+)/) || [])[1] || '?'}\n` + L.join('\n');
    d.append(h, b); d.addEventListener('click', () => d.close()); de.appendChild(d); d.showModal();
  };
  (async () => {
    log('開始'); tick('');
    while (!document.body || document.readyState === 'loading') await w(50);
    while (Math.abs(window.orientation || 0) !== 90) await w(100);   // 還直拿：等轉橫
    await w(4500);
    const i = document.querySelector('#intro[open]'), b = i ? Math.round(i.getBoundingClientRect().height) : sh();
    log(`開始畫面 ${b} dvh${dvh()} ${de.className}`);
    if (bad() || sh() - b > 4) show('還是不對'); else clearInterval(poll);
  })();
})();
