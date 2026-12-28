// 手機關卡（2026-11-17 使用者要求）：只在觸控裝置（手機、平板）作用，電腦完全不跑
//   1. 不是從「主畫面圖示」打開（還在瀏覽器裡）＝不能玩，整頁換成「怎麼加入主畫面」教學
//      LINE 內建瀏覽器自動改用手機的預設瀏覽器打開；FB／IG 等內建瀏覽器教他用瀏覽器開
//   2. 從主畫面打開後：直拿手機＝黑畫面「請將手機轉過來」，要橫拿才看得到、按得到東西（包含開始遊戲）
//   3. 頁面固定大小、不能捲動、不能縮放；大廳（data-fit＝設計寬度）整個等比縮進手機畫面
//   12-23 使用者「訪客用手機點連結就能直接玩一場」、12-24「不登入也能玩」：沒登入過的手機在瀏覽器裡一直都能玩（js/guest.js），
//      要登入時才請他加到主畫面。iPhone 主畫面 App 的存檔跟 Safari 分開，所以要先加再登入，不然登入過還要再登一次
//      LINE、IG、FB 這類 App 裡的瀏覽器照舊請他改用 Safari／Chrome：那些 App 鎖直的，轉不成橫的，玩不了
//   本機測試：網址加 ?pwa=skip（只在 localhost 有效）跳過第 1 關
(() => {
  // 12-28 使用者「有人反映 iPad 沒辦法玩」：說明都寫「手機」「iPhone」，舊 iPad 更新不了也叫他更新 → iPad 說 iPad 的話。iPhone 選「電腦版網站」也自稱 Mac，用螢幕大小分
  const isPad = (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && Math.min(screen.width, screen.height) >= 700;
  // 12-10 錯誤紀錄：iOS 15 進大廳全壞。舊瀏覽器沒有 importmap（Safari 16.4／Chrome 89 才有）＝three.js 和大廳模組全部載不起來 → 直接請他更新，不讓他看到壞掉的大廳
  //   Chrome 89～95 有 importmap 但沒有 HTMLScriptElement.supports，看版本號放行
  const okMap = (() => {
    const S = window.HTMLScriptElement;
    if (S && typeof S.supports === 'function') return S.supports('importmap');
    const cr = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent);
    return !!cr && +cr[1] >= 89 && !/iPhone|iPad|iPod/.test(navigator.userAgent);
  })();
  if (!okMap) {
    const old = isPad ? '請把 iPad 更新到 iPadOS 16.4 以上。沒辦法更新的舊機型，請改用別的裝置玩' : /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
      ? '請把 iPhone 更新到 iOS 16.4 以上' : '瀏覽器太舊，請更新後再開';
    const show = () => {
      const d = document.createElement('div');
      d.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:#111B2B;color:#EEF2F7;font:700 20px/1.5 system-ui,sans-serif;text-align:center');
      d.innerHTML = '<b style="font:900 30px/1 system-ui,sans-serif;letter-spacing:.06em">PLAY <i style="font-style:normal;color:#E2B865">ONE</i></b>';
      const p = document.createElement('div'); p.textContent = old; d.appendChild(p);
      document.body.replaceChildren(d);   // 整頁換掉：開場畫面是 showModal 的 dialog（最上層），z-index 蓋不過，拿掉才不會讓他按「開始遊戲」進壞掉的大廳
    };
    if (document.readyState !== 'loading') show(); else document.addEventListener('DOMContentLoaded', show);
    return;
  }
  // 12-10 AbortSignal.timeout（Safari 16／Chrome 103 才有）：servers.js、lobby-client.js、auth.js 都有用，舊一點的有 importmap 瀏覽器補上
  if (window.AbortSignal && typeof AbortSignal.timeout !== 'function') AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => { try { c.abort(new DOMException('signal timed out', 'TimeoutError')); } catch (e) { c.abort(); } }, ms); return c.signal; };
  // 12-07 省流量：電腦也要註冊（sw.js 把模型、貼圖、音樂存在玩家裝置，關掉網頁再開不用重新下載）
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  guestTest();
  if (!matchMedia('(pointer: coarse)').matches) return;
  /* 12-18 使用者「其他所有操作介面的觸覺 feedback」（比賽動作鍵 3db84a5 那種）：大廳、遊戲裡所有按鈕按下去都震一下＋縮一點、變亮、白框。
     安卓 navigator.vibrate；iPhone 沒有 → 點一個藏起來的 iOS 18「開關」（系統會輕震一下，iOS 17 以下沒反應也不會壞）。
     比賽動作鍵（#vpad）、羽球鍵（data-rk）自己已經有，不重複；拉桿（range）不算 */
  {
    const ios = !navigator.vibrate && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
    let lb = null;
    const buzz = () => {
      if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) { /* ignore */ } return; }
      if (!ios) return;
      if (!lb) { lb = document.createElement('label'); const ip = document.createElement('input'); lb.setAttribute('aria-hidden', 'true'); lb.style.display = 'none'; ip.type = 'checkbox'; ip.setAttribute('switch', ''); lb.appendChild(ip); document.head.appendChild(lb); }
      try { lb.click(); } catch (e) { /* ignore */ }
    };
    const st = document.createElement('style');
    st.textContent = '.tap-on{scale:.93;filter:brightness(1.22);outline:3px solid rgba(255,255,255,.92)!important;outline-offset:2px;transition-duration:0s!important}';
    /* 12-18 使用者截圖「常常手機版會按到有放大鏡出現」：iPhone 長按到可以選的字（按鍵上的字、面板文字）會跳出選字放大鏡 →
       觸控裝置上整頁不能選字、不跳長按選單（打字的地方照常可以選） */
    st.textContent += 'html.m-touch *:not(input):not(textarea):not([contenteditable]):not([contenteditable] *){-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}';
    document.addEventListener('selectstart', (e) => { const t = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement; if (!t || !t.closest('input, textarea, [contenteditable]')) e.preventDefault(); }, true);
    document.head.appendChild(st);
    const SEL = 'button, [role=button], a[href], summary, select, label, input[type=checkbox], input[type=radio]';
    addEventListener('pointerdown', (e) => {
      const b = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (!b || b.disabled || b === lb || b.closest('#vpad, [data-rk]')) return;
      buzz(); b.classList.add('tap-on');
      const off = () => { b.classList.remove('tap-on'); removeEventListener('pointerup', off, true); removeEventListener('pointercancel', off, true); };
      addEventListener('pointerup', off, true); addEventListener('pointercancel', off, true);
    }, { capture: true, passive: true });
  }
  const de = document.documentElement, me = document.currentScript, fitW = +(me && me.dataset.fit) || 0, fitH = +(me && me.dataset.fitH) || 560;
  de.classList.add('m-touch');
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), q = new URLSearchParams(location.search);
  try { if (local && q.get('pwa') === 'skip') sessionStorage.setItem('vb.pwa.skip', '1'); } catch (e) { /* ignore */ }
  let skip = false; try { skip = local && sessionStorage.getItem('vb.pwa.skip') === '1'; } catch (e) { /* ignore */ }
  const embedded = (() => { try { return window.top !== window && window.top.location.origin === location.origin; } catch (e) { return false; } })();   // 大廳背景的球館（同網站的框框）：外面的大廳已經過關了
  const app = embedded || navigator.standalone === true || ['fullscreen', 'standalone', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // 12-10 玩家回報：Threads（Android）裡打開看不到「安裝應用程式」→ Threads 的 UA 寫的是 Barcelona（開發代號），沒被認出是 App 內建瀏覽器；Android 其他 App 的內建瀏覽器 UA 有「; wv)」
  const android = /Android/i.test(ua), line = /\bLine\//i.test(ua), inApp = line || /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Messenger|Threads|Barcelona/i.test(ua) || (android && /; wv\)/.test(ua));
  if (line && !app && !q.has('openExternalBrowser')) { q.set('openExternalBrowser', '1'); location.replace(location.pathname + '?' + q + location.hash); return; }

  // 安裝成 App 需要的檔案
  const head = document.head || de;
  const add = (tag, attrs) => { const el = document.createElement(tag); for (const k in attrs) el.setAttribute(k, attrs[k]); head.appendChild(el); };
  if (!document.querySelector('link[rel=manifest]')) add('link', { rel: 'manifest', href: '/manifest.webmanifest' });
  // 狀態列透明這幾個最好直接寫在 HTML（iPhone 可能不讀 JS 事後補的）；HTML 沒寫才補
  const meta = (name, content) => { if (!document.querySelector(`meta[name="${name}"]`)) add('meta', { name, content }); };
  meta('apple-mobile-web-app-capable', 'yes');
  meta('mobile-web-app-capable', 'yes');
  meta('apple-mobile-web-app-status-bar-style', 'black-translucent');
  add('meta', { name: 'apple-mobile-web-app-title', content: 'Play One' });
  add('meta', { name: 'theme-color', content: '#111B2B' });
  const vp = document.querySelector('meta[name=viewport]'); if (vp) vp.setAttribute('content', 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');

  // ---- 訪客（這台沒登入過）：在瀏覽器裡也放行，不限場數（12-24）。真正的守門在比賽頁（js/guest.js 的 guestPage），這裡只決定要不要蓋教學頁
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const newbie = (() => { try { return !localStorage.getItem('vb.account.owner') && !Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch (e) { return false; } })();   // 不能存檔的瀏覽器：照舊
  if (/^[12]$/.test(q.get('played'))) try { localStorage.setItem('vb.trial.done', '1'); if (q.get('played') === '2') localStorage.setItem('vb.spiked', '1'); /* 2＝自己扣到過球 */ } catch (e) { /* ignore */ }   // iPhone 在 Safari 體驗過才加到主畫面：主畫面那份也記得（assets/played.webmanifest）
  const guestPage = /\/gym(\.html)?$/.test(location.pathname)
    ? ['trial', 'practice', 'lobby'].some((k) => q.get(k) === '1') && !['ranked', 'watch', 'cup', 'host'].some((k) => q.has(k))
    : !['login', 'party', 'room', 'kicked', 'deleted', 'code', 'error'].some((k) => q.has(k));   // 組隊、房間連結照舊先登入
  // 12-26 玩家回報「安卓下載點不開，就不能登入了」：主畫面圖示打不開的安卓沒有別的路。安卓的瀏覽器能全螢幕、能鎖橫的，讓他在瀏覽器裡登入玩：
  //   按過教學頁的「打不開？在瀏覽器登入玩」（記在這台），或從主畫面圖示點進來、手機卻只是開一個瀏覽器分頁（網址帶 app=1，又不是 App 模式）
  const web = android && !app && !skip && !inApp && (get('vb.web') === '1' || q.get('app') === '1');
  if (web) try { localStorage.setItem('vb.web', '1'); } catch (e) { /* 不能存：這一頁照樣放行 */ }
  const tryOut = !app && !skip && !inApp && !web && newbie && guestPage;

  const css = `
html.m-touch, html.m-touch body { overflow: hidden !important; overscroll-behavior: none; -webkit-text-size-adjust: 100%; touch-action: manipulation; }
html.m-touch { --m-sl: env(safe-area-inset-left, 0px); --m-sr: env(safe-area-inset-right, 0px); --m-sb: env(safe-area-inset-bottom, 0px); }
html.m-touch body { position: fixed; inset: 0; }
html.m-touch.m-tall #app .stage { height: var(--m-vh) !important; }
html.m-touch, html.m-touch body, html.m-touch body * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
html.m-touch input, html.m-touch textarea, html.m-touch [contenteditable], html.m-touch [contenteditable] * { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }
html.m-touch.m-fit body { left: 0; right: auto; zoom: var(--m-zoom); width: var(--m-w) !important; min-width: 0 !important; height: var(--m-h) !important; box-sizing: border-box; padding-left: var(--m-pl) !important; padding-right: var(--m-pr) !important; padding-bottom: var(--m-pb) !important; }
html.m-touch.m-fit body dialog { max-width: calc(100vw - var(--m-sl) - var(--m-sr) - 8px); max-height: calc(100dvh - 8px); overflow: auto; box-sizing: border-box; }
dialog.m-rotate, dialog.m-gate { max-width: none; max-height: none; width: 100vw; height: 100dvh; margin: 0; border: 0; }
dialog.m-rotate::backdrop, dialog.m-gate::backdrop { background: transparent; }
.m-rotate { position: fixed; inset: 0; z-index: 2147483000; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 26px; background: rgba(12, 14, 18, .88); color: #fff; font: 600 16px/1.5 "Noto Sans TC", system-ui, sans-serif; text-align: center; padding: 24px; -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px); }
.m-rotate svg { width: 96px; height: 96px; }
.m-rotate[open] { display: flex; }
.m-gate { position: fixed; inset: 0; z-index: 2147483001; overflow: auto; background: radial-gradient(120% 80% at 20% 0%, #13414a 0%, #111B2B 55%, #0b1220 100%); color: #EEF2F7; font: 500 16px/1.6 "Noto Sans TC", system-ui, sans-serif; padding: max(28px, env(safe-area-inset-top)) 22px 32px; box-sizing: border-box; touch-action: pan-y; }
.m-gate * { box-sizing: border-box; }
.m-gate .m-in { max-width: 520px; margin: 0 auto; }
.m-gate .m-logo { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
.m-gate .m-logo img { width: 56px; height: 56px; border-radius: 14px; }
.m-gate .m-logo b { font: 900 28px/1 system-ui, sans-serif; letter-spacing: .06em; } .m-gate .m-logo b i { font-style: normal; color: #E2B865; }
.m-gate h1 { font-size: 22px; line-height: 1.35; margin: 0 0 6px; } .m-gate .m-sub { color: #B9C4D2; margin: 0 0 20px; font-size: 15px; }
.m-gate ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.m-gate li { display: flex; gap: 14px; align-items: flex-start; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12); border-radius: 14px; padding: 14px; }
.m-gate li .n { flex: none; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: #E2B865; color: #1B2638; font-weight: 900; }
.m-gate li strong { color: #FFE7A8; } .m-gate .ic { display: inline-block; vertical-align: -5px; width: 22px; height: 22px; margin: 0 2px; }
.m-gate .m-btn { display: block; width: 100%; margin: 4px 0 18px; padding: 15px; border: 0; border-radius: 14px; background: linear-gradient(90deg, #E8C273, #D39A3E); color: #1B2638; font: 900 18px/1 system-ui, sans-serif; }
.m-gate .m-btn[hidden] { display: none; }
.m-gate .m-two { display: flex; flex-wrap: wrap; gap: 10px; } .m-gate .m-two .m-btn { flex: 1 1 220px; width: auto; }   /* 橫拿並排、直拿上下 */
.m-gate .m-why { margin-top: 18px; color: #93A1B3; font-size: 13px; }
.m-gate .m-ok { margin-top: 16px; padding: 14px; border-radius: 14px; background: rgba(48,164,108,.18); border: 1px solid rgba(48,164,108,.6); color: #CFF5DE; font-weight: 700; }
.m-gate .m-ok[hidden] { display: none; }`;
  const st = document.createElement('style'); st.textContent = css; head.appendChild(st);

  const mine = new Set();   // 我們自己的視窗（教學頁、轉向畫面）
  // iPhone 轉向後有時整頁會停在往下捲一段的位置（上方留一條空白）：轉完捲回最上面，再叫畫面重新量大小
  const unshift = () => { if (scrollX || scrollY) scrollTo(0, 0); if (document.body && (document.body.scrollTop || document.body.scrollLeft)) document.body.scrollTop = document.body.scrollLeft = 0; };
  /* 12-14 使用者：iPhone 還沒到開始畫面就打橫，下方空一條。手機實測紀錄（430×932、動態島）：轉橫那一刻 iPhone 把直拿時上面的 59 算進來，
     網頁從 430 縮成 371；0.5 秒後那 59 收回去了，高度卻沒還回來，之後一直是 371。
     → 橫拿時發現變矮，就在 viewport 直接寫死螢幕的寬高，0.1 秒內回到 430、畫面不會跳，並一直保持；轉回直的才還原。
     （「viewport-fit 關掉再打開」也會好，但中間大小跳三次、會閃，別再用）使用者 12-14 真機確認好了 */
  const iph = !!vp && !embedded && navigator.standalone === true && ios, pad = iph && !/iPhone|iPod/.test(ua), VP0 = vp ? vp.getAttribute('content') : '';
  const scrH = () => Math.min(screen.width, screen.height), typing = () => { const a = document.activeElement; return !!a && (a.matches('input, textarea') || a.isContentEditable); };
  let tall = false, tallTimer = 0;
  const tallStep = () => {
    // 12-26 使用者 iPad Air 截圖：下面一樣空一條（少掉的剛好是上面時間電量那條的高度）→ iPad 也照做；分割畫面、小視窗本來就比螢幕小，不算
    const part = pad && Math.max(outerWidth || 0, 1) < Math.max(screen.width, screen.height) - 2;
    if (Math.abs(window.orientation || 0) !== 90 || part) { if (tall) { tall = false; vp.setAttribute('content', VP0); de.classList.remove('m-tall'); de.style.removeProperty('--m-vh'); } return; }
    const d = scrH() - de.clientHeight; if (tall || d <= 4 || d >= 90 || de.clientWidth <= de.clientHeight || typing()) return;   // 差太多＝不是這個問題
    tall = true; vp.setAttribute('content', VP0.replace('width=device-width', `width=${Math.max(screen.width, screen.height)},height=${scrH()}`));
    de.style.setProperty('--m-vh', scrH() + 'px'); de.classList.add('m-tall');
    for (const t of [0, 60, 200, 600]) setTimeout(() => dispatchEvent(new Event('resize')), t);   // iPhone 這時不會自己發 resize
  };
  const tallWatch = () => { tallStep(); clearInterval(tallTimer); const t0 = performance.now(); tallTimer = setInterval(() => { tallStep(); if (performance.now() - t0 > 5000) clearInterval(tallTimer); }, 30); };
  if (iph) { tallWatch(); addEventListener('orientationchange', tallWatch); addEventListener('pageshow', tallWatch); addEventListener('resize', tallStep); }
  // 大廳：整個畫面等比縮進手機（設計寬度 fitW，太矮的手機也照高度縮）
  if (fitW && (app || skip || tryOut || web)) {   // 教學頁蓋著時不用縮
    de.classList.add('m-fit');
    const FULL = '.vb-settings, #equip-panel, #ach-panel, #profile-panel, #team-hub, #friends-panel, #system-mail, #about-game, #rank-board, #lobby-news, #cup-panel, dialog[data-kit]';   // 12-19 比賽（盃賽）也滿版：以前不在清單裡，手機上比螢幕寬、左右壓到動態島
    const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;padding-top:env(safe-area-inset-top,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
    const fit = () => {
      if (!probe.isConnected) de.appendChild(probe);
      const ps = getComputedStyle(probe), st = parseFloat(ps.paddingTop) || 0, sl = parseFloat(ps.paddingLeft) || 0, sr = parseFloat(ps.paddingRight) || 0, sb = parseFloat(ps.paddingBottom) || 0;
      const H = tall ? scrH() : innerHeight, w = innerWidth - sl - sr, h = H - sb, tab = Math.min(innerWidth, H) >= 600,   // 平板：比手機設計的 820×360 大很多，要跟著放大，不然卡片小小的、往左歪出畫面（12-26 使用者 iPad 截圖）
        k = tab ? Math.max(0.6, Math.min(2.2, w / 900, (h - st) / 560)) : Math.max(0.4, Math.min(1, w / fitW, h / fitH));
      // 底色鋪滿整個螢幕（不留黑邊），瀏海／動態島／底部橫條那幾邊用內距讓開
      de.style.setProperty('--m-zoom', String(k)); de.style.setProperty('--m-unzoom', String(1 / k));
      de.style.setProperty('--m-w', (innerWidth / k).toFixed(1) + 'px'); de.style.setProperty('--m-h', (H / k).toFixed(1) + 'px');
      de.style.setProperty('--m-pt', (st / k).toFixed(1) + 'px'); de.style.setProperty('--m-ih', ((H - st) / k).toFixed(1) + 'px'); de.classList.toggle('m-tab', tab);   // 上面讓開 iPad 的時間電量；m-ih＝讓開以後剩多高
      de.style.setProperty('--m-pl', ((8 + sl) / k).toFixed(1) + 'px'); de.style.setProperty('--m-pr', ((8 + sr) / k).toFixed(1) + 'px'); de.style.setProperty('--m-pb', ((8 + sb) / k).toFixed(1) + 'px');
      // 打開的視窗（開場、取暱稱、建房間…）：先量原本大小，太大就再縮到剛好放進螢幕
      for (const d of document.querySelectorAll('body dialog[open]')) {
        // 12-05 使用者：設定、成就、球衣、球隊…這類大面板手機改滿版（樣式在 css/lobby-mobile.css 的 .m-full）：跟大廳同一個縮放，不再照內容大小縮（不然切分頁寬度會變）
        if (d.matches(FULL)) { if (!d.classList.contains('m-full')) { d.classList.add('m-full'); d.scrollTop = 0; d.addEventListener('close', () => d.classList.remove('m-full'), { once: true }); } d.style.zoom = ''; d.style.maxHeight = ''; d.style.maxWidth = ''; continue; }   // 每次打開從最上面看起（公告的「知道了」有 autofocus 會跳到最底）
        d.style.zoom = String(1 / k); d.style.maxHeight = 'none'; d.style.maxWidth = 'none';
        const b = d.getBoundingClientRect();
        if (b.width >= innerWidth - 20 && b.height >= innerHeight - 20) {   // 滿版的視窗（開場畫面）：視窗本身不縮，縮裡面的內容
          const c = d.firstElementChild;   // 滿版就維持滿版（maxWidth／maxHeight 保持 none）
          if (c) { c.style.zoom = ''; const z = Math.min(1, (H - 12) / (d.scrollHeight || 1), (w - 8) / (d.scrollWidth || 1)); c.style.zoom = String(z); }
          continue;
        }
        const z = Math.min(1, (h - 8) / (Math.max(b.height, d.scrollHeight) || 1), (w - 8) / (Math.max(b.width, d.scrollWidth) || 1));
        d.style.zoom = String(z / k); d.style.maxHeight = ''; d.style.maxWidth = '';
      }
    };
    new MutationObserver((ms) => { if (ms.some((m) => m.target.tagName === 'DIALOG' && m.target.open && !mine.has(m.target))) requestAnimationFrame(fit); })
      .observe(de, { subtree: true, attributes: true, attributeFilter: ['open'] });
    fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 200));
  }
  const reflow = () => { unshift(); for (const t of [120, 400, 900]) setTimeout(() => { unshift(); dispatchEvent(new Event('resize')); }, t); };
  addEventListener('orientationchange', reflow); addEventListener('pageshow', reflow);
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', reflow);
  // 手指按久了 iPhone 會把畫面的字選起來（整片反藍＋「拷貝／查詢／翻譯」選單，2026-11-18 iPhone 實測）：上面的 CSS 關掉選取，萬一還是選到就清掉（輸入框除外）
  document.addEventListener('selectionchange', () => { const a = document.activeElement; if (a && (a.matches('input, textarea') || a.isContentEditable)) return; const sel = getSelection(); if (sel && sel.rangeCount && !sel.isCollapsed) sel.removeAllRanges(); });
  // 雙指縮放（iPhone 不理 user-scalable=no）
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  const phoneSvg = '<svg viewBox="0 0 96 96" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="12" y="8" width="34" height="48" rx="6"/><path d="M22 18h14"/><path d="M58 18c10 2 16 9 17 19"/><path d="M69 33l6 6 6-7"/><rect x="10" y="52" width="76" height="36" rx="7" fill="#fff"/><rect x="18" y="58" width="56" height="24" rx="2" fill="#0c0e12" stroke="none"/><circle cx="80" cy="70" r="2.6" fill="#0c0e12" stroke="none"/></svg>';
  const shareSvg = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#FFE7A8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
  const plusSvg = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#FFE7A8" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const dotsSvg = '<svg class="ic" viewBox="0 0 24 24" fill="#FFE7A8"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';

  // 用 <dialog>（showModal）放到瀏覽器最上層：網頁自己的開場、設定視窗也是 dialog，一般 z-index 蓋不過；
  //   之後網頁又打開別的 dialog 時，再把我們的拉回最上面。Esc 不能關掉
  const front = (d) => { try { if (d.open) d.close(); d.showModal(); } catch (e) { /* ignore */ } };
  const make = (cls) => { const d = document.createElement('dialog'); d.className = cls; d.addEventListener('cancel', (e) => e.preventDefault()); mine.add(d); de.appendChild(d); return d; };
  const watchDialogs = (again) => new MutationObserver((ms) => { if (ms.some((m) => !mine.has(m.target) && m.target.open)) again(); }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
  let gated = false;   // 教學頁蓋上來了（體驗完要登入）：轉向畫面不要再跳，加到主畫面時手機是直的
  const mount = () => {
    if (app || skip || tryOut || web) {   // 從主畫面打開、訪客體驗、安卓瀏覽器登入玩：只管橫直
      de.classList.add('m-app');
      const r = make('m-rotate'); r.setAttribute('role', 'alert');
      r.innerHTML = phoneSvg + '<div>為了更好的體驗，請將手機轉過來</div>'; const say = r.lastElementChild; let said = '';
      for (const t of ['touchstart', 'touchmove', 'pointerdown', 'click']) r.addEventListener(t, (e) => { if (!((tryOut || web) && android)) e.preventDefault(); e.stopPropagation(); }, { passive: false });   // 安卓訪客：擋掉的話瀏覽器不算「親手點的」，不准全螢幕
      const portrait = matchMedia('(orientation: portrait)');
      const sync = () => {
        if (isPad) { const t = innerWidth < Math.min(screen.width, screen.height) - 40 ? '請把遊戲視窗放到最大，iPad 橫著拿' : '請把 iPad 橫著拿'; if (said !== t) say.textContent = said = t; }   // 分割畫面、小視窗：iPad 橫著拿，視窗還是直的，光叫他轉沒有用
        if (portrait.matches && !gated) { if (!r.open || document.querySelector('dialog[open]:not(.m-rotate)')) front(r); } else if (r.open) r.close();
      };
      portrait.addEventListener('change', sync); addEventListener('resize', sync); sync(); watchDialogs(() => { if (portrait.matches && !gated) front(r); });
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* ignore */ }
      if (tryOut || web) {
        if (!web) window.__vbNeedApp = () => { if (!gated) { gated = true; window.__vbGated = true; if (r.open) r.close(); gate(); } return true; };   // js/intro.js：要登入時叫這個
        // 安卓瀏覽器橫的只剩 280 左右高：比賽頁點第一下就全螢幕（網址列收掉），順便鎖橫的，手機鎖了直向也轉得過來。iPhone 的 Safari 沒有這個功能，照剩下的高度排
        if (android && de.requestFullscreen && screen.orientation && screen.orientation.lock) {
          const full = () => {
            if (document.fullscreenElement || gated || !(portrait.matches || !fitW || web)) return;   // 開始畫面橫的不用：按「開始遊戲」馬上換頁，會閃一下
            de.requestFullscreen({ navigationUI: 'hide' }).then(() => { for (const t of ['pointerup', 'click']) removeEventListener(t, full, true); return screen.orientation.lock('landscape'); }).catch(() => {});   // 沒成功：下一次點再試；成功過就不再要（自己退出全螢幕的人不會一直被拉回去）
          };
          for (const t of ['pointerup', 'click']) addEventListener(t, full, true);
        }
      }
      return;
    }
    gate();
  };
  // 還在瀏覽器裡：整頁換成加入主畫面教學（底下的網頁不載入畫面、不能玩）
  const gate = () => {
    gated = true;
    const played = get('vb.trial.done') === '1' && !get('vb.account.owner'), canTry = !inApp && newbie;
    if (ios && played) { const m = document.querySelector('link[rel=manifest]'); if (m) m.setAttribute('href', get('vb.spiked') === '1' ? '/assets/played2.webmanifest' : '/assets/played.webmanifest'); }   // iPhone：主畫面那份存檔是空的，用網址帶過去，免得又體驗一次
    let steps;
    if (inApp) steps = [
      `點右上角的 <strong>⋯</strong>，選<strong>「用外部瀏覽器開啟」</strong>或<strong>「用瀏覽器開啟」</strong>（iPhone 選 Safari，Android 選 Chrome）`,
      newbie && guestPage ? '在瀏覽器打開後，按<strong>「開始遊戲」</strong>就能直接玩一場' : '在瀏覽器打開後，這一頁會教你把 Play One 加到主畫面'];
    else if (ios) steps = [
      `點 Safari 下方的<strong>分享按鈕 ${shareSvg}</strong>（新版 iOS 要先點網址列旁的 <strong>⋯</strong>，再點<strong>「分享」</strong>）`,
      `往下滑，點<strong>「加入主畫面」${plusSvg}</strong>`,
      '確認<strong>「以網頁 App 打開」</strong>是打開的（有這個選項的話），再點右上角<strong>「新增」</strong>',
      '回到手機主畫面，點 <strong>Play One</strong> 圖示開始玩'];
    else steps = [
      `點瀏覽器右上角的 <strong>${dotsSvg}</strong>`,
      '點<strong>「安裝應用程式」</strong>或<strong>「加到主畫面」</strong>，再按<strong>「安裝」</strong>',
      '回到手機主畫面，點 <strong>Play One</strong> 圖示開始玩'];
    const g = make('m-gate');
    g.innerHTML = `<div class="m-in"><div class="m-logo"><img src="/assets/img/brand/apple-touch-180.png" alt=""><b>PLAY <i>ONE</i></b></div>
<h1>${inApp && newbie && guestPage ? '用瀏覽器打開，直接玩一場' : played ? '加到主畫面，登入繼續打' : '先把 Play One 加到主畫面'}</h1>
<div class="m-two"><button type="button" class="m-btn" id="m-install" hidden>一鍵安裝 Play One</button>${android && !inApp ? `<button type="button" class="m-btn" id="m-web" style="background:none;border:1px solid #FFF4DF80;color:#FFF4DF">打不開？在瀏覽器登入玩</button>` : ''}</div>${inApp && android ? `<a class="m-btn" id="m-chrome" href="intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end" style="text-align:center;text-decoration:none">用 Chrome 開啟</a>` : ''}
<ol>${steps.map((s, i) => `<li><span class="n">${i + 1}</span><span>${s}</span></li>`).join('')}</ol>
${canTry ? `<button type="button" class="m-btn" id="m-try" style="margin-top:18px">${played ? '先不登入，繼續玩' : '先不登入，直接玩'}</button>` : ''}
<div class="m-ok" id="m-ok" hidden>安裝好了！回到手機主畫面，點 Play One 圖示開始玩。</div>
<p class="m-why">${ios && !/Safari/.test(ua.replace(/CriOS|FxiOS|EdgiOS/, 'X')) && !inApp ? '找不到「加入主畫面」：請改用 Safari 打開這個網址。' : '已經加過了？直接到主畫面點 Play One 圖示。'}</p></div>`;
    { const t = g.querySelector('#m-try'); if (t) t.addEventListener('click', () => { window.__leavingOk = true; try { for (const k of ['vb.afterLogin', 'vb.guest.back']) sessionStorage.removeItem(k); } catch (e) { /* 沒存就沒事 */ } history.replaceState(null, '', played ? '/index.html#lobby' : '/index.html'); location.reload(); }); }   // 打過的回訪客大廳；沒打過的從開始畫面進第一場
    { const t = g.querySelector('#m-web'); if (t) t.addEventListener('click', () => { window.__leavingOk = true; try { localStorage.setItem('vb.web', '1'); } catch (e) { /* 不能存：下一頁網址帶著 app=1 也放行 */ } if (tryOut) { try { sessionStorage.removeItem('vb.guest.skip'); } catch (e) { /* ignore */ } location.href = '/index.html?app=1&login=1#lobby'; } else { q.set('app', '1'); location.replace(location.pathname + '?' + q + location.hash); } }); }   // 訪客按了登入才看到這頁：直接回登入畫面；登入過、房間連結：原來那頁重開
    if (window.__vbGuestTest) window.__vbGuestTest.bar(g);
    front(g); watchDialogs(() => front(g));
    de.classList.add('m-gated');
    // Android Chrome：可以直接跳出安裝視窗
    let ask = window.__vbInstall || null; const btn = g.querySelector('#m-install');
    const showBtn = () => { btn.hidden = !ask; };
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; showBtn(); });
    btn.addEventListener('click', async () => { if (!ask) return; ask.prompt(); try { await ask.userChoice; } catch (e) { /* ignore */ } ask = null; showBtn(); });
    addEventListener('appinstalled', () => { g.querySelector('#m-ok').hidden = false; btn.hidden = true; });
    showBtn();
  };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__vbInstall = e; });
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  // 教學頁蓋著時，底下的網頁不要偷跑（不播開場音樂、不自動進大廳）：其他程式可以看 window.__vbGated
  window.__vbGated = !(app || skip || tryOut || web);

  // ---- 測試站、本機：「用訪客身分測試」（12-23 使用者「登入測試又不是訪客了」）
  // 這個分頁的 localStorage 換成一份空白的（存在 sessionStorage），網頁就把這台當成全新訪客：沒登入、沒體驗過、設定全是預設。
  // 真正的登入和存檔完全沒動，結束測試或關掉分頁就回來。正式站的網域不符合，整段不執行
  function guestTest() {
    if (!/^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;   // 跟 js/ball-look.js 的 TEST_SITE 同一條
    const KEY = 'vb.guest.test', ss = window.sessionStorage, real = window.localStorage;
    let box = null; try { box = JSON.parse(ss.getItem(KEY) || 'null'); } catch (e) { /* 壞掉就當沒開 */ }
    let on = !!box && typeof box === 'object';
    if (on) {
      const thru = (k) => /^vb\.(alive\.|eid$)/.test(k), save = () => ss.setItem(KEY, JSON.stringify(box));   // 閃退紀錄（js/err-report.js）比這裡早開始記，照舊記在真的那份
      const has = (k) => Object.prototype.hasOwnProperty.call(box, k);
      const fake = Object.create({
        getItem: (k) => (k = String(k), thru(k) ? real.getItem(k) : has(k) ? box[k] : null),
        setItem: (k, v) => { k = String(k); if (thru(k)) real.setItem(k, v); else { box[k] = String(v); save(); } },
        removeItem: (k) => { k = String(k); if (thru(k)) real.removeItem(k); else if (has(k)) { delete box[k]; save(); } },
        clear: () => { box = {}; save(); }, key: (i) => Object.keys(box)[i] || null, get length() { return Object.keys(box).length; },
      });
      try { Object.defineProperty(window, 'localStorage', { configurable: true, get: () => fake }); } catch (e) { /* 換不掉 */ }
      if (window.localStorage !== fake) { on = false; ss.removeItem(KEY); }   // 換不掉就不要假裝，免得動到真的存檔
      else if (window.VBSettings) { let o = {}; try { o = JSON.parse(box['vb.settings'] || '{}'); } catch (e) { /* 用預設 */ } window.VBSettings.update({ ...window.VBSettings.defaults(), ...o }); }   // 比賽頁的設定比這裡早讀，換回新玩家的
    }
    const begin = () => { ss.removeItem('vb.afterLogin'); ss.setItem(KEY, '{}'); window.__leavingOk = true; location.href = 'index.html'; };
    const end = (hash) => { ss.removeItem(KEY); if (hash) { history.replaceState(null, '', 'index.html' + hash); location.reload(); } else location.href = 'index.html'; };
    const bar = (host) => {
      if (host.querySelector('.gt-bar')) return;
      if (!document.getElementById('gt-css')) { const c = document.createElement('style'); c.id = 'gt-css'; c.textContent = '.gt-bar.gt-bar{position:fixed;z-index:9;left:max(10px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));display:flex;align-items:center;gap:6px;font:700 14px/1 system-ui,sans-serif;color:#FFF4DF}.gt-bar.gt-bar b{padding:0 4px;text-shadow:0 1px 3px #000}#intro .gt-bar button,.acct .gt-bar button,.gt-bar.gt-bar button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;height:40px;padding:0 12px;border-radius:6px;background:#101723E6;border:1px solid #FFF4DF80;color:#FFF4DF;font:700 14px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap}.m-gate .gt-bar.gt-bar{position:static;margin-bottom:16px}'; (document.head || document.documentElement).appendChild(c); }
      const d = document.createElement('div'); d.className = 'gt-bar';
      const add = (t, f, k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.gt = k; b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); d.appendChild(b); };
      if (on) { const t = document.createElement('b'); t.textContent = '訪客測試中'; d.appendChild(t); add('重新測', begin, 'begin'); add('結束測試', () => end(), 'end'); }
      else add('用訪客身分測試', begin, 'begin');
      host.prepend(d);
    };
    window.__vbGuestTest = { get on() { return on; }, begin, end, bar };
  }
})();
