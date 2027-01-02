'use strict';
// 12-26 練習的「跟電腦打」（玩家建議、使用者選「加，不算戰績」）：無畫面瀏覽器真的走一遍（外面的網路全部擋掉，只記下有沒有人想連）
//   大廳 練習 → 跟電腦打 → 選強度 → 進場直接開打 → 打完「再打一場」同一頁再開 → 回大廳；全程不連資料庫、台北，不記戰績
//   自由練習場上的「跟電腦打」也走同一條；網址亂填就是一般練習
// 用法：node tests/verify-vs-ai.cjs   （MOBILE=1 手機橫放；SHOT=資料夾 順便拍照；GPU=1 用顯示卡；PERF=1 量每一格要算多久）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', MOBILE = !!process.env.MOBILE;
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } if (process.env.PERF && u === '/js/guest.js') d = d.toString().replace("VS_AI_SIZES = ['2v2']", "VS_AI_SIZES = ['2v2', '6v6']"); r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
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
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-ai-')); profs.push(prof);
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

    if (process.env.PERF) {   // 量每一格遊戲自己要算多久（玩家站著，電腦自己打 40 秒）；THROTTLE＝把瀏覽器放慢幾倍，模擬手機
      for (const size of ['2v2', '6v6']) {
        errs = []; await go(`gym.html?site=bs-shenjing&practice=1&vsai=${size}&lv=3&debug` + PWA); await until('進場直接開打', `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000); await sl(4000);
        await send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE || 4 });
        const r = await ev(`(async () => { const g = __gym, V = g.vm, a = [], w = [], T0 = performance.now(); let last = T0; V.whT = Math.min(V.whT, performance.now() + 300);
          const raf = window.requestAnimationFrame.bind(window); return await new Promise((ok) => { const f = (t) => { const s = performance.now(); if (V.phase === 'rally') a.push(t - last); last = t; if (V.phase === 'serve') { V.whT = Math.min(V.whT, performance.now() + 300); } if (s - T0 > 40000) { a.sort((x, y) => x - y); ok({ n: V.team.flat().length, 格: a.length, 平均: a.reduce((x, y) => x + y, 0) / a.length, 中間: a[a.length >> 1], 最慢一成: a[Math.floor(a.length * .9)], 比分: V.sc.join(':'), info: [g.renderer?.info?.render?.calls] }); return; } raf(f); }; raf(f); }); })()`);
        await send('Emulation.setCPUThrottlingRate', { rate: 1 }); console.log(size, JSON.stringify(r), errs.join('；')); await shot('perf-' + size);
      }
      return;
    }
    // ---- 1. 大廳：練習 → 跟電腦打 → 選強度（大廳用正常的電腦大小看放不放得下；進球館再縮小，沒有顯示卡也跑得動）
    if (!MOBILE) await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false });
    const LOBBY = `location.pathname.endsWith('/index.html') && window.VBIntro?.entered === true && !!document.querySelector('.l2-card[data-k=free]')`;
    await go('index.html?x=1' + PWA + '#lobby'); await sl(1500);
    if (!await ev(LOBBY).catch(() => false)) { await until('開始畫面', `document.getElementById('start') && window.VBIntro`); await sl(500); await ev(`document.getElementById('start').click()`); }
    await until('大廳', LOBBY); await sl(1500);
    const cards = () => ev(`(async () => { await Promise.all([...document.querySelectorAll('.l2-prac .l2-card')].flatMap((b) => b.getAnimations()).map((a) => a.finished.catch(() => 0))); /* GitHub 慢：卡片還在滑進來就量會算成超出畫面 */ const z = [...document.querySelectorAll('.l2-prac .l2-card')].map((b) => { const r = b.getBoundingClientRect(), t = b.querySelector('.tx'); return { t: b.querySelector('b').textContent, on: b.querySelectorAll('.l2-pip .on').length, top: r.top, bottom: r.bottom, left: r.left, tt: t.clientHeight, tb: [...t.children].reduce((n, x) => n + (x.offsetHeight || 0), 0), lk: b.classList.contains('lk') }; }); return { z, h: innerHeight }; })()`);
    const fits = (c, what) => { for (const [i, b] of c.z.entries()) { assert(b.bottom <= c.h && b.left >= 0, `${what}：「${b.t}」超出畫面`); assert(b.tb <= b.tt + 2, `${what}：「${b.t}」的字放不下（${b.tb}／${b.tt}）`); if (i) assert(b.top >= c.z[i - 1].bottom - 1, `${what}：「${b.t}」疊到上一條`); } };
    await ev(`document.querySelector('.l2-card[data-k=free]').click()`); await sl(900); await shot('1-練習');
    let c = await cards(); assert.deepEqual(c.z.map((b) => b.t), ['新手教學', '自由練習', '挑戰模式', '排球小教室', '跟電腦打']); assert(!c.z[4].lk, '沒登入也能玩'); fits(c, '練習');
    await ev(`document.querySelector('.l2-card[data-k=p-ai]').click()`); await sl(900); await shot('2-選強度');
    c = await cards(); assert.deepEqual(c.z.map((b) => b.t + b.on), ['新手1', '球友2', '高手3', '校隊4', '企聯5']); fits(c, '選強度');
    await ev(`document.querySelector('.l2-card[data-k=free]').click()`); await sl(500); assert.equal((await cards()).z[4].t, '跟電腦打', '返回：先回到練習的五條');
    await ev(`document.querySelector('.l2-card[data-k=free]').click()`); await sl(500); assert.equal(await ev(`document.querySelector('.l2-prac').hidden`), true, '再按一次：回到大廳四條');
    await ev(`document.querySelector('.l2-card[data-k=free]').click()`); await sl(300); await ev(`document.querySelector('.l2-card[data-k=p-ai]').click()`); await sl(300); await ev(`document.querySelector('.l2-card[data-lv="2"]').click()`);
    await until('按強度直接進場', `location.pathname.endsWith('/gym.html') && location.search === '?site=bs-shenjing&practice=1&vsai=2v2&lv=2'`);
    if (!MOBILE) await send('Emulation.clearDeviceMetricsOverride');
    ok('大廳：練習多一條「跟電腦打」，選強度直接進場，返回一層一層退');

    // ---- 2. 進場直接開打、打完、再打一場
    const on = async (lv, size = '2v2') => { outside = []; errs = []; await go(`gym.html?site=bs-shenjing&practice=1&vsai=${size}&lv=${lv}&debug` + PWA); await until('進場直接開打', `window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000); };
    await on(1); await sl(1500); await shot('3-開打');
    const S = () => ev(`(() => { const V = __gym.vm; return { team: V.team, host: V.host, six: !!V.six, to: V.to, sc: V.sc, net: __gym.net.on, lv: V.team.flat().filter((i) => V.ai.has(i)).map((i) => V.ai.get(i).lv ?? null), hud: !document.getElementById('vm-hud').hidden, tut: !!window.VBTutorial, flow: getComputedStyle(document.getElementById('room-flow')).display, sta: document.getElementById('sta')?.hidden }; })()`);
    let s = await S(); assert.deepEqual(s, { team: [['me', 'aiT'], ['ai1', 'ai2']], host: true, six: false, to: 15, sc: [0, 0], net: false, lv: [2, 1, 1], hud: true, tut: false, flow: 'none', sta: true });
    const finish = async (win) => { await ev(`(() => { const V = __gym.vm; V.sc[${win}] = V.to - 1; V.sc[${1 - win}] = 3; V.phase = 'rally'; V.touch = { team: ${win}, n: 1, last: 'me' }; __gym.vmPoint(${win}, '球落地', 'land'); })()`); for (let i = 0; i < 400 && !await ev(`!!document.querySelector('#mr-panel .mr-leave') && !document.getElementById('mr-panel').hidden`); i++) { await ev(`for (let i = 0; i < 3; i++) __gym.step(0.05)`); await sl(50); } };
    const END = `({ btn: [...document.querySelectorAll('#mr-panel .mr-go, #mr-panel .mr-leave')].map((b) => b.textContent), reward: document.querySelector('#mr-panel [data-reward]')?.textContent, old: document.getElementById('rk-menu').hidden })`;
    await finish(0); await sl(SHOT ? 1500 : 300); await shot('4-結算');
    assert.deepEqual(await ev(END), { btn: ['再打一場', '回大廳'], reward: '練習，不算戰績', old: true }); quiet('打完一場');
    ok('進場直接開打、打得完，不算戰績，沒有連資料庫和伺服器');
    await ev(`window.__same = 1; document.querySelector('#mr-panel .mr-go').click()`); await sl(1500);
    s = await S(); assert.deepEqual([s.team, s.sc, s.hud, s.lv], [[['me', 'aiT'], ['ai1', 'ai2']], [0, 0], true, [2, 1, 1]], '再打一場：0 比 0 重來'); await shot('5-再打一場');
    assert.deepEqual(await ev(`[window.__same, document.getElementById('mr-panel').hidden, document.querySelectorAll('.mp-tag').length, __gym.vm.phase]`), [1, true, 3, 'serve'], '同一頁直接再開、電腦只有三個');
    const mv = await ev(`(async () => { const g = __gym, w = g.walk, a = [w.x, w.z]; w.keys.add('w'); for (let i = 0; i < 12; i++) { g.step(0.05); await new Promise((r) => setTimeout(r, 30)); } w.keys.delete('w'); return Math.hypot(w.x - a[0], w.z - a[1]); })()`);
    console.log('  再打一場後按前進走了 ' + mv.toFixed(2) + ' 公尺');
    await finish(1); assert.deepEqual((await ev(END)).btn, ['再打一場', '回大廳'], '第二場也打得完'); quiet('第二場');
    await ev(`document.querySelector('#mr-panel .mr-leave').click()`); await until('回大廳', `/index\\.html$|\\/$/.test(location.pathname)`);
    ok('再打一場不用重新載入；回大廳回得去');
    await on(5); assert.deepEqual((await S()).lv, [null, null, null]); assert.equal(await ev(`VBSettings && __gym.vm.to`), 15); await ev(`window.__leavingOk = false; document.getElementById('vm-x').click()`); await until('計分板的離開回大廳', `/index\\.html$|\\/$/.test(location.pathname)`);

    // ---- 2-2. 測試站專用的 4 對 4（01-01）：兩前兩後、你從後排左開始，換位換得到四格，都站在那一格該站的地方；正式站的網址打不開（verify-guest-lock）
    await on(3, '4v4'); const F = () => ev(`(() => { const g = __gym, V = g.vm, h = CourtFormations.home(4, V.rot[0].indexOf('me')), sd = V.sg, c = V.c, r = c.rot * Math.PI / 180, dx = g.walk.x - c.x, dz = g.walk.z - c.z, x = dx * Math.cos(r) - dz * Math.sin(r), z = dx * Math.sin(r) + dz * Math.cos(r); return { n: V.team.map((t) => t.length), ai: V.ai.size, k: V.rot[0].indexOf('me'), srv: V.srvTeam === 0 && V.rot[0].indexOf('me') === 0, off: Math.hypot(Math.abs(x) - h[0], z / Math.sign(x) - h[1]), to: V.to, six: !!V.six, net: g.net.on, phase: V.phase }; })()`);
    let f = await F(); assert.deepEqual([f.n, f.ai, f.k, f.to, f.six, f.net], [[4, 4], 7, 1, 15, true, false], '4 對 4 開場 ' + JSON.stringify(f)); assert(f.off < 0.8, '開場沒站在後排左 ' + f.off.toFixed(2)); await shot('5-4對4');
    const been = new Set([f.k]);
    for (let i = 0; i < 9 && been.size < 4; i++) {   // 對面先得分拿發球權，我們再得分＝換一格
      for (const w of [1, 0]) { await ev(`(() => { const V = __gym.vm; V.phase = 'rally'; V.touch = { team: ${w}, n: 1, last: V.team[${w}][0] }; __gym.vmPoint(${w}, '球落地', 'land'); })()`); for (let j = 0; j < 200 && (await F()).phase !== 'serve'; j++) { await ev(`for (let i = 0; i < 3; i++) __gym.step(0.05)`); await sl(20); } }
      let walkS = 0; for (; (f = await F()).off >= 0.1 && !f.srv && walkS < 2.4; walkS += 0.05) await ev(`__gym.step(0.05)`);   // 01-02 起自己用走的過去（11-y-z-home-walk.js）：吹哨（2.5 秒）前要站好
      been.add(f.k); console.log(`  走了 ${walkS.toFixed(1)} 秒`); console.log(`  換位：第 ${f.k + 1} 格，離該站的地方 ${f.off.toFixed(2)} 公尺${f.srv ? '（換我發球）' : ''}`); assert(f.srv || f.off < 0.8, '換位後沒站好 ' + JSON.stringify(f));
    }
    assert.equal(been.size, 4, '前排、後排四格都要站得到'); quiet('4 對 4'); ok('測試站的 4 對 4：進得去、四格都輪得到');

    // ---- 3. 自由練習場上的鈕、亂填的網址
    outside = []; errs = []; await go('gym.html?site=bs-shenjing&practice=1&vsai=9v9&lv=1&debug' + PWA); await sl(500); await until('亂填：沒登入回大廳', `/index\\.html$|\\/$/.test(location.pathname)`);
    await ev(`localStorage.setItem('vb.vsai', '4')`); await go('gym.html?site=bs-shenjing&practice=1&tutorial=free&debug' + PWA); errs = [];
    await until('自由練習的選單', `document.querySelector('[data-free="self"]')?.offsetParent && document.getElementById('game-loading').hidden`, 150000); await sl(500);
    await ev(`document.querySelector('[data-free="self"]').click()`); await sl(300); await ev(`document.querySelector('[data-action="beginFree"]').click()`); await sl(600); await ev(`(() => { const w = __gym.walk; w.x = 4; w.z = 0; __gym.step(0.05); w.x = 4.3; __gym.step(0.05); })()`); await sl(1200);   /* 走到球場上才有那排 */ await shot('6-自由練習');
    const bar = await until('場上那排有「跟電腦打」', `(() => { const b = document.querySelector('#wk-use [data-vsai]'); return b && !document.getElementById('wk-use').hidden && [...document.querySelectorAll('#wk-use button')].map((x) => x.textContent); })()`, 20000).catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await ev(`({ phase: VBTutorial.view().phase, id: document.getElementById('wk-use').dataset.id, vm: __gym.vm.on, at: [__gym.walk.x, __gym.walk.z] })`))); });
    console.log('  自由練習那排：' + bar.join('、')); assert(!bar.includes('2 對 2') && !bar.includes('6 對 6'), '以前按了沒反應的兩顆要拿掉');
    await ev(`document.querySelector('#wk-use [data-vsai]').click()`); await until('用上次選的強度開打', `location.search === '?site=bs-shenjing&practice=1&vsai=2v2&lv=4'`);
    ok('自由練習場上按「跟電腦打」真的會開打；亂填網址進不去');
    // ---- 4. 球館裡的練習選單也有「跟電腦打」（12-26 使用者「練習模式少了一個」）
    errs = []; await go('gym.html?site=bs-shenjing&practice=1&tutorial=free&debug' + PWA); errs = []; await until('球館練習選單', `document.querySelector('[data-free="self"]')?.offsetParent && document.getElementById('game-loading').hidden`, 150000); if (!MOBILE) await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false });
    await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); VBTutorial.open(); void 0`); await sl(600); await shot('6-球館練習選單');
    const five = await ev(`[...document.querySelectorAll('.pt-card')].map((c) => { const r = c.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(c.querySelector('b')); const q = g.getBoundingClientRect(); return { t: c.querySelector('b').textContent, in: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, fit: q.right <= r.right - 6 && q.height < 60 && q.bottom <= c.querySelector('small').getBoundingClientRect().top + 2 }; })`);
    assert.deepEqual(five.map((x) => x.t), ['新手教學', '自由練習', '挑戰模式', '排球小教室', '跟電腦打']); assert(five.every((x) => x.in && x.fit), '五張都放得下 ' + JSON.stringify(five));
    await ev(`document.querySelector('.pt-card[data-action="vsai"]').click()`); await sl(400); await shot('7-球館選強度'); assert.deepEqual(await ev(`[...document.querySelectorAll('.pt-lesson[data-lv]')].map((b) => b.querySelector('span').textContent)`), ['新手', '球友', '高手', '校隊', '企聯']);
    await ev(`document.querySelector('.pt-lesson[data-lv="3"]').click()`); await until('點強度開打', `location.search === '?site=bs-shenjing&practice=1&vsai=2v2&lv=3'`);
    ok('球館的練習選單也有「跟電腦打」，五張卡都放得下');
    console.log('PASS 跟電腦打');
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); server.close(); await sl(500); for (const p of profs) try { fs.rmSync(p, { recursive: true, force: true }); } catch (_) { /* 之後系統會清 */ } }
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message || e); process.exit(1); });
