'use strict';
// 12-29 手機比賽清晰度從 1.4 拉到 1.75 倍，GitHub 沒有顯示卡、用處理器畫會跟不上（扣球照時間按卻慢了）→ 這裡的手機螢幕設 1.4 倍，負擔跟以前一樣
// 12-24 使用者「還是要變成不登入也能玩」（取代 12-23「玩 1 場後想玩下一場一定要用 Google 帳號」）「沒登入進去就先讓他直接體驗一場 2vs2」
//   無畫面瀏覽器真的走一遍（外面的網路全部擋掉，只記下有沒有人想連）：
//   1. 沒登入按「開始遊戲」→ 體驗場 → 打完 → 「再打一場」→ 第二場不教；結算有一句登入提醒、可以回大廳；體驗場全程沒有連資料庫、台北、大廳
//   2. 打過一場：再按開始到訪客的大廳，不用登入；直接開網址還能再打、能練習；按鎖住的功能到登入
//   3. 沒登入改網址進不了別的模式；房間、組隊連結的代碼還在
//   4. 已經登入的人：沒有多的按鈕、不會被帶去體驗場、練習照樣進得去
// 用法：node tests/verify-guest-trial.cjs   （SHOT=資料夾 可以順便拍照；MOBILE=1 用手機橫放尺寸；GPU=1 用顯示卡；FULL=1 整場打完；TEACH=1 連教學一起走，單獨跑教學用 verify-guest-teach.cjs）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', TEACH = process.env.TEACH || '', AGAIN = TEACH === 'again', ONE = TEACH === 'one', PART = process.env.TEACH_PART || '' /* 只教其中幾課，其他當成都會了：1＝走位、接、發、舉；2＝攔網；3＝助跑扣（沒有顯示卡時一次全教超過 8 分鐘，GitHub 分三支同時跑）；不寫＝全部 */, HAS = (k) => !PART || { move: '1', recv: '1', serve: '1', set: '1', block: '2', spike: '3' }[k] === PART, MOBILE = !!process.env.MOBILE, RAW = MOBILE && process.env.HELP === 'off';   // 手機沒選過＝舉球輔助「半」（12-30 晚）；HELP=off 自己跑、HELP=full 全輔助
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const steps = [];   // 試玩紀錄（js/trial-steps.js）：送到這台假伺服器，不會真的送出去
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  if (u === '/api/trial') { let b = ''; q.on('data', (c) => b += c); q.on('end', () => { try { const j = JSON.parse(b); assert.deepEqual(Object.keys(j), ['s', 'd']); for (const s of [].concat(j.s)) steps.push(s + ':' + j.d);   /* 12-28 一包可以有好幾步 */ } catch (e) { steps.push('壞掉 ' + b); } r.writeHead(204); r.end(); }); return; }   // 試玩紀錄：假裝收下、記著等一下核對
  if (u === '/js/trial-steps.js') { const a = fs.readFileSync(path.join(root, u), 'utf8'), b = a.replace(/const host ?= ?location\.hostname/, "const host='playone.fyi'").replace('|HeadlessChrome', '').replace(/flushSteps, ?20000\)/, 'flushSteps,300)'); /* 打包後沒有多的空白（verify-dist-play 也跑這支） */ if (!b.includes('flushSteps,300)') || b.length === a.length || b.includes('location.hostname') || b.includes('HeadlessChrome')) throw new Error('trial-steps.js 改過了，這裡要跟著改'); r.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); r.end(b); return; }   // 本機和無畫面瀏覽器本來不送：只在這裡放行，看步驟對不對
  if (process.env.FEEL && u === '/js/settings.js') { const a = fs.readFileSync(path.join(root, u), 'utf8'), b = a.replace(/const FEEL_LIVE ?= ?false/, 'const FEEL_LIVE=true'); r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(b); return; }   // FEEL=1：當成新手感已經開放
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, profs = [];
  let br = null, ws = null;
  try {
    let tg = null;
    for (let n = 1; n <= 3 && !tg; n++) {
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-trial-')); profs.push(prof);
      const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, `--window-size=${MOBILE ? '844,390' : SHOT ? '1280,720' : '640,360'}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])];
      if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
      br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true });
      if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
      for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
      if (!tg) kill(br);
    }
    assert(tg, '無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0, outside = [], errs = []; const pend = new Map();
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
      else if (d.method === 'Network.requestWillBeSent') { const q = d.params.request; if (/^https?:/.test(q.url) && (!q.url.startsWith(base) || (/\/api\//.test(q.url) && q.url !== base + 'api/trial'))) outside.push(q.method + ' ' + q.url); }
      else if (d.method === 'Network.webSocketCreated') outside.push('WS ' + d.params.url);
      else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0].slice(0, 200));
      else if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    };
    const send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => { pend.delete(i); j(new Error('瀏覽器 60 秒沒回應：' + method + ' ' + String(params.type || params.expression || params.url || '').slice(0, 120))); }, 60000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, expression, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { let v; try { v = await ev(expression); } catch (_) { /* 正在換頁 */ } if (v) return v; await sl(200); } throw new Error(`等不到：${what}（現在在 ${await ev('location.href').catch(() => '?')}）${errs.length ? '；網頁錯誤：' + errs.slice(-3).join('｜') : ''}`); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); if (process.env.THROTTLE) await send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE });   /* 本機試慢機器 */ await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });   // 介面語言照瀏覽器選（js/i18n.js）：GitHub 的機器是英文的，固定台灣才會是中文
    if (MOBILE) { await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1.4, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await send('Emulation.setTouchEmulationEnabled', { enabled: true }); }
    const PWA = MOBILE ? '&pwa=skip' : '';   // 手機要先加到主畫面才進得來：本機檢查跳過那一頁
    // store＝這台裝置原本存的東西（每一段都從乾淨的裝置開始）
    const fresh = async (store = {}) => { for (let n = 1; ; n++) try { await send('Page.navigate', { url: base + 'privacy.html' }); await until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`, 8000); break; } catch (e) { if (n >= 4) throw e; }   /* 上一頁是 3D 場、電腦又忙時會沒回應：再換一次（同 verify-guest-phone） */  await ev(`localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v)`); if (PWA) await ev(`sessionStorage.setItem('vb.pwa.skip', '1')`); outside = []; errs = []; };
    const dev = MOBILE ? 'phone' : 'pc', walked = async (want, what) => { for (const t0 = Date.now(); steps.length < want.length && Date.now() - t0 < 15000;) await sl(200); await sl(500);   /* 沒有顯示卡時一格要好幾百毫秒；等夠了再多等半秒，看有沒有多送 */ assert.deepEqual(steps, want.map((s) => s + ':' + dev), '試玩紀錄：' + what); };
    const go = async (u) => { await send('Page.navigate', { url: base + u }); await sl(300); };
    const LOGIN = `location.pathname.endsWith('/index.html') && !!document.querySelector('.acct-google')`;
    const LOBBY = `location.pathname.endsWith('/index.html') && window.VBIntro?.entered === true && !document.querySelector('.acct') && window.VBGuest?.on === true`;   // 訪客的大廳
    const INTRO = `location.pathname.endsWith('/index.html') && document.readyState === 'complete' && window.VBIntro && document.getElementById('intro').open`;
    const ok = (t) => console.log('過：' + t);

    // ---- 1. 沒登入 → 體驗場 → 結算 → 登入
    let startAt = null; await fresh();
    if (!ONE) { await go('index.html?ref=0123456789ab');
    await until('開始畫面', INTRO); await until('登入入口', `document.getElementById('ts-login')?.textContent === '使用 Google 登入'`); await sl(SHOT ? 1500 : 200); await shot('1-開始畫面');
    for (const [w, h] of [[568, 320], [667, 375], [932, 430], [1024, 768], [1920, 1080]]) {   // 最小的手機到大螢幕
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: MOBILE }); await sl(250);
      const p = await ev(`(() => { const a = document.getElementById('start').getBoundingClientRect(), b = document.getElementById('ts-login').getBoundingClientRect(); return { 開始下緣: Math.round(a.bottom), 登入上緣: Math.round(b.top), 登入下緣: Math.round(b.bottom), 高: innerHeight }; })()`);
      assert(p.登入上緣 >= p.開始下緣 && p.登入下緣 <= p.高 && p.登入下緣 - p.登入上緣 >= 20, `${w}×${h}：登入入口跟「開始遊戲」疊到或超出畫面 ${JSON.stringify(p)}`);
    }
    if (MOBILE) await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1.4, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); else await send('Emulation.clearDeviceMetricsOverride');
    startAt = await ev(`(() => { const r = document.getElementById('start').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await ev(`document.getElementById('start').click()`);
    await until('進體驗場', `location.pathname.endsWith('/gym.html') && location.search === '?site=bs-shenjing&trial=1'`);
    assert.match(await ev(`localStorage.getItem('vb.ref')`), /0123456789ab/, '邀請代碼要留著');
    ok('沒登入按開始遊戲直接進體驗場，邀請代碼還在'); }
    const arrive = async () => {   // 進場都走這一段：載入時亂按、點「開始遊戲」的位置都不能把教學跳過，名牌預設關
      for (let i = 0; i < 500 && !await ev(`!!window.__gym?.vm?.on && document.getElementById('game-loading').hidden`); i++) { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13 }); await sl(300); }   // 載入時一直按 Enter
      await until('體驗場開賽', `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000);
      if (!MOBILE) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: startAt[0], y: startAt[1], button: 'left', clickCount: 1 });   // 滑鼠還停在「開始遊戲」的位置，進場先點一下
      assert.equal(await ev(`__gym.teach.on`), true, '載入時按到 Enter、進場點一下，都不能把教學跳過');
      if (MOBILE) assert.equal(await ev(`['.tgyro', '#temo'].map((s) => getComputedStyle(document.querySelector(s)).visibility).join()`), 'hidden,hidden', '教學時藏陀螺儀和炫技鍵');
      const tags = () => ev(`[document.body.classList.contains('hide-nametags'), VBSettings.values.nameTags, JSON.parse(localStorage.getItem('vb.settings') || '{}').nameTags ?? null]`);   // 名牌預設關，只有這一場（12-23 使用者）
      assert.deepEqual(await tags(), [true, false, null], '體驗場名牌要預設關、不存');
      await ev(`VBSettings.update({ showFps: false })`); assert.deepEqual(await tags(), [true, false, true], '改別的設定時，名牌要存原本的開');
      await ev(`VBSettings.update({ nameTags: true })`); assert.deepEqual(await tags(), [false, true, true], '自己打開就要看得到'); await ev(`VBSettings.update({ nameTags: false })`); assert.deepEqual(await tags(), [true, false, true], '體驗場裡關掉不影響之後');
    };


    const again = async () => {
    // ---- 1b. 暫停中轉方向、按「跳過教學」：馬上接著打，不再提示。上面那一場已經教完、沒打完就離開：再進來要從頭再教、照樣暫停（12-23 使用者「暫停等訪客按按鍵的機制又沒了」）
    outside = []; errs = []; await ev(`localStorage.setItem('vb.trial.taught', '1'); localStorage.removeItem('vb.settings')`);   // 12-23 以前學完的裝置都有這個記號，那時就完全不教了
    await go('gym.html?site=bs-shenjing&trial=1&debug' + PWA); await arrive();
    await until('先教走位', `__gym.teach.prompt === 'move'`); await ev(`__gym.vm.whT = 0; __gym.walk.x = __gym.teach.ring.position.x; __gym.walk.z = __gym.teach.ring.position.z`);
    await until('球到面前暫停', `__gym.teach.clock.held && __gym.rectUi === 'go!'`, 60000);
    if (MOBILE) { const T = await ev(`__gym.vm.t`); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1.4, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } }); await sl(500); await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1.4, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await sl(500); assert(await ev(`__gym.teach.clock.held && __gym.vm.t === ${T}`), '轉直再轉橫還是停在同一刻'); }
    if (MOBILE) await ev(`document.querySelector('.tc-skip').click()`); else for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13 });
    const sk = await ev(`(async () => { const g = __gym, t = g.vm.t, seen = []; for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 100)); if (g.teach.prompt || g.teach.clock.held) seen.push(g.teach.prompt); } return { on: g.teach.on, went: g.vm.t > t || g.vm.phase !== 'rally', seen, lv: ['ai1', 'ai2', 'aiT'].map((k) => g.vm.ai.get(k).lv ?? null), skip: getComputedStyle(document.querySelector('.tc-skip')).display, cls: document.documentElement.className }; })()`);
    assert.equal(sk.on, false); assert(sk.went, '跳過後比賽要接著走'); assert.deepEqual(sk.seen, [], '跳過後不再提示、不再暫停'); assert.deepEqual(sk.lv, [null, null, 2]); assert.equal(sk.skip, 'none'); assert(!/tc-/.test(sk.cls), sk.cls);
    if (MOBILE) assert.equal(await ev(`['.tgyro', '#temo'].map((s) => getComputedStyle(document.querySelector(s)).visibility).join()`), 'visible,visible', '跳過後陀螺儀和炫技鍵要回來');
    assert.deepEqual(errs, [], '跳過教學有網頁錯誤');
    ok('教完沒打完就離開，再進來照樣暫停；暫停中按跳過（手機先轉直再轉橫）：比賽接著打、不再提示');
    };
    if (AGAIN) { steps.length = 0; await again(); await walked(['open', 'start', 'move', 'skip'], '打開、可以動、走到黃圈、按跳過'); assert.deepEqual(outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u)), [], '教學不能連資料庫、台北、大廳'); console.log('PASS 體驗場每次都教、跳過、名牌'); return; }
    let vm = null; if (ONE) { outside = []; errs = []; await go('gym.html?site=bs-shenjing&practice=1&vsai=2v2&lv=1&one=1&debug' + PWA); await until('打一球進場', `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000); if (!MOBILE) await ev(`__gym.walk.noLock = true`); } else {   // 新手教學最後「打一球」（13-z-one-rally.js）
    outside = []; errs = []; steps.length = 0;
    await go('gym.html?site=bs-shenjing&trial=1&debug' + PWA);
    if (SHOT) { await sl(6000); await shot('2-載入'); }
    await arrive();
    vm = await ev(`(() => { const g = __gym, V = g.vm, seen = (s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && !e.hidden; }; return { team: V.team, host: V.host, six: !!V.six, to: V.to, net: g.net.on, tx: !!g.net.tx, lv: ['ai1', 'ai2', 'aiT'].map((k) => g.teach.lv.find((q) => q[0] === V.ai.get(k))[1] ?? null), hud: seen('#vm-hud'), bad: ['#w-list', '#w-host', '#w-end', '#room-flow', '.room-info'].filter(seen), me: [g.walk.x, g.walk.z] }; })()`);
    assert.deepEqual(vm.team, [['me', 'aiT'], ['ai1', 'ai2']], '要是你＋電腦 對 兩個電腦'); assert(vm.host && !vm.six && !vm.net && !vm.tx && vm.hud, '要在自己這台跑、不連線：' + JSON.stringify(vm));
    assert.deepEqual(vm.bad, [], '用不到的按鈕要藏起來');
    await sl(1500); await shot('3-開賽');
    assert.equal(await ev(`localStorage.getItem('vb.trial.done')`), null, '還沒打完不能算用掉'); }
    // 12-28 使用者「為什麼落點跟打的人位置不一樣」：對面每次扣，地上的黃圈（VB.setSpot）離球多遠
    if (TEACH && TEACH !== 'one') await ev(`__gym.teach && (__gym.teach.tries = 3)`);   // 12-30 遊戲裡不停的球只試一次；這裡看的是「照字做做得到」，機器慢漏一顆不算
    if (TEACH) await ev(`(() => { window.__sb = () => { dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' })); const e = document.getElementById('tab-board'), t = e.querySelector('.tb-to').textContent, n = [...e.querySelectorAll('.tb-v')].map((b) => +b.textContent); dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab' })); return { t, n, sc: __gym.vm.sc.join(':'), no: !!__gym.vm.noScore }; }; let was = false; setInterval(() => { const no = !!__gym.vm.noScore; if (was && !no && !window.__cnt) window.__cnt = __sb(); was = no; }, 30); })()`);   // 記分板現在寫什麼；開始計分那一刻記一次（之後的球就會算分了）
    if (TEACH) await ev(`(() => { window.__off = []; const V = __gym.vm, wrap = () => { const f = V.steer; if (!f || f.wrap) return; V.steer = (b, id, kind) => { const s = __gym.VB.setSpot; if ((kind === 'spike' || kind === 'tip') && /^ai[12]$/.test(id) && s && s.b === b /* 不看過期時間：那是真的時間，沒有顯示卡的機器遊戲慢好幾倍，還沒扣就過期了 */) __off.push(+Math.hypot(s.x - b.m.position.x, s.z - b.m.position.z).toFixed(2)); return f(b, id, kind); }; V.steer.wrap = 1; }; wrap(); setInterval(wrap, 50); })()`);
    const rings = async (min) => { const o = await ev(`window.__off`); console.log('對面扣球時黃圈離球（公尺）：' + o.join('、')); assert(o.length >= min && o.every((d) => d < 0.8), '對面的黃圈要在扣球的人那裡：' + o); };
    // ---- 邊打邊教（12-23 使用者）：走位 → 接、舉、扣各暫停一次 → 都會了就不再停
    const st = () => ev(`(() => { const g = __gym, T = g.teach, V = g.vm, b = V.ball, w = g.walk, r = T.ring; return { on: T.on, p: T.prompt, held: T.clock.held, plan: T.plan && T.plan.kind, done: Object.keys(T.done).filter((k) => T.done[k]), served: T.served, phase: V.phase, t: V.t, sc: V.sc.join(':'), me: [w.x, w.z, w.air ? w.air.y : 0], yaw: w.yaw, ring: r && r.visible ? [r.position.x, r.position.z] : null, ball: b ? [b.m.position.x, b.m.position.y, b.m.position.z, b.v.x, b.v.y, b.v.z] : null, ai: [...V.ai.values()].map((a) => [a.x, a.z, a.y]), now: performance.now() }; })()`);
    const KEY = await ev(`VBSettings.values.keys`), center = (sel) => ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const key = async (code, type) => send('Input.dispatchKeyEvent', { type: type === 'down' ? 'rawKeyDown' : 'keyUp', code, key: code.replace(/^Key/, '').toLowerCase(), windowsVirtualKeyCode: code.replace(/^Key/, '').charCodeAt(0) });
    const tap = async (sel) => { const [x, y] = await center(sel); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sl(60); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const click = async () => { const [x, y] = await ev(`[innerWidth * .6, innerHeight * .55]`); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const press = async (k) => { if (MOBILE) return tap(`#vpad button[data-act="${{ recv: 'bump', set: 'set', spike: 'spike', block: 'block', serve: 'spike', jump: 'dive' /* 12-26 手機沒有「跳」，換成撲救 */ }[k]}"]`); if (k === 'spike' || k === 'serve') return click(); const c = KEY[{ recv: 'v', set: 'sf', block: 'b', jump: ' ' }[k]]; await key(c, 'down'); await sl(60); await key(c, 'up'); };
    // 12-27 助跑扣球（13-z-spike-teach.js）：會停的那顆用真的按鍵／手指照畫面做；不停的那幾顆在頁面裡照球的時間（遊戲裡的時間，不是真的時間）按（這台沒有顯示卡，一格好幾百毫秒，從外面按會來不及）
    // 12-31 發球拋出後換線（13-z-serve-teach.js）：停在最高點；沒換到別格以前打不出去、按錯鍵不算；手機按住「發球」滑、電腦移滑鼠，格子換了才接著走
    let turned = 0; const turn = async () => {
      const v = () => ev(`__gym.srvtS()`), a = await v(); await sl(200); if (!MOBILE) await press('serve'); await press('recv'); assert((await st()).held, '還沒換格子要一直停著'); assert.equal((await v()).cell, a.cell0, '沒滑不能動'); await shot('教-發球-換線');
      if (MOBILE) { const [x, y] = await center('#vpad button[data-act="spike"]'); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 4 }] }); for (let k = 1; k <= 8; k++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + a.go * k * 7, y, id: 4 }] }); if (k === 4) await shot('教-發球-換到一半'); } }
      else for (let k = 0; k < 40 && await ev(`__gym.srvtS()?.ph === 'turn'`); k++) { await ev(`(() => { const o = { movementX: ${a.go * 14}, bubbles: true }, c = document.querySelector('canvas'); c.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', ...o })); c.dispatchEvent(new MouseEvent('mousemove', o)); })()`); /* 真的滑鼠兩種都會送：鎖住時遊戲看 mousemove、鎖不住看 pointermove */ if (k === 6) await shot('教-發球-換到一半'); await sl(20); }
      await until('換了格子就接著走', `!__gym.srvtS() || __gym.srvtS().ph !== 'turn'`, 30000); assert.notEqual((await v())?.cell ?? -1, a.cell0, '亮的格子要真的換了'); turned++;
    };
    const spk = { seen: [], at: null, joy: null }, mouse = async (type) => { const [x, y] = await ev(`[innerWidth * .6, innerHeight * .55]`); await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const spikeStop = async (p) => {
      const J = { x: 150, y: 270, id: 1 }, up = { x: 150, y: 225, id: 1 };
      if (p === 'run!') { await press('recv'); await press('jump'); assert((await st()).held, '還沒往前跑：按別的都不算'); if (MOBILE) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [J] }); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [up] }); } else { await mouse('mousePressed'); await key(KEY.w, 'down'); } }
      else if (p === 'jump!') { if (MOBILE) { const [x, y] = await center('#vpad button[data-act="spike"]'); spk.at = { x, y, id: 2 }; await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [up, spk.at] }); } else { await key(KEY[' '], 'down'); await sl(60); await key(KEY[' '], 'up'); } }
      else if (MOBILE) { if (p === 're!') { await tap('#vpad button[data-act="spike"]'); return; } await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [up] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { if (p === 're!') await mouse('mousePressed'); await mouse('mouseReleased'); await key(KEY.w, 'up'); }
    };
    await ev(`(() => { const G = __gym, W = G.walk, K = VBSettings.values.keys, kb = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, key: c })), pe = (t) => document.querySelector(${MOBILE} ? '#vpad button[data-act="spike"]' : '#canvas-host canvas' /* 頁面第一張 canvas 是載入畫面的人物圖，不是球場 */).dispatchEvent(new PointerEvent(t, { pointerId: 77, button: 0, pointerType: ${MOBILE} ? 'touch' : 'mouse', bubbles: true, cancelable: true }));
      const log = G.spkLog = [], mark = (k, s) => { const o = log.at(-1), d = G.toLocalOf(G.vm.c, W.x, W.z); if (o) o[k] = [s.left, Math.abs(d[0]), d[1]].map((v) => +v.toFixed(2)); };   /* 每一步記：球還有幾秒到（遊戲裡的時間）、離網幾公尺、左右；沒過時印出來 */
      let ball = null, on = {}; const off = () => { if (on.s) { kb('keyup', K.s); W.joy.y = 0; } if (on.w) { kb('keyup', K.w); W.joy.y = 0; } if (on.a) pe('pointerup'); on = {}; G.spkHand = 0; };
      const EV = G.spkEv = [], ew = (k) => { if (EV.length < 60) EV.push(k + '@' + Math.round(performance.now())); }, now = () => [document.pointerLockElement ? '鎖' : W.noLock ? '不能鎖' : '沒鎖', document.hasFocus() ? '' : '沒焦點', W.chargeArm ? '等蓄力' : '', W.charge ? '蓄力' : '', W.swing ? '揮' : ''].filter(Boolean).join('、');   /* 沒過時一起印：按的當下和中間發生什麼事 */
      for (const t of ['blur', 'pointercancel']) addEventListener(t, () => ew(t), true); document.addEventListener('pointerlockchange', () => ew(document.pointerLockElement ? '鎖上' : '鬆開')); document.addEventListener('pointerlockerror', () => ew('鎖不了')); addEventListener('pointermove', (e) => { if (e.isTrusted && !e.buttons && on.a) ew('滑鼠動、沒按鍵'); }, true);
      const go = () => { requestAnimationFrame(go); const s = G.spkS(); if (!s || !s.stage) { if (ball) { off(); ball = null; } return; } if (s.b !== ball) { off(); ball = s.b; log.push({}); } const c = G.vm.c;
        if (!W.air) { const n = G.toWorldOf(c, 0, 0), m = G.toWorldOf(c, G.vm.sg || 1, 0); W.yaw = Math.atan2(m[0] - n[0], m[1] - n[1]); }
        if (s.stage > 1 && s.left > 1.4) { const back = Math.abs(G.toLocalOf(c, W.x, W.z)[0]) < 3.95; if (back !== !!on.s) { on.s = back; ${MOBILE} ? (W.joy.y = back ? 1 : 0) : kb(back ? 'keydown' : 'keyup', K.s); } } else if (on.s) { on.s = 0; if (!${MOBILE}) kb('keyup', K.s); }   /* 打一球：自己退到助跑起點 */
        if (s.left <= 1.4 && !on.w) { on.w = 1; mark('跑', s); ${MOBILE} ? (W.joy.y = -1) : kb('keydown', K.w); if (!${MOBILE}) { on.a = 1; G.spkHand = 1; ew('該按了 ' + now()); } } if (${MOBILE} && on.w && !W.air) W.joy.y = -1;
        if (s.left <= 0.6 && !on.j) { on.j = 1; mark('跳', s); if (${MOBILE}) { on.a = 1; pe('pointerdown'); } else { kb('keydown', K[' ']); kb('keyup', K[' ']); } ew('跳 ' + now()); setTimeout(() => ew('跳後 ' + now()), 400); } if (on.a && W.charge && W.charge.t >= 0.29) { on.a = 0; G.spkHand = 0; mark('放', s); pe('pointerup'); } }; go(); })()`);
    // 12-29 電腦不停的球：左鍵用真的滑鼠按住，而且先把滑鼠鎖住（玩家就是這樣玩）。以前在頁面裡假按、又按到載入畫面的圖：滑鼠沒鎖時教學會補算所以會過，GitHub 上剛好鎖成功就三顆都「要按住」。
    //   放開要剛好在金色，從外面放會來不及 → 頁面裡先放（上面），真的滑鼠隨後跟上
    const spkHand = async (S) => {
      if (spk.seen.includes('rel!') && !S.held && !spk.lock && !await ev(`!!__gym.spkS()`)) {
        spk.lock = 1; await send('Page.bringToFront'); let k = '';
        for (let i = 0; i < 6 && !await ev(`document.pointerLockElement === document.querySelector('#canvas-host canvas')`); i++) { if (i) await sl(400); k = (await send('Runtime.evaluate', { expression: `document.querySelector('#canvas-host canvas').requestPointerLock().then(() => '', String)`, awaitPromise: true, returnByValue: true, userGesture: true })).result?.result?.value; }
        assert(await ev(`!!document.pointerLockElement`), '不停的球之前要先鎖住滑鼠：' + k);
      }
      const h = !!await ev(`__gym.spkHand`); if (h === !!spk.down) return; spk.down = h; await mouse(h ? 'mousePressed' : 'mouseReleased'); if (h) await ev(`__gym.spkEv.push('真的按住 ' + (__gym.walk.chargeArm || __gym.walk.charge ? '有算' : '沒算'))`);
    };
    // 12-28 舉球（13-z-set-teach.js）：會停的那顆用真的按鍵／手指；跑到黃圈、不停的那幾顆在頁面裡照球的時間按。電腦＝自己跑到圈裡、看隊友要去的地方、按住、放開；手機＝第一顆點一下，之後按著等球到手
    const sett = { seen: [], id: { x: 0, y: 0, id: 3 } };
    const setStop = async (p) => {
      if (p === 'go!') { await press('recv'); await press('jump'); assert((await st()).held, '還沒去舉：按別的都不算'); if (MOBILE) { const [x, y] = await center('#vpad button[data-act="set"]'); sett.id = { x, y, id: 3 }; } if (MOBILE && !RAW) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [sett.id] }); await sl(60); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); /* 12-29 跟比賽同一套：點一下就好，球到手上自己舉 */ } else await ev(`__gym.settRun = 1`); }
      else if (p === 'press!') { if (MOBILE) await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [sett.id] }); else await key(KEY.sf, 'down'); }
      else { if (p === 're!') { if (MOBILE) await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [sett.id] }); else await key(KEY.sf, 'down'); } if (MOBILE) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await key(KEY.sf, 'up'); }
    };
    await ev(`(() => { const G = __gym, W = G.walk, K = VBSettings.values.keys, kb = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, key: c })), pe = (t) => document.querySelector('#vpad button[data-act="set"]').dispatchEvent(new PointerEvent(t, { pointerId: 78, button: 0, pointerType: 'touch', bubbles: true, cancelable: true }));
      ${process.env.HELP ? `VBSettings.update({ setHelp: '${process.env.HELP}' });` : ''} const log = G.settLog = []; let ball = null, on = new Set(), aim = 0, last = null, W1 = {}, L0 = 0;   /* 按著的鍵要跟遊戲對：視窗失焦、滑鼠鬆開時遊戲會把按鍵清掉，真人會再按，假玩家以前以為還按著、停在半路（12-29 GitHub 上時好時壞，沒過時都是「沒站到圈裡」；BLUR=1 會故意失焦一次，舊的三顆都失敗） */
      const keys = (want) => { for (const k of 'wasd') { const w = want.includes(k), lost = w && on.has(k) && !W.keys.has(k); if (lost) G.keyLost = (G.keyLost || 0) + 1; if (w !== on.has(k) || lost) { kb(w ? 'keydown' : 'keyup', K[k]); w ? on.add(k) : on.delete(k); } } if (${RAW}) { W.joy.x = want.includes('d') ? 1 : want.includes('a') ? -1 : 0; W.joy.y = want.includes('w') ? -1 : want.includes('s') ? 1 : 0; } };
      const go = () => { requestAnimationFrame(go); const nw = performance.now(); G.stepS = Math.min(0.05, (nw - (G.stepN || nw)) / 1000); G.stepN = nw; /* 遊戲這一格走多久（最多 0.05）：慢機器一格就跳過「球到手上」，要早一格放 */ const r = G.sett; if (r && r !== last) { last = r; log.push({ s: r.stage, ok: r.ok, why: r.why, q: r.hit && +r.hit.q.toFixed(2), n: r.hit && r.hit.n, moved: r.moved && +r.moved.toFixed(2), d: +r.d.toFixed(2), ...W1 }); }
        const s = G.settS(); if (!s) { if (ball) { keys(''); if (aim === 1) ${MOBILE} ? pe('pointerup') : kb('keyup', K.sf); aim = 0; ball = null; G.settRun = 0; } return; } if (s.b !== ball) { ball = s.b; aim = 0; W1 = { t: +s.left.toFixed(2), far: +s.d.toFixed(2), f: 0, lost: 0 }; L0 = G.keyLost || 0; } W1.f++; W1.lost = (G.keyLost || 0) - L0; if (!aim) W1.press = [+s.left.toFixed(2), +s.d.toFixed(2)];   /* 沒過時看得出來：球來時離圈多遠、幾格、按鍵被清掉幾次、按舉球時還差多遠 */
        ${process.env.SLOW ? `if (s.stage) { const z = performance.now(); while (performance.now() - z < ${+process.env.SLOW}); }   /* 本機試很慢的機器：不停的那幾顆每格卡這麼多毫秒（GitHub 最慢時約 500） */` : ''}
        ${process.env.BLUR ? 'if (s.stage && W1.f === 6) dispatchEvent(new Event("blur"));' : ''}
        if (${!MOBILE || RAW} && (s.stage || G.settRun)) { const dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(s.py) - dz * Math.cos(s.py), q = dx * Math.cos(s.py) - dz * Math.sin(s.py); keys(s.d < 0.2 ? '' : (f > 0.12 ? 'w' : f < -0.12 ? 's' : '') + (q > 0.12 ? 'd' : q < -0.12 ? 'a' : '')); }
        if (!s.stage) return; const t = s.left;
        if (${RAW}) { if (!aim && t <= s.need + 0.1 && (s.d < 0.4 || t < 0.25)) { aim = 1; pe('pointerdown'); } }
        else if (${MOBILE}) { if (!aim && t < G.settPress) { aim = 1; pe('pointerdown'); } }
        else if (!aim && t <= s.need + 0.1 && (s.d < 0.4 || t < 0.25)) { aim = 1; W.yaw = Math.atan2(-(s.tgt[0] - W.x), -(s.tgt[1] - W.z)); W.pitch = 0.72; kb('keydown', K.sf); }
        if (aim === 1 && t < Math.max(0.06, 0.03 + G.stepS)) { aim = 2; ${MOBILE} ? pe('pointerup') : kb('keyup', K.sf); } }; G.settPress = ${Number(process.env.PRESS) || 1.6}; go(); })()`);
    // 12-28 攔網（13-z-block-teach.js）：會停的那顆用真的按鍵、滑鼠／手指（走到黃圈在頁面裡推）；不停的那幾顆看到字就做
    const blkt = { seen: [] };
    const blkStop = async (p) => {
      if (p === 'go!') { await press('recv'); await press('block'); assert((await st()).held, '還沒走過去：按別的都不算'); await ev(`__gym.blktRun = 1`); return; }
      if (p === 'jump!') { await press('recv'); assert((await st()).held, '按錯鍵要繼續等'); await press('block'); return; }
      const d = await ev(`__gym.blkS()?.dir || 1`), [x, y] = await ev(`[innerWidth * .62, innerHeight * .4]`);
      if (MOBILE) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 5 }] }); for (let i = 1; i <= 6; i++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + d * i * 20, y, id: 5 }] }); await sl(30); } await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else for (let i = 1; i <= 8; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + d * i * 20, y }); await sl(30); }
    };
    await ev(`(() => { const G = __gym, W = G.walk, K = VBSettings.values.keys, kb = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, key: c })), on = new Set(), log = G.blktLog = []; let last = null, ball = null, j = 0;
      const keys = (want) => { for (const k of 'wasd') { const w = want.includes(k), lost = w && on.has(k) && !W.keys.has(k); if (lost) G.keyLost = (G.keyLost || 0) + 1; if (w !== on.has(k) || lost) { kb(w ? 'keydown' : 'keyup', K[k]); w ? on.add(k) : on.delete(k); } } if (${MOBILE}) { W.joy.x = want.includes('d') ? 1 : want.includes('a') ? -1 : 0; W.joy.y = want.includes('w') ? -1 : want.includes('s') ? 1 : 0; } };
      const go = () => { requestAnimationFrame(go); const r = G.blkt; if (r && r !== last) { last = r; log.push({ s: r.stage, ok: r.ok, why: r.why, shot: r.shot, late: r.late && +r.late.toFixed(2), d: r.d && +r.d.toFixed(2), aim: +r.aim.toFixed(2) }); }
        const s = G.blkS(); if (!s) { if (ball) { keys(''); ball = null; G.blktRun = 0; } return; } if (s.b !== ball) { ball = s.b; j = 0; }
        if (s.stage || G.blktRun) { const y = G.PF?.on && G.pfCam() ? G.PF.yaw : W.yaw, dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(y) - dz * Math.cos(y), q = dx * Math.cos(y) - dz * Math.sin(y); keys(s.d < 0.2 || W.air ? '' : (f > 0.12 ? 'w' : f < -0.12 ? 's' : '') + (q > 0.12 ? 'd' : q < -0.12 ? 'a' : '')); }
        if (!s.stage) return; if (s.up && !j) { j = 1; if (${MOBILE}) for (const t of ['pointerdown', 'pointerup']) document.querySelector('#vpad button[data-act="block"]').dispatchEvent(new PointerEvent(t, { pointerId: 79, button: 0, pointerType: 'touch', bubbles: true, cancelable: true })); else { kb('keydown', K.b); kb('keyup', K.b); } }
        if (s.jumped && W.air) W.blkAim = Math.max(-0.5, Math.min(0.5, (W.blkAim || 0) + s.dir * 0.12)); }; go(); })()`);
    // 12-28 接球（13-z-recv-teach.js）：會停的那顆用真的按鍵／手指（跑到黃圈在頁面裡推）；不停的那幾顆看到字就做。不停的發球：球往下掉、字亮了就再點一下
    const rect = { seen: [], id: null };
    const recvStop = async (p) => {
      await press('set'); await press('jump'); assert((await st()).held, '按錯鍵要繼續等');
      if (p === 'go!' && !MOBILE) { await ev(`__gym.rectRun = 1`); return; }
      if (MOBILE) { const [x, y] = await center('#vpad button[data-act="bump"]'); rect.id = { x, y, id: 6 }; await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [rect.id] }); } else { rect.id = 1; await key(KEY.v, 'down'); }
    };
    await ev(`(() => { const G = __gym, W = G.walk, K = VBSettings.values.keys, kb = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, key: c })), pe = (t, a) => document.querySelector(${MOBILE} ? '#vpad button[data-act="' + a + '"]' : 'canvas').dispatchEvent(new PointerEvent(t, { pointerId: 80, button: 0, pointerType: ${MOBILE} ? 'touch' : 'mouse', bubbles: true, cancelable: true })), on = new Set(), log = G.rectLog = []; let last = null, ball = null, held = 0, hit = null;
      const keys = (want) => { for (const k of 'wasd') { const w = want.includes(k), lost = w && on.has(k) && !W.keys.has(k); if (lost) G.keyLost = (G.keyLost || 0) + 1; if (w !== on.has(k) || lost) { kb(w ? 'keydown' : 'keyup', K[k]); w ? on.add(k) : on.delete(k); } } };
      const go = () => { requestAnimationFrame(go); const r = G.rect; if (r && r !== last) { last = r; log.push({ s: r.stage, ok: r.ok, why: r.why, d: +r.d.toFixed(2) }); }
        if (G.teach.prompt === 'hit' && W.jserve && hit !== W.jserve) { hit = W.jserve; pe('pointerdown', 'spike'); pe('pointerup', 'spike'); }
        const s = G.rectS(); if (!s) { if (ball) { keys(''); if (held) ${MOBILE} ? pe('pointerup', 'bump') : kb('keyup', K.v); held = 0; ball = null; G.rectRun = 0; } return; } if (s.b !== ball) { ball = s.b; held = 0; }
        if (!${MOBILE} && (s.stage || G.rectRun)) { const dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(W.yaw) - dz * Math.cos(W.yaw), q = dx * Math.cos(W.yaw) - dz * Math.sin(W.yaw); keys(s.d < 0.12 ? '' : (f > 0.08 ? 'w' : f < -0.08 ? 's' : '') + (q > 0.08 ? 'd' : q < -0.08 ? 'a' : '')); }
        if (s.stage && !held && (s.stage > 1 ? s.left <= (${MOBILE} ? 1.2 : 0.55) : G.rectUi === (${MOBILE} ? 'go' : 'press'))) { held = 1; ${MOBILE} ? pe('pointerdown', 'bump') : kb('keydown', K.v); } }; go(); })()`);
    if (PART) await ev(`(() => { const T = __gym.teach; Object.assign(T.done, ${JSON.stringify(Object.fromEntries(['move', 'recv', 'set', 'spike', 'block'].filter((k) => !HAS(k)).map((k) => [k, true])))}); ${HAS('serve') ? '' : 'T.served = true; T.srv = 2;'} })()`);
    const teachLog = [], T0 = Date.now(), holds = {}; let lastP = null, dirs = '', S; const prompts = [];
    if (TEACH) for (; Date.now() - T0 < 460000; await sl(40)) {
      S = await st(); if (!MOBILE && HAS('spike')) await spkHand(S);
      if (S.p !== lastP) { teachLog.push(`${((Date.now() - T0) / 1000).toFixed(1)} 秒　${S.p || '（沒有提示）'}　${S.sc}　會了：${S.done.join('、')}`); lastP = S.p; prompts.push(S.p); if (S.p && !S.held) { await sl(400); await shot('教-' + S.p); } }
      if (!S.on) break;
      if (S.ring && !S.done.includes('move')) {   // 走到黃圈
        const dx = S.ring[0] - S.me[0], dz = S.ring[1] - S.me[1], f = -dx * Math.sin(S.yaw) - dz * Math.cos(S.yaw), r = dx * Math.cos(S.yaw) - dz * Math.sin(S.yaw);
        if (MOBILE) { const h = Math.hypot(f, r) || 1, x = 150, y = 270; if (!dirs) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); dirs = 'on'; } await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + r / h * 50, y: y - f / h * 50 }] }); }
        else { const want = [f > 0.3 ? 'w' : f < -0.3 ? 's' : '', r > 0.3 ? 'd' : r < -0.3 ? 'a' : ''].filter(Boolean); for (const k of 'wasd') { const on = want.includes(k); if (on !== dirs.includes(k)) { await key(KEY[k], on ? 'down' : 'up'); dirs = on ? dirs + k : dirs.replace(k, ''); } } }
        continue;
      }
      if (dirs) { if (MOBILE) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else for (const k of dirs) await key(KEY[k], 'up'); dirs = ''; }
      if (rect.id && !await ev(`!!__gym.rectS()`)) { if (MOBILE) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await key(KEY.v, 'up'); rect.id = null; }   // 接完了：放開
      if (S.p === 'toss' || S.p === 'toss2') { await press('serve'); await sl(300); continue; }
      if (S.p === 'turn!') { await turn(); continue; }
      if (S.p === 'rel!') { if (MOBILE) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); holds.serve = (holds.serve || 0) + 1; await until('放開就打出去', `!__gym.teach.clock.held`, 5000); continue; }
      if (S.p === 'hit!') { await sl(300); assert((await st()).held, '拋起來、球亮了：沒按就一直停著'); await press('recv'); assert((await st()).held, '按錯鍵要繼續等'); await shot('教-發球-再點'); await press('serve'); holds.serve = (holds.serve || 0) + 1; await until('再點一下就打出去', `!__gym.teach.clock.held`, 5000); continue; }
      if (S.phase === 'dead' && !SHOT) await ev(`(() => { const V = __gym.vm; if (V.phase === 'dead' && V.next && !V.next.fast) { V.next.fast = 1; V.next.at = Math.min(V.next.at, V.t + 0.5); } })()`);   // 沒有顯示卡時很慢：得分後不等精華播完
      if (S.phase === 'serve' && !S.p && !SHOT) await ev(`(() => { const V = __gym.vm; V.whT = Math.min(V.whT, performance.now() + 150); if (V.serveAt < 1e8) V.serveAt = Math.min(V.serveAt, V.t + 0.3); })()`);   // 1e9＝電腦已經在拋球，改掉會一直重拋、永遠發不出去   // 兩球中間等吹哨也不空等（走位那段有提示，不會走到這裡）
      if (!S.held) continue;
      const ru = await ev(`__gym.rectS() && __gym.rectUi`);
      if (ru) {   // 接球停兩次（手機一次，人自己跑過去）：該去了、該按住
        if (!rect.seen.length) {
          await sl(700); const S2 = await st(); for (const q of ['t', 'me', 'ball', 'ai', 'now', 'sc', 'yaw']) assert.deepEqual(S2[q], S[q], `暫停時「${q}」不能動`);   // 沒按：球、電腦、自己、時間都不能動
          await ev(`dispatchEvent(new Event('blur')); dispatchEvent(new Event('resize')); document.dispatchEvent(new Event('visibilitychange'))`); assert((await st()).held, '切出去再回來還是停在同一刻');
          const under = await ev(`(() => { const e = document.elementFromPoint(innerWidth * .6, innerHeight * .55); return e ? e.tagName + '#' + e.id + '.' + e.className : '無'; })()`); if (!MOBILE) assert.doesNotMatch(under, /^(BUTTON|A|INPUT|DIALOG)#/, '點球場的位置被按鈕蓋住：' + under);
        }
        await shot('教-接-' + ru.replace('!', '')); rect.seen.push(ru); holds.recv = 1; await recvStop(ru); await until(`照「${ru}」做了接著走`, `!__gym.teach.clock.held || __gym.rectUi !== '${ru}'`, 8000); await sl(150); await shot('教-接了-' + ru.replace('!', '')); continue;
      }
      const su = await ev(`__gym.settS() && __gym.settUi`);
      if (su) {   // 舉球停三次（手機一次，人自己跑過去）：該去了、該按住、該放開
        await shot('教-舉-' + su.replace('!', '')); sett.seen.push(su); holds.set = 1; await setStop(su); await until(`照「${su}」做了接著走`, `!__gym.teach.clock.held || __gym.settUi !== '${su}'`, 8000).catch(async (e) => { throw new Error(e.message + '　' + JSON.stringify(await ev(`[__gym.settS(), __gym.settUi]`), (k, v) => k === 'b' ? undefined : v)); }); continue;
      }
      const bu = await ev(`__gym.blkS() && __gym.blktUi`);
      if (bu) {   // 攔網停三次：走到他前面、他跳了、手移過去
        if (process.env.LATE) await ev(`__gym.teach.served = false; __gym.teach.srv = 0`);   // 當成還沒輪過自己發球
        await shot('教-攔-' + bu.replace('!', '')); blkt.seen.push(bu); holds.block = 1; await blkStop(bu); await until(`照「${bu}」做了接著走`, `!__gym.teach.clock.held || __gym.blktUi !== '${bu}'`, 8000).catch(async (e) => { throw new Error(e.message + '　' + await ev(`JSON.stringify({ ...__gym.blkS(), b: 0 })`)); }); if (bu !== 'go!') { await sl(120); await shot('教-攔了-' + bu.replace('!', '')); } continue;
      }
      const k = S.plan; await sl(700); await shot('教-停-' + k); const S2 = await st();   // 沒按：球、電腦、自己、時間都不能動
      for (const q of ['t', 'me', 'ball', 'ai', 'now', 'sc', 'yaw']) assert.deepEqual(S2[q], S[q], `暫停時「${q}」不能動`);
      if (k === 'spike') {   // 停三次：該跑、該跳、該放開
        const p = await ev(`__gym.spkUi`); if (!p) continue; spk.seen.push(p); holds.spike = 1; if (p === 'rel!') assert(S.me[2] > 0.3, '放開要停在空中：' + S.me[2]);
        await ev(`__gym.teach.spkN = 1`);   // 這裡只看「不停的球自己做到一次就算會」，少打一球；第三顆在 verify-spike-teach.cjs
        await spikeStop(p); await until(`照「${p}」做了接著走`, `!__gym.teach.clock.held || __gym.spkUi !== '${p}'`, 8000); await shot('教-按了-' + p.replace('!', '')); continue;
      }
      if ((await st()).held && !await ev(`__gym.rectS() || __gym.settS() || __gym.blkS() || __gym.spkS() || __gym.teach.sv ? 1 : 0`)) throw new Error('停在不認得的地方：' + k);
    }
    if (ONE) {   // 12-28 「打一球」：全程不停、不提示，兩種球都自己連著做到，同一場從 0：0 接著打
      await until('下一次發球開始計分', `!__gym.vm.noScore`, 90000); console.log('打一球：\n  ' + teachLog.join('\n  ')); const r = await ev(`({ one: __gym.one, st: localStorage.getItem('vb.tutorial.one'), no: __gym.vm.noScore, sc: __gym.vm.sc.join(':'), on: __gym.vm.on, to: __gym.vm.to, mode: __gym.vm.steer, lv: ['ai1', 'ai2', 'aiT'].map((k) => __gym.vm.ai.get(k).lv ?? null), cls: document.documentElement.className, logs: [__gym.rectLog, __gym.spk, __gym.settLog, __gym.blktLog] })`); console.log(JSON.stringify(r)); await rings(1);
      assert.deepEqual(r.one, [true, true], '接＋扣、舉＋攔都要做到：' + JSON.stringify(r.logs)); assert.deepEqual(holds, {}, '全程不能停'); assert.deepEqual([...new Set(prompts)].filter((k) => !['', 'oneA', 'oneB', 'oneOk'].includes(k)), [], '不能有提示'); assert.equal(r.st, '1'); assert(r.on && r.to === 15 && r.sc === '0:0' && !r.mode, '同一場從 0：0 接著打到 15'); assert(!/tc-(on|hold|spk|set|blk)/.test(r.cls), r.cls); await sl(400); await shot('打-完');
      assert.deepEqual(outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u)), [], '不能連資料庫、台北、大廳'); assert.deepEqual(errs, [], '有網頁錯誤'); console.log('PASS 新手教學最後打一球'); return;
    }
    // 12-27：還沒輪到自己發球就把四個動作教完（看誰得分，偶爾會發生）→ 遊戲會在第一次輪到自己發球時補亮一次；以前這裡不等，GitHub 上偶爾沒過。LATE=1＝故意走這條
    if (TEACH && !S.on && !S.served) for (const T1 = Date.now(); Date.now() - T1 < 60000 && !S.served; await sl(100)) {
      S = await st(); if (S.p !== lastP) { teachLog.push(`（補）${S.p || '（沒有提示）'}　${S.sc}`); lastP = S.p; }
      if (S.p === 'turn!') { await turn(); continue; } if (S.p === 'rel!' && MOBILE) { await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sl(300); continue; }
      if (S.p === 'toss' || S.p === 'toss2' || S.p === 'hit!') { await press('serve'); await sl(300); S = await st(); continue; }
      await ev(`(() => { const V = __gym.vm; if (V.phase === 'rally' && V.ball) { V.ball.v.x *= 0.2; V.ball.v.z *= 0.2; } if (V.phase === 'dead') { V.srvTeam = 0; V.srvIdx[0] = 0; if (V.next && !V.next.fast) { V.next.fast = 1; V.next.at = Math.min(V.next.at, V.t + 0.5); } } if (V.phase === 'serve') { V.whT = Math.min(V.whT, performance.now() + 150); if (V.serveAt < 1e8) V.serveAt = Math.min(V.serveAt, V.t + 0.3); } })()`);   // 讓這球快點落地、下一球換自己發
    }
    if (TEACH) {
      console.log('教學過程：\n  ' + teachLog.join('\n  ')); if (HAS('block')) await rings(1);
      assert(!S.on, '教學沒有教完　' + teachLog.slice(-6).join('／') + JSON.stringify(await ev(`[__gym.rectLog, __gym.spkLog, __gym.settLog, __gym.blktLog]`))); assert.deepEqual({ ...(PART === '1' && !holds.serve ? { serve: undefined } : {}) /* 四課先教完才輪到自己發球：發球在上面（補）那段停過了 */, ...holds }, { ...Object.fromEntries(['recv', 'set', 'spike', 'block', 'serve'].filter(HAS).map((k) => [k, 1])), ...(process.env.LATE ? { serve: holds.serve } : {}), ...(PART === '1' && !holds.serve ? { serve: undefined } : {}) }, '接、舉、扣、攔各停一顆，發球停一次'); if (HAS('serve') && holds.serve) assert(turned, '發球要教拋出後換線');
      if (HAS('spike')) { assert.equal(await ev(`__gym.teach.spkOk`), true, '不停的球照時間按要打得到：' + JSON.stringify(await ev(`[__gym.spk, __gym.spkLog, __gym.spkEv]`))); assert.deepEqual(spk.seen.slice(0, 3), ['run!', 'jump!', 'rel!'], '扣球停三次：該跑、該跳、該放開'); }
      if (HAS('recv')) { console.log('接球：' + rect.seen.join('、') + '　' + JSON.stringify(await ev(`__gym.rectLog`))); assert.deepEqual([...new Set(rect.seen)], MOBILE ? ['go!'] : ['go!', 'press!'], '接球停的順序'); assert.equal(await ev(`__gym.rectLog.some((r) => r.s && r.ok)`), true, '不停的接球照字做要接得到、傳到網前'); console.log('舉球：' + sett.seen.join('、') + '　' + JSON.stringify(await ev(`__gym.settLog`))); assert.deepEqual([...new Set(sett.seen)], MOBILE && !RAW ? ['go!'] : ['go!', 'press!', 'rel!'], '舉球停的順序'); assert.equal(await ev(`__gym.teach.setOk`), true, '不停的舉球照時間按，隊友要打得到：' + JSON.stringify(await ev(`__gym.settLog`))); }
      if (HAS('block')) { console.log('攔網：' + blkt.seen.join('、') + '　' + JSON.stringify(await ev(`__gym.blktLog`))); assert.deepEqual([...new Set(blkt.seen)], ['go!', 'jump!', 'move!'], '攔網停的順序'); assert.equal(await ev(`__gym.blktLog.some((r) => r.s && r.ok)`), true, '不停的攔網照字做要攔得到'); }
      S.order = S.done.filter((k) => k !== 'move'); assert.deepEqual(S.done.sort(), ['block', 'move', 'recv', 'set', 'spike']); assert(S.served, '發球：停一次、再不停拋和打各點一下，兩次都要發出去'); assert.equal(await ev(`__gym.vm.to`), 3, '教完打到 3 分');
      assert.deepEqual(await ev(`['ai1', 'ai2', 'aiT'].map((k) => __gym.vm.ai.get(k).lv ?? null)`), vm.lv, '教完電腦要換回原本的強度');
      ok('走位、接球、發球、舉球、攔網照真的按法各教一次，助跑扣球停三次再自己做一次；沒按不會動、按錯不算、按對接著走，教完放手');
    }
    // 計分板「離開」：直接離開、不算用掉（這裡先把目的地換成同一頁，留在場上繼續測）
    await ev(`window.VBLobby.home0 = window.VBLobby.home; window.VBLobby.home = () => '#left'; document.getElementById('vm-x').click()`);
    assert.equal(await ev(`location.hash + '|' + __gym.vm.on + '|' + localStorage.getItem('vb.trial.done')`), '#left|true|null', '離開要直接回去登入那邊，沒打完不算用掉');
    await ev(`window.VBLobby.home = window.VBLobby.home0; window.__leavingOk = false; __gym.vmOpenMenu(__gym.vm.c)`);
    assert.equal(await ev(`document.getElementById('rk-menu').hidden`), true, '體驗場不能自己再開一場');
    const learnt = ['open', 'start', ...(HAS('move') ? ['move'] : []), ...(S?.order || []).filter(HAS), 'taught']; if (TEACH) await walked(learnt, '教完');   // order＝真的學會的順序（扣球要自己做到一次才算，可能排在舉球後面）
    if (TEACH && !AGAIN && !process.env.FULL && TEACH !== 'learn') { await again(); await walked([...learnt, 'skip'], '再進來：打開、可以動不重複算'); }
    if (TEACH && !ONE) {   // 12-28 使用者「前面分數沒記這樣 分數跟記分板不合理」：教的時候比分、個人數據都不記，教完下一次發球一起從 0 開始
      const sb = () => ev(`__sb()`), b = await sb();
      if (b.no) assert.deepEqual([b.t, b.sc, b.n.every((v) => !v)], ['教學中，不計分', '0:0', true], '教的時候都是 0：' + JSON.stringify(b));
      const c = await until('下一次發球開始計分', `window.__cnt`, 90000); assert.deepEqual([c.t, c.sc, c.n.every((v) => !v)], ['先到 3 分', '0:0', true], '開始計分時都從 0 開始：' + JSON.stringify(c)); await sl(300); await shot('教-開始計分');
    }
    if (TEACH === 'only' || TEACH === 'learn') { assert.deepEqual(outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u)), [], '教學不能連資料庫、台北、大廳'); assert.deepEqual(errs, [], '教學有網頁錯誤'); console.log('PASS 體驗場邊打邊教'); return; }
    // 直接跳到最後一分（FULL=1：真的從 0：0 打到完，玩家站著不動，約 2～5 分鐘）
    if (process.env.FULL) { let sc = ''; const tm = setInterval(async () => { try { const s = await ev(`__gym.vm.sc.join('：')`); if (s !== sc) { sc = s; console.log(`  ${Math.round((Date.now() - T0) / 1000)} 秒　${s}`); } } catch (_) { /* 換頁中 */ } }, 1000); await until('整場打完', `!!document.querySelector('#mr-panel [data-close]')`, 600000); clearInterval(tm); console.log('整場打完：' + await ev(`__gym.vm.sc.join('：')`)); }
    else await ev(`(() => { const V = __gym.vm; V.noScore = false; /* 還在教：教的球不算分 */ V.sc[0] = V.to - 1; V.sc[1] = 3; V.phase = 'rally'; V.touch = { team: 0, n: 1, last: 'me' }; __gym.vmPoint(0, '球落地', 'land'); })()`);
    for (let i = 0; i < 400 && !await ev(`!!document.querySelector('#mr-panel [data-close]') && !document.getElementById('mr-panel').hidden`); i++) { await ev(`for (let i = 0; i < 3; i++) __gym.step(0.05)`); await sl(50); }
    const end = await ev(`({ btn: [...document.querySelectorAll('#mr-panel .mr-go, #mr-panel .mr-leave')].map((b) => b.textContent), reward: document.querySelector('#mr-panel [data-reward]')?.textContent, done: localStorage.getItem('vb.trial.done'), like: document.querySelectorAll('#mr-panel [data-like], #mr-panel [data-friend]').length })`);
    await sl(SHOT ? 1500 : 300); await shot('4-結算');
    const spiked = TEACH ? await ev(`localStorage.getItem('vb.spiked') === '1'`) : false;   // 12-28 還沒自己助跑扣到過球：主按鈕是「練扣球」；沒教就打完的一定還沒扣過
    assert.deepEqual(end, { btn: [...(spiked ? [] : ['練扣球']), '再打一場', '回大廳'], reward: '登入可以存紀錄、打積分登入', done: '1', like: 0 });
    const wrote = outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u));
    assert.deepEqual(wrote, [], '體驗場不能連資料庫、台北、大廳'); await walked(TEACH ? [...learnt, 'done', 'doneT'] : ['open', 'start', 'done'], '打完（沒教完就打完不算按跳過）');
    assert.deepEqual(errs, [], '體驗場有網頁錯誤');
    ok('體驗場開得起來、打得完，沒有連資料庫也沒有連伺服器');
    await ev(`[...document.querySelectorAll('#mr-panel .mr-go, #mr-panel .mr-leave')].find((b) => b.textContent === '再打一場').click()`);   // 12-24 訪客不限場數：再打一場直接開，第二場起不教
    await until('再打一場', `location.search === '?site=bs-shenjing&trial=1' && !window.__gym && !!document.querySelector('.scorebug, #vm-score, #walk-ui') && document.getElementById('game-loading')?.hidden`, 150000);
    assert.deepEqual(await ev(`[!!document.getElementById('teach'), /tc-/.test(document.documentElement.className)]`), [false, false], '第二場起不教'); await sl(300); await shot('5-第二場');
    if (/GUEST_MATCH = false;/.test(fs.readFileSync(path.join(root, 'js/guest-wait.js'), 'utf8'))) assert.deepEqual(outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u)), [], '訪客配對關著：再打一場不能連台北');   // 12-24 使用者「都先只跟電腦好了」
    ok('結算按「再打一場」直接開下一場，不再教');
    outside = []; errs = []; await ev(`document.getElementById('vm-x').click()`); await until('離開到訪客大廳', LOBBY); await sl(SHOT ? 5000 : 2500); await shot('6-訪客大廳');
    const guestLobby = async (what) => {
      const s = await ev(`[/^訪客\\d{4}$/.test(VBSettings.values.nickname), JSON.parse(localStorage.getItem('vb.settings') || '{}').nickname || '', location.search]`);
      assert.deepEqual(s, [true, '', ''], what + '：名字是「訪客」加號碼、不存進設定、網址乾淨');
      assert.deepEqual(outside.filter((u) => /^WS|^(POST|PATCH|PUT|DELETE) /.test(u)), [], what + '：訪客不能連大廳、不能寫資料庫'); assert.deepEqual(errs, [], what + '：網頁錯誤');
    };
    await guestLobby('離開比賽');
    ok('離開比賽到訪客的大廳');

    // ---- 2. 體驗過了
    await go('index.html'); await until('開始畫面', INTRO); outside = []; errs = []; await ev(`document.getElementById('start').click()`); await until('再按開始到訪客大廳', LOBBY); await sl(1500); await guestLobby('再按開始');
    assert.deepEqual(await ev(`[document.querySelectorAll('.l2-join').length === 1 && !document.querySelector('#l2 .g-lk'), !!document.querySelector('[data-gquick]'), !!document.querySelector('dialog:modal')]`), [true, true, false], '訪客大廳只說一次要登入、不掛鎖頭、有快速 2 對 2、不要一進來就跳視窗'); await shot('6-再按開始的大廳'); await ev(`VBSettings.update({ volume: 40 })`); await sl(300); assert.equal(await ev(`/大廳尚未連線/.test(document.body.innerText)`), false, '訪客改設定不能跳「大廳尚未連線」');
    await ev(`document.getElementById('system-settings').click()`); await until('設定打開', `!!document.querySelector('dialog[open] #settings-tab-4')`, 8000); await ev(`document.getElementById('settings-tab-4').click()`); await until('訪客設定頁看得到 Google 登入', `(() => { const b = document.querySelector('dialog[open] [data-guest-login]'); if (!b) return false; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return b.textContent === '使用 Google 登入' && r.width > 0 && r.height > 0 && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`, 8000);
    assert.equal(await ev(`document.querySelectorAll('dialog[open] [data-logout], dialog[open] [data-delete-account]').length`), 0, '訪客沒有登出、刪除帳號'); await sl(400); await shot('6-訪客設定'); await ev(`document.querySelector('dialog[open] [data-guest-login]').closest('dialog').close()`); await sl(300);
    await ev(`document.querySelector('.l2-card[data-k=rank]').click()`); await until('按鎖住的積分賽要登入', LOGIN); assert.match(await ev(`sessionStorage.getItem('vb.guest.back')`), /ranked/); await ev(`document.querySelector('.acct-skip').click()`); await until('不登入就留在大廳', LOBBY); assert.equal(await ev(`sessionStorage.getItem('vb.guest.back')`), null, '不登入就不用記剛剛按的');
    const GYM = `location.pathname.endsWith('/gym.html') && !!window.__siteId`;
    await go('gym.html?site=bs-shenjing&trial=1&debug' + PWA); await until('打過還能再打', `${GYM} && window.__gym?.vm?.on`, 150000);
    outside = []; errs = []; await go('gym.html?site=bs-shenjing&practice=1&debug' + PWA); await until('訪客能練習', `${GYM} && window.__gym?.walk?.on`, 150000); await sl(1000); await shot('7-訪客練習');
    assert.match(await ev(`VBSettings.values.nickname`), /^訪客\d{4}$/); assert.deepEqual(outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u)), [], '訪客練習不能連資料庫、台北、大廳'); assert.deepEqual(errs, [], '訪客練習有網頁錯誤');
    ok('打過一場：到訪客的大廳、還能再打、能練習；按鎖住的功能才要登入');

    // ---- 3. 沒登入改網址
    for (const q of ['practice=1&tutorial=drill', 'trial=1&practice=1', 'ranked=1&room=abc&me=1']) { await fresh(); await go('gym.html?site=bs-shenjing&' + q); await until(q + ' 不能進，回訪客大廳', LOBBY); }   // 每種網址的規則在 verify-guest-lock.cjs
    await fresh(); await go('gym.html?site=bs-shenjing&trial=1&room=AB12&mode=2v2&host=1'); await until('房間網址要登入', LOGIN);
    assert.equal(JSON.parse(await ev(`sessionStorage.getItem('vb.afterLogin')`)).q, 'site=bs-shenjing&room=AB12&mode=2v2', '房間代碼要留著');
    await ev(`document.querySelector('.acct-skip').click()`); await until('不登入就不進那個房間', LOBBY); assert.equal(await ev(`sessionStorage.getItem('vb.afterLogin')`), null);
    await fresh(); await go('index.html?party=PQRS'); await until('開始畫面', INTRO); await ev(`document.getElementById('start').click()`); await until('組隊連結要登入', LOGIN);
    assert.equal(await ev(`new URLSearchParams(location.search).get('party')`), 'PQRS', '組隊代碼要留著');
    await fresh({ 'vb.account.owner': 'u1' }); await go('index.html'); await until('開始畫面', INTRO); await ev(`document.getElementById('start').click()`); await until('登入過的裝置先看到登入', LOGIN); await ev(`document.querySelector('.acct-skip').click()`); await until('一樣可以不登入', LOBBY); await go('index.html#lobby'); await ev('location.reload()'); await sl(500); await until('重新整理不再問', LOBBY);
    await fresh(); await go('index.html'); await until('登入入口', `document.getElementById('ts-login')`); await ev(`document.getElementById('ts-login').click()`); await until('登入入口開登入畫面', LOGIN);
    ok('沒登入改網址進不了別的模式；房間、組隊代碼還在；老玩家先看到登入，可以跳過');

    // ---- 4. 已經登入（假的登入資料，外面網路是擋掉的）
    const uid = '11111111-2222-4333-8444-555555555555', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 86400;
    const ref = fs.readFileSync(path.join(root, 'js/auth-config.js'), 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase/)[1];
    const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 't@example.com', identities: [{ provider: 'google', id: '1', user_id: uid }], app_metadata: { provider: 'google' }, user_metadata: {} };
    const login = { [`sb-${ref}-auth-token`]: JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp, role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'r', user }), 'vb.account.owner': uid };
    await fresh(login); await go('index.html'); await until('開始畫面', INTRO); await until('登入的人看得到自己的名字', `!document.getElementById('intro-account').hidden`);
    assert.equal(await ev(`!!document.getElementById('ts-login')`), false, '登入的人不該看到登入入口');
    outside = []; await ev(`document.getElementById('start').click()`); await sl(3000);
    assert(await ev(`location.pathname.endsWith('/index.html') && !document.querySelector('.acct-google')`), '登入的人按開始要照舊進大廳流程');
    assert(outside.some((u) => /supabase.*(lobby_open|profiles)/.test(u)), '登入的人照舊讀自己的帳號');
    await go('gym.html?site=bs-shenjing&trial=1'); await until('登入的人開體驗場網址要回大廳', `location.pathname.endsWith('/index.html') && location.hash === '#lobby'`);
    await go('gym.html?site=bs-shenjing&practice=1&debug' + PWA); await until('登入的人練習照樣進得去', `location.pathname.endsWith('/gym.html') && window.__siteId`, 90000);
    // 訪客按了積分賽才登入：回來直接打開積分賽（這個分頁剛同步過帳號，不用連資料庫）
    const look = 'r100000000000';   // 捏過角色的存檔格式（不是這種會先打開捏臉）
    await fresh({ ...login, 'vb.settings.look': look, 'vb.trial.done': '1', 'vb.guide.lobby': '1' }); await ev(`sessionStorage.setItem('vb.account.synced', JSON.stringify({ uid: '${uid}', at: Date.now(), profile: { id: '${uid}', nickname: '測試員', appearance: '${look}' } })); sessionStorage.setItem('vb.guest.back', JSON.stringify({ key: 'ranked', at: Date.now() }))`);
    await go('index.html#lobby'); await until('登入的人進大廳', `window.VBIntro?.entered === true && !VBGuest.on`); assert.equal(await ev(`document.querySelectorAll('.g-lk').length`), 0, '登入的人不能看到鎖頭'); assert.equal(await ev(`VBSettings.values.nickname`), '測試員');
    await ev(`window.__cl = setInterval(() => document.querySelector('dialog:modal')?.close(), 200)`); await until('登入回來打開積分賽', `[...document.querySelectorAll('.big')].some((e) => e.offsetWidth && /2 對 2/.test(e.textContent))`, 15000).catch(async (e) => { await shot('8-登入回來'); throw e; }); await shot('8-登入回來'); await ev(`clearInterval(window.__cl)`);
    // 體驗過的裝置第一次登入（帳號資料用假的）：只算一次；本來就登入過的裝置不算
    for (const [what, store, want] of [['體驗過第一次登入', { 'vb.trial.done': '1' }, ['login']], ['本來就登入過', { 'vb.trial.done': '1', 'vb.account.owner': uid }, []], ['沒體驗過', {}, []]]) {
      await fresh(store); await go('index.html'); await until('開始畫面', INTRO); steps.length = 0;
      await ev(`(async () => { const s = await (await import('/js/auth.js')).getAccountService(); Object.assign(s, { signedIn: async () => '${uid}', accessToken: async () => 'x', migrate: async () => ({ profile: { nickname: '測試員' } }) }); (await import('/js/account-flow.js')).accountGate().catch(() => {}); })()`);
      await until(what, `localStorage.getItem('vb.account.owner') === '${uid}'`); await walked(want, what);
    }
    ok('已登入的人流程不變；體驗過第一次登入有記到');
    // 登入後第一次進真的比賽：練習、旁觀不算，自己上場才算，只算一次（14-loop.js realStep）
    const before = 'open,start,done,login', played = { ...login, 'vb.trial.done': '1', 'vb.trial.steps': before };
    const match = (watch) => ev(`(() => { const g = __gym, V = g.vm, saw = () => localStorage.getItem('vb.trial.steps'); if (!g.walk.on) return '還沒進場'; const c = g.state.items.find((i) => i.type === 'vb'); g.vmStart(c, -1, null); const T = V.team; if (${watch}) { V.team = [['別人', T[0][1]], T[1]]; g.step(0.016); V.team = T; } else g.step(0.016); return V.on + ' ' + saw(); })()`);
    const enter = async (q) => { await go('gym.html?site=bs-shenjing&debug' + q + PWA); await until('進球場', `window.__gym?.walk?.on && __gym.state?.items?.length`, 90000); };
    await fresh(played); steps.length = 0; await enter('&practice=1');
    assert.equal(await match(false), 'true ' + before, '練習不算真的比賽');
    await enter('');
    assert.equal(await match(true), 'true ' + before, '旁觀不算');
    assert.equal(await match(false), `true ${before},real`, '自己上場要算'); await match(false); await walked(['real'], '真的比賽只算一次');
    ok('登入後第一次進真的比賽有記到；練習、旁觀不算');
    console.log('PASS 沒登入先體驗一場 2 對 2');
  } finally {
    try { ws && ws.close(); } catch (_) { /* 已關 */ }
    if (br) kill(br);
    server.close(); server.closeAllConnections?.();
    await sl(400); for (const d of profs) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) { /* 檔案還被占著就留著 */ }
  }
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
