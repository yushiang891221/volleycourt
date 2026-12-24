'use strict';
// 12-24 使用者「還有玩家當掉然後跑出兩個」：真的開兩個網頁進自訂房間、開打，其中一個網路突然斷（連線沒有關）再重新打開
//   → 對方畫面上只有一個他；他拿回原本的代號、自己的座位，能接著打。純協定的檢查在 verify-room-rejoin.mjs
// OLD=資料夾：伺服器用那裡的舊版（網頁先上、台北還沒換時），只看網頁照樣進得去、別人照打
// 用法：node tests/verify-room-rejoin-page.cjs（約 2 分鐘；SOFT=1 用軟體繪圖，GitHub 用）
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), net = require('node:net'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), sl = (ms) => new Promise((r) => setTimeout(r, ms)), RT = 19400 + process.pid % 200;
const exe = (() => { const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p)); if (c) return c; for (const n of ['google-chrome', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 下一個 */ } return null; })();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const web = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u.startsWith('/api/')) { r.writeHead(404); r.end(); return; } const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } if (u === '/gym.html') { const a = d.toString('utf8'), b = a.replace("'dev.local.token'", "new URLSearchParams(location.search).get('tk')"); assert.notEqual(a, b); d = b; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }); });   // 兩個網頁要是兩個帳號：測試通行證從網址拿
// 會「突然斷」的線路：凍住以後兩邊都不送也不關（跟手機網路突然斷一樣）
let ice = false; const lines = [], wire = net.createServer((c) => { const s = net.connect(RT, '127.0.0.1'), l = { c, s, cold: false }; lines.push(l); c.on('data', (d) => l.cold || s.write(d)); s.on('data', (d) => l.cold || c.write(d)); for (const [x, y] of [[c, s], [s, c]]) { x.on('error', () => {}); x.on('close', () => l.cold || y.destroy()); } });
const freeze = () => { for (const l of lines) { l.cold = true; l.s.pause(); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rejoin-page-')), kids = [], kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
let out = '', step = '開瀏覽器'; const all = [];
// 整支最多 8 分鐘：卡住就說出卡在哪一步、每個網頁現在怎樣，不要悶著跑到時間到
setTimeout(async () => { const st = await Promise.all(all.map((p) => p.state())); const m = `超過 8 分鐘，卡在「${step}」 ${JSON.stringify(st)} ${out.slice(-400)}`; console.log(m); console.log('::error title=實測卡住::' + m.replace(/\n/g, ' ').slice(0, 1500)); kids.forEach(kill); process.exit(1); }, 480000).unref();
async function page(name) {
  const prof = path.join(dir, name), br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=480,270', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost', ...(process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true }); kids.push(br);
  let tg = null; for (const t = Date.now(); !tg && Date.now() - t < 45000;) { await sl(250); try { tg = (await (await fetch(`http://127.0.0.1:${fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim()}/json`)).json()).find((x) => x.type === 'page'); } catch (_) { /* 還沒好 */ } } assert(tg, '瀏覽器沒開起來');
  const ws = new WebSocket(tg.webSocketDebuggerUrl), pend = new Map(), errs = [], stuck = []; let id = 0; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Inspector.targetCrashed') errs.push('網頁整個掛掉'); else if (d.method === 'Debugger.paused') { stuck.push(d.params.callFrames.slice(0, 6).map((f) => f.functionName + ':' + f.location.lineNumber).join('<')); ws.send(JSON.stringify({ id: ++id, method: 'Debugger.resume' })); }
    else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || '').slice(0, 200)); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id, t = setTimeout(() => { pend.delete(i); r({ slow: true }); }, 30000); pend.set(i, (d) => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); }), ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const until = async (what, x, ms = 60000) => { step = name + ' ' + what; console.log(new Date().toISOString().slice(14, 19), step); for (const t = Date.now(); Date.now() - t < ms; await sl(250)) { const v = await ev(x); if (v) return v; if (v === undefined && Date.now() - t > 25000) { ws.send(JSON.stringify({ id: ++id, method: 'Debugger.pause' })); await sl(1500); } }   // 沒回應：看它正在跑哪一段程式（抓不到＝卡在繪圖，不是遊戲的程式）
     throw new Error(`${name} 等不到：${what} ` + JSON.stringify(await ev(`({ st: document.getElementById('room-status')?.textContent, on: window.__gym?.net?.on, me: window.__gym?.net?.me, vm: window.__gym?.vm?.on, peers: [...(window.__gym?.net?.peers?.keys() || [])], fail: document.getElementById('entry-fail')?.textContent?.slice(0, 80) })`)) + ' ' + errs.slice(-3) + ' 當住時在跑：' + (stuck.slice(-3).join('｜') || '沒抓到') + ' ' + out.slice(-300)); };
  const state = async () => ({ name, now: (await ev(`JSON.stringify({ st: document.getElementById('room-status')?.textContent, on: window.__gym?.net?.on, vm: window.__gym?.vm?.on, load: document.getElementById('entry-stage')?.textContent })`)) || '網頁 30 秒沒回應（當住）', errs: errs.slice(-3) }); all.push({ state });
  await send('Runtime.enable'); await send('Page.enable'); await send('Debugger.enable'); return { ev, until, errs, die: () => { kill(br); all.splice(all.findIndex((x) => x.state === state), 1); }, reload: () => send('Page.reload'), go: (u) => send('Page.navigate', { url: u }) };
}
const tok = (n) => 'a.' + Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-8000-00000000000' + n, exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
(async () => {
  try {
    fs.writeFileSync(path.join(dir, 'pre.mjs'), `globalThis.fetch = async (u, o) => { if (!String(u).includes('/auth/v1/user')) throw new Error('不連外'); const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return { ok: true, json: async () => ({ id: p.sub, identities: [{ provider: 'google' }] }) }; };`);
    const env = { ...process.env, PORT: String(RT), LOBBY_FILE: path.join(dir, 'l.json'), MAINT_FILE: path.join(dir, 'none.json') }; for (const k of Object.keys(env)) if (/SUPABASE|KEY/i.test(k)) delete env[k];
    const rt = spawn(process.execPath, ['--import', pathToFileURL(path.join(dir, 'pre.mjs')).href, path.join(process.env.OLD || root, 'server/rt/server.mjs')], { env }); kids.push(rt); rt.stdout.on('data', (b) => out += b); rt.stderr.on('data', (b) => out += b);
    await new Promise((r) => web.listen(0, '127.0.0.1', r)); await new Promise((r) => wire.listen(0, '127.0.0.1', r));
    const url = (n, port, host) => `http://127.0.0.1:${web.address().port}/gym.html?site=bs-shenjing&dev&debug&room=REJOIN&mode=2v2${host ? '&host=1' : ''}&cf=${encodeURIComponent('ws://127.0.0.1:' + port)}&tk=${encodeURIComponent(tok(n))}`;
    let [a, b] = await Promise.all([page('甲'), page('乙')]), IN = `window.__gym?.net?.on && window.__gym.net.me`;
    await a.go(url(1, wire.address().port, true)); const READY = `${IN} && document.getElementById('game-loading').hidden && __gym.net.me`; const old = await a.until('甲進房', READY, 150000); await b.go(url(2, RT)); const you = await b.until('乙進房', READY, 150000);
    await Promise.all([a.until('甲看到乙', `__gym.net.peers.has('${you}')`), b.until('乙看到甲', `__gym.net.peers.has('${old}')`)]); await sl(2500);
    await a.ev('__gym.roomReady()'); await sl(500); await b.ev('__gym.roomReady()'); await sl(1500); await a.ev('__gym.roomStart()');
    const slot = (k) => `(() => { const e = document.querySelector('[data-slot="${k}"]'); if (!e || e.disabled) return false; e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); return true; })()`;
    await Promise.all([a.until('甲選位', slot(0)), b.until('乙選位', slot(2))]);
    for (const [p, w] of [[a, '甲'], [b, '乙']]) await p.until(w + '開打', `__gym.vm.on && __gym.vm.hostId === 'srv'`, 150000); console.log('過：兩個網頁都開打，伺服器當裁判'); await sl(2000);
    freeze(); a.die();   // 線路先凍住再關掉瀏覽器：伺服器不會知道他走了，跟當掉一樣
    a = await page('甲又'); assert(await b.ev(`__gym.net.peers.has('${old}')`), '剛斷的時候舊的還在（重現問題的狀況）');
    lines.length = 0; await a.go(url(1, wire.address().port, true)); await a.until('甲重新進房', IN, 150000);
    if (process.env.OLD) { await sl(4000); assert(await a.ev(IN)); assert(await b.ev(`__gym.vm.on && __gym.vm.hostId === 'srv'`), '乙照打'); assert.deepEqual([...a.errs, ...b.errs], [], '網頁錯誤'); console.log('過：新網頁配舊伺服器，進得去、別人照打'); return; }
    assert.equal(await a.ev('__gym.net.me'), old, '拿回原本的代號');
    await a.until('甲接回比賽', `__gym.vm.on && __gym.vm.hostId === 'srv' && __gym.vm.team.flat().includes('${old}')`); await b.until('乙看到甲回來', `__gym.net.peers.has('${old}')`); await sl(3000);
    const s = await b.ev(`({ peers: [...__gym.net.peers.keys()], on: __gym.vm.on, host: __gym.vm.hostId, team: __gym.vm.team.flat() })`), m = await a.ev(`({ on: __gym.vm.on, sub: !!__gym.vm.subMe, ai: __gym.vm.ai.has(__gym.net.me), team: __gym.vm.team.flat() })`);
    assert.deepEqual(s.peers, [old], '乙的畫面上只有一個甲'); assert(s.on && s.host === 'srv' && s.team.includes(old), JSON.stringify(s)); assert(m.on && !m.sub && !m.ai && m.team.includes(old), JSON.stringify(m));
    assert.equal((out.match(/match start/g) || []).length, 1, '還是同一場，沒有重開'); assert(!/TypeError|receive error|match error/.test(out), out.slice(-500)); assert.deepEqual([...a.errs, ...b.errs], [], '網頁錯誤');
    console.log('過：斷線重新打開，場上只有一個他，拿回原本的座位接著打');
    // 房裡只有他一個真人（跟電腦打）：重新整理、當掉重開，都自動接回同一場
    b.die(); await a.go(url(1, RT, true).replace('REJOIN', 'SOLO')); await a.until('一個人進房', `location.search.includes('SOLO') && ${READY}`, 150000); let picked = false; for (let i = 0; i < 10 && !picked; i++) { await sl(2500); await a.ev('__gym.roomReady()'); await sl(600); await a.ev('__gym.roomStart()'); await sl(600); picked = await a.ev(slot(0)); } assert(picked, '一個人選位'); await a.until('一個人開打', `__gym.vm.on && __gym.vm.hostId === 'srv'`, 150000);
    const me = await a.ev('__gym.net.me'), back = async (w) => { await a.until(w + '：自動接回同一場', `window.__gym?.net?.me === '${me}' && __gym.vm.on && __gym.vm.hostId === 'srv' && __gym.vm.team.flat().includes('${me}')`, 150000); const f = await a.ev('__gym.vm.wire?.received ?? 0'); await sl(2500); assert(await a.ev('__gym.vm.wire?.received ?? 0') > f, w + '：比賽有在走'); assert.equal((out.match(/SOLO match start/g) || []).length, 1, w + '：沒有重開'); assert.deepEqual(a.errs, [], '網頁錯誤'); console.log('過：只有他一個真人，' + w + '，自動接回同一場'); };
    await sl(2000); await a.reload(); await sl(1500); await back('重新整理');
    a.die(); a = await page('甲三'); await a.go(url(1, RT, true).replace('REJOIN', 'SOLO')); await back('瀏覽器當掉重開');
  } finally { kids.forEach(kill); web.close(); wire.close(); await sl(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 還沒放開 */ } }
  process.exit(0);
})().catch((e) => { console.error(e); console.log('::error title=實測沒過::' + String(e.message).replace(/\n/g, ' ').slice(0, 900)); process.exit(1); });
