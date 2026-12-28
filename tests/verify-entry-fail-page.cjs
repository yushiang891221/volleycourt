'use strict';
// 12-27 使用者「改」：載入球館時，瀏覽器外掛、排版警告這種無害的小錯誤不再跳「球館載入失敗」；真的失敗照樣說、記下原因，不會一直停在載入畫面
//   無畫面瀏覽器真的開球館（外面的網路全部擋掉）。用法：node tests/verify-entry-fail-page.cjs   （SHOT=資料夾 順便拍照；GPU=1 用顯示卡）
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
let stale = 0, lost = '', logs = [];   // lost＝假裝載不到的檔；logs＝網頁送出來的錯誤紀錄
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  if (u === '/api/log') { let s = ''; q.on('data', (d) => { s += d; }); q.on('end', () => { try { logs.push(...JSON.parse(s).items); } catch (_) { /* 不是紀錄 */ } r.writeHead(204); r.end(); }); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(root) || (lost && u === lost)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } if (u === '/js/jersey-cloth.js' && stale > 0) { stale--; d = d.toString().replace(/settleRest/g, 'settleOld'); }   /* 假裝換版時拿到舊檔 */ if (u === '/js/err-report.js') d = d.toString().replace("(env !== 'dev' || ", '(true || '); /* 本機平常不送紀錄，這裡要看 */ r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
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
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-fail-')); profs.push(prof);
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
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (!localStorage.getItem('vb.trial.done')) { localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.lang', 'zh'); } } catch (e) {}` });
    if (MOBILE) { await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await send('Emulation.setTouchEmulationEnabled', { enabled: true }); }

    // 測試瀏覽器會被當成爬蟲、不送紀錄 → 換成一般手機的名字
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
    const URL0 = 'gym.html?site=bs-shenjing&practice=1&vsai=2v2&lv=3&debug' + PWA, IN = `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, SAY = `(() => { const p = document.getElementById('entry-fail'); return p && !p.hidden && !document.getElementById('game-loading').hidden ? p.textContent : ''; })()`;
    // 進場前跑一段；失敗那行字出現過就記下來
    let hook = null; const before = async (source) => { if (hook) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: hook }); hook = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__said = []; document.addEventListener('DOMContentLoaded', () => { const p = document.getElementById('entry-fail'); if (p) new MutationObserver(() => { if (!p.hidden) __said.push(p.textContent); }).observe(p, { attributes: true }); });${source}` })).result.identifier; };
    const rec = async (what, f) => { for (let i = 0; i < 50; i++) { const x = logs.find(f); if (x) return x; await sl(200); } throw new Error(`沒有記到：${what}　${JSON.stringify(logs).slice(0, 600)}`); };
    const bad = (m, f) => `window.dispatchEvent(new ErrorEvent('error', { message: ${JSON.stringify(m)}, filename: ${f}, lineno: 7 }));`;

    // 1. 無害的三種（排版警告、外掛、別的網站的程式）：照常進場、不說失敗，只記一筆
    logs = []; await before(`document.addEventListener('DOMContentLoaded', () => { ${bad('ResizeObserver loop completed with undelivered notifications.', 'location.href')} ${bad('TypeError: x is null', `'safari-web-extension://abc/content.js'`)} ${bad('Script error.', `''`)} });`);
    await go(URL0); await until('有無害錯誤也要進場', IN, 150000); assert.deepEqual(await ev('__said'), [], '無害的錯誤不能說失敗');
    const s1 = await rec('略過的錯誤', (x) => /略過無害/.test(x.msg)); assert.match(s1.ctx.err, /ResizeObserver/); assert.equal(logs.filter((x) => /略過無害/.test(x.msg)).length, 1, '一頁只記一筆'); assert(!logs.some((x) => /進場失敗/.test(x.msg)));
    ok('排版警告、外掛、別的網站的錯：照常進場，只記一筆');

    // 2. 遊戲自己的錯：說失敗、記下原因；後來其實載好了，那行字要收掉、照樣進場
    logs = []; await before(`document.addEventListener('DOMContentLoaded', () => { ${bad('TypeError: 測試用的錯', `location.origin + '/js/test.js?v=1'`)} });`);
    await go(URL0); await until('後來載好要能進場', IN, 150000); assert.deepEqual([...new Set(await ev('__said'))], ['球館載入失敗，請重新整理或回大廳重試'], '遊戲自己的錯要說'); assert.equal(await ev(`document.getElementById('entry-fail').hidden`), true, '進場後那行字要收掉');
    const s2 = await rec('失敗的原因', (x) => /進場失敗/.test(x.msg)); assert.equal(s2.ctx.err, 'TypeError: 測試用的錯'); assert.equal(s2.ctx.at, '/js/test.js:7');
    ok('遊戲自己的錯：說失敗、記下原因；後來載好照樣進場');

    // 3. 主程式要的檔載不到：先自動重新整理一次，還是不行就說失敗；檔案好了再重新整理進得去
    logs = []; lost = '/js/fp-arms.js'; await before(''); await go(URL0); const say = await until('主程式載不到要說失敗', SAY, 60000); assert.match(say, /球館載入失敗/); await shot('主程式載不到');
    const s3 = await rec('主程式載不到', (x) => /進場失敗/.test(x.msg)); assert.equal(s3.ctx.err, '遊戲程式載不到'); assert.equal(s3.ctx.retried, 1, '要先自動重試過一次'); assert.equal(logs.filter((x) => /進場失敗/.test(x.msg)).length, 1);
    lost = ''; await send('Page.reload'); await until('重新整理後進得去', IN, 150000);
    ok('主程式載不到：自動重試一次、說失敗、記下原因，之後重新整理進得去');

    // 3b. 12-28 換版那一刻新舊程式混到（新的 avatar-real 配舊的 jersey-cloth）：自己重新載入一次就進得去、不說失敗；一直不對只重載一次就說失敗，不會一直轉
    logs = []; await ev(`sessionStorage.removeItem('vb.loadRetry')`); stale = 1; await before(`if (top === self) sessionStorage.opens = (+sessionStorage.opens || 0) + 1; document.addEventListener('DOMContentLoaded', () => { const p = document.getElementById('entry-fail'); if (p) new MutationObserver(() => { if (!p.hidden) sessionStorage.said = p.textContent; }).observe(p, { attributes: true }); });`);
    await ev(`sessionStorage.opens = 0; delete sessionStorage.said; 1`); await go(URL0); await until('混到舊檔要自己重新載入、進得去', IN, 150000); assert.equal(await ev('sessionStorage.opens'), '2', '只重新載入一次'); assert.equal(await ev('sessionStorage.said || ""'), '', '不能先說失敗');
    await rec('混到舊檔', (x) => /新舊程式混到/.test(x.msg)); assert(!logs.some((x) => /進場失敗/.test(x.msg)));
    logs = []; stale = 99; await ev(`sessionStorage.removeItem('vb.loadRetry'); sessionStorage.opens = 0; 1`); await go(URL0); assert.match(await until('一直是舊檔要說失敗', SAY, 60000), /球館載入失敗/); await sl(4000); assert.equal(await ev('sessionStorage.opens'), '2', '不能一直重新載入'); await rec('混到後失敗', (x) => /進場失敗/.test(x.msg) && /settleRest/.test(x.ctx.err));
    stale = 0; errs.length = 0; await before('');
    ok('換版時新舊程式混到：自動重新載入一次就進得去；一直不對只重載一次、說失敗');

    // 4. 3D 開不起來：照樣說，並記下原因
    logs = []; await before(`{ const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }`);
    await go(URL0); assert.match(await until('3D 開不起來要說', SAY, 60000), /3D 畫面開不起來/); await rec('3D 開不起來', (x) => /進場失敗：3D 畫面開不起來/.test(x.msg)); await before(''); await send('Page.reload'); await until('3D 好了再進得去', IN, 150000);
    ok('3D 開不起來：照樣說失敗、記下來，好了再進得去');

    // 5. 略過之後真的停住（主程式一直沒來）：60 秒後還是要說，不能一直停在載入畫面。時間用假的往前撥
    logs = []; await before(`{ const s = document.addEventListener.bind(document); const n = Date.now.bind(Date); let add = 0; Date.now = () => n() + add; s('DOMContentLoaded', () => { document.getElementById('entry-progress').value = 0; ${bad('Script error.', `''`)} window.entryProgress = () => {}; window.entryRankedReady = () => new Promise(() => {}); add = 61000; }); }`);
    await go(URL0); assert.match(await until('停住要說失敗', SAY, 40000), /球館載入失敗/); const s5 = await rec('停住的原因', (x) => /進場失敗/.test(x.msg)); assert.equal(s5.ctx.err, 'Script error.'); assert.equal(typeof s5.ctx.stuck, 'number');
    ok('略過之後真的停住：還是會說失敗');
    console.log('PASS 無害的小錯誤不擋進場，真的失敗照樣說、記下原因');
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); server.close(); await sl(500); for (const p of profs) try { fs.rmSync(p, { recursive: true, force: true }); } catch (_) { /* 之後系統會清 */ } }
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message || e); process.exit(1); });
