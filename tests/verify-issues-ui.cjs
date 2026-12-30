'use strict';
// 12-27 匿名建議的公開議題，從頭走一遍：真的網頁（js/issues.js）→ 真的接口（functions/api/issues.js）→ 記憶體裡的真資料庫（supabase/092）
//   附議按一下就算不用寫字、異議寫了才算、改票理由不見、留言、提議題、訪客只能看、作者回覆改狀態和檢舉、信箱照舊、還沒開放時退回信箱、手機放得下
//   用法：node tests/verify-issues-ui.cjs   （SHOT=資料夾 順便拍照）
const { makeDb } = require('./supabase-db.cjs');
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
  if (q.url.startsWith('/api/issues')) return api(q, r);
  if (q.url.startsWith('/api/feedback')) return post(q, r);
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
  // 登入的人：帳號服務連不到，只跳過「讀帳號資料」和「捏臉」這兩步，訪客判斷照真的走
  if (u === '/js/account-flow.js') d = swap(d, "export async function accountGate({ login = false } = {}) {", "$&if (localStorage.getItem('test.in')) return 'account';");
  if (u === '/js/intro.js') d = swap(d, 'account && needsCreator()', 'false');
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  if (path.extname(f) === '.mp3') h['content-type'] = 'audio/mpeg';
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  h['content-length'] = d.length; r.writeHead(code, h);
  r.end(d);
});
const swap = (d, a, b) => { const t = d.toString('utf8'); assert.equal(t.split(a).length, 2, '找不到要換的：' + a); return Buffer.from(t.replace(a, b.replace('$&', () => a))); };
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function browser(policy, fn) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'issues-ui-')); let br = null, ws = null;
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
    const until = async (what, x, ms = 45000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(x)) return; } catch (_) { /* 正在換頁 */ } await sl(60); } throw new Error('等不到：' + what); };
    const at = (sel) => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    const click = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const tap = async ([x, y]) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });
    try { await fn({ send, ev, until, at, click, tap, shot, errs }); } catch (e) { await shot('卡住').catch(() => {}); const at = await ev(`JSON.stringify({ iq: document.querySelector('#feedback-panel')?.dataset.iq, open: document.querySelector('#feedback-panel')?.open, cls: document.querySelector('#feedback-panel')?.className, toast: window.__toast, dl: [...document.querySelectorAll('dialog[open]')].map((d) => d.id), txt: document.querySelector('.iq-wrap')?.innerText.slice(0, 80), url: location.pathname, ms: Math.round(performance.now()), log: (window.__log || []).slice(-22) })`).catch(String), line = /verify-issues-ui\.cjs:(\d+):\d+\)?$/m.exec(String(e.stack).split('\n').filter((l) => !/until/.test(l)).join('\n'))?.[1]; e.message += `｜第 ${line} 行｜${at}｜${errs.slice(0, 3).join('、')}`; throw e; }
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* 留給系統清 */ } }
}


const PART = process.env.PART || '';   // pc＝電腦、phone＝手機，不寫＝全部
const log = (m) => console.log('  過 ' + m);
let db, handler, off = false; const users = {}, real = globalThis.fetch;
const REF = fs.readFileSync(path.join(root, 'js/auth-config.js'), 'utf8').match(/https:\/\/([a-z0-9]+)\.supabase/)[1], EXP = Math.floor(Date.now() / 1000) + 86400;
const jwt = (id) => [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp: EXP, role: 'authenticated' }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.sig';
const session = (id) => JSON.stringify({ access_token: jwt(id), token_type: 'bearer', expires_in: 86400, expires_at: EXP, refresh_token: 'r', user: { id, aud: 'authenticated', role: 'authenticated', identities: [{ provider: 'google', id: '1', user_id: id }], app_metadata: { provider: 'google' }, user_metadata: {} } });
globalThis.fetch = async (url, init = {}) => {   // 接口問的 Supabase 換成記憶體資料庫
  url = String(url); const J = (status, v) => new Response(JSON.stringify(v), { status });
  if (url.endsWith('/auth/v1/user')) { const id = JSON.parse(Buffer.from(init.headers.Authorization.split('.')[1], 'base64url')).sub; return J(200, { id, identities: [{ provider: 'google' }] }); }
  const fn = /\/rest\/v1\/rpc\/(issue_\w+)$/.exec(url)?.[1]; if (!fn) return real(url, init);
  if (off) return J(404, { code: 'PGRST202', message: 'no function' });
  const a = Object.entries(JSON.parse(init.body));
  try { return J(200, (await db.query(`select public.${fn}(${a.map(([k], i) => `${k} => $${i + 1}`).join(', ')}) as v`, a.map(([, v]) => v))).rows[0].v); } catch (e) { return J(400, { code: 'P0001', message: e.message }); }
};
const mails = []; let mailBad = false;   // 寄給作者的信：只記下收到什麼
async function post(q, r) {
  const chunks = []; for await (const c of q) chunks.push(c); const b = JSON.parse(Buffer.concat(chunks).toString('utf8')); await sl(300);
  if (!mailBad) mails.push(b); r.writeHead(mailBad ? 500 : 200, { 'content-type': 'application/json' }); r.end(JSON.stringify(mailBad ? { error: '送出失敗，請稍後再試。' } : { submitted: true, reward: 500 }));
}
async function api(q, r) {
  const chunks = []; for await (const c of q) chunks.push(c);
  const res = await handler({ env: { SUPABASE_SERVICE_ROLE_KEY: 'svc' }, waitUntil() {}, request: new Request('http://x' + q.url, { method: q.method, headers: q.headers.authorization ? { authorization: q.headers.authorization } : {}, body: q.method === 'POST' ? Buffer.concat(chunks) : undefined }) });
  r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer()));
}
(async () => {
  db = await makeDb(); if (!db) { console.log('SKIP issues-ui（沒有 PGlite）'); process.exit(0); }
  handler = (await import('../functions/api/issues.js')).onRequest;
  const pl = async (n) => { const id = await db.player(n); await db.query("insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain) values ($1, 'match-0001', '{}', 0, 0)", [id]); return id; };
  for (const n of ['我我', '別人', '三三', '四四', '作者']) users[n] = await pl(n); await db.query('insert into public.issue_makers(user_id) values ($1)', [users['作者']]);
  const later = () => db.query("update public.issue_who set created_at = created_at - interval '31 seconds'");
  const sql = async (s, a) => (await db.query(s, a)).rows[0].v;
  const T = ['6 對 6 發球前多 3 秒看站位', '沙灘場地加一個夜晚版', '積分賽可以指定跟朋友同一隊', '精華重播可以自己選要不要看', '扣球鍵放大一點', '比賽一局改成 25 分', '隊友連續得分一起慶祝', '這個標題剛好打到二十個字看看會不會太長'];
  for (const t of T) { await db.query('insert into public.issues(title, body, yes, no) values ($1, $2, 0, 0)', [t, '輪轉之後還沒看清楚自己站哪裡，對面就發球了。希望每一球開始前多 3 秒。']); }
  const one = await sql('select id v from public.issues where title = $1', [T[0]]), all = (await db.query('select id from public.issues order by id')).rows.map((x) => x.id);
  for (const u of ['別人', '三三', '四四']) await sql('select public.issue_vote($1, $2, 1) v', [users[u], one]); await sql('select public.issue_vote($1, $2, 1) v', [users['別人'], all[1]]);
  await sql("select public.issue_vote($1, $2, -1, '一場會變長，打得順的時候會被打斷。') v", [users['四四'], one]); const say = await sql("select public.issue_say($1, $2, '手機要先看小地圖再移動，現在真的太趕。') v", [users['三三'], one]); await later();
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`;
  await browser('no-user-gesture-required', async (b) => {
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ // 12-31 線上偶爾「等不到：到 one」、本機重現不了：記下經過，沒過時寫進錯誤
      window.__log = []; const note = (...a) => { __log.push(Math.round(performance.now()) + ' ' + a.join(' ')); if (__log.length > 60) __log.shift(); }, g = window.fetch;
      window.fetch = (u, i) => { const p = g(u, i), n = String(u?.url || u); if (n.includes('/api/issues')) { const k = n.split('?')[1] || String(i?.body || '').slice(0, 40); note('送', k); p.then((r) => note('回', r.status, k), (e) => note('斷', k, e.message)); } return p; };
      new MutationObserver((l) => { for (const x of l) note('頁', x.target.dataset.iq); }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-iq'] }); addEventListener('click', (e) => note('點', String(e.target.className || e.target.tagName).slice(0, 24)), true);
      const f = window.fetch; window.fetch = (u, i) => String(u?.url || u).includes('/rpc/feedback_status') ? Promise.resolve(new Response(JSON.stringify({ submitted: localStorage.getItem('test.sent') === '1' }), { status: 200, headers: { 'content-type': 'application/json' } })) : f(u, i); }` });
    const size = async (width, height) => { const phone = width < 1000; await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone, ...(phone ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: phone }); };
    const enter = async (who, lang = 'zh') => {
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`, 60000);
      await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('po.lang', '${lang}'); sessionStorage.setItem('vb.pwa.skip', '1')`); if (who) await b.ev(`localStorage.setItem('test.in', '1'); localStorage.setItem('vb.account.owner', '${users[who]}'); localStorage.setItem('sb-${REF}-auth-token', ${JSON.stringify(session(users[who]))})`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`, 60000); await sl(400);
      await b.ev(`document.querySelector('#start').click()`);
      await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-ic[data-l2=pen]')`, 60000); await sl(500); assert.equal(await b.ev('window.VBGuest.on'), !who, who ? '登入的人不是訪客' : '沒登入就是訪客');
      await b.ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); window.__toast = []; { const n = window.VBPartyBridge.notify; window.VBPartyBridge.notify = (t) => { window.__toast.push(t); n(t); }; }`);
    };
    const pen = () => b.ev(`document.querySelector('.l2-ic[data-l2=pen]').click()`), P = '#feedback-panel ', hit = (s, i = 0) => b.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(P + s)})].filter((x) => x.getClientRects().length)[${i}]; if (!e) throw new Error('沒有這顆：${s.replace(/'/g, '')}'); e.click(); })()`);
    const txt = (s) => b.ev(`[...document.querySelectorAll(${JSON.stringify(P + s)})].filter((x) => x.getClientRects().length).map((x) => x.innerText.replace(/\\s+/g, ' ').trim())`);
    const type = (s, v) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(P + s)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const choose = async (i, send) => { assert.deepEqual(await b.ev(`[...document.querySelectorAll('#feedback-panel .iq-pick button')].map((e) => e.getAttribute('aria-checked'))`), [String(i === 0), String(i === 1)], '選到哪一顆'); assert.deepEqual((await txt(i ? '[data-submit]' : '.iq-wf .k-bt:not(.gy)')), [send]); };
    // calm 多等 0.12 秒：js/press.js 收到回應後還會擋 0.06 秒的連點。被退回後 0.006 秒就再按同一顆會被吃掉，真人沒這麼快（線上「等不到：到 one」就是這個）
    const calm = async () => { await b.until('送完', `!document.querySelector('#feedback-panel.iq-busy')`); await sl(120); }, at = (v) => b.until('到 ' + v, `document.querySelector('#feedback-panel')?.dataset.iq === '${v}'`), seen = (t) => b.until('看到 ' + t, `document.querySelector('#feedback-panel .iq-wrap').innerText.includes(${JSON.stringify(t)})`);
    const fits = async (what) => {   // 沒有超出、沒有被切掉、按鈕夠大
      const r = await b.ev(`(() => { const d = document.querySelector('#feedback-panel'), D = d.getBoundingClientRect(), vis = (e) => e.getClientRects().length, bad = [];
        if (D.left < -1 || D.right > innerWidth + 1 || D.bottom > innerHeight + 1) bad.push('視窗超出畫面');
        for (const e of d.querySelectorAll('.iq-two button, .iq-in, .iq-pick button, .iq-wf button, .iq-tool, .iq-vote, .iq-f, .k-x, .iq-new, .iq-tabs button')) if (vis(e)) { const r = e.getBoundingClientRect(); if (r.left < D.left - 1 || r.right > D.right + 1 || r.bottom > D.bottom + 1) bad.push('超出：' + (e.className || e.innerText)); }
        for (const e of d.querySelectorAll('.iq-st, .iq-pick button, .iq-pick b, .iq-pick small, .iq-two button, .k-seg button, .k-bt, .iq-v > *, .iq-tabs button, .k-h h2')) if (vis(e) && e.scrollWidth > e.clientWidth + 1) bad.push('字切到：' + e.innerText);
        const b = d.querySelector('.iq-b'); if (b && vis(b) && b.clientHeight < 40) bad.push('內容只剩 ' + b.clientHeight);
        for (const e of d.querySelectorAll('.iq-c > .iq-fl')) if (vis(e) && e.getBoundingClientRect().top > e.parentNode.getBoundingClientRect().top + 12) bad.push('檢舉鍵把留言撐高');
        for (const r of d.querySelectorAll('.iq-r')) [...r.querySelectorAll('.iq-n')].forEach((n, i) => { if ((n.textContent === '0') !== !vis(r.querySelectorAll('.iq-bar i')[i])) bad.push('比例條跟票數不合：' + r.innerText); }); return bad; })()`); assert.deepEqual(r, [], what);
    };

    if (PART !== 'phone') {
    await size(1280, 720); await enter('我我'); await pen(); await at('list'); await seen(T[0]); await b.until('自己投的讀回來', `document.querySelectorAll('#feedback-panel .iq-r').length === 8`);
    let rows = await txt('.iq-r > b'); assert.deepEqual(rows.slice(0, 2), [T[0], T[1]], '最多附議的在最上面'); assert.deepEqual(await txt('.iq-tabs button'), [], '一般玩家沒有分頁'); assert.deepEqual(await txt('.iq-new'), ['寫建議']); await sl(400); await fits('電腦清單'); await b.shot('電腦_清單');
    await hit('.k-seg button', 1); await b.until('換成最新', `document.querySelector('#feedback-panel .iq-r > b')?.textContent === ${JSON.stringify(T[7])}`); log('清單：最多附議、最新');
    await hit('.k-seg button', 0); await seen(T[0]); await hit('.iq-r'); await at('one'); await seen('手機要先看小地圖'); assert.deepEqual((await txt('.iq-c small b')), ['留言', '異議']); assert.deepEqual(await txt('.iq-sc .iq-n'), ['2', '1']);

    // 附議：按一下就算，沒有輸入框；再按收回
    await hit('.iq-two .y'); await calm(); assert.deepEqual(await txt('.iq-sc .iq-n'), ['3', '1']); assert.equal(await b.ev(`document.querySelector('#feedback-panel').dataset.iq`), 'one', '附議不會跳去寫理由'); assert.equal(await sql('select side v from public.issue_votes where user_id = $1 and issue_id = $2', [users['我我'], one]), 1);
    await hit('.iq-two .y'); await calm(); assert.deepEqual(await txt('.iq-sc .iq-n'), ['2', '1']); await hit('.iq-two .y'); await calm(); await fits('電腦議題'); await b.shot('電腦_議題'); log('附議按一下就算、再按收回，不用寫理由');
    // 異議：寫了才算；取消不算；草稿還在
    await hit('.iq-two .n'); await at('why'); assert.equal(await b.ev(`document.querySelector('#feedback-panel .iq-wf .k-bt:not(.gy)').disabled`), true, '沒寫不能送'); await type('.why textarea', '新手場多 3 秒就好，高分場不要。'); await fits('電腦寫理由'); await b.shot('電腦_寫理由');
    await hit('.iq-wf .gy'); await at('one'); assert.deepEqual(await txt('.iq-sc .iq-n'), ['3', '1'], '取消不算'); await hit('.iq-two .n'); await at('why'); assert.equal(await b.ev(`document.querySelector('#feedback-panel .why textarea').value`), '新手場多 3 秒就好，高分場不要。', '草稿還在');
    await hit('.iq-wf .k-bt:not(.gy)'); await at('one'); await calm(); assert.deepEqual(await txt('.iq-sc .iq-n'), ['2', '2']); assert.equal((await txt('.iq-c.no p'))[0], '新手場多 3 秒就好，高分場不要。');
    await hit('.iq-two .n'); await hit('.iq-ask .k-bt'); await calm(); assert.deepEqual(await txt('.iq-sc .iq-n'), ['2', '1']); assert.equal((await txt('.iq-c.no')).length, 1, '收回異議，理由一起不見'); await later(); log('異議寫了才算、取消留草稿、收回時理由一起拿掉');
    // 留言、收回、擋髒話（玩家的字不會變成網頁程式）
    await type('.iq-in input', '<img src=x onerror=window.__hack=1>試試'); await hit('.iq-in .k-bt'); await calm(); await seen('<img src=x'); assert.equal(await b.ev(`!!window.__hack || !!document.querySelector('#feedback-panel .iq-c img')`), false);
    await hit('.iq-c .iq-fl.x, .iq-c:first-child .iq-fl'); await hit('.iq-ask .k-bt'); await calm(); assert.equal((await txt('.iq-c')).length, 2); await later(); await type('.iq-in input', '你去死啦'); await hit('.iq-in .k-bt'); await calm(); assert.match((await b.ev('window.__toast')).at(-1), /不能用的字/); assert.equal(await b.ev(`document.querySelector('#feedback-panel .iq-in input').value`), '你去死啦', '沒送出去，字還在'); log('留言、收回、髒話擋下來字還在');
    // 檢舉別人的
    await hit('.iq-c .iq-fl'); await hit('.iq-ask .k-bt'); await calm(); assert.equal(await sql('select count(*)::int v from public.issue_reports where ref = $1', [say.post.id]), 1);
    // 返回清單：自己投的有打勾、數字跟著變；提議題
    await hit('.iq-two .y'); await calm(); await hit('.iq-back'); await at('list'); assert.match((await txt('.iq-v .me'))[0], /附議 ?3/); await hit('.iq-new'); await at('new'); await choose(0, '公開送出'); await type('.iq-form input', '太短'); await type('.iq-form textarea', '十個字以上的內容放在這裡就可以了。'); assert.equal(await b.ev(`document.querySelector('#feedback-panel .iq-wf .k-bt:not(.gy)').disabled`), true);
    await type('.iq-form input', '發球時間可以長一點'); await fits('電腦提議題'); await b.shot('電腦_提議題');
    // 換給誰看：字帶著走、換回來一樣；太長會說多幾個字、不能公開
    const mail = () => b.ev(`document.querySelector('#feedback-body').value`), pub = () => b.ev(`[...document.querySelectorAll('#feedback-panel .iq-form :is(input, textarea)')].map((e) => e.value)`), body = '十個字以上的內容放在這裡就可以了。';
    await hit('.iq-pick button', 1); await at('box'); await choose(1, '寄給作者'); assert.equal(await mail(), '發球時間可以長一點\n' + body); assert.equal((await txt('.iq-wrap')).length, 0, '公開那格收起來');
    await b.until('可以寄', `!document.querySelector('#feedback-panel [data-submit]').disabled`); await fits('電腦寄給作者'); assert(await b.ev(`document.querySelector('#feedback-panel [data-submit]').getBoundingClientRect().bottom <= document.querySelector('#feedback-panel').getBoundingClientRect().bottom && document.querySelector('#feedback-body').clientHeight >= 50`), '寄給作者的送出鈕不用捲就看得到'); await b.shot('電腦_寄給作者');
    await hit('.iq-pick button', 0); await at('new'); await choose(0, '公開送出'); assert.deepEqual(await pub(), ['發球時間可以長一點', body]); assert.equal(await mail(), '', '字只留在一邊');
    await hit('.iq-pick button', 1); await at('box'); await type('#feedback-body', '長'.repeat(320)); await hit('.iq-pick button', 0); await at('new'); assert.deepEqual(await pub(), ['', '長'.repeat(320)]); assert.equal((await txt('.iq-fh small'))[1], '多了 20 字'); assert.equal(await b.ev(`document.querySelector('#feedback-panel .iq-wf .k-bt:not(.gy)').disabled`), true);
    // 寫到一半的私訊：離開再按「寫建議」還是停在寄給作者，不會跑到公開
    await hit('.iq-pick button', 1); await at('box'); await type('#feedback-body', '這個只想跟你說'); await hit('.iq-back'); await at('list'); await hit('.iq-new'); await at('box'); await choose(1, '寄給作者'); assert.equal(await mail(), '這個只想跟你說'); await type('#feedback-body', '');
    // 真的寄一次：先在公開打、換過去改字、寄失敗、關掉再開、換過去又換回來 → 只有信箱收到，而且是最後改的那份
    const secret = '這是只給作者看的內容，不能公開。', many = () => sql('select count(*)::int v from public.issues'), n1 = await many(), shut = () => b.ev(`document.querySelector('#feedback-panel').close()`);
    await hit('.iq-pick button', 0); await at('new'); await type('.iq-form input', '公開那邊的標題'); await type('.iq-form textarea', '公開那邊原本打的內容，後來不要了。'); await hit('.iq-pick button', 1); await at('box'); await type('#feedback-body', secret);
    await hit('[data-star="5"]'); await hit('[data-k="device"]'); mailBad = true; await hit('[data-submit]'); await hit('.iq-pick button', 0); await hit('.iq-back'); assert.equal(await b.ev(`document.querySelector('#feedback-panel').dataset.iq`), 'box', '正在寄的時候不能換走');
    await b.until('寄失敗', `document.querySelector('#feedback-panel [data-status]').textContent.includes('送出失敗')`); await choose(1, '寄給作者'); assert.equal(await mail(), secret, '失敗了字還在'); await shut(); await pen(); await at('list'); await hit('.iq-new'); await at('box'); await choose(1, '寄給作者'); assert.equal(await mail(), secret, '關掉再開還是停在寄給作者');
    await hit('.iq-pick button', 0); await at('new'); await hit('.iq-pick button', 1); await at('box'); assert.equal(await mail(), secret); mailBad = false; await b.until('可以寄', `!document.querySelector('#feedback-panel [data-submit]').disabled`); await hit('[data-submit]'); await b.until('寄出去', `document.querySelector('#feedback-body').value === '' && document.querySelector('#feedback-panel [data-submit]').disabled`);
    assert.deepEqual(mails.map((m) => m.body), [secret]); assert.equal(await many(), n1, '私訊沒有變成議題'); assert.equal(await sql("select count(*)::int v from public.issues where body like '%只給作者看%' or title like '%只給作者看%'"), 0); await b.ev(`localStorage.setItem('test.sent', '1')`);
    // 這週寄過了：信箱鎖著，公開照樣能寫；公開被擋下來（髒話）字還在，還是公開
    await b.until('寄完', `!document.querySelector('#feedback-panel [data-close]').disabled`); await shut(); await pen(); await at('list'); await hit('.iq-new'); await at('new'); await hit('.iq-pick button', 1); await at('box'); await b.until('這週寄過了', `document.querySelector('#feedback-panel [data-status]').textContent.includes('本週已送出')`); assert.equal(await b.ev(`document.querySelector('#feedback-body').disabled && document.querySelector('#feedback-panel [data-submit]').disabled`), true);
    await hit('.iq-pick button', 0); await at('new'); assert.equal(await b.ev(`[...document.querySelectorAll('#feedback-panel .iq-form :is(input, textarea)')].some((e) => e.disabled)`), false, '這週寄過信還是能公開提');
    await type('.iq-form input', '發球時間可以長一點'); await type('.iq-form textarea', '你去死啦你去死啦你去死啦'); await hit('.iq-wf .k-bt:not(.gy)'); await calm(); await at('new'); await choose(0, '公開送出'); assert.equal((await pub())[1], '你去死啦你去死啦你去死啦'); assert.equal(await many(), n1);
    await type('.iq-form textarea', body); log('兩顆選給誰看：字帶著走、太長會說；私訊換來換去、寄失敗、關掉再開都不會變公開；這週寄過信還是能公開提');
    await hit('.iq-wf .k-bt:not(.gy)'); await at('one'); assert.equal(await many(), n1 + 1); assert.equal(mails.length, 1); await seen('發球時間可以長一點'); assert.deepEqual(await txt('.iq-sc .iq-n'), ['1', '0']); await hit('.iq-back'); await seen('發球時間可以長一點'); log('提議題：字數不夠不能送，送出直接看到自己的議題');
    // 信箱照舊，按返回回到清單
    await hit('.iq-new'); await at('new'); await hit('.iq-pick button', 1); await b.until('信箱', `document.querySelector('#feedback-panel > form').getClientRects().length > 0 && !document.querySelector('#feedback-panel .iq-wrap').getClientRects().length`); assert(await b.ev(`!!document.querySelector('#feedback-panel [data-star]') && !document.querySelector('#feedback-panel .iq-new').getClientRects().length`)); await hit('.iq-back'); await at('list'); await seen(T[0]); log('寄給作者的信箱照舊');

    // 作者
    await later(); await enter('作者'); await pen(); await seen(T[0]); await b.until('檢舉那一頁', `document.querySelector('#feedback-panel [data-tab=flags]')?.innerText.includes('1')`); await hit('.iq-r'); await at('one'); await seen('手機要先看小地圖');
    await type('.iq-in input', '先在新手場試，覺得順再放到全部。'); await hit('.iq-in .k-bt'); await calm(); await hit('.iq-L .k-seg button', 1); await calm(); assert.equal(await sql('select status v from public.issues where id = $1', [one]), 'todo'); assert.match((await txt('.iq-c'))[0], /^作者/); await fits('作者的議題'); await b.shot('電腦_作者');
    await hit('.iq-back'); await hit('[data-tab=flags]'); await at('flags'); await seen('手機要先看小地圖'); await b.shot('電腦_檢舉'); await hit('.iq-fa .k-bt'); await seen('沒有被檢舉的'); log('作者：回覆排最前面、改狀態、處理檢舉');

    }
    if (PART !== 'pc') {
    if (PART === 'phone') await sql("select public.issue_say($1, $2, '先在新手場試，覺得順再放到全部。') v", [users['作者'], one]);
    // 手機＋訪客：看得到、要投票才登入
    await size(844, 390); await enter(''); await pen(); await at('list'); await seen(T[0]); await sl(400); await fits('手機清單'); await b.shot('手機_清單'); await hit('.iq-r'); await at('one'); await seen('先在新手場試'); await fits('手機議題'); await b.shot('手機_議題');
    await b.ev(`window.VBGuest.ask = (k) => { (window.__ask ||= []).push(k); return true; }`); const n0 = await sql('select count(*)::int v from public.issue_votes'); await hit('.iq-two .y'); await hit('.iq-two .n'); await hit('.iq-fl'); await sl(200); assert.deepEqual(await b.ev('window.__ask'), ['feedback', 'feedback', 'feedback']); assert.equal(await sql('select count(*)::int v from public.issue_votes'), n0); log('訪客看得到，按投票、檢舉請他登入');
    // 鍵盤（橫著拿大約 210 高）：①新手機＝蓋住下半部，瀏覽器會把畫面往上推 → 輸入框和送出鍵要能一起待在剩下的高度裡；②舊安卓＝畫面變矮 → 輸入框要還看得到、還在打字
    await enter('我我'); await pen(); await at('list'); await b.until('讀好', `document.querySelectorAll('#feedback-panel .iq-r').length > 5`);
    const typing = async (what, sel, ok) => {
      await b.ev(`document.querySelector('${P}${sel}').focus()`); const box = (x) => b.ev(`(() => { const r = document.querySelector(${JSON.stringify(P)} + ${JSON.stringify(x)}).getBoundingClientRect(); return [r.top, r.bottom, r.height]; })()`);
      const f = await box(sel), k = await box(ok); if (what !== '內容') assert(Math.max(f[1], k[1]) - f[0] <= 180, `${what}：鍵盤開著時輸入框和送出鍵擠不進剩下的 180（要 ${Math.round(Math.max(f[1], k[1]) - f[0])}）`); assert(f[2] <= 180, what + '：輸入框比剩下的高度還高');
      await size(844, 180); await sl(700); const g = await box(sel); assert(g[0] >= 0 && g[1] <= 181 && g[2] >= 14, `${what}：畫面變矮後輸入框跑掉 ${g}`); assert.equal(await b.ev(`document.activeElement === document.querySelector('${P}${sel}')`), true, what + '：畫面變矮後不能打字了');
      await b.shot('鍵盤_' + what); await size(844, 390); await sl(500);
    };
    await hit('.iq-r'); await at('one'); await seen('先在新手場試'); await typing('留言', '.iq-in input', '.iq-in .k-bt'); await hit('.iq-two .n'); await at('why'); await typing('異議', '.why textarea', '.iq-wf .k-bt:not(.gy)');
    await hit('.iq-back'); await hit('.iq-back'); await hit('.iq-new'); await at('new'); await typing('標題', '.iq-form input', '.iq-form input'); await typing('內容', '.iq-form textarea', '.iq-wf .k-bt:not(.gy)'); log('手機打字：鍵盤開著時輸入框看得到');
    for (const [w, h, lang] of [[844, 390, 'zh'], [667, 375, 'zh'], [844, 390, 'en'], [667, 375, 'ja']]) {
      const k = `手機${w}_${lang}`; await size(w, h); await enter('我我', lang); await pen(); await at('list'); await b.until('讀好', `document.querySelectorAll('#feedback-panel .iq-r').length > 5`); await sl(400); await b.shot(k + '_清單'); if (lang === 'zh') await fits(k + ' 清單');
      await hit('.iq-r'); await at('one'); await seen('先在新手場試'); await b.shot(k + '_議題'); if (lang === 'zh') await fits(k + ' 議題'); await hit('.iq-two .n'); await at('why'); await b.shot(k + '_寫理由'); if (lang === 'zh') await fits(k + ' 寫理由'); await hit('.iq-back'); await hit('.iq-back'); await hit('.iq-new'); await at('new'); await fits(k + ' 提議題'); await b.shot(k + '_提議題'); await hit('.iq-pick button', 1); await at('box'); await sl(300); await fits(k + ' 寄給作者'); await b.shot(k + '_寄給作者');
      if (lang !== 'zh') assert.deepEqual(await b.ev(`[...document.querySelectorAll('#feedback-panel .k-h *, #feedback-panel .iq-wrap *')].filter((e) => !e.children.length && !e.closest('[data-raw]') && /${lang === 'en' ? '[\\u3400-\\u9fff]' : '議題を.*提|附議|異議'}/.test(e.textContent)).map((e) => e.textContent)`), [], k + ' 還有中文');
    }
    log('手機兩種大小、英日文');
    }
    // 一個議題都沒有：中間一顆大的提議題，按了就能寫、取消回得來
    await db.exec('delete from public.issues');
    for (const [w, h, n] of [[1280, 720, '電腦'], [844, 390, '手機']]) {
      await size(w, h); await enter('我我'); await pen(); await seen('還沒有議題'); await sl(400); assert.deepEqual(await b.ev(`[...document.querySelectorAll('#feedback-panel .iq-tool, #feedback-panel .iq-new')].filter((e) => e.getClientRects().length).length`), 0, '空的時候只留中間那顆'); await fits(n + '空的'); await b.shot('空_' + n);
      await hit('.iq-none .k-bt'); await at('new'); await hit('.iq-wf .gy'); await at('list'); await seen('還沒有議題');
    }
    log('一個議題都沒有的樣子');
    // 還沒貼資料庫：照舊只有信箱
    off = true; await size(1280, 720); await enter('我我'); await pen(); await b.until('退回信箱', `document.querySelector('#feedback-panel.iq-off > form')?.getClientRects().length > 0`); assert.equal((await txt('.iq-tabs button, .iq-pick button, .iq-new')).length, 0); assert.match((await txt('[data-submit]'))[0], /領取 500 金幣/); await b.shot('電腦_還沒開放'); log('議題還沒開放：只看到原本的信箱');
    assert.deepEqual(b.errs.filter((e) => /issue|feedback|iq/i.test(e)), []);
  });
  server.close(); console.log('PASS 公開議題（畫面）'); process.exit(0);
})().catch((e) => { console.error('FAIL ' + e.message + '\n' + e.stack); process.exit(1); });
