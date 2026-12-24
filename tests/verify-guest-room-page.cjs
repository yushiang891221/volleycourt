'use strict';
// 12-24 訪客配到別的訪客之後的比賽頁（src/gym/game/13-z-guest-room.js）：真的伺服器＋無畫面瀏覽器，對手是測試用的連線
//   1. 進場：站在自己那一邊、伺服器當裁判、沒有房間（聊天、房間設定）、沒有連資料庫和大廳
//   2. 重新整理：回到同一場、還在自己的位置
//   3. 伺服器突然沒了：不跳錯誤，改在自己這台跟電腦打
//   4. 票過期、房間不在：直接跟電腦打
//   5. 打完：看得到結算、沒有寫任何東西
// 用法：node tests/verify-guest-room-page.cjs（SHOT=資料夾 拍照；約 2.5 分鐘）。只在本機跑：預設用顯示卡，SOFT=1 用軟體繪圖（頁面自己會卡 1～2 秒，伺服器會多換幾次電腦，偶爾不過）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '';
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] }));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const RT = 19850 + Math.floor(Math.random() * 100), api = [];
const web = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  if (u === '/api/rt-config') { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ cf: `ws://127.0.0.1:${RT}`, prefer: 'cf', servers: [{ id: 'tw', name: '台北', url: `ws://127.0.0.1:${RT}` }] })); return; }
  if (u.startsWith('/api/')) { api.push(u); r.writeHead(404); r.end(); return; }
  if (u === '/js/guest-trial.js' && /export function trialAllowed/.test(fs.readFileSync(path.join(root, u), 'utf8'))) { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(fs.readFileSync(path.join(root, u), 'utf8').replace("['site', 'trial', 'debug',", "['site', 'trial', 'gr', 'debug',")); return; }   // 還沒合到帳號經濟那版（js/guest.js guestPage 放行 gr）時用
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u)); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-page-')); let rt = null, out = '';
const startRt = async () => {
  fs.writeFileSync(path.join(dir, 'lobby.json'), JSON.stringify({ next: 101, rooms: [], chats: [] })); fs.writeFileSync(path.join(dir, 'guest.json'), '{ "on": true, "perIp": 50, "skipBusy": true }'); out = '';
  rt = spawn(process.execPath, [path.join(root, 'server/rt/server.mjs')], { env: { ...process.env, PORT: String(RT), LOBBY_FILE: path.join(dir, 'lobby.json'), GUEST_FILE: path.join(dir, 'guest.json'), SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  rt.stdout.on('data', (b) => out += b); rt.stderr.on('data', (b) => out += b); for (const t = Date.now(); !/listening/.test(out);) { assert(Date.now() - t < 20000, '伺服器沒開 ' + out); await sl(50); }
};
const big = {}; let ipN = 0;
const conn = (url, protos) => new Promise((r, j) => { const w = new WS(`ws://127.0.0.1:${RT}${url}`, protos, { origin: 'http://localhost', headers: { 'x-forwarded-for': '10.1.0.' + ++ipN } }); w.got = []; w.on('message', (b) => { const s = String(b); if (s[0] === '{') w.got.push(JSON.parse(s)); }); w.once('open', () => r(w)); w.on('error', j); });
const pair = async () => { const q = await Promise.all([1, 2].map(() => conn('/guest?id=t', ['volleycourt', 'guest']))), f = []; for (const w of q) { for (let i = 0; i < 200 && !w.got.some((m) => m.k !== 'gq'); i++) await sl(50); const m = w.got.find((m) => m.k !== 'gq'); assert.equal(m?.k, 'gq-found', JSON.stringify(m) + out.slice(-400)); f.push(m); w.close(); } return f; };
const bot = async (f) => { const w = await conn(`/guest-room/${f.room}?id=${f.me}`, ['volleycourt', f.key]); const say = (t, d) => w.readyState === 1 && w.send(JSON.stringify({ k: 'm', t, d }));
  w.on('message', (b) => { const s = String(b), m = s[0] === '{' && JSON.parse(s); if (!m || m.k !== 'm') return; if (m.t === 'match-frame') say('match-frame-ack', { session: m.d.session, frame: m.d.frame }); }); w.send(JSON.stringify({ k: 'enter', d: {} })); return w; };

(async () => {
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); await startRt();
  const base = `http://127.0.0.1:${web.address().port}/`, prof = path.join(dir, 'prof'); let br = null, ws = null;
  try {
    br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, `--window-size=${SHOT ? '1280,720' : '640,360'}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ...(!process.env.SOFT ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
    if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
    let tg = null; for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒好 */ } }
    assert(tg, '無畫面瀏覽器沒開起來'); ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    const T0 = Date.now(), logs = []; let id = 0, outside = [], errs = [], socks = []; const pend = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
      else if (d.method === 'Network.requestWillBeSent') { const u = d.params.request.url; if (/^https?:/.test(u) && !u.startsWith(base)) outside.push(u); }
      else if (d.method === 'Network.webSocketCreated') socks.push(d.params.url);
      else if (d.method === 'Network.webSocketFrameSent') { const s = d.params.response.payloadData, t = s[0] === '{' ? JSON.parse(s).t || 'k' : s; big[t] = Math.max(big[t] || 0, Buffer.byteLength(s)); }
      else if (d.method === 'Runtime.consoleAPICalled') { const s = d.params.args.map((a) => a.value ?? a.description ?? '').join(' '); if (/訪客房|伺服器/.test(s)) logs.push(`${((Date.now() - T0) / 1000).toFixed(1)} ${s.slice(0, 160)}`); }
      else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0].slice(0, 200)); };
    const send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => { pend.delete(i); j(new Error('瀏覽器 60 秒沒回應：' + method)); }, 60000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, x, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { let v; try { v = await ev(x); } catch (_) { /* 換頁中 */ } if (v) return v; await sl(200); } throw new Error(`等不到：${what}　${JSON.stringify(await ev(`({ url: location.href, on: window.__gym?.vm?.on, host: window.__gym?.vm?.hostId, stage: document.getElementById('entry-stage')?.textContent, fail: document.getElementById('entry-fail')?.textContent })`).catch(() => null))}　${errs.slice(-3)}　${logs.slice(-5).join('｜')}　${out.slice(-500)}`); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });
    const go = async (f) => { await send('Page.navigate', { url: base + 'privacy.html' }); await until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`); outside = []; errs = []; socks = []; await ev(`localStorage.clear(); sessionStorage.setItem('vb.guest', ${JSON.stringify(JSON.stringify({ room: f.room, me: f.me, key: f.key, plan: f.plan }))})`); await send('Page.navigate', { url: `${base}gym.html?site=bs-shenjing&trial=1&debug&gr=${f.room}` }); };
    const IN = `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`;
    const look = () => ev(`(() => { const g = __gym, V = g.vm, c = V.c, w = g.walk, a = -(c.rot || 0) * Math.PI / 180, lx = (w.x - c.x) * Math.cos(a) - (w.z - c.z) * Math.sin(a), k = V.team.findIndex((t) => t.includes(g.net.me)); return { host: V.hostId, isHost: V.host, k, sg: V.sg, lx, to: V.to, me: g.net.me, team: V.team, on: g.net.on, room: !!window.VBGameLobby?.room, teach: !!g.teach, names: V.names }; })()`);
    const mine = (s) => assert(Math.sign(s.lx) === (s.k === 0 ? s.sg : -s.sg) && Math.abs(s.lx) > 0.5, '要站在自己那一邊：' + JSON.stringify(s));

    // ---- 1. 進場（這個人在第二隊：左右反掉就會站錯邊）
    const [fa, fb] = await pair(); let b = await bot(fa); await go(fb); await until('伺服器開賽、進場', IN + ` && __gym.vm.hostId === 'srv'`, 150000); await sl(1500);
    let s = await look(); assert.deepEqual([s.host, s.isHost, s.to, s.on, s.teach], ['srv', false, 5, true, false], JSON.stringify(s)); assert.equal(s.me, fb.me); assert.equal(s.k, 1); mine(s);
    assert.match(s.names[fa.me], /^訪客\d{4}$/); await shot('1-進場'); ok('配到訪客：伺服器當裁判、站在自己那邊、沒有教學');
    assert(await until('對手看得到這個人的動作', `true`) && b.got.some((m) => m.t === 'st' && m.f === fb.me), '伺服器沒轉動作');
    const sc = await until('打出第一分', `__gym.vm.sc[0] + __gym.vm.sc[1] > 0 && __gym.vm.sc.join(':')`, 90000); ok('比賽在走，比分 ' + sc);
    // ---- 2. 重新整理
    await send('Page.reload'); await sl(500); await until('重新整理回到比賽', IN + ` && __gym.vm.hostId === 'srv'`, 150000); await until('換回本人', `!__gym.vm.subMe && !__gym.vm.ai.has(__gym.net.me)`, 30000); await sl(1500); s = await look(); mine(s); await shot('2-重新整理'); ok('重新整理回到同一場、站在自己那邊');
    // ---- 5. 打完（讓比賽一直走到 5 分）
    await ev(`(() => { const G = window.__gap = { max: 0, at: performance.now(), all: [] }; setInterval(() => { const n = performance.now(), d = n - G.at; G.at = n; if (d > 700) G.all.push(Math.round(n / 100) / 10 + '秒卡' + Math.round(d)); }, 50); })()`);
    // 頁面凍住 14 秒（手機切到別的 App）再回來：電腦先代打，回來還是同一場、換回本人
    await ev(`(() => { const t = Date.now(); while (Date.now() - t < 14000); })()`); await sl(3000); s = await look(); assert.equal(s.host, 'srv', '凍住再回來不能被踢去跟電腦打：' + logs.slice(-3)); await until('換回本人', `!__gym.vm.subMe && !__gym.vm.ai.has(__gym.net.me)`, 40000).catch(async (e) => { console.log('頁面自己卡住的時間：' + JSON.stringify(await ev(`__gap.all.slice(-30)`))); throw e; }); if (process.env.GAP) { await sl(20000); console.log('卡住：' + JSON.stringify(await ev(`__gap.all`)), out.match(/ai (takeover|handback)[^\n]*/g)); } ok('頁面凍住 14 秒再回來：還在同一場、換回本人');
    for (const t0 = Date.now(); ;) { const q = await ev(`({ p: __gym.vm.phase, h: __gym.vm.hostId, sc: __gym.vm.sc.join(':') })`); if (q.p === 'over') break; assert(q.h === 'srv' && Date.now() - t0 < 300000, '中途變了 ' + JSON.stringify(q) + logs.join('｜') + out.slice(-600)); await sl(300); } await until('結算', `!!document.querySelector('#mr-panel [data-close]')`, 20000); await sl(1500); await shot('3-結算'); const end = await ev(`({ sc: __gym.vm.sc, done: localStorage.getItem('vb.trial.done'), txt: document.getElementById('mr-panel').innerText.slice(0, 300) })`);
    assert.equal(Math.max(...end.sc), 5, JSON.stringify(end)); assert.equal(end.done, '1', '打完一場要記在這台裝置'); await sl(4000); assert.equal(await ev(`__gym.vm.on && __gym.vm.phase !== 'over'`), false, '打完不能自己又開一場'); ok('打完 ' + end.sc.join(':') + '，看得到結算');
    assert.deepEqual(outside.filter((u) => /supabase|playone/.test(u)), [], '不能連資料庫'); assert.deepEqual([...new Set(socks.map((u) => new URL(u).pathname))], ['/guest-room/' + fb.room], '只連自己的訪客房'); assert.deepEqual(api.filter((u) => !/trial|err|beat/.test(u)), []); assert.deepEqual(errs, [], '網頁錯誤');
    assert.equal(await ev(`document.querySelectorAll('#mr-panel .mr-like, #mr-panel .mr-friend').length`), 0, '訪客不能點讚、加好友'); assert(!Object.keys(big).some((t) => /^vc|chat/.test(t)), '訪客不送語音、聊天 ' + Object.keys(big));
    console.log('每種訊息最大幾個位元組：' + JSON.stringify(big)); assert(Math.max(...Object.values(big)) < 5000, '離伺服器上限 6144 太近'); b.close();
    // ---- 3. 伺服器突然沒了
    const [fc, fd] = await pair(); b = await bot(fd); await go(fc); await until('第二場', IN + ` && __gym.vm.hostId === 'srv'`, 150000); s = await look(); assert.equal(s.k, 0); mine(s); kill(rt); const t0 = Date.now();
    await until('改跟電腦打', `__gym.vm.on && __gym.vm.host && !__gym.net.on && __gym.vm.team[0].includes('me')`, 40000); ok(`伺服器沒了：${((Date.now() - t0) / 1000).toFixed(0)} 秒後改跟電腦打`); await shot('4-改跟電腦打'); assert.deepEqual(errs, [], '網頁錯誤'); await sl(3000); assert(await ev(`__gym.vm.on && __gym.vm.host`));
    // ---- 4. 房間不在（伺服器重開過）、伺服器連不上
    await startRt(); await go(fc); await until('房間不在：跟電腦打', IN + ` && __gym.vm.host && !__gym.net.on`, 150000); assert.equal(await ev(`document.getElementById('entry-fail').hidden`), true); ok('房間不在：直接跟電腦打');
    kill(rt); await go(fc); await until('伺服器連不上：跟電腦打', IN + ` && __gym.vm.host && !__gym.net.on`, 150000); assert.equal(await ev(`document.getElementById('entry-fail').hidden`), true); assert.deepEqual(errs, [], '網頁錯誤'); ok('伺服器連不上：直接跟電腦打');
    console.log('verify-guest-room-page：通過');
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); if (rt) kill(rt); web.close(); await sl(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 檔案還沒放開 */ } }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
