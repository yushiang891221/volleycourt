'use strict';
// 12-24 使用者「音樂不是從進網頁就開始播」「開始遊戲畫面是沒有聲音的」：開始畫面的音樂和右上角喇叭（js/bgm.js、sw.js）
//   1. 瀏覽器放行：一打開就有音樂；靜音的人不播、不下載
//   2. 瀏覽器擋住：沒點之前一個位元組都不下載；點空白處、點喇叭都會出聲而且不會進遊戲；手機第一下就要有
//   3. 喇叭：有聲音時點＝靜音（存起來），重新打開還是靜音，再點就恢復
//   4. 新舊兩種開始畫面都過；舊大廳抽到雪地放聖誕歌
//   5. 存素材的程式（sw.js）：歌邊下載邊播，不用等整首；只下載一次，下次打開不再下載
// 用法：node tests/verify-title-music.cjs   （SHOT=資料夾 順便拍照）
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
let songs = [], slow = 0;   // songs＝被下載的歌；slow＝每 64 KB 停幾毫秒（假裝網路慢）
const server = http.createServer(async (q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
  if (u === '/sw.js') { const a = String(d), b = a.replace(/^const DEV = .*$/m, 'const DEV = false;'); assert.notEqual(a, b); d = Buffer.from(b); }   // 本機平常不存素材，這裡要測
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  if (path.extname(f) === '.mp3') h['content-type'] = 'audio/mpeg';
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (u.startsWith('/assets/bgm/')) songs.push(path.basename(u));
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  h['content-length'] = d.length; r.writeHead(code, h);
  if (!slow || !u.startsWith('/assets/bgm/')) { r.end(d); return; }
  for (let i = 0; i < d.length && !r.destroyed; i += 65536) { r.write(d.subarray(i, i + 65536)); await sl(slow); }
  r.end();
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function browser(policy, fn) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'title-music-')); let br = null, ws = null;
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
    // userGesture 一定是 false：檢查程式自己不能算玩家點擊
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: false }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, x, ms = 20000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(x)) return Date.now() - t0; } catch (_) { /* 正在換頁 */ } await sl(50); } throw new Error(`等不到：${what}；${JSON.stringify(await now().catch(() => ''))} ${errs.slice(-2).join('｜')}`); };
    const now = () => ev(`({ level: VBBgm.level(), off: document.getElementById('ts-sound')?.classList.contains('off'), label: document.getElementById('ts-sound')?.getAttribute('aria-label'), intro: document.getElementById('intro').open, mute: VBSettings.values.mute, venue: window.PO_LOBBY_VENUE || '' })`);
    const open = async (q = '', store = {}, sw = false) => {
      await send('Page.navigate', { url: base + 'privacy.html' }); await until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await ev(`localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v); sessionStorage.setItem('vb.pwa.skip', '1'); ${sw ? '' : `for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k);`}`.replace(/^/, '(async () => {') + '})()');
      songs = []; await send('Page.navigate', { url: base + 'index.html?' + q }); await until('開始畫面', `location.pathname === '/index.html' && document.readyState === 'complete' && window.VBIntro && document.getElementById('intro').open && !!document.getElementById('ts-sound')`, 60000);
    };
    const at = (sel) => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    const click = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const tap = async ([x, y]) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });
    await fn({ send, ev, until, now, open, at, click, tap, shot });
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* 留給系統清 */ } }
}

const HEAR = `VBBgm.level() > 0.09`, QUIET = `VBBgm.level() === 0`,
  // 圖示要等聲音開關（Web Audio）真的醒了才換，比音量慢一點點：等它換好（最多 3 秒），沒換就算沒過
  ICON = `!document.getElementById('ts-sound').classList.contains('off') && document.getElementById('ts-sound').getAttribute('aria-label') === '關閉聲音'`,
  BLANK = [60, 420];
const log = (m) => console.log('  過 ' + m);
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  const song = (v) => (v === 'snow' ? 'snow-rock-dj.mp3' : 'lobby-theme.mp3');
  await browser('no-user-gesture-required', async (b) => {
    for (const ui of ['new', 'old']) {
      await b.open('ui=' + ui); await b.until('一打開就有音樂', HEAR); await b.until('喇叭換成有聲音', ICON, 3000);
      const s = await b.now(); assert(s.intro);
      assert(songs.length && songs.every((x) => x === song(ui === 'old' && s.venue)), `放錯歌 ${s.venue} ${songs}`); if (ui === 'old') assert(s.venue, '舊大廳要先知道背景');
      await b.shot('放行-' + ui); log(`瀏覽器放行、${ui === 'new' ? '新' : '舊'}開始畫面：一打開就有音樂`);
    }
    for (const off of [{ mute: true }, { music: 0 }]) { await b.open('ui=new', { 'vb.settings': JSON.stringify(off) }); await sl(1500); const s = await b.now(); assert.equal(s.level, 0); assert.equal(s.off, true); assert.deepEqual(songs, []); }
    log('靜音、音樂音量 0：不播也不下載');
  });
  await browser('document-user-activation-required', async (b) => {
    for (const ui of ['new', 'old']) {
      await b.open('ui=' + ui); await sl(1500);
      let s = await b.now(); assert.equal(s.level, 0); assert.equal(s.off, true); assert.equal(s.label, '開啟聲音'); assert.deepEqual(songs, [], '沒點之前不可以下載'); await b.shot('擋住-' + ui);
      await b.click(BLANK); const ms = await b.until('點空白處出聲', HEAR); await b.until('喇叭換成有聲音', ICON, 3000); s = await b.now(); assert(s.intro, '點空白處不可以進遊戲');
      assert(songs.length && songs.every((x) => x === song(ui === 'old' && s.venue)), `放錯歌 ${s.venue} ${songs}`);
      log(`瀏覽器擋住、${ui === 'new' ? '新' : '舊'}開始畫面：沒點不下載，點空白處 ${ms} 毫秒到正常音量`);
    }
    await b.open('ui=new'); await sl(300); const ic = await b.at('#ts-sound');
    await b.click(ic); await b.until('點喇叭出聲', HEAR); await b.until('喇叭換成有聲音', ICON, 3000); let s = await b.now(); assert(s.intro); assert.equal(s.mute, false);
    await b.click(ic); await b.until('再點一下靜音', QUIET); s = await b.now(); assert.equal(s.mute, true); assert.equal(s.off, true); assert(s.intro);
    songs = []; await b.send('Page.reload'); await sl(500); await b.until('重新打開', `document.readyState === 'complete' && !!document.getElementById('ts-sound')`); await sl(800);
    s = await b.now(); assert.equal(s.mute, true); assert.equal(s.off, true); assert.deepEqual(songs, []);
    await b.click(BLANK); await sl(500); assert.equal((await b.now()).level, 0, '靜音的人點空白處不可以出聲');
    await b.click(ic); await b.until('點喇叭恢復', HEAR); await b.until('喇叭換成有聲音', ICON, 3000); assert.equal((await b.now()).mute, false);
    log('喇叭：點了出聲、再點靜音、重新打開還是靜音、再點恢復，都不會進遊戲');
    await b.open('ui=new'); await b.ev(`VBSettings.session({ nameTags: true })`); await sl(400); assert.deepEqual(songs, []); assert.equal((await b.now()).level, 0);

    // 存素材的程式開著、網路慢（整首約 4 秒才抓完）
    await b.until('存素材的程式接手', `!!navigator.serviceWorker.controller`); songs = []; slow = 100;
    await b.click(BLANK); const ms = await b.until('邊下載邊播', HEAR); assert(ms < 2500, `要等整首下載完才出聲：${ms} 毫秒`);
    await b.until('整首存好', `caches.open('po-assets-1').then((c) => c.keys()).then((k) => k.some((x) => x.url.includes('lobby-theme')))`); assert.deepEqual(songs, ['lobby-theme.mp3'], '只能下載一次'); slow = 0;
    const size = await b.ev(`caches.open('po-assets-1').then(async (c) => { const k = (await c.keys()).find((x) => x.url.includes('lobby-theme')); return (await (await c.match(k)).blob()).size; })`); assert.equal(size, fs.statSync(path.join(root, 'assets/bgm/lobby-theme.mp3')).size, '存的歌要完整');
    await b.open('ui=new', {}, true); await b.click(BLANK); await b.until('下次從裝置裡播', HEAR); assert.deepEqual(songs, [], '第二次不可以再下載');
    log(`網路慢：${ms} 毫秒就到正常音量（整首要 4 秒），只下載一次，下次不用再下載`);

    // 手機橫放：第一下就要有聲音
    await b.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    for (const ui of ['new', 'old']) {
      await b.open('ui=' + ui); await sl(800); assert.deepEqual(songs, []); await b.shot('手機-' + ui);
      await b.tap([60, 220]); await b.until('手機第一下就有聲音', HEAR, 8000); assert((await b.now()).intro);
    }
    await b.open('ui=new'); await sl(300); await b.tap(await b.at('#ts-sound')); await b.until('手機點喇叭', HEAR, 8000); await b.until('喇叭換成有聲音', ICON, 3000); s = await b.now(); assert(s.intro); assert.equal(s.mute, false); await b.shot('手機-有聲音');
    log('手機：點一下空白處或喇叭就有聲音');

    // 聲音開關醒得慢（假裝晚 0.8 秒）：圖示最後一定要跟聲音一致，不可以一直停在打叉
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const C = window.AudioContext; window.AudioContext = class extends C {
      constructor(...a) { super(...a); this.woke = false; this.addEventListener('statechange', (e) => { if (super.state === 'running' && !this.woke) { e.stopImmediatePropagation(); setTimeout(() => { this.woke = true; this.dispatchEvent(new Event('statechange')); }, 800); } }); }
      get state() { const s = super.state; return s === 'running' && !this.woke ? 'suspended' : s; } }; }` });
    for (const [who, store] of [['平常的人', {}], ['原本靜音的人', { 'vb.settings': JSON.stringify({ mute: true }) }]]) {
      await b.open('ui=new', store); await sl(300); await b.tap(await b.at('#ts-sound')); await b.until(who + '點喇叭出聲', HEAR, 8000); await b.until(who + '：聲音醒得慢，喇叭還是要換', ICON, 3000); assert.equal((await b.now()).mute, false);
    }
    log('聲音醒得慢：喇叭圖示還是會換對');
  });
  console.log('開始畫面音樂檢查全部通過');
})().then(() => { server.close(); process.exit(0); }, (e) => { console.error('沒過：' + (e.stack || e)); process.exit(1); });
