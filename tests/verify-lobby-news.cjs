'use strict';
// 12-28 使用者（貼公告的截圖）「公告是不是可以做得更好閱讀」：大廳公告的版型
//   1. 每一則：大圖＋一句重點＋最多 5 張卡（小標一行、內文最多兩行），其他收在「看更多」；電腦兩欄、手機和平板一欄，字不出框
//   2. 按鈕真的去得到：4 對 4、設定；台北還沒支援 4 對 4、在隊伍畫面時不出現
//   3. 看過的那則紅點才消失，以前看過的不會又變成沒看過
//   用法：node tests/verify-lobby-news.cjs   （SHOT=資料夾 順便拍照；PART 只跑一段，每段約一分鐘：pc 電腦、pc2 英日文和矮電腦、phone 手機、phone2 小手機英日文、tab 平板、go 紅點和按鈕）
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
const server = http.createServer(async (q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-news-')); let br = null, ws = null;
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
const SIZES = [['pc', '電腦', 1280, 720, 'zh'], ['pc2', '電腦', 1280, 720, 'en'], ['pc2', '電腦', 1280, 720, 'ja'], ['pc2', '矮電腦', 1366, 640, 'zh'], ['phone', '手機', 844, 390, 'zh'], ['phone', '小手機', 667, 375, 'zh'], ['phone2', '小手機', 667, 375, 'en'], ['phone2', '小手機', 667, 375, 'ja'], ['tab', '平板', 1180, 820, 'zh', true]].filter(([p]) => !PART || p === PART);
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
    const click = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)}).click()`), up = (sel) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.checkVisibility(); })()`);
    const openNews = async () => { await click('#news-open'); await b.until('公告打開', `document.getElementById('lobby-news').open && !!document.querySelector('#lobby-news-css')?.sheet`); await sl(350); };
    for (const [, name, w, h, lang, tab] of SIZES) {
      await size(w, h, tab); await enter(lang); await c4(true); await sl(300); const at = `${name}_${lang}`;
      if (name === '電腦' && lang === 'zh') await b.ev(`localStorage.setItem('vb.news.read', JSON.stringify(['手機操作換新 12/27 更新', '計分板換新、三摳！12/18 更新']))`);
      await openNews(); await b.shot(at + '_1');
      const n = await b.ev(`document.querySelectorAll('#lobby-news .news-row').length`); assert.equal(n, 12, at + ' 有幾則'); assert.equal(await b.ev(`document.querySelectorAll('#lobby-news > section').length`), 0);
      assert.match(await b.ev(`document.querySelector('#lobby-news .news-row.on').textContent`), lang === 'en' ? /setting assist/ : lang === 'ja' ? /トス補助/ : /舉球輔助/, at + ' 第一則是手機舉球（英日文也有翻）');
      const cols = w >= 1000 && !tab ? 2 : 1, bad = [];
      for (let i = 0; i < n; i++) bad.push(...await b.ev(`(() => { const R = document.querySelectorAll('#lobby-news .news-row')[${i}]; R.click(); const V = document.querySelector('.news-view'), P = [...document.querySelectorAll('.news-page')].find((e) => !e.hidden), v = V.getBoundingClientRect(), bad = [], C = [...P.querySelectorAll('.nw-card')], say = (t) => bad.push(R.innerText.split('\\n')[0] + '：' + t), H = P.querySelector('.nw-hero').getBoundingClientRect();
        if (!C.length || C.length > 5) say(C.length + ' 張卡'); if (V.scrollWidth > V.clientWidth + 1) say('左右會捲'); if (P.querySelector('details')?.open) say('看更多一開始就打開');
        const k = getComputedStyle(P.querySelector('.nw-cards')).gridTemplateColumns.split(' ').length; if (k !== ${cols}) say(k + ' 欄'); if (k === 2 && C.length > 1) { const last = C.at(-1).getBoundingClientRect(); if (last.right < v.right - 40) say('右下空一格'); }
        for (const c of C) { const r = c.getBoundingClientRect(), t = c.querySelector('b'), s = c.querySelector('span'), ln = (e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)); if (t && ln(t) > 1) say('小標換行 ' + t.textContent); if (ln(s) > (t ? 2 : 3)) say('內文超過兩行 ' + s.textContent); if (s.getBoundingClientRect().right > r.right + 1) say('字出框 ' + s.textContent); }
        for (const e of P.querySelectorAll('.nw-h, .nw-lead, .nw-go')) if (e.checkVisibility()) { const r = e.getBoundingClientRect(); if (r.right > H.right || r.top < H.top || r.bottom > H.bottom) say('大圖裡的字出框 ' + e.textContent); if (e.className === 'nw-h' && r.height > parseFloat(getComputedStyle(e).lineHeight) * 1.5) say('標題換行'); }
        const t = R.querySelector('.news-tt').getBoundingClientRect(), r = R.getBoundingClientRect(); if (t.top < r.top || t.bottom > r.bottom || t.right > r.right) say('左邊標題出框'); return bad; })()`));
      room(bad, at + ' 每一則');
      assert.equal(await b.ev(`(() => { const P = [...document.querySelectorAll('.news-page')].at(-1); return P.querySelector('.nw-lead').textContent + [...P.querySelectorAll('.nw-card')].map((e) => e.textContent).join(''); })()`), '感謝大家進來遊玩這個遊戲!有任何建議或是發現的蟲子都非常期望大家能給予回饋目前遊玩伺服器是屬於測試性質的還未上架到功能健全的伺服器，期望大家給予更多支持以向前邁進！', '作者的話是原文，一個字都不能改');
      if (lang !== 'zh') { assert.equal(await b.ev(`document.querySelectorAll('.news-row .news-tt')[1].firstChild.data + document.querySelectorAll('.nw-h')[1].textContent`), '4 對 4 開打4 對 4 開打', at + ' 沒翻的那則標題不要翻一半'); assert.deepEqual(await b.ev(`(() => { const P = document.querySelector('.news-page'); return [...P.querySelectorAll('.nw-h, .nw-lead, .nw-card b, .nw-card span, li'), document.querySelector('.news-row .news-tt')].map((e) => e.textContent).filter((t) => /${lang === 'en' ? '[\\u4e00-\\u9fff]' : '舉球|設定沒有|對面|輔助自己'}/.test(t)); })()`), [], at + ' 第一則整篇都有翻'); } if (w < 1000) room(await b.ev(`(() => { document.querySelectorAll('#lobby-news .news-row')[0].click(); const v = document.querySelector('.news-view').getBoundingClientRect(), c = document.querySelectorAll('.nw-card')[1].getBoundingClientRect(); return c.bottom <= v.bottom + 1 ? [] : ['第二張卡要捲才看得到']; })()`), at); if (lang === 'zh') { await b.ev(`document.querySelectorAll('#lobby-news .news-row')[2].click(); [...document.querySelectorAll('.news-page')].find((e) => !e.hidden).querySelector('summary').click()`); await sl(200); await b.shot(at + '_2看更多'); await b.ev(`document.querySelector('.news-view').scrollTop = 9999`); assert(await up('.news-page:not([hidden]) .nw-more li:last-child'), at + ' 看更多打得開'); }
      await b.ev(`document.querySelectorAll('#lobby-news .news-row')[10].click()`); await sl(150); await b.shot(at + '_3沒圖'); await b.ev(`document.querySelectorAll('#lobby-news .news-row')[11].click()`); await sl(150); await b.shot(at + '_4作者');
      if (w < 1000 && lang === 'zh') { await b.ev(`document.querySelectorAll('#lobby-news .news-row')[0].click()`); await click('.news-page:not([hidden]) .nw-go'); await b.until('設定翻到舉球輔助滑桿', `!document.getElementById('lobby-news').open && document.querySelector('.vb-settings[open] [data-sethelp]')?.checkVisibility()`, 8000); await sl(400); await b.shot(at + '_5去設定'); }
      assert.deepEqual(b.errs.filter((e) => /lobby-news|news/.test(e)), []); log(at);
    }
    if (PART && PART !== 'go') return;
    await size(1280, 720);
    // 紅點：一打開只有第一則算看過，以前看過的照樣是看過
    await enter('zh'); await b.ev(`localStorage.setItem('vb.news.read', JSON.stringify(['手機操作換新 12/27 更新']))`); await b.send('Page.reload'); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open`); await sl(400); await click('#start'); await b.until('進大廳', `window.VBIntro?.entered === true`); await sl(600); await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
    if (!await b.ev(`document.getElementById('lobby-news').open`)) await openNews();
    assert.deepEqual(await b.ev(`[...document.querySelectorAll('.news-row')].slice(0, 4).map((e) => e.classList.contains('unread'))`), [false, true, false, true], '紅點'); assert.deepEqual(await b.ev(`JSON.parse(localStorage.getItem('vb.news.read'))`), ['手機操作換新 12/27 更新', '舉球輔助自己選 12/30 更新']); log('紅點');
    // 按鈕（第一則「去設定」是給手機的，電腦不出現；4 對 4 是第二則）
    assert.equal(await up('.news-page:not([hidden]) .nw-go'), false, '電腦沒有舉球輔助滑桿：不放按鈕'); await b.ev(`document.querySelectorAll('.news-row')[1].click()`);
    assert(await up('.news-page:not([hidden]) .nw-go'), '還沒連上台北也有按鈕'); await c4(false); await sl(200); assert.equal(await up('.news-page:not([hidden]) .nw-go'), false, '台北關掉 4 對 4：沒有按鈕'); await c4(true); await sl(200); assert(await up('.news-page:not([hidden]) .nw-go'), '開著就有按鈕');
    await click('.news-page:not([hidden]) .nw-go'); await sl(500); assert.equal(await b.ev(`document.getElementById('lobby-news').open`), false); assert.equal(await b.ev(`PlayOneLobby.getMode()`), '4v4'); assert(await b.ev(`document.documentElement.classList.contains('l2-teaming')`), '到 4 對 4 的隊伍畫面');
    await openNews(); await b.ev(`document.querySelectorAll('.news-row')[1].click()`); assert.equal(await up('.news-page:not([hidden]) .nw-go'), false, '已經在隊伍畫面：不放會換模式的按鈕'); await b.ev(`document.querySelectorAll('.news-row')[2].click()`); await click('.news-page:not([hidden]) .nw-go'); await b.until('設定打開', `document.querySelector('.vb-settings')?.open && !document.getElementById('lobby-news').open`, 6000); log('按鈕去得到');
  });
  console.log('PASS 大廳公告'); server.close(); process.exit(0);
})().catch((e) => { console.error('FAIL ' + (e.stack || e)); process.exit(1); });
