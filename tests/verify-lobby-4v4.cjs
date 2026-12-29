'use strict';
// 12-28 使用者「還是只做4VS4的一般模式」「就是不是積分但也是用匹配的方式」「沒人就補電腦」：大廳的「4 對 4」
//   1. 一進大廳就有，不等台北連上（12-29）；台北說關掉（state 的 c4）才收起來；訪客沒有
//      還沒連上就按開始配對：寫「連線中」、可以取消，連上自動繼續（PART=net：第一次來、公告開著、重新整理、網路慢 5 秒）
//   2. 左邊五條放得下，字不出框、不擋到聊天；點積分賽、練習滑出來的那層也還在畫面裡
//   3. 按了直接到隊伍畫面：四格、寫「一般模式」、看不到分數段位護盾；開始配對送 4v4；隊長可以在 2 對 2／4 對 4／6 對 6 之間換
//   4. 不記住 4 對 4：下次進來還是 2 對 2；揪團卡、邀請寫對
//   用法：node tests/verify-lobby-4v4.cjs   （SHOT=資料夾 順便拍照；PART=pc／phone／net 只跑一段）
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
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
const swap = (d, a, b) => { const t = d.toString('utf8'); assert.equal(t.split(a).length, 2, '找不到要換的：' + a); return Buffer.from(t.replace(a, b.replace('$&', () => a))); };
const server = http.createServer(async (q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (u === '/api/rt-config') { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"cf":"ws://127.0.0.1:9/lobby"}'); return; }
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  if (path.extname(f) === '.mp3') h['content-type'] = 'audio/mpeg';
  // 假裝有登入的人：不連帳號，只跳過開始畫面的登入和捏臉
  if (u === '/js/account-flow.js') d = swap(d, "export async function accountGate({ login = false } = {}) {", "$&if (localStorage.getItem('test.in')) return 'account';");
  if (u === '/js/intro.js') d = swap(d, 'account && needsCreator()', 'false');
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  h['content-length'] = d.length; r.writeHead(code, h);
  r.end(d);
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function browser(policy, fn) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-top-')); let br = null, ws = null;
  try {
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', `--autoplay-policy=${policy}`,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
    let tg = null;
    for (let n = 0; n < 3 && !tg; n++) {
      br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true });
      if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
      for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
      if (!tg) kill(br);
    }
    assert(tg, '無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0]); };
    const send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => j(new Error('瀏覽器 60 秒沒回應：' + method)), 60000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: false }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, x, ms = 20000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(x)) return; } catch (_) { /* 正在換頁 */ } await sl(60); } throw new Error('等不到：' + what); };
    const at = (sel) => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    const click = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const tap = async ([x, y]) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });
    await fn({ send, ev, until, at, click, tap, shot, errs });
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* 留給系統清 */ } }
}

const REF = fs.readFileSync(path.join(root, 'js/auth-config.js'), 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase/)[1], EXP = Math.floor(Date.now() / 1000) + 86400;
const jwt = (id) => [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp: EXP, role: 'authenticated' }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.sig';
const session = (id) => JSON.stringify({ access_token: jwt(id), token_type: 'bearer', expires_in: 86400, expires_at: EXP, refresh_token: 'r', user: { id, aud: 'authenticated', role: 'authenticated', identities: [{ provider: 'google', id: '1', user_id: id }], app_metadata: { provider: 'google' }, user_metadata: {} } });

const log = (m) => console.log('  過 ' + m), PART = process.env.PART || '';
const ME = '00000000-0000-4000-8000-000000000001';
const NET = !PART || PART === 'net';
const SIZES = [['電腦', 1280, 720], ['矮電腦', 1366, 640], ['手機', 844, 390], ['小手機', 667, 375], ['平板', 1180, 820, true]].filter(([, w, , t]) => !PART || (PART === 'phone') === (w < 1000 || !!t));
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  await browser('no-user-gesture-required', async (b) => {
    const size = async (width, height, tab) => { const phone = width < 1000 || !!tab; await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone, ...(phone ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: phone }); };
    // 玩家從網路載到的字型（Noto Sans TC）這台沒有的話，字寬不準：擠不擠只記下來、不擋（GitHub）；本機有字型，照樣擋
    const REAL = !!process.env.WIDE || await b.ev(`(() => { const c = document.createElement('canvas').getContext('2d'), w = (f) => { c.font = '700 40px ' + f; return c.measureText('Find players').width; }; return Math.abs(w("'Noto Sans TC', monospace") - w('monospace')) > 1; })()`); if (!REAL) log('這台沒有 Noto Sans TC：放不放得下只記錄');
    const room = (got, what) => { if (got.length && !REAL) return log('（字型不同，只記錄）' + what + ' ' + JSON.stringify(got)); assert.deepEqual(got, [], what); };
    const enter = async (lang, login = true) => {
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('vb.mp.name', '小太陽'); localStorage.setItem('po.lang', '${lang}'); sessionStorage.setItem('vb.pwa.skip', '1')`);
      if (login) await b.ev(`localStorage.setItem('test.in', '1'); localStorage.setItem('vb.account.owner', '${ME}'); localStorage.setItem('sb-${REF}-auth-token', ${JSON.stringify(session(ME))})`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`); await sl(400);
      await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me .l2-name')`); await sl(600);
      if (process.env.WIDE) await b.ev(`(async () => { const s = document.createElement('style'); s.textContent = "@font-face{font-family:'Noto Sans TC';src:local('Verdana Bold'),local('DejaVu Sans Bold');font-weight:100 900}"; document.head.append(s); await document.fonts.load("700 16px 'Noto Sans TC'"); })()`);   // WIDE=1 用比較寬的字量（GitHub 那台沒有 Noto Sans TC）
      await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
    };
    // 台北送來的 state：旗標先記下、再畫房間列表（跟 js/lobby.js 同樣的順序）
    const c4 = (on) => b.ev(`(() => { Object.defineProperty(VBPartyBridge, 'ready', { configurable: true, get: () => true, set() {} }); VBPartyBridge.c4 = ${on}; dispatchEvent(new CustomEvent('vb-rooms', { detail: { rooms: [], connected: true } })); })()`);
    const cards = () => b.ev(`[...document.querySelectorAll('.l2-modes .l2-card')].map((e) => e.dataset.k)`);
    const click = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)}).click()`), text = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)}).innerText`);
    const seg = (k) => `.l2-sg button[data-m="${k}"]`, up = (sel) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.checkVisibility(); })()`);
    // 站位表（js/four-guide.js）用真的檔：12-28 大廳的 dialog 樣式、手機縮放會把它弄到超出畫面，單獨開看不出來
    const guide = () => b.ev(`(() => { const g = document.getElementById('four-guide'); return !!g && !g.hidden; })()`), guideOff = () => b.ev(`document.querySelector('#four-guide .fg-x').click()`);
    const guideFits = async (what) => room(await b.ev(`(async () => { const G = document.getElementById('four-guide'), R = G.querySelector('.fg').getBoundingClientRect(), bad = [], T = G.querySelectorAll('.fg-tabs button'), box = (e) => e.getBoundingClientRect();
      if (R.left < 0 || R.top < 0 || R.right > innerWidth || R.bottom > innerHeight) bad.push('超出畫面'); if (G.querySelector('.fg-b button').checkVisibility()) bad.push('第一張有上一張');
      for (let i = 0; i < 3; i++) { T[i].click(); await new Promise((r) => setTimeout(r, 60)); const say = (t) => bad.push(i + 1 + ' ' + t);
        for (const e of G.querySelectorAll('.fg-tabs, .fg-h, .fg-l div, .fg-tip, .fg-b button, svg')) { if (!e.checkVisibility()) continue; const q = box(e); if (q.left < R.left - 1 || q.right > R.right + 1 || q.top < R.top - 1 || q.bottom > R.bottom + 1) say('出框 ' + e.textContent.slice(0, 8)); }
        for (const e of T) if (e.scrollWidth > e.offsetWidth + 1) say('分頁字放不下 ' + e.textContent);
        const S = box(G.querySelector('svg')), L = [...G.querySelectorAll('svg text')].map((e) => [e.textContent, box(e)]);
        L.forEach(([t, q], a) => { if (q.left < S.left - 1 || q.right > S.right + 1) say('字出圖 ' + t); for (const [u, w] of L.slice(a + 1)) if (Math.min(q.right, w.right) - Math.max(q.left, w.left) > 2 && Math.min(q.bottom, w.bottom) - Math.max(q.top, w.top) > q.height * .3) say('字疊字 ' + t + '／' + u); });
        for (const e of G.querySelectorAll('svg > path:not(.net)')) { const m = e.getScreenCTM(), n = e.getTotalLength(), hit = new Set(); for (let k = 0; k <= 80; k++) { const o = e.getPointAtLength(n * k / 80), x = o.x * m.a + m.e, y = o.y * m.d + m.f; for (const [t, q] of L) if (t.length > 1 && x > q.left && x < q.right && y > q.top + q.height * .18 && y < q.bottom - q.height * .18) hit.add(t); } for (const t of hit) say(e.classList[0] + ' 壓到 ' + t); } }
      T[0].click(); return bad; })()`), what + ' 站位表');
    // 看得到的東西都在畫面裡、字沒超出自己那條、左邊的卡片不壓到聊天
    const fits = async (what, sel) => {
      const bad = await b.ev(`(() => { const bad = [], C = document.querySelector('.l2-chat').getBoundingClientRect(); for (const e of document.querySelectorAll(${JSON.stringify(sel)})) { if (!e.checkVisibility({ opacityProperty: true })) continue; const r = e.getBoundingClientRect(), n = e.dataset.k || e.dataset.m || e.textContent;
        if (r.x < -1 || r.y < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push(n + ' 超出畫面 ' + [r.x, r.y, r.right, r.bottom].map(Math.round)); const w = r.height * .22; if (r.right - w * (1 - Math.max(0, C.top - r.top) / r.height) > C.left && r.bottom > C.top + 4) bad.push(n + ' 壓到聊天');
        for (const t of e.querySelectorAll('b, small')) { const q = t.getBoundingClientRect(); if (q.width && (q.right > r.right + 1 || q.bottom > r.bottom + 1 || q.top < r.top - 1)) bad.push(n + ' 字出框：' + t.textContent); } } return bad; })()`);
      room(bad, what);
    };
    if (NET) {   // 12-29 使用者「每次開遊戲進去 4 vs4 第一次載入都不會出現…關掉公告才出現」：走真的連線程式，只有 WebSocket 是假的
      await size(1280, 720);
      const fake = (ms, c4v) => `(() => { const Real = window.WebSocket; window.__sent = []; window.WebSocket = class extends EventTarget { static OPEN = 1; constructor(u, p) { super(); if (!String(p).startsWith('volleycourt')) return new Real(u, p); this.readyState = 0; setTimeout(() => { this.readyState = 1; window.__open = 1; this.onopen?.(); }, ${ms}); } close() { this.readyState = 3; this.onclose?.({ code: 1000 }); } say(m) { setTimeout(() => this.onmessage?.({ data: JSON.stringify(m) }), 60); } send(t) { if (t === 'ping') return this.onmessage?.({ data: 'pong' }); const m = JSON.parse(t); __sent.push(m); if (m.k === 'hello') this.say({ k: 'state', players: [], rooms: [], chats: [], dm: 1, lfg: 1, c4: ${c4v} }); if (m.k === 'party-sync') this.say({ k: 'party', id: null, members: [] }); if (m.k === 'mm-start') this.say({ k: 'mm-status', state: 'searching', mode: m.mode, seconds: 0, aiAt: 60 }); } }; })()`;
      let script = null; const net = async (ms, on) => { if (script) await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }); script = on === undefined ? null : (await b.send('Page.addScriptToEvaluateOnNewDocument', { source: fake(ms, on) })).result.identifier; };
      const start = async () => { await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`); await sl(400); await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me .l2-name')`); };
      const ALL = ['rank', 'four', 'room', 'cup', 'free'], mm = () => b.ev(`__sent.filter((m) => m.k === 'mm-start').map((m) => m.mode)`), closeAll = () => b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
      const fresh = async () => { await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`); await b.ev(`localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries({ 'vb.trial.done': '1', 'vb.guide.lobby': '1', 'vb.guide4': '1', 'vb.mp.name': '小太陽', 'po.lang': 'zh', 'test.in': '1', 'vb.account.owner': '${ME}' })) localStorage.setItem(k, v); sessionStorage.setItem('vb.pwa.skip', '1'); localStorage.setItem('sb-${REF}-auth-token', ${JSON.stringify(session(ME))})`); await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await start(); };
      // 第一次來：公告自己打開、台北 5 秒後才連上 → 公告還開著、關掉，都已經有 4 對 4，位置不動
      await net(5000, 1); await fresh(); await b.until('公告打開', `document.getElementById('lobby-news').open`, 8000);
      assert.equal(await b.ev(`!!window.__open`), false, '這時還沒連上台北'); assert.deepEqual(await cards(), ALL, '公告開著、還沒連上'); await closeAll(); await sl(700); assert.deepEqual(await cards(), ALL, '關掉公告');
      const where = () => b.ev(`JSON.stringify([...document.querySelectorAll('.l2-modes .l2-card')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.k, Math.round(r.x), Math.round(r.y)]; }))`), before = await where(); await b.shot('還沒連上_大廳');
      assert.equal(await b.ev(`!!window.__open`), false, '還沒連上就按'); await click('[data-k=four]'); await sl(500); await click('.l2-bar .l2-btn'); await sl(200); assert.equal(await text('.l2-mm-n'), '連線中…'); assert.deepEqual(await mm(), []); assert(await up('.l2-bar .l2-btn.gy'), '等連線時可以取消'); await b.shot('還沒連上_按了配對');
      await b.until('連上自動繼續', `__sent.some((m) => m.k === 'mm-start')`, 12000); await sl(900); assert.deepEqual(await mm(), ['4v4'], '只送一次'); assert.equal(await text('.l2-mm-n'), '4 對 4 配對中');
      // 重新整理（公告看過了）：一樣一開始就有，連上後位置不動；等連線時按取消就不會自己排
      await b.send('Page.reload'); await start(); await sl(700); await closeAll(); await sl(500); assert.equal(await b.ev(`!!window.__open`), false); assert.deepEqual(await cards(), ALL, '重新整理'); assert.equal(await where(), before, '位置一樣');
      await click('[data-k=four]'); await sl(400); await click('.l2-bar .l2-btn'); await sl(100); await b.ev(`[...document.querySelectorAll('.l2-bar .l2-btn')].find((e) => e.textContent === '取消配對').click()`); await sl(100); assert.equal(await up('.l2-mm-n'), false, '取消了'); await click('.l2-bar .l2-btn.red');
      await b.until('連上', `!!window.__open`, 12000); await sl(1200); assert.deepEqual(await mm(), [], '取消了就不會自己排'); assert.equal(await where(), before, '連上後位置不動');
      // 台北關掉 4 對 4：連上後拿掉，等著的也不送、說一聲
      await net(4000, 0); await fresh(); await closeAll(); await sl(300); await b.ev(`window.__t = []; { const n = VBPartyBridge.notify; VBPartyBridge.notify = (t) => { __t.push(t); return n?.(t); }; }`); await click('[data-k=four]'); await sl(300); await click('.l2-bar .l2-btn'); await b.until('連上', `!!window.__open`, 12000); await sl(1000);
      assert.deepEqual(await cards(), ['rank', 'room', 'cup', 'free'], '台北說關掉才拿掉'); assert.deepEqual(await mm(), []); assert.deepEqual(await b.ev(`__t`), ['4 對 4 暫時沒開']); assert.equal(await b.ev(`document.getElementById('l2').classList.contains('teaming')`), false, '回到左邊');
      await net(); log('第一次來、公告開著、重新整理、慢 5 秒、關掉'); if (PART) { assert.deepEqual(b.errs, [], '畫面有錯誤'); return; }
    }
    for (const [name, w, h, tab] of SIZES) {
      await size(w, h, tab);
      for (const lang of name === '電腦' || name === '小手機' ? ['zh', 'en', 'ja'] : ['zh']) {
        const at = `${name}_${lang}`; await enter(lang);
        assert.deepEqual(await cards(), ['rank', 'four', 'room', 'cup', 'free'], at + ' 台北還沒連上也要有'); await b.ev(`(() => { const l = document.createElement('button'); l.id = 'lfg-post'; l.textContent = '揪團'; document.getElementById('chat').append(l); })()`); await c4(true); await sl(500);
        assert.deepEqual(await cards(), ['rank', 'four', 'room', 'cup', 'free'], at); if (lang === 'zh') { assert.equal(await text('[data-k=four] small'), '一般模式'); assert.equal(await b.ev(`document.body.textContent.includes('不算積分')`), false); } await fits(at + ' 首頁', '.l2-modes .l2-card'); await b.shot(at + '_1首頁');
        if (lang === 'zh' && !process.env.BAR) {
          await click('[data-k=rank]'); await sl(600); await fits(at + ' 積分賽', '.l2-modes [data-k=rank], .l2-rank .l2-card'); await b.shot(at + '_2積分賽'); await click('.l2-rank [data-k="6v6"]'); await sl(500); await fits(at + ' 積分賽 6 對 6', '.l2-modes [data-k=rank], .l2-rank .l2-card, .l2-gob .l2-btn'); await click('[data-k=rank]'); await sl(500);
          await click('[data-k=free]'); await sl(700); await fits(at + ' 練習', '.l2-modes [data-k=free], .l2-prac .l2-card'); await b.shot(at + '_3練習'); await click('[data-k=free]'); await sl(500);
        }
        await click('[data-k=four]'); await sl(900); assert.equal(await b.ev(`PlayOneLobby.getMode()`), '4v4'); assert.equal(await b.ev(`document.querySelectorAll('.l2-squad .l2-m').length`), 4, at + ' 四格');
        assert(await up('.l2-4t small'), at + ' 看得到一般模式'); assert.equal(await up('.l2-sg'), false, at + ' 4 對 4 不出現積分賽那排'); assert.equal(await up('.l2-sw'), false, at + ' 自己一個人不用換模式，退出就好'); if (lang === 'zh') assert.equal((await text('.l2-4t')).replace(/\s+/g, ''), '4對4一般模式');
        await b.shot(at + '_4隊伍'); assert(await up('.l2-bar #lfg-post'), at + ' 揪團要在下面那排'); assert.equal(await up('.l2-gd'), false, at + ' 沒在排不放站位表'); await fits(at + ' 隊伍', '.l2-squad .l2-m, .l2-bar .l2-btn, .l2-4t');
        const row = async (what) => { const o = await b.ev(`(() => { const r = [...document.querySelectorAll('.l2-bar > *')].filter((e) => e.checkVisibility() && e.offsetWidth).map((e) => [e.textContent, e.getBoundingClientRect()]); return r.filter((x, i) => i && x[1].left < r[i - 1][1].right - 1).map((x) => x[0]).concat(r.at(-1)[1].right > document.querySelector('.l2-chat').getBoundingClientRect().left + 1 ? ['最右邊那顆壓到聊天'] : []); })()`); room(o, at + what); }; await row(' 下面那排'); await b.shot(at + '_4隊伍');
        // 有隊伍的隊長：4 對 4、積分賽兩種畫面都多一顆「換模式」，放得下；按了左邊只有兩種模式＋返回
        const party = (m, n = 2) => b.ev(`(() => { PlayOneLobby.setPartyInfo({ id: 'p1', mode: '${m}' }); PlayOneLobby.setParty(Array.from({ length: ${n} }, (_, i) => ({ id: 'm' + i, name: '隊友' + i, isLeader: !i, rating: 1000, placed: 10 }))); })()`);
        await party('4v4'); await sl(400); assert(await up('.l2-sw'), at + ' 隊長看得到換模式'); await row(' 4 對 4 有隊伍'); await b.shot(at + '_6有隊伍4對4');
        await party('6v6'); await sl(400); assert.deepEqual(await b.ev(`[...document.querySelectorAll('.l2-sg button')].map((e) => e.dataset.m)`), ['2v2', '6v6'], at + ' 積分賽只有兩種'); assert(await up('.l2-sg')); assert.equal(await up('.l2-4t'), false, at + ' 積分賽不寫 4 對 4'); await row(' 積分賽有隊伍'); await b.shot(at + '_7有隊伍積分賽');
        await click('.l2-sw'); await sl(900); assert.deepEqual(await cards(), ['rank', 'four', 'back'], at + ' 換模式'); await fits(at + ' 換模式', '.l2-modes .l2-card'); await b.shot(at + '_8換模式'); await click('[data-k=back]'); await sl(300); assert(await up('.l2-sw'), at + ' 返回隊伍'); assert.deepEqual(await cards(), ['rank', 'four', 'room', 'cup', 'free']);
        await b.ev(`PlayOneLobby.setPartyInfo({ id: null }); PlayOneLobby.setParty([])`); await click('.l2-bar .l2-btn.red'); await sl(300); await click('[data-k=four]'); await sl(700); await b.ev(`PlayOneLobby.setMatchState({ state: 'searching', mode: '4v4', seconds: 65, aiAt: 90 })`); await b.until(at + ' 站位表自動打開', `document.getElementById('four-guide')?.hidden === false`); await sl(300); await guideFits(at); await b.shot(at + '_站位表'); await guideOff(); assert(await up('.l2-gd'), at + ' 配對中有站位表'); await fits(at + ' 配對中', '.l2-bar .l2-btn'); await b.shot(at + '_5配對中'); await b.ev(`PlayOneLobby.setMatchState({ state: 'idle' }); localStorage.removeItem('test.seen'); window.__guide = 0`);
      }
    }
    log('左邊五條、積分賽、練習、隊伍畫面都放得下');
    // 有隊友：分數、段位、護盾都不寫；讚照舊
    await b.ev(`(() => { PlayOneLobby.setPartyInfo({ id: 'p1', mode: '4v4' }); PlayOneLobby.setParty([{ id: 'me', isLeader: true, rating: 1500, placed: 10, tier: '校隊', shields: 2, likes: 3 }, { id: 'a', name: '小魚', rating: 1310, placed: 10, tier: '高手', shields: 1, likes: 7 }]); })()`); await sl(300);
    const sq = await text('.l2-squad'); assert.match(sq, /小魚/); assert.match(sq, /7/); assert.doesNotMatch(sq, /分|定級|校隊|高手|1,?310|1,?500/, '4 對 4 不寫分數段位'); assert.equal(await b.ev(`document.querySelectorAll('.l2-squad .shield').length`), 0);
    await click('.l2-squad .l2-m:nth-child(2)'); assert.doesNotMatch(await text('.l2-mate'), /1,?310|高手/); await b.shot('隊友小卡');
    // 換模式：隊長按了送出去；積分賽的樣子照舊
    await b.ev(`window.__sent = []; PlayOneLobby.onMode = (m) => __sent.push(['mode', m]); PlayOneLobby.onStartMatch = (m) => __sent.push(['start', m])`);
    const info = (m) => b.ev(`PlayOneLobby.setPartyInfo({ id: 'p1', mode: '${m}' })`), toasts = () => b.ev(`window.__t || []`);
    await b.ev(`window.__t = []; { const n = VBPartyBridge.notify; VBPartyBridge.notify = (t) => { __t.push(t); return n?.(t); }; }`);
    await click('.l2-sw'); await sl(200); assert.equal(await b.ev(`document.getElementById('l2').classList.contains('teaming')`), false, '換模式：回到左邊'); await click('[data-k=rank]'); await sl(300); await click('.l2-rank [data-k="6v6"]'); await info('6v6'); await sl(300);
    assert(await up('.l2-sg'), '選好就回隊伍畫面'); assert.match(await text('.l2-squad'), /1,310/); assert.match(await text('.l2-squad'), /小魚/, '隊伍還在'); assert.equal(await b.ev(`document.querySelectorAll('.l2-squad .l2-m').length`), 6); assert.equal(await up('.l2-4t'), false, '積分賽時不寫一般模式'); assert.equal(await up('.l2-gd'), false, '積分賽沒有站位表');
    await click('.l2-sw'); await sl(200); await click('[data-k=four]'); await info('4v4'); await sl(200); assert(await up('.l2-4t')); await b.ev(`document.querySelector('.l2-bar .l2-btn').click()`); assert.deepEqual(await b.ev(`__sent`), [['mode', '6v6'], ['mode', '4v4'], ['start', '4v4']]);
    // 人數超過：寫清楚，不送出去、隊伍不散；隊員看到的跟著隊長換，自己不能換；換模式換到一半隊長換人：回到隊伍畫面
    const five = (lead, n = 5) => b.ev(`PlayOneLobby.setParty(Array.from({ length: ${n} }, (_, i) => ({ id: 'm' + i, name: '隊友' + i, isLeader: ${lead} ? !i : i === 1, rating: 1000, placed: 10 })))`);
    await info('6v6'); await five(true); await click('.l2-sw'); await sl(200); await click('[data-k=four]'); await sl(200); assert((await toasts()).includes('隊伍有 5 人，4 對 4 最多 4 人')); await click('[data-k=back]'); await click(seg('2v2')); assert((await toasts()).includes('隊伍有 5 人，請選 6 對 6')); assert.equal(await b.ev(`__sent.length`), 3, '沒送出去'); assert.equal(await b.ev(`document.querySelectorAll('.l2-squad .l2-m:not(.e)').length`), 5);
    await click('.l2-sw'); await sl(100); await five(false, 3); await sl(200); assert(await b.ev(`document.getElementById('l2').classList.contains('teaming')`), '隊長換人：回隊伍畫面'); assert.equal(await up('.l2-sw'), false, '隊員不能換'); assert(await up('.l2-sg')); await info('4v4'); await sl(100); assert(await up('.l2-4t'), '隊員跟著換'); assert.equal(await up('.l2-sg'), false);
    await b.ev(`PlayOneLobby.setParty([{ id: 'me', isLeader: true, rating: 1500, placed: 10, tier: '校隊', shields: 2, likes: 3 }, { id: 'a', name: '小魚', rating: 1310, placed: 10, tier: '高手', shields: 1, likes: 7 }])`);
    // 配對中：寫 4 對 4 配對中；快補電腦前一個一個出現，補到四個，不寫分數
    await b.ev(`window.__mm = []; { const s = VBPartyBridge.send; VBPartyBridge.send = (m) => { __mm.push(m); return true; }; } PlayOneLobby.setMatchState({ state: 'searching', mode: '4v4', seconds: 5, aiAt: 25 })`); assert.equal(await text('.l2-mm-n'), '4 對 4 配對中'); await b.ev(`localStorage.getItem('vb.guide4')`) || await b.until('第一次排 4 對 4 自動打開站位表', `document.getElementById('four-guide')?.hidden === false`); if (await guide()) await guideOff(); await b.shot('配對中');
    for (const s of [11, 15, 16, 17]) await b.ev(`PlayOneLobby.setMatchState({ state: 'searching', mode: '4v4', seconds: ${s}, aiAt: 25 })`);
    assert.deepEqual(await b.ev(`__mm.filter((m) => m.k === 'mm-mates')`), [{ k: 'mm-mates', mode: '4v4', n: 2 }]); assert.equal(await b.ev(`document.querySelectorAll('.l2-squad .l2-m:not(.e)').length`), 4, '兩個真人＋兩個電腦'); assert.doesNotMatch(await text('.l2-squad'), / 分|定級/); await b.shot('補電腦');
    await b.ev(`document.querySelector('.l2-gd').click()`); await b.until('按站位表再打開', `document.getElementById('four-guide').hidden === false`); await guideOff(); await b.ev(`PlayOneLobby.setMatchState({ state: 'idle' }); PlayOneLobby.setMatchState({ state: 'searching', mode: '4v4', seconds: 1, aiAt: 25 })`); await sl(300); assert.equal(await guide(), false, '看過就不再自動打開');
    log('隊友、換模式、配對、補電腦、站位表');
    // 揪團卡、別人的邀請
    await b.ev(`PlayOneLobby.setMatchState({ state: 'idle' }); PlayOneLobby.setPartyInfo({ id: null }); PlayOneLobby.setParty([])`);
    await b.ev(`dispatchEvent(new CustomEvent('vb-party-message', { detail: { k: 'party-invited', id: 'x1', from: '小魚', mode: '4v4', members: [], expiresIn: 20000 } }))`); await sl(300); const inv = await b.ev(`document.getElementById('party-incoming-title')?.textContent || ''`); if (inv) assert.match(inv, /4 對 4/);
    await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
    // 台北換回舊的：收起來、回到 2 對 2；重開也不會停在 4 對 4
    assert.notEqual(await b.ev(`localStorage.getItem('po.lobby.mode')`), '4v4'); await c4(false); await sl(200); assert.deepEqual(await cards(), ['rank', 'room', 'cup', 'free']); assert.equal(await b.ev(`PlayOneLobby.getMode() !== '4v4'`), true); assert.equal(await up('.l2-4t'), false);
    await enter('zh', false); await c4(true); await sl(200); assert.equal((await cards()).includes('four'), false, '訪客看不到'); log('台北不支援、訪客都看不到');
    assert.deepEqual(b.errs, [], '畫面有錯誤');
  });
  console.log('PASS 大廳 4 對 4'); server.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
