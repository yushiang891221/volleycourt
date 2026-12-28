'use strict';
// 12-24 訪客在大廳按「快速 2 對 2」的等待畫面（js/guest-wait.js）：真的伺服器＋無畫面瀏覽器
//   0. 現在的樣子（js/guest-wait.js 的 GUEST_MATCH 關著）：按了直接跟電腦打，不連台北、等待畫面一下都不出現。1～4 是自己把開關打開來測，以後要開才知道沒壞
//   1. 倒數、名字、返回（不再排隊、可以再按）、Esc
//   2. 「跟電腦打」、15 秒沒人、維修 → 去自己這台跟電腦打；第一場還沒打過 → 不排隊直接去（那場有教學）
//   3. 來了另一個訪客 → 進同一間訪客房，座位的票不在網址裡
//   4. FULL=1：兩個瀏覽器視窗都從大廳排隊，一路打到結算，再按「再打一場」又遇到（要用顯示卡，約 4 分鐘，本機才跑）
// 用法：node tests/verify-guest-wait.cjs（SHOT=資料夾 拍照；GPU=1 用顯示卡）。會開瀏覽器，本機要先拿 交接\重工作.lock
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', FULL = !!process.env.FULL, LOG = SHOT && path.join(SHOT, 'server.log');
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] }));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp4': 'video/mp4' };
const RT = 19950 + Math.floor(Math.random() * 40), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-wait-'));
let open = false;   // 訪客配對的開關：false＝照原檔（關著），true＝送出去的 js/guest-wait.js 改成開
const web = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  if (u === '/api/rt-config') { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ cf: `ws://127.0.0.1:${RT}`, prefer: 'cf', servers: [{ id: 'tw', name: '台北', url: `ws://127.0.0.1:${RT}` }] })); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u)); if (!f.startsWith(root) || u.startsWith('/api/')) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; }
    if (open && u === '/js/guest-wait.js') { const t = String(d); d = t.replace(/GUEST_MATCH = (true|false);/, 'GUEST_MATCH = true;'); if (!d.includes('GUEST_MATCH = true;')) throw new Error('js/guest-wait.js 找不到開關 GUEST_MATCH'); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
let rt = null, out = '';
const maint = (at) => fs.writeFileSync(path.join(dir, 'maint.json'), JSON.stringify({ at }));
const startRt = async () => {
  fs.writeFileSync(path.join(dir, 'lobby.json'), JSON.stringify({ next: 101, rooms: [], chats: [] })); fs.writeFileSync(path.join(dir, 'guest.json'), '{ "on": true, "perIp": 50, "skipBusy": true }'); out = '';
  rt = spawn(process.execPath, [path.join(root, 'server/rt/server.mjs')], { env: { ...process.env, PORT: String(RT), LOBBY_FILE: path.join(dir, 'lobby.json'), GUEST_FILE: path.join(dir, 'guest.json'), MAINT_FILE: path.join(dir, 'maint.json'), SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const got = (b) => { out += b; if (LOG) fs.appendFileSync(LOG, new Date().toISOString().slice(14, 23) + ' ' + b); }; rt.stdout.on('data', got); rt.stderr.on('data', got); for (const t = Date.now(); !/listening/.test(out);) { assert(Date.now() - t < 20000, '伺服器沒開 ' + out); await sl(50); }
};
const people = async () => (await (await fetch(`http://127.0.0.1:${RT}/status`)).json()).guests.people;
const guest = () => new Promise((r, j) => { const w = new WS(`ws://127.0.0.1:${RT}/guest?id=t`, ['volleycourt', 'guest'], { origin: 'http://localhost', headers: { 'x-forwarded-for': '10.2.0.1' } }); w.got = []; w.on('message', (b) => { const s = String(b); if (s[0] === '{') w.got.push(JSON.parse(s)); }); w.once('open', () => r(w)); w.once('error', j); });

(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); await startRt();
  const base = `http://127.0.0.1:${web.address().port}/`, prof = path.join(dir, 'prof'); let br = null; const tabs = [];
  try {
    br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ...(process.env.GPU || FULL ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
    if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
    let port = 0, url = ''; for (const t0 = Date.now(); !url && Date.now() - t0 < 45000;) { await sl(250); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); url = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch (_) { /* 還沒好 */ } }
    assert(url, '無畫面瀏覽器沒開起來');
    const link = async (u) => {
      const ws = new WebSocket(u), pend = new Map(), T = { errs: [], log: [], net: [] }; let id = 0; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') T.errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0].slice(0, 200)); else if (d.method === 'Network.webSocketCreated') T.net.push('連線 ' + d.params.url); else if (d.method === 'Network.requestWillBeSent') { if (/\/api\/rt-/.test(d.params.request.url)) T.net.push('問伺服器在哪 ' + d.params.request.url); } else if (d.method === 'Runtime.consoleAPICalled') T.log.push(new Date().toISOString().slice(14, 23) + ' ' + d.params.args.map((x) => x.value ?? x.description ?? '').join(' ').slice(0, 300)); else if (d.method === 'Page.javascriptDialogOpening') T.send('Page.handleJavaScriptDialog', { accept: true }); };
      T.send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => { pend.delete(i); j(new Error('瀏覽器 60 秒沒回應：' + method)); }, 60000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
      T.ev = async (expression) => { const r = await T.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
      T.until = async (what, x, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { let v; try { v = await T.ev(x); } catch (_) { /* 換頁中 */ } if (v) return v; await sl(150); } throw new Error(`等不到：${what}　${JSON.stringify(await T.ev(`({ url: location.href, box: document.getElementById('guest-wait')?.innerText, sc: window.__gym?.vm?.sc })`).catch(() => ''))}　${T.errs.join('｜')}　${out.slice(-300)}`); };
      T.shot = async (n) => { if (!SHOT) return; const r = await T.send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
      return T;
    };
    const top = await link(url);
    // 每個人一個獨立的瀏覽器資料（像兩台電腦）
    const person = async () => {
      const ctx = (await top.send('Target.createBrowserContext')).result.browserContextId, tid = (await top.send('Target.createTarget', { url: 'about:blank', browserContextId: ctx, width: 1280, height: 720, newWindow: true })).result.targetId;
      const T = await link(`ws://127.0.0.1:${port}/devtools/page/${tid}`); tabs.push(T); await T.send('Runtime.enable'); await T.send('Page.enable'); await T.send('Network.enable');
      // 進大廳：第一場打過了、沒登入
      T.lobby = async (done = true) => { await T.send('Page.navigate', { url: base + 'privacy.html' }); await T.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`); await T.ev(`sessionStorage.clear(); ${done ? `localStorage.setItem('vb.trial.done', '1')` : `localStorage.removeItem('vb.trial.done')`}`); T.errs = [];
        await T.send('Page.navigate', { url: base + 'index.html?pwa=skip#lobby' }); await T.until('訪客的大廳', `window.VBIntro?.entered && window.VBGuest?.on`, 60000); };
      T.press = async () => { const b = `[...document.querySelectorAll('.l2-card[data-k=quick], [data-gquick]')].find((x) => x.getClientRects().length)`; await T.until('大廳的快速 2 對 2 按鈕', `!!${b}`); await T.ev(b + '.click()'); };
      T.open = async () => { await T.press(); await T.until('等待畫面', `document.getElementById('guest-wait')?.open && document.querySelector('#guest-wait .gw-n').textContent`); };
      return T;
    };
    const A = await person(), BOX = `document.getElementById('guest-wait')`, bots = `location.pathname.endsWith('/gym.html') && location.search === '?site=bs-shenjing&trial=1'`;
    const fit = `(() => { const d = ${BOX}, r = d.getBoundingClientRect(), n = d.querySelectorAll('p, button'); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && d.scrollHeight <= d.clientHeight + 1 && [...n].every((x) => x.scrollWidth <= x.clientWidth + 1); })()`;
    if (process.env.FULL !== 'only') {
    // ---- 0. 開關關著（使用者 12-24「都先只跟電腦好了」）：第一場打過的人按了也直接進場
    if (/GUEST_MATCH = false;/.test(fs.readFileSync(path.join(root, 'js/guest-wait.js'), 'utf8'))) {
      await A.lobby(); await A.ev(`new MutationObserver(() => { if (${BOX}) sessionStorage.setItem('saw', '1'); }).observe(document.documentElement, { childList: true, subtree: true })`);
      A.net.length = 0; const t = Date.now(); await A.press(); await A.until('關著：直接跟電腦打', bots, 10000); const ms = Date.now() - t; await A.until('比賽頁開起來', `document.readyState === 'complete'`, 60000); await sl(2000);
      assert.equal(await A.ev(`sessionStorage.getItem('saw')`), null, '關著：等待畫面不能出現'); assert.deepEqual(A.net, [], '關著：不能連台北，也不用問伺服器在哪'); assert.equal(await people(), 0); assert.deepEqual(A.errs, []); ok(`開關關著：${(ms / 1000).toFixed(1)} 秒直接跟電腦打，沒有任何連線、沒有等待畫面`);
    }
    }
    open = true;
    if (process.env.FULL !== 'only') {
    // ---- 1. 倒數、返回
    await A.lobby(); await A.press(); await A.until('等待畫面', `${BOX}?.open`); await A.until('排進去了', `+document.querySelector('#guest-wait .gw-n').textContent < 15`); await sl(400);
    assert.equal(await people(), 1); assert.match(await A.ev(`document.querySelector('.gw-me').textContent`), /^訪客\d{4}$/); assert.equal(await A.ev(`document.querySelector('.gw-me').textContent === VBGuest.name`), true, '號碼跟大廳一樣');
    assert(await A.ev(fit), '電腦：視窗要整個看得到'); await A.shot('1-電腦等待');
    await A.press(); assert.equal(await A.ev(`document.querySelectorAll('#guest-wait').length`), 1, '再按一次不會有兩個');
    await A.ev(`document.querySelector('#guest-wait .back').click()`); await A.until('關掉', `!${BOX}`); for (let i = 0; i < 40 && await people(); i++) await sl(50); assert.equal(await people(), 0, '返回後不再排隊');
    await A.open(); await A.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await A.until('Esc 關掉', `!${BOX}`); assert(await A.ev(`location.pathname.endsWith('/index.html')`)); assert.deepEqual(A.errs, []); ok('按大廳的按鈕：倒數、返回、Esc');
    if (SHOT) { await A.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await A.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81' });
      for (const [w, h] of [[844, 390], [667, 330]]) { await A.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await A.lobby(); await A.open(); await sl(1200); await A.shot(`2-手機${w}`); assert(await A.ev(fit), `手機 ${w}×${h}：視窗要整個看得到`); }
      await A.send('Emulation.clearDeviceMetricsOverride'); await A.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await A.send('Emulation.setUserAgentOverride', { userAgent: '' }); ok('手機大小'); }
    // ---- 2. 跟電腦打的幾種
    await A.lobby(); await A.open(); await A.ev(`document.querySelector('#guest-wait button.go').click()`); await A.until('按了跟電腦打', bots); ok('按「跟電腦打」');
    await A.lobby(); await A.open(); const t0 = Date.now(); await A.until('15 秒沒人', bots, 22000); assert(Date.now() - t0 > 12000, '太早放棄'); assert(A.net.some((x) => /\/guest\?/.test(x)), '開著時應該看得到排隊的連線（看不到＝上面「沒有任何連線」是白測的）'); ok(`沒湊到人：${((Date.now() - t0) / 1000).toFixed(0)} 秒後跟電腦打`);
    await A.lobby(false); await A.press(); await A.until('第一場不排隊', bots); assert.equal(await people(), 0); ok('第一場直接去教學那場');
    // ---- 3. 配到人
    await A.lobby(); await A.open(); const w = await guest(); await A.until('進訪客房', `location.pathname.endsWith('/gym.html') && /^\\?site=bs-shenjing&trial=1&gr=G[0-9A-F]{20}$/.test(location.search)`);
    const mine = JSON.parse(await A.ev(`sessionStorage.getItem('vb.guest')`)), other = w.got.find((m) => m.k === 'gq-found'); assert.equal(mine.room, other.room); assert.notEqual(mine.me, other.me); assert(!(await A.ev('location.href')).includes(mine.key), '票不能在網址'); w.close(); ok('配到人，兩個進同一間');
    }
    if (FULL) {
      const B = await person(); await Promise.all([A.lobby(), B.lobby()]); await A.open(); await sl(1500); await B.press();   // 一按就配到，等待畫面可能一閃就換頁
      
      for (const T of [A, B]) { await T.until('換到比賽頁', `/gr=G/.test(location.search)`); await T.ev(`location.replace(location.href + '&debug')`); }   // debug 才看得到比賽內部；座位的票在分頁裡，換頁還是同一個座位
      const IN = `/gr=G/.test(location.search) && window.__gym?.vm?.on && document.getElementById('game-loading').hidden && __gym.vm.hostId === 'srv'`; await Promise.all([A.until('甲進場', IN, 150000), B.until('乙進場', IN, 150000)]); await sl(1500); await A.shot('4-甲進場'); await B.shot('4-乙進場');
      const who = (T) => T.ev(`(() => { const V = __gym.vm; return { room: new URLSearchParams(location.search).get('gr'), me: __gym.net.me, team: V.team.findIndex((t) => t.includes(__gym.net.me)), to: V.to }; })()`), a = await who(A), b = await who(B);
      assert.equal(a.room, b.room); assert.notEqual(a.team, b.team, '兩個訪客是對手'); assert.equal(a.to, 5);
      const over = `__gym.vm.phase === 'over' && document.querySelector('#mr-panel [data-close]') && __gym.vm.sc.join(':')`, same = (T) => T.ev(`__gym.vm.hostId === 'srv' && __gym.net.on && /訪客\\d{4}/.test(document.getElementById('mr-panel').textContent)`), lag = `(() => { let t = performance.now(); window.__lag = []; const f = () => { const n = performance.now(); if (n - t > 700) window.__lag.push(Math.round(n - t)); t = n; const V = __gym.vm, at = V.hostId === 'srv' && V.phase !== 'over' && V.wire?.rxAt; if (at && n - at > 1000 && at !== window.__rx) { window.__rx = at; console.log('[檢查] 超過 1 秒沒收到比賽資料，最後一次在', new Date(performance.timeOrigin + at).toISOString().slice(14, 23), '比分', V.sc.join(':')); } if (V.hostId !== window.__host) { console.log('[檢查] 裁判', window.__host, '→', V.hostId); window.__host = V.hostId; } requestAnimationFrame(f); }; f(); })()`; await A.ev(lag); await B.ev(lag); const s = await Promise.all([A.until('甲打完', over, 300000), B.until('乙打完', over, 300000)]); const lags = await Promise.all([A.ev('__lag'), B.ev('__lag')]); console.log('  畫面停頓超過 0.7 秒：甲', lags[0], '乙', lags[1]); if (SHOT) fs.writeFileSync(path.join(SHOT, 'pages.log'), '甲\n' + A.log.join('\n') + '\n乙\n' + B.log.join('\n'));
      assert.deepEqual([await same(A), await same(B)], [true, true], '打到一半斷線，各自改跟電腦打了（要從頭到尾都是伺服器那一場，結算看得到對方）'); assert.equal(s[0], s[1], '兩邊比分一樣'); assert(Math.max(...s[0].split(':').map(Number)) >= 5, '先到 5 分（平手要贏 2 分）'); await sl(1500); await A.shot('5-甲結算'); await B.shot('5-乙結算');
      assert.deepEqual([...A.errs, ...B.errs], [], '網頁錯誤'); ok('兩個訪客從大廳排隊打到完：' + s[0]);
      // 結算按「再打一場」：在結算上開同一個等待畫面；返回＝回到結算；兩個都按＝再遇到對方，進新的一間
      const again = `[...document.querySelectorAll('#mr-panel .mr-go, #mr-panel .mr-leave')].find((b) => b.textContent === '再打一場').click()`, room1 = a.room, base = await people(); A.errs.length = B.errs.length = 0;   // base：打完還連在剛剛那間的人
      await A.ev(again); await A.until('結算上的等待畫面', `${BOX}?.open && +document.querySelector('#guest-wait .gw-n').textContent < 15`); assert(await A.ev(fit), '結算上的等待畫面要整個看得到'); await A.shot('6-再打一場');
      await A.ev(`document.querySelector('#guest-wait .back').click()`); await A.until('返回後還在結算', `!${BOX} && !!document.querySelector('#mr-panel [data-close]')?.getClientRects().length`); for (let i = 0; i < 40 && await people() > base; i++) await sl(50); assert(await people() <= base, '返回後不再排隊');
      await A.ev(again); await A.until('甲又在排', `${BOX}?.open`); await B.ev(again); const NEW = `/gr=G/.test(location.search) && !location.search.includes('${room1}') && document.getElementById('game-loading')?.hidden && new URLSearchParams(location.search).get('gr')`;
      const r2 = await Promise.all([A.until('甲第二場', NEW, 150000), B.until('乙第二場', NEW, 150000)]); assert.equal(r2[0], r2[1], '再打一場又遇到，要在同一間'); await sl(1500); await A.shot('7-第二場'); assert.deepEqual([...A.errs, ...B.errs], [], '再打一場：網頁錯誤');
      ok('結算按「再打一場」：先找訪客、可以返回、兩個都按就再打一場');
    }
    // ---- 維修：排到一半鎖住也要改跟電腦打（伺服器 15 秒內讀到設定檔，所以重開一次讓它馬上生效）
    kill(rt); maint(new Date(Date.now() + 10 * 60e3).toISOString()); await startRt(); await A.lobby(); const t1 = Date.now(); await A.press(); await A.until('維修中：跟電腦打', bots, 10000); assert.equal(await people(), 0); ok(`維修中 ${((Date.now() - t1) / 1000).toFixed(1)} 秒改跟電腦打`);
    kill(rt); await A.lobby(); await A.press(); await A.until('伺服器沒開：跟電腦打', bots, 12000); ok('連不上改跟電腦打');
    console.log('verify-guest-wait：通過');
  } finally { if (br) kill(br); if (rt) kill(rt); web.close(); await sl(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 檔案還沒放開 */ } }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
