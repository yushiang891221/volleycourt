'use strict';
// 12-27 玩家回報「右上角的兩個按鍵都不能點，打完結算都不能點」：另一指還按著時瀏覽器不送 click（src/gym/game/17-z-tap.js 補上）
//   無畫面瀏覽器真的開球館、送真的多指觸控。用法：node tests/verify-tap-multi.cjs   （SHOT=資料夾 順便拍照；GPU=1 用顯示卡；SLOW=6 放慢幾倍）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', MOBILE = true;
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
let logs = [];   // logs＝網頁送出來的錯誤紀錄
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  if (u === '/api/log') { let s = ''; q.on('data', (d) => { s += d; }); q.on('end', () => { try { logs.push(...JSON.parse(s).items); } catch (_) { /* 不是紀錄 */ } r.writeHead(204); r.end(); }); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(root)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } if (u === '/js/err-report.js') d = d.toString().replace("(env !== 'dev' || ", '(true || '); /* 本機平常不送紀錄，這裡要看 */ r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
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
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'tap-')); profs.push(prof);
      const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, `--window-size=${MOBILE ? '844,390' : SHOT ? '1280,720' : '640,360'}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])];
      if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
      br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true });
      if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
      for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒好 */ } }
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
      else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n').slice(0, 3).join(' ').slice(0, 300));
      else if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    };
    const send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => { pend.delete(i); j(new Error('瀏覽器 60 秒沒回應：' + method)); }, 60000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, expression, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { let v; try { v = await ev(expression); } catch (_) { /* 正在換頁 */ } if (v) return v; await sl(200); } throw new Error(`等不到：${what}（${await ev('location.href').catch(() => '')}）${errs.join('；')}`); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    const go = async (u) => { await send('Page.navigate', { url: base + u }); await sl(300); };
    const ok = (t) => console.log('過：' + t), PWA = MOBILE ? '&pwa=skip' : '';
    const quiet = (what) => { assert.deepEqual(outside.filter((u) => /supabase|\/api\/|^WS|playone/.test(u)), [], what + '：不能連資料庫、台北、大廳'); assert.deepEqual(errs, [], what + '：網頁錯誤'); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' }); await send('Emulation.setLocaleOverride', { locale: 'zh-TW' });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.addEventListener('pointerdown', (e) => { if (window.__late) e.stopImmediatePropagation(); }, true); try { if (!localStorage.getItem('vb.trial.done')) { localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.lang', 'zh'); } } catch (e) {}` });
    if (MOBILE) { await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await send('Emulation.setTouchEmulationEnabled', { enabled: true }); }


    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });   // 測試瀏覽器會被當成爬蟲、不送紀錄
    await go('gym.html?site=bs-shenjing&practice=1&vsai=2v2&lv=3&debug' + PWA); await until('進場', `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000); await sl(1500);
    // 記每顆鍵真的動作幾次（掛在鍵上，比補救的程式晚收到：被吞掉的不會算）
    await ev(`window.N = {}; document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const k = b.id || b.className.replace(' tap-on', ''); N[k] = (N[k] || 0) + 1; } }, true); void 0`);
    const F = new Map(), T = async (type, L) => { const r = await send('Input.dispatchTouchEvent', { type, touchPoints: L.map(([id, p]) => ({ id, x: p[0], y: p[1] })) }); if (r.error) throw new Error('送觸控失敗：' + r.error.message); };
    const down = async (id, p) => { F.set(id, p); await T('touchStart', [[id, p]]); }, up = async (id) => { const p = F.get(id); F.delete(id); await T('touchEnd', [[id, p]]); };   // 放開要送「放開的那一指」，送剩下的會放錯
    // 手指的紀錄：沒過時印出來，看得出是沒送到、被瀏覽器取消、還是按太久。時間：真的發生／輪到網頁處理
    await ev(`window.TR = []; for (const t of ['touchstart', 'touchend', 'touchcancel', 'pointercancel', 'click']) window.addEventListener(t, (e) => { TR.push([t, e.target.id || e.target.tagName, Math.round(e.timeStamp), Math.round(performance.now()), e.touches ? e.touches.length : '']); }, true); void 0`);
    let miss = '', held = 0;   // held＝整支檢查裡，按下到放開最久隔多久（線上機器有多慢）
    const trace = () => ev('JSON.stringify(TR.slice(-12))');
    const at = (sel) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const tap = async (sel, wait = 600) => { const p = await at(sel); await ev('N = {}; TR = []; void 0'); await down(9, p); await sl(70); await up(9); for (let i = 0; i < 25 && !Object.keys(await ev('N')).length; i++) await sl(200); if (!Object.keys(await ev('N')).length) miss = '　' + await trace(); const L = await ev(`(() => { const a = TR.find((x) => x[0] === 'touchstart'), b = TR.find((x) => x[0] === 'touchend'); return a && b ? Math.min(b[2] - a[2], b[3] - a[3]) : 0; })()`); held = Math.max(held, L);   /* GitHub 很慢：先等到有反應，再等看會不會多一下 */ await sl(wait); return ev('N'); };
    const more = () => ev(`document.body.classList.contains('touch-more')`);
    const both = async (what) => {
      assert.deepEqual(await tap('#tmenu'), { tmenu: 1 }, what + '：☰ 要剛好動作一次' + miss); assert.equal(await more(), true, what + '：選單要打開');
      assert.deepEqual(await tap('#tmenu'), { tmenu: 1 }, what + '：☰ 再按要剛好一次' + miss); assert.equal(await more(), false, what + '：選單要關上');
      assert.deepEqual(await tap('#tview'), { tview: 1 }, what + '：視角要剛好動作一次' + miss);
    };
    const START = [170, 270], hold = async (what, p) => { await down(1, p); await sl(200); await both(what); await up(1); await sl(250); };
    if (process.env.SLOW) await send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW });   // 模擬慢手機、慢機器
    await both('沒按別的'); await hold('按著搖桿', START); await hold('按著「接」', await at('[data-act=bump]')); await hold('拖著右半邊', [600, 120]);
    ok('☰、視角：沒按別的、按著搖桿、按著接、拖著右半邊，都剛好動作一次');

    // 瀏覽器該送 click 卻沒送（iPhone 可能這樣）：0.35 秒後補、記一筆；晚到的那個要吞掉
    logs = [];
    const fake = (late) => ev(`(async () => { const b = document.getElementById('tmenu'), r = b.getBoundingClientRect(), x = r.left + 10, y = r.top + 10, t = new Touch({ identifier: 77, target: b, clientX: x, clientY: y }); N = {};
      b.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], changedTouches: [t] })); await new Promise((r) => setTimeout(r, 60)); b.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [t] })); await new Promise((r) => setTimeout(r, ${late})); return N; })()`);   // 只有觸控、沒有 click
    const M = await at('#tmenu'); assert.deepEqual(await fake(500), { tmenu: 1 }, '沒送 click 要補一下');
    await ev('window.__late = 1; void 0'); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: M[0], y: M[1], button: 'left', clickCount: 1 }); await ev('window.__late = 0; void 0');
    await sl(200); assert.deepEqual(await ev('N'), { tmenu: 1 }, '補過以後遲到的 click 要吞掉'); assert.equal(await more(), true); assert.deepEqual(await tap('#tmenu'), { tmenu: 1 }, '下一下照常'); assert.equal(await more(), false);
    ok('瀏覽器沒送 click：自己補一下，遲到的不會變成按兩下');

    // 斜角被切掉的左上、右下：以前穿到球場，現在算點到鍵；球場不會收到
    await ev(`window.PD = 0; document.elementFromPoint(document.getElementById('tmenu').getBoundingClientRect().left + 2, document.getElementById('tmenu').getBoundingClientRect().top + 2).addEventListener('pointerdown', () => { PD++; }); void 0`);
    for (const [w, cx, cy] of [['左上角', 0.04, 0.06], ['右下角', 0.96, 0.94]]) { const p = await ev(`(() => { const r = document.getElementById('tmenu').getBoundingClientRect(), x = r.left + r.width * ${cx}, y = r.top + r.height * ${cy}; return [x, y, document.elementFromPoint(x, y).tagName]; })()`); assert.equal(p[2], 'CANVAS', w + '：這裡本來會點到球場');
      const was = await more(); await ev('N = {}; void 0'); await down(9, p); await sl(70); await up(9); for (let i = 0; i < 25 && !(await ev('N')).tmenu; i++) await sl(200); await sl(500); assert.equal((await ev('N')).tmenu, 1, w + '：要剛好動作一次'); assert.equal(await more(), !was, w); }
    assert.equal(await ev('PD'), 0, '球場不能同時收到');
    ok('斜角鍵的四個角都點得到，球場不會一起收到');

    // 滑開、按太久都不算點
    { const p = await at('#tmenu'); await ev('N = {}; void 0'); await down(1, START); await down(9, p); F.set(9, [p[0] - 60, p[1] + 60]); await T('touchMove', [[9, F.get(9)]]); await up(9); await sl(500); assert.deepEqual(await ev('N'), {}, '滑開不算'); await down(9, p); await sl(3300); await up(9); await sl(500); assert.deepEqual(await ev('N'), {}, '按太久不算'); await up(1); await sl(200); }
    // 被看不見的東西蓋住：不硬點，記下是誰蓋住
    await ev(`{ const d = document.createElement('div'); d.id = 'cover-test'; d.style.cssText = 'position:fixed;inset:0;z-index:99999'; document.body.append(d); }`); assert.deepEqual(await tap('#tmenu'), {}, '蓋住時不能穿過去點');
    await sl(1800); await ev(`document.getElementById('cover-test').remove(); window.errReport.flush(); void 0`); await sl(400);
    { const a = logs.find((x) => /點了沒反應/.test(x.msg)), b = logs.find((x) => /被蓋住/.test(x.msg)); assert(/^#t(menu|view)$/.test(a?.ctx?.key) && a.ctx.was === 1 && typeof a.ctx.late === 'number', JSON.stringify(logs).slice(0, 500)); assert.deepEqual([b?.ctx?.key, b?.ctx?.top], ['#tmenu', '#cover-test']); }
    ok('滑開、按太久不算；被蓋住不會穿過去點，紀錄寫得出最上層是什麼');

    // 按著搖桿一路到結算：手指沒放，結算的鍵也要點得到
    await down(1, START); await sl(200);
    await ev(`(() => { const V = __gym.vm; V.sc[0] = V.to - 1; V.sc[1] = 3; V.phase = 'rally'; V.touch = { team: 0, n: 1, last: 'me' }; __gym.vmPoint(0, '球落地', 'land'); })()`); await until('結算', `!!document.querySelector('#mr-panel .mr-leave') && !document.getElementById('mr-panel').hidden`, 60000); await sl(1500); await shot('結算');
    assert.equal(await ev(`document.getElementById('joy').classList.contains('live')`), false, '結算時搖桿要當放開');
    await tap('#mr-panel .mr-peek'); assert.equal(await ev(`document.getElementById('mr-panel').classList.contains('peek')`), true, '看球場'); await tap('#mr-panel .mr-unpeek'); assert.equal(await ev(`document.getElementById('mr-panel').classList.contains('peek')`), false, '回到結算');
    // 12-28 斜角：點在結算鍵切掉的角（那裡最上層是鍵的底，不是鍵）也要有反應
    { const c = await ev(`(() => { const b = document.querySelector('#mr-panel .mr-go'), r = b.getBoundingClientRect(); for (const [x, y] of [[r.left + 1.5, r.top + 1.5], [r.right - 1.5, r.bottom - 1.5], [r.right - 1.5, r.top + 1.5], [r.left + 1.5, r.bottom - 1.5], [r.left - 3, r.top + r.height / 2]]) { const e = document.elementFromPoint(x, y); if (e && e !== b && !b.contains(e) && e.contains(b)) return [x, y]; } return null; })()`);
      assert(c, '找不到結算鍵旁邊的空角'); await ev(`window.__go = 0; document.querySelector('#mr-panel .mr-go').addEventListener('click', (e) => { __go++; e.stopImmediatePropagation(); }, { capture: true, once: true }); void 0`);
      await up(1); await sl(100); await down(2, c); await sl(60); await up(2); await sl(500); assert.equal(await ev('__go'), 1, '點結算鍵切掉的角要有反應'); await down(1, START); await sl(150); }
    await tap('#mr-panel .mr-go', 1200); assert.equal(await ev(`document.getElementById('mr-panel').hidden && __gym.vm.on`), true, '再打一場'); await up(1);
    ok('結算：手指還按著搖桿，看球場、再打一場都點得到');
    assert.deepEqual(errs, [], '網頁錯誤');
    console.log(`NOTE 一般點一下，按下到放開最久隔 ${held} 毫秒（以前超過 1000 就不算點）`);
    console.log('PASS 手機另一指按著時，右上角和結算的鍵都點得到');
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); server.close(); await sl(500); for (const p of profs) try { fs.rmSync(p, { recursive: true, force: true }); } catch (_) { /* 之後系統會清 */ } }
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message || e); process.exit(1); });
