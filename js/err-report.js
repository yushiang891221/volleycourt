




(() => {
  if (window.errReport) return;

  const APP_VER = '2.27.0';
  window.PLAYONE_VER = APP_VER;
  let VER = '1229-0832-v2.27.0-8f7460c0';
  if (VER.startsWith('@@')) VER = 'dev';
  VER = APP_VER + '-' + VER;
  const host = location.hostname;
  const env = /(^|\.)playone\.fyi$/.test(host) ? 'prod' : /\.pages\.dev$/.test(host) ? 'test' : 'dev';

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
  const api = window.errReport = { ctx: null, note: (kind, msg, extra, later) => add(kind, msg, '', extra, later),
    flush: () => flush(false) };



  const RETRY_KEY = 'vb.loadRetry';
  function retried() { try { return Date.now() - (JSON.parse(sessionStorage.getItem(RETRY_KEY) || '{}')[location.pathname] || 0) < 180000 ? 1 : 0; } catch (e) { return 0; } }
  const MIXED = /Importing a module script failed|dynamically imported module|error loading dynamically|provide an export named|Importing binding name/i;
  function retryOnce(wait) {
    if (Date.now() - t0 > 60000 || retried() || !navigator.onLine) return false;
    try { const o = JSON.parse(sessionStorage.getItem(RETRY_KEY) || '{}'); o[location.pathname] = Date.now(); sessionStorage.setItem(RETRY_KEY, JSON.stringify(o)); } catch (e) { return false; }
    setTimeout(() => location.reload(), wait || 200); return true;
  }
  function ctxNow(extra) {
    const c = { t: Math.round((Date.now() - t0) / 1000), ua, vis: document.visibilityState, online: navigator.onLine ? 1 : 0, w: innerWidth, h: innerHeight };
    if (navigator.deviceMemory) c.mem = navigator.deviceMemory;
    if (IOS_OLD) c.osv = IOS_OLD;
    if (!IM_OK) c.im = 0;
    try { const g = api.ctx && api.ctx(); if (g && typeof g === 'object') Object.assign(c, g); } catch (e) {   }
    if (extra && typeof extra === 'object') Object.assign(c, extra);
    return c;
  }
  function add(kind, msg, stack, extra, later) {
    msg = String(msg == null ? '' : msg).trim().replace(/^Uncaught /, ''); stack = String(stack || '');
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
    if (leaving) for (const s of seen.values()) if (s.more && s.item.msg !== '比賽順暢度') {     queue.push({ kind: s.item.kind, msg: s.item.msg, stack: s.item.stack, page, n: s.more, ctx: { again: 1, t: Math.round((Date.now() - t0) / 1000) } }); s.more = 0; }
    if (!on) { queue = []; return; }
    while (queue.length) {
      const body = JSON.stringify({ ver: VER, dev, env, who, items: queue.splice(0, 8) });
      try {
        if (leaving && navigator.sendBeacon) navigator.sendBeacon('/api/log', new Blob([body], { type: 'text/plain' }));
        else fetch('/api/log', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
      } catch (e) {   }
    }
  }
  addEventListener('error', (e) => {
    const el = e.target;
    if (el && el !== window && el.tagName) {
      if (el.id === 'app-script') {
        const at = Date.now(); if (document.visibilityState !== 'hidden') setTimeout(() => { if (leftAt < at - 300 && document.visibilityState !== 'hidden' && !retryOnce()) window.entryFail?.('', { err: '遊戲程式載不到', retried: retried() }); }, 1500); return;
      }
      const url = el.currentSrc || el.src || el.href || '';
      if (url.startsWith(location.origin + '/')) {     let u = url.replace(location.origin, '').replace(/[?#].*$/, ''); try { u = decodeURI(u); } catch (er) {   } const at = Date.now(), tag = el.tagName.toLowerCase(); if (document.visibilityState !== 'hidden') setTimeout(() => { if (leftAt < at - 300 && document.visibilityState !== 'hidden' && !(tag === 'script' && retryOnce())) add('res', '載不到 ' + u, '', { tag, retried: retried() }); }, 1500); }
      return;
    }
    if (!e.message || /^Script error\.?$/i.test(e.message)) return;
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    if (MIXED.test(e.message) && retryOnce(1500)) { e.stopImmediatePropagation(); add('load', '新舊程式混到，自動重新載入一次', e.message); flush(false); return; }    
    if (/ResizeObserver loop/.test(e.message)) return;
    if (/__firefox__|_AutofillCallbackHandler|webkit\.messageHandlers|sendDataToNative/.test(e.message + ' ' + ((e.error && e.error.stack) || ''))) return;
    add('js', e.message, (e.error && e.error.stack) || (e.filename ? 'at ' + e.filename.replace(location.origin, '') + ':' + e.lineno + ':' + e.colno : ''));
  }, true);
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    if (r && r.name === 'AbortError') return;
    if (MIXED.test((r && r.message) || '') && retryOnce(1500)) return;
    add('promise', (r && (r.message || r.name)) || String(r), r && r.stack);
  });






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
        let m = null; try { m = JSON.parse(localStorage.getItem(k)); } catch (e) {   }
        const old = m ? Date.now() - m.at : Infinity, mine = !!same && k === PRE + same;
        if (!mine && m && old < STALE) continue;
        if (!mine && m && m.hid && old < 86400000) continue;
        localStorage.removeItem(k);
        if (mine && m && (base(m.page) !== base(page) || self(m.at))) continue;
        if (m && !m.hid && old < 7 * 86400000) { n++; if (!hit || m.at > hit.at) hit = m; }
      }
      if (hit) add('game', '上次畫面突然關掉（疑似閃退）', '', { cnt: n, was: { page: hit.page, ver: hit.ver, sec: Math.round((hit.at - hit.t0) / 1000), ago: Math.round((Date.now() - hit.at) / 1000), ld: hit.ld, ...hit.x, ...hit.c } });
      if (hit && /^gym/.test(hit.page) && Date.now() - hit.at < 30000) sessionStorage.setItem('vb.crashAt', String(Date.now()));
    } catch (e) { return; }
    const TRAIL = 'vb.trail', tr = (() => { try { return JSON.parse(sessionStorage.getItem(TRAIL)) || {}; } catch (e) { return {}; } })(), lobby = !/^gym/.test(page);
    const sa = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ? 1 : undefined; tr.pg = (tr.pg || 0) + 1;
    const trail = (sec) => { if (lobby) { tr.lb = (tr.lb || 0) + sec; if (!tr.lv && [...(document.querySelectorAll?.('video') || [])].some((v) => v.currentTime > 0)) tr.lv = 1; } try { sessionStorage.setItem(TRAIL, JSON.stringify(tr)); } catch (e) {   } };
    trail(0);
    const save = () => {
      if (gone) return;
      try {
        const cover = document.getElementById('game-loading'), g = api.ctx ? api.ctx() : null;
        localStorage.setItem(PRE + tab, JSON.stringify({ at: Date.now(), t0, page, ver: VER, hid: document.visibilityState === 'hidden' ? 1 : 0, ld: cover && !cover.hidden ? Math.round(window.__mlState?.value || 0) : undefined, x: { ...tr, sa, nl: document.readyState && document.readyState !== 'complete' ? 1 : undefined }, c: g || undefined }));
      } catch (e) {   }
    };
    save(); setInterval(() => { if (document.visibilityState !== 'hidden') { trail(EVERY / 1000); save(); } }, EVERY);
    addEventListener('load', () => save());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') gone = false; save(); });
    addEventListener('pagehide', (e) => { gone = true; if (e.persisted) { tr.kp = (tr.kp || 0) + 1; trail(0); }     try { localStorage.removeItem(PRE + tab); } catch (e) {   } });
    addEventListener('pageshow', (e) => { if (e.persisted) { gone = false; save(); } });
  }
  let leftAt = 0;
  addEventListener('beforeunload', () => { leftAt = Date.now(); });
  addEventListener('pagehide', () => { leftAt = Date.now(); flush(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { leftAt = Date.now(); flush(true); } });
})();
