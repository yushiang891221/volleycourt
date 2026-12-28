'use strict';
// 12-28 進大廳的讀取合成一次：真的大廳頁＋假的登入和資料庫，數打了幾次（supabase/094_lobby_open.sql、js/auth.js lobbyReader）
//   1. 貼了 094：登入一包、登記裝置、進大廳一包；最後上線、同帳號檢查、好友紅點不再另外查（心跳會帶回來）
//   2. 沒貼 094：試一次就照舊一個一個讀，大廳照樣進得去，名字、金幣、紅點都對
//   用法：node tests/verify-lobby-open-page.cjs
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = '';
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-open-')); let br = null, ws = null;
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


// 假的 Supabase：每個呼叫記名字和時間，隔 40 毫秒回
const FAKE = (has) => `(() => {
  const D = { profile: { id: 'u1', nickname: '小明', appearance: 'r101010101010' }, my_looks: { m: null, f: null }, my_team: { id: 7, name: '測試隊', myRole: 'member', members: [], jerseys: [] }, my_team_wear: -1, my_missions: null, cup_list: [], team_chat_since: [], friend_badge: { incoming: 0, total: 3 },
    my_progress: { user_id: 'u1', exp: 500, coins: 4321, achievements: [], title: null, wheel: [] }, heartbeat: { t: 60, w: 210, s: null, b: { incoming: 0, total: 3 } } };
  const calls = window.__calls = [], t0 = performance.now(), hit = (n) => calls.push({ n, t: Math.round(performance.now() - t0) }), wait = () => new Promise((r) => setTimeout(r, 40));
  const table = (name) => { const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, update: () => q, single: async () => { hit(name); await wait(); return { data: D.profile, error: null }; }, maybeSingle: async () => { hit(name + ' 查'); await wait(); return { data: { session_id: D.heartbeat.s }, error: null }; },
    upsert: async (v) => { hit(name + ' 登記'); D.heartbeat.s = v.session_id; await wait(); return { error: null }; }, then: (f) => { hit(name); return wait().then(() => ({ data: [], error: null })).then(f); } }; return q; };
  const user = { id: 'u1', identities: [{ provider: 'google' }], user_metadata: {} }, session = { user, access_token: 'x' };
  const client = { auth: { getSession: async () => ({ data: { session }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }, from: table,
    rpc: async (n, a) => { hit(n === 'lobby_open' ? 'lobby_open(' + Object.keys(a.p).sort().join('+') + ')' : n); await wait(); if (n === 'lobby_open') return ${has} ? { data: Object.fromEntries(Object.keys(a.p).map((k) => [k, D[k]])), error: null } : { data: null, error: { code: 'PGRST202', message: 'x' } }; return { data: D[n] ?? null, error: null }; } };
  window.supabase = { createClient: () => client };
})()`;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`, bad = [];
  await browser('no-user-gesture-required', async (b) => {
    let sid = null;
    const run = async (has) => {
      if (sid) await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sid });
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.ev(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('po.lang', 'zh'); sessionStorage.setItem('vb.pwa.skip', '1')`);
      sid = (await b.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE(has) })).result.identifier;
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`); await sl(800);
      await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me .l2-name')`); await b.until('金幣', `document.querySelector('.l2-me')?.textContent.includes('4,321')`); await b.until('好友紅點', `document.getElementById('friends-badge')?.textContent === '3'`);
      await sl(9500);   // 等心跳的那三個，最多等 8 秒：要過了才知道有沒有再查
      const c = await b.ev('window.__calls'); console.log(`  ${has ? '貼了' : '沒貼'} 094：${c.length} 次　` + c.map((x) => `${x.n}@${x.t}`).join('、')); return c.map((x) => x.n);
    };
    const off = await run(false), on = await run(true), many = (l, n) => l.filter((x) => x === n).length;
    assert.equal(many(on, 'profiles') + many(on, 'my_looks') + many(on, 'my_team') + many(on, 'my_team_wear'), 0, '登入那四樣不再單獨讀');
    assert.equal(on.filter((x) => x.startsWith('lobby_open(')).length, 2, '登入一包、進大廳一包');
    for (const k of ['heartbeat', 'my_progress', 'my_missions', 'cup_list']) assert.ok(on.some((x) => x.startsWith('lobby_open(') && x.includes(k)), k + ' 要在進大廳那一包');
    for (const l of [off, on]) for (const k of ['friend_badge', 'touch_seen_dev', 'touch_seen', 'active_sessions 查']) assert.equal(many(l, k), 0, k + '：心跳已經帶回來，不要另外查');
    assert.equal(off.filter((x) => x.startsWith('lobby_open(')).length, 1, '沒貼：只試一次'); assert.equal(many(on, 'cup_list'), 0, '比賽清單也在那一包'); assert.ok(on.length <= 5, `貼了之後要 5 次以內，現在 ${on.length}`);
    assert.deepEqual(b.errs, []);
    console.log(`PASS 真的大廳：開一次從 ${off.length - 1} 次變 ${on.length} 次（資料庫有沒有貼都進得去，名字、金幣、紅點都對）`);
  });
  process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
