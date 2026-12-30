'use strict';
// 12-29 使用者「所有手機和電腦的按鍵都要確保按了能及時有反應 沒辦法的至少要有回饋」（交接/00_共同規則.md 最後一段；js/press.js）
//   1. 大廳和每個面板裡看得到的鍵，手指（滑鼠）碰到兩張畫面內要看得出變化；不能按的要抖一下。新加的鍵沒有回饋就算沒過
//   2. 要等伺服器的：0.1 秒左右變成處理中，等的時候再按不會重複送
//   用法：node tests/verify-press.cjs   （PART=pc／phone／wait 只跑一段；SHOT=資料夾 順便拍照；LIST=1 列出每個鍵）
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'press-')); let br = null, ws = null;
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
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Fetch.requestPaused') sb(send, d.params); else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0]); };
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

// 假的資料庫：隔 0.7 秒回空的；SENT 記下每一次送出
const SENT = [], sb = async (send, p) => { if (p.request.method !== 'OPTIONS') { SENT.push(p.request.url.split('/').pop().split('?')[0]); await sl(700); } send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [['content-type', 'application/json'], ['access-control-allow-origin', '*'], ['access-control-allow-headers', '*'], ['access-control-allow-methods', '*']].map(([name, value]) => ({ name, value })), body: Buffer.from(/rpc/.test(p.request.url) ? 'null' : '[]').toString('base64') }).catch(() => {}); };
const log = (m) => console.log('  過 ' + m), PART = process.env.PART || '';
const ME = '00000000-0000-4000-8000-000000000001';
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  await browser('no-user-gesture-required', async (b) => {
    const enter = async (phone) => {
      await b.send('Emulation.setDeviceMetricsOverride', { width: phone ? 844 : 1280, height: phone ? 390 : 720, deviceScaleFactor: 1, mobile: phone, ...(phone ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: phone });
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.ev(`localStorage.clear(); for (const [k, v] of Object.entries({ 'vb.trial.done': '1', 'vb.guide.lobby': '1', 'vb.mp.name': '小太陽', 'po.lang': 'zh', 'vb.spiked': '1', 'vb.class.position': '1', 'test.in': '1', 'vb.account.owner': '${ME}' })) localStorage.setItem(k, v); sessionStorage.setItem('vb.pwa.skip', '1'); localStorage.setItem('sb-${REF}-auth-token', ${JSON.stringify(session(ME))})`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`, 45000); await sl(400);
    };
    const go = async () => { await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me .l2-name')`); await sl(600); await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); PlayOneLobby.onStartMatch = () => {}`); };
    await b.send('Fetch.enable', { patterns: [{ urlPattern: '*supabase.co/*' }] });
    // 每顆鍵碰一下（不放開就取消，不會真的按下去），看兩張畫面內有沒有變
    const bad = [], seen = { n: 0 };
    // 滑進滑出的都停了才數：太早數會漏掉還在畫面外的（12-29 少碰 7 顆還算過）
    const still = async (where) => { let n = 0; for (const t = Date.now(); n < 3 && Date.now() - t < 15000;) { n = await b.ev(`document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity && (a.effect.target?.closest?.('#l2') || a.effect.target?.closest?.('dialog')))`) ? 0 : n + 1; await sl(60); } assert(n >= 3, where + ' 的動畫一直沒停'); };
    const touchAll = async (where, box, phone) => {
      await still(where);
      const l = await b.ev(`(() => { const box = [...document.querySelectorAll(${JSON.stringify(box)})].filter((x) => x.tagName !== 'DIALOG' || x.open).pop(); if (!box) return null; const type = 'textarea, select, input:not([type=checkbox], [type=radio], [type=button], [type=submit])'; window.__k = [...box.querySelectorAll('*')].filter((e) => { if (e.matches(type) || e.closest('svg') && e.tagName !== 'svg') return false; const c = getComputedStyle(e); if (!(e.matches('button, a[href], summary, [role=button], [role=tab]') || (c.cursor === 'pointer' && getComputedStyle(e.parentElement).cursor !== 'pointer' && !e.querySelector(type)))) return false; const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (r.width < 6 || r.height < 6 || x < 0 || y < 0 || x > innerWidth || y > innerHeight || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const t = document.elementFromPoint(x, y); return !!t && (e.contains(t) || t.contains(e) && t.closest('button, a') === e); }); return __k.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, (e.getAttribute('aria-label') || e.textContent || e.id || e.className || '').trim().replace(/\s+/g, ' ').slice(0, 14), e.matches(':disabled, [aria-disabled=true]'), !!e.closest('.l2-chat')]; }); })()`);
      if (!l) { bad.push(where + '：沒打開'); return; } if (!l.length) { await b.shot('空的 ' + where); assert(false, where + ' 一顆鍵都沒找到 ' + await b.ev(`JSON.stringify([...document.querySelectorAll('dialog[open]')].map((d) => { const c = getComputedStyle(d), r = d.getBoundingClientRect(), k = [...d.querySelectorAll('button')], q = k[0]?.getBoundingClientRect(), t = q && document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return [d.id || d.className, c.opacity, c.visibility, c.animationName, d.inert, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), k.length, t ? t.tagName + '.' + (t.id || t.getAttribute('class')) : '']; }))`)); }
      if (/ 大廳$/.test(where)) for (const k of ['積分賽', '自訂房間', '大型盃賽', '練習', '造型', '球隊', '排行', '郵件', '公告', '商店', '好友', '設定']) if (!l.some((x) => x[2].includes(k))) bad.push(`${where}：沒看到「${k}」`);
      await b.ev(`(() => { window.__re = []; window.__pd = new Set(); if (window.__reOn) return; window.__reOn = 1; addEventListener('animationstart', (e) => { if (__pd.has(e.target) && e.target.getAnimations({ subtree: true }).some((a) => a.animationName === e.animationName && a.effect.getComputedTiming().endTime !== Infinity)) __re.push((e.target.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 14) + ' ' + e.animationName); }, true); })()`);   // 只看播一次就停的（滑進來那種）；一直循環的（開始遊戲輕輕放大縮小）按住停、放開再來是正常的
      for (let i = 0; i < l.length; i++) {
        let [x, y, name, dis, grow] = l[i]; if (!phone && grow) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); for (let k = 0, o = ''; k < 8; k++) { const r = await b.ev(`(() => { const r = __k[${i}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); if (String(r) === o) break; o = String(r); [x, y] = r; await sl(50); } }   // 滑鼠移上去會長高的（聊天）：等它停
        await b.ev(`(() => { const e = __k[${i}], s = (x) => { const c = getComputedStyle(x); return [c.scale, c.filter, c.opacity, c.transform, c.translate, c.animationName].join(); }; window.__s0 = s(e); __pd.add(e); window.__s = () => { const t = document.elementFromPoint(${x}, ${y}); return __hit || s(e) !== __s0 || !!t?.closest('[data-press], [data-no]'); }; window.__hit = false; window.__mo?.disconnect(); window.__mo = new MutationObserver((l) => { for (const { target: q } of l) if ((q.contains(e) || e.contains(q)) && ('press' in q.dataset || 'no' in q.dataset)) __hit = true; }); __mo.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-press', 'data-no'] }); })()`);   // 抖只有 .26 秒：線上的電腦一張畫面就可能比它久，要記下有沒有抖過
        if (phone) await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await b.ev(`(() => { const e = __k[${i}], c = getComputedStyle(e); window.__s0 = [c.scale, c.filter, c.opacity, c.transform, c.translate, c.animationName].join(); })()`); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); }
        const hit = await b.ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(__s()))))`); if (!hit) bad.push(`${where}：${name || '（沒名字）'}${dis ? '（不能按）' : ''}　點到 ${await b.ev(`(() => { const t = document.elementFromPoint(${x}, ${y}), e = __k[${i}]; return (t ? t.tagName + '.' + (t.id || t.getAttribute('class') || '') : '沒有') + (e.isConnected ? '' : '、鍵被換掉了') + (e.checkVisibility() ? '' : '、鍵看不見') + (t && e.contains(t) ? '' : '、不是這顆') + '、開著：' + ([...document.querySelectorAll('dialog[open]')].map((d) => d.id || d.className).join() || '沒有面板') + '、' + (document.documentElement.dataset.kz || '') + document.getElementById('l2').className; })()`)}`); if (process.env.LIST) console.log(`    ${hit ? '有' : '沒有'}　${where}　${name}${dis ? '（不能按）' : ''}`); seen.n++;
        if (await b.ev(`(() => { const e = __k[${i}]; return e.matches('label.settings-row') && !!e.querySelector('[type=checkbox]') && 'press' in e.dataset && e.dataset.press !== 's'; })()`)) bad.push(`${where}：${name}　整列都變米白（只要開關自己變）`);
        { const z = await b.ev(`(() => { const e = __k[${i}], k = e.dataset.press; if (k !== undefined && !e.isConnected) return '按著時鍵被換掉了（那一下會白按）'; if (k !== undefined && getComputedStyle(e).outlineStyle !== 'none') return '多一圈框'; return k === undefined ? '' : k + ' ' + getComputedStyle(e).scale; })()`), want = { ' ': '0.88', w: '0.95', s: 'none' }[z[0]]; if (z && !(want && z.endsWith(want))) bad.push(`${where}：${name}　按著的樣子不對 ${z}`); }   // 小鍵 .88、寬的 .95、整列的開關不縮
        if (phone) await b.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); else { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2, button: 'left', buttons: 1 }); await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 2, y: 2, button: 'left', clickCount: 1 }); }
      }
      await sl(520); const re = await b.ev(`[...new Set(__re)]`); if (re.length) bad.push(`${where}：放開後進場動畫又播一次：${re.join('、')}`);   // 會滑過去蓋住別顆（12-29「練習」蓋住「跟電腦打」）
    };
    const PANELS = [['造型', '.l2-side button:nth-child(1)', '#equip-panel'], ['球隊', '.l2-side button:nth-child(2)', '#team-hub'], ['排行', '.l2-side button:nth-child(3)', '#rank-board'], ['商店', '[data-l2=shop]', '#shop-panel'], ['郵件', '[data-l2=mail]', '#system-mail'], ['好友', '[data-l2=fr]', '#friends-panel'], ['公告', '[data-l2=news]', '#lobby-news'], ['設定', '[data-l2=set]', '.vb-settings'], ['個人檔案', '[data-l2=me]', '#profile-panel'], ['關於遊戲', '[data-l2=info]', '#about-game'], ['匿名建議', '[data-l2=pen]', '#feedback-panel'], ['自訂房間', '#l2 [data-k=room]', '#l2-rooms'], ['大型盃賽', '#l2 [data-k=cup]', '#cup-panel']];
    for (const phone of [false, true]) {
      const P = phone ? 'phone' : 'pc', W = phone ? '手機' : '電腦', all = !PART || PART === P, one = all || PART === P + '1', two = all || PART === P + '2'; if (!one && !two) continue;   // 分兩段可以分開跑：1＝開始畫面、大廳、前六個面板，2＝其他
      await enter(phone); if (one) await touchAll(W + ' 開始畫面', '#intro', phone); await go(); if (one) await touchAll(W + ' 大廳', '#l2', phone);
      for (const [n, s, p] of PANELS.filter((_, i) => (i < 6 ? one : two))) { await b.ev(`document.querySelector(${JSON.stringify(s)}).click()`); try { await b.until(n, `[...document.querySelectorAll(${JSON.stringify(p)})].some((d) => d.open)`, 12000); } catch (_) { bad.push(W + ' ' + n + '：打不開'); continue; } await sl(900); await touchAll(W + ' ' + n, p, phone); if (n === '設定') { const c = await b.ev(`document.querySelectorAll('.vb-settings[open] .k-nav button').length`); for (let i = 1; i < c; i++) { await b.ev(`document.querySelectorAll('.vb-settings[open] .k-nav button')[${i}].click()`); await sl(150); await touchAll(W + ' 設定第 ' + (i + 1) + ' 頁', p, phone); } } await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`); await sl(120); }
      if (two) { await b.ev(`document.querySelector('#l2 .l2-modes [data-k=rank]').click()`); await sl(500); await b.ev(`document.querySelector('#l2 .l2-rank [data-k="2v2"]').click()`); await sl(500); await touchAll(W + ' 積分賽', '#l2', phone); await b.ev(`document.querySelector('#l2 .l2-modes [data-k=rank]').click()`); await sl(400); await b.ev(`document.querySelector('#l2 .l2-modes [data-k=free]').click()`); await sl(700); await touchAll(W + ' 練習', '#l2', phone); }
      log(`${W} 碰了 ${seen.n} 顆`); seen.n = 0; assert.deepEqual(b.errs, [], W + ' 畫面有錯誤');
    }
    // 12-30 手指還按著時房間列表更新：手下那顆不能被換掉（換掉＝那一下白按；GitHub 上兩次沒過，當時誤報成「多一圈框」）
    if (!PART || PART === 'rooms') for (const phone of [false, true]) {
      await enter(phone); await go(); const W = phone ? '手機' : '電腦', out = [];
      for (const [name, sel, room] of [['重新整理', '.rl-bar .k-ic', 0], ['開房間', '.k-f .k-bt.l', 0], ['加入', '.rl-list .k-row .k-bt', 1]]) {
        await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelector('#l2 [data-k=room]').click()`); await b.until('自訂房間', `!!document.querySelector('#l2-rooms[open]')`); await sl(700);
        await b.ev(`(() => { const R = VBRooms; Object.defineProperty(R, 'list', { configurable: true, get: () => ${room} ? [{ id: 'r1', no: 7, name: '測試房', mode: '2v2', count: window.__cnt || 1, max: 4, status: 'waiting', hostName: '小明' }] : [] }); window.__cnt = 1; window.__sent = () => dispatchEvent(new CustomEvent('vb-rooms', { detail: { rooms: VBRooms.list, connected: true } })); __sent(); })()`); await sl(700);
        const [x, y] = await b.at('#l2-rooms ' + sel); await b.ev(`(() => { const e = window.__e = document.querySelector('#l2-rooms ${sel}'); window.__got = 0; e.onclick = () => { __got++; }; })()`);
        if (phone) await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); }
        await b.ev(`window.__cnt = 2; __sent()`); await sl(120); const kept = await b.ev(`[__e.isConnected, 'press' in __e.dataset, getComputedStyle(__e).outlineStyle]`);
        if (phone) await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        await sl(900); out.push([name, ...kept, await b.ev('__got'), room ? await b.ev(`document.querySelector('#l2-rooms .rl-n')?.textContent`) : '']);
      }
      console.log(`  ${W} 按著時列表更新：` + JSON.stringify(out)); for (const [name, on, press, line, got, n] of out) { assert(on && press, `${W}「${name}」按著時被換掉了`); assert.equal(line, 'none', `${W}「${name}」多一圈框`); assert.equal(got, 1, `${W}「${name}」那一下白按了`); if (n) assert.equal(n, '2 / 4', `${W} 放開後列表要換成新的`); }
      log(W + ' 按著時房間列表更新，那一下照樣算');
    }
    if (!PART || PART === 'wait') {
      await enter(true); await go(); for (let n = -1, t = Date.now(), t0 = t; Date.now() - t < 1500 && Date.now() - t0 < 20000;) { if (SENT.length !== n) { n = SENT.length; t = Date.now(); } await sl(100); }   // 等大廳自己的讀取都停了
      const s0 = SENT.length, r = await b.ev(`(async () => { const d = document.createElement('button'), U = 'https://${REF}.supabase.co/rest/v1/rpc/press_test'; d.textContent = '測試'; d.id = 'po-t'; d.style.cssText = 'position:fixed;left:300px;top:150px;z-index:9999'; document.body.append(d); window.__c = 0; d.onclick = async () => { __c++; await fetch(U, { method: 'POST', body: '{}' }).catch(() => {}); window.__one = 1; await fetch(U, { method: 'POST', body: '{}' }).catch(() => {}); window.__two = performance.now(); };
        const w = (ms) => new Promise((k) => setTimeout(k, ms)), out = {}; d.click(); await w(40); d.click(); d.click(); await w(110); out.busy = 'busy' in d.dataset; while (!window.__one) await w(20); await w(100); d.click(); out.still = 'busy' in d.dataset; const z = performance.now(); while (!window.__two && performance.now() - z < 8000) await w(20); await w(300); out.end = 'busy' in d.dataset;   /* 看真的回來的時間，不看固定秒數（電腦忙會慢） */ out.c = __c; d.click(); await w(20); out.again = __c;
        const x = document.createElement('button'); x.disabled = true; x.title = '金幣不夠'; x.textContent = '買'; x.id = 'po-x'; x.style.cssText = 'position:fixed;left:300px;top:220px;z-index:9999'; document.body.append(x); return out; })()`);
      assert.deepEqual(r, { busy: true, still: true, end: false, c: 1, again: 2 }, '等伺服器時：0.1 秒變處理中、連送兩個也一直等、不重複送、好了能再按｜這段送了 ' + SENT.slice(s0).join()); await b.shot('處理中');
      // 還在等的時候：連點同一顆擋掉；中間按過別顆、或是切換類的鍵，再按都要有用
      const f = await b.ev(`(async () => { const U = 'https://${REF}.supabase.co/rest/v1/rpc/press_test', c = { a: 0, r: 0 }, mk = (k, role) => { const e = document.createElement('button'); e.textContent = k; if (role) e.setAttribute('role', role); e.onclick = () => { if (k in c) c[k]++; if (k !== 'o') fetch(U, { method: 'POST', body: '{}' }).catch(() => {}); }; document.body.append(e); return e; }; const a = mk('a'), o = mk('o'), r = mk('r', 'radio'); const hit = async (e) => { e.click(); await new Promise((k) => setTimeout(k, 30)); }; await hit(a); await hit(a); const twice = c.a; await hit(o); await hit(a); await hit(r); await hit(r); for (const e of [a, o, r]) e.remove(); return [twice, c.a, c.r]; })()`);
      assert.deepEqual(f, [1, 2, 2], '連點擋掉、中間按過別顆不擋、切換類不擋'); log('該擋的才擋');
      const two = await b.ev(`(async () => { const mk = (x) => { const e = document.createElement('button'); e.disabled = true; e.textContent = '鎖'; e.style.cssText = 'position:fixed;top:290px;z-index:9999;width:60px;height:40px;left:' + x + 'px'; document.body.append(e); return e; }, l = [mk(300), mk(380)], n = [0, 0]; const mo = new MutationObserver((q) => { for (const r of q) { const i = l.indexOf(r.target); if (i >= 0 && 'no' in r.target.dataset) n[i]++; } }); mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-no'] }); for (const e of l) { const r = e.getBoundingClientRect(), o = { bubbles: true, composed: true, clientX: r.x + 30, clientY: r.y + 20 }; for (const T of ['pointerdown', 'pointerdown']) document.elementFromPoint(o.clientX, o.clientY).dispatchEvent(new PointerEvent(T, o)); } await new Promise((r) => setTimeout(r, 50)); mo.disconnect(); for (const e of l) e.remove(); return n; })()`);
      assert.deepEqual(two, [1, 1], '連著快按兩顆鎖住的鍵：每顆都要抖，同一下不重複抖');
      // 看頁面真的收到那一下的時間（背後在忙時會晚到），收到後 0.1 秒內要抖、要說原因
      const [x, y] = await b.at('#po-x'); await b.ev(`(() => { const e = document.querySelector('#po-x'); window.__n = {}; addEventListener('pointerdown', () => { __n.got ||= performance.now(); }, { capture: true, once: true }); new MutationObserver(() => { if ('no' in e.dataset) __n.no ||= performance.now(); if (document.querySelector('.po-why')) __n.why ||= document.querySelector('.po-why').textContent; }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-no'] }); })()`);
      const t9 = Date.now(); await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); let n = {}; while (Date.now() - t9 < 5000 && !(n.got && n.no && n.why)) { await sl(30); n = await b.ev('__n'); }
      const at = await b.ev(`(() => { const t = document.elementFromPoint(${x}, ${y}); return (t ? t.tagName + '.' + (t.id || t.className) : '沒有') + '、開著 ' + [...document.querySelectorAll('dialog[open]')].map((d) => d.id || d.className).join(); })()`);
      console.log(`    送到 ${Math.round(n.got ? Date.now() - t9 : -1)} 毫秒內｜收到後 ${n.no ? Math.round(n.no - n.got) : '沒有抖'} 毫秒抖｜${n.why || '沒說原因'}｜底下 ${at}`); assert(n.got, '沒收到手指'); assert(n.no && n.no - n.got < 100, '不能按的：0.1 秒內要抖一下'); assert.equal(n.why, '金幣不夠', '不能按的：說原因'); await b.shot('不能按'); await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); log('處理中、不能按');
    }
    if (bad.length) console.log('沒有回饋的：\n  ' + bad.join('\n  ')); assert.equal(bad.length, 0, `${bad.length} 顆鍵按了沒有回饋：${bad.slice(0, 6).join('｜').slice(0, 1200)}`);
  });
  console.log('PASS 每顆鍵按了都有回饋'); process.exit(0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
