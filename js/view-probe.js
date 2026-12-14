/* 暫時的檢測（12-14，只有測試站的 iPhone App 會載入，見 js/mobile-gate.js）：
   轉橫後網頁拿到的高度比螢幕少時，逐一試幾種方法，每種等 1.6 秒，記下大小變化，最後把紀錄寫在畫面上給使用者截圖。找到可靠的修法後整個檔刪掉 */
(() => {
  const de = document.documentElement, T0 = performance.now(), L = [], KEY = 'vb.probe.reload';
  const now = () => Math.round(performance.now() - T0), land = () => innerWidth > innerHeight;
  const sw = () => Math.max(screen.width, screen.height), sh = () => Math.min(screen.width, screen.height);
  const bad = () => land() && (sh() - innerHeight > 4 || sw() - innerWidth > 4);
  const env = document.createElement('div'); env.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  const meta = () => document.querySelector('meta[name=viewport]');
  const state = () => {
    if (!env.isConnected) de.appendChild(env); const c = getComputedStyle(env), n = (v) => Math.round(parseFloat(v) || 0), v = window.visualViewport;
    return `${innerWidth}x${innerHeight} c${de.clientHeight} v${v ? Math.round(v.height) : '-'} 邊${n(c.paddingTop)}/${n(c.paddingRight)}/${n(c.paddingBottom)}/${n(c.paddingLeft)} 角${screen.orientation ? screen.orientation.angle : '-'},${window.orientation ?? '-'} 捲${Math.round(scrollY)}`;
  };
  let last = ''; const log = (t) => L.push(`${now()} ${t}`), tick = (why) => { const s = state(); if (s !== last) { last = s; log(`${s}${why ? ' ' + why : ''}`); } };
  let pt = performance.now(); const poll = setInterval(() => { const t = performance.now(); if (t - pt > 300) log(`（卡住 ${Math.round(t - pt)}）`); pt = t; tick(''); }, 40);
  for (const e of ['resize', 'orientationchange', 'pageshow', 'load']) addEventListener(e, () => { log('＊' + e); tick(''); });
  if (screen.orientation) screen.orientation.addEventListener('change', () => log('＊轉向'));
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const vf = async (ms) => { const m = meta(), k = m.getAttribute('content'); m.setAttribute('content', k.replace('viewport-fit=cover', 'viewport-fit=auto')); await w(ms); m.setAttribute('content', k); };
  const tries = [
    ['A 什麼都不做', async () => {}],
    ['B 頁面拉高再捲一下', async () => { const st = document.createElement('style'); st.id = 'probe-b'; st.textContent = `html.m-touch,html.m-touch body{overflow:visible!important}html.m-touch{min-height:${sh() + 60}px}`; document.head.appendChild(st); await w(60); scrollTo(0, 30); await w(120); scrollTo(0, 0); await w(300); st.remove(); }],
    ['C 換新的 viewport', async () => { const m = meta(), k = m.getAttribute('content'); m.remove(); await w(60); const n = document.createElement('meta'); n.name = 'viewport'; n.setAttribute('content', k); document.head.appendChild(n); }],
    ['D 指定高度', async () => { const m = meta(), k = m.getAttribute('content'); m.setAttribute('content', k.replace('width=device-width', `width=${sw()},height=${sh()}`)); await w(400); m.setAttribute('content', k); }],
    ['E 關開 80', () => vf(80)], ['F 關開 600', () => vf(600)], ['G 關開 80', () => vf(80)],
  ];
  const good = async () => { for (let i = 0; i < 8; i++) { if (bad()) return false; await w(50); } return true; };
  const show = (head) => {
    clearInterval(poll); const d = document.createElement('dialog'); d.style.cssText = 'position:fixed;inset:0;margin:0;border:0;width:100vw;height:100dvh;max-width:none;max-height:none;box-sizing:border-box;padding:8px 64px 24px;background:#000;color:#fff;font:9px/1.25 Menlo,monospace;columns:3;column-gap:10px;column-fill:auto;overflow:hidden;white-space:pre-wrap;word-break:break-all';
    const h = document.createElement('div'); h.style.cssText = 'font:700 13px/1.4 system-ui;color:#FFB81C'; h.textContent = head + '（截圖後點一下關掉）';
    const b = document.createElement('div'); b.textContent = `螢幕 ${screen.width}x${screen.height} iOS ${(navigator.userAgent.match(/OS ([\d_]+)/) || [])[1] || '?'} / ${(navigator.userAgent.match(/Version\/([\d.]+)/) || [])[1] || '?'}\n` + L.join('\n');
    d.append(h, b); d.addEventListener('click', () => d.close()); de.appendChild(d); d.showModal();
  };
  (async () => {
    const prev = (() => { try { const v = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return v; } catch (e) { return null; } })();
    log('開始 ' + (document.referrer ? '' : '直接開')); tick('');
    while (!document.body || document.readyState === 'loading') await w(50);
    while (!land()) await w(100);   // 還直拿：等轉橫
    const t1 = performance.now(); while (performance.now() - t1 < 1500) await w(50);
    if (prev) { L.unshift(...prev.split('\n'), '── 重新載入 ──'); show((await good()) ? '重新載入後：好了' : '全部都沒用'); return; }
    if (await good()) { log('一開始就正常'); if (performance.now() - t1 < 60000 && L.some((x) => /x(3[0-9]{2}) /.test(x) && x.includes(`x${sh() - 59} `))) show('自己好了'); return; }
    for (const [name, fn] of tries) {
      log('▶' + name); await fn(); const t = performance.now(); let ok = false;
      while (performance.now() - t < 1600) { await w(50); if (!bad() && await good()) { ok = true; break; } }
      if (ok) { log('✔ 好了'); await w(2500); log(bad() ? '✘ 又壞了' : '✔ 2.5 秒後還是好的'); if (!bad()) { show('有效：' + name); return; } }
    }
    log('▶H 重新載入'); try { sessionStorage.setItem(KEY, L.join('\n')); } catch (e) { /* ignore */ } location.reload();
  })();
})();
