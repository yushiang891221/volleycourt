'use strict';
// 12-26 使用者 iPad 截圖「完全不適配」「每個玩家不同裝置我該如何處理」：各種手機、平板的大小跑一輪大廳
//   開始畫面、大廳、練習的卡片、設定、公告、關於遊戲：每一顆都要整顆在畫面裡、不躲在瀏海和時間電量下面、沒有被蓋住；大廳要填滿到最下面
//   用法：node tests/verify-lobby-devices.cjs   （SHOT=資料夾 拍照；ONLY=iPad,安卓 只跑名字有這幾個字的；PO=ja 換語言）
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-dev-')); let br = null, ws = null;
  try {
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', `--autoplay-policy=${policy}`,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])];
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


// ---- 要顧到的裝置（寬 高 左右瀏海 上面讓開 下面讓開）。多一種裝置就加一行
const DEV = [['小手機 iPhone SE', 667, 375], ['安卓窄', 640, 360], ['iPhone 14', 844, 390, 47, 0, 21], ['iPhone Pro Max', 956, 440, 62, 0, 21], ['摺疊機打開', 884, 720], ['安卓平板', 1280, 800], ['iPad mini', 1133, 744, 0, 24, 20], ['iPad Air 11', 1180, 820, 0, 32, 20], ['舊 iPad', 1024, 768, 0, 20, 0], ['iPad Pro 13', 1376, 1032, 0, 32, 20]];
const only = (process.env.ONLY || '').split(',').filter(Boolean);
// 看得到、按得到的東西：整顆在畫面裡、沒躲在瀏海或時間電量下面、沒被別的東西蓋住中間
const LOOK = (sel, L, T, R, B) => `(() => { const bad = [], seen = []; for (const e of document.querySelectorAll(${JSON.stringify(sel)})) { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 4 || s.visibility === 'hidden' || !e.checkVisibility?.({ opacityProperty: true })) continue;
  const n = (e.dataset.k || e.dataset.l2 || e.id || e.textContent.trim().slice(0, 8) || e.className); seen.push(n); const t = e.querySelector('.tx') || e, q = t.getBoundingClientRect();
  if (r.left < ${L} - 1 || r.top < ${T} - 1 || r.right > innerWidth - ${R} + 1 || r.bottom > innerHeight - ${B} + 1) bad.push(n + ' 超出 ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
  else { const h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!h || !(e.contains(h) || h.contains(e))) bad.push(n + ' 被蓋住：' + (h ? h.id || h.className : '沒有')); } } return { n: seen.length, bad }; })()`;
// 27-01-01 盃賽前 iPhone 截圖：報名後才出現的「戰術板」壓在「排行」上，這裡以前只看沒報名的大廳所以沒抓到。
//   不能壓到任何一顆鍵、卡片、聊天：把它蓋住的地方一格一格問下面是誰（卡片是斜的，只比外框會誤報），字和聊天框再比一次外框
const OVER = (sel) => `(() => { const p = document.querySelector(${JSON.stringify(sel)}); if (!p?.checkVisibility({ visibilityProperty: true })) return ['沒出現']; const r = p.getBoundingClientRect(), bad = new Set(), hit = (q) => q.width > 1 && r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 1 && r.bottom > q.top + 1;
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.add('超出畫面');
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) for (const h of document.elementsFromPoint(r.left + r.width * i / 12, r.top + r.height * j / 4)) { const k = !p.contains(h) && h.closest('#l2 :is(.l2-card, .l2-stk, .l2-chat, .l2-btn, .l2-ic, .l2-me, .l2-who), .cr-pill, #maint-banner'); if (k && k !== p) bad.add(k.dataset.k || k.dataset.m || k.textContent.trim().slice(0, 8)); }
  for (const e of document.querySelectorAll('#l2 .l2-stk b, #l2 .l2-stk svg, #l2 .l2-chat')) if (e.checkVisibility({ opacityProperty: true }) && hit(e.getBoundingClientRect())) bad.add((e.closest('.l2-stk') || e).textContent.trim().slice(0, 8)); return [...bad]; })()`;
// 01-02 訪客的大廳：鎖住的圖示和聊天不顯示、沒有鎖頭、整個畫面只說一次要登入；鎖住的每一張、那顆按鈕、左上的登入，按了都是登入
const PO = process.env.PO || 'zh', JOIN = { zh: '登入就能玩這些', en: 'Sign in to play these', ja: 'ログインで全部遊べます' }[PO];
const GUEST = `(() => { const on = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }), q = (s) => [...document.querySelectorAll('#l2 ' + s)].filter(on), j = document.querySelector('#l2 .l2-join'), r = j?.getBoundingClientRect(), bad = [];
  const top = q('.l2-top .l2-ic').map((e) => e.dataset.l2).filter((k) => k !== 'full').sort().join(); if (top !== 'info,line,news,pen,set,threads') bad.push('上面那一排是 ' + top);
  if (q('.g-lk, .guest-lock, .l2-chat').length) bad.push('還有鎖頭或聊天'); if (!j || !on(j)) return [...bad, '沒有登入的按鈕'];
  const said = document.querySelector('#l2').innerText.split(${JSON.stringify(JOIN)}).length - 1; if (said !== 1 || /登入後開放|Sign in to unlock|ログインで開放/.test(document.querySelector('#l2').innerText)) bad.push('要登入這句話說了 ' + said + ' 次');
  for (const e of q(':is(.l2-modes .l2-card, .l2-stk)')) { const c = e.getBoundingClientRect(); if (c.left < r.right && c.right > r.left && c.top < r.bottom - 1 && c.bottom > r.top + 1) bad.push('登入的按鈕壓到 ' + (e.dataset.k || e.textContent)); }
  return bad; })()`;
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`; const bad = [];
  await browser('no-user-gesture-required', async (b) => {
    // 報名了盃賽：多一顆「戰術板」，手機同時有維修倒數。積分賽、練習滑出來的時候也不能壓到
    const see2 = async (name, see) => {
      await b.ev(`(async () => { document.documentElement.classList.remove('guest'); document.querySelectorAll('#l2 .g-lk').forEach((e) => e.remove()); Object.assign(VBGuest.OPEN, VBGuest.LOCKED); window.VBPartyBridge = Object.assign(window.VBPartyBridge || {}, { cr: 1 }); await (await import('./js/cup-room.js')).setMyCup({ id: 7 }); window.VB_MAINT = ${see ? '{ at: Date.now() + 15 * 6e4, lock: 0 }' : 'null'}; dispatchEvent(new Event('vb-maint')); })()`);
      const over = async (what) => { let r; for (const t0 = Date.now(); ;) { r = []; for (const [n, s] of [['戰術板', '.cr-pill'], ['維修倒數', '#maint-banner']].slice(0, see ? 2 : 1)) for (const x of await b.ev(OVER(s))) r.push(`${n} 壓到 ${x}`); if (!r.length || Date.now() - t0 > 4000) break; await sl(200); } await b.shot(`${name}-盃賽-${what}`); for (const x of r) bad.push(`${name}・報名盃賽・${what}：${x}`); };
      if (see) await see('報名盃賽', '#l2 .cr-pill, #l2 .l2-modes .l2-card, #l2 .l2-top .l2-ic, #l2 .l2-stk, #l2 .l2-who, #l2 .l2-chat', 16); await over('大廳');
      const K = (sel, ms, yes) => b.ev(`document.querySelector('#l2 ${sel}').click()`).then(() => sl(ms)).then(async () => { if (yes && !await b.ev(yes)) bad.push(`${name}・報名盃賽：${sel} 沒打開`); });
      await K('.l2-modes [data-k=rank]', 900, `document.querySelector('#l2 .l2-rank').checkVisibility()`); await over('積分賽');
      for (const f of ['2v2', '6v6']) { await K(`.l2-rank .l2-card.big[data-k="${f}"]`, 700, `document.querySelector('#l2 .l2-rank').dataset.f === '${f}'`); await over('積分賽' + f); }
      await K('.l2-modes [data-k=rank]', 500); await K('.l2-modes [data-k=free]', 900, `document.querySelector('#l2 .l2-prac').checkVisibility()`); await over('練習'); await K('.l2-modes [data-k=free]', 500);
    };
    for (const [name, width, height, side = 0, top = 0, bottom = 0] of DEV) {
      if (only.length && !only.some((o) => name.includes(o))) continue;
      await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await b.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: side, right: side, top, bottom } });
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('po.lang', '${PO}'); sessionStorage.setItem('vb.pwa.skip', '1')`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`); await sl(500);
      const see = async (what, sel, min, T = top) => { let r; for (const t0 = Date.now(); ;) { r = await b.ev(LOOK(sel, side, T, side, 0)); if ((r.n >= min && !r.bad.length) || Date.now() - t0 > 5000) break; await sl(200); }   /* 線上機器慢、動畫還沒停：最多等 5 秒，排好就過 */ await b.shot(`${name}-${what}`); if (r.n < min) bad.push(`${name}・${what} 只看到 ${r.n} 個（要 ${min}）`); for (const x of r.bad) bad.push(`${name}・${what}：${x}`); };
      await see('開始', '#start', 1);
      await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me') && !!document.querySelector('#lobby-net')`); await sl(700);
      await see('訪客大廳', '#l2 .l2-modes > *, #l2 .l2-top .l2-ic, #l2 .l2-stk, #l2 .l2-who', 16); for (const x of await b.ev(GUEST)) bad.push(`${name}・訪客大廳：${x}`);
      for (const k of ['.l2-join', '.l2-me', '[data-k=rank]', '[data-k=room]', '[data-k=cup]', '.l2-stk:nth-of-type(1)', '.l2-stk:nth-of-type(2)', '.l2-stk:nth-of-type(3)']) {
        await b.tap(await b.at('#l2 ' + k)); try { await b.until('登入', `!!document.querySelector('.acct .acct-skip')`, 5000); await b.ev(`document.querySelector('.acct .acct-skip').click()`); await sl(200); if (await b.ev(`!!document.querySelector('.acct')`)) throw 0; } catch (e) { bad.push(`${name}・訪客大廳：按 ${k} 沒有開登入，或按「先不登入」後又跳出來`); await b.ev(`document.querySelectorAll('.acct').forEach((e) => e.remove())`); } }
      await b.ev(`document.querySelector('#l2 .l2-modes [data-k=free]').click()`); await sl(600); if (await b.ev(`document.querySelector('#l2 .l2-join').checkVisibility({ visibilityProperty: true })`)) bad.push(`${name}・訪客大廳：選練習的時候登入的按鈕要收走`); await b.ev(`document.querySelector('#l2 .l2-modes [data-k=free]').click()`); await sl(500);
      // 訪客看不到的也攤出來量：四張玩法卡（照登入後的順序）、上面十二顆
      await b.ev(`document.documentElement.classList.remove('guest'); document.querySelectorAll('#l2 .g-lk').forEach((e) => e.remove()); document.querySelectorAll('.l2-top .l2-ic').forEach((e) => { e.hidden = false; });
        const m = document.querySelector('#l2 .l2-modes'); m.classList.add('lead'); for (const e of [...m.children]) if (!['rank', 'room', 'cup', 'free'].includes(e.dataset.k)) e.remove(); ['rank', 'room', 'cup', 'free'].forEach((k, i) => { const e = m.querySelector('[data-k=' + k + ']'); e.style.setProperty('--i', 3 - i); m.append(e); }); 1`);
      const Z = await b.ev(`[getComputedStyle(document.documentElement).getPropertyValue('--m-zoom'), document.querySelector('#l2').getBoundingClientRect().bottom]`); if (Math.abs(Z[1] - height) > 1) bad.push(`${name} 大廳沒有填滿到最下面 ${Z[1]}／${height}`);
      await see('大廳', '#l2 .l2-modes .l2-card, #l2 .l2-top .l2-ic, #l2 .l2-stk, #l2 .l2-who, #l2 .l2-chat', 15);
      await see2(name, see);
      const open = async (k, box, min) => { await b.ev(`document.querySelector('#l2 .l2-modes [data-k=${k}]').click()`); await sl(900); await see(k, box, min); await b.ev(`document.querySelector('#l2 .l2-modes [data-k=${k}]').click()`); await sl(500); };
      await open('free', '#l2 .l2-prac .l2-card, #l2 .l2-modes [data-k=free]', 4);
      for (const [k, id] of [['set', 'dialog.vb-settings'], ['news', '#lobby-news'], ['info', '#about-game']]) { await b.ev(`document.querySelector('.l2-ic[data-l2=${k}]').click()`); try { await b.until(k, `document.querySelector('${id}')?.open`, 6000); await sl(700); await see(k, `${id}, ${id} > header button`, 1); await b.ev(`document.querySelector('${id}').close()`); await sl(400); } catch (e) { bad.push(`${name}・${k} 打不開`); } }
      console.log(`  ${name} ${width}×${height}：放大 ${(+Z[0]).toFixed(2)}`);
    }
    for (const [name, width, height] of [['電腦', 1280, 720], ['矮電腦', 1366, 640], ['大電腦', 1920, 1080]]) {   // 電腦只看報名盃賽（其他的 verify-lobby-4v4 有看）
      if (only.length && !only.some((o) => name.includes(o))) continue;
      await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await b.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 0, right: 0, top: 0, bottom: 0 } });
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`); await sl(500);
      await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me')`); await sl(700);
      await see2(name); console.log(`  ${name} ${width}×${height}：報名盃賽`);
    }
    await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });   // 下面的 iPad 要有觸控
    assert.deepEqual(b.errs, [], '網頁錯誤');
    // 12-28 有人反映「iPad 沒辦法玩」：進不去的三種 iPad，畫面要寫對他有用的話（以前叫他轉「手機」、更新「iPhone」）
    const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'; let sid = 0;
    if (!only.length) for (const [n, width, height, sw, sh, old, want] of [['iPad 直拿', 820, 1180, 820, 1180, 0, '請把 iPad 橫著拿'], ['iPad 分割畫面', 590, 820, 820, 1180, 0, '請把遊戲視窗放到最大，iPad 橫著拿'], ['iPhone 選電腦版網站', 393, 760, 393, 852, 0, '為了更好的體驗，請將手機轉過來'], ['iPadOS 15', 1180, 820, 820, 1180, 1, '請把 iPad 更新到 iPadOS 16.4 以上。沒辦法更新的舊機型，請改用別的裝置玩']]) {
      if (sid) await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sid });
      await b.send('Emulation.setUserAgentOverride', { userAgent: MAC, platform: 'MacIntel' }); await b.send('Emulation.setDeviceMetricsOverride', { width, height, screenWidth: sw, screenHeight: sh, deviceScaleFactor: 1, mobile: true, screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
      const r = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: old ? 'HTMLScriptElement.supports = () => false;' : ';' }); sid = r?.identifier ?? r?.result?.identifier;
      await b.send('Page.navigate', { url: base + 'index.html?ui=new&n=' + encodeURIComponent(n) }); await b.until(n + ' 要寫「' + want + '」', `location.search.includes(${JSON.stringify(encodeURIComponent(n))}) && (document.querySelector('dialog.m-rotate[open]') || ${old} && document.body)?.innerText.includes(${JSON.stringify(want)})`, 15000);
    }
  });
  if (bad.length) { console.log(bad.join('\n')); console.log(`FAIL ${bad.length} 處：${bad.slice(0, 3).join('；')}`); server.close(); process.exit(1); }
  console.log('PASS 各種手機、平板大小的大廳'); server.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
