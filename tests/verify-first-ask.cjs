'use strict';
// 12-28 新手教學重做第 7、8 項（交接/新手教學重做_1227.md，使用者「要做」）：大廳第一次配對前問一次
//   1. 積分賽 0 場、還沒自己扣到過球：先練一下／直接打；第一次 6 對 6：先看站位／直接打。「直接打」馬上配對，之後不再問
//   2. 打過的人、戰績還沒讀到、扣到過球、有隊友、4 對 4 都不問
//   3. 小教室看完站位按「去配對」（vb.next）：回大廳停在 6 對 6，用完就刪
//   用法：node tests/verify-first-ask.cjs   （SHOT=資料夾 順便拍照；PART 只跑一段：pc、phone、slow＝很慢的手機、gym＝真的進球館走一次「先看站位」）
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
const swap = (d, a, b) => { const t = d.toString('utf8'); assert.equal(t.split(a).length, 2, '找不到要換的：' + a); return Buffer.from(t.replace(a, b.replace('$&', () => a))); };
let hang = false;
const server = http.createServer(async (q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
  if (u === '/js/first-ask.js' && hang) return;   // 假裝手機網路卡住：一直沒有回應
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  if (path.extname(f) === '.mp3') h['content-type'] = 'audio/mpeg';
  // 假裝有登入的人：不連帳號，只跳過開始畫面的登入和捏臉
  if (u === '/js/account-flow.js') d = swap(d, "export async function accountGate({ login = false } = {}) {", "$&if (localStorage.getItem('test.in')) return 'account';");
  if (u === '/js/intro.js') d = swap(d, 'account && needsCreator()', 'false');
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  h['content-length'] = d.length; r.writeHead(code, h);
  r.end(d);
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function browser(policy, fn) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'first-ask-')); let br = null, ws = null;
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

const REF = fs.readFileSync(path.join(root, 'js/auth-config.js'), 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase/)[1], EXP = Math.floor(Date.now() / 1000) + 86400;
const jwt = (id) => [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp: EXP, role: 'authenticated' }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.sig';
const session = (id) => JSON.stringify({ access_token: jwt(id), token_type: 'bearer', expires_in: 86400, expires_at: EXP, refresh_token: 'r', user: { id, aud: 'authenticated', role: 'authenticated', identities: [{ provider: 'google', id: '1', user_id: id }], app_metadata: { provider: 'google' }, user_metadata: {} } });

const log = (m) => console.log('  過 ' + m), PART = process.env.PART || '';
const ME = '00000000-0000-4000-8000-000000000001';
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  await browser('no-user-gesture-required', async (b) => {
    const size = async (width, height, tab) => { const phone = width < 1000 || !!tab; await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone, ...(phone ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: phone }); };
    // 玩家從網路載到的字型（Noto Sans TC）這台沒有的話，字寬不準：擠不擠只記下來、不擋（GitHub）；本機有字型，照樣擋
    const REAL = !!process.env.WIDE || await b.ev(`(() => { const c = document.createElement('canvas').getContext('2d'), w = (f) => { c.font = '700 40px ' + f; return c.measureText('Find players').width; }; return Math.abs(w("'Noto Sans TC', monospace") - w('monospace')) > 1; })()`); if (!REAL) log('這台沒有 Noto Sans TC：放不放得下只記錄');
    const room = (got, what) => { if (got.length && !REAL) return log('（字型不同，只記錄）' + what + ' ' + JSON.stringify(got)); assert.deepEqual(got, [], what); };
    const enter = async (lang, login = true) => {
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('vb.mp.name', '小太陽'); localStorage.setItem('po.lang', '${lang}'); sessionStorage.setItem('vb.pwa.skip', '1')`);
      if (login) await b.ev(`localStorage.setItem('test.in', '1'); localStorage.setItem('vb.account.owner', '${ME}'); localStorage.setItem('sb-${REF}-auth-token', ${JSON.stringify(session(ME))})`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`, 45000); await sl(400);
      await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me .l2-name')`); await sl(600);
      if (process.env.WIDE) await b.ev(`(async () => { const s = document.createElement('style'); s.textContent = "@font-face{font-family:'Noto Sans TC';src:local('Verdana Bold'),local('DejaVu Sans Bold');font-weight:100 900}"; document.head.append(s); await document.fonts.load("700 16px 'Noto Sans TC'"); })()`);   // WIDE=1 用比較寬的字量（GitHub 那台沒有 Noto Sans TC）
      await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
    };
    // 台北送來的 state：旗標先記下、再畫房間列表（跟 js/lobby.js 同樣的順序）
    const c4 = (on) => b.ev(`(() => { VBPartyBridge.c4 = ${on}; dispatchEvent(new CustomEvent('vb-rooms', { detail: { rooms: [], connected: true } })); })()`);
    const click = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)}).click()`), asked = () => b.ev(`document.querySelector('#first-ask')?.open ? document.querySelector('#first-ask h2').textContent : ''`);
    const none = { '2v2': { rating: 500, placed: 0 }, '6v6': { rating: 500, placed: 0 } };
    const ready = async (r) => { await b.ev(`(() => { Object.defineProperty(VBPartyBridge, 'ready', { configurable: true, get: () => true, set() {} }); VBPartyBridge.c4 = true; window.__m = []; window.__go = ''; PlayOneLobby.onStartMatch = (k) => __m.push(k); window.VBGo = (u) => { __go = u; }; ${r ? `PlayOneLobby.setRatings(${JSON.stringify(r)})` : ''} })()`); };
    const pickGo = async (k) => { await b.ev(`(() => { const q = document.querySelector('#l2'); if (q.dataset.pick !== 'rank') document.querySelector('[data-k=rank]').click(); })()`); await sl(120); await click(`#l2 [data-k="${k}"]`); await sl(120); await click('.l2-go'); await b.until('問或配對', `!!document.querySelector('#first-ask')?.open || __m.length > 0`, 15000); await sl(250); };
    const got = () => b.ev(`__m.splice(0).join()`);
    if (!PART || PART === 'pc' || PART === 'phone') for (const [p, w, h, langs] of [['pc', 1280, 720, ['zh']], ['phone', 667, 375, ['zh', 'en', 'ja']]]) for (const lang of langs) {
      if (PART && p !== PART) continue;
      await size(w, h); await enter(lang); const at = p + '_' + lang;
      if (lang === 'zh') { await ready(null); await pickGo('2v2'); assert.equal(await asked(), '', '戰績還沒讀到不問'); assert.equal(await got(), '2v2'); }
      await ready(none); await pickGo('2v2'); assert(await asked(), at + ' 第一次積分賽要問'); assert.equal(await got(), '', '還沒選就不能配對'); await b.shot(at + '_扣球');
      const fit = () => b.ev(`(() => { const d = document.querySelector('#first-ask').getBoundingClientRect(), bad = []; if (d.left < 0 || d.top < 0 || d.right > innerWidth || d.bottom > innerHeight) bad.push('超出畫面'); for (const e of document.querySelectorAll('#first-ask b, #first-ask h2')) { const r = e.getBoundingClientRect(); if (r.right > d.right || r.bottom > d.bottom || e.scrollWidth > e.clientWidth + 1 || r.height > 60) bad.push('放不下 ' + e.textContent); } for (const i of document.querySelectorAll('#first-ask img')) if (!i.naturalWidth) bad.push('圖沒出來'); return bad; })()`);
      room(await fit(), at + ' 扣球'); await click('#first-ask [value=play]'); await sl(250); assert.equal(await got(), '2v2', '直接打＝馬上配對');
      await pickGo('2v2'); assert.equal(await asked(), '', '不再問'); assert.equal(await got(), '2v2');
      await pickGo('6v6'); assert(await asked(), at + ' 第一次 6 對 6 要問'); room(await fit(), at + ' 站位'); await b.shot(at + '_站位'); await click('#first-ask [value=learn]'); await sl(250); assert.equal(await got(), ''); assert.match(await b.ev('__go'), /^gym\.html\?.*practice=1.*tutorial=six/, '先看站位'); await pickGo('6v6'); assert.equal(await asked(), ''); assert.equal(await got(), '6v6');
      if (lang === 'zh') {
        const reset = () => b.ev(`['vb.ask.atk', 'vb.ask.six', 'vb.spiked', 'vb.class.position'].forEach((k) => localStorage.removeItem(k))`);
        await reset(); await pickGo('2v2'); await click('#first-ask [value=learn]'); await sl(250); assert.match(await b.ev('__go'), /tutorial=atk/, '先練一下');
        await reset(); await pickGo('2v2'); await b.ev(`document.querySelector('#first-ask').close()`); await sl(200); assert.equal(await got(), '', '關掉不配對'); await pickGo('2v2'); assert.equal(await got(), '2v2', '關掉後再按就直接配對');
        await reset(); await b.ev(`localStorage.setItem('vb.spiked', '1'); localStorage.setItem('vb.class.position', '1')`); await pickGo('2v2'); await pickGo('6v6'); assert.equal(await asked(), ''); assert.equal(await got(), '2v2,6v6', '扣到過球、看過站位都不問');
        await reset(); await ready({ '2v2': { rating: 900, placed: 7 }, '6v6': { rating: 700, placed: 1 } }); await pickGo('2v2'); await pickGo('6v6'); assert.equal(await asked(), ''); assert.equal(await got(), '2v2,6v6', '打過的人不問');
        await b.ev(`sessionStorage.setItem('vb.next', '6v6')`); await b.send('Page.navigate', { url: base + 'index.html?ui=new&r=1#lobby' }); await b.until('回大廳', `!!document.querySelector('#l2')?.dataset.pick && PlayOneLobby.getMode() === '6v6'`); await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`); await sl(700); await b.shot(at + '_去配對');
        assert.deepEqual(await b.ev(`[document.querySelector('.l2-rank').dataset.f, sessionStorage.getItem('vb.next'), document.querySelector('.l2-go').checkVisibility()]`), ['6v6', null, true], '停在 6 對 6');
      }
      assert.deepEqual(b.errs, [], at + ' 畫面有錯誤'); log(at);
    }
    if (!PART || PART === 'slow') {   // 12-29 GitHub 兩次沒過：很慢的手機按「直接打」，也要按下去那一刻就開始配對（不能等瀏覽器有空）；小視窗下載卡住也要能打
      await size(667, 375); await enter('zh'); await ready(none); await b.send('Emulation.setCPUThrottlingRate', { rate: 12 });
      const press = (v) => b.ev(`(async () => { const t = performance.now(), had = () => __m.length || __go; document.querySelector('#first-ask [value=${v}]').click(); for (let i = 0; i < 9; i++) await null; const now = !!had(); while (!had() && performance.now() - t < 15000) await new Promise((r) => setTimeout(r, 10)); return [now, Math.round(performance.now() - t)]; })()`);
      const bad = [];
      for (const [k, v] of [['2v2', 'play'], ['6v6', 'learn'], ['2v2', 'play'], ['6v6', 'play']]) { await b.ev(`['vb.ask.atk', 'vb.ask.six'].forEach((x) => localStorage.removeItem(x)); __go = ''; __m.length = 0`); await pickGo(k); const [now, ms] = await press(v); console.log(`  很慢的手機 ${k} ${v}：${now ? '按下去就開始' : '沒有馬上開始'}（${ms} 毫秒）`); if (!now) bad.push(k + ' ' + v + ' ' + ms); await b.until('關掉', `!document.querySelector('#first-ask')`); }
      await b.send('Emulation.setCPUThrottlingRate', { rate: 1 }); hang = true; await enter('zh'); await ready(none); await b.ev(`document.querySelector('[data-k=rank]').click()`); await sl(150); await click('#l2 [data-k="2v2"]'); await sl(150); await click('.l2-go');
      const t0 = Date.now(); let m = ''; while (!(m = await got()) && Date.now() - t0 < 8000) await sl(100); console.log(`  下載卡住：${m ? (Date.now() - t0) + ' 毫秒後開始配對' : '8 秒還沒開始配對'}`); hang = false; if (!m) bad.push('下載卡住就不能配對'); assert.deepEqual(bad, []); log('很慢的手機、網路卡住');
    }
    if (!PART || PART === 'gym') {   // 真的進球館：先看站位 → 輪轉 → 位置 → 去配對
      await size(844, 390); await enter('zh'); await b.send('Page.navigate', { url: base + 'gym.html?site=bs-shenjing&practice=1&tutorial=six' });
      await b.until('小教室打開', `!!window.VBClassroom && document.body.classList.contains('cls-on')`, 150000); await sl(500); await b.shot('球館_輪轉');
      let hit = false;   // 有下一頁就按；小測驗按正確答案；課上完按「下一課」
      for (const t0 = Date.now(); !hit && Date.now() - t0 < 100000; await sl(200)) hit = await b.ev(`(() => { const see = (q) => [...document.querySelectorAll(q)].find((x) => x.checkVisibility() && !x.disabled); if (see('.cls-keys [data-k=play]')?.textContent === '去配對') return true;
        window.__o = [...document.querySelectorAll('.cls-side button')].filter((x) => x.checkVisibility()).map((x) => x.textContent.trim()); (see('.cls-nav [data-go="1"]') || see('.cls-keys [data-k=next]') || see('.cls-keys [data-k=more]') || (VBClassroom.last ? null : see('.cls-keys [data-k="' + VBClassroom.answer + '"]')))?.click(); return false; })()`);
      if (!hit) console.log('  看得到的按鈕：' + JSON.stringify(await b.ev('window.__o'))); assert(hit, '看完位置要有「去配對」'); await b.shot('球館_去配對'); await click('.cls-keys [data-k=play]');
      await b.until('回大廳停在 6 對 6', `location.pathname.endsWith('index.html') && document.querySelector('.l2-rank')?.dataset.f === '6v6'`, 45000); log('球館走一次');
    }
  });
  console.log('PASS 第一次配對前問一次'); server.close(); process.exit(0);
})().catch((e) => { console.error('FAIL ' + (e.stack || e)); process.exit(1); });
