'use strict';
// 12-23 使用者「訪客用手機點連結就能直接玩一場 但是我先在必須登入測試帳號才能測試 但是登入測試又不是訪客了」
//   1. 手機瀏覽器（iPhone Safari、安卓 Chrome，有網址列、高度比較矮）：沒登入沒體驗過直接按「開始遊戲」就進體驗場；直拿照樣提示轉橫；要登入時才請他加到主畫面
//   2. 登入過、體驗過、組隊／房間連結、改網址、LINE／IG 裡面：照舊蓋教學頁
//   3. 測試站「用訪客身分測試」：已登入、已體驗過也照全新訪客走一次，真正的登入和存檔一個字都沒動，可以重複測
//   4. 正式站網域（真的用 playone.fyi 這個網址開）：沒有測試入口，帶同樣的參數、記號都不放行
// 用法：node tests/verify-guest-phone.cjs   （SHOT=資料夾 拍照；GPU=1 用顯示卡；ONLY=1,3 只跑第 1、3 段，不寫＝全部；第 5 段會進比賽頁，最久）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '';
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const steps = [];   // 試玩紀錄（js/trial-steps.js）送到這台假伺服器的步驟；playone.fyi 在這個瀏覽器裡指回本機、別的網址都連不出去，不會混進正式站的數字
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  if (u === '/api/trial') { let b = ''; q.on('data', (c) => b += c); q.on('end', () => { try { const j = JSON.parse(b); assert.deepEqual(Object.keys(j), ['s', 'd']); for (const s of [].concat(j.s)) steps.push(s + ':' + j.d);   /* 12-28 一包可以有好幾步 */ } catch (e) { steps.push('壞掉 ' + b); } r.writeHead(204); r.end(); }); return; }   // 試玩紀錄：假裝收下、記著等一下核對
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, prod = base.replace('127.0.0.1', 'playone.fyi'), profs = [];
  let br = null, ws = null;
  try {
    let tg = null;
    for (let n = 1; n <= 3 && !tg; n++) {
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-phone-')); profs.push(prof);
      const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, `--window-size=844,390`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--accept-lang=en-US',
        '--host-resolver-rules=MAP playone.fyi 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${prod.slice(0, -1)}`, ...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])];
      if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
      br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true });
      if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
      for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
      if (!tg) kill(br);
    }
    assert(tg, '無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0, outside = [], errs = []; const pend = new Map(), navs = [], T0 = Date.now(), at = () => ((Date.now() - T0) / 1000).toFixed(1) + ' 秒 ';   // navs：網頁換頁、當掉的時間，讀不到畫面時寫出來
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
      else if (d.method === 'Network.requestWillBeSent') { const q = d.params.request; if (/^https?:/.test(q.url) && (!(q.url.startsWith(base) || q.url.startsWith(prod)) || /\/api\//.test(q.url))) outside.push(q.method + ' ' + q.url); }
      else if (d.method === 'Network.webSocketCreated') outside.push('WS ' + d.params.url);
      else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0].slice(0, 200));
      else if (d.method === 'Page.frameNavigated' && !d.params.frame.parentId) navs.push(at() + '換到 ' + d.params.frame.url.replace(/^https?:\/\/[^/]+/, ''));
      else if (d.method === 'Page.frameRequestedNavigation') navs.push(at() + '要換頁（' + d.params.reason + '） ' + d.params.url.replace(/^https?:\/\/[^/]+/, ''));
      else if (d.method === 'Inspector.targetCrashed') navs.push(at() + '網頁當掉');
      else if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    };
    const send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => { pend.delete(i); j(new Error('瀏覽器 20 秒沒回應：' + method + ' ' + String(params.expression || params.url || '').slice(0, 120))); }, 20000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.error) throw new Error(`${at()}讀不到畫面（${r.error.message}）：${expression.slice(0, 80)}；${navs.slice(-4).join('｜')}${errs.length ? '；網頁錯誤：' + errs.slice(-3).join('｜') : ''}`);   /* 12-24 以前這裡安靜回 undefined，看不出是換頁還是當掉 */ if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, expression, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { let v; try { v = await ev(expression); } catch (_) { /* 正在換頁 */ } if (v) return v; await sl(200); } throw new Error(`等不到：${what}（現在在 ${await ev('location.href').catch(() => '?')}）${errs.length ? '；網頁錯誤：' + errs.slice(-3).join('｜') : ''}`); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Inspector.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });   // 介面語言照瀏覽器選（js/i18n.js）：GitHub 的機器是英文的，固定台灣才會是中文

    const UA = { iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
      android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      ig: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0',
      line: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.0.0' };
    const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true, screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
    const phone = async (ua, w, h) => { await send('Emulation.setUserAgentOverride', { userAgent: UA[ua], platform: ua === 'android' ? 'Linux armv81' : 'iPhone' }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await size(w, h); };
    const desktop = async () => { await send('Emulation.setUserAgentOverride', { userAgent: '' }); await send('Emulation.setTouchEmulationEnabled', { enabled: false }); await send('Emulation.clearDeviceMetricsOverride'); };
    const fresh = async (store = {}, at = base, tab = {}) => { for (let n = 1; ; n++) { try { await send('Page.navigate', { url: at + 'privacy.html' }); await until('空白頁', `location.href.startsWith('${at}') && location.pathname === '/privacy.html' && document.readyState === 'complete'`, 8000); break; } catch (e) { if (n >= 5) throw e; } }   /* 上一頁可能正好自己在換頁（守門帶回首頁）、或 3D 場太忙 20 秒沒回（GitHub 沒顯示卡），撞到就再換一次 */ await ev(`localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v); for (const [k, v] of Object.entries(${JSON.stringify(tab)})) sessionStorage.setItem(k, v)`); };
    const go = async (u, at = base) => { await send('Page.navigate', { url: at + u }); await sl(300); };
    const LOGIN = `location.pathname.endsWith('/index.html') && !!document.querySelector('.acct-google')`;
    const LOBBY = `location.pathname.endsWith('/index.html') && window.VBIntro?.entered === true && !document.querySelector('.acct') && window.VBGuest?.on === true`;   // 訪客的大廳（12-24 不登入也能玩）
    const INTRO = `location.pathname.endsWith('/index.html') && document.readyState === 'complete' && window.VBIntro && document.getElementById('intro').open`;
    const GATE = `!!document.querySelector('dialog.m-gate[open]')`, ROT = `!!document.querySelector('dialog.m-rotate[open]')`, h1 = () => ev(`document.querySelector('.m-gate h1').textContent`);
    const TRIALPAGE = `location.pathname.endsWith('/gym.html') && location.search === '?site=bs-shenjing&trial=1'`;
    const press = async (sel) => { await until('按鍵 ' + sel, `!!document.querySelector('${sel}')`); return ev(`document.querySelector('${sel}').click()`); };   // 12-29 GitHub 慢的時候，畫面先出來、按鍵晚一點點才有
    const top = (sel) => ev(`(() => { const e = document.querySelector('${sel}'), r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && !!h && (h === e || e.contains(h)); })()`);
    const ok = (t) => console.log('過：' + at() + t);
    const run = (n) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(n));
    const token = `sb-${fs.readFileSync(path.join(root, 'js/auth-config.js'), 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase/)[1]}-auth-token`;
    const mine = { [token]: JSON.stringify({ access_token: 'x', refresh_token: 'r', expires_at: 1 }), 'vb.account.owner': 'u1', 'vb.trial.done': '1', 'vb.mp.name': '測試員', 'vb.settings.look': 'zz' };

    if (run(1)) {
    // ---- 1. 手機瀏覽器：開始畫面
    for (const [ua, w, h, name] of [['iphone', 844, 330, 'iPhone橫'], ['iphone', 667, 320, 'iPhoneSE橫'], ['android', 800, 280, '安卓橫']]) {
      await phone(ua, w, h); await fresh(); await go('index.html?ref=0123456789ab'); await until(name + '開始畫面', INTRO); await until(name + '登入入口', `document.getElementById('ts-login')`); await sl(SHOT ? 1200 : 300); await shot('1-' + name);
      assert.equal(await ev(`${GATE} || ${ROT} || window.__vbGated`), false, name + '：不該蓋教學頁');
      for (const s of ['#start', '#ts-login', '.gt-bar button']) assert(await top(s), `${name}：${s} 要按得到`);
    }
    await size(390, 660); await until('直拿提示轉橫', ROT); await sl(300); await shot('1-直'); assert.equal(await ev(GATE), false); await size(800, 280); await until('轉橫就收掉', `!${ROT}`);
    ok('手機瀏覽器沒登入沒體驗過：直接到開始畫面，直拿提示轉橫');
    // 安卓：直拿時點一下就全螢幕＋鎖橫的。無畫面瀏覽器一律不准全螢幕（12-23 用空白頁試過），所以換成假的全螢幕，看有沒有在「親手點」的那一下提出、成功後就不再要
    await size(390, 660); await until('直拿', ROT);
    await ev(`window.__fs = []; Element.prototype.requestFullscreen = function (o) { __fs.push([this.tagName, o && o.navigationUI, navigator.userActivation.isActive]); return Promise.resolve(); }; ScreenOrientation.prototype.lock = (o) => { __fs.push(o); return Promise.resolve(); }`);
    for (let n = 0; n < 2; n++) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 330 }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sl(300); }
    assert.deepEqual(await ev('__fs'), [['HTML', 'hide', true], 'landscape'], '安卓點一下要全螢幕＋鎖橫的，而且只要一次'); await size(800, 280); await until('轉橫', `!${ROT}`);
    await press('#ts-login'); await until('要登入先加到主畫面', GATE); assert.equal(await h1(), '先把 Play One 加到主畫面'); assert.equal(await ev(`window.__vbGated && !document.querySelector('.acct-google')`), true);
    await size(390, 660); await sl(500); assert.equal(await ev(`${GATE} && !${ROT}`), true, '教學頁蓋著時直拿，不能又跳轉向畫面'); await shot('1-要登入');
    ok('按「使用 Google 登入」：請他加到主畫面，直拿也看得到');
    }

    if (run(2)) {
    // ---- 2. 照舊要擋的
    await phone('iphone', 844, 330);
    for (const [what, store, u] of [['登入過', { 'vb.account.owner': 'u1' }, 'index.html'], ['還登入著', { [token]: '{}' }, 'index.html'], ['組隊連結', {}, 'index.html?party=PQRS'], ['被別台登入踢掉', {}, 'index.html?kicked=1'],
      ['房間連結', {}, 'gym.html?site=bs-shenjing&room=AB12&mode=2v2'], ['體驗場夾帶房間', {}, 'gym.html?site=bs-shenjing&trial=1&room=AB12']]) {
      await fresh(store); await go(u); await until(what + ' 要蓋教學頁', `${GATE} && window.__vbGated === true`);   // 兩個要同一刻一起成立：比賽頁沒登入會自己換到大廳（00-imports-setup.js），分兩次讀會讀到換頁中間
    }
    await fresh({ 'vb.trial.done': '1' }); await go('index.html#lobby'); await until('打過一場：手機瀏覽器也能進訪客大廳', LOBBY); assert.equal(await ev(`${GATE} || ${ROT}`), false); await sl(SHOT ? 4000 : 300); await shot('2-訪客大廳');
    await ev(`VBGuest.ask('ranked')`); await until('要登入才請他加到主畫面', GATE); assert.equal(await h1(), '加到主畫面，登入繼續打'); await sl(300); await shot('2-要登入');
    const mf = await ev(`fetch(document.querySelector('link[rel=manifest]').href).then((r) => r.json())`), mf0 = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
    assert.deepEqual({ ...mf, start_url: 0 }, { ...mf0, start_url: 0 }, '兩份安裝資料只能差在開啟網址'); assert.equal(mf.start_url, mf0.start_url + '&played=1');
    await press('#m-try'); await until('不登入就回訪客大廳', LOBBY); assert.equal(await ev(GATE), false, '回大廳不該蓋教學頁');
    await fresh(); await go(mf.start_url.slice(1)); await until('iPhone 主畫面那份也記得體驗過', `localStorage.getItem('vb.trial.done') === '1'`);
    await fresh(); await go('index.html?party=PQRS'); await until('組隊連結', GATE); await press('#m-try'); await until('不登入：從開始畫面進第一場', INTRO); assert.equal(await ev(GATE), false);
    await send('Emulation.setUserAgentOverride', { userAgent: UA.ig, platform: 'iPhone' }); await fresh(); await go('index.html'); await until('IG 裡面', GATE); assert.equal(await h1(), '用瀏覽器打開，直接玩一場'); await sl(300); await shot('2-IG');
    await send('Emulation.setUserAgentOverride', { userAgent: UA.line, platform: 'iPhone' }); await fresh(); await go('index.html'); await until('LINE 自動換瀏覽器', `location.search.includes('openExternalBrowser=1')`); await until('LINE 裡面', GATE);
    ok('登入過、組隊房間連結、IG／LINE 裡面照舊；打過一場能進訪客大廳，要登入才請他加到主畫面');
    // 12-26 玩家「安卓下載點不開，就不能登入了」：安卓教學頁多一顆「在瀏覽器登入玩」；主畫面圖示只開出瀏覽器分頁的（app=1）直接放行。iPhone 沒有這顆
    await phone('android', 800, 280); await fresh(); await go('index.html'); await until('安卓開始畫面', INTRO); await press('#ts-login'); await until('安卓要登入', GATE); assert.equal(await ev(`document.querySelector('#m-web').textContent`), '打不開？在瀏覽器登入玩'); assert(await top('#m-web'), '安卓橫拿不用滑就按得到'); await sl(300); await shot('2-安卓教學頁');
    await press('#m-web'); await until('安卓在瀏覽器登入', LOGIN); assert.equal(await ev(`${GATE} || window.__vbGated`), false); await shot('2-安卓登入');
    await fresh({ 'vb.account.owner': 'u1' }); await go('index.html?party=PQRS'); await until('安卓登入過先看到教學頁', GATE); await press('#m-web'); await until('原來那頁重開', `location.search.includes('party=PQRS') && window.__vbGated === false && !${GATE}`);
    await fresh({ 'vb.account.owner': 'u1' }); await go('index.html?app=1'); await until('主畫面圖示開成瀏覽器分頁：放行', `window.__vbGated === false && localStorage.getItem('vb.web') === '1' && !${GATE}`); await go('index.html'); await until('以後也記得', `document.readyState === 'complete' && window.__vbGated === false && !${GATE}`);
    await size(390, 660); await until('安卓瀏覽器直拿提示轉橫', ROT);
    await phone('iphone', 844, 330); await fresh({ 'vb.account.owner': 'u1', 'vb.web': '1' }); await go('index.html?app=1'); await until('iPhone 照舊要加到主畫面', GATE); assert.equal(await ev(`!!document.querySelector('#m-web')`), false);
    ok('安卓主畫面打不開：能在瀏覽器登入玩；iPhone 照舊');
    }

    if (run(3)) {
    // ---- 3. 測試站的訪客測試（電腦）：這台已登入、已體驗過
    await desktop(); 
    const REAL = `(() => { const f = document.createElement('iframe'); document.documentElement.append(f); const s = f.contentWindow.localStorage, o = Object.fromEntries(${JSON.stringify(Object.keys(mine))}.map((k) => [k, s.getItem(k)])); f.remove(); return o; })()`;   // 從空白框框讀真的那份
    await fresh(mine); await go('index.html'); await until('開始畫面', INTRO); assert.equal(await ev(`document.querySelector('.gt-bar').textContent`), '用訪客身分測試'); await shot('3-入口');
    for (let n = 1; n <= 2; n++) {
      await press('.gt-bar [data-gt=begin]'); await until('變成訪客', `${INTRO} && document.querySelector('.gt-bar [data-gt=end]') && document.getElementById('ts-login') && !document.getElementById('ts-login').hidden`);
      assert.deepEqual(await ev(`[localStorage.getItem('vb.trial.done'), localStorage.getItem('vb.account.owner'), VBSettings.values.nickname]`), [null, null, '']); await sl(200); if (n === 1) await shot('3-訪客測試中');
      await press('#start'); await until('照新訪客進體驗場', TRIALPAGE); await until('比賽頁也當訪客', `window.VBSettings && window.__vbGuestTest?.on && /^訪客\\d{4}$/.test(VBSettings.values.nickname)`, 30000);
      await ev(`localStorage.setItem('vb.trial.done', '1'); window.__leavingOk = true; location.href = 'index.html#lobby'`); await until('打完到訪客大廳', LOBBY); await ev(`VBGuest.ask('ranked')`); assert.equal(await until('按鎖住的功能要登入', `${LOGIN} && document.querySelector('.acct .gt-bar')?.textContent`), '訪客測試中重新測結束測試');   // 12-24 跟第 2、4 段一樣同一刻一起讀：網址先換、畫面晚一點才出來
      assert.deepEqual(await ev(REAL), mine, '真正的登入和存檔不能動');
      if (n === 1) { await sl(200); await shot('3-登入'); }
    }
    await press('.acct .gt-bar [data-gt=end]'); await until('結束測試', `${INTRO} && !__vbGuestTest.on`); assert.equal(await ev(`localStorage.getItem('vb.mp.name') + sessionStorage.getItem('vb.guest.test')`), '測試員null');
    await press('.gt-bar [data-gt=begin]'); await until('再測', `${INTRO} && __vbGuestTest.on && document.getElementById('ts-login')`); await press('#ts-login'); await until('登入畫面', LOGIN); await press('.acct-google'); await until('按登入＝回到真正的帳號', `!__vbGuestTest.on && location.hash === '#lobby'`);
    ok('已登入已體驗過的電腦：照新訪客走兩次，登入和存檔都沒動');
    await phone('iphone', 844, 330); await fresh(mine); await go('index.html'); await until('手機照舊蓋教學頁', GATE); assert(await top('.m-gate .gt-bar button'), '手機教學頁上也按得到'); await shot('3-手機入口'); await press('.m-gate [data-gt=begin]'); await until('手機變訪客', `${INTRO} && !${GATE} && __vbGuestTest.on`); assert.deepEqual(await ev(REAL), mine);
    ok('手機也按得到');
    }

    if (run(4)) {
    // ---- 4. 正式站網域
    const allowed = (at) => ev(`import('/js/guest.js').then((m) => ['trial=1', 'trial=1&openExternalBrowser=1', 'trial=1&debug', 'trial=1&touchsim', 'trial=1&pwa=skip', 'trial=1&real=0', 'trial=1&guest=1', 'trial=1&dev', 'trial=1&room=a', 'trial=1&trial=1'].filter((q) => m.guestPage('?site=bs-shenjing&' + q)))`);
    await desktop(); const SIM = { 'vb.guest.test': '{}', 'vb.pwa.skip': '1' };
    await fresh({}, prod); assert.equal(await ev('location.hostname'), 'playone.fyi'); assert.deepEqual(await allowed(), ['trial=1', 'trial=1&openExternalBrowser=1'], '正式站只認剛剛好的體驗場網址');
    await fresh(mine, prod, SIM); await go('index.html?guest=1&pwa=skip&debug', prod); await until('正式站開始畫面', INTRO); await sl(500);
    assert.deepEqual(await ev(`[typeof window.__vbGuestTest, !!document.querySelector('.gt-bar'), localStorage.getItem('vb.trial.done'), localStorage.getItem('vb.mp.name')]`), ['undefined', false, '1', '測試員'], '正式站不能有測試入口、記號沒有作用');
    await phone('iphone', 844, 330); for (const u of ['index.html?pwa=skip', 'gym.html?site=bs-shenjing&trial=1&debug', 'gym.html?site=bs-shenjing&trial=1&touchsim']) { const old = u.startsWith('index'); await fresh(old ? mine : {}, prod, SIM); await go(u, prod); assert.deepEqual(await until('正式站手機照舊擋：' + u, `${old ? GATE : LOBBY} && [!!document.querySelector('.gt-bar')]`), [false], '正式站不能有測試入口：' + u); }   // 同一刻一起讀：比賽頁沒登入會自己換到大廳（同第 2 段），分兩次讀會讀到換頁中間（f8cb800 在 GitHub 紅過一次）
    await fresh({}, prod); await go('index.html', prod); await until('正式站手機新訪客', INTRO); assert.equal(await ev(GATE), false, '正式站手機新訪客不該蓋教學頁');
    const rule = (f) => fs.readFileSync(path.join(root, f), 'utf8').match(/\/\^\(private-test.*?\$\/(?=\.test\(location\.hostname\))/)[0]; assert.equal(rule('js/mobile-gate.js'), rule('js/ball-look.js'), '測試站的判斷要跟 TEST_SITE 同一條');
    const re = new RegExp(rule('js/mobile-gate.js').slice(1, -1)); assert.deepEqual(['playone.fyi', 'www.playone.fyi', 'volleycourt-static.pages.dev', 'main.volleycourt-static.pages.dev', 'private-test.volleycourt-static.pages.dev.evil.com', 'localhost.evil.com', 'private-test.volleycourt-static.pages.dev', '127.0.0.1'].filter((h) => re.test(h)), ['private-test.volleycourt-static.pages.dev', '127.0.0.1']);
    ok('正式站網域：沒有測試入口，帶參數、帶記號都不放行');
    }

    if (run(5)) {
    const walked = async (want, what) => { for (const t0 = Date.now(); steps.length < want.length && Date.now() - t0 < 35000;) await sl(200); await sl(500);   /* 12-28 除了 open 都是 20 秒合成一包才送，這支跑的是原本的程式，真的等它； 沒有顯示卡時一格要好幾百毫秒；等夠了再多等半秒，看有沒有多送 */ assert.deepEqual(steps, want.map((s) => s + ':phone'), '試玩紀錄：' + what); };
    // ---- 5. 真的在手機瀏覽器裡進比賽頁：有網址列時每顆鍵都要在畫面裡、按得到；打完請他加到主畫面
    await phone('iphone', 844, 330); await fresh({}, prod); await go('index.html', prod); await until('開始畫面', INTRO); errs = []; steps.length = 0; await press('#start'); await until('進體驗場', TRIALPAGE);   // 用正式站網域走，順便看試玩紀錄
    await until('手機瀏覽器開賽', `document.getElementById('vpad') && document.getElementById('game-loading').hidden && !document.getElementById('vm-hud')?.hidden`, 200000); await walked(['open', 'start'], '打開、可以動了'); assert.equal(await ev(`['.tgyro', '#temo'].map((s) => getComputedStyle(document.querySelector(s)).visibility).join()`), 'hidden,hidden', '教學時先藏陀螺儀和炫技鍵'); await press('.tc-skip'); await until('跳過教學', `!document.documentElement.classList.contains('tc-on')`); assert.equal(await ev(`['.tgyro', '#temo'].map((s) => getComputedStyle(document.querySelector(s)).visibility).join()`), 'visible,visible', '跳過後陀螺儀和炫技鍵要回來'); await walked(['open', 'start', 'skip'], '按了跳過'); assert.equal(await ev(`${GATE} || ${ROT}`), false, '跳過教學後不該蓋東西');
    for (const [ua, w, h, name] of [['iphone', 844, 330, 'iPhone橫'], ['iphone', 667, 320, 'iPhoneSE橫'], ['android', 800, 280, '安卓橫']]) {
      await size(w, h); await sl(1200); await shot('5-' + name);
      const bad = await ev(`[...document.querySelectorAll('#vpad button[data-act]')].filter((b) => b.offsetWidth && getComputedStyle(b).visibility !== 'hidden').map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.act, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }).filter(([, l, t, r, b]) => l < 0 || t < 0 || r > innerWidth || b > innerHeight)`);
      assert.deepEqual(bad, [], name + '：按鍵超出畫面');
      assert.deepEqual(await ev(`[innerWidth, innerHeight, Math.round(document.getElementById('stage').getBoundingClientRect().bottom)]`), [w, h, h], name + '：畫面要剛好填滿網址列以外的地方');
    }
    await size(390, 660); await until('比賽中直拿提示轉橫', ROT); await size(844, 330); await until('轉回來接著打', `!${ROT}`); assert.deepEqual(errs, [], '網頁錯誤');
    await press('#vm-x'); await until('離開：到訪客大廳', `location.hash === '#lobby' && ${LOBBY}`); assert.equal(await ev(GATE), false, '不該蓋教學頁'); assert.equal(steps.length, 3, '沒打完就離開不能算打完：' + steps);
    ok('手機瀏覽器進得了體驗場，網址列在時按鍵都在畫面裡，直拿提示轉橫');
    }

    console.log('PASS 手機瀏覽器直接體驗、測試站訪客測試' + (process.env.ONLY ? `（只跑第 ${process.env.ONLY} 段）` : ''));
  } finally {
    try { ws && ws.close(); } catch (_) { /* 已關 */ }
    if (br) kill(br);
    server.close(); server.closeAllConnections?.();
    await sl(400); for (const d of profs) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) { /* 檔案還被占著就留著 */ }
  }
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
