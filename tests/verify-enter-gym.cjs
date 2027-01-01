'use strict';
// 12-28 使用者「手機很容易按鍵沒反應」「按了之後有爆音，類似當機的音，然後拖一下才轉進 loading 畫面」
//   ① 大廳：手指點了瀏覽器沒送點擊 → 0.12 秒後補上，只算一次；晚到的點擊吞掉；滑開、長按不算（js/tap-fix.js）
//   ② 進球館：馬上蓋上載入畫面的底、音樂收到 0 再換頁、連按只走一次（js/lobby-bg.js VBGo、js/bgm.js leave）
//   ③ 球館網頁：外面的字型、地圖套件不擋第一格畫面
//   用法：node tests/verify-enter-gym.cjs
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
const server = http.createServer(async (q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  if (path.extname(f) === '.mp3') h['content-type'] = 'audio/mpeg';
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  h['content-length'] = d.length; r.writeHead(code, h);
  r.end(d);
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function browser(policy, fn) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'enter-gym-')); let br = null, ws = null;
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



// ③ 只看檔案：head 裡不能有會擋住畫面的外部樣式或程式
{
  const html = fs.readFileSync(path.join(root, 'gym.html'), 'utf8'), hd = html.slice(0, html.indexOf('id="game-loading"'));
  const ext = [...hd.matchAll(/<(?:link|script)\b[^>]*(?:href|src)="https:[^>]*>/g)].map((m) => m[0]).filter((t) => (/rel="stylesheet"/.test(t) || /^<script/.test(t)) && !/\b(async|defer)\b/.test(t));
  assert.deepEqual(ext, [], '球館第一格前面不能等外部檔案');
  for (const m of hd.matchAll(/<link rel="stylesheet" href="(css\/[^"?]+)/g)) assert(!/@import\s+(url\()?['"]?https:/.test(fs.readFileSync(path.join(root, m[1]), 'utf8')), m[1] + ' 用 @import 抓外面的檔案，會擋住球館第一格');
  console.log('過：球館第一格畫面不等外部字型、地圖套件');
}
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  await browser('no-user-gesture-required', async (b) => {
    await b.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
    await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('po.lang', 'zh'); sessionStorage.setItem('vb.pwa.skip', '1')`);
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.addEventListener('pointerdown', (e) => { if (window.__late) e.stopImmediatePropagation(); }, true);" });   // 晚到的點擊沒有「按下」：用滑鼠模擬時把按下擋掉
    await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start') && !!window.VBGo`); await sl(500);
    await b.tap(await b.at('#start')); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me')`); await sl(900);
    // ① 假的手指（程式做的，瀏覽器不會送點擊）
    await b.ev(`(() => { const t = document.createElement('button'); t.id = 'tt'; t.style.cssText = 'position:fixed;left:300px;top:150px;width:90px;height:50px;z-index:2147483000'; document.body.append(t); window.N = 0; t.addEventListener('click', () => N++);
      window.finger = async (o = {}) => { const { hold = 60, dx = 0, late = 0, stop = false } = o; N = 0; const mk = (x) => new Touch({ identifier: 9, target: t, clientX: x, clientY: 175 }); if (stop) t.addEventListener('touchend', (e) => e.preventDefault(), { once: true });
        t.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(345)], changedTouches: [mk(345)] })); await new Promise((r) => setTimeout(r, hold)); t.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [mk(345 + dx)] })); await new Promise((r) => setTimeout(r, 300)); return N; }; })()`);
    assert.equal(await b.ev('finger()'), 1, '沒收到點擊要補一下'); await b.ev('window.__late = 1'); await b.click([345, 175]); await sl(100); assert.equal(await b.ev('N'), 1, '補過以後晚到的點擊要吞掉'); await b.ev('window.__late = 0');
    await b.click([345, 175]); await sl(100); assert.equal(await b.ev('N'), 2, '之後的點擊照常');
    // 12-28 補過以後馬上改用滑鼠、外接鍵盤，或點擊落在別的地方：都是新的一下，不能吞
    await b.ev('finger()'); await b.click([345, 175]); await sl(100); assert.equal(await b.ev('N'), 2, '改用滑鼠按的不能吞');
    await b.ev('finger()'); await b.ev(`document.getElementById('tt').focus()`); for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined }); await sl(100); assert.equal(await b.ev('N'), 2, '改用鍵盤按的不能吞');
    await b.ev('finger()'); await b.ev('window.__late = 1'); await b.click([305, 175]); await sl(100); assert.equal(await b.ev('N'), 2, '別的位置的點擊不能吞'); await b.ev('window.__late = 0');
    assert.equal(await b.ev('finger({ dx: 40 })'), 0, '滑開不算點'); assert.equal(await b.ev('finger({ hold: 700 })'), 0, '長按不算點'); assert.equal(await b.ev('finger({ stop: true })'), 0, '那顆鍵自己擋掉的不補');
    // 01-01 盃賽對戰表的隊伍是圖形（svg），沒有 .click()：也要補得到、不能出錯
    assert.equal(await b.ev(`(async () => { const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:300px;top:250px;z-index:2147483000'; box.innerHTML = '<svg width="90" height="50"><g role="button"><rect width="90" height="50"/></g></svg>'; document.body.append(box); const g = box.querySelector('g'); let n = 0; box.addEventListener('click', (e) => { if (e.target.closest('g')) n++; });
      const c = [new Touch({ identifier: 8, target: g.firstChild, clientX: 345, clientY: 275 })]; for (const [k, touches] of [['touchstart', c], ['touchend', []]]) { g.firstChild.dispatchEvent(new TouchEvent(k, { bubbles: true, cancelable: true, touches, changedTouches: c })); await new Promise((r) => setTimeout(r, k === 'touchend' ? 300 : 60)); } box.remove(); return n; })()`), 1, '圖形做的鍵（盃賽對戰表）也要補得到');
    await b.ev('N = 0'); await b.tap([345, 175]); await sl(400); assert.equal(await b.ev('N'), 1, '正常點一下只算一次'); await b.ev(`document.getElementById('tt').remove()`);
    console.log('過：大廳點了沒收到會補、只算一次');
    // ② 進球館。先等音樂真的在放
    await b.until('音樂在放', 'VBBgm.level() > 0.01', 15000);
    await b.ev(`(() => { sessionStorage.removeItem('log'); const L = [], t0 = performance.now(), put = (k) => { L.push([k, Math.round(performance.now() - t0)]); sessionStorage.setItem('log', JSON.stringify(L)); };
      new MutationObserver(() => { const c = document.getElementById('vb-go'); if (c && !L.length) requestAnimationFrame(() => { const e = document.elementFromPoint(422, 195); put(e === c ? '蓋住' : '沒蓋住'); }); }).observe(document.body, { childList: true });
      addEventListener('pagehide', () => { put('走'); put('音量' + VBBgm.level().toFixed(4)); }, true); window.VBGo('gym.html?site=bs-shenjing&dev&debug&map=arena&a=1'); window.VBGo('gym.html?site=bs-shenjing&practice=1&a=2'); return 1; })()`);
    await b.until('到球館', `/gym/.test(location.pathname)`); const L = JSON.parse(await b.ev(`sessionStorage.getItem('log')`)), q = await b.ev('location.search');
    assert.equal(L[0]?.[0], '蓋住', '要先蓋上載入畫面的底：' + JSON.stringify(L)); assert.equal(L[1]?.[0], '走'); assert.equal(L[2]?.[0], '音量0.0000', '換頁時音樂要收到 0：' + JSON.stringify(L)); assert(/a=1/.test(q), '連按只走第一次');
    console.log('過：進球館先蓋住、音樂收乾淨、只走一次', JSON.stringify(L));
    // ④ 離開球館：貼圖、模型、畫布、聲音都要還掉（iPhone 會把上一頁留著，不還的話第二次進球館就閃退），不能記成「畫面被收回」；按上一頁回來要能玩
    const ready = () => b.until('球館載好', `!!window.__gym?.walk && document.getElementById('game-loading')?.hidden === true`, 150000);
    await ready(); await sl(1500);
    await b.ev(`(() => { const g = __gym, R = g.renderer, C = new Set(), take = () => g.scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture && m[k].image instanceof HTMLCanvasElement) C.add(m[k].image); });
      const px = () => [...C].reduce((a, c) => a + c.width * c.height, 0), er = window.errReport, N = []; er.note = (k, m) => N.push(m); window.onerror = (m) => N.push(String(m));
      let a, freed = false; Object.defineProperty(window, '__pageFreed', { configurable: true, get: () => freed, set: (v) => { if (v && !a) { take(); a = { ...R.info.memory, px: px() }; } freed = v; } });   // 遊戲開始還的那一刻才記清單：進場暖身的人畫完會自己收掉，太早記，慢的機器會把已經收掉的算成沒還
      addEventListener('pagehide', () => { sessionStorage.setItem('left', JSON.stringify({ a, b: { ...R.info.memory, px: px() }, lost: R.getContext().isContextLost(), N })); }); window.__leavingOk = true; window.__old = 1; location.href = 'index.html?ui=new#lobby'; return 1; })()`);
    await b.until('回大廳', `/index/.test(location.pathname) && document.readyState === 'complete'`, 40000); const F = JSON.parse(await b.ev(`sessionStorage.getItem('left')`));
    assert(F.lost && F.b.px === 0 && F.a.px > 1e6 && F.b.textures < F.a.textures * 0.3 && F.b.geometries < F.a.geometries * 0.5, '離開球館要把記憶體還掉：' + JSON.stringify(F)); assert(!F.N.some((m) => /WebGL|Error/.test(m)), '自己還的不能記成錯誤：' + JSON.stringify(F.N));
    await b.ev('setTimeout(() => history.back(), 0); 1'); await b.until('回球館', `/gym/.test(location.pathname) && !window.__old`, 60000); await ready(); assert.equal(await b.ev('__gym.renderer.getContext().isContextLost()'), false, '按上一頁回來要能玩');
    // 有的手機切走再回來會送「離開」，回來沒有 pageshow：不能留一片黑，要自己重新載入、不跳確認視窗，並記一筆
    await b.ev(`(() => { window.__old = 1; const er = window.errReport; er.note = (k, m, x) => sessionStorage.setItem('again', JSON.stringify([m, x])); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })); return 1; })()`);
    await b.until('自己重新載入', `/gym/.test(location.pathname) && !window.__old`, 30000); await ready(); assert.equal(await b.ev('__gym.renderer.getContext().isContextLost()'), false); const G = JSON.parse(await b.ev(`sessionStorage.getItem('again')`)); assert(/重新載入/.test(G[0]) && G[1].how === 'timer', JSON.stringify(G));
    // 真的瀏覽器按上一頁回來：先送「看得到了」、後送 pageshow（12-28 量過）→ 要記成 back，不能當成誤觸發
    await b.ev(`(() => { window.__old = 1; sessionStorage.removeItem('again'); const er = window.errReport; er.note = (k, m, x) => sessionStorage.setItem('again', JSON.stringify([m, x])); window.__leavingOk = true; window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); return 1; })()`);
    await b.until('按上一頁也重新載入', `/gym/.test(location.pathname) && !window.__old`, 30000); await ready(); const B = JSON.parse(await b.ev(`sessionStorage.getItem('again')`)); assert(B[1].how === 'back' && B[1].left === 1, JSON.stringify(B));
    // 12-28 iPad 連進幾次球館就閃退：觸控裝置離開球館要用「取代」換頁，瀏覽器才不會把舊的球館整頁留著（遊戲自己離開、「回大廳」連結都要）
    for (const [n, go] of [['遊戲自己離開', `VBExit('index.html?ui=new#lobby')`], ['回大廳連結', `document.querySelector('a.ml-back').click()`]]) {
      if (/index/.test(await b.ev('location.pathname'))) { await b.ev(`setTimeout(() => { location.href = 'gym.html?site=bs-shenjing&dev&debug&map=arena'; }, 0); 1`); await b.until('再進球館', `/gym/.test(location.pathname)`, 60000); await ready(); }
      const len = await b.ev('history.length'); await b.ev(`addEventListener('pagehide', (e) => sessionStorage.setItem('kept', e.persisted)); window.__leavingOk = true; setTimeout(() => { ${go}; }, 0); 1`);
      await b.until(n, `/index/.test(location.pathname) && document.readyState === 'complete'`, 40000); assert.deepEqual([await b.ev(`sessionStorage.getItem('kept')`), await b.ev('history.length')], ['false', len], n + '：舊的球館不能留著');
    }
    console.log('過：離開球館記憶體還掉了，按上一頁、切走再回來都能玩', JSON.stringify([F.a, F.b]));
  });
  console.log('PASS 按鍵和進球館'); server.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
