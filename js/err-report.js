// 12-10 錯誤紀錄：玩家畫面出錯時，背景自動送到 /api/log（functions/api/log.js），管理平台「錯誤紀錄」分頁看得到
//   抓：程式錯誤、Promise 沒接住、檔案載不到；遊戲裡用 errReport.note(種類, 說明, 補充) 回報載入失敗、斷線、發球沒球等
//   省流量：同一種錯誤一頁只送一次（3 秒內的合成一包），之後重複的只數次數、離開頁面時一起送；一頁最多 20 種
//   不送帳號、Email；「幾個人遇到」用這台裝置自己產生的隨機代號（vb.eid）
//   本機（localhost）不送；網址加 ?errlog 才送（測試用）
(() => {
  if (window.errReport) return;
  // 12-16 使用者：版本號用 1.0.0 寫法，開始畫面＋設定頁看得到。要換版本只改這一行（小修正加最後一位、新功能加中間、大改版加第一位）
  const APP_VER = '1.2.2';
  window.PLAYONE_VER = APP_VER;
  let VER = '@@BUILD_VER@@';   // tools/build-cloudflare-pages.cjs 換成建置時間＋提交編號
  if (VER.startsWith('@@')) VER = 'dev';
  VER = APP_VER + '-' + VER;   // 錯誤紀錄看得出是哪一版
  const host = location.hostname;
  const env = /(^|\.)playone\.fyi$/.test(host) ? 'prod' : /\.pages\.dev$/.test(host) ? 'test' : 'dev';
  // 12-13：搜尋引擎的爬蟲（Googlebot 會真的執行程式，新舊檔混著用就報錯）不是玩家，不回報
  const bot = /bot\b|bot\/|crawl|spider|Google-InspectionTool|GoogleOther|Lighthouse|HeadlessChrome/i.test(navigator.userAgent);
  const on = !bot && (env !== 'dev' || /[?&]errlog\b/.test(location.search));
  const coarse = matchMedia('(pointer: coarse)').matches;
  const dev = !coarse ? 'pc' : Math.min(screen.width, screen.height) >= 700 ? 'pad' : 'phone';
  let who = '';
  try { who = localStorage.getItem('vb.eid') || ''; if (!/^[\w-]{6,40}$/.test(who)) { who = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4); localStorage.setItem('vb.eid', who); } } catch (e) { who = ''; }
  const ua = (() => {
    const u = navigator.userAgent, os = (u.match(/iPhone OS (\d+)/) && 'iOS ' + RegExp.$1) || (u.match(/Android (\d+)/) && 'Android ' + RegExp.$1) || (/Windows/.test(u) && 'Windows') || (/Mac OS X/.test(u) && (navigator.maxTouchPoints > 1 ? 'iPadOS' : 'Mac')) || 'other';
    const br = (u.match(/\bLine\//) && 'LINE') || (u.match(/Barcelona/) && 'Threads') || (u.match(/Instagram/) && 'IG') || (u.match(/FBAN|FBAV/) && 'FB') || (u.match(/Edg\w*\/(\d+)/) && 'Edge ' + RegExp.$1) || (u.match(/CriOS\/(\d+)/) && 'Chrome ' + RegExp.$1) || (u.match(/Chrome\/(\d+)/) && 'Chrome ' + RegExp.$1) || (u.match(/Firefox\/(\d+)/) && 'Firefox ' + RegExp.$1) || (u.match(/Version\/(\d+).*Safari/) && 'Safari ' + RegExp.$1) || 'other';
    return os + ' / ' + br;
  })();
  const IOS_OLD = (() => { const m = /(?:iPhone|iPad|iPod).* OS (1[0-6])_(\d+)/.exec(navigator.userAgent); return m ? m[1] + '.' + m[2] : ''; })();
  const IM_OK = (() => { try { const S = window.HTMLScriptElement; return !S || typeof S.supports !== 'function' || S.supports('importmap'); } catch (e) { return true; } })();
  const q = new URLSearchParams(location.search);
  const page = /gym\.html$/.test(location.pathname) ? 'gym' + (q.get('ranked') === '1' ? '-ranked' : q.has('room') ? '-room' : q.get('practice') === '1' ? '-practice' : q.has('tutorial') ? '-tutorial' : '') : (location.pathname.replace(/^\/|\.html$/g, '') || 'index');
  const t0 = Date.now(), seen = new Map(), MAX = 20;
  let queue = [], timer = 0;
  const api = window.errReport = { ctx: null, note: (kind, msg, extra, later) => add(kind, msg, '', extra, later),   // later＝不急：跟下一包或離開頁面時一起送（12-28 省後台次數）
    flush: () => flush(false) };

  // 12-15 使用者「把這些問題都解決不要再發生」：大廳的 lobby-ranked.js／account-line.js 每天幾十人載不到（網路一時斷、剛部署新舊檔混到），
  //   載不到大廳就整個不能用 → 網頁打開 1 分鐘內有程式檔沒載到：先自動重新整理一次（同一頁 3 分鐘內最多一次），不回報；重新整理後還是載不到才回報（retried:1）
  const RETRY_KEY = 'vb.loadRetry';
  function retried() { try { return Date.now() - (JSON.parse(sessionStorage.getItem(RETRY_KEY) || '{}')[location.pathname] || 0) < 180000 ? 1 : 0; } catch (e) { return 0; } }
  const MIXED = /Importing a module script failed|dynamically imported module|error loading dynamically|provide an export named|Importing binding name/i;   // 程式檔沒載到；或 12-28 換版那一刻新舊程式混到（新的檔要一個舊檔沒有的名字）：Chrome、Firefox、Safari 的說法
  function retryOnce(wait) {
    if (Date.now() - t0 > 60000 || retried() || !navigator.onLine) return false;
    try { const o = JSON.parse(sessionStorage.getItem(RETRY_KEY) || '{}'); o[location.pathname] = Date.now(); sessionStorage.setItem(RETRY_KEY, JSON.stringify(o)); } catch (e) { return false; }   // 記不住就不重整（免得一直重整）
    setTimeout(() => location.reload(), wait || 200); return true;
  }
  function ctxNow(extra) {
    const c = { t: Math.round((Date.now() - t0) / 1000), ua, vis: document.visibilityState, online: navigator.onLine ? 1 : 0, w: innerWidth, h: innerHeight };
    if (navigator.deviceMemory) c.mem = navigator.deviceMemory;
    if (IOS_OLD) c.osv = IOS_OLD;   // 12-17：iOS 16 進不了球館要分得出是 16.4 以前（不支援 importmap）還是之後
    if (!IM_OK) c.im = 0;
    try { const g = api.ctx && api.ctx(); if (g && typeof g === 'object') Object.assign(c, g); } catch (e) { /* 補充資料本身壞掉就算了 */ }
    if (extra && typeof extra === 'object') Object.assign(c, extra);
    return c;
  }
  function add(kind, msg, stack, extra, later) {
    msg = String(msg == null ? '' : msg).trim().replace(/^Uncaught /, ''); stack = String(stack || '');   // Chrome 多加的 Uncaught 拿掉，跟 Safari 的同一個錯誤才會合併
    if (!msg) return;
    const key = kind + '|' + msg.slice(0, 200) + '|' + (stack.split('\n').find((l) => /\d+:\d+/.test(l)) || '');
    const old = seen.get(key);
    if (old) { old.more++; return; }
    if (seen.size >= MAX) return;
    const item = { kind, msg: msg.slice(0, 500), stack: stack.slice(0, 1500), page, n: 1, ctx: ctxNow(extra) };
    seen.set(key, { item, more: 0 });
    queue.push(item);
    if (!timer && !later) timer = setTimeout(() => flush(false), 3000);
  }
  function flush(leaving) {
    clearTimeout(timer); timer = 0;
    if (leaving) for (const s of seen.values()) if (s.more && s.item.msg !== '比賽順暢度') {   /* 12-28 比賽順暢度的重複次數沒人用，不送 */ queue.push({ kind: s.item.kind, msg: s.item.msg, stack: s.item.stack, page, n: s.more, ctx: { again: 1, t: Math.round((Date.now() - t0) / 1000) } }); s.more = 0; }
    if (!on) { queue = []; return; }
    while (queue.length) {
      const body = JSON.stringify({ ver: VER, dev, env, who, items: queue.splice(0, 8) });
      try {
        if (leaving && navigator.sendBeacon) navigator.sendBeacon('/api/log', new Blob([body], { type: 'text/plain' }));
        else fetch('/api/log', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
      } catch (e) { /* 送不出去就算了，不能影響遊戲 */ }
    }
  }
  addEventListener('error', (e) => {
    const el = e.target;
    if (el && el !== window && el.tagName) {   // 圖片、程式、樣式載不到（這種事件不會往上傳，要在捕獲階段抓）
      if (el.id === 'app-script') {   /* 12-27 遊戲本體寫在網頁裡，它要的檔載不到時沒有網址可認：以前就一直停在載入畫面。先自動重新整理一次，還是不行就說失敗 */
        const at = Date.now(); if (document.visibilityState !== 'hidden') setTimeout(() => { if (leftAt < at - 300 && document.visibilityState !== 'hidden' && !retryOnce()) window.entryFail?.('', { err: '遊戲程式載不到', retried: retried() }); }, 1500); return;
      }
      const url = el.currentSrc || el.src || el.href || '';
      if (url.startsWith(location.origin + '/')) {   /* 只管自己網站的檔案：FB／IG／Threads 內建瀏覽器偷塞的追蹤程式、廣告阻擋器擋掉的統計程式不算（12-10 一上線就 18 人） */ let u = url.replace(location.origin, '').replace(/[?#].*$/, ''); try { u = decodeURI(u); } catch (er) { /* 保留原樣 */ } const at = Date.now(), tag = el.tagName.toLowerCase(); if (document.visibilityState !== 'hidden') setTimeout(() => { if (leftAt < at - 300 && document.visibilityState !== 'hidden' && !(tag === 'script' && retryOnce())) add('res', '載不到 ' + u, '', { tag, retried: retried() }); }, 1500); }   /* 12-10：切走、離開頁面時載到一半被瀏覽器中斷的不算（等 1.5 秒，這段時間有離開就丟掉） */
      return;
    }
    if (!e.message || /^Script error\.?$/i.test(e.message)) return;   // 別的網站的程式，看不到內容
    if (e.filename && !e.filename.startsWith(location.origin)) return;   // 瀏覽器外掛之類的
    if (MIXED.test(e.message) && retryOnce(1500)) { e.stopImmediatePropagation(); add('load', '新舊程式混到，自動重新載入一次', e.message); flush(false); return; }   /* 12-29 馬上送：等到重新載入那一瞬間才送，偶爾會送丟 */   // 等 1.5 秒讓網站換完；球館那邊先不說失敗，重新載入後還是不行才說
    if (/ResizeObserver loop/.test(e.message)) return;   // 瀏覽器自己的警告，不影響畫面
    if (/__firefox__|_AutofillCallbackHandler|webkit\.messageHandlers|sendDataToNative/.test(e.message + ' ' + ((e.error && e.error.stack) || ''))) return;   // Threads／IG 內建瀏覽器塞進頁面的程式出錯，不是遊戲的
    add('js', e.message, (e.error && e.error.stack) || (e.filename ? 'at ' + e.filename.replace(location.origin, '') + ':' + e.lineno + ':' + e.colno : ''));
  }, true);
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    if (r && r.name === 'AbortError') return;   // 自己取消的請求
    if (MIXED.test((r && r.message) || '') && retryOnce(1500)) return;   // 程式檔沒載到：一樣先重新整理一次
    add('promise', (r && (r.message || r.name)) || String(r), r && r.stack);
  });
  // 12-23 使用者「手機版很容易當掉」「開始修」：網頁整個被手機關掉（閃退）時什麼都送不出來 → 手機、平板每 5 秒在自己手機裡記一次「還開著」，
  //   正常離開就清掉；下次打開還在＝上次不是正常離開的，送一筆「疑似閃退」（在哪個畫面、開多久、比賽到哪）。
  //   切到背景時被關掉是手機的正常行為，不算。只存在這台手機，不含帳號
  // 12-26 有的瀏覽器離開時不送「離開」訊號（一支安卓每次大廳、球館換頁都被記成閃退；iPhone 網頁還沒載完就換頁也會）→
  //   真的閃退時瀏覽器重開的是同一頁：同一個分頁、換成另一頁＝自己走的，不算；遊戲自己重新整理的也不算
  //   多記幾樣找 iPhone 閃退的共同點：nl 網頁還沒載完、sa 從主畫面圖示開的、pg 這個分頁開過幾頁、lb 在大廳待幾秒、lv 大廳影片放過
  if (coarse) alive();
  function alive() {
    const PRE = 'vb.alive.', EVERY = 5000, STALE = 25000;
    let tab = '', gone = false;
    try {
      tab = sessionStorage.getItem('vb.tab') || ''; const same = tab;
      if (!tab) { tab = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('vb.tab', tab); }
      let hit = null, n = 0;
      const base = (p) => String(p).replace(/^gym-.*/, 'gym'), self = (at) => [+sessionStorage.getItem('vb.glReloadAt') || 0, (JSON.parse(sessionStorage.getItem(RETRY_KEY) || '{}')[location.pathname] || 0)].some((x) => x && x >= at - 1000 && x - at < 15000);
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith(PRE)) continue;
        let m = null; try { m = JSON.parse(localStorage.getItem(k)); } catch (e) { /* 壞掉的記號：清掉 */ }
        const old = m ? Date.now() - m.at : Infinity, mine = !!same && k === PRE + same;
        if (!mine && m && old < STALE) continue;   // 別的分頁還開著
        if (!mine && m && m.hid && old < 86400000) continue;   // 別的分頁在背景：留著，過一天才清
        localStorage.removeItem(k);
        if (mine && m && (base(m.page) !== base(page) || self(m.at))) continue;   // 換頁、自己重新整理
        if (m && !m.hid && old < 7 * 86400000) { n++; if (!hit || m.at > hit.at) hit = m; }
      }
      if (hit) add('game', '上次畫面突然關掉（疑似閃退）', '', { cnt: n, was: { page: hit.page, ver: hit.ver, sec: Math.round((hit.at - hit.t0) / 1000), ago: Math.round((Date.now() - hit.at) / 1000), ld: hit.ld, ...hit.x, ...hit.c } });
      if (hit && /^gym/.test(hit.page) && Date.now() - hit.at < 30000) sessionStorage.setItem('vb.crashAt', String(Date.now()));   // 12-28 球館剛閃退、馬上重開：清晰度先低一點（02-render-setup.js）
    } catch (e) { return; }   // 不能存（無痕模式）：整個不記
    const TRAIL = 'vb.trail', tr = (() => { try { return JSON.parse(sessionStorage.getItem(TRAIL)) || {}; } catch (e) { return {}; } })(), lobby = !/^gym/.test(page);
    const sa = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ? 1 : undefined; tr.pg = (tr.pg || 0) + 1;
    const trail = (sec) => { if (lobby) { tr.lb = (tr.lb || 0) + sec; if (!tr.lv && [...(document.querySelectorAll?.('video') || [])].some((v) => v.currentTime > 0)) tr.lv = 1; } try { sessionStorage.setItem(TRAIL, JSON.stringify(tr)); } catch (e) { /* ignore */ } };
    trail(0);
    const save = () => {
      if (gone) return;
      try {
        const cover = document.getElementById('game-loading'), g = api.ctx ? { ...api.ctx(), ...(api.more ? api.more() : null) } : null;   // more＝只存在這個記號裡的（14-loop.js），其他紀錄不帶
        localStorage.setItem(PRE + tab, JSON.stringify({ at: Date.now(), t0, page, ver: VER, hid: document.visibilityState === 'hidden' ? 1 : 0, ld: cover && !cover.hidden ? Math.round(window.__mlState?.value || 0) : undefined, x: { ...tr, sa, nl: document.readyState && document.readyState !== 'complete' ? 1 : undefined }, c: g || undefined }));
      } catch (e) { /* 這次沒記到就算了 */ }
    };
    save(); setInterval(() => { if (document.visibilityState !== 'hidden') { trail(EVERY / 1000); save(); } }, EVERY);
    addEventListener('load', () => save());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') gone = false; save(); });
    addEventListener('pagehide', (e) => { gone = true; if (e.persisted) { tr.kp = (tr.kp || 0) + 1; trail(0); }   /* 12-28 kp＝瀏覽器把幾頁整頁留在記憶體（sw.js noKeep 之後 iPhone 應該沒有） */ try { localStorage.removeItem(PRE + tab); } catch (e) { /* ignore */ } });
    addEventListener('pageshow', (e) => { if (e.persisted) { gone = false; save(); } });
  }
  let leftAt = 0;   // 最後一次離開頁面／切走的時間
  addEventListener('beforeunload', () => { leftAt = Date.now(); });
  addEventListener('pagehide', () => { leftAt = Date.now(); flush(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { leftAt = Date.now(); flush(true); } });   // 手機切走常常不會觸發 pagehide
})();
