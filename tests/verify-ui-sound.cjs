'use strict';
// 12-25 使用者「我覺得按大廳介面的每個按鈕都可以有聲音」：大廳按鍵聲（js/ui-sound.js）
//   1. 大廳和打開的面板裡，看得到、按得下去的每一顆都有聲音；真的按一下只響一次
//   2. 關閉、返回輕一點，開打、確認重一點；按不下去的、空白處、滑動捲畫面都不出聲
//   3. 靜音、主音量 0、擊球等音效 0 都不出聲；大小聲跟著設定
//   電腦、手機都過。用法：node tests/verify-ui-sound.cjs   （SHOT=資料夾 順便拍照）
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-sound-')); let br = null, ws = null;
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

const log = (m) => console.log('  過 ' + m);
let base = '';
// 現在畫面上每一顆看得到、沒被蓋住的按鈕，和它會響哪一種
const LIST = `[...document.querySelectorAll('button, a[href], select, summary, [role="button"], [role="tab"], label')].filter((b) => {
  const r = b.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || b.matches(':disabled, [aria-disabled="true"]') || b.closest('[aria-disabled="true"]')) return false;
  if (b.matches('label') && (!b.control || b.control.matches('textarea, input:not([type="checkbox"]):not([type="radio"])'))) return false;
  const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && b.contains(t); })
  .map((b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { name: (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 16) + '｜' + b.className, send: !!b.closest('#chat') && b.matches('.orange, [type="submit"]'), kind: VBUiSound.kind({ target: t, composedPath: () => [t] }) }; })`;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  for (const phone of [false, true]) await browser('document-user-activation-required', async (b) => {
    const who = phone ? '手機' : '電腦', press = phone ? b.tap : b.click;
    if (phone) { await b.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: true }); }
    await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
    await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); sessionStorage.setItem('vb.pwa.skip', '1')`);
    await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && !!window.VBUiSound && document.getElementById('intro')?.open`); await sl(800);
    const n = () => b.ev(`VBUiSound.count`), sum = (c) => c.tap + c.go + c.back;
    const once = async (what, sel, want) => { const a = await n(); await press(await b.at(sel)); await sl(450); const z = await n(); assert.equal(sum(z) - sum(a), 1, `${who}${what}要剛好響一次，結果 ${JSON.stringify([a, z])}`); if (want) assert.equal(z[want] - a[want], 1, `${who}${what}要是 ${want}，結果 ${JSON.stringify([a, z])}`); };
    const all = async (what, least) => { const l = await b.ev(LIST); assert(l.length >= least, `${who}${what}只找到 ${l.length} 顆按鈕`); const no = l.filter((x) => !x.kind && !x.send); assert.deepEqual(no, [], `${who}${what}有按鈕沒聲音`); return l; };

    await once('按開始', '#start', 'go'); assert.equal(await b.ev(`VBVol.ctx().state`), 'running', '第一下按鍵就要能出聲');
    await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-card')`); await sl(1500); await b.shot(who + '-大廳');
    const lobby = await all('大廳', 12); log(`${who}大廳 ${lobby.length} 顆按鈕都有聲音`);
    await once('設定', '.l2-top button:nth-last-of-type(1)');
    await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
    await b.ev(`document.getElementById('system-settings').click()`); await b.until('設定打開', `!!document.querySelector('dialog[open] [role="tab"]')`); await sl(400); await b.shot(who + '-設定');
    const tabs = await b.ev(`document.querySelectorAll('dialog[open] [role="tab"]').length`); let total = 0;
    for (let i = 0; i < tabs; i++) { await b.ev(`document.querySelectorAll('dialog[open] [role="tab"]')[${i}].click()`); await sl(150); total += (await all('設定第 ' + (i + 1) + ' 頁', 2)).length; }
    await b.ev(`document.querySelectorAll('dialog[open] [role="tab"]').forEach((t, i) => t.dataset.t = i)`); await once('設定的分頁', 'dialog[open] [data-t="1"]', 'tap');
    log(`${who}設定 ${tabs} 個分頁、共 ${total} 顆都有聲音，按一下只響一次`);

    // 按不下去的、空白、標籤加勾選框、程式代按、滑動
    await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.body.insertAdjacentHTML('beforeend', '<dialog id="us" style="width:420px;height:260px;overflow:auto"><button id="us-no" disabled>不能按</button> <button id="us-lock" aria-disabled="true">鎖住</button> <label id="us-l"><input type="checkbox"> 勾選</label> <button id="us-x">取消</button> <button id="us-ok" class="orange">確定</button><p id="us-p" style="height:60px;margin:20px 0">空白處</p><button id="us-m" style="display:block">中間</button><div style="height:900px"></div></dialog>'); document.getElementById('us').showModal()`); await sl(150);
    for (const [what, sel] of [['按不下去的', '#us-no'], ['鎖住的', '#us-lock'], ['空白處', '#us-p']]) { const a = await n(); await press(await b.at(sel)); await sl(350); assert.deepEqual(await n(), a, who + what + '不能出聲'); }
    await once('勾選框的字', '#us-l', 'tap'); await once('取消', '#us-x', 'back'); await once('確定', '#us-ok', 'go');
    { const a = await n(); await b.ev(`document.getElementById('us-ok').click()`); await sl(100); assert.deepEqual(await n(), a, '程式代按不能多響一次'); }
    if (phone) { const a = await n(), [x, y] = await b.at('#us-m'); await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 8; i++) await b.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 12 }] }); await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sl(400); assert.deepEqual(await n(), a, '手指滑動不能出聲'); await b.ev(`document.getElementById('us').scrollTop = 0`); }
    for (const off of [{ mute: true }, { volume: 0 }, { sfx: 0 }]) { await b.ev(`VBSettings.update({ mute: false, volume: 100, sfx: 100, ...${JSON.stringify(off)} })`); await sl(450); const a = await n(); await press(await b.at('#us-ok')); await sl(350); assert.deepEqual(await n(), a, `${who}${JSON.stringify(off)} 不能出聲`); }
    await b.ev(`VBSettings.update({ mute: false, volume: 100, sfx: 100 })`); await sl(100); await once('打開聲音後', '#us-ok', 'go');
    log(`${who}：按不下去、空白處${phone ? '、滑動' : ''}、靜音都不出聲；取消輕、確定重`);
    if (!phone) {
      const lv = await b.ev(`(async () => { const o = {}; for (const [k, v] of [['tap', 1], ['go', 1], ['back', 1], ['half', .5]]) { const c = new OfflineAudioContext(1, 14400, 48000); VBUiSound.play(c, k === 'half' ? 'go' : k, v, .002); const d = (await c.startRendering()).getChannelData(0); let e = 0, p = 0, end = 0; d.forEach((x, i) => { e += x * x; p = Math.max(p, Math.abs(x)); if (Math.abs(x) > .002) end = i; }); o[k] = { e: Math.sqrt(e), p, ms: end / 48 }; } return o; })()`);
      console.log('  大小聲', JSON.stringify(lv)); assert(lv.go.e > lv.tap.e && lv.tap.e > lv.back.e && lv.back.p > 0.02, '重、一般、輕的大小聲順序不對'); assert(lv.go.p < 0.6, '太大聲'); assert(lv.go.ms < 200, '太長'); assert(lv.half.e < lv.go.e * 0.75, '音量調小要變小聲');
    }
    assert.deepEqual(b.errs, [], '網頁錯誤');
  });
  server.close(); console.log('verify-ui-sound 全過'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
