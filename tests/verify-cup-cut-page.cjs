'use strict';
// 12-26 盃賽打到一半斷線很久（超過 22 秒，以前網頁就放棄重連了），這段時間主辦判定了這場：網路回來要自己連上、看到原因的大字、回到大廳
//   真的開 server/rt/server.mjs（假資料庫）＋真的比賽頁。純協定的在 verify-cup-judge-stop.mjs
// 用法：node tests/verify-cup-cut-page.cjs（約 1 分半；SOFT=1 用軟體繪圖，GitHub 自動用；SHOT=資料夾 拍大字）
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), net = require('node:net'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), sl = (ms) => new Promise((r) => setTimeout(r, ms)), RT = 18900 + process.pid % 400;
let WS; try { WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] })); } catch (_) { console.log('（沒有 server 的套件，略過）'); process.exit(process.env.CI ? 1 : 0); }
const exe = (() => { const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p)); if (c) return c; for (const n of ['google-chrome', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 下一個 */ } return null; })();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = (n) => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const web = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u.startsWith('/api/')) { r.writeHead(404); r.end(); return; } if (u === '/seed.html' || u === '/index.html') { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end('<title>lobby</title>'); return; } const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } if (u === '/gym.html') { const a = d.toString('utf8'), b = a.replace("'dev.local.token'", "new URLSearchParams(location.search).get('tk')"); assert.notEqual(a, b); d = b; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }); });
let cut = false; const lines = new Set(), wire = net.createServer((c) => { if (cut) { c.destroy(); return; } const s = net.connect(RT, '127.0.0.1'), l = [c, s]; lines.add(l); for (const [x, y] of [[c, s], [s, c]]) { x.on('error', () => {}); x.on('close', () => { y.destroy(); lines.delete(l); }); x.pipe(y); } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cup-cut-')), kids = [], kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const cup = { id: 7, name: '測試盃', status: 'open', host: uid(9), starts_at: new Date(Date.now() - 60e3).toISOString(), checkin_min: 30, min_humans: 1, max_teams: 4, best_of: 1, score_to: 25, rest_min: 1 };
const ents = [1, 2, 3, 4].map((n) => ({ u: uid(n), name: '球員' + n, team: n - 1, checked: true, at: new Date(Date.now() - 9e6 + n).toISOString() }));
let log = '', step = ''; const all = []; setTimeout(() => { console.log(`超過 3 分 50 秒，卡在「${step}」` + log.slice(-600)); kids.forEach(kill); process.exit(1); }, 230000).unref();
(async () => {
  let failed = 0;
  try {
    fs.writeFileSync(path.join(dir, 'pre.mjs'), `const J = d => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) }); let C = ${JSON.stringify([cup])};
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('/auth/v1/user')) { const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return J({ id: p.sub, identities: [{ provider: 'google' }] }); }
  if (u.includes('ranked_bots?')) return J(Array.from({ length: 30 }, (_, i) => ({ id: 'bot' + i, name: '電腦' + i, skill: 2 })));
  const fn = u.split('/rpc/')[1], a = o?.body ? JSON.parse(o.body) : {}; if (fn === 'cup_server_list') return J(C); if (fn === 'cup_server_entries') return J(${JSON.stringify(ents)}); if (fn === 'cup_can_run') return J(a.p_user === '${uid(9)}');
  if (fn === 'cup_set_bracket') { C = C.map(c => ({ ...c, status: a.p_status, bracket: a.p_bracket })); console.log('[賽程表]' + JSON.stringify(a.p_bracket)); return J(true); } return J([]); };`);
    const env = { ...process.env, PORT: String(RT), LOBBY_FILE: path.join(dir, 'l.json'), GUEST_FILE: path.join(dir, 'g.json'), MAINT_FILE: path.join(dir, 'none.json'), SUPABASE_URL: 'http://fake.test', SUPABASE_SERVICE_ROLE_KEY: 'fake', SUPABASE_ANON_KEY: 'fake' }; for (const k of ['CUPROOM_FILE', 'CF_TURN_KEY_ID', 'CF_TURN_TOKEN', 'ALLOW_DEV_TOKEN']) delete env[k];
    const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: root, env, windowsHide: true }); kids.push(srv); for (const s of [srv.stdout, srv.stderr]) s.on('data', (b) => { log += b; });
    const wait = async (what, f, ms = 10000) => { step = what; for (const t = Date.now(); Date.now() - t < ms; await sl(50)) { const v = await f(); if (v) return v; } throw new Error('等不到：' + what); };
    await wait('伺服器', () => log.includes('listening'), 40000); await new Promise((r) => web.listen(0, '127.0.0.1', r)); await new Promise((r) => wire.listen(0, '127.0.0.1', r)); const site = `http://127.0.0.1:${web.address().port}/`;
    const open = (url, n) => new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${RT}/${url}`, ['volleycourt', tok(n)], { origin: 'http://localhost' }), c = { got: [], send: (m) => ws.send(JSON.stringify(m)) }; all.push(ws); ws.on('error', no); ws.on('open', () => ok(c)); ws.on('message', (b) => { b = String(b); if (b[0] === '{') { const m = JSON.parse(b); if (m.t !== 'match-frame' && m.k !== 'mb') c.got.push(m); } }); });
    const lobby = async (n) => { const c = await open(`lobby?id=lobby-user-${n}&token=token-000000000000000000-${n}&pd=1`, n); await wait('大廳', () => c.got.some((m) => m.k === 'state')); c.send({ k: 'hello', name: '球員' + n, status: '大廳中' }); await sl(100); return c; };
    const host = await lobby(9), P = await Promise.all([1, 2, 3, 4].map(lobby)); host.send({ k: 'cup-run', id: 7, op: 'sync' }); await sl(600); host.send({ k: 'cup-run', id: 7, op: 'sync' });
    const inv = await Promise.all(P.map((c) => wait('帶進場', () => c.got.find((m) => m.k === 'mm-found')))), me = inv.find((m) => m.host), k = inv.indexOf(me), j = inv.findIndex((m, x) => x !== k && m.room === me.room); assert(me && j >= 0);
    // 我：真的比賽頁，網路走會斷的線路；對手：只有連線
    const prof = path.join(dir, 'p'), br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=480,270', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost', ...(process.env.SOFT || process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true }); kids.push(br);
    const tg = await wait('瀏覽器', async () => { try { return (await (await fetch(`http://127.0.0.1:${fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim()}/json`)).json()).find((x) => x.type === 'page'); } catch (_) { return null; } }, 45000);
    const ws = new WebSocket(tg.webSocketDebuggerUrl), pend = new Map(), errs = []; let id = 0; await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || '').slice(0, 200)); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id, t = setTimeout(() => { pend.delete(i); r({}); }, 30000); pend.set(i, (d) => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); }), ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
    await send('Runtime.enable'); await send('Page.enable');
    // 沒有顯示卡的電腦：3D 不真的畫（這支只看連線和字），不然 6 對 6 畫太慢、進場就超過時間
    if (process.env.SOFT || process.env.CI) await send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () {}; { const r = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r(() => setTimeout(() => f(performance.now()), 60)); }` });
    await send('Page.navigate', { url: site + 'seed.html' }); await wait('先放進場資料', () => ev(`location.pathname==='/seed.html'`));
    await ev(`sessionStorage.setItem('vb.ranked',${JSON.stringify(JSON.stringify({ room: me.room, mode: me.mode, me: me.me, plan: me.plan }))});1`);
    const foe = await open(`room/${me.room}?id=${inv[j].me}`, j + 1); foe.send({ k: 'enter', d: { n: '對手' } }); const ack = setInterval(() => { try { foe.send({ k: 'm', t: 'match-frame-ack', d: {} }); } catch (_) { /* 關了 */ } }, 300);
    await send('Page.navigate', { url: `${site}gym.html?site=bs-shenjing&dev&debug&room=${me.room}&mode=${me.mode}&ranked=1&me=${me.me}&cup=7&cf=${encodeURIComponent('ws://127.0.0.1:' + wire.address().port)}&tk=${encodeURIComponent(tok(k + 1))}` });
    try { await wait('開打', () => ev(`!!(window.__gym?.vm?.on && __gym.vm.hostId==='srv')`), 150000); } catch (e) { console.log(await ev(`JSON.stringify({st:document.getElementById('room-status')?.textContent,load:document.getElementById('entry-stage')?.textContent,on:window.__gym?.net?.on,fail:document.getElementById('entry-fail')?.textContent})`)); throw e; }
    await sl(2000); console.log('過：盃賽開打');
    cut = true; for (const l of [...lines]) for (const s of l) s.destroy(); const t0 = Date.now(); await sl(4000);
    const bk = JSON.parse(log.split('[賽程表]').at(-1).split('\n')[0]), i = bk.rounds[0].findIndex((m) => m.room === me.room); host.send({ k: 'cup-run', id: 7, op: 'win', r: 0, i, w: bk.rounds[0][i].a });
    await wait('對手收到', () => foe.got.some((m) => m.t === 'rk-cancel')); clearInterval(ack); assert.equal(await ev(`!!document.getElementById('cw-gone')`), false, '斷線的人這時還不知道');
    await sl(32000 - (Date.now() - t0)); assert(await ev(`!!__gym.vm.on`), '還停在比賽畫面'); cut = false; console.log('過：斷線 32 秒，主辦這段時間判定了');
    const why = await wait('網路回來看到原因', () => ev(`document.querySelector('#cw-gone p')?.textContent`), 20000); assert.match(why, /^主辦判定.+獲勝$/);
    if (process.env.SHOT) fs.writeFileSync(path.join(process.env.SHOT, 'cup-cut.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    assert.equal(await ev(`localStorage.getItem('vb.cup.over')`), me.room, '記住說過了，大廳不再說一次');
    await wait('回大廳', () => ev(`!location.pathname.endsWith('/gym.html')`), 15000); assert.deepEqual(errs, [], '網頁錯誤'); assert(!/TypeError|ReferenceError/.test(log), log.slice(-600));
    console.log('PASS cup-cut-page 斷線很久、主辦判定了：網路回來自己連上、看到原因、回大廳');
  } catch (e) { failed = 1; console.error(e, log.slice(-1200)); console.log('::error title=實測沒過::' + String(e.message).replace(/\n/g, ' ').slice(0, 900)); }
  all.forEach((w) => w.terminate()); kids.forEach(kill); web.close(); wire.close(); await sl(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 還沒放開 */ } process.exit(failed);
})();
