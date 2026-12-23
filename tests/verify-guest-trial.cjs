'use strict';
// 12-23 使用者「讓大家先以訪客模式先玩，玩 1 場後想玩下一場一定要用 Google 帳號」「沒登入進去就先讓他直接體驗一場 2vs2」
//   無畫面瀏覽器真的走一遍（外面的網路全部擋掉，只記下有沒有人想連）：
//   1. 沒登入按「開始遊戲」→ 體驗場 → 打完 → 「登入後繼續打」→ 登入畫面；體驗場全程沒有連資料庫、台北、大廳
//   2. 體驗過：再按開始、直接開網址都要登入；中途離開不算用掉
//   3. 沒登入改網址進不了別的模式；房間、組隊連結的代碼還在
//   4. 已經登入的人：沒有多的按鈕、不會被帶去體驗場、練習照樣進得去
// 用法：node tests/verify-guest-trial.cjs   （SHOT=資料夾 可以順便拍照；MOBILE=1 用手機橫放尺寸；GPU=1 用顯示卡；FULL=1 整場打完）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', MOBILE = !!process.env.MOBILE;
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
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
      else if (d.method === 'Network.requestWillBeSent') { const q = d.params.request; if (/^https?:/.test(q.url) && (!q.url.startsWith(base) || /\/api\//.test(q.url))) outside.push(q.method + ' ' + q.url); }
      else if (d.method === 'Network.webSocketCreated') outside.push('WS ' + d.params.url);
      else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0].slice(0, 200));
      else if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, expression, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { let v; try { v = await ev(expression); } catch (_) { /* 正在換頁 */ } if (v) return v; await sl(200); } throw new Error(`等不到：${what}（現在在 ${await ev('location.href').catch(() => '?')}）${errs.length ? '；網頁錯誤：' + errs.slice(-3).join('｜') : ''}`); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
    if (MOBILE) { await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await send('Emulation.setTouchEmulationEnabled', { enabled: true }); }
    const PWA = MOBILE ? '&pwa=skip' : '';   // 手機要先加到主畫面才進得來：本機檢查跳過那一頁
    // store＝這台裝置原本存的東西（每一段都從乾淨的裝置開始）
    const fresh = async (store = {}) => { await send('Page.navigate', { url: base + 'privacy.html' }); await until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`); await ev(`localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v)`); if (PWA) await ev(`sessionStorage.setItem('vb.pwa.skip', '1')`); outside = []; errs = []; };
    const go = async (u) => { await send('Page.navigate', { url: base + u }); await sl(300); };
    const LOGIN = `location.pathname.endsWith('/index.html') && !!document.querySelector('.acct-google')`;
    const INTRO = `location.pathname.endsWith('/index.html') && document.readyState === 'complete' && window.VBIntro && document.getElementById('intro').open`;
    const ok = (t) => console.log('過：' + t);

    // ---- 1. 沒登入 → 體驗場 → 結算 → 登入
    await fresh();
    await go('index.html?ref=0123456789ab');
    await until('開始畫面', INTRO); await until('登入入口', `document.getElementById('ts-login')?.textContent === '使用 Google 登入'`); await sl(SHOT ? 1500 : 200); await shot('1-開始畫面');
    for (const [w, h] of [[568, 320], [667, 375], [932, 430], [1024, 768], [1920, 1080]]) {   // 最小的手機到大螢幕
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: MOBILE }); await sl(250);
      const p = await ev(`(() => { const a = document.getElementById('start').getBoundingClientRect(), b = document.getElementById('ts-login').getBoundingClientRect(); return { 開始下緣: Math.round(a.bottom), 登入上緣: Math.round(b.top), 登入下緣: Math.round(b.bottom), 高: innerHeight }; })()`);
      assert(p.登入上緣 >= p.開始下緣 && p.登入下緣 <= p.高 && p.登入下緣 - p.登入上緣 >= 20, `${w}×${h}：登入入口跟「開始遊戲」疊到或超出畫面 ${JSON.stringify(p)}`);
    }
    if (MOBILE) await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); else await send('Emulation.clearDeviceMetricsOverride');
    await ev(`document.getElementById('start').click()`);
    await until('進體驗場', `location.pathname.endsWith('/gym.html') && location.search === '?site=bs-shenjing&trial=1'`);
    assert.match(await ev(`localStorage.getItem('vb.ref')`), /0123456789ab/, '邀請代碼要留著');
    ok('沒登入按開始遊戲直接進體驗場，邀請代碼還在');

    outside = []; errs = [];
    await go('gym.html?site=bs-shenjing&trial=1&debug' + PWA);
    if (SHOT) { await sl(6000); await shot('2-載入'); }
    await until('體驗場開賽', `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000);
    const vm = await ev(`(() => { const g = __gym, V = g.vm, seen = (s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && !e.hidden; }; return { team: V.team, host: V.host, six: !!V.six, to: V.to, net: g.net.on, tx: !!g.net.tx, lv: ['ai1', 'ai2', 'aiT'].map((k) => V.ai.get(k)?.lv ?? null), hud: seen('#vm-hud'), bad: ['#w-list', '#w-host', '#w-end', '#room-flow', '.room-info'].filter(seen), me: [g.walk.x, g.walk.z] }; })()`);
    assert.deepEqual(vm.team, [['me', 'aiT'], ['ai1', 'ai2']], '要是你＋電腦 對 兩個電腦'); assert(vm.host && !vm.six && !vm.net && !vm.tx && vm.hud, '要在自己這台跑、不連線：' + JSON.stringify(vm));
    assert.deepEqual(vm.bad, [], '用不到的按鈕要藏起來');
    await sl(1500); await shot('3-開賽');
    assert.equal(await ev(`localStorage.getItem('vb.trial.done')`), null, '還沒打完不能算用掉');
    // 計分板「離開」：直接離開、不算用掉（這裡先把目的地換成同一頁，留在場上繼續測）
    await ev(`window.VBLobby.home0 = window.VBLobby.home; window.VBLobby.home = () => '#left'; document.getElementById('vm-x').click()`);
    assert.equal(await ev(`location.hash + '|' + __gym.vm.on + '|' + localStorage.getItem('vb.trial.done')`), '#left|true|null', '離開要直接回去登入那邊，沒打完不算用掉');
    await ev(`window.VBLobby.home = window.VBLobby.home0; window.__leavingOk = false; __gym.vmOpenMenu(__gym.vm.c)`);
    assert.equal(await ev(`document.getElementById('rk-menu').hidden`), true, '體驗場不能自己再開一場');
    // 直接跳到最後一分（FULL=1：真的從 0：0 打到完，玩家站著不動，約 2～5 分鐘）
    if (process.env.FULL) { await until('整場打完', `!!document.querySelector('#mr-panel [data-close]')`, 600000); console.log('整場打完：' + await ev(`__gym.vm.sc.join('：')`)); }
    else await ev(`(() => { const V = __gym.vm; V.sc[0] = V.to - 1; V.sc[1] = 3; V.phase = 'rally'; V.touch = { team: 0, n: 1, last: 'me' }; __gym.vmPoint(0, '球落地', 'land'); })()`);
    for (let i = 0; i < 400 && !await ev(`!!document.querySelector('#mr-panel [data-close]') && !document.getElementById('mr-panel').hidden`); i++) { await ev(`for (let i = 0; i < 3; i++) __gym.step(0.05)`); await sl(50); }
    const end = await ev(`({ btn: document.querySelector('#mr-panel [data-close]')?.textContent, reward: document.querySelector('#mr-panel [data-reward]')?.textContent, done: localStorage.getItem('vb.trial.done'), like: document.querySelectorAll('#mr-panel [data-like], #mr-panel [data-friend]').length })`);
    await sl(SHOT ? 1500 : 300); await shot('4-結算');
    assert.deepEqual(end, { btn: '登入後繼續打', reward: '登入後就能累積經驗和金幣', done: '1', like: 0 });
    const wrote = outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u));
    assert.deepEqual(wrote, [], '體驗場不能連資料庫、台北、大廳');
    assert.deepEqual(errs, [], '體驗場有網頁錯誤');
    ok('體驗場開得起來、打得完，沒有連資料庫也沒有連伺服器');
    await ev(`document.querySelector('#mr-panel [data-close]').click()`);
    await until('結算後到登入畫面', LOGIN); await sl(300); await shot('5-登入');
    ok('結算按「登入後繼續打」到登入畫面');

    // ---- 2. 體驗過了
    await go('index.html'); await until('開始畫面', INTRO); await ev(`document.getElementById('start').click()`); await until('再按開始要登入', LOGIN);
    await go('gym.html?site=bs-shenjing&trial=1'); await until('直接開體驗場網址要登入', LOGIN);
    ok('體驗過：再按開始、重新整理、直接開網址都要登入');

    // ---- 3. 沒登入改網址
    for (const q of ['practice=1', 'trial=1&practice=1']) { await fresh(); await go('gym.html?site=bs-shenjing&' + q); await until(q + ' 要登入', LOGIN); }
    await fresh();   // 其他組合直接問守門的規則（每種都真的開一次比賽頁太慢）；第二個參數 false＝照正式站的規則
    const gate = await ev(`import('/js/guest-trial.js').then((m) => ['trial=1', 'trial=1&mode=6v6', 'trial=1&ranked=1&room=abc', 'trial=1&room=abc', 'trial=1&trial=1', 'trial=2', 'trial=1&tutorial=1', 'trial=1&map=beach', 'trial=1&lobby=1', 'trial=1&watch=1', 'trial=1&cup=3', 'trial=1&debug', 'trial=1&dev', 'x=1', ''].filter((q) => m.trialAllowed('?site=bs-shenjing&' + q, false)))`);
    assert.deepEqual(gate, ['trial=1'], '只有剛剛好是體驗場的網址才放行');
    await fresh(); await go('gym.html?site=bs-shenjing&trial=1&room=AB12&mode=2v2&host=1'); await until('房間網址要登入', LOGIN);
    assert.equal(JSON.parse(await ev(`sessionStorage.getItem('vb.afterLogin')`)).q, 'site=bs-shenjing&room=AB12&mode=2v2', '房間代碼要留著');
    await fresh(); await go('index.html?party=PQRS'); await until('開始畫面', INTRO); await ev(`document.getElementById('start').click()`); await until('組隊連結要登入', LOGIN);
    assert.equal(await ev(`new URLSearchParams(location.search).get('party')`), 'PQRS', '組隊代碼要留著');
    await fresh({ 'vb.account.owner': 'u1' }); await go('index.html'); await until('開始畫面', INTRO); await ev(`document.getElementById('start').click()`); await until('登入過的裝置要登入', LOGIN);
    await fresh(); await go('index.html'); await until('登入入口', `document.getElementById('ts-login')`); await ev(`document.getElementById('ts-login').click()`); await until('登入入口開登入畫面', LOGIN);
    ok('沒登入改網址進不了別的模式；房間、組隊代碼還在；老玩家直接到登入');

    // ---- 4. 已經登入（假的登入資料，外面網路是擋掉的）
    const uid = '11111111-2222-4333-8444-555555555555', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 86400;
    const ref = fs.readFileSync(path.join(root, 'js/auth-config.js'), 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase/)[1];
    const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 't@example.com', identities: [{ provider: 'google', id: '1', user_id: uid }], app_metadata: { provider: 'google' }, user_metadata: {} };
    const login = { [`sb-${ref}-auth-token`]: JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp, role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'r', user }), 'vb.account.owner': uid };
    await fresh(login); await go('index.html'); await until('開始畫面', INTRO); await until('登入的人看得到自己的名字', `!document.getElementById('intro-account').hidden`);
    assert.equal(await ev(`!!document.getElementById('ts-login')`), false, '登入的人不該看到登入入口');
    outside = []; await ev(`document.getElementById('start').click()`); await sl(3000);
    assert(await ev(`location.pathname.endsWith('/index.html') && !document.querySelector('.acct-google')`), '登入的人按開始要照舊進大廳流程');
    assert(outside.some((u) => /supabase.*profiles/.test(u)), '登入的人照舊讀自己的帳號');
    await go('gym.html?site=bs-shenjing&trial=1'); await until('登入的人開體驗場網址要回大廳', `location.pathname.endsWith('/index.html') && location.hash === '#lobby'`);
    await go('gym.html?site=bs-shenjing&practice=1&debug' + PWA); await until('登入的人練習照樣進得去', `location.pathname.endsWith('/gym.html') && window.__siteId`, 90000);
    ok('已登入的人流程不變');
    console.log('PASS 沒登入先體驗一場 2 對 2');
  } finally {
    try { ws && ws.close(); } catch (_) { /* 已關 */ }
    if (br) kill(br);
    server.close(); server.closeAllConnections?.();
    await sl(400); for (const d of profs) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) { /* 檔案還被占著就留著 */ }
  }
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
