'use strict';
// 12-24 使用者「影片好像沒有一進去就開始播欸都等很久」：網路慢的時候，背景影片要一邊下載一邊播，不能等整部抓完
//   1. 第一次來、再來一次（存檔程式已接手、影片還沒存過）、看過的：開始播的時間；影片只下載一次
//   2. 還在下載時照 iPhone 的抓法要片段（先要 2 個位元組、再要整段、再要中間）：內容跟原檔一模一樣
// 用法：node tests/verify-lobby-bg-play.cjs   （OLD=提交編號：用那一版的 sw.js、lobby-bg.js 量，只印時間不判對錯；MBPS=網速）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..'), OLD = process.env.OLD || '', MBPS = +process.env.MBPS || 16;
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find((p) => fs.existsSync(p));
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
let vids = [], free = 0;   // vids＝影片實際送出的量；free＝這條網路什麼時候有空（所有檔案共用同一個網速）
const server = http.createServer(async (q, r) => {
  r.setMaxListeners(0);
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); r.end(); return; }
  if (u === '/') u = '/index.html';
  const f = path.join(root, path.normalize(u)); let d;
  try { if (!f.startsWith(root)) throw 0; d = OLD && /^\/(sw|js\/lobby-bg)\.js$/.test(u) ? execFileSync('git', ['show', OLD + ':' + u.slice(1)], { cwd: root }) : fs.readFileSync(f); } catch { r.writeHead(404); r.end(); return; }
  if (u === '/sw.js') d = Buffer.from(String(d).replace(/^const DEV = .*$/m, 'const DEV = false;'));
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' }, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  const log = u.includes('/video/lobby/') ? { f: path.basename(u), n: 0 } : null; if (log) vids.push(log);
  await sl(40); h['content-length'] = d.length; r.writeHead(code, h);
  for (let i = 0; i < d.length && !r.destroyed; i += 32768) {
    const p = d.subarray(i, i + 32768), t = Date.now(); free = Math.max(free, t) + p.length * 8 / (MBPS * 1000); if (free - t > 4) await sl(free - t);
    if (log) log.n += p.length; if (!r.write(p)) await Promise.race([new Promise((k) => r.once('drain', k)), new Promise((k) => r.once('close', k))]);
  }
  r.end();
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch {} };
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-bg-')); let br, ws, bad = null;
  try {
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
    if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
    br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true }); let tg;
    for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
    assert(tg, '無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || '執行錯誤'); return r.result?.result?.value; };
    await send('Page.enable'); await send('Runtime.enable');
    // 測試瀏覽器不一定有 HEVC（GitHub 上的沒有）：一律當作不能播，用 H.264 那一種
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const C = HTMLMediaElement.prototype.canPlayType; HTMLMediaElement.prototype.canPlayType = function (t) { return /hvc1/.test(t) ? '' : C.call(this, t); };
      window.__t = {}; addEventListener('DOMContentLoaded', () => { __t.dcl = performance.now() | 0; }); addEventListener('load', () => { __t.load = performance.now() | 0; });
      document.addEventListener('playing', (e) => { if (e.target.closest?.('#lb-bg')) __t.play ??= performance.now() | 0; }, true); document.addEventListener('loadstart', (e) => { if (e.target.closest?.('#lb-bg')) __t.ask ??= performance.now() | 0; }, true); }` });
    const visit = async (name) => {
      vids = []; free = 0; await send('Page.navigate', { url: base + '/index.html' }); let t = null;
      for (const t0 = Date.now(); Date.now() - t0 < 25000;) { await sl(100); try { t = await ev('window.__t'); if (t?.play && t.load) break; } catch {} }
      t.got = +(vids.reduce((a, v) => a + v.n, 0) / 1e6).toFixed(1); t.ctl = await ev('!!navigator.serviceWorker.controller'); t.clip = await ev('VBLobbyBg.clip');
      console.log(`${name}：程式好 ${t.dcl}、整頁好 ${t.load}、開始抓影片 ${t.ask}、開始播 ${t.play} 毫秒；播的時候抓了 ${t.got} MB；存檔程式接手 ${t.ctl}`); return t;
    };
    const saved = async () => { for (let i = 0; i < 150; i++) { if (await ev(`caches.match(document.querySelector('#lb-bg video').currentSrc).then((r) => !!r)`)) return true; await sl(100); } return false; };
    const a = await visit('第一次來'); await ev('navigator.serviceWorker.ready.then(() => 1)'); await sl(500);
    const b = await visit('第二次來'), src = await ev(`document.querySelector('#lb-bg video').currentSrc`), file = fs.readFileSync(path.join(root, new URL(src).pathname));
    if (OLD) return;
    const want = [[0, 1], [0, file.length - 1], [500000, 900000], [file.length - 10, file.length - 1]];
    const got = await ev(`Promise.all(${JSON.stringify(want)}.map(async ([a, b]) => { const r = await fetch(${JSON.stringify(src)}, { headers: { Range: 'bytes=' + a + '-' + b } }), x = await r.arrayBuffer(); return [r.status, r.headers.get('content-range'), x.byteLength, [...new Uint8Array(await crypto.subtle.digest('SHA-256', x))].map((v) => v.toString(16).padStart(2, '0')).join('')]; }))`);
    want.forEach(([s, e], i) => assert.deepEqual(got[i], [206, `bytes ${s}-${e}/${file.length}`, e - s + 1, sha(file.subarray(s, e + 1))], `片段 ${s}-${e} 不對`));
    assert(await saved(), '看過的影片沒有存起來'); const one = vids.filter((v) => v.f === path.basename(new URL(src).pathname)).reduce((x, v) => x + v.n, 0);
    assert(one < file.length * 1.02, `同一部抓了 ${(one / file.length).toFixed(2)} 次`);
    assert(b.ctl && b.got < 4 && b.play - b.ask < 2500, '要等很久才開始播'); assert(b.ask <= b.dcl + 400, '要等整頁好才開始抓');
    assert(a.play - a.ask < 2500, '第一次來要等很久');
    // 3. 假裝是 iPhone、邊下載邊播失敗：等存好用同一部重播，不會掉到比較糊的
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
    await ev(`caches.open('po-assets-1').then(async (c) => { for (const k of await c.keys()) if (k.url.includes('/video/')) await c.delete(k); })`);
    await visit('假裝 iPhone'); const s1 = await ev(`(() => { const v = document.querySelector('#lb-bg video'); window.__old = v; v.dispatchEvent(new Event('error')); return v.currentSrc; })()`); let s2 = '';
    for (let i = 0; i < 150 && !s2; i++) { await sl(100); s2 = await ev(`(() => { const v = document.querySelector('#lb-bg video'); return v && v !== __old && v.currentTime > 0 ? v.currentSrc : ''; })()`); }
    assert.equal(s2, s1, 'iPhone 重試沒有播同一部');
    // 4. 手機離開大廳（進球館）：影片要真的放掉、不只暫停；底圖留著；按上一頁回來同一段接著播、不用再下載
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await visit('手機'); assert(await ev(`matchMedia('(pointer: coarse)').matches`), '沒有變成手機模式'); assert(await saved(), '手機的影片沒有存起來');
    const c1 = await ev('VBLobbyBg.clip'), left = await ev(`(() => { const v = document.querySelector('#lb-bg video'); window.__old = v; dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); return [document.querySelectorAll('#lb-bg video').length, v.paused, v.getAttribute('src'), !!document.querySelector('#lb-bg .lb-l').style.backgroundImage]; })()`);
    assert.deepEqual(left, [0, true, null, true], '離開大廳沒有把影片放掉'); await sl(1500); assert.deepEqual(await ev(`[document.querySelectorAll('#lb-bg video').length, __old.networkState, __old.readyState]`), [0, 0, 0], '離開後又自己載影片，或影片沒有清空');
    vids = []; await ev(`dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`); let on = false;
    for (let i = 0; i < 100 && !on; i++) { await sl(100); on = await ev(`(() => { const v = document.querySelector('#lb-bg video'); return !!v && v !== __old && v.currentTime > 0; })()`); }
    assert(on, '按上一頁回來影片沒有接著播'); assert.equal(await ev('VBLobbyBg.clip'), c1, '回來換成別段'); assert.equal(vids.length, 0, '回來又下載一次');
    console.log('PASS 背景影片一邊下載一邊播、只下載一次；手機離開大廳會放掉');
  } catch (e) { bad = e; } finally { try { ws?.close(); } catch {} kill(br); server.closeAllConnections(); server.close(); await sl(400); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }
  if (bad) { console.error('FAIL', bad.message); process.exit(1); }
})();
